"""Record the coach line library with Qwen3-TTS 1.7B (Apache 2.0): voices 2, 4, 5, 6.

VoiceDesign invents a new speaker on every call, so a whole library made with
it would drift from line to line. Instead the chosen audition takes
(made with VoiceDesign) are the reference, and the Base model clones that one
voice for every line. REF_DIR/v<N>.wav holds the reference audio and
REF_DIR/v<N>.txt its exact words. If REF_DIR also has v<N>-lift.wav and .txt (the
same voice, delighted), celebrations clone that one: the calm take reads them flat.

Takes are named <line>_<TAKE>.wav, take 1 by default; each take number has its own
seed. ONLY=all_clean,best_count-7 limits a run to those situations or lines. To re-roll
failures, pass the RE-ROLL list pick.py prints as ONLY, with the next TAKE.

Resumable: takes that already exist are skipped. Slow on CPU (minutes a clip),
so run it niced, in the background:

  env -u VIRTUAL_ENV nice -n 15 uv run --no-project --python 3.12 \
    --index https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match --with qwen-tts --with soundfile \
    python scripts/coach/gen_qwen.py 2 REF_DIR OUT_DIR
"""
import json, os, sys, time
from pathlib import Path

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

voice, refs, out = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
library = json.loads((Path(__file__).parent / "lines.json").read_text())
lines, delivery = library["lines"], library["delivery"]
take = int(os.environ.get("TAKE", "1"))
only = set(os.environ.get("ONLY", "").split(",")) - {""}
torch.set_num_threads(int(os.environ.get("THREADS", "3")))

# On a CPU with AVX2 only, PyTorch's bfloat16 matmuls are emulated: ~40 s
# per 12 Hz audio frame, 20-40 min a clip. float32 1.7B needs ~8 GB and swaps next
# to other work. int8 Linears are fast but the talker then never emits its stop
# token. Default "bf16w": weights stay bfloat16 in memory (~4 GB) and are widened
# to float32 per matmul, so every multiply runs on the fast float32 kernels.
# Measured on such a CPU: ~3 s an audio frame widening everything, see widen().
mode = os.environ.get("DTYPE", "bf16w")
size = os.environ.get("SIZE", "1.7B")
model = Qwen3TTSModel.from_pretrained(f"Qwen/Qwen3-TTS-12Hz-{size}-Base", device_map="cpu",
                                      dtype=torch.bfloat16 if mode == "bf16w" else getattr(torch, mode),
                                      attn_implementation="sdpa")


class WideLinear(torch.nn.Module):
    def __init__(self, lin):
        super().__init__()
        self.w = lin.weight.detach()  # unregistered, so .float() below leaves it bfloat16
        self.b = None if lin.bias is None else lin.bias.detach().float()

    def forward(self, x):
        return torch.nn.functional.linear(x, self.w.float(), self.b)


def widen(root):
    # Only the talker's 1.4B-parameter layers: they run once per frame. The small
    # code predictor runs 15 times a frame, so it's cheaper fully in float32.
    for mod in list(root.talker.model.layers.modules()):
        for name, child in list(mod.named_children()):
            if type(child) is torch.nn.Linear:
                setattr(mod, name, WideLinear(child))
    return root.float()


if mode == "bf16w":
    widen(model.model)
    model.model.speech_tokenizer.model.float()


def reference(name):
    return model.create_voice_clone_prompt(ref_audio=str(refs / f"{name}.wav"),
                                           ref_text=(refs / f"{name}.txt").read_text().strip())


calm = reference(f"v{voice}")
lift = reference(f"v{voice}-lift") if (refs / f"v{voice}-lift.wav").exists() else calm
for key, texts in lines.items():
    for i, text in enumerate(texts):
        name = f"{key}-{i}"
        path = out / f"{name}_{take}.wav"
        if (only and not {key, name} & only) or path.exists():
            continue
        t0 = time.time()
        torch.manual_seed(1000 * take + 7)
        # Cap at ~0.6 s a word plus 2 s (12 frames a second) so a take that never
        # stops can't run for an hour.
        cap = int(12 * (0.6 * len(text.split()) + 2))
        wavs, sr = model.generate_voice_clone(text=text, language="English", max_new_tokens=cap,
                                              voice_clone_prompt=lift if delivery[key] == "celebrate" else calm)
        # Renamed when complete: a half-written take would count as recorded and stop qa.py.
        part = path.with_suffix(".part")
        sf.write(part, wavs[0], sr, format="WAV")
        part.rename(path)
        print(path.stem, round(time.time() - t0, 1), "s", flush=True)
