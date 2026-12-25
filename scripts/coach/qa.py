"""QA and encode one voice's coach clips.

For every clip: trim silence, normalise to -16 LUFS, then let Whisper read it
back with word timings and check that
  - every word was said (nothing dropped, clipped or invented),
  - each sentence break has a real pause (under 150 ms reads as one
    run-on phrase, "G to C start whenever you're ready"). Whisper often reports
    two words as touching when there's silence between them, so a short gap is
    measured in the audio, and a take whose pause really is short is re-rolled,
  - the clip doesn't end mid-word (loud final 40 ms in the raw take),
  - the pace is human (1.4 to 4.2 words a second; short lines only the top).
    A take up to 15% too fast is slowed with ffmpeg atempo (pitch kept),
  - a celebration actually lifts ("23 changes" was once read flat):
    the median pitch of its "!" sentences sits at least RISE semitones above
    the voice's calm-instruction median. Run over the whole voice, since the
    baseline comes from its calm clips,
  - no clip strays more than STRAY semitones from that median. Where pyin
    hears no pitch (short, breathy lines) Praat measures it, and a clip neither
    can read fails: it used to pass unmeasured.
Value lines (values.mjs: one whole sentence per count, tempo, streak or chord
pair) are checked the same way; Whisper's digits are read back as words.
With SECOND=medium.en, a small.en mismatch gets a second opinion before the
clip fails: small.en mishears lone short words ("Ear" as "air").
Passing clips are encoded as AAC .m4a (plays in every browser, Safari
included). Failures are listed so they can be re-rolled.

  env -u VIRTUAL_ENV uv run --no-project --python 3.12 --with faster-whisper --with soundfile \
    --with librosa --with praat-parselmouth python scripts/coach/qa.py VOICE_DIR      # reads VOICE_DIR/raw, writes norm/, pack/, qa.json
"""
import json, os, re, subprocess, sys
from pathlib import Path

import numpy as np
import librosa
import parselmouth
import soundfile as sf
from faster_whisper import WhisperModel

FF = os.environ.get("FFMPEG", "ffmpeg")
GAP = 0.15
TRIM = ("silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,"
        "areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse,"
        "afade=t=in:d=0.01,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000")

root = Path(sys.argv[1])
raw, norm, pack = root / "raw", root / "norm", root / "pack"
norm.mkdir(exist_ok=True)
pack.mkdir(exist_ok=True)
here = Path(__file__).parent
library = json.loads((here / "lines.json").read_text())
values = json.loads(subprocess.run(["node", str(here / "values.mjs"), "--json"], capture_output=True, check=True, text=True).stdout)
# Every clip as name -> (text, delivery tag): situation lines are <key>-<i>, value lines keep their id.
clips = {f"{key}-{i}": (text, library["delivery"][key]) for key, texts in library["lines"].items() for i, text in enumerate(texts)}
clips |= {name: (v["text"], v["delivery"]) for name, v in values.items()}
if os.environ.get("ONLY"):
    clips = {n: c for n, c in clips.items() if re.fullmatch(os.environ["ONLY"], n)}
# Whisper writes US spellings and can't hear the difference between homophones.
SAME = {"practise": "practice", "colour": "color", "cord": "chord", "cords": "chords", "high": "hi",
        "alright": "all right", "okay": "ok", "hm": "hmm", "onto": "on to",
        "knew": "new", "everyone": "every one", "breaks": "break's"}
ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def spoken(n):
    """Whisper writes "23" for "twenty-three": compare both as words (same rule as values.mjs)."""
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (f" {ONES[n % 10]}" if n % 10 else "")
    return f"{ONES[n // 100]} hundred" + (f" and {spoken(n % 100)}" if n % 100 else "")


# Some voices say "you are" where the line is written "you're". Both are right, so both sides are compared in full.
# Not "'s" or "'d": those are short for more than one word.
FULL = {"'re": "are", "'m": "am", "'ve": "have", "'ll": "will"}


