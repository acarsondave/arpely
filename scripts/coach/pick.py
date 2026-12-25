"""Keep the best QA'd take of every coach clip.

A best-of-N library is QA'd take by take (qa.py names them <clip>_<n>). This writes a voice folder
level.py and then publish.mjs can read: qa.json keyed by clip, pack/<clip>.m4a holding the chosen take, and
norm/<clip>.wav linking to its uncompressed one, which level.py encodes from.
Pick: a passing take; a celebration takes the biggest "!" pitch lift, any other line the passing take nearest the
median length (neither rushed nor dragged). A clip with no passing take is recorded as failed with the complaints of
its least-bad take, so publish.mjs leaves it out and the list shows what to re-roll.
Takes that are the same recording are reported: they mean the renderer ignored its seed, so re-rolling changes nothing.

  python3 scripts/coach/pick.py QA_DIR OUT_DIR     # QA_DIR holds raw/, and qa.json, norm/ and pack/ from qa.py
"""
import hashlib, json, re, shutil, statistics, sys
from collections import defaultdict
from pathlib import Path

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
report = json.loads((src / "qa.json").read_text())
takes = defaultdict(dict)
for name, r in report.items():
    m = re.fullmatch(r"(.+)_(\d+)", name)
    if m:
        takes[m[1]][name] = r
    elif r.get("why") == ["missing"]:
        takes.setdefault(name, {})
    else:  # A single take kept under the clip's own name (raw/<clip>.wav).
        takes[name][name] = r

if src.resolve() == dst.resolve():
    sys.exit("OUT_DIR has to be a different folder from QA_DIR")
for kind in ("pack", "norm"):
    (dst / kind).mkdir(parents=True, exist_ok=True)
(dst / "qa.json").unlink(missing_ok=True)  # Its scores belong to the clips about to be replaced.
out, failed = {}, []
for clip, group in sorted(takes.items()):
    ok = {k: r for k, r in group.items() if r["ok"] and (src / "pack" / f"{k}.m4a").exists()}
    if not ok:
        worst = min(group, key=lambda k: len(group[k]["why"]), default=None)
        out[clip] = {"ok": False, "why": group[worst]["why"] if worst else ["missing"], "take": worst}
        failed.append(clip)
        continue
    if any(r.get("tag") == "celebrate" for r in ok.values()):
        best = max(ok, key=lambda k: ok[k].get("rise", -99))
    else:
        mid = statistics.median(r["dur"] for r in ok.values())
        best = min(ok, key=lambda k: abs(ok[k]["dur"] - mid))
    out[clip] = {**ok[best], "take": best}
    shutil.copyfile(src / "pack" / f"{best}.m4a", dst / "pack" / f"{clip}.m4a")
    link = dst / "norm" / f"{clip}.wav"
    link.unlink(missing_ok=True)
    link.symlink_to((src / "norm" / f"{best}.wav").resolve(strict=True))

(dst / "qa.json").write_text(json.dumps(out, indent=1))
print(f"{len(out) - len(failed)}/{len(out)} clips have a passing take")
raw = defaultdict(list)
for f in [f for f in (src / "raw").glob("*") if f.suffix in (".flac", ".wav")]:
    raw[re.sub(r"_\d+$", "", f.stem)].append(hashlib.md5(f.read_bytes()).hexdigest())
if not raw:
    print("No takes in raw/, so repeated recordings weren't checked")
repeated = sorted(clip for clip, takes_of in raw.items() if len(set(takes_of)) < len(takes_of))
if repeated:
    print(f"{len(repeated)} clips have takes that are the same recording (check the render seed): {','.join(repeated[:10])}")
print("RE-ROLL=" + ",".join(failed))
