"""Import the exact, approved B93-02 samples, never the review notes or user data."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation

HERE = Path(__file__).resolve().parent
SITE = HERE.parent / "docs/model"
WORK = HERE.parents[1]
GROUPS = dict(D="dance", L="locomotion", T="traffic", G="reception", P="coordination", W="work")
ANGLE = {"L01":-63, "L02":-63, "L03":-13, "L04":13, "L09":22, "L10":-22,
         "L11":-28, "L12":28, "D03":18, "T01":-24, "T02":-12, "T03":-24,
         "T04":24, "W01":-48, "W02":-48, "W03":-47, "W04":-30, "P02":-34}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--review", type=Path, default=WORK / "B93-review-02")
parser.add_argument("--studio", type=Path, default=WORK / "B93-motion-studio")
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
sys.dont_write_bytecode = True
sys.path[:0] = [str(args.review), str(args.studio / "src")]
import approved
import add_metadata
import kin
import mix_hits

ffmpeg = os.environ.get("FFMPEG") or shutil.which("ffmpeg")
if not ffmpeg:
    from imageio_ffmpeg import get_ffmpeg_exe
    ffmpeg = get_ffmpeg_exe()

index = json.loads((args.review / "manifest.json").read_text("utf-8"))
entries = approved.select(args.review, approved.review()[1])["clips"]
if len(entries) != len(index["clips"]) or len(entries) != 40:
    raise ValueError("All 40 current reviewed sources must have explicit approval")
rows = {c["id"]: c for c in index["clips"]}
site_xml = (SITE / "xuandun_b93.urdf").read_text("utf8")
assert hashlib.sha256(site_xml.encode()).hexdigest() == index["assets"]["xuandun_b93.urdf"]
urdf = ET.fromstring(site_xml)
bounds = np.array([[float(j.find("limit").get(k)) for k in ("lower","upper")] for j in urdf.findall("joint")])
assert [j.get("name") for j in urdf.findall("joint")] == kin.NAMES == index["joint_names"]
for tree in (kin.xml, urdf):
    for limit in tree.findall("joint/limit"):
        limit.attrib.pop("lower")
        limit.attrib.pop("upper")
assert ET.tostring(kin.xml) == ET.tostring(urdf), "Studio and website kinematics differ"
kin.DATA = SITE
kin.HULL[:] = kin.hulls()
add_metadata.HZ = mix_hits.HZ = 50


def convert(entry):
    key = entry["id"]
    src = args.review / "clips" / entry["file"]
    row = rows[key]
    assert entry["sha256"] == hashlib.sha256(src.read_bytes()).hexdigest()
    with np.load(src, allow_pickle=False) as data:
        assert data["joint_names"].tolist() == kin.NAMES
        hz = data["fps"].item()
        assert hz == 50
        joints = data["joint_pos"].astype(float)
        assert (joints >= bounds[:,0] - 1e-6).all() and (joints <= bounds[:,1] + 1e-6).all()
        xyz = data["root_pos_w"].astype(float)*1000 - kin.BASE
        wxyz = data["root_quat_w"].astype(float)
        wxyz /= np.linalg.norm(wxyz,axis=1,keepdims=True)
        assert np.min(np.sum(wxyz[1:]*wxyz[:-1],axis=1)) > 0
        rotation = Rotation.from_quat(wxyz[:,[1,2,3,0]])
    rpy = rotation.as_euler("xyz", degrees=True)
    frames = np.column_stack((np.rad2deg(joints),xyz,rpy)).round(6)
    assert frames.shape == (row["frames"], 37) and np.isfinite(frames).all()
    assert abs(np.diff(rpy,axis=0)).max() < 90
    assert (rotation.inv()*Rotation.from_euler("xyz",frames[:,34:],degrees=True)).magnitude().max() < 3e-8
    cues = row["cues"]
    events = [[0,"预备"], *cues, [len(frames)-1,"收势"]]
    assert all(a[0] < b[0] for a,b in zip(events,events[1:]))
    # Use a frame with a measurable limb excursion for the menu silhouette.
    key_frame = int(np.linalg.norm(joints-joints[0],axis=1).argmax())
    clip = dict(id=key,title=row["title"],group=GROUPS[key[0]],batch=index["batch"],
                fps=hz,period=(len(frames)-1)/hz,loop=False,flight=None,
                events=[dict(frame=i,label=s) for i,s in events],cues=cues,
                sourceSha256=entry["sha256"],angle=ANGLE.get(key,-28),
                key_time=key_frame/hz,frames=kin.settle(frames.copy()).tolist(),
                rootWxyz=wxyz.round(10).tolist(),travel=True,height=1.92,reach=.81)
    if row["bpm"]:
        clip["bpm"] = row["bpm"]
    add_metadata.viewdata(clip)
    # The camera follows horizontal travel only. Arm waves must not drag
    # the target side to side or pump the horizon up and down.
    track = gaussian_filter1d(xyz[:,:2]+kin.BASE[:2],hz*.32,axis=0,mode="nearest")
    if key[0] not in "DL":
        track[:] = 0
    clip["look"] = np.column_stack((track,np.full(len(track),950.))).round(2).tolist()
    # Generate only original motor and foot contact sounds from the trajectory.
    # Ground settling is local to the rendered mesh. Export unshifted source poses.
    samples = mix_hits.foley(clip)
    clip["frames"] = frames.tolist()
    assert samples.shape[1] == 2 and np.any(samples)
    encoded = subprocess.run([
        ffmpeg, "-v","error","-nostdin","-f","s16le","-ar","48000","-ac","2",
        "-i","pipe:0","-c:a","aac","-profile:a","aac_low","-b:a","96k","-f","adts","pipe:1",
    ],input=samples.astype("<i2").tobytes(),stdout=subprocess.PIPE,check=True)
    return clip, base64.b64encode(encoded.stdout).decode("ascii")


payload = dict(joints=kin.NAMES,base=kin.BASE.tolist(),clips=[],sfx={})
for entry in entries:
    clip, payload["sfx"][entry["id"]] = convert(entry)
    payload["clips"].append(clip)
    print(clip["id"],clip["title"],len(clip["frames"]),flush=True)
cmd = ["node", str(HERE / "pack-motions.cjs"), str(args.studio / "data"), "--approved-stdin"]
if args.check:
    cmd.append("--check")
subprocess.run(cmd,input=json.dumps(payload,ensure_ascii=False,allow_nan=False).encode(),check=True)
