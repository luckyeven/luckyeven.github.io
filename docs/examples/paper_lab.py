"""三篇精读的数值实验。Python 3 标准库，无需安装仿真器。"""
import argparse
import math
import random


def gae(rewards, values, gamma, lam, terminated):
    """单段 rollout。采样边界处停止 GAE，时间截断保留最后状态的价值。"""
    advantages = [0.0] * len(rewards)
    deltas = []
    for t, reward in enumerate(rewards):
        following = 0.0 if terminated and t == len(rewards) - 1 else values[t + 1]
        deltas.append(reward + gamma * following - values[t])
    tail = 0.0
    for t in reversed(range(len(rewards))):
        tail = deltas[t] + gamma * lam * tail
        advantages[t] = tail
    return deltas, advantages


def ppo():
    for terminated in (True, False):
        delta, adv = gae([0.4, 0.6, 1.0], [0.5, 0.7, 0.8, 0.9], 0.9, 0.8, terminated)
        print("摔倒" if terminated else "时间截断", "delta", [round(v, 4) for v in delta],
              "advantage", [round(v, 4) for v in adv])
    for advantage in (1, -1):
        for ratio in (0.6, 1, 1.4):
            raw = ratio * advantage
            clipped = min(1.2, max(0.8, ratio)) * advantage
            print(f"A={advantage:+d} ratio={ratio:.1f} raw={raw:.2f} "
                  f"clipped={clipped:.2f} actor_loss={-min(raw, clipped):.2f}")


def fit_disc(p_expert, p_policy):
    """两个离散动作类别的最小二乘判别器，每类各有一个待学标量。"""
    scores = [0.0, 0.0]
    for _ in range(150):
        for j, (e, p) in enumerate(zip(p_expert, p_policy)):
            gradient = e * (scores[j] - 1) + p * (scores[j] + 1)
            scores[j] -= 0.15 * gradient
    return scores


def amp():
    expert, policy = [0.8, 0.2], [0.2, 0.8]
    scores = fit_disc(expert, policy)
    for name, d in zip(("抬脚", "拖脚"), scores):
        style = max(0.0, 1 - (d - 1) ** 2 / 4)
        print(f"{name} D={d:.4f} style={style:.4f} mixed={0.7 * 0.6 + 0.3 * style:.4f}")
    print("两种来源频率相同", fit_disc(expert, expert))


def imagine(theta, gain, horizon):
    """x' = x + gain * theta * (1-x)，逐步奖励为 -(1-x')²。"""
    x = sensitivity = total = gradient = 0.0
    for _ in range(horizon):
        sensitivity = (1 - gain * theta) * sensitivity + gain * (1 - x)
        x += gain * theta * (1 - x)
        total -= (1 - x) ** 2
        gradient += 2 * (1 - x) * sensitivity
    return total, gradient


def supermimic():
    # 用记录的执行动作拟合 x' - x = b a。噪声只用于生成仿真日志。
    rng = random.Random(7)
    records = []
    for _ in range(100):
        x, action = rng.uniform(-1, 1), rng.uniform(-1, 1)
        next_x = x + 0.5 * action + rng.gauss(0, 0.005)
        records.append((x, action, next_x))
    fitted = sum(a * (n - x) for x, a, n in records) / sum(a*a for _, a, _ in records)
    print(f"由状态转移拟合 b={fitted:.4f}")
    theta, h, eps = 0.5, 2, 1e-5
    for gain in (0.5, fitted, -fitted):
        score, grad = imagine(theta, gain, h)
        fd = (imagine(theta + eps, gain, h)[0] - imagine(theta - eps, gain, h)[0]) / (2 * eps)
        assert math.isclose(grad, fd, rel_tol=1e-6, abs_tol=1e-8)
        actual_change = imagine(theta + 0.02 * grad, 0.5, h)[0] - imagine(theta, 0.5, h)[0]
        print(f"b={gain:+.4f} J={score:.5f} analytic={grad:.5f} "
              f"finite_diff={fd:.5f} 环境回报变化={actual_change:+.5f}")


if __name__ == "__main__":
    demos = {"ppo": ppo, "amp": amp, "supermimic": supermimic}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paper", choices=demos)
    demos[parser.parse_args().paper]()
