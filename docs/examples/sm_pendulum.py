"""CPU 版 PPO。角度从直立算起，目标是让铰接倒立摆保持平衡。"""
import torch
from torch import nn
from torch.distributions import Normal

torch.manual_seed(7)
torch.set_num_threads(1)
N, T = 64, 48
gamma, lam = 0.99, 0.95

def net():
    return nn.Sequential(nn.Linear(2, 32), nn.Tanh(), nn.Linear(32, 1), nn.Flatten(0, 1))

actor, critic = net(), net()
log_std = nn.Parameter(torch.tensor(-0.45))
params = [*actor.parameters(), *critic.parameters(), log_std]
opt = torch.optim.Adam(params, lr=0.003)

def step(x, a):
    # 单位质量、单位长度的点质量摆。先更新角速度，再更新角度。
    q, v = x.unbind(-1)
    v = v + 0.025 * (9.81 * q.sin() - 0.3 * v + 8 * a.tanh())
    q = q + 0.025 * v
    done = q.abs() >= 0.5
    reward = 1 - 3 * q.square() - 0.05 * v.square() - 0.02 * a.tanh().square()
    return torch.stack([q, v], -1), reward, done

def reset():
    return (torch.rand(N, 2) - 0.5) * torch.tensor([0.5, 0.6])

@torch.no_grad()
def evaluate():
    # 固定 64 个初始角，角速度为 0。只用策略均值，倒下后不再记分。
    x = torch.stack([torch.linspace(-0.25, 0.25, N), torch.zeros(N)], -1)
    alive, ticks = torch.ones(N, dtype=torch.bool), torch.zeros(N)
    for _ in range(200):
        x, _, done = step(x, actor(x))
        alive &= ~done
        ticks += alive
    return ticks.mean().item()

x = reset()
print('初始平均平衡步数', evaluate())
for it in range(40):
    rows = []
    with torch.no_grad():
        for _ in range(T):
            dist = Normal(actor(x), log_std.exp())
            a = dist.sample()
            nxt, r, done = step(x, a)
            rows.append((x, a, dist.log_prob(a), critic(x), r, (~done).float()))
            x = torch.where(done[:, None], reset(), nxt)
        obs, act, old_lp, value, reward, mask = map(torch.stack, zip(*rows))
        tail, carry = critic(x), torch.zeros(N)
        adv = torch.empty_like(value)
        for t in reversed(range(T)):
            delta = reward[t] + gamma * mask[t] * tail - value[t]
            carry = delta + gamma * lam * mask[t] * carry
            adv[t], tail = carry, value[t]
        target = (adv + value).flatten()
        adv = ((adv - adv.mean()) / (adv.std() + 1e-8)).flatten()

    obs, act, old_lp = obs.flatten(0, 1), act.flatten(), old_lp.flatten()
    for _ in range(4):
        for idx in torch.randperm(T * N).split(512):
            dist = Normal(actor(obs[idx]), log_std.exp())
            ratio = (dist.log_prob(act[idx]) - old_lp[idx]).exp()
            clipped = ratio.clamp(0.8, 1.2)
            policy = -torch.minimum(ratio * adv[idx], clipped * adv[idx]).mean()
            mse = (critic(obs[idx]) - target[idx]).square().mean()
            loss = policy + 0.5 * mse - 0.005 * dist.entropy().mean()
            opt.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(params, 1.0)
            opt.step()
    if (it + 1) % 5 == 0:
        print(it + 1, '平均平衡步数', evaluate(), '标准差', round(log_std.exp().item(), 4))
