"""固定小腿的双推杆左踝实验，纯仿真。角度参数为度，内部均用 SI 单位。

python3 -m pip install "mujoco==4.0.1" numpy
python3 ankle_loop.py --pitch -20 --roll 8 --xml ankle.xml
python3 ankle_loop.py --pitch -20 --roll 8 --json

几何依据 Zakka、Liao 的 Closing the Loop，https://kzakka.com/closing-the-loop/
尺寸取自公开记录 https://github.com/sendell-corp/pushrod-ankle-jolt/blob/cbdb4b3a7a2f41784ee40ce58c4d8834ce2410f5/docs/SOURCES.md
只沿用几何、近似挡块和电机轴惯量。形状、质量、增益、激励均为教学设置。
关闭重力和接触，便于单独观察闭环误差。不可用于向硬件发送命令。
"""
import argparse
import json
from pathlib import Path

import mujoco as mj
import numpy as np

# 每行给出 (pitch, roll) 系数和上界，按 rad 求值。
FACES = ((.2618, -.2618, .13708), (.2618, .2618, .13708),
         (-.2618, -.14967, .22846), (-.2618, .14967, .22846))
PR = ("pitch", "roll")
AB = ("A", "B")


def xml():
    # 坐标原点在 pitch 轴。x 朝前，y 朝左，z 朝上。
    faces = "".join(f"""
    <fixed name="face{i}" limited="true" range="-100 {limit}">
      <joint joint="pitch" coef="{cp}"/><joint joint="roll" coef="{cr}"/>
    </fixed>""" for i, (cp, cr, limit) in enumerate(FACES))
    return f"""<mujoco model="left ankle teaching rig">
  <compiler angle="radian"/>
  <option timestep="0.001" integrator="discrete" gravity="0 0 0" jacobian="dense"/>
  <default>
    <geom contype="0" conaffinity="0" density="900"/>
    <site size=".003"/>
  </default>
  <worldbody>
    <light pos="0 0 1"/>
    <geom type="capsule" fromto="0 0 0 0 0 .24" size=".008"/>
    <body pos=".039941 .000047508 .1501" quat=".999948 0 .0101738 0">
      <joint name="A" axis="1 0 0" range="-.820305 1.48353" armature=".00360972"/>
      <geom type="capsule" fromto="0 0 0 0 .016626 -.0035474" size=".004"/>
      <site name="tipA" pos="0 .016626 -.0035474"/>
    </body>
    <body pos=".045763 .000067975 .214996" quat=".999948 0 .0101738 0">
      <joint name="B" axis="1 0 0" range="-1.48353 .820305" armature=".00360972"/>
      <geom type="capsule" fromto="0 0 0 0 -.016484 -.0041567" size=".004"/>
      <site name="tipB" pos="0 -.016484 -.0041567"/>
    </body>
    <body>
      <joint name="pitch" axis="0 1 0"/>
      <geom type="capsule" fromto="0 0 0 0 0 -.017558" size=".009"/>
      <body pos="0 0 -.017558">
        <joint name="roll" axis="1 0 0" range="-.2618 .2618"/>
        <geom type="box" pos=".035 0 -.012" size=".09 .032 .01"/>
        <site name="anchorA" pos=".022 .015 .0079999"/>
        <site name="anchorB" pos=".022 -.015 .0079999"/>
      </body>
    </body>
  </worldbody>
  <tendon>
    <spatial name="rodA" width=".002" rgba=".831373 .384314 .129412 1">
      <site site="tipA"/><site site="anchorA"/>
    </spatial>
    <spatial name="rodB" width=".002" rgba="0 .509804 .470588 1">
      <site site="tipB"/><site site="anchorB"/>
    </spatial>{faces}
  </tendon>
  <equality>
    <tendon tendon1="rodA" solref=".01 1" solimp=".95 .99 .0001"/>
    <tendon tendon1="rodB" solref=".01 1" solimp=".95 .99 .0001"/>
  </equality>
  <actuator>
    <position joint="A" kp="12" kv=".5" forcerange="-25 25"/>
    <position joint="B" kp="12" kv=".5" forcerange="-25 25"/>
  </actuator>
</mujoco>
"""


