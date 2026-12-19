"""从仓库根目录运行 python3 tests/make_ankle_replay.py。需 mujoco==4.0.1 和 NumPy。"""
import json
from pathlib import Path
import sys

import mujoco as mj
import numpy as np

DOCS = Path(__file__).resolve().parents[1] / "docs"
sys.path.insert(0, str(DOCS / "examples"))
import ankle_loop as ankle


def sample(model, correct):
    """两组相同的 PR、零初速和固定 AB 目标，仅复位时的电机角不同。"""
    data, info = ankle.assemble(model, np.deg2rad([-20., 8.]), [0., 0.])
    pos = [model.joint(k).qposadr[0] for k in ankle.PR + ankle.AB]
    if not correct:
        data.qpos[pos[2:]] = 0
    np.testing.assert_allclose(data.ctrl, info["u"])
    np.testing.assert_equal(data.qvel, 0)
    records = []
    for k in range(201):
        if k:
            mj.mj_step(model, data)
        # mj_step 返回的约束量可能仍在积分前。按新 qpos 重新计算位置。
        e, _ = ankle.rows(model, data)
        angles = np.rad2deg(data.qpos[pos])
        row = np.r_[angles, 1000 * np.max(np.abs(e))]
        if data.warning.number.any() or not np.isfinite(row).all():
            raise RuntimeError(f"第 {k} 帧出现数值问题")
        records.append(row.round(9).tolist())
    np.testing.assert_allclose(data.time, .2, atol=1e-12)
    return records


def main():
    if mj.__version__ != "4.0.1":
        raise RuntimeError("请使用 mujoco==4.0.1 复算页面数据")
    model = mj.MjModel.from_xml_string(ankle.xml())
    assert model.opt.timestep == .001 and model.opt.integrator == mj.mjtIntegrator.mjINT_DISCRETE
    replay = dict(version=mj.__version__, dt_ms=1, bad=sample(model, False), good=sample(model, True))
    assert replay["bad"][0][-1] > 10 and max(row[-1] for row in replay["good"]) < 1e-7
    for key in ("bad", "good"):
        records = np.array(replay[key])
        peak = np.max(np.abs(records[:, :2] - records[0, :2]), axis=0)
        print(key, "首帧", records[0], "末帧", records[-1], "PR 最大绝对偏移 (°)", peak)
    (DOCS / "ankle-replay.json").write_text(
        json.dumps(replay, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
