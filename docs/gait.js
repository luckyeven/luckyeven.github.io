import {gaitLab} from './b93-exercises.js';
import {el, lab, topics} from './gait-labs.js?v=b936';

const main = 'read.html?course=train-gait';
const source = 'https://github.com/isaac-sim/IsaacLab/blob/v2.3.2/';
const locomotion = source + 'source/isaaclab_tasks/isaaclab_tasks/manager_based/locomotion/velocity/';
const g1 = locomotion + 'config/g1/';
const files = {
  settings: g1 + 'flat_env_cfg.py#L13-L41',
  rewards: g1 + 'rough_env_cfg.py#L20-L56',
  obs: locomotion + 'velocity_env_cfg.py#L94-L144',
  commands: source + 'source/isaaclab/isaaclab/envs/mdp/commands/velocity_command.py#L128-L163',
  feet: locomotion + 'mdp/rewards.py#L49-L110',
  ppo: g1 + 'agents/rsl_rl_ppo_cfg.py',
  runner: source + 'scripts/reinforcement_learning/rsl_rl/train.py',
  play: source + 'scripts/reinforcement_learning/rsl_rl/play.py',
};
const chapters = {
  model:'检查模型与执行器',baseline:'运行 G1 速度基线',observations:'观测与状态估计',
  commands:'站立、平移和转向',contact:'摆腿、接触与滑脚',rewards:'拆解奖励',
  stop:'启停与全向切换',imitation:'加入动作先验',recovery:'扰动与负载',
  terrain:'坡面、台阶和窄路',transfer:'跨仿真与实机',evaluation:'分工况验收'
};

function cards(parent, link, items) {
  const bar = el('div', undefined, 'related-cards');
  for (const [title, url] of items) bar.append(link(title, url));
  parent.append(bar);
}

function listing(area, label, text) {
  const panel = el('div', undefined, 'gait-source');
  const bar = el('div', undefined, 'sim-listing-bar');
  const copy = el('button', '复制代码');
  copy.type = 'button';
  const pre = el('pre', undefined, 'rsl-code sim-code');
  const code = el('code', text);
  pre.append(code);
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = '已复制';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = '已选中，可复制';
    }
    setTimeout(() => {copy.textContent = '复制代码';}, 1800);
  };
  bar.append(el('span', label), copy);
  panel.append(bar, pre);
  area.append(panel);
}

function table(area, rows) {
  const wrap = el('div', undefined, 'study-table');
  const node = el('table');
  const header = node.createTHead().insertRow();
  for (const cell of rows[0]) {
    const th = el('th', cell);
    th.scope = 'col';
    header.append(th);
  }
  const body = node.createTBody();
  for (const line of rows.slice(1)) {
    const row = body.insertRow();
    for (const value of line) row.insertCell().textContent = value;
  }
  wrap.append(node);
  area.append(wrap);
}

function sectionWith(section, id, title, ...texts) {
  const area = section(id, title);
  for (const text of texts) area.append(el('p', text));
  return area;
}

function paperLink(id, papers) {
  return [papers[id].title, 'read.html?paper=' + id];
}

export function addReading(record, papers, {section, link}, id) {
  const question = sectionWith(section, 'walking', record.question, record.explain);
  if (record.detail) question.append(el('h3', record.detail[0]), el('p', record.detail[1]));
  question.append(el('h3', '怎样做对照'), el('p', record.test));
  const topic = topics[record.topic];
  const similar = Object.entries(papers).filter(([key,p]) => key !== id && p.topic === record.topic);
  const next = [[chapters[topic.chapter] + ' · 训练课', main + '#' + topic.chapter]];
  if (similar.length) next.push(paperLink(similar[0][0], papers));
  cards(question, link, next);
}

export function addExercise(area, topic, exercises) {
  const [heading, idea, code, result] = exercises[topic];
  area.append(el('h3',heading),el('p',idea));
  listing(area,'Python · 用合成数据复算',code);
  area.append(el('p',result));
}

function catalogue(area, papers, link) {
  const search = el('input');
  search.type = 'search';
  search.placeholder = '搜中文标题、训练问题或论文编号';
  search.setAttribute('aria-label', '筛选行走论文');
  const picker = el('select');
  picker.setAttribute('aria-label', '按训练阶段筛选');
  picker.add(new Option('全部训练阶段', ''));
  for (const [id,title] of Object.entries(chapters)) picker.add(new Option(title,id));
  const count = el('p');
  count.setAttribute('role','status');
  const list = el('div', undefined, 'gait-collection');
  function update() {
    const query = search.value.toLowerCase().trim();
    let n = 0;
    list.replaceChildren();
    for (const [chapter, name] of Object.entries(chapters)) {
      if (picker.value && picker.value !== chapter) continue;
      const matches = Object.entries(papers).filter(([id,p]) =>
        topics[p.topic].chapter === chapter && [id,p.title,p.question,p.explain,p.test].join(' ').toLowerCase().includes(query));
      if (!matches.length) continue;
      const group = el('details');
      group.open = !!query || !!picker.value;
      group.append(el('summary', name + ' · ' + matches.length + ' 篇'));
      for (const [id,p] of matches) {
        const row = el('div');
        row.append(link(p.title, 'read.html?paper='+id+'#walking'), el('small', p.question));
        group.append(row);
      }
      list.append(group);
      n += matches.length;
    }
    count.textContent = n ? '找到 '+n+' 篇' : '没有匹配的论文，试试“落脚”或“转向”。';
  }
  search.addEventListener('input',update);
  picker.addEventListener('change',update);
  const filters = el('div', undefined, 'gait-filters');
  filters.append(search,picker);
  area.append(filters,count,list);
  update();
}

