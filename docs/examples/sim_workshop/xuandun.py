"""实验机 B93 固定骨盆的单膝正运动学练习。可加 --viewer 查看整机。"""

import argparse
import math
import time
from pathlib import Path

import mujoco
import numpy as np

HERE = Path(__file__).resolve().parent


def find_urdf():
    # 两个 ZIP 解压到同一父目录，或在网站源码树内直接运行。
    for folder in (HERE.parent / "xuandun_b93", HERE.parent.parent / "model"):
        path = folder / "xuandun_b93.urdf"
        if path.is_file():
            return path
    return None


def feet(model, data, knee, angle):
    data.qpos[knee.qposadr[0]] = angle
    mujoco.mj_forward(model, data)
    return np.stack([data.body(name).xpos for name in ("L_FOOT", "R_FOOT")])


def show(model, data, knee, peak):
    from mujoco import viewer

    with viewer.launch_passive(model, data) as window:
        with window.lock():
            window.cam.lookat[:] = [0, 0, -0.15]
            window.cam.distance = 2.75
            # 从屈膝一侧观察，让小腿在画面中向外摆出。
            window.cam.azimuth = 240 if knee.name == "left_knee_pitch" else 120
            window.cam.elevation = -10
            window.opt.geomgroup[0] = 0  # 隐藏简化碰撞体，保留外形网格。
        start = time.monotonic()
        while window.is_running():
            elapsed = time.monotonic() - start
            angle = peak * (1 - math.cos(math.pi * elapsed)) / 2
            feet(model, data, knee, angle)
            window.sync()
            time.sleep(1 / 60)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--urdf", type=Path, default=find_urdf(), help="实验机 B93 模型路径")
    parser.add_argument("--side", choices=["left", "right"], default="left")
    parser.add_argument("--degrees", type=float, default=30, help="屈膝角度，默认 30°")
    parser.add_argument("--viewer", action="store_true", help="循环显示屈膝和伸膝")
    args = parser.parse_args()
    if not args.urdf or not args.urdf.is_file():
        parser.error("请把实验机模型包与练习包解压到同一目录，或用 --urdf 指定 xuandun_b93.urdf")
    if not (args.urdf.parent / "meshes").is_dir():
        parser.error("请保留模型包中的 meshes 文件夹，与 URDF 放在一起")

    model = mujoco.MjModel.from_xml_path(str(args.urdf.resolve()))
    if model.nbody != 33 or model.njnt != 31 or model.nq != 31 or not model.nmesh:
        parser.error("本练习使用带外形的实验机 B93，需保留骨盆及 31 个独立转轴")
    data = mujoco.MjData(model)
    knee = model.joint(args.side + "_knee_pitch")
    low, high = knee.range
    angle = math.radians(args.degrees)
    # URDF 将 π/2 四舍五入到小数点后 11 位。
    if not low - 1e-10 <= angle <= high + 1e-10:
        parser.error(f"屈膝角度超出模型范围 {math.degrees(low):g}–{math.degrees(high):g}°")
    angle = np.clip(angle, low, high)
    print(
        f"实验机 B93 · {model.nbody - 1} 个连杆 · {model.njnt} 轴"
        f" · {model.body_mass.sum():.3f} kg"
    )
    print(f"{knee.name}  {args.degrees:g}° = {angle:.6f} rad")
    rest = feet(model, data, knee, 0.0)
    delta = feet(model, data, knee, angle) - rest
    print("相对零位的脚部坐标原点位移，按骨盆系 x、y、z 排列（mm）")
    for name, xyz in zip(("L_FOOT", "R_FOOT"), delta):
        print(name, np.round(xyz * 1000, 1))
    if args.viewer:
        show(model, data, knee, angle)


if __name__ == "__main__":
    main()