def rows(m, d):
    """这个小模型只有两条杆长等式，强制使用稠密雅可比。"""
    mj.mj_fwdPosition(m, d)
    mask = d.efc_type == mj.mjtConstraint.mjCNSTR_EQUALITY
    if mask.sum() != 2 or mj.mj_isSparse(m):
        raise ValueError("请用本示例的双杆稠密模型")
    return d.efc_pos[mask], d.efc_J.reshape(-1, m.nv)[mask]


def assemble(m, x, dx):
    """保持 PR，沿中立位装配支求解 AB。失败时拒绝返回不一致的状态。"""
    x, dx = np.asarray(x, float), np.asarray(dx, float)
    if x.shape != (2,) or dx.shape != (2,) or not np.isfinite([x, dx]).all():
        raise ValueError("角度与角速度各需两个有限数")
    p, r = x
    if abs(r) > .2618 or any(cp*p + cr*r > b for cp, cr, b in FACES):
        raise ValueError("目标在耦合挡块之外")
    d = mj.MjData(m)
    # qpos 和 qvel 分别寻址。雅可比的列按 qvel 排。
    qx, qu = ([m.joint(n).qposadr[0] for n in names] for names in (PR, AB))
    vx, vu = ([m.joint(n).dofadr[0] for n in names] for names in (PR, AB))
    limits = np.array([m.joint(n).range for n in AB])
    signs = np.sign(np.diag(rows(m, d)[1][:, vu]))
    d.qpos[qx] = x
    before_mm = 1000 * np.max(np.abs(rows(m, d)[0]))

    # 分段从零姿态走到目标。J_u 的两个对角元是有符号力臂，过零意味着死点。
    for fraction in np.linspace(.125, 1, 8):
        d.qpos[qx] = fraction * x
        for _ in range(15):
            e, J = rows(m, d)
            Ju = J[:, vu]
            if np.any(signs * np.diag(Ju) < 1e-6):
                raise ValueError("力臂过小或装配支变化")
            if np.max(np.abs(e)) < 1e-13:
                break
            d.qpos[qu] -= np.linalg.solve(Ju, e)
        else:
            raise ValueError("杆长未收敛")
        u = d.qpos[qu]
        if np.any(u < limits[:, 0]) or np.any(u > limits[:, 1]):
            raise ValueError("曲柄超出转角范围")

    # J_u du + J_x dx = 0，因此 G = du/dx = -solve(J_u, J_x)。
    G = -np.linalg.solve(Ju, J[:, vx])
    if not np.isfinite(G).all() or np.linalg.cond(G) > 1e5:
        raise ValueError("局部传动矩阵病态")
    d.qvel[vx], d.qvel[vu] = dx, G @ dx
    d.ctrl[:] = u
    result = dict(u=u.tolist(), G=G.tolist(), du=d.qvel[vu].tolist(),
                  before_mm=float(before_mm), after_mm=float(1000*np.max(np.abs(e))),
                  velocity_error_m_s=float(np.max(np.abs(J @ d.qvel))))
    return d, result


def run(pitch, roll):
    m = mj.MjModel.from_xml_string(xml())
    d, result = assemble(m, np.deg2rad([pitch, roll]), [.2, -.1])
    # 给定非零初速度后，电机维持初始角目标 200 ms。等式约束有柔度。
    peak = 0.
    for _ in range(200):
        mj.mj_step(m, d)
        e, _ = rows(m, d)
        if not np.isfinite(e).all() or d.warning.number.any():
            raise RuntimeError("仿真出现数值警告")
        peak = max(peak, float(1000*np.max(np.abs(e))))
    result["peak_mm"] = peak
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="仅用于 MuJoCo 的并联踝复位实验")
    parser.add_argument("--pitch", type=float, default=-20, help="俯仰角（度）")
    parser.add_argument("--roll", type=float, default=8, help="横滚角（度）")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--xml", type=Path, help="将独立的教学模型保存为 MJCF")
    args = parser.parse_args()
    try:
        summary = run(args.pitch, args.roll)
    except (ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    if args.xml:
        args.xml.write_text(xml(), encoding="utf-8")
    if args.json:
        print(json.dumps(summary, allow_nan=False))
    else:
        print("电机角 rad", summary["u"], "电机角速度 rad/s", summary["du"])
        print("传动雅可比 G\n", np.array(summary["G"]))
        print("最大杆长误差 mm，复位前后 {before_mm:.6g} → {after_mm:.3g}".format(**summary))
        print("速度残差 {velocity_error_m_s:.3g} m/s，200 ms 内误差峰值 {peak_mm:.6g} mm".format(**summary))
