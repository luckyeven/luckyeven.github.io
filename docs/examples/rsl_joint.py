"""RSL-RL 单关节练习。CPU 上训练、保存、恢复和回放，无需机器人仿真器。"""
import argparse
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import torch
from rsl_rl.runners import OnPolicyRunner


VERSIONS = ("2.3.1", "2.3.3", "3.1.2", "5.5.1", "5.5.2", "6.1.0")


class JointTask:
    device = "cpu"
    num_actions = 1
    max_episode_length = 32

    def __init__(self, num_envs):
        self.num_envs = num_envs
        self.cfg = {}
        self.q = torch.zeros(num_envs)
        self.target = torch.empty(num_envs).uniform_(-1, 1)
        self.episode_length_buf = torch.zeros(num_envs, dtype=torch.long)

    def features(self):
        time_left = 1 - self.episode_length_buf / self.max_episode_length
        return torch.stack((self.target - self.q, time_left), dim=1)

    def advance(self, actions):
        u = actions[:, 0].clamp(-1, 1)
        self.q += 0.2 * u
        self.episode_length_buf += 1
        reward = -(self.target - self.q).square() - 0.01 * u.square()
        done = self.episode_length_buf >= self.max_episode_length
        # 固定长度任务把剩余时间放入观测，最后一步是真正的回合终点。
        self.q[done] = 0
        self.target[done] = torch.empty_like(self.target[done]).uniform_(-1, 1)
        self.episode_length_buf[done] = 0
        return reward, done


class ExtraJoint(JointTask):
    def get_observations(self):
        obs = self.features()
        return obs, {"observations": {"critic": obs}}

    def step(self, actions):
        reward, done = self.advance(actions)
        obs, extras = self.get_observations()
        return obs, reward, done, extras


class GroupedJoint(JointTask):
    def get_observations(self):
        from tensordict import TensorDict
        return TensorDict({"policy": self.features()}, batch_size=[self.num_envs])

    def step(self, actions):
        reward, done = self.advance(actions)
        return self.get_observations(), reward, done, {}


def training_config(major):
    loop = {"num_steps_per_env": 16, "save_interval": 10}
    ppo = {"num_learning_epochs": 3, "num_mini_batches": 4,
           "learning_rate": 0.001, "gamma": 0.99, "lam": 0.95, "clip_param": 0.2}
    policy = {"actor_hidden_dims": [32, 32], "critic_hidden_dims": [32, 32],
              "activation": "elu", "init_noise_std": 0.6}
    ppo["class_name"] = "PPO"
    cfg = dict(loop, algorithm=ppo)
    if major <= 3:
        cfg["policy"] = dict(policy, class_name="ActorCritic")
        if major == 2:
            cfg["empirical_normalization"] = False
        else:
            cfg["obs_groups"] = {"policy": ["policy"], "critic": ["policy"]}
            cfg["policy"].update(actor_obs_normalization=False, critic_obs_normalization=False)
    else:
        cfg["obs_groups"] = {"actor": ["policy"], "critic": ["policy"]}
        model = {"class_name": "MLPModel", "hidden_dims": [32, 32], "activation": "elu"}
        cfg["critic"] = dict(model)
        cfg["actor"] = dict(model)
        cfg["actor"]["distribution_cfg"] = {"class_name": "GaussianDistribution", "init_std": 0.6}
    return cfg


@torch.inference_mode()
def evaluate(runner, env_type):
    env = env_type(16)
    env.target = torch.linspace(-1, 1, env.num_envs)
    policy = runner.get_inference_policy(device="cpu")
    errors = []
    for _ in range(16):
        obs = env.get_observations()
        if isinstance(env, ExtraJoint):
            obs = obs[0]
        env.step(policy(obs))
        errors.append((env.target - env.q).abs().mean())
    return torch.stack(errors).mean().item()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", required=True, choices=VERSIONS)
    parser.add_argument("--iterations", type=int, default=40)
    parser.add_argument("--resume", type=Path)
    parser.add_argument("--out", type=Path, default=Path("runs/joint"))
    args = parser.parse_args()
    if args.iterations < 0 or (args.iterations == 0 and not args.resume):
        parser.error("首次训练至少需要一次更新；仅回放时指定 --resume 并使用 --iterations 0")
    major = int(args.version.split(".")[0])
    package = "rsl-rl-lib"
    try:
        installed = version(package)
    except PackageNotFoundError:
        parser.error("当前环境中缺少 " + package)
    if installed != args.version:
        parser.error(f"当前环境为 {installed}，所选讲义为 {args.version}")
    torch.manual_seed(7)
    torch.set_num_threads(1)
    env_type = ExtraJoint if major == 2 else GroupedJoint
    path = args.out / args.version
    path.mkdir(parents=True, exist_ok=True)
    runner = OnPolicyRunner(env_type(64), training_config(major), log_dir=str(path), device="cpu")
    if args.resume:
        runner.load(str(args.resume))
    print(f"start tracking MAE = {evaluate(runner, env_type):.4f} rad")
    if args.iterations:
        runner.learn(num_learning_iterations=args.iterations)
        runner.save(str(path / "joint.pt"))
    print(f"end tracking MAE = {evaluate(runner, env_type):.4f} rad")


if __name__ == "__main__":
    main()
