# 教学机器人仿真入门与双关节台架实验

按顺序打开[模型与 Isaac Sim](https://luckyeven.github.io/read.html?course=isaac-sim#workshop)、[Isaac Lab 与人形训练](https://luckyeven.github.io/read.html?course=isaac-lab#workshop)和[MuJoCo](https://luckyeven.github.io/read.html?course=mujoco#workshop)。按已安装的版本选择命令。

## 教学机器人整机

在[三维模型](https://luckyeven.github.io/xuandun.html?joint=left_knee_pitch)中选中左膝，观察屈膝时脚的位置。下载[教学机器人模型包](https://luckyeven.github.io/model/xuandun_b93.zip)和[练习包](https://luckyeven.github.io/examples/sim_workshop.zip)，解压到同一目录。保留网格目录和文件名的大小写。

```text
sim_workshop/
    xuandun.py
    robot.example.json
xuandun_b93/
    xuandun_b93.urdf
    meshes/
```

进入 `sim_workshop`，在独立的 Python 3.12 环境运行。脚本也可以直接读取网站源码里的 `docs/model`。自选路径时用 `--urdf` 指定 URDF 文件。

```sh
python -m pip install mujoco==3.3.7 numpy
python xuandun.py
python xuandun.py --side right --degrees 30
# 有图形桌面时可以查看循环屈膝
python xuandun.py --viewer
```

程序固定骨盆 `BASE_S`，只转动一侧膝关节，用正运动学计算两脚坐标原点的位移。默认将左膝从 0° 弯到 30°，`L_FOOT` 应移动约 (−267.1, −28.1, +75.5) mm，`R_FOOT` 不动。试着换成右膝，观察横向位移如何变化。模型的 31 个转轴和限位仅用于仿真。

## 两关节台架对照

在同一目录和虚拟环境中执行。台架使用独立的 `bench_leg.urdf`，可单独运行。prepare 生成固定基座台架的 MJCF 与演示轨迹。step 与 play 分别记录五秒阶跃和五秒策略回放。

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
4. 将台架的 `IsaacLeg_step.csv` 拖入 MuJoCo 讲义的文件选择器，与同轴同时间的记录对照。

`mj_reference_actor.pt` 是由本包在 CPU 上以 MuJoCo 3.3.7、8 个环境、60 轮更新、风格权重 0.3、种子 7 训练导出的两关节 Actor。用它在兼容版本的 MuJoCo 上走通加载、推理和控制环。

## 教学机器人的浮动基座任务

按[整机任务讲义](https://luckyeven.github.io/read.html?course=isaac-lab#your-humanoid)导出 USD，复制 `robot.example.json` 为 `robot.json`。清单已填入教学机器人的根和四个末端。若使用上面的 ZIP 目录，将 `urdf` 改为 `../xuandun_b93/xuandun_b93.urdf`。检查转换器输出的 `usd` 路径、对应版本的四元数顺序，以及各关节增益、跌倒高度和复位抬高量。

自行准备与教学机器人 31 轴匹配的行走专家动作 `walk_retargeted.npz`，再运行 `humanoid_task.py` 生成任务。脚本在已安装的 Isaac Lab 源码下创建独立目录。按本练习的四个末端计算，每帧 87 维，两帧 174 维。台架的演示轨迹和两关节策略仅用于上面的对照实验。
