"""运行 python optimizer_step.py。需要 PyTorch，混合组还需 torch.optim.Muon。
同一批合成数据，只更新一次 PPO 策略项。数值用于检查更新幅度，不能判断训练优劣。
"""
from copy import deepcopy

import torch
from torch import nn
from torch.distributions import Independent, Normal, kl_divergence


CLIP = 0.2
ADAM = dict(lr=3e-4, betas=(0.9, 0.999), eps=1e-8, weight_decay=0.0)


def policy(actor, log_std, obs):
    # 23 个关节合成一次动作。联合 log_prob 和 KL 都返回 [batch]。
    return Independent(Normal(actor(obs), log_std.exp()), 1)


def step(initial, obs, actions, advantage, old, hybrid):
    actor, log_std = deepcopy(initial)
    params = [*actor.parameters(), log_std]
    hidden = actor[2].weight  # [64, 128]，只切换这一个矩阵
    before = hidden.detach().clone()
    if hybrid:
        rest = [p for p in params if p is not hidden]
        optimizers = [
            torch.optim.Muon([hidden], lr=3e-4, momentum=0.95, nesterov=True,
                             ns_steps=5, adjust_lr_fn="match_rms_adamw",
                             weight_decay=0.0),
            torch.optim.AdamW(rest, **ADAM),
        ]
    else:
        optimizers = [torch.optim.Adam(params, **ADAM)]
    ids = [id(p) for opt in optimizers for g in opt.param_groups for p in g["params"]]
    assert len(ids) == len(set(ids)) and set(ids) == set(map(id, params))

    old_logp = old.log_prob(actions)
    ratio = (policy(actor, log_std, obs).log_prob(actions) - old_logp).exp()
    torch.testing.assert_close(ratio, torch.ones_like(ratio))
    clipped = ratio.clamp(1 - CLIP, 1 + CLIP)
    loss = -torch.minimum(ratio * advantage, clipped * advantage).mean()
    for opt in optimizers:
        opt.zero_grad(set_to_none=True)
    loss.backward()
    # 两个优化器共享同一次反向传播，所有策略梯度一起裁剪一次。
    grad_norm = nn.utils.clip_grad_norm_(params, max_norm=1.0, error_if_nonfinite=True)
    for opt in optimizers:
        opt.step()

    with torch.no_grad():
        new = policy(actor, log_std, obs)
        kl = kl_divergence(old, new).mean()
        r = (new.log_prob(actions) - old_logp).exp()
        outside = ((r < 1 - CLIP) | (r > 1 + CLIP)).float().mean()
        relative = (hidden - before).norm() / before.norm()
        name = "Muon + AdamW" if hybrid else "Adam"
        print(f"{name:12}  裁剪前梯度范数={grad_norm:.4f}  ΔW相对范数={relative:.6f}"
              f"  KL(old||new)={kl:.6f}  clip fraction={outside:.2%}")


def main():
    torch.set_num_threads(1)
    torch.manual_seed(7)
    actor = nn.Sequential(nn.Linear(380, 128), nn.Tanh(), nn.Linear(128, 64),
                          nn.Tanh(), nn.Linear(64, 23))
    log_std = nn.Parameter(torch.full((23,), -0.6))
    obs = torch.randn(256, 380)
    with torch.no_grad():
        old = policy(actor, log_std, obs)
        actions = old.sample()
        # 用合成跟踪分数构造练习用优势，省去环境采样与 GAE。
        score = -(actions - obs[:, :23].tanh()).square().mean(-1)
        advantage = (score - score.mean()) / (score.std() + 1e-8)

    batch = ((actor, log_std), obs, actions, advantage, old)
    step(*batch, hybrid=False)
    if hasattr(torch.optim, "Muon"):
        step(*batch, hybrid=True)
    else:
        print(f"PyTorch {torch.__version__} 未提供 torch.optim.Muon，已跳过混合组。")


if __name__ == "__main__":
    main()
