"""批量环境接口 reset / step。PPO 和 AMP 不依赖仿真器。"""

import csv
import math

import numpy as np
import torch
from contract import FREQUENCY, JOINTS, PERIOD, REST, SCALE
from torch import nn
from torch.distributions import Normal

OMEGA = 2 * math.pi * FREQUENCY


def frame(q, dq):
    return torch.cat((q - q.new_tensor(REST), dq / 5), dim=-1)


def observe(q, dq, phase):
    return torch.cat(
        (frame(q, dq), torch.sin(phase)[:, None], torch.cos(phase)[:, None]), dim=-1
    )


def target(action):
    return action.new_tensor(REST) + action.new_tensor(SCALE) * action


def network(inputs, outputs):
    return nn.Sequential(nn.Linear(inputs, 64), nn.Tanh(), nn.Linear(64, outputs))


class Expert:
    def __init__(self, path, device):
        with np.load(path, allow_pickle=False) as data:
            names = list(data["dof_names"].astype(str))
            if len(set(names)) != len(names):
                raise ValueError("专家文件有关节重名")
            cols = [names.index(j) for j in JOINTS]
            self.fps = float(data["fps"].item())
            q, dq = [
                torch.tensor(data[k][:, cols], dtype=torch.float32, device=device)
                for k in ("dof_positions", "dof_velocities")
            ]
        if (
            q.shape != dq.shape
            or not torch.isfinite(q).all()
            or not torch.isfinite(dq).all()
        ):
            raise ValueError("专家 q、dq 的形状或数值错误")
        self.frames = frame(q, dq)
        self.offset = self.fps * PERIOD
        if not math.isfinite(self.fps) or self.fps <= 0 or len(q) - 1 <= self.offset:
            raise ValueError("专家片段不足一个控制周期或帧率无效")

    def sample(self, count):
        times = torch.rand(count, device=self.frames.device) * (
            len(self.frames) - 1 - self.offset
        )

        def at(t):
            i = t.long().clamp_max(len(self.frames) - 2)
            return torch.lerp(self.frames[i], self.frames[i + 1], (t - i)[:, None])

        return torch.cat((at(times), at(times + self.offset)), dim=-1)


