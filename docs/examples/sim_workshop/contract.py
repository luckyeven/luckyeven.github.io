"""两台仿真器共同使用的关节顺序、控制周期和特征。"""

import numpy as np

JOINTS = ("hip_pitch", "knee_pitch")
DT, DECIMATION = 0.005, 4
PERIOD = DT * DECIMATION
REST = (0.0, 0.45)
SCALE = (0.55, 0.5)
KP, KD, LIMIT = (18.0, 12.0), (0.9, 0.6), (12.0, 8.0)
FREQUENCY = 0.8


def reference(phase):
    return np.stack((0.24 * np.sin(phase), 0.45 + 0.18 * np.sin(phase + 0.9)), axis=-1)


def make_motion(path):
    fps = 100
    t = np.arange(501) / fps
    phase = t * 2 * np.pi * FREQUENCY
    q = reference(phase)
    dq = (
        2
        * np.pi
        * FREQUENCY
        * np.stack((0.24 * np.cos(phase), 0.18 * np.cos(phase + 0.9)), axis=-1)
    )
    np.savez(path, fps=fps, dof_names=JOINTS, dof_positions=q, dof_velocities=dq)