def tokens(s):
    # Whisper writes a chord pair "G to C" as "G2C" or "G-2-C".
    s = re.sub(r"\b([A-Ga-g])[\s-]*2[\s-]*([A-Ga-g])\b", r"\1 to \2", s)
    s = re.sub(r"\d+", lambda m: spoken(int(m.group())) if int(m.group()) < 1000 else m.group(), s.lower())
    return " ".join(SAME.get(w, w) for w in re.sub(r"[^a-z0-9' ]", " ", s).split()).split()


def words(s):
    # "One hundred" is as often said "a hundred".
    s = re.sub(r"\ba hundred\b", "one hundred", s.lower())
    return re.sub(r"\b([a-z]+)('re|'m|'ve|'ll)\b", lambda m: f"{m[1]} {FULL[m[2]]}", " ".join(tokens(s))).split()


RISE = 1.0  # semitones a celebration's "!" sentences sit above the calm median
# Semitones from the calm median that no clip in its own voice strays past: in 5,871 takes of three voices all but
# five stay within 11.1, and those five jump to 21 and more. Those squeak, or the pitch reading failed; re-roll either.
STRAY = 12


def pitch(path, spans=None):
    """Median voiced F0 in Hz of a clip, or of the given [start, end] spans in seconds."""
    y, sr = librosa.load(path, sr=16000)
    f0, voiced, _ = librosa.pyin(y, fmin=65, fmax=500, sr=sr, frame_length=1024)
    t = librosa.times_like(f0, sr=sr, hop_length=256)
    keep = voiced & ~np.isnan(f0)
    if spans:
        keep &= np.any([(t >= a) & (t <= b) for a, b in spans], axis=0)
    if keep.any():
        return float(np.median(f0[keep]))
    if len(y) < 0.05 * sr:  # Praat refuses a clip this short.
        return None
    track = parselmouth.Sound(y.astype(float), sr).to_pitch_ac(time_step=0.01, pitch_floor=65, pitch_ceiling=500)
    f0, t = track.selected_array["frequency"], track.xs()
    keep = f0 > 0
    if spans:
        keep &= np.any([(t >= a) & (t <= b) for a, b in spans], axis=0)
    return float(np.median(f0[keep])) if keep.any() else None


def unread(r):
    """Did a clip with no fault but its pitch, or its "!" sentences, get no pitch reading?"""
    sound = all(w.startswith(("flat celebration", "stray pitch")) for w in r["why"])
    return sound and not (r["f0"] and r.get("f0_bang", True))


model = WhisperModel("small.en", device="cpu", compute_type="int8")
PACE, MAX_STRETCH = 4.2, 1.15
# SECOND=medium.en (~1.5 GB download) re-checks small.en mismatches; unset, they fail.
SECOND = os.environ.get("SECOND")
_second = []


def second():
    if not _second:
        _second.append(WhisperModel(SECOND, device="cpu", compute_type="int8"))
    return _second[0]


