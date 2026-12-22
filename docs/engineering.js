// Navigation metadata lives with the course routes. No catalog download is needed to open a lab.
export const courseURL=(id,anchor='')=>'read.html?course='+encodeURIComponent(id)+(anchor?'#'+anchor:'');
export const courses=[
 ['twin','虚拟人形机器人','速度指令与关节反馈的时序','在 23 轴和 29 轴模型上对比采样、策略输出与 PD 响应。实验固定骨盆，采用手设权重和简化的惯量、足底接触模型，离线运行。','闭环实验','仿真 数字孪生 物理步 时序 50Hz 200Hz'],
 ['motor-sizing','电机与减速器选型','按完整工作周期选择减速比','同一条运动轨迹下，减速比同时影响电机转速、峰值力矩、热负荷和折算惯量。对照各项上限筛选可用范围。','建模与控制','谐波 行星 扭矩 电流 RMS'],
 ['beyondmimic-pd','BeyondMimic 的关节增益计算','Kp、Kd 的推导与 G1 配置复算','惯量和阻尼比不变时，自然频率加倍，Kp 变为四倍，Kd 变为两倍。用 G1 膝关节复算这组增益，再观察教学机器人小腿带载后的响应。','建模与控制','PD 增益 Kp、Kd KpKd 刚度 阻尼比 反射惯量 自然频率 固有频率 阶跃 armature stiffness damping whole_body_tracking'],
 ['dynamics','机器人动力学','髋膝关节的动力学耦合','平面双连杆的动能决定质量矩阵，势能决定重力项。用同一条腿分别计算给定运动所需的力矩和给定力矩产生的加速度。','建模与控制','拉格朗日 RNEA ABA 正动力学 逆动力学'],
 ['balance','接触与平衡','外力扰动下的支撑区域与捕获点','调整质心位置、外力和摩擦系数，分别检查倾覆、打滑和迈步恢复的条件。','建模与控制','CoP ZMP capture point LIPM 摩擦锥 推力'],
 ['wbc','全身控制 WBC','双脚支撑下的手部可达范围','双脚保持接触时，手部目标与平衡约束可能冲突。用雅可比矩阵和零空间描述可用的运动方向，再比较任务优先级对解的影响。','建模与控制','QP 接触约束 雅可比 零空间 whole body'],
 ['estimation','机器人状态估计','用支撑脚接触约束校正惯导漂移','对比 KF、EKF、UKF 的预测和更新，结合支撑脚与关节力矩数据分析观测噪声和不变误差。','感知与执行','卡尔曼滤波 InEKF 陀螺仪 触地'],
 ['retarget','动作重定向','腿长变化与落脚点约束','将人体关键点映射到机器人，用逆运动学求关节角。比较加入足底接触约束前后的滑移。','策略训练','SMPL-X GMR IK 脚滑 人体骨架 动捕'],
 ['realtime','实时控制与通信','总线延迟与控制周期','在同一时间轴上对照采样、线程调度和报文传输，定位丢帧、抖动和超时。','感知与执行','CAN FD EtherCAT 时钟 反馈 延迟'],
 ['identification','执行器辨识实验','从电流与运动记录反推关节参数','标定力矩常数后，对比摩擦、惯量和齿隙对拟合残差的影响。','感知与执行','Kt 摩擦 转动惯量 回差 系统辨识'],
 ['training-debug','PPO 训练诊断','根据训练日志定位性能下降的起点','按更新轮次对齐 KL 散度、策略熵、价值误差和优势，定位异常首次出现的批次。','策略训练','entropy value loss advantage 奖励 学习率'],
 ['world-model','可微世界模型','多步预测中的梯度传播','对照 Dreamer 的隐状态与 SuperMimic 的可微预测，逐步追踪误差和梯度。','策略训练','RSSM rollout Dreamer 反向传播'],
 ['toolkit','机器人工具箱','检查模型、总线与训练记录','在本机浏览器里检查报文占用、机器人模型、ONNX 接口与 PPO 指标。示例可直接运行，所选文件留在本机。','工程工具','计算器 检查器','can'],
 ['faults','工程故障排查','按时间戳定位首个异常信号','七组故障案例均使用合成日志。每次只改一个条件，比较观测、指令和反馈首次出现偏差的时刻。','工程案例','排障 诊断 失稳','mismatch']
].map(([id,titleZh,question,intro,category,keywords,anchor='lab'])=>({id,titleZh,question,intro,category,keywords,anchor,href:courseURL(id,anchor)}));

