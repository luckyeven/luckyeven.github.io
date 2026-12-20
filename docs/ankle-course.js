import {table,listing,cards} from './gait.js?v=b936';
import {selfTest} from './response-labs.js?v=b936';
import {mechanismLab,torqueLab,replayLab} from './ankle-labs.js?v=b936';

const tex=String.raw;
const article='https://kzakka.com/closing-the-loop/';
const sources='https://github.com/sendell-corp/pushrod-ankle-jolt/blob/cbdb4b3a7a2f41784ee40ce58c4d8834ce2410f5/docs/SOURCES.md';
const unitree='https://github.com/unitreerobotics/unitree_sdk2/blob/b7fec6020eb93d4c059a6edf19905e12a75a8d3d/example/g1/low_level/g1_ankle_swing_example.cpp';
const limx='https://github.com/limxdynamics/humanoid-rl-deploy-python/blob/a04f1d22fc2619303f3db23a434643e5b14dbd0c/';
const luna='https://github.com/limxdynamics/luna-description/blob/e49a9a800409411a956cee4afbed82346061e7cf/HU_L04_description/xml/HU_L04_01.xml';
const community='https://github.com/feidedao/Parallel_Ankle_Joint/blob/1305e884a0ddfde147272985b477952cb1cc4dc6/';
const pnd='https://github.com/RRGGZZ/parallel-ankle-sim/blob/afaa892bc4cbfd65fbbe615fce1deefb8d5fabf1/src/pndbotics_ankle/__init__.py';
const rss='https://github.com/PPML-Group/L2-2RSS-1U/blob/4eca584fc2fec0fed4bab3bc0e8c972b0f2f7404/docs/model.md';

