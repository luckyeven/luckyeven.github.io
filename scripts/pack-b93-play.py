"""Rebuild the B93 policy playback cache from a checked-out, trusted SuperMimic release.

Use the dependencies of requirements-play.txt. Run with the path to that checkout.
Inputs and the checkpoint stay off the website. Only simulated qpos and derived display
metadata are emitted. The integrator, action transformation and controller all come
from the same CPU Play class as on the desktop.

The default invocation rebuilds policy-*.js for the public checkpoint. To make a
separate verified-*.js set from a local checkpoint use:
  python scripts/pack-b93-play.py REPO --run RUN_DIR --checkpoint SNAPSHOT.pt \
      --step STEP --sha256 HASH
No checkpoint bytes are written to the site. Only use trusted inputs.
"""
import argparse
import hashlib
import gzip
import importlib.util
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

for k in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[k] = "1"

import numpy as np

SITE = Path(__file__).resolve().parents[1] / "docs"
REV = "d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0"
ORDER = ["fight", "walk", "run", "patrol", "dive", "rise", "dance", "locomotion",
         "traffic", "reception", "coordination", "work"]


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("--run", type=Path, help="Training run containing config.json")
    parser.add_argument("--checkpoint", type=Path, help="Frozen, trusted CPU Play checkpoint")
    parser.add_argument("--step", type=int)
    parser.add_argument("--sha256")
    args = parser.parse_args()
    custom = (args.run, args.checkpoint, args.step, args.sha256)
    if any(v is not None for v in custom) and not all(custom):
        parser.error("--run, --checkpoint, --step and --sha256 are required together")
    repo = args.repo.resolve()
    sys.path.insert(0, str(repo / "scripts"))
    from b93_play_policy import Simulator, mj, torch, read_snapshot
    if mj.__version__ != "3.3.3" or torch.__version__.split("+")[0] != "2.5.1":
        raise SystemExit("Use the MuJoCo and torch versions pinned in requirements-play.txt")
    helpers = importlib.util.spec_from_file_location("previews", Path(__file__).with_name("pack-motion-previews.py"))
    previews = importlib.util.module_from_spec(helpers)
    helpers.loader.exec_module(previews)
    if args.run:
        prefix = "verified"
        raw = read_snapshot(args.checkpoint.resolve())
        if sha(raw) != args.sha256.lower():
            raise ValueError("Frozen checkpoint hash mismatch")
        public = (SITE / "motions/policy-index.js").read_text(encoding="utf8")
        public_release = json.loads(public.split("export const release=", 1)[1].split(";", 1)[0])
        if args.step == public_release["step"]:
            raise ValueError("Refusing to replace the public checkpoint's playback cache")
        # Simulator expects these two filenames and reads both eagerly. A temporary
        # run directory avoids touching either the trainer or the bundled release.
        with TemporaryDirectory(prefix="b93-play-", dir=args.checkpoint.resolve().parent) as tmp:
            folder = Path(tmp)
            (folder / "latest.pt").write_bytes(raw)
            (folder / "config.json").write_bytes((args.run / "config.json").read_bytes())
            sim = Simulator(folder)
        expected = (args.step, args.sha256.lower())
    else:
        prefix = "policy"
        sim = Simulator(repo / "checkpoints/latest")
        expected = (sim.cfg["step"], sim.cfg["checkpoint_sha256"])
    cfg, step = sim.cfg, sim.actor.step
    if (step, sim.actor.hash) != expected:
        raise ValueError("Play step or checkpoint hash mismatch")
    if cfg["dt"] != .02 or not cfg["simulation_only"] or cfg["dataset"] != "b93_all_v5":
        raise ValueError("Expected 50 Hz B93 v5 simulation data")
    # Git can check out text files with CRLF on Windows. Check every other byte.
    deployed = (SITE / "model/xuandun_b93.xml").read_bytes()
    if cfg["source"]["robot"] not in {sha(deployed), sha(deployed.replace(b"\r\n", b"\n"))}:
        raise ValueError("Website MJCF differs from the training source")
    chain, offsets = previews.skeleton(cfg)
    out = SITE / "motions" / str(step)
    out.mkdir(exist_ok=True)
    rows, thumbs = [], {}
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
        (out / (key + ".bin")).write_bytes(raw)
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
    if len(rows) != len(thumbs) or set(thumbs) != set(sim.seqs):
        raise ValueError("Play output and source clip sets differ")
    def dump(o):
        return json.dumps(o,ensure_ascii=False,separators=(',',':'))
    header = "// Generated by scripts/pack-b93-play.py with the repository's B93 Simulator.\n"
    release = dict(step=step, checkpoint=sim.actor.hash, revision=REV, joints=cfg["joints"], fps=50)
    if args.run:
        release.update(device="CPU", mujoco=mj.__version__, torch=torch.__version__.split("+")[0],
                       platform=sys.platform, model=cfg["source"]["robot"])
    (out.parent / f"{prefix}-index.js").write_text(header+"export const release="+dump(release)+";\nexport const clips=[\n"+",\n".join(map(dump,rows))+"\n];\n",encoding="utf8")
    (out.parent / f"{prefix}-thumbs.js").write_text(header+"export const previews="+dump(thumbs)+";\n",encoding="utf8")


if __name__ == "__main__":
    main()
