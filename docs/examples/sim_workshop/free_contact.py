"""构造自由落体台架，或检查已有浮动基座 MJCF 的接触与地址。"""

import argparse
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

import mujoco
import numpy as np
from contract import DT

HERE = Path(__file__).resolve().parent


def floor_test_model(output):
    # URDF 的固定根要保留为 body，随后才有位置挂 freejoint。
    robot = ET.parse(HERE / "bench_leg.urdf")
    options = ET.SubElement(robot.getroot(), "mujoco")
    ET.SubElement(options, "compiler", fusestatic="false", discardvisual="true")
    with tempfile.TemporaryDirectory() as tmp:
        urdf = Path(tmp) / "floating.urdf"
        robot.write(urdf)
        model = mujoco.MjModel.from_xml_path(str(urdf))
        raw = Path(tmp) / "original.xml"
        mujoco.mj_saveLastXML(str(raw), model)
        tree = ET.parse(raw)
    world = tree.find("worldbody")
    pelvis = world.find("body[@name='base']")
    if pelvis is None:
        raise ValueError("根 body 未保留，检查 URDF 编译设置")
    pelvis.set("pos", "0 0 0.70")
    pelvis.insert(0, ET.Element("freejoint", name="base_free"))
    ET.SubElement(world, "geom", name="floor", type="plane", size="2 2 .1")
    opt = tree.find("option")
    if opt is None:
        opt = ET.SubElement(tree.getroot(), "option")
    opt.set("timestep", str(DT))
    ET.indent(tree)
    output.parent.mkdir(parents=True, exist_ok=True)
    tree.write(output, encoding="utf-8", xml_declaration=True)
    return output


def drop(model_path, base_joint, seconds):
    model = mujoco.MjModel.from_xml_path(str(model_path))
    d = mujoco.MjData(model)
    joint = model.joint(base_joint)
    if joint.type[0] != mujoco.mjtJoint.mjJNT_FREE:
        raise ValueError("所选关节必须为 freejoint")
    pos, vel = int(joint.qposadr[0]), int(joint.dofadr[0])
    mujoco.mj_forward(model, d)
    print(
        f"nq={model.nq} nv={model.nv} base qpos[{pos}:{pos + 7}] qvel[{vel}:{vel + 6}]"
    )
    first = None
    peak = 0.0
    wrench = np.zeros(6)
    for _ in range(int(seconds / model.opt.timestep)):
        # 接触、约束力与位置都读取自同一个状态。
        mujoco.mj_forward(model, d)
        for idx in range(d.ncon):
            c = d.contact[idx]
            mujoco.mj_contactForce(model, d, idx, wrench)
            if wrench[0] > 1e-6:
                peak = max(peak, wrench[0])
                if first is None:
                    pair = [
                        model.geom(int(g)).name or f"geom#{g}"
                        for g in (c.geom1, c.geom2)
                    ]
                    first = (float(d.time), pair)
        mujoco.mj_step(model, d)
    print(
        "首次承力接触",
        first,
        f"单接触点峰值法向力 {peak:.2f} N，末态根高度 {d.qpos[pos + 2]:.3f} m",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--xml", type=Path, help="已有的、含地面的浮动基座 MJCF")
    parser.add_argument("--root-joint", default="base_free")
    parser.add_argument("--seconds", type=float, default=1.0)
    parser.add_argument("--out", type=Path, default=HERE / "build")
    args = parser.parse_args()
    if args.seconds <= 0:
        parser.error("--seconds 应为正数")
    path = args.xml or floor_test_model(args.out / "floating_leg.xml")
    drop(path, args.root_joint, args.seconds)
