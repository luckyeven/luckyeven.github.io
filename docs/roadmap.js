const paper = (id, label) => [label, 'read.html?paper=' + id];
const repo = (id, label) => [label, 'read.html?repo=' + encodeURIComponent(id)];
const stages = [
  ['工具与数学','用 Python / NumPy 熟悉向量、矩阵乘法、广播与批次轴，再用 PyTorch 验证链式法则。','写一个两层 MLP，用有限差分对照 autograd 计算一个权重的梯度。','能解释 batch × time × feature 的每一维，并复现一次参数更新。',[['机器学习数学笔记','read.html?course=book-math'],['优化器实验 · Adam 与 Muon','read.html?course=book-math#optimizers'],['PyTorch 自动微分教程','https://docs.pytorch.org/tutorials/beginner/basics/autogradqs_tutorial.html']]],
  ['机器人建模与控制','从关节轴、坐标变换、四元数和正逆运动学进入 URDF / MJCF，再理解惯性、接触、PD 与动作缩放。','在 MuJoCo 给一个关节施加阶跃目标，画出角度、速度与力矩曲线。','能核对 rad、N·m、关节顺序和浮动基座表示，能计算策略与物理周期。',[['现代机器人学笔记','read.html?course=book-modern-robotics'],['一阶响应与低通滤波','read.html?course=first-order'],['伯德图与关节扫频','read.html?course=bode'],['按版本从 URDF 搭建 Isaac Sim 台架','read.html?course=isaac-sim'],repo('google-deepmind/mujoco','MuJoCo 动力学'),repo('stack-of-tasks/pinocchio','Pinocchio 和 IK'),repo('unitreerobotics/unitree_rl_gym','PD 与控制降采样')]],
  ['强化学习基础','理解 MDP、回报、价值函数、Bellman 关系、TD、Actor–Critic 和策略梯度。掌握 terminated 与 truncated 如何影响价值估计。','先做离散小环境，再用固定轨迹手算折扣回报和 TD 误差。','能解释观测、状态、动作、奖励和优势分别怎样进入训练。',[['观测编码与策略前向动画','read.html?course=policy-io#flow'],['强化学习教材笔记','read.html?course=book-rl'],['Sutton 与 Barto 教材（第 3–6、13 章）','https://www.andrew.cmu.edu/course/10-703/textbook/BartoSutton.pdf'],paper('1506.02438','GAE 中文精读')]],
  ['PPO 与 GAE','用一次 rollout 的观测、动作和旧对数概率算出优势，再按小批量更新策略。看概率比何时触发裁剪，以及价值损失和熵各占多少。','用一个连续控制小任务跑 PPO，记录 KL、clip fraction、价值误差与回报。','能解释正负优势下裁剪为何不同，并在源码找到 old log-prob 和 bootstrap。',[paper('1707.06347','PPO 原论文中文精读'),paper('1506.02438','GAE 原论文中文精读'),['23 维策略的优化器分组','read.html?course=book-math#optimizer-ppo'],['RSL-RL 入门：第一次训练、恢复与回放','read.html?course=rsl-rl']]],
  ['人形站立与全向步态','用并行仿真建立速度跟踪基线。先站立和前进，再加侧移、倒退、原地转向与停走切换。','固定机器人模型和控制频率，逐级开放 vx、vy、yaw，并按指令分组评估。','记录跟踪误差、摔倒率、滑脚和力矩饱和，单独验证零线速度时的转向。',[['速度命令到关节动作','read.html?course=policy-io'],['站立、全向行走与抗扰实作','read.html?course=train-gait'],['按训练问题查论文','read.html?course=train-gait#gait-papers'],['从零写 Isaac Lab 的 PPO、AMP 与人形任务','read.html?course=isaac-lab'],['G1 训练和回放命令','read.html?course=rsl-rl&version=3.1.2#isaac-entry'],repo('isaac-sim/IsaacLab','Isaac Lab 环境调用链'),paper('2109.11978','并行训练原论文'),paper('2404.05695','Humanoid-Gym 中文精读'),paper('2505.20619','步态课程：站立与行走'),paper('2610.25701','从仰卧、半跪到站立行走')]],
  ['动作数据与 PPO + AMP','先做动作重定向与数据对齐，再用判别器从专家动作学习风格奖励，由 PPO 更新控制策略。','训练同一速度任务的 PPO 基线和 PPO + AMP，比较自然摆臂、静止站立与速度跟踪。','能验证专家与策略特征的坐标系、关节顺序、归一化和时间间隔，并定位风格奖励异常。',[['PPO＋AMP 训练实战：四种框架的源码','read.html?course=ppo-amp'],paper('2104.02180','AMP 原论文中文精读'),paper('1804.02717','DeepMimic 精读'),repo('YanjieZe/GMR','GMR 重定向源码'),repo('qiayuanl/roto','Roto 整段动作优化')]],
  ['Sim2Sim 与实机部署','把策略导出，逐项对齐观测、历史帧、归一化、动作顺序、PD、延迟和状态切换。','同一个 checkpoint 先在训练环境和 MuJoCo 对比单帧输入，再做闭环回放与受控验证。','同一帧输入两个仿真器时，逐项对照观测和动作；用时间戳定位首次出现偏差的控制周期。',[['MuJoCo 分版本实操与闭环回放','read.html?course=mujoco#workshop'],['并联踝部署 · PR 与 AB','read.html?course=parallel-ankle#deploy'],['MicroDuck · BAM、齿隙与供电压降','read.html?course=microduck-bam'],repo('unitreerobotics/unitree_rl_gym','MuJoCo 策略部署'),repo('unitreerobotics/unitree_ros2','ROS 2 状态与命令'),repo('unitreerobotics/unitree_mujoco','仿真通信桥'),['IMU 实操与状态估计','read.html?course=humanoid-imu'],['部署步骤','#training-chain'],['Sim2Real 调试','#sim2real']]],
  ['全身跟踪、遥操作与具身策略','从参考动作跟踪扩展到双臂遥操作和行为克隆，再学习可微世界模型、动作扩散和 VLA。','任选一个方向复现最小案例，分开记录跟踪误差、任务成功率和推理延迟。','能画出从感知和参考目标到低层控制的完整数据流，并解释模块接口。',[paper('2508.08241','BeyondMimic'),paper('2610.28480','SuperMimic'),paper('2612.23596','SuperVisualMimic 视觉跑酷'),repo('SuperVisualMimic/SuperVisualMimic','视觉策略训练与导出'),repo('unitreerobotics/xr_teleoperate','XR 双臂遥操作'),repo('huggingface/lerobot','LeRobot 行为克隆'),repo('NVIDIA/Isaac-GR00T','GR00T 视觉语言动作模型')]],
];

