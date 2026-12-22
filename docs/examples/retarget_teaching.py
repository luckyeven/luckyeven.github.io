"""把 GMR 随附的 Xsens 3ds Max BVH 映射到教学机器人，输出数值轨迹。

在 supermimic 根目录运行 python retarget_teaching.py raw.npz --start 720 --frames 98
需要已安装的 GMR 源码及其 assets/xsens_bvh_test，另需 daqp。
本例假定首帧至少一只脚接地。仅求运动学参考，不施加动力学或接触约束。
"""

import argparse
import json
from pathlib import Path
import tempfile

import mujoco as mj
import numpy as np
from scipy.spatial.transform import Rotation

import general_motion_retargeting as gmr
from general_motion_retargeting.utils.lafan_vendor.extract import read_bvh
from general_motion_retargeting.utils.lafan_vendor.utils import quat_fk


# 人体骨名 → (MJCF 刚体、父目标、位置代价、旋转代价)。先躯干，后四肢。
TASKS = {
    "Hips": ("BASE_S", None, 25, 7),
    "Chest4": ("WAIST_P_S", "Hips", 0, 4),
    "Head": ("R09_NECK_PLATFORM", "Chest4", 0, 1),
}
for side, prefix in [("Left", "L"), ("Right", "R")]:
    TASKS.update({
        side + "Hip": (prefix + "_HIP_Y_S", "Hips", 0, 3),
        side + "Knee": (prefix + "_SHANK", side + "Hip", 6, 2),
        side + "Ankle": (prefix + "_FOOT", side + "Knee", 45, 6),
        side + "Shoulder": (prefix + "_SHOULDER_Y_S", "Chest4", 0, 3),
        side + "Elbow": (prefix + "_ELBOW_Y_S", side + "Shoulder", 5, 2),
        side + "Wrist": (prefix + "_WRIST_Y_S", side + "Elbow", 12, 1),
    })

# 源骨架 +Z 前、+X 左、+Y 上。目标 +X 前、+Y 左、+Z 上。
BASIS = np.array([[0., 0., 1.], [1., 0., 0.], [0., 1., 0.]])


def read_xsens(path, start, count):
    # 复用 GMR 的 BVH 读取器。只接受示例同款的通道及直臂下垂零姿。
    with path.open(encoding="utf-8") as f:
        channels = []
        for line in f:
            line = line.strip()
            if line.startswith("CHANNELS"):
                channels.append(line.split()[2:])
            if line.startswith("Frame Time:"):
                dt = float(line.split()[-1])
                break
        else:
            raise ValueError("BVH 缺少 Frame Time")
    order = ["Yrotation", "Xrotation", "Zrotation"]
    if not (channels and channels[0] == ["Xposition", "Yposition", "Zposition"] + order
            and all(c == order for c in channels[1:]) and np.isfinite(dt) and dt > 0):
        raise ValueError("需要厘米制 Xsens 3ds Max BVH，旋转顺序 YXZ，时间步长为正")
    anim = read_bvh(str(path))
    n = len(anim.pos)
    end = n if count is None else start + count
    if start < 0 or end > n or end - start < 3:
        raise ValueError(f"输入共 {n} 帧，请检查起点和帧数")
    index = {name: anim.bones.index(name) for name in TASKS}
    offset = anim.pos[0]
    if any(offset[index[s+"Elbow"], 1] > -10 for s in ("Left", "Right")):
        raise ValueError("请检查厘米单位和手臂零姿，不能直接套用这张映射表")
    leg = sum(np.linalg.norm(offset[index["Left"+j]]) for j in ("Knee", "Ankle")) / 100
    if not 0.45 < leg < 1.35:
        raise ValueError("请核对源文件的单位、骨架和腿长")
    q, p = quat_fk(anim.quats[start:end], anim.pos[start:end], anim.parents)
    roots = p[:, index["Hips"]] @ BASIS.T / 100
    rotations = {}
    for name, i in index.items():
        r = Rotation.from_quat(q[:, i], scalar_first=True).as_matrix()
        rotations[name] = BASIS @ r @ BASIS.T
    # 整段共用一次偏航变换，令第一帧骨盆水平朝向 +X。保留随后的转身。
    forward = rotations["Hips"][0, :, 0]
    heading = Rotation.from_euler("z", -np.arctan2(forward[1], forward[0])).as_matrix()
    return roots @ heading.T, {k: heading @ v for k, v in rotations.items()}, leg, 1 / dt


def make_config(model, support):
    data = mj.MjData(model)
    mj.mj_forward(model, data)
    rest = {k: data.body(t[0]).xpos.copy() for k, t in TASKS.items()}
    table = {}
    for bone, (body, _, wp, wr) in TASKS.items():
        if bone == support:
            wp, wr = 220, 40
        # 已在输入将零姿转成目标朝向。补偿 MJCF 各刚体自身的局部轴约定。
        table[body] = [bone, wp, wr, [0, 0, 0], data.body(body).xquat.tolist()]
    config = dict(robot_root_name="BASE_S", human_root_name="Hips", ground_height=0,
                  use_ik_match_table1=True, use_ik_match_table2=False,
                  human_scale_table={k: 1.0 for k in TASKS},
                  ik_match_table1=table, ik_match_table2={})
    return rest, config


