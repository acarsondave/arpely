"""Check that every clip of a coach voice is said by the same person.

qa.py checks the words, the pauses and the pitch, but not who is speaking. A render that loses its speaker
passes all of that: Nora's and Theo's cheerful lines were once the same stranger. This compares each passing take
with the voice's own calm-instruction takes, using CAM++ speaker embeddings (cosine, 1 is identical).
  - A delivery fails when the median of its clips is under GROUP.
  - A clip fails on its own when it is under CLIP.
Clips under LONG seconds are too short to judge ("Nice."), so they pass or fail with their delivery.
Measured on five voices, 3,654 clips: right deliveries have medians of 0.79 and up, wrong ones 0.62 and down.
No right clip scored under 0.5, but about half of Nora's wrong ones scored over it. So the delivery check does the
work, and the clip check only catches a stray that is clearly someone else.
It can't tell when the calm takes themselves are the wrong voice: someone has to listen for that.
The score goes in qa.json as "voice"; publish.mjs refuses a passing clip without one. Run it after qa.py and before
pick.py, so pick.py only chooses among takes in the right voice.
Failed takes stay failed. Score the takes there are before adding re-recorded ones, or both share one median. After
changing a cut-off or the calm takes, touch the raw files to judge again and rerun qa.py.

  env -u VIRTUAL_ENV uv run --no-project --python 3.12 --with onnxruntime --with kaldi-native-fbank \
    --with huggingface-hub --with numpy python scripts/coach/speaker.py QA_DIR
"""
import json, os, subprocess, sys
from collections import defaultdict
from pathlib import Path

import kaldi_native_fbank as knf
import numpy as np
import onnxruntime as ort
from huggingface_hub import hf_hub_download

FF = os.environ.get("FFMPEG", "ffmpeg")
LONG, GROUP, CLIP = 1.2, 0.7, 0.5
WHY = "not the voice"

root = Path(sys.argv[1])
report_file = root / "qa.json"
report = json.loads(report_file.read_text())
opts = ort.SessionOptions()
opts.intra_op_num_threads = 2
net = ort.InferenceSession(hf_hub_download("inclusionAI/Ming-3.0-tts-0.5b", "campplus.onnx", revision="ffd36ab5764c39c7e5565dfed66a3aeeced58ab9"),
                           opts, providers=["CPUExecutionProvider"])


def embed(path):
    pcm = subprocess.run([FF, "-v", "error", "-i", str(path), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    o = knf.FbankOptions()
    o.frame_opts.dither, o.frame_opts.samp_freq, o.mel_opts.num_bins = 0, 16000, 80
    bank = knf.OnlineFbank(o)
    bank.accept_waveform(16000, np.frombuffer(pcm, np.float32).tolist())
    bank.input_finished()
    if not bank.num_frames_ready:
        sys.exit(f"{path}: too short to score")
    x = np.stack([bank.get_frame(i) for i in range(bank.num_frames_ready)])
    e = net.run(None, {net.get_inputs()[0].name: (x - x.mean(axis=0))[None].astype(np.float32)})[0].ravel()
    if not np.isfinite(e).all():
        sys.exit(f"{path}: no usable score")
    return e / np.linalg.norm(e)


# A take this check failed before stays failed, so it can't drag down the median of the takes recorded to replace it.
for r in report.values():
    r.pop("voice", None)
found = {name: embed(root / "pack" / f"{name}.m4a") for name, r in report.items() if r["ok"]}
calm = [e for name, e in found.items() if report[name]["tag"] == "calm-instruction" and report[name]["dur"] >= LONG]
if len(calm) < 10:
    sys.exit(f"only {len(calm)} calm clips to know the voice by, need 10")
own = np.mean(calm, axis=0)
# Again from the half nearest that mean, so a few strangers among the calm takes don't pull it their way.
own = np.mean(sorted(calm, key=lambda e: -float(e @ own))[: len(calm) // 2], axis=0)
own /= np.linalg.norm(own)

groups = defaultdict(list)
for name, e in found.items():
    report[name]["voice"] = round(float(e @ own), 2)
    groups[report[name]["tag"]].append(name)
for tag, names in sorted(groups.items()):
    scores = [report[n]["voice"] for n in names if report[n]["dur"] >= LONG]
    # With nothing long enough to judge, the short clips stand in: they score low, so this errs towards failing.
    middle = float(np.median(scores or [report[n]["voice"] for n in names]))
    for n in names:
        r = report[n]
        if middle < GROUP:
            r["why"].append(f"{WHY} ({tag} median {middle:.2f})")
        elif r["dur"] >= LONG and r["voice"] < CLIP:
            r["why"].append(f"{WHY} ({r['voice']:.2f})")
        r["ok"] = not r["why"]
    print(f"{tag:18} {middle:.2f} over {len(scores)} clips, {sum(not report[n]['ok'] for n in names)}/{len(names)} failed")
report_file.write_text(json.dumps(report, indent=1))
failed = [n for n in found if not report[n]["ok"]]
print(f"{len(found) - len(failed)}/{len(found)} clips are the voice")
print("RE-ROLL=" + ",".join(failed))