export function renderGaitCourse(papers, {section, link}) {
  const part = (id,...body) => sectionWith(section, id, chapters[id], ...body);
  const refs = (area, ...ids) => cards(area, link, ids.map(id => paperLink(id, papers)));
  const start = sectionWith(section, 'method', '从一段失败回放开始',
    '机器人能向前走，但一给原地转向就僵住。先把命令、实际速度和支撑脚画在同一条时间轴。若发出的偏航指令已经归零，查命令生成。若指令正常而目标角贴着默认站姿，查奖励。若目标角变化正常、实测跟不上，先查执行与接触。',
    '下面以 Isaac Lab v2.3.2、Isaac Sim 5.1 和 RSL-RL 的 G1 平地速度任务为起点。官方默认值、课程里的改动和算例分开标明。有自己的机器时，先沿着相同的数据流跑一遍，再换资产。只有 CPU 也可从最后的评估脚本反推需要记录什么。');
  cards(start,link,[['先跑官方任务','#baseline'],['复算步态日志','#evaluation'],['按训练问题找论文','#gait-papers']]);
  const practice=sectionWith(section,'b93-phase','玄盾 · 对照行走与慢跑','拖动相位，观察屈膝、脚底几何高度与全身质心的同步变化。这里用玄盾的 31 轴示范动作。后面的 G1 实验保留原训练配置，两套关节顺序不能直接互换。');
  gaitLab(practice);
  const model = part('model',
    '先在固定基座或支撑好的仿真模型上，一次只改变一个关节。把 URDF 轴、仿真张量列号、策略动作列号和执行器顺序写在一张表里。比较髋向前、膝弯曲、踝背屈三个动作的足端位移。左右腿外展的物理方向与原生坐标符号要分别核对。',
    '对位置策略，网络输出先做尺度变换，再加默认关节角。假设膝默认角 0.45 rad、缩放 0.25 rad、动作为 −0.4，目标是 0.35 rad。反馈 0.40 rad、角速度 0.2 rad/s，若 Kp=80、Kd=2，外部 PD 就会产生 −4.4 N·m。限幅、延迟和重力都会改变下一帧的响应。这组算例参数只用于检查符号。');
  listing(model,'PyTorch · 在仿真里验证动作顺序',`import torch
names = ["knee_pitch", "hip_pitch"]
order = ["hip_pitch", "knee_pitch"]
assert len(names) == len(order) == len(set(names)) == len(set(order))
assert set(names) == set(order)
cols = [names.index(j) for j in order]
q_sim = torch.tensor([[0.40, 0.08]])
q_policy = q_sim[:, cols]
tau_sim = torch.zeros_like(q_sim)
tau_sim[:, cols] = torch.tensor([[1.0, -4.4]])
print(q_policy, tau_sim)`);
  model.append(el('p','读状态时取列，写力矩时把数值放回原列。例子里 q_policy 的髋、膝依次为 0.08、0.40，tau_sim 的膝、髋则为 −4.4、1.0。真机电机如果还有减速比、并联映射或编码器零偏，要在这张映射表之外单独处理。'));
  lab(model,'kinematics');
  cards(model,link,[['URDF 和轴映射','read.html?course=robot-model'],['执行器参数辨识','read.html?course=actuator-sysid'],['MicroDuck · BAM 执行器实验','read.html?course=microduck-bam#replay'],['检查 USD 转轴','read.html?course=isaac-sim#urdf']]);
  const base = part('baseline',
    '从已安装的 Isaac Lab v2.3.2 仓库根目录运行。第一条确认 RSL-RL 可以导入。用 64 个环境跑三轮只验证启动、采样、反传和存盘。日志出现非有限值或机器人每帧都重置时，先查复位姿态与碰撞体。');
  listing(base,'Linux · G1 平地 PPO',`./isaaclab.sh -p -c "import rsl_rl; print(rsl_rl.__file__)"
./isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/train.py \\
  --task Isaac-Velocity-Flat-G1-v0 --headless --num_envs 64 \\
  --max_iterations 3 --seed 7 --run_name gait_smoke
./isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/train.py \\
  --task Isaac-Velocity-Flat-G1-v0 --headless --num_envs 2048 \\
  --max_iterations 1500 --seed 7 --run_name gait_flat`);
  base.append(el('p','第二次从头训练，环境数可按显存减小。这个标签下训练每个环境每轮收 24 步，分 4 个小批，重复 5 轮。2048 个环境产生 49,152 条转移，每小批 12,288 条，每轮 20 次梯度更新。物理步长 5 ms、降采样 4，单段覆盖 0.48 秒。算法对回合中途截断的轨迹还要使用末状态估值。'));
  listing(base,'Linux · 回放前先列出实际生成的检查点',`find logs/rsl_rl/g1_flat -name 'model_*.pt' | sort -V | tail
# CKPT 填入要对照的那一次训练的文件路径
CKPT=/absolute/path/to/model_1499.pt
./isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/play.py \\
  --task Isaac-Velocity-Flat-G1-Play-v0 --num_envs 1 \\
  --checkpoint "$CKPT" --seed 7`);
  base.append(el('p','回放命令需要显示环境。先看平地匀速、放慢和转向的录像，再去查日志中的终止原因。主目录里保留运行参数和使用的检查点路径；选模型时比较固定测试，不要混用三轮短跑的检查点。'));
  cards(base,link,[['安装 Sim 5.1 与 Lab 2.3.2','read.html?course=isaac-sim&version=2.3.2#install'],['RSL-RL 版本和安装','read.html?course=rsl-rl&version=3.1.2#isaac-entry'],['官方训练入口',files.runner],['G1 的 PPO 参数',files.ppo],['回放与导出',files.play]]);
  refs(base,'1707.06347','1506.02438','2109.11978');
  const obs = part('observations',
    '先明确每一个字段的来源。G1 平地示例继承基础观测，并移除了高度扫描。基础实现仍包含基座线速度。仿真真值容易读取，迁移时需要同坐标、同延迟的估计值，或重新训练一份只依赖可测输入的 Actor。');
  table(obs,[['输入','形状与单位','常见错位'],['基座线速度、角速度','各 3 维，m/s、rad/s','世界速度冒充机体系速度'],['投影重力','3 维，单位方向','四元数方向反了，前倾符号相反'],['速度命令','3 维，vx、vy、ωz','把航向角当成偏航角速度'],['关节角、角速度','相对默认状态，各 J 维','忘记减默认角、列顺序不一致'],['上一动作','A 维','输入已缩放的关节目标角']]);
  obs.append(el('p','若独立关节和动作数都为 23，保留这份布局是 12+2×23+23=81 维。去掉线速度后才是 78 维。实际模型以配置和运行时张量为准。历史首帧要与训练时的补齐规则相同；单独重置某个环境时，也只清除它的历史。'));
  listing(obs,'PyTorch · 检查世界速度到航向坐标的旋转',`import torch
yaw = torch.tensor([torch.pi / 2])
vx_w, vy_w = torch.tensor([0.]), torch.tensor([0.6])
vx = yaw.cos() * vx_w + yaw.sin() * vy_w
vy = -yaw.sin() * vx_w + yaw.cos() * vy_w
print(torch.stack([vx, vy], dim=-1).round(decimals=4))`);
  obs.append(el('p','朝向世界 +y 时，沿 +y 移动 0.6 m/s 应得到前向 0.6、侧向约 0。这个换算用于航向系速度奖励。策略观测里的完整机体坐标还包含横滚和俯仰，在坡上二者会有差异。'));
  lab(obs,'estimate');
  cards(obs,link,[['观测字段的声明顺序',files.obs],['IMU 与姿态校验','read.html?course=humanoid-imu']]);
  refs(obs,'2403.05868','2408.14472','2611.08857');
  const commands = part('commands',
    '在这个版本的 G1 平地配置中，前进速度范围为 0 至 1 m/s，侧移为 ±0.5 m/s。它继承了朝向控制器，默认由目标航向与当前航向之差算出偏航角速度。要直接训练手柄给出的角速度，需要明确关闭航向模式。仅把 yaw 的范围改大，并不会增加原地转身样本。',
    '连续均匀抽样几乎抽不到恰好为零的平移。下面先用独立概率选工况，再在选中的轴上采样。刻意保留纯站立、纯左右转、纯侧移和倒退。用实际发出的命令做直方图，检查它们有没有被其他命令逻辑覆盖。');
  listing(commands,'PyTorch · 一批训练指令的独立示例',`import torch
torch.manual_seed(7)
n = 4096
u = torch.rand(n)
cmd = torch.zeros(n, 3)
sign = torch.where(torch.rand(n) < 0.5, -1., 1.)
turn = (u >= 0.15) & (u < 0.30)
side = (u >= 0.30) & (u < 0.45)
back = (u >= 0.45) & (u < 0.55)
walk = u >= 0.55
cmd[turn, 2] = sign[turn] * (0.3 + 0.5 * torch.rand_like(u[turn]))
cmd[side, 1] = sign[side] * 0.25
cmd[back, 0] = -0.2
cmd[walk, 0] = 0.2 + 0.6 * torch.rand_like(u[walk])
cmd[walk, 2] = 0.8 * torch.rand_like(u[walk]) - 0.4
stand = (cmd[:, :2].norm(dim=1) < 0.05) & (cmd[:, 2].abs() < 0.1)
print(stand.float().mean(), turn.float().mean())`);
  commands.append(el('p','两项比例应都接近 0.15。这是命令生成逻辑的独立练习。接入时在自定义命令项的重采样方法中只改本次 env_ids 对应的行，循环里保持这条命令。每个物理步重新抽样会让任务变成追逐噪声。'));
  commands.append(el('h3','把分组采样接进 G1 环境'),el('p','在官方 scripts/reinforcement_learning/rsl_rl 目录下复制一份 train.py，命名为 train_gait.py。以下命令类单独保存在同目录的 gait_commands.py。它沿用父类的速度采样，用互斥区间覆盖其中一部分环境。其余 45% 保留基础连续分布，因此也能采到前进和侧移同时出现的斜走。'));
  listing(commands,'Isaac Lab v2.3.2 · gait_commands.py',`import torch
from isaaclab.envs.mdp.commands import UniformVelocityCommand

class GaitCommand(UniformVelocityCommand):
    def _resample_command(self, env_ids):
        super()._resample_command(env_ids)
        cmd = self.vel_command_b[env_ids].clone()
        u = torch.rand(len(env_ids), device=self.device)
        sign = torch.where(torch.rand_like(u) < .5, -1., 1.)
        spin = (u >= .15) & (u < .30)
        side = (u >= .30) & (u < .45)
        back = (u >= .45) & (u < .55)
        cmd[u < .55] = 0.
        cmd[spin, 2] = .6 * sign[spin]
        cmd[side, 1] = .25 * sign[side]
        cmd[back, 0] = -.2
        self.is_heading_env[env_ids] = False
        self.is_standing_env[env_ids] = u < .15
        self.vel_command_b[env_ids] = cmd`);
  listing(commands,'Isaac Lab v2.3.2 · 在 train_gait.py 的 main 内，gym.make 之前插入',`    from gait_commands import GaitCommand
    assert args_cli.task == "Isaac-Velocity-Flat-G1-v0"
    term = env_cfg.commands.base_velocity
    term.class_type = GaitCommand
    term.heading_command = False
    term.ranges.heading = None
    term.ranges.lin_vel_x = (-0.3, 1.0)
    term.rel_heading_envs = 0.0
    term.rel_standing_envs = 0.0`);
  commands.append(el('p','用前面的训练命令，把脚本换成 train_gait.py，另取 run_name。父类先采样，再写回本批子集；env_ids 是全局环境编号，spin 等布尔数组只对应这个子集。若把后者直接用到整张环境表，部分环境重置时就会写错环境。站立由 u 单独抽取，父类的额外站立比例设为零。'));
  commands.append(el('p','这份改动只影响训练。测试仍用官方 play.py 固定范围，给各个检查点完全相同的命令。若训练日志里 15% 的转身样本在观测端消失，先检查命令后处理和观测缩放，再去改奖励。'));

  lab(commands,'route');
  cards(commands,link,[['看 G1 平地覆盖了哪些默认值',files.settings],['看航向控制和站立清零的执行顺序',files.commands]]);
  refs(commands,'2505.20619','2508.14098','2610.25701');
  const contact = part('contact',
    '一只脚通常经历离地、摆动、触地和承重。按物理子步记录接触力，按控制周期汇总是否接触及持续时长。给同一只脚设置进入和退出两个阈值能减少噪声反复触发。阈值需根据空载噪声与承重范围选取，先画原始力再定。',
    'G1 任务的 feet_air_time_positive_biped 判断当前是否恰有一只脚接触，在这种状态下取支撑时长与摆动时长较小者，再按阈值封顶。平地配置上限 0.4 s，平移命令幅值必须大于 0.1 m/s 才计分。它本身不会给纯原地转向提供这项奖励。');
  lab(contact,'phase');
  listing(contact,'PyTorch · 从力序列复算接触与滑脚',`import torch
force = torch.tensor([[90., 0.], [45., 40.], [8., 90.], [0., 95.]])
speed = torch.tensor([[.01,.7], [.02,.01], [.6,.03], [.5,.01]])
touch = torch.zeros(2, dtype=torch.bool)
states = []
for f in force:
    touch = torch.where(touch, f > 10, f > 25)
    states.append(touch)
contact = torch.stack(states)
print(contact.int())
print("单支撑占比", (contact.sum(-1)==1).float().mean())
print("承力脚平均滑速", speed[contact].mean())`);
  contact.append(el('p','四帧依次是左脚、双脚、右脚、右脚。单支撑占 75%，五个承力的脚帧平均滑速 0.016 m/s。这里输入的是接触点相对地面的切向速率。原版 G1 的 feet_slide 用接触筛选与刚体水平速度作近似，脚踝滚动时要注意这个区别。'));
  cards(contact,link,[['官方双足接触奖励和滑脚函数',files.feet],['MuJoCo 按接触点读力','read.html?course=mujoco#free-base']]);
  refs(contact,'2404.19173','2607.12114');
  const rewards = part('rewards',
    '先用速度误差衡量任务，再分别看哪些关节、哪些接触方式在完成它。G1 示例用航向系的平面速度与世界竖轴角速度。两者用各自的误差尺度，不能把 m/s 与 rad/s 直接相加。');
  const equation = el('div',undefined,'math-display');
  equation.dataset.tex = String.raw`r_v=e^{-\|v_{xy}-v^*_{xy}\|^2/\sigma_v^2},\qquad r_\omega=e^{-(\omega_z-\omega^*)^2/\sigma_\omega^2}`;
  rewards.append(equation,el('p','先将每个方向误差平方，再按相同单位的尺度平方归一化。前向差 0.2 m/s、侧向差 0.1 m/s、σv=0.5 m/s 时，平移分为 exp(−0.05/0.25)≈0.819。误差等于尺度时只剩 0.368。尺度太窄会让起步阶段几乎全拿零分。'));
  table(rewards,[['日志症状','先对照','再做一次单变量试验'],['原地转向僵住','站立掩码、偏航命令、髋偏航惩罚','只把静止条件改为同时检查平移和转向'],['前进却双脚一起跳','双脚同时离地时间与首次触地时差','只加近期交替支撑的提示，保留正常双支撑窗口'],['脚尖擦地','摆动中期脚尖到局部地面的最小高度','比较参考净空与实际净空，先排除几何偏差'],['手臂贴腿或过摆','肩髋相位、手与大腿间距、关节偏置项','固定步速，只改变上肢参考或上肢正则其中之一'],['高频抖动','观测噪声、动作差、限幅与实际力矩','相同静止观测回放，逐通道加入小噪声']]);
  rewards.append(el('p','记录每个奖励的原值、权重和最终贡献。Isaac Lab 的管理器会把加权项乘环境步长，直接环境则由环境代码决定。改控制频率后，离散动作差惩罚、每秒触地事件数和折扣时间都要复核。'));
  lab(rewards,'smooth');
  cards(rewards,link,[['G1 奖励项及传感器绑定',files.rewards],['平地配置的权重覆盖',files.settings]]);
  refs(rewards,'2410.11825','2404.19173');

  const stop = part('stop',
    '先把任务变成可重复的试验。沿用前面设置的 CKPT，固定前进、侧移都为零，目标偏航角速度为 0.6 rad/s。把朝向控制的环境比例和强制站立比例都调到零，避免下一次重采样把命令覆盖。这个回放只改变测试分布。');
  listing(stop,'Linux · 单独复现转向问题',`./isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/play.py \\
  --task Isaac-Velocity-Flat-G1-Play-v0 --num_envs 1 --seed 7 \\
  --checkpoint "$CKPT" \\
  env.commands.base_velocity.rel_heading_envs=0.0 \\
  env.commands.base_velocity.rel_standing_envs=0.0 \\
  'env.commands.base_velocity.ranges.lin_vel_x=[0.0,0.0]' \\
  'env.commands.base_velocity.ranges.lin_vel_y=[0.0,0.0]' \\
  'env.commands.base_velocity.ranges.ang_vel_z=[0.6,0.6]'`);
  stop.append(el('p','用负号重复一次，检查转向偏差是否随方向改变。再单独训练一组直接角速度控制的策略，记录训练时每个工况真正采到的帧数。下面把倒退下界改为 −0.3 m/s、强制站立比例改为 15%，其余训练参数沿用平地基线。连续均匀采样仍缺少纯转向，第三组才接入前面按工况抽样的命令项。'));
  listing(stop,'Linux · 训练倒退和直接角速度对照组',`./isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/train.py \\
  --task Isaac-Velocity-Flat-G1-v0 --headless --num_envs 2048 \\
  --seed 7 --max_iterations 1500 --run_name gait_direct \\
  env.commands.base_velocity.rel_heading_envs=0.0 \\
  env.commands.base_velocity.rel_standing_envs=0.15 \\
  'env.commands.base_velocity.ranges.lin_vel_x=[-0.3,1.0]'`);
  table(stop,[['同一回合连续改变命令','观察窗口','要回答的问题'],['静止 2 s → 前进 0.5 m/s 持续 3 s','首步及首次达到目标速度的 90%','先探脚还是先前倾？是否反向退了一步？'],['前进 → 零命令 2 s','制动开始至连续稳定 0.4 s','冲出多远？是否又抬了一次脚？'],['原地左右转各 2 s','每次换向的过零时刻','零平移时是否仍能跟随角速度？'],['左移 → 右移 → 后退各 2 s','两脚最接近的时刻','是否交叉绊脚？两侧支撑时长是否对称？']]);
  stop.append(el('p','上表是一条自定义命令回放时间线。固定范围的 play 命令只测单个工况。连续测试要在命令项中按本回合时间切换，并让环境保持运行。下面的序列展示为什么只检测第一次低于阈值会误判刹停。'));
  listing(stop,'Python · 连续四帧才算停稳',`from math import hypot
dt = 0.1
vx = [0.5, 0.24, 0.04, 0.08, 0.03, 0.02, 0.01, 0.0]
vy = [0.0] * len(vx)
yaw_rate = [0.0] * len(vx)
stable = 0
for i, (x, y, w) in enumerate(zip(vx, vy, yaw_rate)):
    slow = hypot(x, y) < 0.05 and abs(w) < 0.1
    stable = stable + 1 if slow else 0
    if stable == 4:
        start = i + 1 - stable
        print("开始稳定", start * dt, "确认", (i+1) * dt)
        print("稳定前纵向位移", sum(vx[:start]) * dt)
        break
else:
    print("观察窗口内没有停稳")`);
  stop.append(el('p','每个样本代表接下来 0.1 秒的区间平均值。第 0.2 秒短暂慢下来，随后又加速。直到 0.4 秒才持续稳定，在 0.8 秒确认。稳定前沿直线多走了 0.086 m。真实 50 Hz 日志要连续 20 帧。若中间转弯，把速度转回世界系再积分，另报累计路程、最终位移和足端踏步数。'));
  lab(stop,'goal');
  refs(stop,'2508.14098','2505.20619','2607.12114');

  const imitation = part('imitation',
    '先看不带动作先验的 PPO。它能稳走但摆臂僵硬时，参考动作可以提供“怎样走”的信息。若原地转向本身没有学会，先解决命令覆盖。拿整库直行片段去奖励侧移，模仿项很可能和任务目标冲突。',
    '先按动作片段划分训练和验证集，再生成窗口。将根姿态和关节转到目标骨架，连续角先展开，四元数先选同半球再球面插值。位置和速度统一坐标及单位。左右镜像时交换对应关节和身体，再根据轴向定符号。做两次镜像应回到原样。');
  listing(imitation,'PyTorch · 检查判别器的时间窗口',`import torch
# 两个独立回合，各有 12 帧、每帧 82 个特征
features = torch.arange(2*12*82).float().reshape(2, 12, 82)
windows = features.unfold(1, 10, 1).transpose(-1, -2)
flat = windows.flatten(2)
assert flat.shape == (2, 3, 820)
assert torch.equal(flat[0, 1, :82], features[0, 1])
assert torch.equal(flat[0, 1, -82:], features[0, 10])
print(flat.shape, flat[0, 1, [0, -1]])`);
  imitation.append(el('p','unfold 把窗口长度放在最后一维。先转成 [回合, 窗口, 时间, 特征] 才能按整帧拼接。第二个窗口从第 1 帧到第 10 帧，首尾元素为 82 和 901。若只看 820 这个维度，时间和特征交错仍会通过检查。这里的 82 只是示例，10 帧在 50 Hz 下首尾跨度为 0.18 秒。'));
  table(imitation,[['对照组','刻意改变什么','先看什么'],['A · PPO','无风格项','速度、停步距离、步频、承力滑速'],['B · 冻结策略','只训练判别器','专家和策略的归一化均值、左右顺序、帧间隔及回合边界'],['C · PPO + AMP','逐级增加风格权重','同速度下对侧肩髋配合、手腿间隙和碰撞次数'],['D · 按命令匹配参考','保持 C 的权重，改变参考抽样','侧移、倒退、转向的任务误差能否回落']]);
  imitation.append(el('p','判别器很快完全分离两类时，先把同一段动作分别送进两条特征管线，逐列相减。两脚位置若互换、角速度符号不同或重置帧重复，判别器就能靠这些差异分类。确认处理一致后，再比较参考动作的速度分布和策略当前可达范围。'));
  lab(imitation,'style');
  cards(imitation,link,[['PPO + AMP 逐框架读源码','read.html?course=ppo-amp#frameworks'],['参考动作与世界模型','read.html?paper=2610.28480']]);
  refs(imitation,'2510.02252','2104.02180','2402.18294','2402.16796','2412.13196');

  const recovery = part('recovery',
    '先只在仿真里施加水平脉冲。恒力 60 N 持续 0.1 s，冲量是 6 N·s。对质量 50 kg 的系统，忽略地面额外水平冲量时，质心速度改变量是 0.12 m/s。直接改根速度绕过了受力点产生的转矩，两类扰动应分开记。',
    '取同一个速度和种子，在左支撑、右支撑和换脚瞬间分别施加前后左右扰动。记录首次换脚、最大躯干倾角、回到目标速度带的时间。允许迈步时，先看恢复总数。原地站稳另统计脚底没有挪动的子集。');
  lab(recovery,'push');
  recovery.append(el('p','例如 40 次试验中 34 次恢复，其中 22 次始终没有挪脚。整体恢复率是 85%，不挪脚恢复率是 55%，恢复者里不挪脚占 64.7%。若每次都禁止调整落脚点，就无法回答迈一步是否能救回更大扰动。'));
  lab(recovery,'load');
  recovery.append(el('p','负载测试固定质量，先放在身体中心，再等距移向左右。质心偏移相近而结果不对称时，查支撑脚、左右增益和动作限幅。负载会改变转动惯量，静态质心计算只解释站定后的部分变化。'));
  refs(recovery,'2611.38538','2611.38331','2409.14342','2512.14689');

  const terrain = part('terrain',
    '先把近地碰撞和落脚不稳分开。用摆动期脚尖相对当前位置地面的最小间隙找擦碰，用承重期脚底支撑区域找踩空。上楼前脚尖可能撞立面，下楼后脚跟可能卡边；只测脚踝高度会漏掉两种情况。');
  lab(terrain,'support');
  table(terrain,[['先做哪一组','只动一个变量','出现退化时如何追查'],['已知高度的单级台阶','固定台宽，增大台高','画脚尖轨迹和首次碰撞位置'],['连续楼梯','固定台高，改变踏面深度','看连续两步后落脚偏差是否累积'],['延迟与遮挡','冻结地形和步速，延迟高度图','对比真值、延迟和补偿后的落脚点'],['未见地形','独立随机种子和新坡度组合','同时统计通过率、倒退退出次数和耗时']]);
  lab(terrain,'terrain');
  terrain.append(el('p','课程升级可用最近一批的通过率和跌倒数共同判断。给较简单地形保留固定采样比例，防止升级后平地退化。锁定测试地图和入口速度，评估时关掉“失败自动降级”，否则两组策略走的已经是不同的路。'));
  refs(terrain,'2612.23596','2411.14386','2612.02168','2612.01397','2405.17227');

  const transfer = part('transfer',
    '把一次策略调用拆开保存。按原始传感器、归一化前观测、实际网络输入、网络输出、关节目标、仿真反馈的顺序逐层比较。只要第一层已经不同，后面关节轨迹的偏差就无法单独归因于接触模型。');
  listing(transfer,'Python · 找到偏差最大的字段',`from math import isclose, isfinite
def compare(a, b, names):
    assert len(a) == len(b) == len(names) > 0
    assert all(isfinite(x) for x in [*a, *b])
    i = max(range(len(a)), key=lambda j: abs(a[j] - b[j]))
    ok = all(isclose(x, y, abs_tol=1e-5, rel_tol=1e-4)
             for x, y in zip(a, b))
    print(ok, names[i], a[i], b[i])
compare([0., 0.6, -1.], [0., -0.6, -1.],
        ["cmd_y", "cmd_yaw", "gravity_z"])`);
  transfer.append(el('p','这里 cmd_yaw 方向相反。把示例数组换成同一帧的浮点数据，容差按精度和单位分别设定。导出端若带观测归一化，部署端再做一次会把输入分布拉偏。循环模型还要对齐隐状态、批次位置和回合重置标志。'));
  lab(transfer,'delay');
  transfer.append(el('p','按三步缩小范围。先对相同观测做离线推理，再在两台仿真器里回放同一串目标角，最后才在 MuJoCo 闭环评估。若只在触地后分叉，固定时间步后逐项检查脚底几何、摩擦、碰撞过滤和驱动限幅。实机验证从无输出的传感器回放开始，按设备的保护流程分级测试。'));
  cards(transfer,link,[['策略导出','read.html?course=export-policy'],['MuJoCo 复现','read.html?course=mujoco'],['电压、延迟与齿隙对照','read.html?course=microduck-bam#training'],['运行时','read.html?course=real-runtime'],['验收记录','read.html?course=acceptance']]);
  refs(transfer,'2404.05695','2510.01708','2612.03747');

  const evaluation = part('evaluation',
    '先用内置合成数据检验统计逻辑，再读自己的回放。脚本只用 Python 3 标准库。下面是完整脚本，可直接复制为 gait_eval.py，再在同一目录运行。');
  const download = link('下载 gait_eval.py','examples/gait_eval.py');
  download.download = 'gait_eval.py';
  evaluation.append(download);
  listing(evaluation,'终端 · 生成样例并重新读入',`python3 gait_eval.py --demo-csv example.csv
python3 gait_eval.py example.csv`);
  table(evaluation,[['字段','数据怎样填'],['episode, t','回合编号，回合内严格递增的时间（秒）。跌倒后另起一回合。'],['cx, cy, cw','前进、左移、偏航命令，单位为 m/s、m/s、rad/s。'],['vx, vy, w','与命令同坐标、同单位的实测值。'],['left, right','左右脚接触标志，各填 0 或 1。'],['slip_l, slip_r','每只脚相对地面的切向速率，取非负数，单位 m/s。'],['fall','只有跌倒终止帧填 1，正常超时填 0。']]);
  listing(evaluation,'Python · 平移误差与滑脚各自的分母',`from math import sqrt
# 两帧，第二帧只有右脚接触
err = [(0.03, 0.04), (0.00, 0.05)]
motion = [(1, 1, .01, .02), (0, 1, .90, .03)]
rmse = sqrt(sum(x*x + y*y for x,y in err) / len(err))
slip = sum(l*a + r*b for l,r,a,b in motion) / sum(l+r for l,r,_,_ in motion)
print(rmse, slip)`);
  evaluation.append(el('p','平移速度误差对每帧的二维误差平方求均值，再开根号，得到 0.05 m/s。滑速只除以接触脚帧数，结果是 0.02 m/s。第二帧左脚在摆动，它的 0.90 不参与。整段没有接触时脚本会明确标出。'));
  table(evaluation,[['合成工况','预期结果','下一步'],['站立','单支撑 0%，滑速 0.015 m/s','速度跟踪为零时，仍要独立检查脚底'],['前进','平移误差 0.050 m/s，单支撑 80%','查看双支撑和腾空各占多少'],['原地转向','平移误差 0，偏航误差 0.450 rad/s','回到站立判定与转向命令'],['右移','平移误差 0.030 m/s','补上左移做方向对照'],['后退','平移误差 0.020 m/s，跌倒 1/1','保留失败回合再比较速度误差']]);
  evaluation.append(el('p','脚本按命令分组，斜走归到幅值较大的平移轴，带转向单独成组。按帧统计要求等间隔采样。跌倒记在终止瞬间的工况，分母为经历过该工况的回合数。一个回合跨多个工况时，这个比例不能直接说明哪条命令导致跌倒。正式比较请为每个工况单独开回合，锁定种子、时长和扰动日程。'));
  lab(evaluation,'risk');
  refs(evaluation,'2403.10506','2408.00342');
  catalogue(section('gait-papers','按问题查论文'),papers,link);
  model.querySelector('.gait-lab').id = 'simulation';
  equation.id = 'equations';
  evaluation.querySelector('.gait-source').id = 'practical';
}

