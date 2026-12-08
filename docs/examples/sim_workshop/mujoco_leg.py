"""从 URDF 生成力矩驱动 MJCF，或在 MuJoCo 运行两关节实验。"""

import time
import xml.etree.ElementTree as ET
from pathlib import Path

import mujoco
import numpy as np
from contract import DECIMATION, DT, JOINTS, KD, KP, LIMIT, REST, make_motion

HERE = Path(__file__).resolve().parent


def prepare(out):
    out.mkdir(parents=True, exist_ok=True)
    model = mujoco.MjModel.from_xml_path(str(HERE / "bench_leg.urdf"))
    path = out / "bench_leg.xml"
    mujoco.mj_saveLastXML(str(path), model)
    tree = ET.parse(path)
    root = tree.getroot()
    option = root.find("option")
    if option is None:
        option = ET.SubElement(root, "option")
    option.set("timestep", str(DT))
    actuator = ET.SubElement(root, "actuator")
    for name, limit in zip(JOINTS, LIMIT):
        ET.SubElement(
            actuator,
            "motor",
            name=name + "_motor",
            joint=name,
            gear="1",
            ctrllimited="true",
            ctrlrange=f"{-limit} {limit}",
        )
    ET.indent(tree)
    tree.write(path, encoding="utf-8", xml_declaration=True)
    make_motion(out / "demo.npz")
    return path


class MujocoLeg:
    def __init__(self, xml, count):
        import torch

        self.torch = torch
        self.device = torch.device("cpu")
        self.model = mujoco.MjModel.from_xml_path(str(xml))
        self.worlds = [mujoco.MjData(self.model) for _ in range(count)]
        self.qadr = [self.model.joint(n).qposadr[0] for n in JOINTS]
        self.vadr = [self.model.joint(n).dofadr[0] for n in JOINTS]
        self.motors = [self.model.actuator(n + "_motor").id for n in JOINTS]
        if abs(self.model.opt.timestep - DT) > 1e-9:
            raise ValueError("MJCF 的 timestep 与 contract.py 不同")

    def reset(self):
        for data in self.worlds:
            mujoco.mj_resetData(self.model, data)
            data.qpos[self.qadr] = REST
            mujoco.mj_forward(self.model, data)
        return self.state()

    def state(self):
        def batch(field, ids):
            values = np.stack([getattr(data, field)[ids] for data in self.worlds])
            return self.torch.as_tensor(values, dtype=self.torch.float32)

        return batch("qpos", self.qadr), batch("qvel", self.vadr)

    def step(self, targets):
        for data, target in zip(self.worlds, targets.detach().cpu().numpy()):
            for _ in range(DECIMATION):
                tau = KP * (target - data.qpos[self.qadr]) - KD * data.qvel[self.vadr]
                data.ctrl[self.motors] = np.clip(tau, -np.array(LIMIT), LIMIT)
                mujoco.mj_step(self.model, data)
        return self.state()


if __name__ == "__main__":
    from argparse import ArgumentParser

    parser = ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["prepare", "step", "train", "play"])
    parser.add_argument("--out", type=Path, default=HERE / "build")
    parser.add_argument("--envs", type=int, default=8)
    parser.add_argument("--iterations", type=int, default=60)
    parser.add_argument("--style", type=float, default=0.3)
    parser.add_argument("--policy", type=Path)
    parser.add_argument("--motion", type=Path)
    parser.add_argument("--viewer", action="store_true")
    args = parser.parse_args()
    xml = args.out / "bench_leg.xml"
    if args.mode == "prepare":
        print(prepare(args.out))
    else:
        from training import run

        env = MujocoLeg(xml, args.envs if args.mode == "train" else 1)
        print(
            "qpos addresses",
            env.qadr,
            "dof addresses",
            env.vadr,
            "actuator ids",
            env.motors,
        )
        if args.viewer and args.mode in ("step", "play"):
            import mujoco.viewer

            with mujoco.viewer.launch_passive(env.model, env.worlds[0]) as viewer:
                viewer.cam.lookat[:] = [0, 0, -0.3]
                viewer.cam.distance = 1.5

                def draw():
                    viewer.sync()
                    time.sleep(DT * DECIMATION)

                run(env, args, draw=draw)
        else:
            run(env, args)
