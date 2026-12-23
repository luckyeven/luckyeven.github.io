"""在玄盾仓库根目录，用播放环境复测基线和指定训练目录。"""
import sys
from pathlib import Path
import numpy as np
from scripts.b93_play_policy import Simulator

def measure(s, clip):
    s.reset(clip)
    ref = s.seq['ref']
    frames = [s.d.qpos.copy()]
    for _ in range(len(ref) - 1):
        frames.append(s.tick())
    q = np.stack(frames)
    assert q.shape == ref.shape and np.isfinite(q).all()
    error = q - ref
    root_cm = 100 * np.sqrt(np.mean(np.sum(error[:, :3] ** 2, axis=1)))
    joint_deg = np.degrees(np.sqrt(np.mean(error[:, 7:] ** 2)))
    tilt = 2 * np.sum(q[:, 4:6] ** 2 - ref[:, 4:6] ** 2, axis=1)
    alert = np.flatnonzero((abs(error[:, 2]) > 0.25) | (abs(tilt) > 0.8))
    return root_cm, joint_deg, alert[0] * s.cfg['dt'] if alert.size else None

def compare(candidate=None):
    base = Path('checkpoints/latest')
    paths = [base]
    if candidate is not None:
        if candidate.resolve() == base.resolve():
            raise ValueError('两个目录相同，请选择新存档')
        paths.append(candidate)
    for folder in paths:
        s = Simulator(folder)
        print(folder, 'step', s.actor.step, 'hash', s.actor.hash[:12])
        for clip in ['L01', 'rise-front', 'rise-right', 'rise-left', 'show-spin']:
            cm, deg, first = measure(s, clip)
            print(clip, f'root={cm:.2f} cm  joints={deg:.2f} deg  first_alert_s={first}')

if __name__ == '__main__':
    compare(Path(sys.argv[1]) if len(sys.argv) > 1 else None)
