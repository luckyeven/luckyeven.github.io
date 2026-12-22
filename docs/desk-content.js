// Each topic has one canonical derivation. The sheet reads it from derive.html.
export const concepts={
 velocity:['角速度与角加速度','相邻角度之差除以采样间隔，得到这一小段的平均角速度。连续两段再做差，就能估计中间时刻的角加速度。','检查时间戳与弧度单位。编码器过零先展开角度，差分前保留真实的采样间隔。','read.html?course=robot-model#calculation'],
 inertia:['转动惯量','同一转轴下，每块质量对转动惯量的贡献正比于它到轴线距离的平方。','在踝端和膝轴旁分别加同样的配重。用各自到膝轴的垂距估算附加惯量，再去带载实验比较。','derive.html#experiment'],
 power:['转矩与功率','定轴转动时，瞬时机械功率等于转矩乘角速度。两者异号代表这个力矩从机械运动中吸收能量。','静止保持时机械功率为零，电机仍可能有绕组铜损。对照一个完整动作周期的有效电流。','read.html?course=motor-sizing#heat'],
 gear:['折算惯量','把转子与关节写成同一个角速度，再令转动动能相等。速比平方来自速度的平方。','先写清速比采用电机转速除以关节转速。换速比时同时检查转子的折算惯量与最高转速。','read.html?course=motor-sizing#lab'],
 quadratic:['速度二次项','质心速度是各关节速度的线性组合。动能要对速度求平方，因此会出现速度的平方和交叉乘积。','沿同一条关节路径，把运动时间拉长一倍，在对应路径点比较加速度项、速度乘积项与重力项。','read.html?course=dynamics#lab'],
 pd:['单轴 PD 闭环','固定目标时，位置误差提供恢复力矩，速度反馈抑制运动。将误差方程除以总惯量，就能读出自然频率和阻尼比。','把惯量加倍。先只恢复阻尼比，再同时恢复自然频率，比较峰值、到峰时间与初始转矩。','derive.html#experiment'],
 roots:['特征根与阻尼','在常系数误差方程里试代指数函数，求导变成乘以指数系数。二次方程的两个根决定衰减与振荡。','在带载实验切换欠阻尼、临界阻尼和过阻尼。核对实部、虚部与阶跃曲线的对应关系。','derive.html#experiment'],
 response:['阶跃与超调','欠阻尼二阶系统从静止开始响应时，速度第一次从正变负的时刻对应首峰。超调以目标增量为基准。','先用增益和惯量预测首峰，再读图验证。遇到限幅、延迟时，分别记录理想曲线与离散实验的差距。','derive.html#experiment']
};
export const prerequisites={velocity:[],inertia:['velocity'],power:['velocity','inertia'],gear:['inertia','power'],quadratic:['velocity','inertia'],pd:['inertia','power','gear'],roots:['pd'],response:['pd','roots']};
export const lexicon=[
 ['转动惯量','Moment of inertia · J','绕指定轴衡量物体对角加速度的抵抗。比较数值前要统一参考轴，单位 kg·m²。','inertia'],
 ['折算惯量 / 反射惯量','Reflected inertia','把一个轴上的惯量用另一轴的速度表示。必须注明折算方向。','gear'],
 ['力矩 / 转矩','Torque · τ','力对指定点或轴的转动作用，常用单位 N·m。','power'],
 ['角速度','Angular velocity · ω','关节转角对时间的变化率。注意区分 rad/s 和 °/s。','velocity'],
 ['角加速度','Angular acceleration · α','角速度对时间的变化率。二阶差分对测量噪声很敏感。','velocity'],
 ['科里奥利项与离心项','Coriolis and centrifugal terms','多关节动力学中与速度乘积有关的项，具体形式取决于所选坐标。','quadratic'],
 ['位置增益','Proportional gain · Kp','在单轴位置 PD 控制中，给定每弧度位置误差产生的力矩。','pd'],
 ['速度增益','Derivative gain · Kd','速度误差到力矩的增益。在固定目标的理想模型中相当于附加黏性阻尼。','pd'],
 ['阻尼比','Damping ratio · ζ','实际阻尼与临界阻尼的比值，无量纲。与有单位的速度增益不同。','roots'],
 ['自然角频率','Natural angular frequency · ωn','零阻尼系统的自由振动角频率。除以 2π 得到以 Hz 表示的自然频率。','pd'],
 ['超调量','Percent overshoot','响应超出稳态值的峰值相对变化量，通常用百分比表示。','response'],
 ['跟踪带宽','Tracking bandwidth','对低通型跟踪系统，从低频平台开始寻找衰减约 3 dB 的频率。共振频率另算。','read.html?course=bode#joint'],
 ['相位展开','Phase unwrapping','把主值相位补上整周。频点过稀时可能存在多种解释。','read.html?course=bode#phase-turn'],
 ['雅可比矩阵','Jacobian','描述当前位置附近关节速度到任务速度的局部线性映射。要标明两侧变量与坐标系。','read.html?course=book-modern-robotics#equations'],
 ['策略周期','Policy period · decimation','两次动作更新的时间间隔。固定步长下等于物理步长乘每次策略更新对应的物理步数。','read.html?course=isaac-lab#simulation'],
 ['观测历史','Observation history','供策略使用的一段观测序列。帧数相同也要比较字段顺序、时间方向与复位时的填充。','read.html?course=policy-io#tensor'],
 ['动作缩放','Action scale','把网络输出映射到目标增量。误差可能在网络输出一致之后才出现。','compare.html?fault=scale&frame=7'],
 ['优势函数','Advantage function','某状态下采用指定动作的期望回报相对于策略平均水平的差。','read.html?course=book-rl#equations'],
 ['广义优势估计','Generalized advantage estimation · GAE','通过对一串时序差分残差加权求和估计优势。需区分真正终止和时间截断。','read.html?course=book-rl#calculation'],
 ['近端策略优化','Proximal policy optimization · PPO','裁剪版 PPO 比较当前策略与采样策略的动作概率比。裁剪限制特定方向的收益，不保证每次更新的幅度。','read.html?course=training-debug#lab'],
 ['对抗式运动先验','Adversarial motion priors · AMP','用判别器从参考动作学习风格奖励，并与任务奖励组合。判别器的分数含义取决于损失函数。','read.html?course=ppo-amp#equations'],
 ['系统辨识','System identification · SysID','利用输入输出数据估计模型参数。实验激励决定哪些参数可以单独辨识。','read.html?course=identification#lab'],
 ['零阶保持','Zero-order hold · ZOH','在下一次更新到来之前保持上次指令。要区分策略目标保持与底层力矩保持。','derive.html#experiment'],
 ['均方根误差','Root mean square error · RMSE','对同单位、时间对齐的误差先平方再平均，最后开方。大误差会受到更高权重。','read.html?course=acceptance#calculation']
];
// Only use a mechanical prerequisite when the course or the notation establishes it.
export function topicOf(el,course){
 const id=el.closest('section[id]')?.id,t=el.dataset.tex||'';
 if(el.closest('.proof-body')&&Object.hasOwn(concepts,id))return id;
 if(/K_[{]?[dp]|\\zeta|\\omega_n/.test(t)&&/K_[{]?[dp]|J|omega_n|zeta/.test(t)){
   if(/overshoot|M_p|t_p|t_\{p|e\^\{-.*zeta.*pi/.test(t))return 'response';
   if(/s_\{?1|lambda_1|s\^2|sqrt\{1-\\zeta/.test(t))return 'roots';
   if(/K_[{]?[dp]|omega_n/.test(t))return 'pd';
 }
 if(['motor-sizing','beyondmimic-pd','actuator-sysid','dynamics','book-feedback','robot-model','identification','book-modern-robotics'].includes(course)){
   if(/J.*(N\^2|n\^2)|[nN]\^2.*J|J_\{.*ref/.test(t))return 'gear';
   if(/dot q/.test(t)&&/C\(|sin.*dot/.test(t))return 'quadratic';
   if(/J.*ddot|m.*r\^2/.test(t))return 'inertia';
   if(/\\dot q|\\omega/.test(t))return 'velocity';
 }
 return '';
}
