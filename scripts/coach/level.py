"""Bring every picked coach clip to one loudness, with nothing clipped.

qa.py's one-pass loudnorm reads each clip once, and most are too short for it to settle: lines of one voice came
out up to 8 dB apart. Encoding to 32k AAC then pushed peaks past full scale, which a phone plays as a crackle.
This measures each clip as shipped and, where it's off, encodes it again from its uncompressed take with a plain
gain and a peak limiter. A clip already in range keeps its bytes. Length never changes, so the manifest's timing holds.

  python3 scripts/coach/level.py VOICE_DIR     # after pick.py, before publish.mjs: qa.json, pack/ and norm/

Writes `lufs` and `peak` per clip into qa.json; publish.mjs refuses a voice without them.
"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

FF = os.environ.get("FFMPEG", "ffmpeg")
TARGET, SLACK = -17.0, 1.0  # LUFS: near the voices' own median, so sessions stay as loud against the click as before.
FAR = 3.0  # The furthest a clip with sharp peaks may stay from TARGET when no encode gets it closer.
PEAK = -0.5  # dBTP, measured on the encoded clip: over 0 is what crackles.
CEILINGS = [-1.5, -2.5, -3.5, -4.5, -5.5, -6.5]  # dBFS going into the encoder.

root = Path(sys.argv[1])
report_file = root / "qa.json"
report = json.loads(report_file.read_text())


def measure(clip):
    log = subprocess.run([FF, "-nostats", "-i", str(clip), "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, check=True, text=True).stderr.split("Summary:")[-1]
    return float(re.search(r"I:\s+(-?[\d.]+) LUFS", log)[1]), float(re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", log)[1])


def fits(lufs, peak):
    return abs(lufs - TARGET) <= SLACK and peak <= PEAK


def level(name):
    clip, take, draft = root / "pack" / f"{name}.m4a", root / "norm" / f"{name}.wav", root / "pack" / f".{name}.m4a"
    lufs, peak = measure(clip)
    if fits(lufs, peak):
        return name, lufs, peak, False
    loud, _ = measure(take)
    # At 32k one frame can come back several dB hotter than it went in, unpredictably: try lower ceilings until the
    # clip fits, then 40k for the few that never do. Failing both, the nearest unclipped one is kept,
    # which may be the clip as it was.
    near = (clip.read_bytes(), lufs, peak) if peak <= PEAK and abs(lufs - TARGET) <= FAR else None
    for rate in ("32k", "40k"):
        gain = TARGET - loud
        for ceiling in CEILINGS:
            # The limiter runs at 192 kHz so it sees the peaks between samples; `level=0` stops it adding its own gain.
            subprocess.run([FF, "-v", "error", "-y", "-i", str(take), "-af",
                            f"volume={gain:.2f}dB,aresample=192000,alimiter=limit={10 ** (ceiling / 20):.4f}:attack=2:release=60:level=0:latency=1",
                            "-c:a", "aac", "-b:a", rate, "-ac", "1", "-ar", "24000", "-movflags", "+faststart", str(draft)], check=True)
            lufs, peak = measure(draft)
            if fits(lufs, peak):
                os.replace(draft, clip)
                return name, lufs, peak, True
            if peak <= PEAK and abs(lufs - TARGET) <= min(FAR, abs(near[1] - TARGET) - 0.01 if near else FAR):
                near = draft.read_bytes(), lufs, peak
            gain += TARGET - lufs  # Limiting costs some loudness.
    if not near:
        draft.unlink()
        return name, lufs, peak, None
    changed = near[0] != clip.read_bytes()
    draft.write_bytes(near[0])
    os.replace(draft, clip)
    return name, near[1], near[2], changed


with ThreadPoolExecutor(int(os.environ.get("JOBS", "3"))) as pool:
    done = list(pool.map(level, [name for name, r in report.items() if r["ok"]]))
stuck = [d[0] for d in done if d[3] is None]
for name, lufs, peak, _ in done:
    for key in ("lufs", "peak"):
        report[name].pop(key, None)
    if name not in stuck:
        report[name] |= {"lufs": lufs, "peak": peak}
report_file.write_text(json.dumps(report, indent=1))
fine = [d for d in done if d[3] is not None]
if not fine:
    sys.exit(f"none of the {len(done)} passing clips could be levelled")
print(f"{sum(d[3] for d in fine)}/{len(done)} clips levelled; loudness {min(d[1] for d in fine)} to {max(d[1] for d in fine)} LUFS, highest peak {max(d[2] for d in fine)} dBTP")
if off := [f"{d[0]} {d[1]}" for d in fine if not fits(d[1], d[2])]:
    print("as near as they go: " + ", ".join(off))
if stuck:
    sys.exit("never fitted, so publish.mjs will refuse the voice: " + ",".join(stuck))