export function renderAnkle({section,link,el,meta,records,paper}){
  let area;
  function chapter(id,title){
    area=section(id,title);area.classList.add('ak-chapter');return area;
  }
  const p=(...lines)=>area.append(...lines.map(t=>el('p',t)));
  const h=t=>area.append(el('h3',t));
  const blocks=(...items)=>cards(area,link,items);
  const eq=(...lines)=>lines.forEach(s=>{const n=el('div',s,'math-display');n.dataset.tex=s;area.append(n);});
  meta.append(link('双推杆动画','#mechanism'),link('部署步骤','#deploy'),link('力矩分配','#torque'),link('复位回放','#reset'),link('公开实现','#implementations'));
  if(!paper)meta.append(link('《Closing the loop》精读','read.html?paper=closing-the-loop#study'));

  chapter('mechanism','脚板转两个角，两台电机各转多少？');
  p('策略给左踝一个目标，俯仰 −20°、横滚 +8°。如果驱动器收的是两台电机的角度，直接把这两个数写进去，脚板会到哪儿？先看橙色短杆 A 和青色长杆 B。每根杆的一头跟着曲柄，另一头固定在脚板上。');
  p('双推杆实验采用公开转录的 Unitree G1 左踝几何。下方的玄盾 B93 只接收脚板俯仰和横滚两个等效输出角。试着把横滚从 8° 往回调，观察玄盾的限位提示在哪儿消失。');
  const current=mechanismLab(area);
  p('正确逆解是 [A,B] ≈ [+34.73°,−21.50°]。若把 [−20°,8°] 当成 [A,B]，按同一套几何反求，脚板会转到约 [+9.78°,−6.11°]。若把原始两数依次填进按 [B,A] 排列的槽位，结果又变成 [−10.20°,−7.09°]。这三种情况都假定零位与符号已对齐。');
  p('先点「播放两轴运动」，再把观察角转到侧面。曲柄小表盘以灰色虚线为零位。两个电机同向还是反向，要结合装配方向看。当前这套左踝在中立位附近做纯俯仰时，A 和 B 反向转。做纯横滚时，两者同向转。');
  p('依次点「止挡切角」「电机越界」「无几何解」。红点和下方读数对应请求，紫虚线表示请求的脚板轮廓。若请求不可用，实体图只画可行的投影或中立参考。这里的“通过”只表示本模型几何检查通过，尚未检查碰撞、速度、温度和载荷。');
  blocks(['上一课的 29 维动作从哪来','read.html?course=policy-io#output'],['跳到部署清单','#deploy'],['查看几何数据出处',sources]);

  chapter('study','精读《Closing the loop》');
  p('Kevin Zakka 与 Qiayuan Liao 于 2026 年 11 月 16 日发表了这篇交互技术文章。两位作者从 Unitree G1 的实物活动范围出发，讨论了重定向时的越界、传动比对控制器的影响，以及闭环仿真复位时的异常冲击。');
  table(area,[['原文做了什么','结果怎样读','对部署的启发'],
    ['手动测量脚踝边界','俯仰接近中立时横滚可到约 16°–18°，俯仰接近极端时范围迅速收窄','保留 ±15° 的横滚边界，并用四条斜边近似止挡。拟合误差可达约 2°'],
    ['检查按矩形限位重定向的 LAFAN1 动作','支撑脚姿态中约 1.5% 超出止挡超过 1°，距离沿边界法线计算','检查足底接触帧，修复参考动作和初始状态，不能只在最后裁动作'],
    ['在加入止挡后用逆动力学估计负载','有电机角解、承担载荷的足部样本中，估算任一电机超过 25 N·m 的比例低于 0.1%','这是指定数据集上的估计，不能推出着地冲击、跳跃或其他机型都不会饱和'],
    ['比较一段 6 s 舞蹈的 256 对回放','踝端 PD 后分配至电机的失败率为 16%，换成两台独立电机 PD 后为 20%','同一策略改变增益所在的坐标系，响应也会变。相差 4 个百分点，不能外推为通用收益']]);
  p('最后一行的失败判据包括躯干、脚或手相对参考的高度偏差超过 0.25 m，或躯干系单位重力的竖直分量偏差超过 0.8。两组都限制了单电机力矩。这里摘述原文实验，后面的复位回放才是本页独立运行的实验。');
  blocks(['作者原文与交互图',article],['作者的五个模型与网格包',article+'assets/g1_ankle_models.zip'],['网格与许可说明',article+'NOTICE']);
  h('四种建模取舍');
  table(area,[['模型','保留的物理量','适用工作与代价'],
    ['串联 PR 加耦合止挡','两个虚拟关节和切角边界','重定向、策略初训。缺少真实的电机速度、姿态相关力矩和惯量'],
    ['最小坐标加非线性传动','显式计算 u=h(x)、G 和广义力','轨迹优化或大批量训练。省去显式杆约束，需自行处理可行域、速度项和动力学'],
    ['空间腱加长度等式','保留电机铰链和两条无质量杆的轴向约束','验证电机限幅、惯量和增益。单脚比串联模型多 2 个速度自由度和 2 行闭合约束'],
    ['实体杆加 connect','显式质量、惯量、碰撞及杆端运动','若每杆用两个摆动铰链，单脚多 6 个速度自由度和 6 行闭合约束。球铰实现的计数另算']]);
  p('原文直接比较了串联、空间腱、实体杆三种表示。第二行是另一路公开研究。Lutz 等人把非线性传动写进最小坐标模型，可求到二阶导数。若把电机惯量折回踝端，速度变化还会引入附加项，仅替换一个随姿态变化的惯量矩阵并不能补全动力学。');
  blocks(['Lutz 等 · Differential Actuation Models，v2','https://arxiv.org/abs/2503.22459v2'],['查看不同机构的实现','#implementations']);

  chapter('deploy','从训练模型到运行时，按这八步接入');
  p('先翻接口文档，分别确认状态包与命令包。PR 表示脚板的 Pitch 和 Roll，AB 表示两根曲柄的输出轴。它们都是两个数，张量长度无法帮你判断语义。以下顺序也适用于两自由度的并联腰或颈，但几何、符号、参考位和边界要重新建立。');
  table(area,[['部署路线','读回后怎样填策略观测','策略输出后怎样处理'],
    ['设备提供 PR 闭环','按文档读 PR 位置、速度。若反馈仍为 AB，则先单独做正解','发经过工作区检查的 PR 目标，确认设备负责的增益与限幅。避免重复做逆解'],
    ['直接控制 AB 位置','用同一时刻的 A、B 角正解 PR。解线性方程得到 PR 速度','把 PR 目标逆解为 AB 目标。按目标点的 G 映射非零目标速度。独立电机增益通常只能近似'],
    ['直接控制 AB 力矩','同样还原 PR。电机估计力矩按当前 G 转回踝端','在实测 PR 状态做 PD 和前馈，再解 Gᵀ τᵤ = τₓ。约束两个电机后回算实际可用踝力矩'],
    ['策略原生输出 AB','按该策略训练时定义的观测构造，可以同时含 PR 与 AB','执行训练时的 AB 动作定义，不再把动作当 PR 逆解。仍需验证联合工作区和支撑载荷']]);
  h('1　把左右脚的接口写成两张表');
  p('每个方向都写清关节名、包内序号、正方向、物理零点、单位、减速比以及时间戳。确认返回值在电机转子、减速器输出还是虚拟关节这一侧。此处 u 是曲柄角。若反馈已经是输出轴角，再除一次减速比会把脚踝运动缩小。');
  h('2　把一侧机构还原到统一坐标系');
  p('从 CAD 取两根电机轴、曲柄零位、杆长、脚板球头、俯仰与横滚轴的原点和方向。用中立、正俯仰、正横滚三个已知姿态验证符号和装配分支。右踝需要单独核对轴向和通道，不能只复制左侧再给横滚乘 −1。');
  h('3　把工作区放到重定向、复位和动作三处');
  p('先在 PR 上检查耦合止挡，再逐支检查曲柄可达性、装配分支、电机行程和奇异性。对重定向序列同时检查接触、速度和加速度。如果训练框架只从 joint range 生成软限位、复位裁剪和越界惩罚，要分别补上四条耦合边。只加 MJCF 的 fixed tendon 不会更新奖励函数。只把一帧脚板投回边界，可能让支撑脚穿地或在下一帧产生速度尖峰。');
  h('4　还原反馈，先做正解再填历史');
  p('若驱动回传 AB，先校准并按名称还原数学顺序，以上一有效姿态作正解初值。得到 PR 后再减策略默认角，填相对位置和速度。两台电机采样不同步时，先在允许的时差内对齐到同一时刻。任一侧超时、无效或正解失败，都不能把陈旧值当成新测量推入历史。');
  p('回到上一章 29 维策略的教学顺序，左踝俯仰是动作 13，横滚是 17。8 帧输入中最新的相对位置分别在 288 和 292，速度在 520 和 524，上次动作在 752 和 756。这里每对并不相邻。它们和 SDK 低层槽位是两张表。');
  h('5　解码策略动作，保留训练时的语义');
  eq(tex`x_d=x_0+s\odot\operatorname{clip}(a_t),\qquad u_d=h(x_d)`);
  p('先确认模型给的是偏移、绝对角、速度还是力矩。上式只用于相对默认角的位置策略。上次动作应写回训练环境实际使用的动作定义，另存约束前后的 PR 参考、AB 目标和饱和标志，不能用目标电机角覆盖无量纲动作。');
  h('6　在真正的控制周期更新传动');
  p('50 Hz 策略每 20 ms 更新目标。若仿真为 200 Hz，四个 5 ms 子步都要用新读数重算 G 和 PD，不能把首次算出的电机力矩保持四步。部署时按实际低层周期运行。25–60 ms 延迟在该仿真里相当于 5–12 个物理步，必须分清队列延迟的是策略目标、曲柄目标还是驱动力矩。');
  h('7　限幅后再按协议排包');
  p('检查电机角、角速度、力矩速度包络、温度降额和功率约束。位置模式还要检查插值途中的位姿。力矩模式记录分配后还原的 PR 力矩。最后按驱动的命名表打包，不要把策略通道序号直接当成电机 ID。');
  h('8　离线验收后再讨论上机');
  p('固定一段带时间戳的状态和动作，先做 PR → AB → PR 往返、速度差分、虚功和行程检查。然后在闭环模型回放站立、单脚承重、足尖离地与着地。故意注入 A/B 对调、单路延迟、复位漏写和越界，检查运行时是否拒绝该帧并转入设备定义的保护流程。安全状态取决于支撑、制动和整机设计，不能在支撑相默认直接清零。');
  blocks(['核对策略的输入列与动作轴','read.html?course=policy-io#tensor'],['看执行器延迟与扫频','read.html?course=bode'],['查驱动模式和官方代码','#implementations']);

  chapter('geometry','从球面和圆的交点推导电机角');
  p('用小腿固连坐标，x 轴向前、y 轴向左、z 轴向上。为与原文对应，下面 x 表示关节向量 [p,r]ᵀ，u 表示 [u_A,u_B]ᵀ。角度在公式和代码中用弧度。动画里的角度读数使用度。');
  h('脚板锚点要经过两次旋转');
  p('取俯仰轴为原点。横滚轴比俯仰轴低 17.558 mm。脚板先在自己的局部横滚坐标里转，再把这根轴的偏移量一起绕俯仰轴转。若把两根轴放在同一点，哪怕零位能对上，离开零位也会算错杆长。');
  eq(tex`a_i(p,r)=R_y(p)\,[d+R_x(r)b_i]`,
    tex`d=(0,0,-0.017558)^\top,\qquad b_{A,B}=(0.022,\ \pm0.015,\ 0.0079999)^\top`);
  p('电机轴略有倾斜。以曲柄圆心 cᵢ、零位臂向量 wᵢ 和单位轴 nᵢ 定义 vᵢ = nᵢ × wᵢ。wᵢ 已与轴垂直，因此 vᵢ 与它等长，正好提供转过 90° 的基向量。');
  eq(tex`P_i(u_i)=c_i+w_i\cos u_i+v_i\sin u_i,\quad F_i=\tfrac12(\|P_i-a_i\|^2-L_i^2)=0`);
  p('固定脚板，就固定了 aᵢ。曲柄端点只能在圆上运动，又必须在以 aᵢ 为球心、Lᵢ 为半径的球面上。展开平方后，正弦平方与余弦平方加为 1，交叉项因正交消掉。记 g = cᵢ − aᵢ。');
  eq(tex`\alpha=2g^\top w_i,\quad \beta=2g^\top v_i,\quad \gamma=L_i^2-\|g\|^2-\|w_i\|^2`,
    tex`\alpha\cos u_i+\beta\sin u_i=\gamma=R\cos(u_i-\delta)`,
    tex`R=\sqrt{\alpha^2+\beta^2},\quad \delta=\operatorname{atan2}(\beta,\alpha),\quad
    u_i=\delta\pm\arccos(\gamma/R)`);
  p('R 近零时方程退化。若 |γ| 明显超过 R，无解。只容许浮点舍入造成的细微超界进入截断。两种符号对应两种装配支。按本页左踝坐标，中立附近 A 取减号、B 取加号，随后按上一有效角连续展开。到达相切处两支合并，力臂趋零。任意复位若只挑离零最近的角，可能跳到另一套机构。');
  h('把尺寸代回去检查');
  table(area,[['量，单位 mm','A 短杆','B 长杆'],['曲柄轴心，俯仰系','[39.941, 0.047508, 150.100]','[45.763, 0.067975, 214.996]'],['曲柄臂，电机局部系','[0, 16.626, −3.5474]','[0, −16.484, −4.1567]'],['中立位两站点距离','157.139668','221.671077'],['曲柄角近似范围','−47° 至 85°','−85° 至 47°']]);
  p('两台电机的局部 x 轴和上表中的曲柄臂都要先绕 y 转 2 atan2(0.0101738, 0.999948)，约 1.166°。左踝位姿 [−20°,8°] 对应 A 约 +34.73°、B 约 −21.50°。尺寸来自公开的 MJCF 坐标转录，本页按参考位的站点距离确定杆长，没有使用厂商网格或自行测量实物。');
  blocks(['逐项核对 MJCF 数值',sources],['回到机构图','#mechanism']);

  chapter('workspace','为什么用四条 fixed tendon 切掉角落');
  p('对这套左踝，把四条斜边两两合并为绝对值表达式。每个绝对值都要展开成正、负两行，再加上横滚铰链的两个方向。');
  eq(tex`|r|\le0.2618,\qquad 0.2618\,p+0.2618\,|r|\le0.13708`,
    tex`-0.2618\,p+0.14967\,|r|\le0.22846`);
  p('在 20° 俯仰下，第一组斜边只剩约 10° 的横滚空间。请求 [20°,11°] 时，两个分量各自在传统矩形里，曲柄也有解，合在一起却越过了斜边。若在角度平面用相同权重找最近点，两个轴各退约 0.5°，得到 [19.50°,10.50°]。');
  eq(tex`x^\star=\arg\min_{y:\,Cy\le b}\tfrac12\|y-x_d\|^2,\qquad
    y=x_d-\frac{c^\top x_d-b_i}{c^\top c}c`);
  p('右式只适用于单条活动边且垂足落在线段内。若垂足跨过端点，就比较相邻顶点。图中遍历六条线段取最近点。要为误差留 δ 弧度法向余量，可把每个上界减去 δ‖c‖。控制器如果更重视保持俯仰，可改用加权距离。');
  p('fixed tendon 在这里计算的是关节角线性组合。给它上界就能表达斜边，极小下界只为保持该方向不激活。它不连接曲柄和脚板。反过来，真实杆长约束也不会自动给出机械止挡。两者在闭环模型中要同时存在。');
  p('再试 [30°,0°]。它通过四条斜边，但 B 约需 47.20°。这比模型转角上限多约 0.20°。几何投影后还要重新逆解并检查。若仍不可用，返回失败，交给带约束的规划或已验证的保护流程。');

  chapter('jacobian','角度能正反算，速度和力矩怎样变换');
  p('对每根杆记 eᵢ = Pᵢ − aᵢ。刚性杆长度不变，两个端点沿杆方向的速度分量必须相等。用平方长度求导，可以避免对开方与反三角函数直接求导。');
  eq(tex`0=e_i^\top\!\left(P'_i\,\dot u_i-J_{a_i}\dot x\right),\qquad
    P'_i=n_i\times(P_i-c_i)`,
    tex`G_{i,:}=\frac{e_i^\top J_{a_i}}{e_i^\top P'_i},\quad
    G=-F_u^{-1}F_x,\qquad \dot u=G\dot x`);
  p('脚板锚点雅可比有两列。第一列用俯仰轴与锚点位置叉乘。第二列要从横滚轴心量到锚点，再用已经随俯仰运动的横滚轴叉乘。分子描述脚板把杆端沿杆推了多少，分母描述曲柄每转一弧度能补回多少。');
  eq(tex`J_{a_i}=\left[\,e_y\times a_i,\quad (R_y(p)e_x)\times(a_i-R_y(p)d)\,\right]`,
    tex`G(-20^\circ,8^\circ)\simeq\begin{bmatrix}-1.48464&0.78545\\1.48191&0.85653\end{bmatrix}`);
  p('按 [俯仰, 横滚] 输入 [0.2, −0.1] rad/s，矩阵的两行分别与速度向量点乘，A 和 B 得到 [−0.37547, +0.21073] rad/s。反向从编码器估计脚踝速度时，解 G·dx = du。速度求解不能直接用转置。');
  h('拿到 A、B 编码器，怎样找回脚板角');
  p('以最近一次有效的 PR 为初值，把当前迭代点的逆解与实测电机角比较。两个角必须先放在同一连续分支。每次解 2 × 2 方程，减小步长直到残差下降。达到误差限还要验证装配方向、工作区和电机行程。');
  eq(tex`G(x_k)\Delta x=u_{\rm meas}-h(x_k),\qquad x_{k+1}=x_k+\lambda\Delta x,\quad 0<\lambda\le1`);
  p('两种奇异情况要分开看。曲柄转动几乎不能改变杆长时，Fᵤ 的对角元趋零，给定脚板速度会要求很高的电机速度。若两条约束对脚板的作用方向近乎相同，G 的最小奇异值会很小，编码器噪声和电机力矩需求都可能放大。条件数只看相对比例，部署还应同时看绝对力臂、最大与最小奇异值及转速裕度。');
  blocks(['对照通用 2-RSS-1U 奇异性推导',rss+'#L33-L91']);

  chapter('torque','为什么 50 N·m 和 30 N·m 不能一起给');
  p('忽略损失时，传动两端瞬时功率相等。关节速度可在局部自由选择，于是脚踝力矩必须是电机力矩左乘 Gᵀ。反过来给定脚踝需求，需要解转置方程。');
  eq(tex`\tau_x^\top\dot x=\tau_u^\top\dot u=\tau_u^\top G\dot x
    \quad\Longrightarrow\quad \tau_x=G^\top\tau_u`,
    tex`\mathcal T(x)=\{G(x)^\top t:\ |t_A|\le25,\ |t_B|\le25\}`);
  p('电机力矩盒子的四个顶点各乘一次 Gᵀ，就得到图里的平行四边形。点「复现超限」，再试「小负载」和「播放姿态变化」。这里的姿态可以单独改变，也能从上方机构图带入。');
  torqueLab(area,current);
  p('在 [−20°,8°]，目标 [50,30] N·m 需要电机提供约 [0.669,34.411] N·m，B 先超限。本例等比例保方向，缩为 72.65% 后，实际踝端约为 [36.33,21.80] N·m。两个轴单独请求都能满足，联合请求越界。分别截断两个电机也可以满足电机盒约束，但通常会改变踝端方向。');
  eq(tex`\lambda=\min\left(1,\min_{i:\,|t_i|>0}\frac{\tau_{i,\max}}{|t_i|}\right),\qquad
    \tau_{x,\rm out}=G^\top(\lambda t)`);
  p('若支撑相更重视某一轴，可在实际扭矩、速度和温度边界内最小化加权踝端误差。驱动与制动的范围可能不对称。上图采用对称的静态上限，功率差仅核对理想映射，无法估计电损耗。');
  h('从动能得到反射惯量，从小扰动得到增益');
  eq(tex`T_u=\tfrac12\dot u^\top I_u\dot u=\tfrac12\dot x^\top G^\top I_uG\dot x,\qquad M_{\rm ref}=G^\top I_uG`,
    tex`\ddot u=G\ddot x+\dot G\dot x,\qquad
    \tau_{x,\rm rotor}=G^\top I_u(G\ddot x+\dot G\dot x)`);
  p('第二式只描述常数电机侧惯量对应的惯性力矩。它不包含脚板、杆体、重力与接触。这里的 Iᵤ 按曲柄侧每轴 0.00360972 kg·m²。若已有减速器折算或闭环模型已经包含电机惯量，不要再给踝关节重复添加一份。');
  eq(tex`\delta u\simeq G\delta x,\quad K_x\simeq G^\top K_uG,\qquad
    K_u\simeq G^{-\top}K_xG^{-1},\quad D_u\simeq G^{-\top}D_xG^{-1}`);
  p('这些式子在小扰动、忽略预载产生的几何刚度时使用。点「站姿」，俯仰 −0.363 rad、横滚 0。若两台电机各用 14.25 N·m/rad，折回踝端约是俯仰 62.11、横滚 19.32 N·m/rad。原文串联策略两轴均为 28.5。力矩未饱和，脚感仍会改变。');
  p('希望保持训练时的踝端阻抗，又有电机力矩接口时，可以直接在 PR 做反馈，再通过当前 G 分配。只有独立电机位置 PD 时，先检查非对角项能否通过前馈补偿。若低层本来就提供目标 PR 阻抗，再做一次转换会重复补偿。');
  listing(area,'NumPy · 纯计算，假设状态与工作区检查已通过',`import numpy as np

def allocate(G, dx, tau_x, limit):
    # G 的列是 pitch、roll，行是 A、B，limit 为两个对称上限
    G, dx, tau_x, limit = [np.asarray(a, dtype=float)
                          for a in (G, dx, tau_x, limit)]
    if G.shape != (2, 2) or any(a.shape != (2,) for a in (dx, tau_x, limit)):
        raise ValueError("预期 2×2 和三组两维向量")
    if not all(np.isfinite(a).all() for a in (G, dx, tau_x, limit)) or (limit <= 0).any():
        raise ValueError("输入无效")
    du = G @ dx
    requested = np.linalg.solve(G.T, tau_x)
    factor = 1 / max(1., np.max(np.abs(requested) / limit))
    tau_u = requested * factor
    actual = G.T @ tau_u
    np.testing.assert_allclose(tau_u @ du, actual @ dx, atol=1e-10)
    return du, requested, tau_u, actual

print(allocate([[-1.48464234, .78544698], [1.48190771, .85653392]],
               [.2, -.1], [50, 30], [25, 25]))`);

  chapter('reset','MuJoCo 实验：为什么一复位，脚板就弹开');
  p('两边都从 [−20°, 8°] 开始，初速为零，电机保持相同的闭合位目标。左边只写脚板角，曲柄仍为零。右边同时写入电机角。拖到 30 ms，看求解器怎样用一段本来不该出现的运动纠正杆长。');
  if(records)replayLab(area,records);
  else p('当前无法载入回放数据。下方可运行脚本提供复位与闭环误差检查。');
  p('这是本页用 MuJoCo 4.0.1 生成的 201 帧离线回放，1 ms 步长、discrete 积分、固定小腿、无重力和接触。图中显示每一时刻两根杆的最大绝对长度误差。只写 PR 的初值相差 10.047 mm，约 30 ms 时俯仰偏移 6.53°，同步装配的一组在记录精度下保持静止。');
  h('怎样建闭环');
  p('先保留小腿到脚板的 PR 树形链，再把两条电机曲柄分别挂到小腿上。曲柄末端与脚板各有一个 site。每对站点建立一条 spatial tendon，再用等式保持参考长度。这里每条只约束距离，轴向可以承受拉和压。只建一条可变长的空间腱不会自动闭合。');
  p('MuJoCo 用参考构型定义该等式的长度基准。先检查 qpos0 的站点距离是否等于实际杆长。若用刚体杆，杆根可用两个相交铰链，另一端用 connect 使两个点重合。球铰会多出绕杆轴的转动。实体杆很轻时还应对照 diagexact 对约束惯量估计的影响。');
  h('怎样把位置和速度同时放回约束面');
  p('固定脚板和其他已知坐标，只挑闭环等式行。令 f 表示杆长残差，Jᵤ 为待补齐的速度列，Jₓ 为已给定的列。局部迭代减小位置误差，闭合后再求速度。');
  eq(tex`J_u\,\Delta u\simeq-f,\qquad J_u\,\dot u=-J_x\,\dot x,\qquad Jv=0`);
  p('在浮动基座模型里，qpos 的地址和 qvel 的列号不同。用关节名查 qposadr 和 dofadr，涉及四元数时用 mj_integratePos 做增量。还要计入移动基座的速度。不要把接触行或其他无关等式一起塞给踝部求解器。复位后同步控制目标、延迟缓存和策略历史。');
  h('控制周期和积分步长分开选');
  p('原文中脚板 PR 位置驱动配 implicitfast、4 ms 时出现明显闭环误差增长。阻尼使更新使用的有效惯量与约束求解所用惯量不一致。discrete 在两处都考虑阻尼和刚度，原文所测的这一组工况保持稳定。把执行器移到曲柄侧也改变了表现。不能据此保证其他模型在任意步长都稳定。');
  eq(tex`\widehat M=M+hD+h^2K`);
  p('原作者模型包要求 MuJoCo 3.16 或更高。若现有训练用 5 ms 物理步，可以在验证模型里先用 1 ms 积分，仍每 20 ms 更新策略。若要复现实验中的 200 Hz 外部 PD，则每 5 个积分步再更新一次外部 PD，明确这与 MuJoCo 内置位置驱动每步计算不同。固定同一组输入，扫步长和驱动位置，记录峰值杆长残差、角偏差、速度残差和求解器警告。');

  chapter('implementations','公开方案怎么选，源码从哪里读');
  h('Unitree G1 · 同一对命令槽的两种含义');
  p('在官方 SDK2 的踝摆动示例里，mode_pr 选择 PR 或 AB。先读枚举名，再看两个分支分别在写哪个槽。mode_machine 是另一个字段。下表只说明这个版本的命令示例。读回数据的定义、固件支持和允许的切换条件要分别核实。');
  table(area,[['命令模式','左腿槽 4、5','右腿槽 10、11','接口外怎样处理'],
    ['PR = 0','Pitch、Roll','Pitch、Roll','上层保持 PR。检查工作区，确认设备内部的转换'],
    ['AB = 1','B、A','B、A','先按装配标定取得两电机物理量，再按名称重排']]);
  p('例如前面求得左脚的数学向量 [A,B] 约为 [0.60617,−0.37519] rad。假设轴向和零点已经对齐，按这个示例的 AB 命令名，槽 4 对应 −0.37519，槽 5 对应 +0.60617。若标定不同，先按各自的方向、比例与零位转换，再做排列。');
  listing(area,'Python · 用不对称的数检查顺序，仅在内存中回读',`import numpy as np

names = ("A", "B")
values = dict(zip(names, (0.60617, -0.37519)))
slots = {4: "B", 5: "A"}
example = {i: values[name] for i, name in slots.items()}
assert example == {4: -0.37519, 5: 0.60617}
recovered = {name: example[i] for i, name in slots.items()}
np.testing.assert_allclose([recovered[n] for n in names], [0.60617, -0.37519])`);
  blocks(['SDK2 · 按名称查踝关节索引',unitree+'#L84-L105'],['SDK2 · 选择 mode_pr',unitree+'#L286-L287'],['SDK2 · PR 和 AB 的命令分支',unitree+'#L326-L354']);
  h('LimX · 设备做转换，还是控制器自己做');
  p('HU-D03、HU-D04 的公开文档把并联踝和并联腰一起讲。PR 路线由 SDK 处理转换，AB 路线需要应用层还原反馈、变换目标。仿真模型直接使用 AB 时，也要明确在哪一层做映射。腰部的独立 yaw 轴不应和 pitch、roll 一起塞进 2 × 2 变换。部署接口公开并不代表 SDK 内部求解器也开放了源码。');
  p('另一款 Luna HU-L04 的 MJCF 可以逐项查到球铰和 connect。先找杆体在哪个父节点下，再看两个等式闭合到哪一块脚板。它演示了怎样搭拓扑，尺寸不能用来替代 G1。');
  blocks(['LimX · 并联关节映射',limx+'doc/parallel_joint_mapping_cn.md#L36-L69'],['LimX · 两种接口与仿真',limx+'doc/parallel_joint_mapping_cn.md#L104-L118'],['HU-D04 · 行走控制器',limx+'controllers/HU_D04_01/walk_controller/walk_controller.py#L271-L309'],['Luna · 杆与球铰',luna+'#L136-L154'],['Luna · connect 约束',luna+'#L375-L398']);
  h('自己实现转换时，先对照三份代码');
  p('① feidedao 的 G1 示例可对照几何逆解和速度雅可比。逆解函数收 pitch、roll，速度计算中又能看到 roll、pitch 的列序。读变量怎样拼接比只读函数名可靠。作者在仓库说明中提醒了非官方 XML 的动力学问题，适合用来练习运动学。');
  p('② PNDbotics 示例把解析逆解和迭代正解放在一起，还提供力矩变换。这里的角序是 [roll,pitch]。想把雅可比搬到本文的 [pitch,roll]，若电机次序和正向均相同，只要在右侧乘交换矩阵 P。若电机行也交换，还要在左侧乘相应的排列矩阵。');
  eq(tex`P=\begin{bmatrix}0&1\\1&0\end{bmatrix},\qquad G_{\rm PR}=G_{\rm RP}P,\qquad
      \tau_{\rm PR}=P^\top\tau_{\rm RP}`);
  p('③ PPML 的 2-RSS-1U 推导适合迁移到并联颈。两条驱动支链各含一个转动副与两个球副，中央万向副约束平台。把两条支链的几何、轴线与行程换成目标机构的参数，重新做零位、奇异性和碰撞检查。若平台多出一个独立平移自由度，两个杆长方程无法单独确定全部姿态。');
  blocks(['G1 社区实现 · 逆解与雅可比',community+'2_g1_ankle/parallelJoint_g1.py#L91-L264'],['对照速度向量的排列',community+'2_g1_ankle/parallelJoint_g1.py#L425-L468'],['PNDbotics · 正逆解',pnd+'#L119-L264'],['PNDbotics · 力矩方向',pnd+'#L353-L370'],['2-RSS-1U · 闭合与奇异性',rss+'#L33-L91']);
  p('上面的链接固定到具体提交，便于按行号查对。复用代码前分别核对项目许可证、模型和网格条款。没有明确授权的实现只作阅读参考。');

  chapter('code','在本地用 MuJoCo 复算');
  p('先看 xml() 怎样放置四个铰链、四个站点和两条等式，再看 rows() 如何提取约束，最后在 assemble() 里跟一轮位置和速度求解。脚本只需下方一个文件。它会在内存里编译模型，也可以把 MJCF 单独保存。');
  listing(area,'在保存 ankle_loop.py 的目录运行',`python3 -m pip install "mujoco==4.0.1" numpy
python3 ankle_loop.py --pitch -20 --roll 8 --xml ankle.xml
python3 ankle_loop.py --pitch -20 --roll 8 --json`);
  p('命令行例子给脚板非零初速 [0.2,−0.1] rad/s，用来检查速度装配。复位前后最大杆长误差从约 10.047 mm 降到接近零，随后保持电机角目标 200 ms，误差峰值约 0.0022 mm。上面的对照动画初速为零，复现动画请用 make_ankle_replay.py。');
  const py=link('查看完整示例 ankle_loop.py','examples/ankle_loop.py?v=ank1');
  py.download='ankle_loop.py';area.append(py);
  h('怎样发现解析式和模型里的坐标不一致');
  p('网页用圆与球相交直接求角。Python 从 MuJoCo 的杆长等式和速度雅可比独立求解。在 2,511 个整度姿态上，双方接受 2,115 个、拒绝 396 个。对接受点逐一比电机角、G 和复位前误差。网格一致只能检出两份实现间的差异，不能发现两边共用的几何数据有误。');
  listing(area,'在网站仓库根目录运行 · Node.js 22.7+、Python 3.10+ 和上述依赖',`node --test tests/ankle-math.mjs
python3 tests/test_ankle_loop.py
python3 tests/ankle-cross.py
python3 tests/make_ankle_replay.py`);
  const site='https://github.com/luckyeven/luckyeven.github.io/blob/main/';
  blocks(['解析解与正解',site+'docs/ankle-math.js'],['运动学单元测试',site+'tests/ankle-math.mjs'],['MuJoCo 复位测试',site+'tests/test_ankle_loop.py'],['跨语言逐点核对',site+'tests/ankle-cross.py'],['生成回放数据',site+'tests/make_ankle_replay.py']);
  p('本文根据 Kevin Zakka、Qiayuan Liao 的 Closing the loop 另写中文推导、算例与交互图。原文文字和图示按 CC BY 4.0 许可。几何数值对照 Sendell 公开转录，教学模型使用独立构造的简化形体、质量和增益，未分发 G1 网格。建议在自己的机构上用 CAD 和标定数据做独立复核。');
  blocks(['原文及署名',article],['CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'],['几何数据与版本',sources]);

  chapter('quiz','部署前的四个判断');
  selfTest(area,[
    ['左右踝的动作共四维，驱动也收四维，能直接复制吗？',['能，维数相等','先查 PR 或 AB、轴向、顺序和零位','只要把角度改成弧度'],1,'还要分别核对状态和命令。策略索引与协议槽号可以完全不同。'],
    ['俯仰 30°、横滚 0° 已通过六个止挡面，下一步呢？',['检查两根杆的解、转角和奇异性','可以直接下发','只看俯仰轴速度'],0,'本例的 B 需要约 47.20°。投影到同一个止挡多边形不能解决电机越界。'],
    ['已知电机速度等于 G 乘脚踝速度。给定脚踝力矩，怎样求电机力矩？',['直接乘 G','直接乘 G 的转置','解 Gᵀ τᵤ = τₓ'],2,'从瞬时功率相等推出转置关系。分配后还要检查电机饱和，再回算踝端力矩。'],
    ['复位后杆长残差接近零，但脚板仍被猛推，先查什么？',['只调大 PD','查 Jv、目标角、延迟队列和历史帧','加大时间步'],1,'装配位置只是第一步。初始速度必须相容，控制目标、历史动作也不能残留上一回合的值。']
  ]);
}
