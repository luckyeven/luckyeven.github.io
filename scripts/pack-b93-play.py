"""Rebuild the single published B93 playback with the training repository's Play.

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
REV = "23875f311aa9ce45a14c4616f986a43e614c99d6"
STEP = 674200
CHECKPOINT = "584d63a17f75fcaba5e5f2b51b5f13dbc63ac3ba6868cb4497ba578e1ff69ee8"
ORDER = ["fight", "walk", "run", "patrol", "dive", "rise", "dance", "locomotion",
         "traffic", "reception", "coordination", "work", "flip"]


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
    from b93_play import Play
    from b93_play_policy import mj, torch, read_snapshot
    if mj.__version__ != "3.3.3" or torch.__version__.split("+")[0] != "2.5.1":
        raise SystemExit("Use the MuJoCo and torch versions pinned in requirements-play.txt")
    helpers = importlib.util.spec_from_file_location("previews", Path(__file__).with_name("pack-motion-previews.py"))
    previews = importlib.util.module_from_spec(helpers)
    helpers.loader.exec_module(previews)
    folder = args.run.resolve()
    if sha(read_snapshot(folder / "latest.pt")) != CHECKPOINT:
        parser.error(f"Run directory does not contain the frozen step {STEP} checkpoint")
    player = Play(folder)
    sim = player.sim
    indices = {c["id"]: i for i, c in enumerate(player.clips)}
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
        player.select(indices[key])
        ref = sim.seq["ref"]
        # Use the Play judge, including its 400 Hz contact checks for the final twist.
        q = np.empty((len(ref), sim.m.nq))
        q[0] = sim.d.qpos
        for i in range(1, len(ref)):
            player.tick()
            q[i] = sim.d.qpos
        if q.shape != (item["frames"], 38) or not np.isfinite(q).all():
            raise ValueError(f"Invalid Play output for {key}")
        hit, reason = player.stop, player.reason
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
        source = (repo / "data" / cfg["dataset"] / item["file"]).read_bytes()
        if sha(source) != row["npz"]:
            raise ValueError(f"Reference changed while packing {key}")
        recordings[out.parent / "v5" / item["file"]] = source
        if item.get("flight_frames") or item.get("flight_ranges"):
            row["referenceFlights"] = item.get("flight_ranges") or [item["flight_frames"]]
        if player.turn_report:
            t = player.turn_report
            row["turn"] = {k: t.get(k) for k in ("air_yaw_deg","takeoff_frame","contact_frame","passed","reasons")}
        rows.append(row)
        angle = -65 if item["group"] in ["walk","run","locomotion","fight","flip"] else -32
        clip = dict(fps=50,angle=angle,rootWxyz=q[:,3:7].tolist(),
                    frames=np.column_stack([np.rad2deg(q[:,7:]),q[:,:3]*1000-[30,0,1055]]))
        thumbs[key] = previews.teaser(clip,np.array([30,0,1055]),chain,offsets)
        print(key,len(q),hit,reason,row["jointRMSE"],row["rootRMSE"],flush=True)
    if len(rows) != len(thumbs) or set(thumbs) != set(sim.seqs) or set(ORDER) != {r["series"] for r in rows}:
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
    for path, raw in recordings.items():
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(raw)
    for path, script in scripts.items():
        path.write_text(script, encoding="utf8")


if __name__ == "__main__":
    main()
