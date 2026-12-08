"""从本地 NVIDIA 示例派生一个独立任务。python humanoid_task.py --help"""

import argparse
import json
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np


def checked_motion(spec, lab3):
    tree = ET.parse(spec["urdf"])
    joints = []
    for j in tree.findall("joint"):
        if j.get("type") == "fixed":
            continue
        if j.get("type") != "revolute" or j.find("mimic") is not None:
            raise ValueError(
                "本练习要求独立、有限角度的 revolute 关节；先处理联动、连续轴或直线轴"
            )
        low, high = [float(j.find("limit").attrib[k]) for k in ("lower", "upper")]
        if not np.isfinite([low, high]).all() or low >= high:
            raise ValueError(j.get("name") + " 的关节限位无效")
        joints.append(j.get("name"))
    bodies = {v.get("name") for v in tree.findall("link")}
    points = spec["key_bodies"]
    required = {spec["root"], *points}
    if (
        len(points) != 4
        or len(set(points)) != 4
        or not required <= bodies
        or not joints
    ):
        raise ValueError("检查基座、四个关键刚体及 URDF 关节")
    child_links = {j.find("child").get("link") for j in tree.findall("joint")}
    if spec["root"] not in bodies - child_links:
        raise ValueError("参考刚体必须是本例用于写入浮动基座位姿的 URDF 根 link")
    expected_order = "xyzw" if lab3 else "wxyz"
    if spec["quaternion_order"] != expected_order:
        raise ValueError(
            "当前任务的参考四元数应为 "
            + expected_order
            + "，请先转换动作文件并更新配置"
        )
    with np.load(spec["motion"], allow_pickle=False) as d:
        names = list(d["dof_names"].astype(str))
        bnames = list(d["body_names"].astype(str))
        if (
            set(joints) != set(names)
            or len(names) != len(joints)
            or len(set(bnames)) != len(bnames)
            or not required <= set(bnames)
        ):
            raise ValueError("NPZ 与 URDF 的关节名或关键刚体名不匹配")
        t = len(d["dof_positions"])
        fps = float(d["fps"].item())
        if not np.isfinite(fps) or fps <= 0 or (t - 1) / fps < 1 / 30:
            raise ValueError("动作时长或 fps 无效")
        for name, shape in (
            ("dof_positions", (t, len(joints))),
            ("dof_velocities", (t, len(joints))),
            ("body_positions", (t, len(bnames), 3)),
            ("body_rotations", (t, len(bnames), 4)),
            ("body_linear_velocities", (t, len(bnames), 3)),
            ("body_angular_velocities", (t, len(bnames), 3)),
        ):
            if d[name].shape != shape or not np.isfinite(d[name]).all():
                raise ValueError(f"{name} 需要 {shape} 且全部有限")
        if not np.allclose(np.linalg.norm(d["body_rotations"], axis=-1), 1, atol=0.01):
            raise ValueError("参考四元数必须为单位四元数")
    return joints


def change(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"此 checkout 与课中标签不符，找不到唯一锚点 {old!r}")
    return text.replace(old, new)


