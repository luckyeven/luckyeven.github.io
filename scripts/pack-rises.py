"""Convert the three B93 reference clips to the motion player's native tracks."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.spatial.transform import Rotation

HERE = Path(__file__).resolve().parent
WORKSPACE = HERE.parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--data", type=Path, default=WORKSPACE / "supermimic/data/b93_rise_v2")
parser.add_argument("--studio", type=Path, default=WORKSPACE / "B93-motion-studio")
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
sys.path.insert(0, str(args.studio / "src"))
import add_metadata
import kin
import mix_hits

# Frame numbers in the 50 Hz references. Both rolls end at the same prone pose.
PRONE = [
    (0, "俯卧"), (23, "双手撑地"), (53, "屈膝提髋"), (106, "左腿前收"),
    (144, "左手离地"), (154, "左脚落地"), (168, "左脚踩平"),
    (181, "右膝离地"), (189, "右手离地"), (211, "伸膝起身"),
    (243, "右脚跟进"), (283, "双脚着地"), (309, "站稳"),
]
ROLL = [(0, "仰卧"), (20, "屈膝"), (38, "转髋"), (64, "侧卧"),
        (85, "翻身"), (110, "双手支撑"), (131, "俯身落地")]


def convert(info):
    file = args.data / info["file"]
    assert hashlib.sha256(file.read_bytes()).hexdigest() == info["sha256"], file
    with np.load(file, allow_pickle=False) as src:
        fps = int(src["fps"])
        names = src["joint_names"].tolist()
        assert fps == 50 and sorted(names) == sorted(kin.NAMES)
        joints = src["joint_pos"].astype(float)[:, [names.index(j) for j in kin.NAMES]]
        xyz = src["root_pos_w"].astype(float) * 1000 - kin.BASE
        orientation = Rotation.from_quat(src["root_quat_w"], scalar_first=True)
    # Three.js uses intrinsic ZYX. Unwrap before interpolation through a roll.
    rpy = np.rad2deg(np.unwrap(orientation.as_euler("xyz"), axis=0))
    frames = np.c_[np.rad2deg(joints), xyz, rpy].round(6)
    assert frames.shape == (info["frames"], 37) and np.isfinite(frames).all()
    assert np.max(abs(np.diff(rpy, axis=0))) < 90
    recovered = Rotation.from_euler("xyz", frames[:, 34:], degrees=True)
    assert (orientation.inv() * recovered).magnitude().max() < 3e-8
    offset = len(frames) - 346
    assert offset == (0 if info["id"] == "rise-front" else 147)
    marks = (ROLL if offset else []) + [(f + offset, label) for f, label in PRONE]
    clip = dict(id=info["id"], title=info["title"], group="rise", fps=fps,
                period=(len(frames) - 1) / fps, loop=False, flight=None, cues=[],
                events=[dict(frame=f, label=l) for f, l in marks],
                sourceSha256=info["sha256"], key_time=(72 if offset else 152) / fps,
                angle=60 if info["id"] == "rise-right" else -60,
                # Roll references start head-first along +X, back dives end along -X.
                entryYaw={"rise-right": 180, "rise-left": -180}.get(info["id"], 0))
    # Camera and Foley follow the displayed mesh. Keep the unmodified reference
    # heights in the public frames for CSV and let the renderer settle the mesh.
    add_metadata.HZ = mix_hits.HZ = fps
    clip["frames"] = kin.settle(frames.copy()).tolist()
    add_metadata.viewdata(clip)
    samples = mix_hits.foley(clip)
    clip["frames"] = frames.tolist()
    audio = subprocess.run([
        mix_hits.ff, "-v", "error", "-nostdin", "-f", "s16le", "-ar", "48000",
        "-ac", "2", "-i", "pipe:0", "-c:a", "aac", "-profile:a", "aac_low",
        "-b:a", "160k", "-f", "adts", "pipe:1",
    ], input=samples.astype("<i2").tobytes(), stdout=subprocess.PIPE, check=True)
    return clip, base64.b64encode(audio.stdout).decode("ascii")


manifest = json.loads((args.data / "manifest.json").read_text(encoding="utf-8"))
clips, sfx = [], {}
for info in manifest["clips"]:
    if info["group"] == "rise":
        clip, sfx[info["id"]] = convert(info)
        clips.append(clip)
assert set(sfx) == {"rise-front", "rise-right", "rise-left"}
cmd = ["node", HERE / "pack-motions.cjs", args.studio / "data", "--rise-stdin"]
if args.check:
    cmd.append("--check")
subprocess.run(cmd, input=json.dumps(dict(clips=clips, sfx=sfx)).encode(), check=True)
