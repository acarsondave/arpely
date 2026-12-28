"""Make the count-in ("three, two, one") from recorded takes, one set of words for every voice.

Each take says the whole count, so its words belong together. Per voice, the take kept is the one whose words are
short enough for a fast tempo, nearest the pitch the voice already speaks at, and closest to each other in level.
Every word is cut out, starts within about 30 ms of its file's start (so it lands on the beat), and is levelled like the
other clips. Writes public/coach/count.<hash>/<voice>-<word>.m4a and points src/audio/coachCount.json at it.

  uv run --no-project --python 3.12 --with soundfile --with librosa python scripts/coach/count.py TAKES_DIR
  # TAKES_DIR/<voice>/count_*.flac and word_<word>*.flac, each take read back beforehand
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

FF = os.environ.get("FFMPEG", "ffmpeg")
WORDS = ("three", "two", "one")
HOP = 0.005
LONGEST = 0.47  # Seconds: the quickest count leaves 0.43 a beat, and a word's tail may ring into the next.
LEAD, TAIL = 0.008, 0.06
LEVEL = -20.0  # dB RMS over the word, which sits with the -17 LUFS lines; peaks are held under -2 dB.

repo = Path(__file__).resolve().parents[2]
listed = json.loads((repo / "src/audio/coachVoices.json").read_text())["voices"]


def pitch(y, sr):
    f0, voiced, _ = librosa.pyin(y, fmin=65, fmax=500, sr=sr)
    return float(np.nanmedian(f0[voiced])) if voiced.any() else float("nan")


def usual(voice):
    """The median pitch of the voice's published drill intros."""
    clips = sorted((repo / "public/coach" / listed[voice]["dir"]).glob("intro_*.m4a"))[:12]
    out = []
    for clip in clips:
        raw = subprocess.run([FF, "-v", "error", "-i", str(clip), "-f", "f32le", "-ac", "1", "-ar", "24000", "-"], capture_output=True, check=True).stdout
        out.append(pitch(np.frombuffer(raw, np.float32), 24000))
    return float(np.nanmedian(out))


def cut(path):
    y, sr = sf.read(path, dtype="float32")
    y = y.mean(axis=1) if y.ndim > 1 else y
    hop = int(sr * HOP)
    rms = librosa.feature.rms(y=y, frame_length=hop * 4, hop_length=hop)[0]
    on = np.flatnonzero(20 * np.log10(rms / rms.max() + 1e-9) > -34)
    parts = [p for p in np.split(on, np.flatnonzero(np.diff(on) > 0.06 / HOP) + 1) if len(p) * HOP > 0.07]
    return sr, [y[max(0, int((p[0] * HOP - LEAD) * sr)):int((p[-1] * HOP + TAIL) * sr)] for p in parts]


def rate(words, sr, base):
    """How far a set of words sits from the voice's usual pitch and from each other in level; None if one can't be read."""
    off = [abs(12 * np.log2(pitch(w, sr) / base)) for w in words]
    loud = [20 * np.log10(np.sqrt(np.mean(w ** 2))) for w in words]
    return None if any(np.isnan(off)) else (max(off) + 0.3 * (max(loud) - min(loud)), off)


def short(w, sr):
    return len(w) / sr - LEAD - TAIL <= LONGEST


def best(voice, folder):
    base, ranked = usual(voice), []
    for path in sorted(folder.glob("count_[ab]*.flac")):
        sr, words = cut(path)
        if len(words) == 3 and all(short(w, sr) for w in words) and (r := rate(words, sr, base)):
            ranked.append((r[0], path.stem, sr, words, r[1]))
    if not ranked:
        # A voice that runs the count together has each word recorded alone as well.
        picked = []
        for word in WORDS:
            alone = [(sr, w[0], p.stem) for p in sorted(folder.glob(f"word_{word}*.flac")) for sr, w in [cut(p)] if len(w) == 1 and short(w[0], sr)]
            scored = [(r[0], sr, w, name) for sr, w, name in alone if (r := rate([w], sr, base))]
            if not scored:
                sys.exit(f"voice {voice}: no short take of {word}")
            picked.append(min(scored, key=lambda s: s[0]))
        sr, words = picked[0][1], [p[2] for p in picked]
        r = rate(words, sr, base)
        ranked.append((r[0], " ".join(p[3] for p in picked), sr, words, r[1]))
    score, name, sr, words, off = min(ranked, key=lambda r: r[0])
    print(f"voice {voice}: {name} of {len(ranked)} usable, semitones from its usual {base:.0f} Hz:", " ".join(f"{o:.1f}" for o in off))
    return sr, words


takes = {f"v{p.name}": p for p in Path(sys.argv[1]).iterdir() if p.is_dir()}
if set(takes) != set(listed):
    sys.exit(f"need every listed voice {sorted(listed)}, got {sorted(takes)}")
with tempfile.TemporaryDirectory() as tmp:
    digest = hashlib.sha256()
    for voice in sorted(takes):
        sr, words = best(voice, takes[voice])
        for word, y in zip(WORDS, words):
            y = y * 10 ** ((LEVEL - 20 * np.log10(np.sqrt(np.mean(y ** 2)))) / 20)
            y = y * min(1.0, 10 ** (-2 / 20) / np.abs(y).max())
            fade = int(sr * 0.03)
            y[-fade:] *= np.linspace(1, 0, fade)
            wav, out = Path(tmp) / "word.wav", Path(tmp) / f"{voice}-{word}.m4a"
            sf.write(wav, y, sr)
            subprocess.run([FF, "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", "40k", "-ac", "1", "-ar", "24000", "-map_metadata", "-1", "-fflags", "+bitexact", "-movflags", "+faststart", str(out)], check=True)
            wav.unlink()
            digest.update(out.name.encode() + out.read_bytes())
    root, folder = repo / "public/coach", f"count.{digest.hexdigest()[:8]}"
    for old in root.glob("count.*"):
        shutil.rmtree(old)
    shutil.copytree(tmp, root / folder)
(repo / "src/audio/coachCount.json").write_text(json.dumps({"dir": folder}) + "\n")
print(folder, sum(f.stat().st_size for f in (root / folder).iterdir()), "bytes")
