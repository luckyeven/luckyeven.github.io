# 从 URDF 到 PPO＋AMP

按顺序打开[模型与 Isaac Sim](https://luckyeven.github.io/read.html?course=isaac-sim#workshop)、[Isaac Lab 与人形训练](https://luckyeven.github.io/read.html?course=isaac-lab#workshop)和[MuJoCo](https://luckyeven.github.io/read.html?course=mujoco#workshop)。按已安装的版本选择命令。

## 从 CPU 开始

在此目录和同一 Python 3.12 虚拟环境中执行。prepare 生成固定基座台架的 MJCF 与演示轨迹。step 与 play 分别记录五秒阶跃和五秒策略回放。

```sh
python -m pip install mujoco==3.3.7 numpy
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python mujoco_leg.py prepare
python mujoco_leg.py step
python free_contact.py
python mujoco_leg.py play --policy mj_reference_actor.pt
python mujoco_leg.py train --style 0 --policy build/ppo.pt
python mujoco_leg.py train --style 0.3 --policy build/amp.pt
python mujoco_leg.py play --policy build/amp.pt
```

## 读代码

1. 在 `bench_leg.urdf` 中找到髋和膝的轴、原点与限位。推算给定髋角时脚端向哪一侧移动。
2. `contract.py` 定义两个后端共同使用的关节顺序、时钟、PD 与位置缩放。比较 `isaac_leg.py` 和 `mujoco_leg.py` 中的 `reset()` 和 `step()`。
3. 在 `training.py` 依次读 `observe()`、`Expert.sample()`、`train()`。训练文件使用单条轨迹，输入支持更换或重排同名的两关节 NPZ。台架以定长截断采样，每段末端从价值函数引导估值。
4. 迁移自己的浮动人形时，按讲义复制并填写 `robot.example.json`，然后运行 `humanoid_task.py`。脚本在已安装的 NVIDIA 源码 checkout 下创建独立任务目录，接受各版本源码中指定的接口和字段。默认增益、跌倒高度和复位抬高量需要按实际模型设置。
5. 将台架的 `IsaacLeg_step.csv` 拖入 MuJoCo 讲义的文件选择器，与同轴同时间的记录对照。

`mj_reference_actor.pt` 是由本包在 CPU 上以 MuJoCo 3.3.7、8 个环境、60 轮更新、风格权重 0.3、种子 7 训练导出的两关节 Actor。用它在兼容版本的 MuJoCo 上走通加载、推理和控制环。
