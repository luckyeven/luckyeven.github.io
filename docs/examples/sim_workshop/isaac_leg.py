"""固定基座双关节台架。Lab 2.x 用 AppLauncher，3.0 用 --lab3。"""

import argparse
import sys
from pathlib import Path

from contract import DECIMATION, DT, JOINTS, KD, KP, LIMIT, REST, make_motion


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["step", "train", "play"])
    parser.add_argument("--usd", required=True, type=Path)
    parser.add_argument("--lab3", action="store_true")
    parser.add_argument(
        "--out", type=Path, default=Path(__file__).resolve().parent / "build"
    )
    parser.add_argument("--envs", type=int, default=16)
    parser.add_argument("--iterations", type=int, default=60)
    parser.add_argument("--style", type=float, default=0.3)
    parser.add_argument("--policy", type=Path)
    parser.add_argument("--motion", type=Path)
    if "--lab3" in sys.argv:
        from isaaclab.app import add_launcher_args

        add_launcher_args(parser)
    else:
        from isaaclab.app import AppLauncher

        AppLauncher.add_app_launcher_args(parser)
    return parser.parse_args()


class IsaacLeg:
    def __init__(self, sim, robot, lab3):
        import torch

        self.sim, self.robot, self.lab3 = sim, robot, lab3
        self.device = torch.device(sim.device)
        if set(robot.joint_names) != set(JOINTS) or robot.num_joints != len(JOINTS):
            raise ValueError(f"台架要求 {JOINTS}，实际为 {robot.joint_names}")
        self.ids = [robot.joint_names.index(n) for n in JOINTS]
        self.kp, self.kd, self.limit = [
            torch.tensor(v, device=self.device) for v in (KP, KD, LIMIT)
        ]
        print("策略顺序", JOINTS, "仿真索引", self.ids)

    def tensors(self):
        q, dq = self.robot.data.joint_pos, self.robot.data.joint_vel
        return (q.torch, dq.torch) if self.lab3 else (q, dq)

    def state(self):
        q, dq = self.tensors()
        return q[:, self.ids], dq[:, self.ids]

    def reset(self):
        q, dq = self.tensors()
        pos, vel = q.clone(), dq.clone().zero_()
        pos[:, self.ids] = q.new_tensor(REST)
        if self.lab3:
            self.robot.write_joint_position_to_sim_index(position=pos)
            self.robot.write_joint_velocity_to_sim_index(velocity=vel)
        else:
            self.robot.write_joint_state_to_sim(pos, vel)
        self.robot.reset()
        return pos[:, self.ids], vel[:, self.ids]

    def step(self, targets):
        for _ in range(DECIMATION):
            q, dq = self.state()
            tau = (self.kp * (targets - q) - self.kd * dq).clamp(
                -self.limit, self.limit
            )
            effort = tau.new_zeros(tau.shape)
            effort[:, self.ids] = tau
            if self.lab3:
                self.robot.actuators.target_command.set_effort_index(value=effort)
            else:
                self.robot.set_joint_effort_target(effort)
            self.robot.write_data_to_sim()
            self.sim.step()
            self.robot.update(DT)
        return self.state()


def workshop(args, sim_cfg):
    import isaaclab.sim as sim_utils
    from isaaclab.actuators import ImplicitActuatorCfg
    from isaaclab.assets import Articulation, ArticulationCfg
    from training import run

    sim = sim_utils.SimulationContext(sim_cfg)
    if hasattr(sim_utils, "create_prim"):
        create_prim = sim_utils.create_prim
    else:
        from isaacsim.core.utils.prims import create_prim
    count = args.envs if args.mode == "train" else 1
    for i in range(count):
        create_prim(
            f"/World/Rig{i}", "Xform", translation=(1.5 * (i % 8), 1.5 * (i // 8), 0)
        )
    light = sim_utils.DomeLightCfg(intensity=2500)
    light.func("/World/Light", light)
    config = ArticulationCfg(
        prim_path="/World/Rig.*/Leg",
        spawn=sim_utils.UsdFileCfg(usd_path=str(args.usd.resolve())),
        actuators={
            "motors": ImplicitActuatorCfg(
                joint_names_expr=[".*"], stiffness=0.0, damping=0.0
            )
        },
    )
    robot = Articulation(config)
    sim.set_camera_view([1.4, 1.4, 0.6], [0, 0, -0.25])
    sim.reset()
    args.out.mkdir(parents=True, exist_ok=True)
    if args.mode == "train" and args.style and args.motion is None:
        make_motion(args.out / "demo.npz")
    run(IsaacLeg(sim, robot, args.lab3), args)


if __name__ == "__main__":
    args = arguments()
    if not args.usd.is_file():
        raise SystemExit(f"找不到 {args.usd}，使用转换器打印的 USD 主文件路径")
    if args.lab3:
        from isaaclab.app import launch_simulation
        from isaaclab.sim import SimulationCfg
        from isaaclab_physx.physics import PhysxCfg

        cfg = SimulationCfg(dt=DT, device=args.device, physics=PhysxCfg())
        with launch_simulation(cfg, args):
            workshop(args, cfg)
    else:
        from isaaclab.app import AppLauncher

        app = AppLauncher(args).app
        try:
            from isaaclab.sim import SimulationCfg

            workshop(args, SimulationCfg(dt=DT, device=args.device))
        finally:
            app.close()