def generate(lab, manifest):
    spec = json.loads(manifest.read_text(encoding="utf-8"))
    for name in ("urdf", "usd", "motion"):
        path = (manifest.parent / spec[name]).resolve()
        if not path.is_file():
            raise FileNotFoundError(path)
        spec[name] = str(path)
    tasks = lab / "source/isaaclab_tasks/isaaclab_tasks"
    lab3 = (tasks / "contrib/humanoid_amp").is_dir()
    family = "contrib" if lab3 else "direct"
    parent = tasks / family
    upstream = parent / "humanoid_amp"
    dst = parent / "notes_amp"
    if dst.exists():
        raise FileExistsError(f"{dst} 已存在；可直接编辑其中的课程任务")
    joints = checked_motion(spec, lab3)
    n, f = len(joints), 2 * len(joints) + 25
    base = "isaaclab_tasks." + family + ".humanoid_amp"
    env = (upstream / "humanoid_amp_env.py").read_text()
    env = change(
        env,
        "from .motions import MotionLoader",
        f"from {base}.motions import MotionLoader",
    )
    env = change(
        env,
        'key_body_names = ["right_hand", "left_hand", "right_foot", "left_foot"]',
        "key_body_names = " + repr(spec["key_bodies"]),
    )
    env = change(
        env, 'get_body_index(["torso"])', "get_body_index([self.cfg.reference_body])"
    )
    env = change(
        env,
        "self.action_scale = dof_upper_limits - dof_lower_limits",
        "self.action_scale = 0.5 * (dof_upper_limits - dof_lower_limits)",
    )
    env = change(
        env, "self.actions = actions.clone()", "self.actions = actions.clamp(-1, 1)"
    )
    env = change(env, "self._motion_loader.dt * np.arange", "self.step_dt * np.arange")
    env = change(
        env,
        "root_state[:, 2] += 0.15",
        "root_state[:, 2] += " + repr(float(spec["reset_lift_m"])),
    )
    vel = "self.robot.data.body_lin_vel_w" + (".torch" if lab3 else "")
    env = change(
        env,
        "return torch.ones((self.num_envs,), dtype=torch.float32, device=self.sim.device)",
        f"vx = {vel}[:, self.ref_body_index, 0]\n        return torch.exp(-4 * (vx - {float(spec['speed_m_s'])!r}).square())",
    )
    agent = (upstream / "agents/skrl_walk_amp_cfg.yaml").read_text()
    field = "scale" if lab3 else "weight"
    import re

    for term, val in [("task", 0.6), ("style", 0.4)]:
        key = f"{term}_reward_{field}"
        agent, count = re.subn(
            rf"(?m)^(  {key}: )[^\n]+", rf"\g<1>{val}", agent
        )
        if count != 1:
            raise ValueError("核对 skrl 奖励字段 " + key)
    scene_class = ""
    binding = "    robot: ArticulationCfg = ROBOT"
    prim = "/World/envs/env_.*/Robot"
    if lab3:
        prim = "{ENV_REGEX_NS}/Robot"
        scene_class = f"from {base}.humanoid_amp_env_cfg import HumanoidAmpSceneCfg\n\n@configclass\nclass NotesScene(HumanoidAmpSceneCfg):\n    robot: ArticulationCfg = ROBOT\n"
        binding = "    scene: NotesScene = NotesScene(num_envs=64, env_spacing=4.0, replicate_physics=True)"
    cfg = f"""from isaaclab.actuators import ImplicitActuatorCfg
from isaaclab.assets import ArticulationCfg
from isaaclab.sim import UsdFileCfg
from isaaclab.utils import configclass
from {base}.humanoid_amp_env_cfg import HumanoidAmpWalkEnvCfg

ROBOT = ArticulationCfg(prim_path={prim!r}, spawn=UsdFileCfg(usd_path={spec["usd"]!r}),
    actuators={{"joints": ImplicitActuatorCfg(joint_names_expr=[".*"],
        stiffness={spec["kp"]!r}, damping={spec["kd"]!r})}})
{scene_class}

@configclass
class HumanoidAmpEnvCfg(HumanoidAmpWalkEnvCfg):
    action_space = {n}
    observation_space = {f}
    amp_observation_space = {f}
    reference_body = {spec["root"]!r}
    motion_file = {spec["motion"]!r}
    termination_height = {float(spec["fall_height_m"])!r}
{binding}
"""
    reg = """import gymnasium as gym
gym.register(id="Notes-Humanoid-AMP-v0", entry_point=__name__+".humanoid_amp_env:HumanoidAmpEnv",
    disable_env_checker=True, kwargs={
        "env_cfg_entry_point": __name__+".humanoid_amp_env_cfg:HumanoidAmpEnvCfg",
        "skrl_amp_cfg_entry_point": __name__+":walk.yaml",
        "skrl_cfg_entry_point": __name__+":walk.yaml",
    })
"""
    with tempfile.TemporaryDirectory(dir=parent) as tmp:
        stage = Path(tmp) / "notes_amp"
        stage.mkdir()
        for name, text in [
            ("__init__.py", reg),
            ("humanoid_amp_env.py", env),
            ("humanoid_amp_env_cfg.py", cfg),
            ("walk.yaml", agent),
        ]:
            if name.endswith(".py"):
                compile(text, name, "exec")
            (stage / name).write_text(text, encoding="utf-8")
        stage.rename(dst)
    print(f"{dst}\nNotes-Humanoid-AMP-v0: actions={n}, frame={f}, D={2 * f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path, help="已安装的 Isaac Lab 源码根目录")
    parser.add_argument("manifest", type=Path, help="机器人与动作的 JSON 清单")
    args = parser.parse_args()
    generate(args.checkout.resolve(), args.manifest.resolve())
