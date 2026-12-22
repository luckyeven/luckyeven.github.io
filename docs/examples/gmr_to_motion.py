"""把 GMR 为教学机器人求出的轨迹转成训练用的 50 Hz 单动作 NPZ。

在 supermimic 根目录运行 python gmr_to_motion.py raw.npz demo.npz
依赖 numpy、scipy、mujoco。请使用自己重定向时加载的本地 MJCF。

在 GMR 的 scripts/smplx_to_robot.py 中，生成 dof_pos 后、写入 pickle 前执行
    np.savez("raw.npz", root_pos=root_pos, root_rot=root_rot,
             dof_pos=dof_pos, fps=aligned_fps)
此处 root_rot 已是 xyzw。若直接使用按帧堆叠的 MuJoCo qpos 数组 q，
改用 root_pos=q[:, :3]、root_rot=q[:, [4, 5, 6, 3]]、dof_pos=q[:, 7:]。
只读数值 NPZ，不反序列化 pickle。脚本不做人体重定向、落脚修正或动力学校验。
"""

import argparse
import csv
from pathlib import Path
from zipfile import BadZipFile

import mujoco
import numpy as np
from scipy.spatial.transform import Rotation, Slerp


ASSETS = Path("assets/xuandun_b93_v4")
HZ = 50


def joint_map(mjcf, joints):
    """用实际 qpos 地址定位每一列，输出按训练关节表排序。"""
    model = mujoco.MjModel.from_xml_path(str(mjcf))
    if (model.njnt != 32 or model.nq != 38
            or model.jnt_type[0] != mujoco.mjtJoint.mjJNT_FREE
            or not np.all(model.jnt_type[1:] == mujoco.mjtJoint.mjJNT_HINGE)):
        raise ValueError("需要一个浮动根和 31 个转动关节，请检查 GMR 的目标 MJCF")
    ids = {model.joint(i).name: i for i in range(1, model.njnt)}
    with joints.open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    names = [row["name"] for row in rows]
    if len(names) != 31 or len(set(names)) != 31 or "" in names or set(names) != set(ids):
        raise ValueError("关节表和 MJCF 必须含有相同的 31 个唯一关节名")
    order = [ids[name] for name in names]
    limits = np.array([[row["lower"], row["upper"], row["velocity"]] for row in rows], float)
    low, high, speed = limits.T
    if not np.isfinite(limits).all() or np.any(low >= high) or np.any(speed <= 0):
        raise ValueError("关节表的角度或速度限值无效")
    if not np.all(model.jnt_limited[order]) or not np.allclose(
            model.jnt_range[order], limits[:, :2], atol=1e-6, rtol=0):
        raise ValueError("MJCF 和训练关节表的角度限位不一致，请先核对模型")
    return np.array(names), model.jnt_qposadr[order] - 7, low, high, speed


def numeric(data, key):
    a = data[key]
    if a.dtype.kind not in "fiu" or not np.isfinite(a).all():
        raise ValueError(f"{key} 必须是有限实数数组")
    return a.astype(float)


