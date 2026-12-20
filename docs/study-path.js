// The canonical order is independent of the catalog and the book publication order.
// Time estimates include reading and the short exercise, not full training runs.
export const stages = [
  ['math','数学与数值计算','比较自动微分与有限差分，并完成一次参数更新。',[
    ['book-math','矩阵、梯度与优化器',65,'用三帧膝角数据计算损失，对照梯度下降和 Adam 更新。','写出 X 的行列含义，用有限差分复核一个权重的梯度。']
  ],[
    ['PyTorch 自动微分','https://docs.pytorch.org/tutorials/beginner/basics/autogradqs_tutorial.html'],
    ['Adam 与 Muon 对照','read.html?course=book-math#optimizers']
  ]],
  ['kinematics','运动学与模型','在玄盾上完成一次关节映射、正解与逆解核对。',[
    ['robot-model','机器人模型与关节映射',25,'分别转动左右髋俯仰轴，记录足端位移与轴向。','按名称对齐两侧关节，给出局部轴、正方向、单位和零位。'],
    ['book-modern-robotics','坐标变换与逆运动学',45,'给定左踝目标，改变髋膝角并比较正解终点。','报告落点误差，并识别超出关节限位的目标。'],
    ['isaac-sim','URDF 导入与阶跃实验',35,'对照 URDF 和仿真树，记录单轴阶跃响应。','核对关节顺序、角度单位和物理步长。']
  ],[
    ['玄盾关节面板','xuandun.html?joint=left_hip_pitch'],
    ['Pinocchio 逆解','read.html?repo=stack-of-tasks%2Fpinocchio']
  ]],
  ['dynamics','动力学与执行器','根据轨迹、载荷和传动比计算关节力矩及电机工作点。',[
    ['dynamics','髋膝耦合与逆动力学',40,'固定关节轨迹，比较空载和踝端附载时的髋膝力矩。','分别列出惯性、速度和重力项，指出两轴耦合的来源。'],
    ['motor-sizing','减速比与电机选型',35,'扫描减速比，比较电流、转速和折算惯量。','根据电流、电压与热约束排除不可行的减速比。'],
    ['actuator-sysid','关节参数辨识',30,'对照恒速与变速数据，估算摩擦和惯量。','区分力矩常数、库仑摩擦和黏性摩擦的辨识条件。'],
    ['identification','激励设计与回差',30,'比较单向和换向轨迹，检查拟合残差。','说明恒速数据的可辨识范围并补充一组激励。']
  ],[
    ['工程中心','engineering.html'],['MuJoCo 动力学','read.html?repo=google-deepmind%2Fmujoco']
  ]],
  ['control','反馈与关节控制','用同一条指令比较阻尼、延迟和带载响应。',[
    ['book-feedback','反馈系统与关节控制',35,'在玄盾左膝回放一次 PD 阶跃。','在曲线上标出超调并说明阻尼的作用。'],
    ['first-order','一阶响应与低通滤波',25,'测量阶跃达到总变化量 63.2% 的时间。','区分传输延迟和系统时间常数。'],
    ['beyondmimic-pd','BeyondMimic 关节增益',35,'复算 G1 膝轴 Kp、Kd，在玄盾对照实验增加踝心附载。','解释减速比的平方项，并比较负载变化前后的首峰。'],
    ['bode','扫频与稳定裕度',40,'在两组延迟下对照幅频和相频曲线。','根据相位展开结果估算延迟，并区分开环与闭环指标。'],
    ['twin','虚拟机器人的闭环时序',30,'分别改变反馈和目标的延迟，记录左膝角差。','能从时间轴中定位指令发出、执行和反馈到达的时刻。']
  ],[
    ['MuJoCo 物理实验','physics.html?joint=left_knee_pitch'],
    ['Unitree RL Gym 控制降采样','read.html?repo=unitreerobotics%2Funitree_rl_gym']
  ]],
  ['rl','强化学习与 PPO','从一段观测和奖励复算优势、裁剪目标及策略更新。',[
    ['book-rl','回报、价值与策略梯度',50,'选一段轨迹手算回报和时序差分误差。','正确处理任务终止与时间截断的价值自举。'],
    ['policy-io','策略输入与动作还原',35,'追踪左膝观测、历史张量、网络输出和 PD 指令。','给出输入的维度、排列顺序和关节目标角的单位。'],
    ['rsl-rl','RSL-RL 训练与回放',45,'阅读单关节训练脚本，按一个批次追踪采样与更新。','区分环境数、采样长度、更新轮数和小批次大小。'],
    ['training-debug','PPO 训练诊断',30,'对齐 KL、裁剪比例和奖励曲线。','定位异常更新轮次，并给出可复查的日志指标。']
  ],[
    ['GAE','read.html?paper=1506.02438'],['PPO','read.html?paper=1707.06347'],
    ['优化器分组','read.html?course=book-math#optimizer-ppo'],
    ['强化学习教材','https://www.andrew.cmu.edu/course/10-703/textbook/BartoSutton.pdf']
  ]],
  ['gait','站立与全向步态','对比站立、前进、转向与抗扰工况下的跟踪和支撑。',[
    ['book-underactuated','欠驱动与换步',35,'改变质心投影，分别尝试固定支撑和换步。','指出两种恢复平衡方法各自的限制。'],
    ['balance','接触、摩擦与捕获点',30,'改变冲量与摩擦，比较捕获点和支撑区域。','区分打滑与倾覆，并说明捕获点模型的假设。'],
    ['isaac-lab','Isaac Lab 环境与策略',45,'核对观测、动作和训练循环，比较物理步与控制步。','能计算控制周期，并定位重置和回报更新的位置。'],
    ['train-gait','站立与全向步态训练',55,'对照慢跑和行走的脚底高度，并按指令对步态日志分组。','分别报告跟踪误差、滑脚和力矩饱和情况。']
  ],[
    ['地面接触实验','physics.html?mode=contact'],['步态论文','read.html?course=train-gait#gait-papers'],
    ['G1 训练与回放','read.html?course=rsl-rl&version=3.1.2#isaac-entry'],['Isaac Lab 源码','read.html?repo=isaac-sim%2FIsaacLab'],
    ['并行训练','read.html?paper=2109.11978'],['Humanoid-Gym','read.html?paper=2404.05695'],
    ['站立与行走','read.html?paper=2505.20619'],['起身训练','read.html?paper=2610.25701']
  ]],
  ['imitation','示范动作与模仿学习','将动作数据映射到机器人，对比 PPO 和 PPO + AMP 的奖励。',[
    ['retarget','全身动作重定向',30,'更改腿长并加入足底接触约束。','比较重定向前后的关键点误差和支撑脚滑移。'],
    ['ppo-amp','PPO 与动作先验',50,'对照专家片段与策略片段，改变风格奖励权重。','标出任务奖励、判别器输出和策略损失各自的作用。']
  ],[
    ['DeepMimic','read.html?paper=1804.02717'],['AMP','read.html?paper=2104.02180'],['BeyondMimic','read.html?paper=2508.08241'],
    ['GMR','read.html?repo=YanjieZe%2FGMR'],['Roto','read.html?repo=qiayuanl%2Froto']
  ]],
  ['sim2sim','Sim2Sim 验证','在训练环境与 MuJoCo 中复核同一份策略的输入输出。',[
    ['export-policy','策略导出与 ONNX 对照',30,'保存一帧输入，比较两种推理路径的输出。','给出最大误差及对应动作列，检测异常数值。'],
    ['mujoco','MuJoCo 导入与闭环回放',45,'复算髋膝姿态，核对模型、时间步和控制降采样。','分辨模型几何误差和策略接口错位。'],
    ['parallel-ankle','并联踝与闭环机构',40,'在 G1 案例里调整脚板角，检查两台电机行程。','区分输出坐标与驱动坐标，识别组合超限。'],
    ['toolkit','模型、总线与训练工具',25,'用本地工具核对 URDF 关节表与 ONNX 输入输出。','说明模型维度与控制接口的对应关系。']
  ],[
    ['MuJoCo 回放','read.html?course=mujoco#workshop'],['Unitree 仿真通信桥','read.html?repo=unitreerobotics%2Funitree_mujoco'],
    ['Sim2Sim 部署','read.html?repo=unitreerobotics%2Funitree_rl_gym']
  ]],
  ['sim2real','Sim2Real 与实机诊断','对齐传感器、时钟和控制接口，定位仿真与实机偏差。',[
    ['humanoid-imu','IMU 与机身姿态',30,'对照四元数、安装方向和重力投影。','核对坐标约定与角速度单位，记录采样时刻。'],
    ['book-estimation','状态估计基础',40,'改变观测噪声，比较预测与观测的权重。','结合创新量解释滤波更新。'],
    ['estimation','支撑约束与状态估计',35,'对比惯性积分与触地校正后的轨迹。','找出支撑脚打滑时可能失效的假设。'],
    ['microduck-bam','BAM 与执行器误差',30,'回放单摆换向过程，比较不同摩擦模型。','区分压降、延迟和摩擦对轨迹的影响。'],
    ['realtime','总线与实时通信',25,'在时间轴上改变通信延迟并模拟丢帧。','算出控制器使用的反馈距采样时刻的间隔。'],
    ['real-runtime','控制周期与状态机',35,'回放超时案例，检查命令交接和安全状态。','列出导致状态切换的触发条件。'],
    ['acceptance','双日志对照',25,'对齐两段关节记录，逐帧比较指令和反馈。','定位第一个异常时刻和对应关节。'],
    ['faults','故障排查',30,'选一组故障案例，比较原设置和对照组。','以时间戳和字段值说明差异从何处开始。']
  ],[
    ['ROS 2 通信','read.html?repo=unitreerobotics%2Funitree_ros2'],['部署步骤','#training-chain'],['Sim2Real 调试','#sim2real']
  ]],
  ['frontier','全身控制与前沿方法','通过支撑约束、全身任务和模型预测分析控制方案。',[
    ['wbc','全身控制与任务优先级',40,'调整手部目标和载荷，对照压力中心与可行域。','指出约束冲突时保留的任务及牺牲的误差。'],
    ['world-model','可微世界模型',40,'增加预测步数，观察误差传播与策略梯度。','区分模型预测误差与控制目标误差。']
  ],[
    ['SuperMimic','read.html?paper=2610.28480'],['视觉越障','read.html?paper=2612.23596'],
    ['视觉策略部署','read.html?repo=SuperVisualMimic%2FSuperVisualMimic'],['双臂遥操作','read.html?repo=unitreerobotics%2Fxr_teleoperate'],
    ['行为克隆','read.html?repo=huggingface%2Flerobot'],['视觉语言动作模型','read.html?repo=NVIDIA%2FIsaac-GR00T']
  ]]
].map(([id,title,task,list,extra],i)=>({
 id,title,task,extra,index:i,number:i+1,
 lessons:list.map(([id,title,minutes,exercise,goal])=>({id,title,minutes,exercise,goal,stage:i+1}))
}));
export const lessons=stages.flatMap(s=>s.lessons);
export const courseHref=id=>'read.html?course='+encodeURIComponent(id);
export const stageHref=n=>'./?stage='+n+'#roadmap';
export const lessonFor=id=>lessons.find(c=>c.id===id);
export const activityKey='notes-exercises-v2';
const oldKey='embodied-notes-route-v1';
const ids=new Set(lessons.map(x=>x.id));
function parse(storage,key){
  try{return JSON.parse(storage.getItem(key));}catch{return null;}
}
// Former "model & control" and "deployment" span multiple new milestones.
// Retain their legacy checks as stage status; do not invent lesson completions.
const oldStages=[[0],[1],[1],[1],[2,3],[4],[5],[6],[6],[7]];
export function activity(storage){
  const saved=parse(storage,activityKey);
  const legacy=parse(storage,oldKey);
  const old=new Set(Array.isArray(legacy)?legacy:[]);
  const marked=new Set((Array.isArray(saved?.lessons)?saved.lessons:[]).filter(k=>ids.has(k)));
  const stageChecks=Object.fromEntries(stages.map(({id},i)=>{
    const override=saved?.checks?.[id];
    return [id,typeof override==='boolean'?override:oldStages[i].every(n=>old.has(n))];
  }));
  const migrated=stages.filter(({id},i)=>oldStages[i].every(n=>old.has(n))&&typeof saved?.checks?.[id]!=='boolean');
  return {marked,stageChecks,migrated,partial:(old.has(2)!==old.has(3))&&typeof saved?.checks?.rl!=='boolean'};
}
export function record(storage,key,flag){
 const saved=parse(storage,activityKey);
 const {marked}=activity(storage);
 const checks={};
 for(const {id} of stages)if(typeof saved?.checks?.[id]==='boolean')checks[id]=saved.checks[id];
 if(ids.has(key)){
   if(flag)marked.add(key);else marked.delete(key);
 }else if(stages.some(s=>'stage:'+s.id===key))checks[key.slice(6)]=Boolean(flag);
 else throw Error('Unknown activity '+key);
 try{storage.setItem(activityKey,JSON.stringify({lessons:[...marked],checks}));return true;}
 catch{return false;}
}
export function browserStore(){try{return window.localStorage;}catch{return null;}}