def render(src, dst, chain):
    subprocess.run([FF, "-v", "error", "-y", "-i", str(src), "-af", chain, "-ac", "1", str(dst)], check=True)
    return subprocess.run([FF, "-v", "error", "-i", str(dst), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                          capture_output=True, check=True).stdout


def listen(asr, pcm):
    segs, _ = asr.transcribe(np.frombuffer(pcm, np.float32), beam_size=5, word_timestamps=True)
    heard = [w for s in segs for w in s.words]
    return heard, " ".join(w.word.strip() for w in heard)


QUIET = -40  # dB under the clip's loud frames: low enough that a soft "f" or "h" isn't silence


def silences(pcm, a, b):
    """Silences of at least GAP between a and b seconds, as (start, end). The clip's own lead and tail don't count."""
    y = np.frombuffer(pcm, np.float32)
    frames = y[: len(y) // 160 * 160].reshape(-1, 160)  # 10 ms at 16 kHz
    rms = np.sqrt((frames ** 2).mean(axis=1))
    quiet = 20 * np.log10(rms / (np.percentile(rms, 90) or 1) + 1e-9) < QUIET
    edges = np.flatnonzero(np.diff(np.concatenate([[0], quiet.astype(int), [0]])))
    return [(i / 100, j / 100) for i, j in zip(edges[::2], edges[1::2])
            if i > 0 and j < len(quiet) and (j - i) / 100 >= GAP and j / 100 > a and i / 100 < b]


def has_pause(pcm, near, before, after):
    """Is there a real pause around `near` s, with exactly `before` said ahead of it and `after` behind? A short one
    isn't widened: the silence inside a "t" looks the same, and Whisper reads a word cut there as if it were whole."""
    for a, b in silences(pcm, near - 0.45, near + 0.6):
        cut = int((a + b) / 2 * 16000) * 4
        if words(listen(model, pcm[:cut])[1]) == before and words(listen(model, pcm[cut:])[1]) == after:
            return True
    return False


def spans_of(heard, sentences):
    """(start, end, is it a "!") per sentence. The read-back matched, so the words Whisper heard line up one to one
    with ours: a sentence runs from its first word to its last. Words are counted over the text so far, not per
    token: "C2" and "G" only read as "C to G" together."""
    hw = []
    for i, t in enumerate(heard, 1):
        so_far = words(" ".join(w.word.strip() for w in heard[:i]))
        hw += [(t.start, t.end)] * (len(so_far) - len(hw))
    spans, n = [], 0
    for sentence in sentences:
        k = len(words(sentence))
        spans.append((hw[n][0], hw[n + k - 1][1], sentence.endswith("!")))
        n += k
    return spans


report_file = root / "qa.json"
report = json.loads(report_file.read_text()) if report_file.exists() else {}

# Best-of-N libraries hold every take as <clip>_<n>.flac: each take is QA'd under its own name
# and pick.py keeps the best per clip. A single-take voice keeps raw/<clip>.wav.
sources = {}
for p in sorted(raw.glob("*")):
    if p.suffix not in (".wav", ".flac"):
        continue
    if p.stem in clips:
        sources[p.stem] = (p, clips[p.stem])
    elif (m := re.fullmatch(r"(.+)_(\d+)", p.stem)) and m[1] in clips:
        sources[p.stem] = (p, clips[m[1]])
covered = {re.sub(r"_\d+$", "", n) if n not in clips else n for n in sources}
for name in clips.keys() - covered:
    report[name] = {"ok": False, "why": ["missing"]}

for name, (src, (text, tag)) in sources.items():
    out, dst = pack / f"{name}.m4a", norm / f"{name}.wav"
    # Resumable: a checked take, passed or failed, is redone only when its raw file is newer, or when it was
    # misheard and SECOND hasn't listened yet, or when its pitch was never read. After changing how words compare (SAME, FULL, words()), touch the raw files it should recheck.
    old = report.get(name, {})
    unheard = SECOND and any(w.startswith("heard:") and SECOND not in w for w in old.get("why", []))
    if dst.exists() and dst.stat().st_mtime > src.stat().st_mtime and "f0" in old and not unheard and not unread(old):
        continue
    # Forgotten until its check and encode are done, so a crash in between can't leave the old verdict standing.
    if report.pop(name, None):
        report_file.write_text(json.dumps(report, indent=1))
    why = []
    audio, sr = sf.read(src, dtype="float32", always_2d=True)
    mono = audio.mean(axis=1)
    peak = float(np.abs(mono).max()) or 1.0
    tail = mono[-int(0.04 * sr):]
    tail_db = 20 * np.log10(float(np.sqrt((tail ** 2).mean())) / peak + 1e-9)
    if tail_db > -28:
        why.append(f"ends mid-sound ({tail_db:.0f} dB)")
    pcm = render(src, dst, TRIM)
    rate = len(tokens(text)) / max(len(pcm) / 4 / 16000, 0.1)  # As written: "you're" is one word to say.
    # A short line said a touch fast is slowed (pitch kept) rather than re-rolled:
    # re-rolls of the same text come out just as quick. Past MAX_STRETCH it's re-rolled.
    stretched = 1.0
    if PACE < rate <= PACE * MAX_STRETCH:
        stretched = PACE / rate * 0.97
        pcm = render(src, dst, f"{TRIM},atempo={stretched:.3f}")
    heard, said = listen(model, pcm)
    if words(said) != words(text):
        # Second opinion: small.en mishears single short words in isolation
        # ("Ear" as "air", "Breather" as "Brother"). Only a take that a bigger model
        # also gets wrong is failed.
        heard, said2 = listen(second(), pcm) if SECOND else (heard, said)
        if words(said2) != words(text):
            why.append(f"heard: {said}" + (f" / {SECOND}: {said2}" if SECOND else ""))
    sentences = re.findall(r"[^.!?]+[.!?]", text)
    bangs = []
    if not why:
        spans = spans_of(heard, sentences)
        # Every sentence break needs a real pause.
        for i, ((_, end, _b), (start, _, _c)) in enumerate(zip(spans, spans[1:]), 1):
            if start - end >= GAP:
                continue
            if not has_pause(pcm, end, words(" ".join(sentences[:i])), words(" ".join(sentences[i:]))):
                why.append(f"{int((start - end) * 1000)} ms between sentences at {end:.2f} s")
        bangs = [(a, b) for a, b, bang in spans if bang]
    dur = len(pcm) / 4 / 16000
    rate = len(tokens(text)) / max(dur, 0.1)
    # A two-word line ("Good ear.") carries a fixed lead and tail, so only the upper bound applies.
    if rate > PACE or (rate < 1.4 and len(tokens(text)) > 3):
        why.append(f"pace {rate:.1f} words/s")
    report[name] = {"ok": not why, "dur": round(dur, 2), "why": why, "tag": tag, "f0": pitch(dst)}
    if tag == "celebrate" and bangs:
        report[name]["f0_bang"] = pitch(dst, bangs)
    if stretched != 1.0:
        report[name]["tempo"] = round(stretched, 3)
    if why:
        out.unlink(missing_ok=True)
    else:
        subprocess.run([FF, "-v", "error", "-y", "-i", str(dst), "-c:a", "aac", "-b:a", "32k", "-ac", "1",
                        "-ar", "24000", "-movflags", "+faststart", str(out)], check=True)
    report_file.write_text(json.dumps(report, indent=1))

# Every clip stays near the voice's calm teaching pitch, and celebrations must lift above it.
calm = [r["f0"] for r in report.values() if r.get("tag") == "calm-instruction" and r.get("ok") and r.get("f0")]
if calm:
    base = float(np.median(calm))
    for name, r in report.items():
        if name in sources and unread(r):  # Only a clip this run could measure.
            r["why"].append("no pitch reading")
            r["ok"] = False
            (pack / f"{name}.m4a").unlink(missing_ok=True)
        if not r.get("f0"):
            continue
        r["why"] = [w for w in r["why"] if not w.startswith(("flat celebration", "stray pitch"))]
        above = [12 * np.log2(hz / base) for hz in (r["f0"], r.get("f0_bang")) if hz]
        far = max(above, key=abs)
        off = [f"stray pitch ({far:.1f} st from calm)"] if abs(far) > STRAY else []
        if r.get("f0_bang"):
            r["rise"] = round(above[1], 2)
            if r["rise"] < RISE:
                off.append(f"flat celebration ({r['rise']} st over calm)")
        r["why"] += off
        if off:
            (pack / f"{name}.m4a").unlink(missing_ok=True)
        r["ok"] = not r["why"]
        if r["ok"] and not (pack / f"{name}.m4a").exists():
            subprocess.run([FF, "-v", "error", "-y", "-i", str(norm / f"{name}.wav"), "-c:a", "aac", "-b:a", "32k",
                            "-ac", "1", "-ar", "24000", "-movflags", "+faststart", str(pack / f"{name}.m4a")], check=True)
    print(f"calm median {base:.0f} Hz over {len(calm)} clips")

report_file.write_text(json.dumps(report, indent=1))
failed = [name for name, r in report.items() if not r["ok"]]
size = sum(p.stat().st_size for p in pack.glob("*.m4a"))
print(f"{len(report) - len(failed)}/{len(report)} passed, pack {size / 1e6:.2f} MB")
print("RE-ROLL=" + ",".join(failed))
for name in failed:
    print(name, report[name]["why"])