def train(env, args):
    torch.manual_seed(7)
    device = env.device
    actor, value, disc = (network(i, o).to(device) for i, o in ((6, 2), (6, 1), (8, 1)))
    log_std = nn.Parameter(torch.full((2,), -0.6, device=device))
    params = [*actor.parameters(), *value.parameters(), log_std]
    ppo = torch.optim.Adam(params, lr=1e-3)
    adversary = torch.optim.Adam(disc.parameters(), lr=3e-4)
    expert = (
        Expert(args.motion or args.out / "demo.npz", device) if args.style else None
    )
    for epoch in range(args.iterations):
        q, dq = env.reset()
        phase = torch.rand(q.shape[0], device=device) * 2 * math.pi
        rows = []
        with torch.no_grad():
            for _ in range(32):
                obs = observe(q, dq, phase)
                pi = Normal(actor(obs), log_std.exp())
                raw = pi.sample()
                before = frame(q, dq)
                q, dq = env.step(target(raw.tanh()))
                phase = phase + PERIOD * OMEGA
                z = torch.cat((before, frame(q, dq)), dim=-1)
                ref = torch.stack(
                    (0.24 * phase.sin(), 0.45 + 0.18 * (phase + 0.9).sin()), dim=-1
                )
                task = torch.exp(-15 * (q - ref).square().sum(-1))
                style = (1 - (disc(z).squeeze(-1) - 1).square() / 4).clamp_min(0)
                reward = (1 - args.style) * task + args.style * style
                rows.append(
                    (
                        obs,
                        raw,
                        pi.log_prob(raw).sum(-1),
                        value(obs).squeeze(-1),
                        reward,
                        z,
                        task,
                        style,
                    )
                )
            obs, raw, old_logp, v, r, z, task, style = map(torch.stack, zip(*rows))
            # 收集边界是定长截断。末状态还可继续运动，因此从末状态 bootstrap。
            next_value = value(observe(q, dq, phase)).squeeze(-1)
            adv = torch.zeros_like(r)
            carry = torch.zeros_like(next_value)
            for t in reversed(range(len(rows))):
                delta = r[t] + 0.99 * next_value - v[t]
                carry = delta + 0.99 * 0.95 * carry
                adv[t], next_value = carry, v[t]
            returns = (adv + v).flatten()
            advantages = (adv.flatten() - adv.mean()) / (adv.std() + 1e-8)
            obs, raw, z = [a.flatten(0, 1) for a in (obs, raw, z)]
            old_logp = old_logp.flatten()
        for _ in range(3):
            for ids in torch.randperm(len(obs), device=device).split(128):
                pi = Normal(actor(obs[ids]), log_std.exp())
                ratio = (pi.log_prob(raw[ids]).sum(-1) - old_logp[ids]).exp()
                a = advantages[ids]
                policy_loss = -torch.minimum(
                    ratio * a, ratio.clamp(0.8, 1.2) * a
                ).mean()
                critic_loss = (
                    (value(obs[ids]).squeeze(-1) - returns[ids]).square().mean()
                )
                ppo.zero_grad()
                (
                    policy_loss
                    + 0.5 * critic_loss
                    - 0.005 * pi.entropy().sum(-1).mean()
                ).backward()
                nn.utils.clip_grad_norm_(params, 1.0)
                ppo.step()
                if expert is not None:
                    positive = expert.sample(len(ids)).requires_grad_(True)
                    d_e, d_p = disc(positive), disc(z[ids])
                    (gradient,) = torch.autograd.grad(
                        d_e.sum(), positive, create_graph=True
                    )
                    loss = (
                        0.5 * ((d_e - 1).square().mean() + (d_p + 1).square().mean())
                        + 2 * gradient.square().sum(-1).mean()
                    )
                    adversary.zero_grad()
                    loss.backward()
                    adversary.step()
        if epoch == 0 or (epoch + 1) % 10 == 0 or epoch + 1 == args.iterations:
            print(
                f"update={epoch + 1} task={task.mean():.4f} style_contribution={args.style * style.mean():.4f} mixed={r.mean():.4f}",
                flush=True,
            )
    # 输出确定性动作；REST、SCALE 与 PD 继续由两个后端共享。
    path = args.policy or args.out / "actor.pt"
    torch.jit.script(nn.Sequential(actor.cpu().eval(), nn.Tanh())).save(str(path))
    print(path)


def run(env, args, draw=None):
    if args.envs < 1 or args.iterations < 1 or not 0 <= args.style <= 1:
        raise ValueError("envs、iterations 必须为正，style 应在 [0,1] 内")
    args.out.mkdir(parents=True, exist_ok=True)
    if str(env.device) == "cpu":
        torch.set_num_threads(1)
    if args.mode == "train":
        return train(env, args)
    actor = (
        torch.jit.load(
            str(args.policy or args.out / "actor.pt"), map_location=env.device
        ).eval()
        if args.mode == "play"
        else None
    )
    q, dq = env.reset()
    phase = q.new_zeros(q.shape[0])
    path = args.out / (env.__class__.__name__ + "_" + args.mode + ".csv")
    with torch.inference_mode(), path.open("w", newline="") as fp:
        log = csv.writer(fp)
        log.writerow(
            ["t_s", "q_hip", "q_knee", "dq_hip", "dq_knee", "target_hip", "target_knee"]
        )
        for i in range(250):
            if actor is None:
                desired = q.new_tensor([0.2 if i >= 25 else 0, 0.45]).expand_as(q)
            else:
                desired = target(actor(observe(q, dq, phase)))
            log.writerow(
                [i * PERIOD, *q[0].tolist(), *dq[0].tolist(), *desired[0].tolist()]
            )
            q, dq = env.step(desired)
            phase += PERIOD * OMEGA
            if draw:
                draw()
    print(path)
