import {gains,groups,scale} from './pd-math.js?v=step2';
import {loadLab} from './pd-load.js?v=step2';
import {gearLab,responseLab,actionLab} from './pd-labs.js?v=step2';
import {mountTransfer} from './pd-transfer.js?v=edit1';

const paper='https://arxiv.org/html/2508.08241v4';
const src='https://github.com/HybridRobotics/whole_body_tracking/blob/9db915838b17785c6fec90c91fe80b95b147e1bd/source/whole_body_tracking/whole_body_tracking/';
const cfg=src+'robots/g1.py';
const tex=String.raw;
export function renderPD({section,link,el,meta}){
  let s;
  const chapter=(id,title)=>{s=section(id,title);s.classList.add('pd-section');};
  const p=(...texts)=>{for(const t of texts)s.append(el('p',t));};
  const h=title=>s.append(el('h3',title));
  const note=txt=>s.append(el('p',txt,'callout'));
  function equation(raw,strong=false,parent=s){
    const n=el('div',raw,'math-display'+(strong?' pd-answer':''));
    n.dataset.tex=raw;parent.append(n);
  }
  function cards(...labels){
    const row=el('div',undefined,'related-cards');
    for(const [title,url] of labels)row.append(link(title,url));
    s.append(row);
  }
  function detail(title,text){
    const d=el('details');
    d.append(el('summary',title),el('p',text));s.append(d);
  }
  meta.append(link('调增益看动画','#lab'),link('过阻尼与负载','#choice'),link('G1 参数表','#g1'),link('论文与配置','#sources'));
  chapter('lab','关节从 0° 转到 20°');
  p('先固定 10 Hz，依次点「欠阻尼 0.35」「临界 1」「过阻尼 2」。蓝线跟随当前参数，绿虚线始终按同一自然频率下的临界阻尼计算。拖动曲线，可停在任一时刻看关节角度和力矩。');
  responseLab(s);
  p('首次到 18° 表示完成了 90% 的行程。欠阻尼时关节可能很早就经过 18°，随后超过目标再折返。要比较停稳的快慢，还要看曲线最后一次离开允许误差带的时刻。');
  cards(['从角度到角速度与角加速度','derive.html#velocity'],['写出单轴 PD 方程','derive.html#pd'],['由特征根画出阶跃曲线','derive.html#response']);
  h('两种调法，四个量');
  p('「频率与阻尼」适合先定动作快慢和超调程度。「Kp 与 Kd」适合读已有配置。给定转动惯量 J，只需要输入一对数，另一对就能算出来。');
  equation(tex`K_p=J(2\pi f_n)^2,\qquad K_d=2\zeta J(2\pi f_n)`,true);
  equation(tex`f_n=\frac{1}{2\pi}\sqrt{\frac{K_p}{J}},\qquad \zeta=\frac{K_d}{2\sqrt{JK_p}}`);
  p('试着重置后切到「Kp 与 Kd」，只把 Kd 从 6.3088 改到 3.1544。自然频率仍是 10 Hz，阻尼比从 2 降到约 1。起步瞬间角速度为零，两次的力矩相同。区别出现在关节动起来之后，较小的 Kd 让它更快接近目标。');
  detail('动画的计算范围','单轴从静止起步，目标速度单独设为零，播放速度为真实时间的 0.1 倍。使用连续方程的解析解，忽略重力、摩擦、限幅和延迟。G1 预设只计驱动折算惯量。手填 J 时按给定的总惯量计算。');

  chapter('choice','BeyondMimic 选用过阻尼的原因');
  p('把电机装到膝盖上，输出轴还要带动小腿和脚。下游连杆绕关节轴的惯量会随姿态变化。BeyondMimic 只用电机和减速器折算到关节侧的惯量估算增益，把设计阻尼比设为 2，给未计入的负载留出余量。');
  h('空载时要付出的代价');
  p('在上面的理想单轴里，10 Hz、ζ = 1 时约 62 ms 到达 18°。把 ζ 提到 2 后约需 141 ms。两者从静止起步都不会冲过 20°，但后者在运动中施加了更大的制动力矩，靠近目标时有一段明显的慢收尾。');
  detail('过阻尼的慢收尾','过阻尼有一快一慢两个衰减过程。ζ = 2 时，慢项的衰减速率为 (2 − √3)ωₙ，约为 0.268ωₙ。10 Hz 下，慢项每约 59 ms 才衰减到原来的 1/e。继续增大 Kd 会把这段尾巴拖得更长。');
  h('同一组增益装上小腿之后');
  p('下面两套控制器的 Kp 都是 99.10 N·m/rad。蓝虚线用 Kd ≈ 3.1544，绿实线用 Kd ≈ 6.3088。调节总惯量时，两个控制器都保持各自的增益。');
  loadLab(s);
  p('选「4 倍惯量」。原本临界的蓝线变成欠阻尼，超调约 16.3%。绿线刚好变成临界阻尼。再选「G1 左膝」，两条线都会越过目标，程度相差很大。');
  h('从惯量算出这段余量');
  p('记计算增益用的驱动惯量为 Jₐ，下游连杆惯量为 Jₗ。固定其余关节，暂时忽略地面接触。实际转动惯量变为两者之和，增益仍按 Jₐ 设定。');
  equation(tex`m=\frac{J_a+J_l}{J_a},\qquad f_{\rm eff}=\frac{f_n}{\sqrt m},\qquad \zeta_{\rm eff}=\frac{\zeta}{\sqrt m}`);
  p('总惯量增至 4 倍时，临界阻尼系数随惯量的平方根增至 2 倍。Kd 没变，实际阻尼比就减半。设计 ζ = 2 时，这个单轴模型在 m = 4 处跨过临界点。');
  note('论文表 S4 的 G1 左膝取 Jₐ ≈ 0.02510、Jₗ ≈ 0.1115 kg·m²。总惯量约为驱动惯量的 5.44 倍，10 Hz 降到约 4.29 Hz。设计 ζ = 1 和 2 时，有效阻尼比分别约为 0.43 和 0.86，对应的理论超调约为 22.5% 和 0.53%。这些数值来自单轴推算，实机还受姿态、支撑和相邻关节运动影响。');
  h('频率与阻尼比分别决定什么');
  p('固定 J 和阻尼比，把 10 Hz 调到 20 Hz，Kp 会增至 4 倍，Kd 增至 2 倍。理想响应的时间缩短一半，超调百分比不变。但 20° 阶跃的起步力矩会从约 34.6 增至 138.4 N·m，已接近这组关节 139 N·m 的仿真上限。');
  p('论文补充材料 S2 比较了 5、10、25 Hz 三种设计自然频率及 ASAP 增益。10 Hz 的全局跟踪表现最好。25 Hz 的局部姿态误差略低，但实机出现了高频振荡和明显的减速箱噪声。这个对比用来选频率，不能据此推断所有机器人都适合 ζ = 2。');
  detail('论文中的两处 25 Hz','S2 用 25 Hz 计算一组较高的 Kp、Kd。S4 在扩散控制实验中把跟踪策略更新率从 50 Hz 降到 25 Hz，给扩散推理留出时间。前一个量决定关节增益，后一个量决定两次策略动作相隔 40 ms。');
  detail('阻尼继续增大的影响','速度测量带有噪声时，同样的速度误差乘上更大的 Kd，会产生更大的力矩波动。反馈有延迟时，控制器还可能在关节已经换向后继续使用旧速度。可在教学机器人物理实验室固定 Kp，分别对比 0 ms 与 40 ms 的延迟。');
  cards(['回到增益动画','#lab'],['教学机器人左膝 · 延迟与限幅','physics.html?joint=left_knee_pitch'],['论文中的惯量与阻尼选择',paper+'#Sx5.SSx1.SSSx5'],['表 S4 · 下游惯量',paper+'#Sx5.T4']);

  chapter('torque','从位置误差到关节力矩');
  h('位置误差与速度误差');
  p('Kp 衡量偏离目标 1 rad 时的回正力矩，Kd 衡量速度相差 1 rad/s 时的反馈力矩。把它们拆开看，就能解释动画里的两根力矩条为什么有时方向相反。');
  p('记实际角度为 q，目标角度为 q*。按线性扭簧的关系，回正力矩与角度误差成正比。定义误差为目标角减实际角，正增益 Kp 就能保证力矩指向目标。');
  equation(tex`e=q^\star-q,\qquad \tau_P=K_p e`);
  p('关节经过目标位置时，P 项为零，关节仍可能因惯性继续转动。D 项根据速度误差施加力矩。目标速度为零时，D 项始终与运动方向相反。');
  equation(tex`\tau_D=K_d(v_{\rm cmd}-\dot q),\qquad v_{\rm cmd}=0\ \Rightarrow\ \tau_D=-K_d\dot q`);
  p('这里把速度指令 v_cmd 单独给成零。如果直接把 20° 的位置阶跃跨一个 5 ms 物理步做差分，就会得到约 69.8 rad/s 的指令速度。乘膝轴 Kd 后会多出约 440 N·m 的瞬时请求，已经超出仿真上限。动画没有使用这种差分。');
  h('阻尼对机械能的影响');
  equation(tex`P_D=\tau_D\dot q=-K_d\dot q^2\le 0`);
  p('力矩乘角速度是机械功率。无论往哪边转，速度的平方都非负，正阻尼消耗系统机械能。关节恰好停下时，D 项也为零，所以它无法单独抵消静止时的重力矩。');
  h('闭环误差方程');
  p('把当前转轴和负载暂时等效成恒定惯量 J。假设只剩控制力矩，按净力矩等于惯量乘角加速度，代入刚才的两项。');
  equation(tex`J\ddot q=K_p(q^\star-q)-K_d\dot q`);
  p('取阶跃后的保持阶段，ė = −q̇，ë = −q̈。于是 −Jë = Kp e + Kd ė。把三项移到同侧，再同除以 J。');
  equation(tex`\ddot e+\frac{K_d}{J}\dot e+\frac{K_p}{J}e=0`,true);
  note('先做一遍单位检查。角度用 rad，速度用 rad/s，力矩用 N·m。所以 Kp 用 N·m/rad，Kd 用 N·m·s/rad。动画上的 20° 先乘 π/180，得到 0.3491 rad。以膝关节为例，起步的力矩约为 34.59 N·m。');

  chapter('armature','减速比与折算惯量');
  p('折算到关节侧时，每个旋转件的惯量都乘它相对关节转速的比值平方。实际算两级减速器时，关键是看每个旋转件后面还剩几级传动。');
  cards(['为什么折算惯量要乘速比平方','derive.html#gear'],['转子与负载双向换算','read.html?course=motor-sizing#inertia']);
  h('G1 膝关节的两级传动');
  p('三个表盘依次表示转子、第一级输出轴和关节轴。转子需经过两级减速，第一级输出只经过第二级，末级输出与关节同速。各部分分别按对应的速比折算，再相加。');
  gearLab(s);
  equation(tex`J_{\rm arm}=J_r(g_1g_2)^2+J_1g_2^2+J_2`);
  p('论文表 S3 中，7520-22.5 的两级减速比分别是 4.5 和 5。转子和两级传动件的惯量依次为 4.89×10⁻⁵、1.09×10⁻⁵、7.38×10⁻⁵ kg·m²。');
  equation(tex`\begin{aligned}
    J_{\rm arm}&=4.89\cdot10^{-5}\cdot22.5^2\\
    &\quad+1.09\cdot10^{-5}\cdot5^2\\
    &\quad+7.38\cdot10^{-5}\\
    &=0.025101925\ \mathrm{kg\,m^2}
  \end{aligned}`);
  p('这就是配置里 ARMATURE_7520_22 的来源。若仿真器已经给的是折算后的 armature，就直接取它。再乘一次减速比平方会重复计算。URDF 中单个连杆的 iyy 还取决于质心位置和坐标方向，不能拿来直接替代它。');
  detail('为什么 5020 的手算值与代码末几位不同','表 S3 的 5020-16 行给出级比 3.56 和 4.5。直接相乘得 16.02，代入上式会算出 0.003618627 kg·m²。若用型号中的总速比 16 计算转子项，第二级仍用 4.5，就得到代码里的 0.003609725 kg·m²。这两个结果相差约 0.25%。表中显示位数有限，复现实验时这里按配置文件取值。');
  cards(['原论文 · 表 S3',paper+'#Sx5.T3'],['原配置 · 惯量常数',cfg+'#L7-L23']);

  chapter('match','从二阶方程推导两个增益');
  h('无阻尼振荡与位置增益');
  p('令 Kd = 0。对初始角速度为零的关节，用余弦表示自由振荡，A 是初始偏差，ωₙ 是无阻尼自然角频率。对它求两次导数，每求一次都会带出一个 ωₙ。');
  equation(tex`e=A\cos(\omega_n t),\qquad\ddot e=-\omega_n^2 e`);
  p('对照无阻尼误差方程可得 Kp/J = ωₙ²。惯量不变时，频率加倍需要四倍的刚度。');
  equation(tex`\omega_n=2\pi f_n,\qquad K_p=J\omega_n^2`,true);
  p('频率 fₙ 表示每秒的周期数，每个周期的相位变化是 2π 弧度，所以要先乘 2π。若把 10 直接当成 10 rad/s，Kp 就只有正确值的约 1/39.48，Kd 只有约 1/6.28。');
  h('临界阻尼与速度增益');
  p('单轴误差方程的特征多项式是 Js² + Kd s + Kp。要找临界阻尼，只需找两个根重合时的 Kd。以膝轴的 J 和 Kp 为例，判别式为零时 Kd² = 4 × 0.025101925 × 99.09843 ≈ 9.9502。取正根得 3.1544 N·m·s/rad。');
  cards(['从指数试解、配方到二次方程的根','derive.html#roots']);
  equation(tex`K_{d,\rm crit}=2\sqrt{JK_p}=2J\omega_n`);
  p('阻尼比 ζ 就是实际阻尼与临界阻尼的比值。因此 Kd 里出现的 2 来自二次方程的判别式，和电机有几台无关。频率加倍时，临界阻尼只加倍。');
  equation(tex`\zeta=\frac{K_d}{K_{d,\rm crit}}\quad\Rightarrow\quad K_d=2\zeta J\omega_n`,true);
  h('增益与惯量同比变化时的响应');
  equation(tex`\ddot e+2\zeta\omega_n\dot e+\omega_n^2 e=0`);
  p('在这个理想模型里，同时把惯量、Kp、Kd 放大相同倍数，惯量会约掉。相同的 ζ 和 ωₙ 给出相同的角度响应。这也是可以先统一设定响应目标，再逐轴算增益的原因。');
  detail('自然频率、振荡频率与带宽','10 Hz 是设计时的无阻尼自然频率。欠阻尼时能看到的振荡频率为 fₙ√(1−ζ²)，过阻尼时根本没有周期性振荡。这个数也不能直接当成闭环带宽或策略刷新率。');
  detail('保持 Kd 不变，将 Kp 增至四倍','惯量不变时，ωₙ 变成两倍，而临界阻尼也变成两倍。实际 Kd 没变，阻尼比就减半。计算器中的两组参数 10 Hz、ζ = 2 与 20 Hz、ζ = 1 对应相同的 Kd。');

  const peaks=el('details');
  peaks.append(el('summary','复算 10 Hz、ζ = 0.35 时的首峰和超调量'));
  peaks.append(link('先看阶跃误差如何随时间变化','derive.html#response'));
  peaks.append(el('p','从静止起步，第一次到达峰值时角速度又回到零，正弦的相位是 π。此时余弦变为 −1，归一化误差只剩一个带负号的指数项。'));
  equation(tex`\omega_d=20\pi\sqrt{1-0.35^2}\approx58.86\ \mathrm{rad/s}`,false,peaks);
  equation(tex`t_p=\frac{\pi}{\omega_d}\approx0.0534\ \mathrm s,\qquad M_p=\exp(-0.35\cdot20\pi t_p)\approx0.309`,false,peaks);
  peaks.append(el('p','首峰约在 53 ms，超调约 30.9%。于是角度达到 20° × 1.309 ≈ 26.2°。临界和过阻尼的静止阶跃没有这样的峰。'));
  s.append(peaks);

  chapter('g1','G1 膝关节算例与源码对照');
  p('从配置取 J = 0.025101925 kg·m²、fₙ = 10 Hz、ζ = 2。中途保留精度，到最后再四舍五入。');
  equation(tex`\begin{aligned}
   \omega_n&=2\pi\cdot10\approx62.83185\\
   K_p&=0.025101925\cdot(20\pi)^2\\
      &\approx99.09843\ \mathrm{N\,m/rad}\\
   K_d&=2\cdot2\cdot0.025101925\cdot20\pi\\
      &\approx6.30880\ \mathrm{N\,m\,s/rad}
  \end{aligned}`,true);
  p('在 g1.py 中，armature 是附加到关节侧的惯量，stiffness 对应 Kp，damping 对应 Kd。配置文件按驱动型号计算常数，再用正则表达式匹配关节名。');
  const table=el('table'),thead=el('thead'),tr=el('tr'),body=el('tbody');
  for(const name of ['G1 关节','配置组','J','Kp','Kd','上限','α'])tr.append(el('th',name));
  thead.append(tr);table.append(thead,body);
  for(const {name,model,J,effort} of groups){
    const {kp,kd}=gains(J),row=el('tr');
    for(const text of [name,model,J.toFixed(9),kp.toFixed(4),kd.toFixed(4),String(effort),scale(effort,kp).toFixed(5)])row.append(el('td',text));
    body.append(row);
  }
  const wrap=el('div',undefined,'pd-scroll');wrap.tabIndex=0;
  wrap.setAttribute('role','region');wrap.setAttribute('aria-label','G1 关节参数，可横向查看');wrap.append(table);s.append(wrap);
  p('J 的单位为 kg·m²，Kp 用 N·m/rad，Kd 用 N·m·s/rad。上限取 effort_limit_sim，单位 N·m。α 是单位策略动作对应的角度偏移，单位 rad。所有行固定使用原配置，独立于上面的滑块。');
  p('踝和腰的俯仰、横滚由两台电机通过空间连杆驱动。论文在标称姿态把支路近似为 1∶1，配置便把 5020 的惯量、刚度和阻尼各乘二。若两条支路速度比随姿态变化，就要分别按各自速度比的平方折算，还要考虑轴间耦合。');
  h('Python 复算');
  const code=el('pre',`from math import pi

def pd_from_armature(J, f_hz, zeta, effort_limit):
    omega = 2 * pi * f_hz
    kp = J * omega**2
    kd = 2 * zeta * J * omega
    action_scale = 0.25 * effort_limit / kp
    return kp, kd, action_scale

# G1 膝轴，J 已折算到关节侧
kp, kd, alpha = pd_from_armature(0.025101925, 10, 2, 139)
print(f"{kp:.5f} {kd:.5f} {alpha:.6f}")
# 99.09843 6.30880 0.350661`);
  code.setAttribute('aria-label','复算增益和动作尺度 · Python');s.append(code);
  p('原项目使用 Isaac Lab 隐式执行器。标准训练环境每个物理步为 0.005 s，每 4 步接收一次新策略动作，对应物理步频 200 Hz、策略更新 50 Hz。这里用连续模型分析趋势，没有复现求解器的离散约束。');
  cards(['G1 关节分组与增益',cfg+'#L62-L181'],['物理步和策略更新',src+'tasks/tracking/tracking_env_cfg.py#L312-L316']);

  chapter('action','动作缩放与力矩上限');
  p('策略给出无量纲动作 a。将它乘一个角度尺度 α，再加上默认关节角 q₀，就得到送入位置控制器的中间指令。默认角提供参考姿态，α 决定单位动作偏离多少弧度。');
  equation(tex`q^\star=q_0+\alpha a,\qquad\alpha=\frac{0.25\,\tau_{\max}}{K_p}`,true);
  p('从默认位静止起步时，D 项为零，所以增益越大，相同角度偏移就会产生越大力矩。作者希望 a = 1 时，初始 P 项占该轴力矩上限的四分之一。用这个目标除以 Kp，刚好把力矩换回角度。系数 0.25 是项目的设计选择。');
  equation(tex`\begin{aligned}
  \tau&=K_p(q_0+\alpha a-q)-K_d\dot q\\
  &=K_p(q_0-q)+0.25\,\tau_{\max}a-K_d\dot q
  \end{aligned}`);
  p('G1 膝的默认角是 0.669 rad，仿真力矩上限是 139 N·m。a = 1 时，偏移约 0.35066 rad，目标约 1.01966 rad。保持位置不变，速度提高到 6 rad/s 后，D 项约为 −37.85 N·m，超过 P 项的 34.75 N·m，合力矩随之反向。');
  actionLab(s);
  note('25% 只描述指定起始条件下单位动作的贡献。论文把位置设定值当作生成力矩的中间变量，未按运动学限位裁剪这个中间量。实际轴角、驱动限流、速度及机械保护仍须分别处理。');
  cards(['动作尺度的源码',cfg+'#L184-L195'],['G1 训练中应用该尺度',src+'tasks/tracking/config/g1/flat_env_cfg.py#L10-L16'],['动作缩放与 PD','read.html?course=policy-io#output']);

  chapter('transfer','教学机器人左膝的带载响应');
  mountTransfer(s);
  h('驱动惯量、连杆惯量与允许力矩');
  p('驱动折算惯量来自转子和传动数据，连杆惯量来自质量分布，允许力矩来自驱动及工况。缺少第一项时，单靠 URDF 的 effort、velocity 或连杆惯量无法唯一反推原方法所需的 Kp、Kd。');
  p('阻尼也要分清来源。URDF 的被动关节阻尼和控制器速度反馈都可能影响运动，只把同一个 Kd 同时填到两个地方会重复施加阻尼。');
  detail('教学机器人实机增益的标定条件','0.025 kg·m² 是演示假设。G1 的 0.025101925 kg·m² 也只适用于对应配置。教学机器人的增益需要根据自身传动参数、采样周期和驱动器单位标定，并结合摩擦、时延、限幅和接触工况做台架验证。');
  cards(['执行器参数辨识','read.html?course=actuator-sysid'],['力矩限幅与延迟','read.html?course=twin#lab'],['查看教学机器人左膝','xuandun.html?joint=left_knee_pitch']);

  chapter('sources','论文与代码出处');
  p('公式、表格和参数采用 BeyondMimic 第四版及配套 G1 配置。单轴阶跃动画、负载对照和复算代码为本站教学示例。');
  const list=el('ul',undefined,'source-list');
  for(const [name,url] of [
    ['BeyondMimic · 论文与补充材料',paper],
    ['补充材料 S1 · 惯量、阻抗与动作尺度',paper+'#Sx5.SSx1.SSSx5'],
    ['表 S3、S4 · 两级驱动与关节惯量',paper+'#Sx5.T3'],
    ['补充材料 S2 · 低增益与高增益对照',paper+'#Sx5.SSx2.SSSx2'],
    ['官方 whole_body_tracking · robots/g1.py · 9db9158',cfg],
    ['本站解读 · BeyondMimic 论文','read.html?paper=2508.08241'],
    ['本站导读 · whole_body_tracking','read.html?repo=HybridRobotics%2Fwhole_body_tracking']
  ]){
    const li=el('li');li.append(link(name,url));list.append(li);
  }
  s.append(list);
}
