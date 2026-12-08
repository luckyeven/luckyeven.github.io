"""单关节 PPO＋AMP 练习。运行 python ppo_amp_joint.py --iterations 160。"""
import argparse
import math

import torch
from torch import nn
from torch.distributions import Normal


DT = 0.02
OMEGA = 2 * math.pi
AMPLITUDE = 0.35
VELOCITY = AMPLITUDE * OMEGA
HORIZON = 32
ENVIRONMENTS = 32


def mlp(inputs):
    return nn.Sequential(nn.Linear(inputs, 32), nn.Tanh(), nn.Linear(32, 1), nn.Flatten(0, 1))


def policy_obs(q, dq, phase):
    return torch.stack([q / AMPLITUDE, dq / VELOCITY, phase.sin(), phase.cos()], dim=-1)


def style_frame(q, dq):
    return torch.stack([q / AMPLITUDE, dq / VELOCITY], dim=-1)


def expert_frames(phase):
    def frame(t):
        return style_frame(AMPLITUDE * t.sin(), VELOCITY * t.cos())
    return torch.cat([frame(phase), frame(phase + OMEGA * DT)], dim=-1)


def train(iterations, seed, style_weight):
    torch.manual_seed(seed)
    torch.set_num_threads(1)
    actor, critic, disc = mlp(4), mlp(4), mlp(4)
    log_std = nn.Parameter(torch.tensor(-0.6))
    policy_parameters = [*actor.parameters(), *critic.parameters(), log_std]
    ppo_optimizer = torch.optim.Adam(policy_parameters, lr=3e-4)
    d_optimizer = torch.optim.Adam(disc.parameters(), lr=3e-4)
    phase = torch.rand(ENVIRONMENTS) * 2 * math.pi
    q = AMPLITUDE * phase.sin()
    dq = VELOCITY * phase.cos()

    for iteration in range(iterations):
        rollout = []
        with torch.no_grad():
            for _ in range(HORIZON):
                obs = policy_obs(q, dq, phase)
                policy = Normal(actor(obs), log_std.exp())
                action = policy.sample()
                before = style_frame(q, dq)
                # 单关节阻尼弹簧，策略采样值经 tanh 后产生有限力矩。
                dq = dq + DT * (25 * action.tanh() - 1.5 * dq - 5 * q)
                q = q + DT * dq
                phase = phase + OMEGA * DT
                z = torch.cat([before, style_frame(q, dq)], dim=-1)
                task = torch.exp(-8 * (q - AMPLITUDE * phase.sin()).square())
                style = (1 - (disc(z) - 1).square() / 4).clamp_min(0)
                reward = (1 - style_weight) * task + style_weight * style
                rollout.append((obs, action, policy.log_prob(action), critic(obs), reward, z, task, style))
            obs, act, old_lp, values, reward, windows, task, style = map(torch.stack, zip(*rollout))
            # 轨迹在采样批次之间延续，最后一个采样步从下一状态价值引导估值。
            tail = critic(policy_obs(q, dq, phase))
            advantage = torch.empty_like(reward)
            carry = torch.zeros_like(tail)
            for t in reversed(range(HORIZON)):
                delta = reward[t] + 0.99 * tail - values[t]
                carry = delta + 0.99 * 0.95 * carry
                advantage[t], tail = carry, values[t]
            targets = (advantage + values).flatten()
            advantage = (advantage.flatten() - advantage.mean()) / (advantage.std() + 1e-8)

        obs, act, old_lp = obs.flatten(0, 1), act.flatten(), old_lp.flatten()
        windows = windows.flatten(0, 1)
        for _ in range(2):
            for ids in torch.randperm(len(act)).split(256):
                policy = Normal(actor(obs[ids]), log_std.exp())
                ratio = (policy.log_prob(act[ids]) - old_lp[ids]).exp()
                signal = advantage[ids]
                actor_loss = -torch.minimum(ratio * signal, ratio.clamp(0.8, 1.2) * signal).mean()
                critic_loss = (critic(obs[ids]) - targets[ids]).square().mean()
                ppo_optimizer.zero_grad()
                (actor_loss + 0.5 * critic_loss - 0.01 * policy.entropy().mean()).backward()
                nn.utils.clip_grad_norm_(policy_parameters, 1.0)
                ppo_optimizer.step()

                demo = expert_frames(torch.rand(len(ids)) * 2 * math.pi).requires_grad_(True)
                expert_d, policy_d = disc(demo), disc(windows[ids])
                mse = ((expert_d - 1).square().mean() + (policy_d + 1).square().mean()) / 2
                gradient, = torch.autograd.grad(expert_d.sum(), demo, create_graph=True)
                d_optimizer.zero_grad()
                (mse + 2 * gradient.square().sum(-1).mean()).backward()
                d_optimizer.step()
        if iteration == 0 or (iteration + 1) % 10 == 0 or iteration + 1 == iterations:
            print(f"{iteration + 1:4}  task={task.mean():.4f}  style={style.mean():.4f}  "
                  f"mixed={reward.mean():.4f}  D_expert={expert_d.mean().item():+.3f}  "
                  f"D_policy={policy_d.mean().item():+.3f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iterations", type=int, default=160)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--style-weight", type=float, default=0.3)
    args = parser.parse_args()
    if not 0 <= args.style_weight <= 1:
        parser.error("--style-weight 的范围是 0 到 1")
    if args.iterations < 1:
        parser.error("--iterations 应至少为 1")
    train(args.iterations, args.seed, args.style_weight)
