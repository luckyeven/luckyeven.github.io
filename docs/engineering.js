// Navigation metadata lives with the course routes. No catalog download is needed to open a lab.
export const courseURL=(id,anchor='')=>'read.html?course='+encodeURIComponent(id)+(anchor?'#'+anchor:'');
export const courses=[
 ['twin','虚拟人形机器人','从一拍速度命令到关节反馈','切换 23 或 29 个关节，追踪观测、动作、PD 和延迟。固定骨盆、手设权重、简化惯量和足底接触的离线教学模型，不连接硬件。','闭环实验','仿真 数字孪生 物理步 时序 50Hz 200Hz'],
 ['motor-sizing','电机与减速器选型','选一个能跑完全程的减速比','改减速比，比较峰值力矩、转速、热负荷与反射惯量，找出限制选型的那一项。','建模与控制','谐波 行星 扭矩 电流 RMS'],
 ['beyondmimic-pd','BeyondMimic 如何计算 Kp 和 Kd？','用惯量、自然频率和阻尼比推导关节增益','保持惯量和阻尼比不变，把自然频率调到两倍，为什么 Kp 变成四倍，Kd 只变成两倍？从关节力矩方程推导，再对照 BeyondMimic 的 G1 配置和玄盾的关节动画。','建模与控制','PD 增益 Kp、Kd KpKd 刚度 阻尼比 反射惯量 自然频率 固有频率 阶跃 armature stiffness damping whole_body_tracking'],
 ['dynamics','机器人动力学','一条腿的两个关节为什么会互相影响','从平面双连杆出发，用动能和势能推导质量矩阵。比较给定动作求力矩与给定力矩求加速度。','建模与控制','拉格朗日 RNEA ABA 正动力学 逆动力学'],
 ['balance','接触与平衡','推一下，脚能留在原地吗？','改变质心、扰动与摩擦，分别检查支撑区域、摩擦锥和捕获点。','建模与控制','CoP ZMP capture point LIPM 摩擦锥 推力'],
 ['wbc','全身控制 WBC','脚站稳时，手还能往哪儿伸？','用缩小的双支撑任务理解雅可比、零空间、优先级与约束优化。','建模与控制','QP 接触约束 雅可比 零空间 whole body'],
 ['estimation','机器人状态估计','脚落地时如何纠正 IMU 漂移','对照预测与观测更新，理解 KF、EKF、UKF 与不变误差。结合支撑脚和关节力矩读懂观测噪声。','感知与执行','卡尔曼滤波 InEKF 陀螺仪 触地'],
 ['retarget','动作重定向','不同腿长，怎样踩到同一个落脚点？','把人体动作变成机器人关节轨迹，比较关键点匹配、逆运动学和接触约束。','策略训练','SMPL-X GMR IK 脚滑 人体骨架 动捕'],
 ['realtime','实时控制与通信','一帧指令在总线上等了多久？','把报文传输、线程调度和采样放到一条时间轴上，观察丢帧、抖动与超时。','感知与执行','CAN FD EtherCAT 时钟 反馈 延迟'],
 ['identification','执行器辨识实验','从电流与运动记录反推关节参数','从标定力矩常数开始，观察摩擦、惯量和齿隙怎样改变拟合结果。','感知与执行','Kt 摩擦 转动惯量 回差 系统辨识'],
 ['training-debug','PPO 训练诊断','策略在哪一次更新后开始退化？','对照 KL、熵、价值误差与优势，找出需要回看采样和代码的时刻。','策略训练','entropy value loss advantage 奖励 学习率'],
 ['world-model','可微世界模型','预测多走一步，梯度会怎样变？','对照 Dreamer 的隐状态与 SuperMimic 的可微预测，逐步追踪误差和梯度。','策略训练','RSSM rollout Dreamer 反向传播'],
 ['toolkit','机器人工具箱','检查模型、总线与训练记录','在本机浏览器里检查报文占用、机器人模型、ONNX 接口与 PPO 指标。示例可直接运行，所选文件留在本机。','工程工具','计算器 检查器','can'],
 ['faults','工程故障排查','从症状追到第一个异常量','七组可复现的合成记录。改动一个条件，比较修复前后，再看应该从哪个环节采证。','工程案例','排障 诊断 失稳','mismatch']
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
 ['mismatch','训练正常，换到 MuJoCo 就失稳','先比较相同状态下的观测和动作','Sim2Sim ONNX'],
 ['vibration','膝关节高频抖动','沿采样、延迟、增益追踪响应','PD 震荡 振荡 伯德图'],
 ['start','起步时身体不稳','检查初始姿态、历史与目标交接','扶腰 复位'],
 ['yaw','直行正常，原地转不动','分开看线速度和偏航指令','转向 yaw 站立奖励'],
 ['amp','AMP 判别器准确率接近 100%','对齐专家和策略的特征定义','风格奖励 四元数'],
 ['bus','新增电机后有节点掉线','区分 ID 冲突和总线拥堵','CAN 丢帧'],
 ['ankle','并联踝运动方向反了','核对装配分支、符号和槽位','AB PR 脚踝']
].map(([key,...rest])=>item(['faults#'+key,...rest]));
export const experiments=[
 {title:'玄盾 B93 · 三维关节实验',href:'xuandun.html',desc:'转动 31 个关节，回放步态，查看碰撞体与关节限位。',tags:'玄盾 玄盾机器人 xuandun b93 URDF 3D 三维 模型 下载 mesh 关节 机器人 步行 慢跑',category:'建模与控制'},
 ...courses.filter(c=>c.anchor==='lab').map(c=>({...item([c.id+'#lab',c.titleZh,c.question,c.keywords]),category:c.category})),
 ...[
 ['policy-io#flow','观测到动作','跟完 8 帧历史与 29 个输出','观测编码 command 768','策略训练'],
 ['book-math#optimizers','Adam 与 AdamW','比较动量、梯度和权重衰减','优化器','策略训练'],
 ['book-math#muon','Muon 矩阵更新','看权重矩阵的奇异值如何变化','优化器 Newton Schulz','策略训练'],
 ['train-gait#evaluation','步态日志评估','按工况检查脚滑与速度误差','CSV','策略训练'],
 ['humanoid-imu#quaternion','四元数姿态台','旋转机身并检查重力投影','IMU 外参','感知与执行'],
 ['humanoid-imu#imu-rate','陀螺仪回放','对齐角速度与策略观测','IMU 积分','感知与执行'],
 ['parallel-ankle#mechanism','并联踝双推杆','拖动脚板，观察两台电机','AB PR 正逆解 G1','建模与控制'],
 ['parallel-ankle#torque','脚踝力矩分配','看两个单轴请求如何共同越界','雅可比 减速器','建模与控制'],
 ['parallel-ankle#reset','闭环复位对照','逐帧对比两种装配','MuJoCo 推杆','闭环实验'],
 ['bode#bode-lab','伯德图与关节扫频','读幅频曲线和相位延迟','频率响应 低通','建模与控制'],
 ['bode#phase-turn','相位展开','60 ms 为什么会少一圈','伯德图 延迟','建模与控制'],
 ['first-order#step','一阶阶跃','读出时间常数和跟踪误差','截止频率','建模与控制'],
 ['first-order#filter','低通滤波器','对比抑制噪声和延迟','IMU','感知与执行'],
 ['microduck-bam#replay','MicroDuck 单摆','回放齿隙与反向运动','BAM 摩擦','感知与执行'],
 ['acceptance#simulation','仿真与实机对照','找出第一帧偏差','验收 CSV','闭环实验']
 ].map(a=>({...item(a),category:a[4]}))
];

export const topics=[
 ['policy-io#inputs','线速度和角速度命令','区分 command 与实际测量','cmd_vel 观测'],
 ['policy-io#sensors','关节位置与速度编码','从角速度、重力、关节读数到单帧 96 维观测','dof_pos dof_vel projected gravity'],
 ['policy-io#tensor','历史观测张量','将 8 帧拼成 768 维，逐项追溯每个数','history observation obs'],
 ['policy-io#preprocess','观测归一化与裁剪','输入网络前的缩放与限幅','clip scale normalize'],
 ['policy-io#network','策略网络前向传播','跟踪一条指令如何改变左膝','MLP actor 神经网络'],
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