const item=([target,title,desc,tags=''])=>{
  const [id,anchor]=target.split('#');
  return {href:courseURL(id,anchor),title,desc,tags};
};
export const tools=[
 ['motor-sizing#lab','电机选型','减速比、峰值与热负荷','惯量'],
 ['motor-sizing#inertia','反射惯量换算','检查转子惯量和负载折算','减速器'],
 ['beyondmimic-pd#lab','Kp、Kd 计算器','按 BeyondMimic 的方法计算关节增益，观察阶跃响应','PD 阻尼比'],
 ['humanoid-imu#quaternion','旋转表示转换','四元数、欧拉角与旋转矩阵','IMU 坐标系'],
 ['toolkit#can','CAN / CAN-FD 负载','报文长度、速率与周期','DLC 带宽'],
 ['twin#lab','PD 与关节响应','增益、延迟与力矩限幅','刚度 阻尼'],
 ['toolkit#model','URDF / MJCF 检查','核对关节、轴与限位','XML 模型'],
 ['toolkit#onnx','ONNX 接口检查','读取模型输入与输出','维度 shape dtype'],
 ['acceptance#simulation','双日志对照','同步回放并定位首次偏差','CSV 仿真 实机 时延 验收'],
 ['toolkit#ppo','PPO 训练日志','检查 KL、熵与价值误差','CSV loss entropy'],
 ['parallel-ankle#mechanism','并联踝工作空间','正逆解、止挡与电机行程','推杆'],
 ['bode#sweep','扫频 CSV 分析','拟合带宽、延迟与相位','伯德图'],
 ['bode#margins','开环稳定裕度','读增益裕度与相位裕度','闭环 频率响应']
].map(item);
export const problems=[
 ['mismatch','训练正常，换到 MuJoCo 就失稳','对照同一状态的观测与动作','Sim2Sim ONNX'],
 ['vibration','膝关节高频抖动','沿采样、延迟、增益追踪响应','PD 震荡 振荡 伯德图'],
 ['start','起步时身体不稳','检查初始姿态、历史与目标交接','扶腰 复位'],
 ['yaw','直行正常，原地转不动','分开看线速度和偏航指令','转向 yaw 站立奖励'],
 ['amp','AMP 判别器准确率接近 100%','对齐专家和策略的特征定义','风格奖励 四元数'],
 ['bus','新增电机后有节点掉线','区分 ID 冲突和总线拥堵','CAN 丢帧'],
 ['ankle','并联踝运动方向反了','核对装配分支、符号和槽位','AB PR 脚踝']
].map(([key,...rest])=>item(['faults#'+key,...rest]));
export const experiments=[
 {title:'MuJoCo · 关节响应',href:'physics.html',desc:'比较驱动增益、延迟和附载对同一关节的影响。',tags:'物理仿真教学机器人 PD MuJoCo WASM',category:'建模与控制'},
 {title:'MuJoCo · 双足接触',href:'physics.html?mode=contact',desc:'改变外力与地面摩擦，观察足底滑移和接触反力。',tags:'推力 打滑 倾覆',category:'建模与控制'},
 {title:'教学机器人工程中心',href:'engineering.html',desc:'31 轴驱动表、连杆分解与运动避让。',tags:'B93 爆炸图 电机 MJCF IMU',category:'建模与控制'},
 {title:'教学机器人并联机构',href:'engineering.html#parallel',desc:'按实际几何计算左右踝、腰部与头颈的两路电机角。',tags:'教学机器人并联踝 摇臂 雅可比',category:'建模与控制'},
 {title:'教学机器人 · 三维关节实验',href:'xuandun.html',desc:'转动 31 个关节，回放步态，查看碰撞体与关节限位。',tags:'教学机器人 xuandun b93 URDF 3D 三维 模型 下载 mesh 关节 机器人 步行 慢跑',category:'建模与控制'},
 ...courses.filter(c=>c.anchor==='lab').map(c=>({...item([c.id+'#lab',c.titleZh,c.question,c.keywords]),category:c.category})),
 ...[
 ['policy-io#flow','观测到动作','跟完 8 帧历史与 29 个输出','观测编码 command 768','策略训练'],
 ['book-math#optimizers','Adam 与 AdamW','比较动量、梯度和权重衰减','优化器','策略训练'],
 ['book-math#muon','Muon 矩阵更新','权重矩阵更新前后的奇异值','优化器 Newton Schulz','策略训练'],
 ['train-gait#evaluation','步态日志评估','按工况检查脚滑与速度误差','CSV','策略训练'],
 ['humanoid-imu#quaternion','四元数姿态台','旋转机身并检查重力投影','IMU 外参','感知与执行'],
 ['humanoid-imu#imu-rate','陀螺仪回放','对齐角速度与策略观测','IMU 积分','感知与执行'],
 ['parallel-ankle#mechanism','并联踝双推杆','拖动脚板，观察两台电机','AB PR 正逆解 G1','建模与控制'],
 ['parallel-ankle#torque','脚踝力矩分配','双轴同时请求时的力矩限制','雅可比 减速器','建模与控制'],
 ['parallel-ankle#reset','闭环复位对照','逐帧对比两种装配','MuJoCo 推杆','闭环实验'],
 ['bode#bode-lab','伯德图与关节扫频','读幅频曲线和相位延迟','频率响应 低通','建模与控制'],
 ['bode#phase-turn','相位展开','60 ms 延迟造成的相位折返','伯德图 延迟','建模与控制'],
 ['first-order#step','一阶阶跃','读出时间常数和跟踪误差','截止频率','建模与控制'],
 ['first-order#filter','低通滤波器','对比抑制噪声和延迟','IMU','感知与执行'],
 ['microduck-bam#replay','MicroDuck 单摆','回放齿隙与反向运动','BAM 摩擦','感知与执行'],
 ['acceptance#simulation','仿真与实机对照','找出第一帧偏差','验收 CSV','闭环实验']
 ].map(a=>({...item(a),category:a[4]}))
];

