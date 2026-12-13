"""MicroDuck BAM 单摆实验。Python 3.12，MuJoCo 3.10.0，BAM 7aa9bb8。
在本机仿真中运行，不需要机器人或 GPU。每行是物理步开始时的状态。
"""
import argparse
import csv
import json
from collections import deque
from pathlib import Path

import mujoco as mj
import numpy as np
from bam.model import load_model
from bam.mujoco import MujocoController

DT = .005
GEARS = {"mg": "xl330m288t-MG", "plastic": "xl330"}
# 固定延迟方便作对照。真实训练的滞后是随机抽取的。
CASES = {"base": ("mg", 7.4, 4), "fast": ("mg", 7.4, 0),
         "slow": ("mg", 7.4, 6), "low": ("mg", 6.5, 4),
         "plastic": ("plastic", 7.4, 4)}
XML = """
<mujoco>
  <option timestep="0.005" integrator="implicitfast"/>
  <worldbody>
    <body>
      <joint name="axis" type="hinge" axis="0 -1 0" frictionloss="0.01"/>
      <geom type="sphere" pos="0 0 -0.15" size="0.02" mass="0.08"/>
    </body>
  </worldbody>
  <actuator><motor name="drive" joint="axis"/></actuator>
</mujoco>
"""


def servo(gear, vin):
    model = load_model(motor_name=GEARS[gear], model="m6")
    model.actuator.kp = 200.
    model.actuator.vin = vin
    model.actuator.max_current = None  # 不额外施加相电流限制，MG 保留供电限流
    return model


def params(gear):
    model = servo(gear, 7.4)
    keys = ("kt", "R", "armature", "friction_base", "friction_stribeck",
            "friction_viscous", "dtheta_stribeck", "alpha", "load_friction_motor",
            "load_friction_external", "load_friction_motor_stribeck",
            "load_friction_external_stribeck", "load_friction_motor_quad",
            "load_friction_external_quad", "current_limit")
    p = {k: float(getattr(model, k).value) for k in keys if hasattr(model, k)}
    p["gain"] = float(model.actuator.error_gain)
    return p


def compare_models():
    """同样的广义力输入，逐个调用六套 XL330 参数。"""
    results = []
    for j in range(1, 7):
        m = load_model(motor_name="xl330", model=f"m{j}")
        curves = []
        for motor, external in [(.4, -.25), (.25, -.4), (.4, 0.)]:
            curves.append([round(float(m.compute_frictions(motor, external, i/10)[0]), 7)
                           for i in range(61)])
        results.append(curves)
    return results


def run(gear, vin, lag):
    model = servo(gear, vin)
    m = mj.MjModel.from_xml_string(XML)
    d = mj.MjData(m)
    ctrl = MujocoController(model, "drive", m, d)
    mj.mj_forward(m, d)
    ctrl.reset(d.qpos)
    history = deque([0.] * lag)
    for k in range(281):
        # 50 Hz 下发目标，200 Hz 更新电机和物理状态
        if k % 4 == 0:
            target = 0. if k < 20 or k >= 200 else (.9 if k < 108 else -.55)
        history.append(target)
        delayed = history.popleft()
        ctrl.set_q_target("drive", delayed)
        ctrl.update()
        yield (round(d.time, 6), target, delayed, d.qpos[0], d.qvel[0],
               d.ctrl[0], m.dof_frictionloss[0])
        mj.mj_step(m, d)


FIELDS = ("t", "target", "delayed", "q", "dq", "motor", "frictionloss")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", choices=CASES, default="base")
    parser.add_argument("--csv", type=Path, help="写入新 CSV 文件")
    parser.add_argument("--json", type=Path, help="生成网页使用的全部对照曲线")
    args = parser.parse_args()
    result = list(run(*CASES[args.case]))
    if args.csv:
        with args.csv.open("x", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(FIELDS)
            w.writerows(result)
    if args.json:
        traces = {}
        for key, config in CASES.items():
            samples = np.asarray(list(run(*config)))
            assert np.isfinite(samples).all()
            traces[key] = samples.round(7).tolist()
        data = {"parameters": {k: params(k) for k in GEARS}, "traces": traces,
                "friction": compare_models()}
        with args.json.open("x", encoding="utf-8") as f:
            json.dump(data, f, separators=(",", ":"))
            f.write("\n")
    print(*FIELDS)
    for k in (20, 24, 44, 108, 112, 128, 200, 280):
        print(*(f"{x:.5f}" for x in result[k]))


if __name__ == "__main__":
    main()
