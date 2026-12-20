import {gains,groups,scale} from './pd-math.js';
import {gearLab,responseLab,actionLab} from './pd-labs.js';
import {mountTransfer} from './pd-transfer.js';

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
  function question(prompt,answer){
    const d=el('details');
    d.append(el('summary',prompt),el('p',answer));s.append(d);
  }
  meta.append(link('计算器与慢放','#lab'),link('G1 手算与代码','#g1'),link('原论文与配置','#sources'));
  chapter('lab','先试一下，让关节多弯 20°');
  p('Kp 决定偏离目标一弧度时，控制器给多大的回正力矩。Kd 决定转速每增加一弧度每秒，控制器给多大的制动力矩。BeyondMimic 先选响应的快慢和阻尼，再用关节侧折算惯量 J 算这两个数。');
  equation(tex`\boxed{K_p=J\omega_n^2}\qquad\boxed{K_d=2\zeta J\omega_n}`,true);
  p('先按「播放」，观察 P 和 D 各自在哪一刻最大。再点「欠阻尼 0.35」，看关节冲过虚线时，哪一项先变号。蓝色杆表示一个理想转轴，角度从起始姿态算起。');
  responseLab(s);
  p('慢放速度为真实时间的 1/10。这里先让整根轴的惯量等于驱动折算惯量，忽略重力、摩擦、限幅和延迟。选不同关节时，增益跟着惯量一起变，角度曲线可以完全重合，所需力矩却相差很大。最后的玄盾实验会打破这个假设。');
  cards(['跳到带小腿的对照','#transfer'],['查 G1 全身各组的数值','#g1']);

  chapter('torque','从位置误差到关节力矩');
  h('为什么 P 乘角度差，D 乘速度差？');
  p('用 q 表示当前关节角，q* 表示控制器收到的目标角。希望关节落后时向前追，超过时往回拉。把误差定义为目标减实际，再乘一个正数，就能让力矩随偏离量改变方向和大小。这是线性扭簧的关系。');
  equation(tex`e=q^\star-q,\qquad \tau_P=K_p e`);
  p('只用 P，关节到达目标时，虽然误差为零，却可能还在高速转动。它会靠惯性冲过去。D 项根据相对转速施力。目标速度取零时，只要关节还在转，D 项就会反着推。');
  equation(tex`\tau_D=K_d(\dot q^\star-\dot q)=-K_d\dot q`);
  p('一个点代表对时间求导，两个点代表角加速度。这里从静止开始，位置指令跳到新值后保持，目标速度单独给零。这样不会对跳变的位置指令做差分。若控制器另有速度前馈，要保留目标速度项。');
  h('D 项为什么能消除振荡？');
  equation(tex`P_D=\tau_D\dot q=-K_d\dot q^2\le 0`);
  p('力矩乘角速度是机械功率。无论往哪边转，速度的平方都非负，正阻尼消耗系统机械能。关节恰好停下时，D 项也为零，所以它无法单独抵消静止时的重力矩。');
  h('把控制器接到关节上');
  p('把当前转轴和负载暂时等效成一个恒定的转动惯量 J。旋转运动中，净力矩等于惯量乘角加速度。假设只剩控制力矩，代入刚才的两项。');
  equation(tex`J\ddot q=K_p(q^\star-q)-K_d\dot q`);
  p('目标保持不动时，误差变化率和实际速度符号相反，误差的二阶导数同理。把 q 换成 e，所有项移到等号同一侧，就得到误差如何消失的方程。');
  equation(tex`\ddot e+\frac{K_d}{J}\dot e+\frac{K_p}{J}e=0`,true);
  note('先做一遍单位检查。角度用 rad，速度用 rad/s，力矩用 N·m。所以 Kp 用 N·m/rad，Kd 用 N·m·s/rad。动画上的 20° 先乘 π/180，得到 0.3491 rad。以膝关节为例，起步的力矩约为 34.59 N·m。');

  chapter('armature','为什么减速比要平方？');
  p('如果输出轴转一圈，电机转了 N 圈，那电机角速度就是关节角速度的 N 倍。把转子储存的动能，等效写成关节轴上一个更大的惯量，两个表达式必须相等。');
  equation(tex`\tfrac12 J_r(N\dot q)^2=\tfrac12 J_{\rm ref}\dot q^2`);
  equation(tex`J_{\rm ref}=N^2J_r`,true);
  p('平方来自角速度在动能里出现了两次。假如减速比翻倍，同样的输出轴转速就要求转子转得快一倍，动能变成四倍。这里的 N 定义为电机转速除以关节转速。');
  h('G1 膝关节的两级传动');
  p('看三个表盘。转子经过两级才到输出端，第一级的输出只剩最后一级，最后一级输出本来就与关节同速。先把每一项都折算到同一根轴上，再把动能相加。');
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
  cards(['原论文 · 表 S3',paper+'#Sx5.T3'],['原配置 · 惯量常数',cfg+'#L7-L23'],['电机与减速器选型','read.html?course=motor-sizing#inertia']);

  chapter('match','从二阶方程推导两个增益');
  h('第一步，先去掉阻尼');
  p('想象关节像扭簧一样来回摆。用余弦表示自由振荡，A 是初始偏差，ωₙ 是无阻尼自然角频率。对它求两次导数，每求一次都会带出一个 ωₙ。');
  equation(tex`e=A\cos(\omega_n t),\qquad\ddot e=-\omega_n^2 e`);
  p('和 Kd 为零的误差方程对照，只有 Kp/J 等于 ωₙ² 才能得到这个运动。这就解释了频率加倍时，为什么刚度需要变成四倍。');
  equation(tex`\omega_n=2\pi f_n,\qquad K_p=J\omega_n^2`,true);
  p('每秒 fₙ 圈是 Hz，每圈有 2π 弧度，所以要先乘 2π。若把 10 直接当成 10 rad/s，Kp 就只有正确值的约 1/39.48，Kd 只有约 1/6.28。');
  h('第二步，找出刚好不振荡的阻尼');
  p('对常系数方程试一个指数解。指数函数每求一次导数只多乘一个 s，原来的微分方程就变成了关于 s 的二次方程。');
  equation(tex`e=e_0\exp(st)\quad\Rightarrow\quad Js^2+K_ds+K_p=0`);
  equation(tex`s_{1,2}=\frac{-K_d\pm\sqrt{K_d^2-4JK_p}}{2J}`);
  p('根号里的数小于零时，两个根带有虚部，误差一边衰减一边振荡。等于零时，两个实根重合，恰好处于振荡与不振荡的分界。把判别式设为零，取正根，得到临界阻尼。');
  equation(tex`K_{d,\rm crit}=2\sqrt{JK_p}=2J\omega_n`);
  p('阻尼比 ζ 就是实际阻尼与临界阻尼的比值。因此 Kd 里出现的 2 来自二次方程的判别式，和电机有几台无关。频率加倍时，临界阻尼只加倍。');
  equation(tex`\zeta=\frac{K_d}{K_{d,\rm crit}}\quad\Rightarrow\quad K_d=2\zeta J\omega_n`,true);
  h('第三步，代回去看每个量控制了什么');
  equation(tex`\ddot e+2\zeta\omega_n\dot e+\omega_n^2 e=0`);
  p('在这个理想模型里，同时把惯量、Kp、Kd 放大相同倍数，惯量会约掉。相同的 ζ 和 ωₙ 给出相同的角度响应。这也是可以先统一设定响应目标，再逐轴算增益的原因。');
  question('为什么加了阻尼还可以叫 10 Hz？','10 Hz 是设计时的无阻尼自然频率。欠阻尼时能看到的振荡频率为 fₙ√(1−ζ²)，过阻尼时根本没有周期性振荡。这个数也不能直接当成闭环带宽或策略刷新率。');
  question('如果只把 Kp 加到四倍，保留 Kd，会怎样？','惯量不变时，ωₙ 变成两倍，而临界阻尼也变成两倍。实际 Kd 没变，阻尼比就减半。可以回到上面的实验，把 10 Hz、ζ = 2 改成 20 Hz、ζ = 1，看 Kd 一列。');

  const peaks=el('details');
  peaks.append(el('summary','如何从方程算出动画里的首峰和超调量？'));
  peaks.append(el('p','把阶跃幅度记为 Δq，初始速度为零。欠阻尼时，二次方程的根有一个决定衰减的实部，另一个虚部决定摆动的角频率。'));
  equation(tex`s_{1,2}=-\zeta\omega_n\pm i\omega_d`,false,peaks);
  equation(tex`\omega_d=\omega_n\sqrt{1-\zeta^2}`,false,peaks);
  peaks.append(el('p','把这对根对应的指数解合并成实数形式。用初始误差 Δq 和初始速度 0 确定余弦、正弦前的系数，得到归一化误差。'));
  equation(tex`\frac{e(t)}{\Delta q}=e^{-\zeta\omega_n t}\left(\cos\omega_dt+\frac{\zeta\omega_n}{\omega_d}\sin\omega_dt\right)`,false,peaks);
  peaks.append(el('p','求导后余弦项相消，速度随正弦项变化。第一次回到零速度时，正弦的相位是 π，余弦变为 −1。此时误差为负，绝对值与目标幅度之比就是超调量。'));
  equation(tex`t_p=\frac{\pi}{\omega_d},\qquad M_p=\exp\!\left(\frac{-\pi\zeta}{\sqrt{1-\zeta^2}}\right)`,false,peaks);
  peaks.append(el('p','选 10 Hz 和 ζ = 0.35，首峰约在 53 ms，超调约 30.9%。于是角度达到 20° × 1.309 ≈ 26.2°。临界和过阻尼的静止阶跃没有这样的峰。'));
  s.append(peaks);

  chapter('choice','为什么论文选 10 Hz 和阻尼比 2？');
  p('这两个数是作者在 G1 上的设计选择。论文补充实验比较了 5、10、25 Hz。10 Hz 的全局跟踪表现最好。25 Hz 的局部姿态误差略低，但作者观察到明显的高频振荡和减速箱噪声。');
  h('只算驱动，容易低估关节真正带动的惯量');
  p('计算增益时用的是 Jₐ，也就是刚算出的 armature。装上连杆后，若暂时固定其余关节并忽略接触，实际要带动的惯量还要加上下游部分 Jₗ。仍使用原来的增益，代回自然频率和阻尼比的定义。');
  equation(tex`J_{\rm tot}=J_a+J_l,\qquad r=\sqrt{J_a/J_{\rm tot}}`);
  equation(tex`\begin{aligned}
    f_{\rm eff}&=\frac1{2\pi}\sqrt{\frac{K_p}{J_{\rm tot}}}=r f_n\\
    \zeta_{\rm eff}&=\frac{K_d}{2\sqrt{K_pJ_{\rm tot}}}=r\zeta
  \end{aligned}`);
  p('以表 S4 左膝为例，驱动折算惯量约 0.02510，下游惯量约 0.1115 kg·m²。两个量相加得到 0.13660，比例 r 约为 0.429。于是这个简化模型里，10 Hz 变成约 4.29 Hz，阻尼比 2 降到约 0.86。若起初选 1，带载后就只剩约 0.43。');
  note('这解释了作者为什么给阻尼留余量。不同关节、姿态和支撑状态的负载不同，选 2 也无法保证每个关节都过阻尼。');
  cards(['论文中的增益对照实验',paper+'#Sx5.SSx2.SSSx2'],['表 S4 · 下游惯量',paper+'#Sx5.T4']);

  chapter('g1','手算 G1 膝关节，再核对源码');
  p('从配置取 J = 0.025101925 kg·m²、fₙ = 10 Hz、ζ = 2。中途保留精度，到最后再四舍五入。');
  equation(tex`\begin{aligned}
   \omega_n&=2\pi\cdot10\approx62.83185\\
   K_p&=0.025101925\cdot(20\pi)^2\\
      &\approx99.09843\ \mathrm{N\,m/rad}\\
   K_d&=2\cdot2\cdot0.025101925\cdot20\pi\\
      &\approx6.30880\ \mathrm{N\,m\,s/rad}
  \end{aligned}`,true);
  p('在 g1.py 中，armature 是附加到关节侧的惯量，stiffness 对应 Kp，damping 对应 Kd。先看生成常数的部分，再看各关节正则表达式如何取用这些常数。');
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
  p('表中上限为 effort_limit_sim，单位 N·m。α 是单位策略动作对应的角度偏移，单位 rad。所有行固定使用原配置，独立于上面的滑块。');
  p('踝和腰的俯仰、横滚由两台电机通过空间连杆驱动。论文在标称姿态把支路近似为 1∶1，配置便把 5020 的惯量、刚度和阻尼各乘二。若两条支路速度比随姿态变化，就要分别按各自速度比的平方折算，还要考虑轴间耦合。');
  h('用几行 Python 复算');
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

  chapter('action','为什么动作缩放要除以 Kp？');
  p('策略给出无量纲动作 a。将它乘一个角度尺度 α，再加上默认关节角 q₀，就得到送入位置控制器的中间指令。默认角提供参考姿态，α 决定单位动作偏离多少弧度。');
  equation(tex`q^\star=q_0+\alpha a,\qquad\alpha=\frac{0.25\,\tau_{\max}}{K_p}`,true);
  p('从默认位静止起步时，D 项为零，所以增益越大，相同角度偏移就会产生越大力矩。作者希望 a = 1 时，初始 P 项占该轴力矩上限的四分之一。用这个目标除以 Kp，刚好把力矩换回角度。系数 0.25 是项目的设计选择。');
  equation(tex`\begin{aligned}
  \tau&=K_p(q_0+\alpha a-q)-K_d\dot q\\
  &=K_p(q_0-q)+0.25\,\tau_{\max}a-K_d\dot q
  \end{aligned}`);
  p('G1 膝的默认角是 0.669 rad，仿真力矩上限是 139 N·m。a = 1 时，偏移约 0.35066 rad，目标约 1.01966 rad。把关节速度从零提高到 6 rad/s，观察目标角不变时合力矩为何反向。');
  actionLab(s);
  note('25% 只描述指定起始条件下单位动作的贡献。论文把位置设定值当作生成力矩的中间变量，未按运动学限位裁剪这个中间量。实际轴角、驱动限流、速度及机械保护仍须分别处理。');
  cards(['动作尺度的源码',cfg+'#L184-L195'],['G1 训练中应用该尺度',src+'tasks/tracking/config/g1/flat_env_cfg.py#L10-L16'],['动作缩放与 PD','read.html?course=policy-io#output']);

  chapter('transfer','换成玄盾小腿，阻尼还够吗？');
  mountTransfer(s);
  h('迁移到自有机器人前，先分清三个数');
  p('驱动折算惯量来自转子和传动数据，连杆惯量来自质量分布，允许力矩来自驱动及工况。缺少第一项时，单靠 URDF 的 effort、velocity 或连杆惯量无法唯一反推原方法所需的 Kp、Kd。');
  p('阻尼也要分清来源。URDF 的被动关节阻尼和控制器速度反馈都可能影响运动，只把同一个 Kd 同时填到两个地方会重复施加阻尼。');
  question('如果把演示里的 0.025 换成 G1 的 0.025101925，就能下发玄盾吗？','不能。相近的数值不会证明两套传动相同。先核实关节侧惯量、驱动器增益的单位与采样周期，再分别验证摩擦、时延、限幅、低能量台架响应和接触工况。此页不连接硬件。');
  cards(['执行器参数辨识','read.html?course=actuator-sysid'],['力矩限幅与延迟','read.html?course=twin#lab'],['查看玄盾左膝','xuandun.html?joint=left_knee_pitch']);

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