const grid = document.querySelector('#routeStages');
const storageKey = 'embodied-notes-route-v1';
let completed = new Set();
try { completed = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]')); } catch {}
function updateProgress() {
  const count = stages.filter((_, index) => completed.has(index)).length;
  document.querySelector('#routeProgress').textContent = '已完成 ' + count + ' / ' + stages.length + ' 阶段';
}
function paragraph(text) {
  const element = document.createElement('p');
  element.textContent = text;
  return element;
}
const phases = new Map([[0,'基础'],[3,'策略训练'],[6,'部署与进阶']]);
let phaseGrid;
for (const [index, [title, topics, exercise, milestone, resources]] of stages.entries()) {
  if (phases.has(index)) {
    const phase = document.createElement('section');
    phase.className = 'route-phase';
    const title = document.createElement('h3');
    title.textContent = phases.get(index);
    phaseGrid = document.createElement('div');
    phaseGrid.className = 'route-stages';
    phase.append(title, phaseGrid);
    grid.append(phase);
  }
  const card = document.createElement('article');
  card.className = 'route-card';
  if (title === '人形站立与全向步态') card.id = 'gait-stage';
  const header = document.createElement('div');
  const heading = document.createElement('h4');
  heading.textContent = title;
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = completed.has(index);
  const label = document.createElement('label');
  label.append(checkbox, ' 已完成');
  checkbox.setAttribute('aria-label', '完成阶段：' + title);
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) completed.add(index);
    else completed.delete(index);
    try { localStorage.setItem(storageKey, JSON.stringify([...completed])); } catch {}
    updateProgress();
  });
  header.append(heading, label);
  const list = document.createElement('ul');
  for (const [name, href] of resources) {
    const item = document.createElement('li');
    const anchor = document.createElement('a');
    anchor.textContent = name;
    anchor.href = href;
    if (href.startsWith('https://')) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    item.append(anchor);
    list.append(item);
  }
  card.append(header, paragraph(topics), paragraph('练习：' + exercise), paragraph('自查：' + milestone), list);
  phaseGrid.append(card);
}
updateProgress();