def targets(roots, rotations, leg, rest, support):
    # 用机器人零姿的段向量递推目标点，保留人的转动。仅按腿长比调整骨盆行程。
    length = sum(np.linalg.norm(rest[k] - rest[TASKS[k][1]])
                 for k in ("LeftKnee", "LeftAnkle"))
    for i, root in enumerate(roots):
        frame = {}
        for bone, (_, parent, _, _) in TASKS.items():
            if parent is None:
                pos = rest[bone] + (root - roots[0]) * (length / leg)
            else:
                pos = frame[parent][0] + rotations[parent][i] @ (rest[bone] - rest[parent])
            quat = Rotation.from_matrix(rotations[bone][i]).as_quat(scalar_first=True)
            frame[bone] = [pos, quat]
        if support:
            # 只适用于指定脚全程踩稳的短片段。以零姿落脚点及首帧偏航为软目标。
            fwd = rotations[support][0, :, 0]
            yaw = np.arctan2(fwd[1], fwd[0])
            frame[support] = [rest[support].copy(),
                              Rotation.from_euler("z", yaw).as_quat(scalar_first=True)]
        yield frame


def contacts(model, q):
    """足跟和前掌四个定向碰撞盒的最低点。"""
    d = mj.MjData(model)
    ids = [model.geom(f"{s}_FOOT_c{k}").id for s in "LR" for k in (0, 1)]
    for pose in q:
        d.qpos[:] = pose
        mj.mj_forward(model, d)
        yield np.array([[*d.geom_xpos[j, :2],
                         d.geom_xpos[j, 2] - abs(d.geom_xmat[j, 6:9]) @ model.geom_size[j]]
                        for j in ids])


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("output", type=Path)
    p.add_argument("--mjcf", type=Path, default=Path("assets/xuandun_b93_v4/xuandun_b93.xml"))
    p.add_argument("--bvh", type=Path, default=gmr.ASSET_ROOT / "xsens_bvh_test"
                   / "251021_04_boxing_120Hz_cm_3DsMax.bvh")
    p.add_argument("--start", type=int, default=0)
    p.add_argument("--frames", type=int, help="从起点读取的帧数，默认到末尾")
    p.add_argument("--support", choices=["left", "right"], help="仅当该脚全段踩稳时启用")
    args = p.parse_args()
    if args.output.suffix.lower() != ".npz" or args.output.exists():
        p.error("请指定尚不存在的 .npz 文件")
    roots, rotations, leg, fps = read_xsens(args.bvh, args.start, args.frames)
    model = mj.MjModel.from_xml_path(str(args.mjcf))
    if model.nq != 38 or model.njnt != 32 or model.jnt_type[0] != mj.mjtJoint.mjJNT_FREE:
        p.error("需要教学机器人自由基座 MJCF 和 31 个单轴关节")
    support = args.support.title() + "Ankle" if args.support else None
    rest, config = make_config(model, support)
    # 注册只在本进程有效，原仓库、预设和训练清单均保持原样。
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "teaching.json"
        path.write_text(json.dumps(config), encoding="utf-8")
        gmr.ROBOT_XML_DICT["teaching"] = args.mjcf.resolve()
        gmr.IK_CONFIG_DICT["bvh_xsens"]["teaching"] = path
        solver = gmr.GeneralMotionRetargeting("bvh_xsens", "teaching", solver="daqp",
                                             verbose=False)
        frames = targets(roots, rotations, leg, rest, support)
        first = next(frames)
        # 首帧从模型零姿开始，先收敛再记录，避免把求解器的起步过渡当成人体速度。
        for _ in range(8):
            initial = solver.retarget(first)
        q = np.stack([initial] + [solver.retarget(f) for f in frames])
    if not np.isfinite(q).all():
        raise ValueError("IK 出现非有限值")
    pads = np.array(list(contacts(model, q)))
    floor = pads[:, :, 2].min(axis=1)
    q[:, 2] -= floor[0]  # 整段平移同一高度，保留腾空与落地误差。
    floor -= floor[0]
    names = [model.joint(i).name for i in range(1, model.njnt)]
    with args.output.open("xb") as f:
        np.savez_compressed(f, root_pos=q[:, :3], root_rot=q[:, [4, 5, 6, 3]],
                            dof_pos=q[:, 7:], fps=fps, joint_names=names)
    print(f"{args.output}  {len(q)} 帧，{fps:.5f} Hz，qpos {q.shape}")
    for i, side in enumerate(["左", "右"]):
        xy = pads[:, 2*i:2*i+2, :2]
        drift = np.linalg.norm(xy - xy[0], axis=2).max()
        print(f"{side}脚两个接触盒中心的最大水平位移 {drift*1000:.1f} mm")
    print(f"双脚最低点范围 {floor.min()*1000:.1f} 至 {floor.max()*1000:.1f} mm，"
          "负值为穿地。请复核支撑脚滑移、自碰撞和速度。")


if __name__ == "__main__":
    main()
