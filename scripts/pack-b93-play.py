"""Rebuild the single published B93 playback from the frozen step 492900 checkpoint.

Use requirements-play.txt and a trusted SuperMimic checkout. Pass a frozen run
directory containing config.json and latest.pt. Only simulated qpos and derived
display metadata are emitted. Use --check to compare without writing to the site.
"""
import argparse
import hashlib
import gzip
import importlib.util
import json
import os
from pathlib import Path
import sys

for k in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[k] = "1"

import numpy as np

SITE = Path(__file__).resolve().parents[1] / "docs"
REV = "d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0"
STEP = 492900
CHECKPOINT = "79a177d754767f894d6eae0a80f0d9d3578a5b86e8d6b92fecf9cdbce7b1f5a1"
ORDER = ["fight", "walk", "run", "patrol", "dive", "rise", "dance", "locomotion",
         "traffic", "reception", "coordination", "work"]


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("--run", type=Path, required=True, help="Frozen run containing config.json and latest.pt")
    parser.add_argument("--checkpoint", type=Path, help="Check this additional snapshot against the frozen run")
    parser.add_argument("--step", type=int, choices=[STEP], default=STEP)
    parser.add_argument("--sha256", type=str.lower, choices=[CHECKPOINT], default=CHECKPOINT)
    parser.add_argument("--check", action="store_true", help="Verify without replacing published files")
    args = parser.parse_args()
    if args.checkpoint and sha(args.checkpoint.read_bytes()) != CHECKPOINT:
        parser.error(f"Expected the frozen step {STEP} checkpoint")
    repo = args.repo.resolve()
    sys.path.insert(0, str(repo / "scripts"))
    from b93_play_policy import Simulator, mj, torch, read_snapshot
    if mj.__version__ != "3.3.3" or torch.__version__.split("+")[0] != "2.5.1":
        raise SystemExit("Use the MuJoCo and torch versions pinned in requirements-play.txt")
    helpers = importlib.util.spec_from_file_location("previews", Path(__file__).with_name("pack-motion-previews.py"))
    previews = importlib.util.module_from_spec(helpers)
    helpers.loader.exec_module(previews)
    folder = args.run.resolve()
    if sha(read_snapshot(folder / "latest.pt")) != CHECKPOINT:
        parser.error(f"Run directory does not contain the frozen step {STEP} checkpoint")
    sim = Simulator(folder)
    cfg, step = sim.cfg, sim.actor.step
    if (step, sim.actor.hash) != (STEP, CHECKPOINT):
        raise ValueError("Play step or checkpoint hash mismatch")
    if cfg["dt"] != .02 or not cfg["simulation_only"] or cfg["dataset"] != "b93_all_v5":
        raise ValueError("Expected 50 Hz B93 v5 simulation data")
    # Git can check out text files with CRLF on Windows. Check every other byte.
    deployed = (SITE / "model/xuandun_b93.xml").read_bytes()
    if cfg["source"]["robot"] not in {sha(deployed), sha(deployed.replace(b"\r\n", b"\n"))}:
        raise ValueError("Website MJCF differs from the training source")
    chain, offsets = previews.skeleton(cfg)
    out = SITE / "motions" / str(step)
    rows, thumbs, recordings = [], {}, {}
    for item in sorted(cfg["clips"],key=lambda x:(ORDER.index(x["group"]),x["id"]!="show-spin")):
        key = item["id"]
        sim.reset(key)
        ref = sim.seq["ref"]
        q = np.stack([sim.d.qpos.copy()] + [sim.tick() for _ in range(len(ref)-1)])
        if q.shape != (item["frames"], 38) or not np.isfinite(q).all():
            raise ValueError(f"Invalid Play output for {key}")
        high = np.abs(q[:,2]-ref[:,2]) > .25
        tilt = np.abs(2*np.sum(q[:,4:6]**2-ref[:,4:6]**2,axis=1)) > .8
        stop = np.flatnonzero(high | tilt)
        hit = int(stop[0]) if len(stop) else None
        reason = "" if hit is None else "高度、倾斜" if high[hit] and tilt[hit] else "高度" if high[hit] else "倾斜"
        # Float32 values are transposed by channel and byte for lossless gzip.
        f = q.astype("<f4")
        raw = gzip.compress(f.view("u1").T.copy().tobytes(),compresslevel=7,mtime=0)
        if np.max(np.abs(f-q)) >= .00001:
            raise ValueError(f"Insufficient recording precision for {key}")
        recordings[out / (key + ".bin")] = raw
        row = dict(id=key, title=item.get("title","前进行走"), series=item["group"], count=len(q),
                   checksum=sha(raw), npz=cfg["source"]["clips"][key], stop=hit, reason=reason,
                   jointRMSE=round(float(np.rad2deg(np.mean((q[:,7:]-ref[:,7:])**2)**.5)),4),
                   rootRMSE=round(float(np.mean(np.sum((q[:,:3]-ref[:,:3])**2,axis=1))**.5),5))
        rows.append(row)
        angle = -65 if item["group"] in ["walk","run","locomotion","fight"] else -32
        clip = dict(fps=50,angle=angle,rootWxyz=q[:,3:7].tolist(),
                    frames=np.column_stack([np.rad2deg(q[:,7:]),q[:,:3]*1000-[30,0,1055]]))
        thumbs[key] = previews.teaser(clip,np.array([30,0,1055]),chain,offsets)
        print(key,len(q),hit,reason,row["jointRMSE"],row["rootRMSE"],flush=True)
    if len(rows) != 64 or len(rows) != len(thumbs) or set(thumbs) != set(sim.seqs):
        raise ValueError("Play output and source clip sets differ")
    def dump(o):
        return json.dumps(o,ensure_ascii=False,separators=(',',':'))
    header = "// Generated by scripts/pack-b93-play.py with the repository's B93 Simulator.\n"
    release = dict(step=step, checkpoint=sim.actor.hash, revision=REV, joints=cfg["joints"], fps=50,
                   device="CPU", mujoco=mj.__version__, torch=torch.__version__.split("+")[0],
                   model=cfg["source"]["robot"])
    scripts = {
        out.parent / "verified-index.js": header+"export const release="+dump(release)+";\nexport const clips=[\n"+",\n".join(map(dump,rows))+"\n];\n",
        out.parent / "verified-thumbs.js": header+"export const previews="+dump(thumbs)+";\n",
    }
    if args.check:
        for path, raw in recordings.items():
            if path.read_bytes() != raw:
                raise SystemExit(f"Recording mismatch in {path}")
        for path, script in scripts.items():
            if path.read_text(encoding="utf8") != script:
                raise SystemExit(f"Metadata mismatch in {path}")
        return
    out.mkdir(exist_ok=True)
    for path, raw in recordings.items():
        path.write_bytes(raw)
    for path, script in scripts.items():
        path.write_text(script, encoding="utf8")


if __name__ == "__main__":
    main()