export {lab, listing, table, cards};


const practices = {
  'robot-model':['model','膝盖弯曲，脚尖往哪走',
    '固定基座，用同一个初态给左膝增加 0.05 rad，记录脚尖和脚跟在基座系下的三维位移。右腿按几何镜像重复。先对比差分方向，再对比长度。','若两侧的 x 或 z 位移反号，先查轴定义、零位和动作列。若只有离地高度不同，逐个显示碰撞体与足底标记，检查模型原点是否一致。'],
  'isaac-sim':['model','从台架到双脚承重',
    '导入 USD 后保留固定基座版与浮动版。先在固定版输入相同的左右屈膝目标，叠画足底最低点。再让浮动版在平地按默认姿态接触，比较根高度和垂直力。','静止时两脚法向力之和应接近整机重量。50 kg 模型约为 490.5 N。若长期偏小，检查是否另有刚体触地、是否误锁基座、是否把冲量当成了力。'],
  'isaac-lab':['commands','追一条原地转向命令',
    '从 G1 平地任务读出 command_manager.get_command("base_velocity")。让一组环境只收 [0,0,0]，另一组只收 [0,0,0.6]。保存采样时、命令更新后和进入策略时的三份值。','若最后两份不同，查观测缩放或历史。若第二份已为零，查强制站立和朝向覆盖。若三份相同，分别打印站姿正则和单支撑奖励的掩码。'],
  'mujoco':['transfer','把第一步的偏差定位到一个子步',
    '记录相同初态下的目标角序列。先固定基座回放一侧膝关节，再放开基座重放双脚着地前后各 100 ms。每个物理步记 qpos、qvel、执行器输出和触地状态。','悬空就分叉时优先核对关节地址、内置位置驱动和外部 PD 是否重复。若直到落脚才分叉，把足底碰撞几何和首次法向冲量一起画出来，再改接触参数。'],
  'export-policy':['transfer','为什么单帧相同，走几步就变了',
    '固定一段从站立到起步的两秒观测，分别送入原始策略和导出模型。关掉随机采样，记录第一帧、第一次换脚和复位后的首帧。','第一帧通过而此后分叉，先查上一动作、历史拼接、循环隐状态。只在复位后分叉，检查重置掩码是否清掉了其他环境的历史。'],
  'actuator-sysid':['transfer','辨识结果能解释膝盖慢半拍吗',
    '用一条慢速摆腿数据拟合摩擦和延迟，把另一条带停顿和反向的摆腿留作验证。仿真回放同一串目标角，分别比较启动时刻、反向死区与匀速误差。','启动时间整体平移先查时间戳，反向时误差突出再看静摩擦。把拟合前后两组参数放回同一行走策略，报告触地时差与峰值力矩。'],
  'humanoid-imu':['observations','换脚时的假倾斜',
    '在一段平地回放里同时画陀螺仪、加速度模长、投影重力和左右触地。以每次左脚落地为零点叠加 20 个周期，比较落地前后 80 ms。','若加速度尖峰总和倾角突变同步，而角速度积分很小，先排查滤波器是否把线加速度当成了重力。改变滤波强度后还要比较转向的相位滞后。'],
  'real-runtime':['stop','把停步命令对齐到电机目标',
    '在无输出回放中用同一单调时钟标记手柄归零、策略收到零命令、首次输出制动动作与目标下发。将这几段延迟和脚步真正停稳所需时间分开。','若归零事件刚好错过一次 50 Hz 推理，单次等待可接近 20 ms。重复不同相位的归零事件，比较中位数和第 99 百分位，再查长尾发生在哪一段。'],
  'acceptance':['evaluation','一张表比较两个步态版本',
    '把同一批起始姿态、指令和扰动种子给两个版本。先按工况计算每个回合的误差，再按种子配对相减。标出哪个版本先摔倒，保留失败前的数据。','对每种工况同时列出回合数、跌倒数、停稳时间和滑脚速度。只在都完成的回合比较全程用时，另报两组完成率，避免把过早终止误当成更快。'],
  'ppo-amp':['imitation','风格分高了，为什么转身更差',
    '把同一个检查点回放成直行、原地转向、倒退三份轨迹。固定判别器和归一化参数，把每一份和相同运动方向的参考窗口配对，再改用整库随机参考对照。','配对后仍能轻易区分两类，就把相同动作分别送入专家和策略特征管线，核对足端左右顺序、航向变换和速度差分。只有转向受损时，再查转弯片段覆盖。'],
  'rsl-rl':['baseline','一轮 PPO 能看到一次完整换脚吗',
    '50 Hz 下收 24 步只覆盖 0.48 秒。若单腿步态周期 0.8 秒，一段采样不一定见到同一只脚两次触地。先画所有环境首帧的步相分布，检查是否集中在同一个初态。','比较 2048×24 和 1024×48，两组都是 49,152 个样本。固定小批数、训练总步数和评估命令。第二组的单段更长，同时并行环境更少，解释结果时要把两点一起考虑。'],
  'unitreerobotics/unitree_rl_lab':['commands','同一 G1，怎样比较两个任务',
    '把两份任务的默认姿态、关节顺序、动作缩放、控制周期和命令范围并排抄出。先输入全零动作，再把同一条膝动作加到两边。','若零动作下的目标角就不同，先统一默认姿态。命令抽样范围不同会改变平均分，回放时给两边完全相同的站立、转向和侧移序列。'],
  'LeCAR-Lab/HumanoidVerse':['imitation','跟踪误差和行走能力怎样拆开',
    '同一条转弯动作各回放两次。第一次提供完整目标，第二次遮掉上身目标。保持根速度与落脚时序不变，按脚底滑速、方向误差和肩部偏差分别计分。','若移去上身后转弯明显变准，检查参考手臂速度、关节范围及上身损失权重。若落脚同时漂移，先检查参考航向和根位移。'],
};
export function addPractice(key, {section, link}) {
  const practice = practices[{'isaac-sim/IsaacLab':'isaac-lab','leggedrobotics/rsl_rl':'rsl-rl','unitreerobotics/unitree_mujoco':'mujoco'}[key] || key];
  if (!practice) return;
  const [chapter, heading, ...body] = practice;
  const area = sectionWith(section, 'walking-test', heading, ...body);
  cards(area,link,[[chapters[chapter]+' · 行走训练',main+'#'+chapter],['按问题查论文',main+'#gait-papers']]);
}