export const topics=[
 ['policy-io#inputs','线速度和角速度命令','区分 command 与实际测量','cmd_vel 观测'],
 ['policy-io#sensors','关节位置与速度编码','单帧 96 维观测中的角速度、重力与关节读数','dof_pos dof_vel projected gravity'],
 ['policy-io#tensor','历史观测张量','将 8 帧拼成 768 维，逐项追溯每个数','history observation obs'],
 ['policy-io#preprocess','观测归一化与裁剪','输入网络前的缩放与限幅','clip scale normalize'],
 ['policy-io#network','策略网络前向传播','速度指令与左膝目标角的对应关系','MLP actor 神经网络'],
 ['policy-io#output','动作缩放与 PD','从策略输出到关节力矩','action scale clipping'],
 ['book-math#adamw','AdamW 权重衰减','零梯度条件下比较 Adam 和 AdamW','weight decay 优化器'],
 ['book-math#optimizer-ppo','PPO 优化器实验','比较 23 维行走策略的 Adam 和 Muon','训练'],
 ['parallel-ankle#deploy','并联结构部署','从策略关节到电机接口的八个步骤','并联踝 映射'],
 ['parallel-ankle#jacobian','并联踝雅可比','速度与力矩的双向换算','Jacobian AB PR'],
 ['parallel-ankle#study','G1 推杆踝论文','MuJoCo 中闭环机构的建模与复位','Closing the loop 并联踝'],
 ['export-policy#code','ONNX 导出数值对照','用 64 帧合成观测检查策略输出','PyTorch actor verify_actor'],
].map(item);

export function normalize(query){
 return String(query??'').normalize('NFKC').toLowerCase()
   .replace(/博德图|波特图|伯德图|bode(?:\s*plot)?/g,'bode')
   .replace(/四元素|quaternion/g,'四元数')
   .replace(/全身控制/g,'wbc').replace(/[-_·/\s＋+]/g,'');
}
export function indexRows(rows){
 const unique=new Map();
 for(const row of rows){
   const key=row.href||row,previous=unique.get(key);
   const text=[row.title,row.tags,row.desc,row.kind].map(normalize).join('|');
   if(previous)previous.text+='|'+text;
   else unique.set(key,{...row,needle:normalize(row.title),text});
 }
 return [...unique.values()];
}
export function lookup(rows,q){
 const tokens=String(q).trim().replace(/bode\s+plot/gi,'bode').split(/\s+/).map(normalize).filter(Boolean);
 if(!tokens.length)return [];
 const whole=normalize(q);
 return rows.filter(r=>tokens.every(w=>r.text.includes(w))).map(r=>{
   const score=(r.needle===whole?80:r.needle.startsWith(whole)?55:r.needle.includes(whole)?35:0)
     + tokens.filter(w=>r.needle.includes(w)).length*10 + (r.kind==='实验'||r.kind==='工具'?7:0);
   return {r,score};
 }).sort((a,b)=>b.score-a.score).map(x=>x.r);
}
