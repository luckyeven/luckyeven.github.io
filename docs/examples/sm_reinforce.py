"""四拍落脚游戏。运行 python sm_reinforce.py，仅需 NumPy。"""
import numpy as np

rng = np.random.default_rng(7)
w = 0.0
for batch in range(100):
    # 每局四次提示。+1 向右，-1 向左。最后一拍才知道是否全部踩中。
    x = rng.choice([-1.0, 1.0], size=(128, 4))
    p = 1 / (1 + np.exp(-w * x))
    right = rng.random(x.shape) < p
    hit = (right == (x > 0)).all(axis=1)
    # 整局 log 概率是四拍之和。d log P(a|x) / dw = (a-p)x。
    score = ((right - p) * x).sum(axis=1)
    grad = (hit * score).mean()
    w += 0.4 * grad  # 对期望奖励做梯度上升
    if batch in (0, 9, 49, 99):
        chance = (1 / (1 + np.exp(-w))) ** 4
        print(batch + 1, f'w={w:.4f}  grad={grad:.4f}  P(全中)={chance:.4f}')