def convert(source, mjcf, joints):
    names, columns, low, high, speed = joint_map(mjcf, joints)
    if source.suffix.lower() != ".npz":
        raise ValueError("输入必须是数值 NPZ")
    with np.load(source, allow_pickle=False) as raw:
        rate = numeric(raw, "fps")
        pos = numeric(raw, "root_pos")
        quat = numeric(raw, "root_rot")
        dof = numeric(raw, "dof_pos")
        if "joint_names" in raw and not np.array_equal(raw["joint_names"], names[np.argsort(columns)]):
            raise ValueError("输入关节顺序与指定 MJCF 的 qpos[7:] 不同")
    if rate.size != 1 or rate.item() <= 0:
        raise ValueError("fps 应为一个正数")
    fps = rate.item()
    n = pos.shape[0] if pos.ndim else 0
    if n < 2 or pos.shape != (n, 3) or quat.shape != (n, 4) or dof.shape != (n, 31):
        raise ValueError("至少需要两帧，root_pos、root_rot、dof_pos 应为 [T,3]、[T,4]、[T,31]")
    if not np.allclose(np.linalg.norm(quat, axis=1), 1, atol=1e-3, rtol=0):
        raise ValueError("root_rot 包含非单位四元数，输入顺序应为 xyzw")

    # 先检查原始帧，以免降采样掩盖超限。仅容忍 float32 舍入误差。
    q = dof[:, columns]
    bad = np.argwhere((q < low - 1e-6) | (q > high + 1e-6))
    if len(bad):
        i, j = bad[0]
        raise ValueError(f"第 {i} 帧（从 0 开始）{names[j]} 为 {q[i,j]:.6f} rad，"
                         f"超出 [{low[j]:.6f}, {high[j]:.6f}]，请回到 IK 检查")

    # 末尾不足一个采样间隔的部分舍去，避免外推或改变播放速度。
    t = np.arange(n) / fps
    count = int(np.floor(t[-1] * HZ + 1e-9)) + 1
    if count < 2:
        raise ValueError("动作时长不足 20 ms")
    out_t = np.minimum(np.arange(count) / HZ, t[-1])

    def linear(a):
        return np.column_stack([np.interp(out_t, t, col) for col in a.T])

    xyz, angles = linear(pos), linear(q)
    rot = Slerp(t, Rotation.from_quat(quat))(out_t)
    wxyz = rot.as_quat()[:, [3, 0, 1, 2]]
    # q 与 -q 表示相同的旋转。统一相邻帧符号，避免回放时数值跳变。
    dots = (wxyz[1:] * wxyz[:-1]).sum(axis=1)
    wxyz[1:] *= np.cumprod(np.where(dots < 0, -1, 1))[:, None]
    # R_next @ R_prev.T 的旋转向量在世界系，换乘法顺序会得到局部系速度。
    if count == 2:
        ang_vel = np.repeat((rot[1:] * rot[:1].inv()).as_rotvec() * HZ, 2, axis=0)
    else:
        omega = (rot[2:] * rot[:-2].inv()).as_rotvec() * (HZ / 2)
        ang_vel = np.vstack([omega[0], omega, omega[-1]])
    joint_vel = np.gradient(angles, 1 / HZ, axis=0)
    peak = np.abs(joint_vel).max(axis=0)
    for j in np.flatnonzero(peak > speed + 1e-6):
        print(f"提示  {names[j]} 峰速 {peak[j]:.3f} 超出表中 velocity {speed[j]:.3f} rad/s")

    arrays = dict(root_pos_w=xyz, root_quat_w=wxyz,
                  root_lin_vel_w=np.gradient(xyz, 1 / HZ, axis=0),
                  root_ang_vel_w=ang_vel, joint_pos=angles, joint_vel=joint_vel)
    with np.errstate(over="raise", invalid="raise"):
        out = {key: value.astype(np.float32) for key, value in arrays.items()}
    if not all(np.isfinite(a).all() for a in out.values()):
        raise ValueError("输出出现非有限值，请检查原始轨迹")
    return dict(out, joint_names=names, fps=np.int32(HZ))


def poses(model, motion):
    ids = [model.joint(str(name)).id for name in motion["joint_names"]]
    qpos = np.empty((len(motion["joint_pos"]), model.nq))
    qpos[:, :3] = motion["root_pos_w"]
    qpos[:, 3:7] = motion["root_quat_w"]
    qpos[:, model.jnt_qposadr[ids]] = motion["joint_pos"]
    return qpos


def preview(mjcf, motion):
    """循环逐帧播放参考姿态，不使用策略，也不进行动力学积分。"""
    import time
    from mujoco import viewer

    model = mujoco.MjModel.from_xml_path(str(mjcf))
    d = mujoco.MjData(model)
    trajectory = poses(model, motion)
    with viewer.launch_passive(model, d) as view:
        view.cam.distance = 3.5
        view.cam.azimuth = 135
        view.cam.elevation = -12
        while view.is_running():
            for pose in trajectory:
                if not view.is_running():
                    return
                start = time.monotonic()
                with view.lock():
                    d.qpos[:] = pose
                    mujoco.mj_forward(model, d)
                    view.cam.lookat[:] = pose[:3]
                view.sync()
                time.sleep(max(0, 1 / HZ - (time.monotonic() - start)))
            time.sleep(.4)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("source", type=Path, help="GMR 原始数值 NPZ")
    parser.add_argument("output", type=Path, help="新的训练动作 NPZ，不覆盖已有文件")
    parser.add_argument("--mjcf", type=Path, default=ASSETS / "xuandun_b93.xml")
    parser.add_argument("--joints", type=Path, default=ASSETS / "joint_parameters.csv")
    parser.add_argument("--preview", action="store_true", help="保存后在 MuJoCo 窗口中循环回放")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".npz":
        parser.error("输出文件名应以 .npz 结尾")
    try:
        motion = convert(args.source, args.mjcf, args.joints)
        with args.output.open("xb") as file:
            np.savez_compressed(file, **motion)
    except (OSError, ValueError, KeyError, BadZipFile, FloatingPointError, OverflowError) as err:
        parser.error(str(err))
    print(f"已写入 {args.output}，{len(motion['joint_pos'])} 帧，{HZ} Hz，31 个关节")
    if args.preview:
        preview(args.mjcf, motion)


if __name__ == "__main__":
    main()
