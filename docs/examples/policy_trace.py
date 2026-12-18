"""离线复算一拍行走策略。只需 NumPy，可选 PyTorch 核对网络。

python policy_trace.py
python policy_trace.py --history 3 --steps 4
python policy_trace.py --history 8 --steps 2 --json
python policy_trace.py --check-torch

权重、关节参数和观测值都是教学用的合成数据。基座读数与命令固定，
29 个关节分别积分，不含接触、耦合或延迟。这个程序不能用于驱动电机。
"""
import argparse
import json

import numpy as np


N = 29
FIELDS = {"omega": 3, "gravity": 3, "command": 3, "pos": N, "vel": N, "last": N}
D = sum(FIELDS.values())  # 96
Q0 = np.zeros(N)
Q0[[0, 1, 9, 10, 13, 14]] = [-0.2, -0.2, 0.4, 0.4, -0.2, -0.2]


def observe(q, dq, last, omega, roll, pitch, command):
    """各行是独立环境。关节数组已按策略顺序排好，角度用 rad，角速度用 rad/s。"""
    # R_WB = Rz(yaw) Ry(pitch) Rx(roll)，把世界向下的单位向量转到机身。
    gravity = np.stack([np.sin(pitch), -np.sin(roll) * np.cos(pitch),
                        -np.cos(roll) * np.cos(pitch)], axis=-1)
    # command = [前向速度, 左向速度, 偏航角速度]，前两项单位 m/s。
    # 参考关节速度全为 0。last 是上一拍裁剪后、乘 0.25 前的无量纲动作。
    return dict(omega=omega, gravity=gravity, command=command,
                pos=q - Q0, vel=dq, last=last)


def push(history, frame, H, reset=None):
    """每个字段单独维护 [B, H, 宽度]，最左边是最早一拍。"""
    B = len(frame["pos"])
    if reset is None:
        reset = np.zeros(B, dtype=bool)
    new = {}
    for name, width in FIELDS.items():
        value = np.asarray(frame[name], dtype=np.float64)
        if value.shape != (B, width) or not np.isfinite(value).all():
            raise ValueError(f"{name} 需要形状为 {(B, width)} 的有限数值")
        if history is None:
            new[name] = np.repeat(value[:, None, :], H, axis=1)
        else:
            new[name] = np.concatenate([history[name][:, 1:, :], value[:, None, :]], axis=1)
            # 单个环境开始新回合时，只用它自己的首帧重填，调用方也要清零 last。
            new[name][reset] = value[reset, None, :]
    return new


def flatten(history):
    B = len(history["pos"])
    # 先按时间展开一项的所有帧，再拼下一项。直接把整帧连起来会改变列的语义。
    return np.concatenate([history[name].reshape(B, -1) for name in FIELDS], axis=1)


def latest(H):
    """每项最新一帧的首列，索引从 0 开始。"""
    start, result = 0, {}
    for name, width in FIELDS.items():
        result[name] = start + (H - 1) * width
        start += H * width
    return result


def make_actor(H):
    """用确定性规则造参数，方便逐列追踪贡献。实际训练中这些参数由优化器更新。"""
    dims = [D * H, 512, 256, 128, N]
    col = latest(H)
    layers = []
    for layer, (inputs, outputs) in enumerate(zip(dims, dims[1:])):
        o, i = np.ogrid[:outputs, :inputs]
        W = ((o * 37 + i * 17 + layer * 13 + o * i * 7) % 101 - 50) * 0.00024
        b = ((np.arange(outputs) * 3 + layer * 5) % 11 - 5) * 0.002
        for j in range(N):
            if layer == 0:
                s = -1 if j % 2 == 0 else 1
                W[j, col["omega"] + 2] += 0.08
                W[j, col["gravity"]] += 0.2
                c = col["command"]
                W[j, c:c+3] += [0.6, 0.2 * s, 0.35 * s]
                W[j, col["pos"] + j] -= 1.2
                W[j, col["vel"] + j] -= 0.08
                W[j, col["last"] + j] += 0.18
            else:
                W[j, j] += 1
        layers.append((W, b))
    return layers


def elu(z):
    # 只对负半轴求 exp(z) − 1，正数保持原值。
    return np.maximum(z, 0) + np.expm1(np.minimum(z, 0))


