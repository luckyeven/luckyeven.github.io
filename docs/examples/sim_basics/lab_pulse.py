"""对固定基座台架的髋关节施加 1 N·m，持续四个物理步。"""
import argparse
import sys
from pathlib import Path

DT = 0.005


def pulse(cfg, usd, lab3):
    import torch
    import isaaclab.sim as sim_utils
    from isaaclab.actuators import ImplicitActuatorCfg
    from isaaclab.assets import Articulation, ArticulationCfg

    sim = sim_utils.SimulationContext(cfg)
    robot = Articulation(ArticulationCfg(
        prim_path="/World/Leg",
        spawn=sim_utils.UsdFileCfg(usd_path=str(usd)),
        actuators={"joints": ImplicitActuatorCfg(
            joint_names_expr=[".*"], stiffness=0.0, damping=0.0)},
    ))
    sim.reset()
    hip = robot.joint_names.index("hip_pitch")
    effort = torch.zeros((1, robot.num_joints), device=sim.device)
    effort[0, hip] = 1.0
    for step in range(4):
        if lab3:
            robot.actuators.target_command.set_effort_index(value=effort)
        else:
            robot.set_joint_effort_target(effort)
        robot.write_data_to_sim()
        sim.step()
        robot.update(DT)
        q = robot.data.joint_pos.torch if lab3 else robot.data.joint_pos
        print(f"t={(step + 1) * DT:.3f} s  hip={q[0, hip].item():.6f} rad")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--usd", type=Path, required=True)
    parser.add_argument("--lab3", action="store_true")
    if "--lab3" in sys.argv:
        from isaaclab.app import add_launcher_args, launch_simulation
        from isaaclab.sim import SimulationCfg
        from isaaclab_physx.physics import PhysxCfg

        add_launcher_args(parser)
        args = parser.parse_args()
        cfg = SimulationCfg(dt=DT, device=args.device, physics=PhysxCfg())
        with launch_simulation(cfg, args):
            pulse(cfg, args.usd.resolve(), True)
    else:
        from isaaclab.app import AppLauncher

        AppLauncher.add_app_launcher_args(parser)
        args = parser.parse_args()
        app = AppLauncher(args).app
        try:
            from isaaclab.sim import SimulationCfg

            pulse(SimulationCfg(dt=DT, device=args.device), args.usd.resolve(), False)
        finally:
            app.close()
