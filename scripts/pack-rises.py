"""Convert the three B93 reference clips to the motion player's native tracks."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET

import numpy as np
from scipy.spatial.transform import Rotation

HERE = Path(__file__).resolve().parent
WORKSPACE = HERE.parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--data", type=Path, default=WORKSPACE / "supermimic/data/b93_brace_preview")
parser.add_argument("--studio", type=Path, default=WORKSPACE / "B93-motion-studio")
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
sys.path.insert(0, str(args.studio / "src"))
import add_metadata
import kin
import mix_hits

# The studio provides the original 18 takes and the FK routines. Only the
# simulation limits and pelvis shell differ from the original stage model.
site = HERE.parent / "docs/model"
urdf = ET.parse(site / "xuandun_b93.urdf").getroot()
bounds = {}
for joint in urdf.findall("joint"):
    limit = joint.find("limit")
    bounds[joint.get("name")] = [float(limit.get(k)) for k in ("lower", "upper")]
limits = np.array([bounds[j] for j in kin.NAMES])
for tree in (kin.xml, urdf):
    for limit in tree.findall("joint/limit"):
        limit.attrib.pop("lower")
        limit.attrib.pop("upper")
assert ET.tostring(kin.xml) == ET.tostring(urdf), "Studio and website kinematics differ"
kin.DATA = site
kin.HULL[:] = kin.hulls()
titles = {"rise-front": "俯卧撑起", "rise-right": "仰卧右翻起身", "rise-left": "仰卧左翻起身"}


def continuous_rpy(orientation, yaw):
    # The hips pass through vertical repeatedly. Ordinary unwrap cannot remove
    # the paired 180-degree roll/yaw jumps when pitch crosses 90 degrees.
    rpy = orientation.as_euler("xyz", degrees=True)
    prev = np.array([0, -90 if yaw else 90, -yaw])
    for row in rpy:
        x, y, z = row
        candidates = np.array([row, (x + 180, 180 - y, z + 180)])
        candidates += 360 * np.rint((prev - candidates) / 360)
        prev = min(candidates, key=lambda v: np.linalg.norm(v - prev))
        row[:] = prev
    return rpy


def convert(name):
    file = args.data / (name + ".npz")
    with np.load(file, allow_pickle=False) as src:
        fps = int(src["fps"])
        names = src["joint_names"].tolist()
        assert fps == 50 and sorted(names) == sorted(kin.NAMES)
        assert src["concept"].item() and src["model"].item() == "xuandun_b93_k135.xml"
        q = src["qpos"]
        assert q.shape == (386 if name == "rise-front" else 534, 38)
        joints = q[:, 7:][:, [names.index(j) for j in kin.NAMES]]
        assert (joints >= limits[:, 0] - 1e-6).all() and (joints <= limits[:, 1] + 1e-6).all()
        xyz = q[:, :3] * 1000 - kin.BASE
        orientation = Rotation.from_quat(q[:, 3:7], scalar_first=True)
        marks = list(zip(src["event_frames"].tolist(), src["event_names"].tolist(), strict=True))
        assert marks[0][0] == 0 and marks[-1][0] < len(q) and all(a[0] < b[0] for a, b in zip(marks, marks[1:]))
    # Roll references start head-first along +X, back dives end along -X.
    yaw = {"rise-right": 180, "rise-left": -180}.get(name, 0)
    rpy = continuous_rpy(orientation, yaw)
    frames = np.c_[np.rad2deg(joints), xyz, rpy].round(6)
    assert np.isfinite(frames).all() and np.max(abs(np.diff(rpy, axis=0))) < 90
    recovered = Rotation.from_euler("xyz", frames[:, 34:], degrees=True)
    assert (orientation.inv() * recovered).magnitude().max() < 3e-8
    hold = next(f for f, label in marks if label == "四点停稳")
    clip = dict(id=name, title=titles[name], group="rise", fps=fps,
                period=(len(frames) - 1) / fps, loop=False, flight=None, cues=[],
                events=[dict(frame=f, label=l) for f, l in marks],
                sourceSha256=hashlib.sha256(file.read_bytes()).hexdigest(),
                key_time=(72 if yaw else hold) / fps,
                angle=60 if name == "rise-right" else -60, entryYaw=yaw)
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


clips, sfx = [], {}
for name in titles:
    clip, sfx[name] = convert(name)
    clips.append(clip)
hulls = [h.ravel().tolist() for h in kin.HULL]
cmd = ["node", HERE / "pack-motions.cjs", args.studio / "data", "--rise-stdin"]
if args.check:
    cmd.append("--check")
subprocess.run(cmd, input=json.dumps(dict(clips=clips, sfx=sfx, hulls=hulls)).encode(), check=True)