def forward(x, layers):
    # x 为 [B, 96H]，W 为 [输出宽度, 输入宽度]，b 在每个环境复用。
    (W1, b1), (W2, b2), (W3, b3), (W4, b4) = layers
    z = x @ W1.T + b1
    h1 = elu(z)
    h2 = elu(h1 @ W2.T + b2)
    h3 = elu(h2 @ W3.T + b3)
    raw = h3 @ W4.T + b4  # 推理时取均值，末层线性
    return dict(x=x, z=z, h1=h1, h2=h2, h3=h3, raw=raw)


def check_torch(result, layers):
    import torch
    from torch.nn import functional as F

    t = torch.from_numpy(result["x"])
    for k, ((W, b), name) in enumerate(zip(layers, ("h1", "h2", "h3", "raw"))):
        t = F.linear(t, torch.from_numpy(W), torch.from_numpy(b))
        if k == 0:
            np.testing.assert_allclose(t.numpy(), result["z"], atol=1e-11, rtol=1e-11)
        if name != "raw":
            t = F.elu(t)
        np.testing.assert_allclose(t.numpy(), result[name], atol=1e-11, rtol=1e-11)


def simulate(q, dq, raw):
    """策略每 20 ms 换一次目标，PD 每 5 ms 根据新的反馈重算一次力矩。"""
    action = np.clip(raw, -1, 1)  # 本实验的教学限幅
    target = Q0 + 0.25 * action
    dt, inertia = 0.005, 0.25
    for substep in range(4):
        tau = np.clip(80 * (target - q) - 3 * dq, -20, 20)
        if substep == 0:
            first_tau = tau
        # 半隐式欧拉先算新速度，再用新速度更新位置。
        dq = dq + dt * tau / inertia
        q = q + dt * dq
    return dict(action=action, target=target, tau=first_tau, q_next=q, dq_next=dq)


def rollout(H=8, steps=1, verify=False):
    # 这里演示 B=1，索引 9 是左膝。输出时才取走批次轴。
    q = Q0[None, :].copy()
    q[0, 9] += 0.2
    dq = np.zeros_like(q)
    dq[0, 9] = -0.5
    last = np.zeros_like(q)
    omega = np.array([[0.04, -0.08, 0.12]])
    roll, pitch = np.deg2rad([[0.0], [10.0]])
    command = np.array([[0.8, 0.1, 0.3]])
    history = None
    layers = make_actor(H)
    for _ in range(steps):
        frame = observe(q, dq, last, omega, roll, pitch, command)
        history = push(history, frame, H)
        result = forward(flatten(history), layers)
        if verify:
            check_torch(result, layers)
        result.update(simulate(q, dq, result["raw"]))
        q, dq, last = result["q_next"], result["dq_next"], result["action"]
        yield {name: value[0] for name, value in result.items()}


def main():
    parser = argparse.ArgumentParser(description="从观测到下一拍关节反馈")
    parser.add_argument("--history", type=int, choices=(3, 8), default=8)
    parser.add_argument("--steps", type=int, default=1)
    parser.add_argument("--json", action="store_true", help="逐拍输出全部中间张量")
    parser.add_argument("--check-torch", action="store_true", help="用 PyTorch 逐层核对")
    args = parser.parse_args()
    if args.steps < 1:
        parser.error("--steps 必须大于零")
    H = args.history
    records = rollout(H, args.steps, args.check_torch)
    if args.json:
        print(json.dumps([{k: v.tolist() for k, v in r.items()} for r in records], allow_nan=False))
        return
    c = latest(H)
    j = 9
    print(f"输入 [1, {D * H}] → 512 → 256 → 128 → 输出 [1, {N}]")
    for step, r in enumerate(records):
        x = r["x"]
        print(f"第 {step} 拍  t = {step*20} ms  command = {x[c['command']:c['command']+3]}")
        for name in ("pos", "vel", "last"):
            index = c[name] + j
            print(f"  {name}  x[{index}] = {x[index]:+.8f}")
        for name in ("z", "h1", "h2", "h3", "raw", "action", "target", "tau", "q_next", "dq_next"):
            print(f"  {name}[{j}] = {r[name][j]:+.8f}")
    if args.check_torch:
        print("PyTorch 逐层核对通过")


if __name__ == "__main__":
    main()
