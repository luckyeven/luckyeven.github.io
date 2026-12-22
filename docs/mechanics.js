import {table,listing,cards} from './gait.js?v=edit1';
import {selfTest} from './response-labs.js?v=edit1';
import {mechanicsLab,inertiaLab} from './mechanics-lab.js?v=deriv1';

const tex=String.raw;
const mr='https://modernrobotics.northwestern.edu/nu-gm-book-resource/';
const tedrake=['Tedrake · 足式机器人、压力中心与规划','https://underactuated.mit.edu/humanoids.html'];
const driveSource=['Modern Robotics §8.9 · 减速器与转子惯量',mr+'8-9-actuation-gearing-and-friction/'];
const pin=['Pinocchio · RNEA、CRBA 与 ABA','https://gepettoweb.laas.fr/doc/stack-of-tasks/pinocchio/devel/doxygen-html/md_doc_a-features_g-dynamic.html'];
const poses={
  'motor-sizing':['速比和惯量','电机与减速器选型'],
  dynamics:['双连杆动画','双连杆逆动力学'],
  balance:['推后回放','接触、平衡与迈步'],
  wbc:['双支撑伸手','全身控制与任务优先级']
};

export function renderMechanics(key,{section,link,el,meta}){
  let area;
  function chapter(id,title){area=section(id,title);area.classList.add('mx-chapter');}
  const p=(...text)=>area.append(...text.map(t=>el('p',t)));
  const h=t=>area.append(el('h3',t));
  const more=(...labels)=>cards(area,link,labels);
  const rows=(...data)=>table(area,data);
  const eq=(...lines)=>lines.forEach(s=>{const n=el('div',s,'math-display');n.dataset.tex=s;area.append(n);});
  const sample=(title,code)=>listing(area,title,code);
  const lab=(title,...intro)=>{chapter('lab',title);p(...intro);mechanicsLab(area,key);};
  function end(questions,...sources){
    chapter('quiz','章节自测');selfTest(area,questions);
    chapter('references','参考资料');
    cards(area,link,sources);
    h('关联实验');
    cards(area,link,Object.entries(poses).filter(([id])=>id!==key).map(([id,[,title]])=>[title,'read.html?course='+id+'#lab']));
  }
  meta.append(link(poses[key][0],'#lab'),link('公式推导','#derive'),link('自测','#quiz'),link('资料','#references'));

  if(key==='motor-sizing'){
    lab('膝关节输出 42 N·m 时的减速比选型',
      '膝关节在 6 rad/s 时继续加速，负载侧需要 42 N·m。对同一台电机，减速比过小容易超出电流上限，过大则可能超出供电电压。选择「扫描减速比」，记录工作点越过青色边界时的速比。',
      '初筛只覆盖单个电动工况和矩形电流脉冲。参数均为教学值，切换预设会重置其他参数。将输出速度设为 7 rad/s，比较电机初筛结果与教学机器人左膝的 URDF 速度限制。');
    more(['转矩、转速与机械功率','derive.html#power'],['为什么惯量按速比平方折算','derive.html#gear']);
    rows(['其余取默认值','峰值电流需求','电压需求','结论'],
      ['6 ∶ 1','65.10 A','18.64 V','电流超过 32 A，热初筛也未通过'],
      ['24 ∶ 1','17.36 A','21.10 V','四项初筛通过，折算惯量 0.04147 kg·m²'],
      ['51 ∶ 1','10.07 A','38.94 V','初筛通过，折算惯量已达 0.18727 kg·m²'],
      ['72 ∶ 1','8.86 A','53.79 V','超过 48 V。此处电流值是理论需求，实际无法建立']);
    meta.append(link('反射惯量换算','#inertia'));
    chapter('inertia','电机侧与关节侧的惯量折算');
    p('转子和关节负载不变时，减速比从 6 增至 51，折算到电机侧的负载惯量减小，折算到关节侧的转子惯量增大。此处参数与上方选型实验相互独立，可自行填写。');
    inertiaLab(area);
    h('教学机器人左膝的负载惯量');
    p('点「带入教学机器人左膝负载惯量」。锁住踝部两轴并固定大腿，绕左膝转动的有小腿、踝部支架和脚，共约 7.17 kg。先把每个质心处的惯量张量转到同一坐标系，再用平行轴定理加上质心绕膝轴运动的贡献。');
    eq(tex`J_L=\sum_i\left[\hat u^\top R_i I_{C_i}R_i^\top\hat u+m_i\|\hat u\times(c_i-p)\|^2\right]`);
    p('p 为膝轴上一点，û 是关节单位轴，cᵢ 是各质心。这里读取 URDF 零位，得到约 0.9593 kg·m²。左膝轴相对 +Y 偏了 6°，直接相加各段的 Iᵧᵧ 会漏掉轴向和力臂的影响。');
    p('第一项沿膝轴取出刚体绕质心自转的贡献。第二项里的叉积取模，得到质心到轴线的垂距。做个检查，若在离轴 0.30 m 处固定 1 kg 点质量，膝轴惯量增加 1 × 0.30² = 0.09 kg·m²。把它沿轴平移，垂距不变，增加的惯量也不变。');
    more(['从质点动能到转动惯量','derive.html#inertia'],['给膝关节加负载后，阻尼比如何变','read.html?course=beyondmimic-pd#transfer']);
    eq(tex`J_{o,\mathrm{tot}}=J_L+n^2J_m,\qquad J_{m,\mathrm{tot}}=J_m+J_L/n^2`,
       tex`\tfrac12 J_{o,\mathrm{tot}}\omega_o^2=\tfrac12 J_{m,\mathrm{tot}}(n\omega_o)^2`);
    p('只把转子和负载折到同一根轴再相加。固定外壳、刚性传动，忽略齿轮惯量与摩擦。若仿真已经包含转子动力学，再给关节加同一份转子折算惯量会重复计算。');
    chapter('derive','速比对输出力矩与转子折算惯量的影响');
    p('规定 n 为电机转速除以关节转速。固定减速器外壳，先忽略齿轮自身惯量。正向运动时输出功率为传入机械功率的 η 倍。代入转速关系并约去非零转速，就能得到减速器输入力矩。滑块调到零速时，计算器沿用这个近似力矩比，实际静摩擦要单独测量。');
    eq(tex`\omega_m=n\omega_o,\qquad \tau_o\omega_o=\eta\,\tau_{\rm in}\omega_m,\qquad
        \tau_{\rm in}=\frac{\tau_o}{\eta n}`);
    p('先统一单位。克换成千克乘 10⁻³，平方厘米换成平方米乘 (10⁻²)²。两者相乘得 10⁻⁷。转子上的 720 g·cm² 因此等于 7.2 × 10⁻⁵ kg·m²。');
    p('动能折算不乘效率。计算所需电磁力矩时，电机先加速自己的转子，再把剩余力矩交给减速器。此处 τₒ 已含连杆、外载与输出侧加速所需的力矩，不能提前重复加转子惯量。');
    eq(tex`K_t I_{\rm req}=\frac{\tau_o}{\eta n}+J_m n\alpha_o,\qquad
         \frac{\mathrm d I_{\rm req}}{\mathrm dn}
         =\frac{J_m\alpha_o-\tau_o/(\eta n^2)}{K_t}`);
    p('当加速度和负载力矩都为正，若只考虑这个瞬时电流，导数为零给出 n = √(τₒ / (η Jₘ αₒ))。默认参数下 n 约为 90，此时所需电压已超限。满足全部约束后，才可在可行区间内比较电流需求。');
    h('为什么 24 ∶ 1 时需要 17.36 A');
    p('先算负载。输出功率是 42 × 6 = 252 W，按 90% 的效率，减速器输入端需要 280 W。此时电机转速为 24 × 6 = 144 rad/s，输入力矩为 280 / 144 ≈ 1.9444 N·m。');
    p('再算转子。电机角加速度为 24 × 80 = 1920 rad/s²，乘转子惯量得到 0.13824 N·m。两项相加，除以 0.12 N·m/A 得 17.36 A。单算负载会少算约 1.15 A。');
    h('从反电动势画出峰值包络');
    p('采用直流等效模型，自洽的 SI 约定下 Kₑ 和 Kₜ 数值相同。忽略绕组电感压降，V 是驱动实际能施加的等效电压上限。无刷电机的线电压、相电压、峰值和有效值约定必须先统一。');
    eq(tex`V_{\rm req}=K_e n\omega_o+R I_{\rm req},\qquad
        I_{\rm cap}=\max\!\left(0,\min\!\left[I_{\rm peak},\frac{V-K_e n\omega_o}{R}\right]\right)`,
       tex`\tau_{\rm cap}=\min\!\left(\tau_{\rm gear},\;\eta n\max(0,K_t I_{\rm cap}-J_m n\alpha_o)\right)`);
    p('峰值电流决定低速平台，反电动势决定高速斜边。减速器允许的输出力矩还会把平台削平。图里输出力矩降到零时，连要求的转子加速度都可能做不到。');
    chapter('heat','全程有效电流与铜损');
    p('铜损按电流平方累积。给电流脉冲一个占比 D，其余时段电流为零。把默认占比从 30% 改为 95%，峰值包络不动，有效电流却会超过 12 A。若站立阶段保持电流不为零，要把它也计入。');
    eq(tex`I_{\rm rms}^2=\frac{\sum_k I_k^2\Delta t_k}{\sum_k\Delta t_k}
       \quad\Rightarrow\quad I_{\rm rms}=I_{\rm req}\sqrt D,\quad
       \bar P_{\rm Cu}=RI_{\rm rms}^2`);
    sample('Python · 120 ms 发力、280 ms 持续支撑',`from math import sqrt
segments = [(17.36, .12), (6., .28)]  # A, s
rms = sqrt(sum(i*i*dt for i,dt in segments) / sum(dt for i,dt in segments))
print(f"{rms:.2f} A, {0.22*rms**2:.2f} W")`);
    p('等效电流适合脉冲周期短于热时间常数时的粗筛。长时间堵转、峰值持续时间、绕组和外壳温升、铁损、散热与驱动保护需分开核验。完整步态还要逐帧检查正反转、再生制动、输出轴承载荷、齿隙和冲击。');
    end([
      ['同一台电机的减速比从 24 增至 48，求输出端转子折算惯量与原值之比。',['两倍','四倍','一半'],1,'动能里的角速度要平方。'],
      ['实测支撑段一直有电流，脉冲外按零计算会怎样？',['低估平均铜耗','只影响峰值电压','不会影响热评估'],0,'每段电流的平方都要按时间累计。'],
      ['转速很高，电流环追不上需求，先用什么判断电压是否够？',['只看空载转速','计算反电动势与电阻压降之和','只看额定功率'],1,'还要为实际驱动损失和电感压降留量。']
    ],driveSource,['maxon · 电机数据与工作范围','https://www.maxongroup.com/medias/sys_master/8798985748510.pdf?attachment=true'],
       ['maxon · I²t 与绕组保护','https://support.maxongroup.com/hc/en-us/articles/4412763373970-maxon-controllers-I2t-Limitation-Motor-winding-protection'],
       ['核对关节摩擦与惯量','read.html?course=actuator-sysid']);
    return;
  }

  if(key==='dynamics'){
    lab('双连杆沿相同路径运动时的频率与力矩',
      '把髋固定在支架上，腿悬空。给定两个角和它们随时间的变化，反推电机必须提供的力矩。髋角从竖直向下量起，逆时针为正。膝角是小腿相对大腿的角度。所有两维读数按髋、膝排列。',
      '点「相位 90°」，交替点「0.75 Hz」与「1.5 Hz」。留意髋力矩的正负号。再点「去掉负载」，比较一个周期内髋、膝各自的力矩峰值。');
    more(['角度求导与弧度制','derive.html#velocity'],['质量如何分布到转轴周围','derive.html#inertia']);
    p('两段均按均匀杆建模。大腿长 0.40 m、质量 4 kg，小腿长 0.36 m、质量 3 kg，末端附载按可调点质量处理。动画采用给定的角度轨迹，力矩计算未计入接触、摩擦、电机惯量和执行器限幅。');
    h('同一姿态，髋力矩为什么会反向');
    p('令相位 φ = ωt，ω = 2πf。摆幅 Aₛ 用弧度，两个关节按下式摆动。膝角里有 2φ，对时间求一次导数便多乘一个 2ω。');
    eq(tex`\begin{aligned}
       q_1&=q_{10}+A_s\sin\phi & q_2&=q_{20}-\tfrac12 A_s\sin(2\phi)\\
       \dot q_1&=A_s\omega\cos\phi & \dot q_2&=-A_s\omega\cos(2\phi)\\
       \ddot q_1&=-A_s\omega^2\sin\phi & \ddot q_2&=2A_s\omega^2\sin(2\phi)
       \end{aligned}`);
    p('在 90° 相位，髋到达摆动端点，速度为零，正准备往回加速。膝的相对角速度却达到正向最大值。用默认 20° 摆幅和 2 kg 配重算这两帧，髋角都是 45°，膝角都是 −50°。');
    rows(['髋轴力矩 / N·m','0.75 Hz','1.5 Hz'],
      ['惯性项 Mq̈','−15.89','−63.56'],['速度耦合项 c','+1.04','+4.18'],['抵消重力所需 G','+18.35','+18.35'],['总力矩（取整前求和）','+3.50','−41.04']);
    p('频率加倍，角加速度和速度的二次项都变成四倍，重力项只看姿态。慢摆时，为了不让腿回落得太快，电机还要向上托。快摆时，重力已经不够让它按轨迹回落，电机还要帮着往回加速。');
    h('伸直姿态下的质心偏置和重力矩');
    p('点「竖直下垂」，均匀杆的质心都在髋轴正下方。教学机器人的各段质心有偏置，重力作用线可能错开关节轴。三维读数逐段计算质心加速度和绕质心的转动力矩，再投影到髋、膝两轴。末端配重放在教学机器人踝俯仰轴心。');
    p('再比较「水平静止」和「教学机器人髋限位」。图中髋角 90° 对应模型左髋 −90°，在 仿真模型的范围内。选择「教学机器人髋限位」后，左髋转至 −134°。再将图中的髋中心角调到 135°，观察超限时暂停的力矩对照。');
    chapter('derive','从质心轨迹推到质量矩阵');
    p('取水平向右为 x，竖直向上为 z。记 q₁ 为髋角，q₂ 为膝角，rᵢ = lᵢ/2。先写每个质心和末端的位置。');
    eq(tex`e(\theta)=(\sin\theta,-\cos\theta)^\top,\qquad p_1=r_1e(q_1)`,
       tex`p_2=l_1e(q_1)+r_2e(q_1+q_2),\qquad p_L=l_1e(q_1)+l_2e(q_1+q_2)`);
    p('令 u、v 分别为髋、膝角速度，小腿的绝对角速度就是 u + v。先求小腿质心速度。对 e 按角度求导得到切向单位向量，随后按链式法则乘角速度。');
    eq(tex`e'(\theta)=(\cos\theta,\sin\theta)^\top,\quad
       \dot p_2=l_1u e'(q_1)+r_2(u+v)e'(q_1+q_2)`);
    p('把两项之和与自身做内积。两个切向量夹角是 q₂，所以交叉项要乘 cos q₂。把 r₂ 换成 l₂ 就得到末端点质量 L 的速度平方。');
    eq(tex`\|\dot p_2\|^2=l_1^2u^2+r_2^2(u+v)^2+2l_1r_2u(u+v)\cos q_2`);
    p('每根杆既有质心平移，也有绕质心自转。均匀细杆绕垂直于杆的质心轴，转动惯量为 mᵢ lᵢ²/12。两项都要计入动能。');
    eq(tex`T=\tfrac12\sum_{i=1,2,L}m_i\|\dot p_i\|^2+
       \tfrac12 I_1u^2+\tfrac12 I_2(u+v)^2,\qquad V=g\sum_i m_i z_i`);
    p('例如大腿贡献的 u² 系数在 2T 中是 m₁(l₁/2)² + m₁l₁²/12 = m₁l₁²/3。把小腿与配重随膝轴平移的部分也归入 A。B 收集绕膝转动的部分，C 决定两段之间的耦合。');
    eq(tex`A=\tfrac13m_1l_1^2+(m_2+m_L)l_1^2,\quad B=(\tfrac13m_2+m_L)l_2^2,\quad C=(m_2/2+m_L)l_1l_2`,
       tex`2T=Au^2+2C\cos q_2\,u(u+v)+B(u+v)^2=\dot q^\top M\dot q`,
       tex`M=\begin{bmatrix}A+B+2C\cos q_2&B+C\cos q_2\\ B+C\cos q_2&B\end{bmatrix}`);
    p('M 对称，行列式为 AB − C² cos² q₂。两根杆在本例都有质量和长度，所以 M 正定。即使膝盖不加速，髋加速度也通过 M₂₁ 影响膝力矩。');
    h('速度耦合项与重力项');
    eq(tex`\frac{\mathrm d}{\mathrm dt}\frac{\partial(T-V)}{\partial\dot q}
           -\frac{\partial(T-V)}{\partial q}=\tau=M\ddot q+c+G`,
       tex`c=C\sin q_2\begin{bmatrix}-2uv-v^2\\u^2\end{bmatrix},\quad
       G=\begin{bmatrix}g_1\sin q_1+g_2\sin(q_1+q_2)\\g_2\sin(q_1+q_2)\end{bmatrix}`);
    p('这里 g₁ = (m₁/2 + m₂ + mL) gl₁，g₂ = (m₂/2 + mL) gl₂。对 q₁ 方程，动能本身不含 q₁，但动量里的 cos q₂ 随时间变化，给出 −C sin q₂·v(2u+v)。重力项用势能对角度求导。');
    p('将动能 T 对 v 的偏导再对时间求导，减去 T 对 q₂ 的偏导。两个含 uv 的项相消，膝轴的速度项只剩 u²。');
    eq(tex`\begin{aligned}
       \partial_v T&=B(u+v)+Cu\cos q_2\\
       \tfrac{d}{dt}\partial_v T&=M_{21}\dot u+M_{22}\dot v-Cuv\sin q_2\\
       \partial_{q_2}T&=-Cu(u+v)\sin q_2\\
       c_2&=C\sin q_2[-uv+u(u+v)]=Cu^2\sin q_2
       \end{aligned}`);
    p('点「水平静止」。膝只托住小腿，力矩为 3 × 9.81 × 0.18 ≈ 5.30 N·m。髋还要托住大腿，力矩为 9.81 × (4 × 0.20 + 3 × 0.58) ≈ 24.92 N·m。');
    chapter('algorithms','RNEA、CRBA 和 ABA 的输入与输出');
    rows(['已知量','要求的量','递推方式'],
      ['位置、速度、加速度','RNEA 求力矩','由根到末端传播速度和加速度，再由末端到根累计刚体受力与力矩，投影到关节轴'],
      ['位置','CRBA 求 M','把子树惯量变换到父坐标系并合成，按关节运动方向装配矩阵'],
      ['位置、速度、力矩','ABA 求加速度','由外向内消去子关节加速度，得到关节化惯量与偏置力，再由内向外回代']);
    p('双连杆系统可以直接求解线性方程组。下例只演示 ABA 的消元过程。完整算法沿运动树递推，无需显式构造整个质量矩阵。');
    eq(tex`b=\tau-c-G,\qquad \ddot q_1=\frac{b_1-M_{12}b_2/M_{22}}{M_{11}-M_{12}^2/M_{22}},
      \quad\ddot q_2=\frac{b_2-M_{21}\ddot q_1}{M_{22}}`);
    sample('NumPy · 水平伸直时，给髋额外 1 N·m',`import numpy as np
M = np.array([[1.2549333333333337, .3456], [.3456, .1296]])
G = np.array([24.9174, 5.2974])
tau = G + np.array([1., 0.])
ddq = np.linalg.solve(M, tau - G)
print(ddq)  # [ 3. -8.] rad/s²
np.testing.assert_allclose(M @ ddq + G, tau)`);
    p('髋多给 1 N·m，膝没有额外驱动力矩，也会出现 −8 rad/s² 的加速度。这就是质量矩阵非对角项的作用。人形落脚后还要计入接触力 Jᵀλ，浮动基座的六个速度方向没有直接驱动。');
    more(['接触约束下的浮动基座方程','read.html?course=wbc#floating']);
    end([
      ['悬腿静止时，重力矩一定为零吗？',['一定','取决于重力作用线与关节轴'],1,'水平伸直时重力矩就很大。'],
      ['给定姿态、速度和电机力矩，要算无约束加速度，用哪个？',['ABA','RNEA','CRBA 单独就能算完'],0,'ABA 直接做无约束前向动力学。'],
      ['保持路径和相位不变，频率加倍，速度项 c 如何变化？',['两倍','四倍','不变'],1,'这一模型的 c 由两个角速度的乘积构成。']
    ],['Modern Robotics §8.1 · 拉格朗日动力学',mr+'chapter-8-1-lagrangian-formulation-of-dynamics-part-1-of-2/'],pin,
      ['Pinocchio · 正逆动力学练习','https://gepettoweb.laas.fr/doc/stack-of-tasks/pinocchio/devel/doxygen-html/md_doc_d-practical-exercises_4-dyn.html']);
    return;
  }

  if(key==='balance'){
    lab('水平冲击后的平衡恢复与迈步时机',
      '静止的机器人受到水平冲量后，质心速度发生突变。若捕获点落在支撑区内，模型将压力中心移到捕获点。若捕获点越界，压力中心暂时移到脚尖或脚跟，迈步时再按更新后的捕获点选择落脚位置。',
      '在「脚内恢复」「及时迈步」「出脚太晚」「低摩擦」四种预设中，拖动时间轴比较换脚前后的状态。图中保留理想落脚需求，实际可行性还受步长和摩擦限制。');
    p('教学机器人对照把各连杆质量相加，按质量加权求零位质心。地面取左脚碰撞盒的最低面，支撑半长取接触角点沿前进方向跨度的一半。把这段支撑区居中，再让初始质心投影落在中心，沿用图中的对称假设。点「带入教学机器人零位（取整）」可按滑块精度试算，三维区的对照读数保留原始精度。');
    chapter('derive','从足底合力推到线性倒立摆');
    p('对平地上的一个支撑区，竖直压力不能为负。把各测点位置 xᵢ 按竖直分力加权，就得到压力中心 CoP。总法向力太小时该比值不可靠，腾空时没有足底 CoP。');
    eq(tex`p_{\rm CoP}=\frac{\sum_i x_i F_{zi}}{\sum_i F_{zi}},\qquad
       F_{zi}\ge0,\quad\sqrt{F_{xi}^2+F_{yi}^2}\le\mu_i F_{zi}`);
    p('摩擦锥描述单个接触处可以提供的力。压力中心在支撑区内，水平力仍可能过大。多点接触下合力过关也不能保证每个接触都过关，尤其要检查局部打滑与扭转摩擦。');
    p('零力矩点 ZMP 指在指定支撑平面上，地面合力矩沿平面的两个分量为零的点。共面接触且存在非零法向合力时，它与合压力中心重合。绕竖直轴的扭矩仍可以存在。');
    h('把机器人简化为固定高度 h 的点质量');
    p('取水平向前为正。冲量结束后只受重力与地面合力，质心高度不变，质心角动量变化为零。地面合力的作用线必须通过质心。将竖直分力 mg 和水平分力 mẍ 代入力矩平衡。');
    eq(tex`(x-p)mg-hm\ddot x=0,\quad\ddot x=\omega^2(x-p),\quad
       \omega=\sqrt{g/h},\quad p=x-\frac{h}{g}\ddot x`,
       tex`\frac{|F_x|}{F_z}=\frac{|x-p|}{h}\le\mu`);
    p('如果压力中心在质心前方，水平加速度朝后。冲量把质心速度从零改为 J/m。动画只模拟冲量结束后的恢复过程，推力作用期间的接触冲击没有建模。');
    chapter('capture','迈步延迟 100 ms 对落脚点的影响');
    p('把二阶方程拆成两条一阶方程。先试 y = x + aẋ，要求它满足 ẏ = λ(y − p)。展开后，比较 ẋ 和 x − p 各自的系数。');
    eq(tex`\dot x+a\omega^2(x-p)=\lambda a\dot x+\lambda(x-p)
       \quad\Rightarrow\quad \lambda a=1,\quad a\omega^2=\lambda`);
    p('消去 a 得 λ² = ω²。取正根时 a = 1/ω，得到会发散的 ξ，也叫瞬时捕获点。负根对应向固定 p 衰减的 ζ。这两个变量都是长度。');
    eq(tex`\xi=x+\dot x/\omega,\quad \zeta=x-\dot x/\omega,\qquad
       \dot\xi=\omega(\xi-p),\quad \dot\zeta=-\omega(\zeta-p)`,
       tex`\xi(t)=p+[\xi(0)-p]e^{\omega t},\quad
       \zeta(t)=p+[\zeta(0)-p]e^{-\omega t},\quad x=(\xi+\zeta)/2`);
    p('把 p 置于 ξ 上，发散项系数为零，质心会渐近停在那里。若 ξ 已过脚尖，当前支撑能做的是把 p 推到脚尖。设落脚耗时 T，理想下一支撑中心应在 ξ(T)。此处假定换脚瞬间质心位置、速度连续，允许压力中心跳变。');
    sample('Python · 手算初始捕获点与落脚延迟',`from math import exp, sqrt
w = sqrt(9.81 / .8)
xi = 30 / (60*w)       # 从脚中心静止出发
p = max(-.1, min(.1, xi))
for T in (.28, .38):
    print(T, round(p + (xi-p)*exp(w*T), 4))  # m`);
    p('默认初始捕获点在前方 14.28 cm，原支撑半长 10 cm。等 280 ms 后需迈到约 21.41 cm。再迟 100 ms，目标移到 26.19 cm。若设步长上限 25 cm，晚落地的方案便不成立。');
    h('给定步长，最晚什么时候落脚');
    p('设支撑半长为 b，允许新支撑中心离原点最远 L。当 |ξ₀| > b 时，超出支撑边缘的那部分按指数放大。对两边取对数就能反算允许的最长时间。');
    eq(tex`b+(|\xi_0|-b)e^{\omega T}\le L,\quad
       T_{\max}=\frac{1}{\omega}\ln\frac{L-b}{|\xi_0|-b}
       \quad(L\ge|\xi_0|>b)`);
    p('用 25 cm 步长上限复算，约 358 ms 就要落脚。若 L 小于 |ξ₀|，即刻切换也够不到理想支撑中心。若捕获点已在脚内，就不用套这个式子。');
    p('图中用理想新脚中心作为目标，未利用新脚内的额外 CoP 调节。最低摩擦系数取初始、切换前与切换后三个时刻所需 |x−p|/h 的最大值。固定 p 时，|x−p| 在每个光滑段内是凸的，切换后又单调衰减。实际可恢复范围还取决于摆腿速度、脚底尺寸、角动量和地形。');
    end([
      ['刚受推时，质心仍在脚上方就一定能不迈步恢复吗？',['能','还要看水平速度和摩擦'],1,'捕获点包含速度，不能仅靠质心投影判断。'],
      ['ξ 已越过脚尖，p 固定在脚尖。ξ 与脚尖的距离随时间怎样变？',['按指数增长','线性增长','恒定'],0,'发散分量的时间常数是 1/ω。'],
      ['双脚腾空时，足底 CoP 应怎么记录？',['沿用上一帧','写零','标记无效'],2,'法向力为零时比值无定义。']
    ],tedrake,['Pratt 等 · Capture Point，2006','https://www.cs.cmu.edu/~cga/legs/Pratt_Goswami_Humanoids2006.pdf'],
      ['Modern Robotics · 摩擦锥',mr+'12-2-1-friction/'],['对照 IMU 与重力方向','read.html?course=humanoid-imu']);
    return;
  }

  lab('双支撑下的伸手任务与骨盆位移',
    '手持重物前伸时，前脚承担的载荷增加。比较「重物远伸」和「双脚站宽」两种工况下蓝点与可行域边界的位置。保持目标不变，切换任务优先级，观察伸距和骨盆位移的变化。',
    '平面模型采用双支撑、准静态假设，仅保留两个变量。手脚位置采用几何逆解，足底载荷和压力中心由力与力矩平衡确定。');
  p('三维对照保留教学解的骨盆位移，按教学机器人的杆长和关节限位近似摆出同一任务。把目标拉近，观察肘部受限时手的位置偏差。再用显示姿态下各连杆的模型质心坐标和左手负载，绕计划支撑中点取矩。所得压力中心只复核这帧姿态，不参与上图优化。');
  chapter('derive','任务雅可比与零空间');
  p('取两脚中点为原点，前脚在 +b、后脚在 −b。骨盆和肩保持竖直对齐。s 是骨盆的水平位移，a 是手相对肩的水平伸距，两者均用米。手高度固定在肩下 0.20 m，肩高 1.22 m。');
  eq(tex`q=(s,a)^\top,\quad x_h=s+a,\qquad J_h=\frac{\partial x_h}{\partial q}=[1\;\;1],\quad
     \dot x_h=J_h\dot q`);
  p('例如手要向前 10 cm，骨盆前移 5 cm、手相对肩再伸 5 cm，可以满足任务，也使两项增量的平方和最小。现在让骨盆后退 2 cm，同时让手相对肩再伸 2 cm，手的世界坐标不变。这就是零空间运动。');
  eq(tex`J_h^+=\tfrac12[1\;\;1]^\top,\qquad
    N=I-J_h^+J_h=\tfrac12\begin{bmatrix}1&-1\\-1&1\end{bmatrix},\quad J_h N=0`,
    tex`\dot q=J_h^+\dot x_h^*+N\,v_{\rm post}`);
  p('这里变量都是长度，采用欧氏最小范数。一般 WBC 同时含角度和位移，权重与单位需要明确。接近奇异时可加阻尼，但阻尼逆构造的 N 一般不再严格满足 JN = 0。逐轴截断也可能破坏高优先级任务。');
  h('双脚最小支撑力约束与可行域边界');
  p('将身体 35 kg 集中在骨盆水平位置，手部载荷为 m，肢体自身质量忽略。两脚只提供竖直法向力。对中点取矩再求解两个脚的载荷。');
  eq(tex`\rho=\frac{m}{35+m},\quad p=\frac{35s+m(s+a)}{35+m}=s+\rho a,\qquad W=(35+m)g`,
    tex`F_++F_-=W,\quad b(F_+-F_-)=Wp,\qquad F_\pm=\tfrac W2(1\pm p/b)`);
  p('每只脚承担不少于 0.05W，等价于 |p| ≤ 0.9b。这是本题选取的载荷余量。图里的青色区域还要求 |s| ≤ 0.14 m，−0.05 ≤ a ≤ 0.55 m。腿两段各 0.45 m，髋高 0.72 m，臂两段各 0.30 m。仅按两圆相交固定弯曲分支作图，没有考虑关节限位和自碰。');
  chapter('qp','同一个多边形，两种求解目标');
  h('严格优先 · 先满足手部任务，再优化姿态');
  p('把多边形上所有顶点的 s + a 算一遍，就得到可达区间的两端。先把目标 d 投到这个区间得到 d*，再在直线 s + a = d* 上尽量保持直立与放松姿态。');
  eq(tex`\min_{s+a=d^*}\;w_s s^2+(a-a_0)^2,\quad a_0=0.18,\qquad
       s_{\rm free}=\frac{d^*-a_0}{1+w_s}`);
  p('将 a = d* − s 代入约束，求出 s 允许的线段。把无约束最优值夹到线段内，就得到严格优先解。');
  p('回到初始值，d* = 0.44 m，wₛ = 3。代入得 s = (0.44 − 0.18) / 4 = 0.065 m，a = 0.375 m。再查压力中心，0.065 + (8/43) × 0.375 ≈ 0.13477 m，刚好在 0.135 m 的边界内。');
  h('加权折中 · 同时惩罚手部误差和姿态偏移');
  eq(tex`\min_{(s,a)\in\mathcal P}\;12(s+a-d)^2+w_s s^2+(a-0.18)^2`);
  p('先对 s、a 分别求偏导，除以 2 并令它们为零。两式相减消掉手部误差，得到 a = 0.18 + wₛs。再代回第一式。');
  eq(tex`\begin{aligned}
    12(s+a-d)+w_s s&=0\\
    12(s+a-d)+(a-0.18)&=0\\
    s&=\frac{12(d-0.18)}{12+13w_s}
    \end{aligned}`);
  p('仍用初始值，切到「加权折中」。现在 s ≈ 0.06118 m，a ≈ 0.36353 m，手到 0.42471 m。即使原目标可达，优化器也愿意少伸约 1.53 cm 来降低姿态代价。');
  p('若驻点越界，逐条边令 q = q₀ + tΔq，代入代价后成为一元二次函数，把最优 t 限到 [0,1]，最后取代价最小的候选。');
  sample('Python · 重物远伸的最大伸距',`rho = 15 / (35 + 15)
for b in (.15, .22):
    a = .55
    s = min(.14, .9*b-rho*a)
    print(round(s, 3), round(s+a, 3))  # m，骨盆与手的最远配置`);
  p('载荷 15 kg，b = 0.15 m。前伸到 a = 0.55 m 时，骨盆要退到 −0.03 m，手最多到 0.52 m。把 b 增至 0.22 m，最远也只有 0.583 m。站宽后离 0.60 m 目标仍差 1.7 cm。');
  chapter('floating','从静力平衡到浮动基座 WBC');
  p('真实问题中以广义加速度、驱动力矩和接触力为决策变量。令 v 为广义速度，S 选出受驱动关节，Jc 是支撑脚接触雅可比。假设接触刚性、支撑脚速度初值为零且不滑，需满足动力学与接触加速度约束。');
  eq(tex`M(q)\dot v+h(q,v)=S^\top\tau+J_c^\top\lambda,\qquad
         J_c\dot v+\dot J_c v=0`,
     tex`\min_{\dot v,\tau,\lambda}\sum_i\|J_i\dot v+\dot J_i v-\ddot x_i^*\|^2_{W_i}
         +\epsilon_\tau\|\tau\|^2+\epsilon_\lambda\|\lambda\|^2`);
  p('把力矩边界、关节预测限位、非负法向力和线性化摩擦锥写成不等式。精确圆锥对应二阶锥约束。若要严格优先级，需要逐级保持上一级的最优任务结果。求解不可行或超时要单独处理，检查支撑切换和实测接触，不能直接把本例动画位移作为驱动指令。');
  end([
    ['保持手不动，骨盆前移 3 cm，手相对肩的伸距应怎样变？',['增加 3 cm','减少 3 cm','不变'],1,'要保持 s + a 不变。'],
    ['前脚承担 95% 总重时，本例压力中心在哪里？',['+0.9b','+0.95b','脚间正中'],0,'将 F₊ / W = 0.95 代入力矩平衡式。'],
    ['把手部误差权重改为 100 就保证严格优先吗？',['保证','仍可能牺牲手部精度'],1,'有限权重允许任务之间交换代价。']
  ],tedrake,['Herzog 等 · 分层逆动力学与动量控制','https://arxiv.org/abs/1410.7284'],pin,
     ['并联踝电机的真实力矩约束','read.html?course=parallel-ankle#torque']);
}
