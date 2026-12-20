import {table,listing,cards} from './gait.js?v=svm1';
import {selfTest} from './response-labs.js?v=mml1';
import {mechanicsLab,inertiaLab} from './mechanics-lab.js?v=b936';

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
  const rows=(...data)=>table(area,data);
  const eq=(...lines)=>lines.forEach(s=>{const n=el('div',s,'math-display');n.dataset.tex=s;area.append(n);});
  const sample=(title,code)=>listing(area,title,code);
  const lab=(title,...intro)=>{chapter('lab',title);p(...intro);mechanicsLab(area,key);};
  function end(questions,...sources){
    chapter('quiz','合上公式，试着判断');selfTest(area,questions);
    chapter('references','查原始资料，接着做实验');
    cards(area,link,sources);
    h('关联实验');
    cards(area,link,Object.entries(poses).filter(([id])=>id!==key).map(([id,[,title]])=>[title,'read.html?course='+id+'#lab']));
  }
  meta.append(link(poses[key][0],'#lab'),link('公式推导','#derive'),link('自测','#quiz'),link('资料','#references'));

  if(key==='motor-sizing'){
    lab('膝关节要输出 42 N·m，减速比选多大？',
      '设关节在 6 rad/s 时还得继续加速，负载侧需要 42 N·m。当电机的机械尺寸固定时，小速比容易碰到电流上限，大速比则可能没有足够的电压。先点「扫描减速比」，观察圆点什么时候移到青色边界外。',
      '这里用单个电动工况与矩形电流脉冲做初筛。参数均为教学值，预设会恢复其他初值。再看玄盾 B93 左膝，把输出速度调到 7 rad/s，比较电机初筛和 URDF 速度检查。');
    rows(['固定其他参数','峰值电流需求','电压需求','结论'],
      ['6 ∶ 1','65.10 A','18.64 V','电流超过 32 A，热初筛也未通过'],
      ['24 ∶ 1','17.36 A','21.10 V','四项初筛通过，折算惯量 0.04147 kg·m²'],
      ['51 ∶ 1','10.07 A','38.94 V','初筛通过，折算惯量已达 0.18727 kg·m²'],
      ['72 ∶ 1','8.86 A','53.79 V','超过 48 V。此处电流值是理论需求，实际无法建立']);
    meta.append(link('反射惯量换算','#inertia'));
    chapter('inertia','电机看见的负载，关节感受到的转子');
    p('固定转子和关节负载，分别点 6 和 51。电机侧要加速的等效负载变轻，关节侧要拖动的等效转子变重。这里的输入独立于上方选型实验，可直接填入自己的数据。');
    inertiaLab(area);
    h('玄盾左膝的负载惯量怎样算？');
    p('点「带入玄盾左膝负载惯量」。锁住踝部两轴并固定大腿，绕左膝转动的有小腿、踝部支架和脚，共约 7.17 kg。先把每个质心处的惯量张量转到同一坐标系，再用平行轴定理加上质心绕膝轴运动的贡献。');
    eq(tex`J_L=\sum_i\left[\hat u^\top R_i I_{C_i}R_i^\top\hat u+m_i\|\hat u\times(c_i-p)\|^2\right]`);
    p('p 为膝轴上一点，û 是关节单位轴，cᵢ 是各质心。这里读取 URDF 零位，得到约 0.9593 kg·m²。左膝轴相对 +Y 偏了 6°，直接相加各段的 Iᵧᵧ 会漏掉轴向和力臂的影响。');
    eq(tex`J_{o,\mathrm{tot}}=J_L+n^2J_m,\qquad J_{m,\mathrm{tot}}=J_m+J_L/n^2`,
       tex`\tfrac12 J_{o,\mathrm{tot}}\omega_o^2=\tfrac12 J_{m,\mathrm{tot}}(n\omega_o)^2`);
    p('只把转子和负载折到同一根轴再相加。固定外壳、刚性传动，忽略齿轮惯量与摩擦。若仿真已经包含转子动力学，再给关节加同一份转子折算惯量会重复计算。');
    chapter('derive','速比放大力矩，也放大惯量');
    p('规定 n 为电机转速除以关节转速。固定减速器外壳，先忽略齿轮自身惯量。正向驱动时输出功率为传入机械功率的 η 倍，于是传入减速器的力矩是负载力矩除以 ηn。');
    eq(tex`\omega_m=n\omega_o,\qquad \tau_o\omega_o=\eta\,\tau_{\rm in}\omega_m,\qquad
        \tau_{\rm in}=\frac{\tau_o}{\eta n}`);
    p('转子以输出轴 n 倍的速度转动。把相同的转动动能改用输出轴速度表达，就能看到 n²。单位上，1 g·cm² 等于 10⁻⁷ kg·m²。输入 720 得到 7.2 × 10⁻⁵ kg·m²。');
    eq(tex`T_m=\tfrac12 J_m(n\omega_o)^2=\tfrac12 J_{\rm ref}\omega_o^2,\quad J_{\rm ref}=n^2J_m`);
    p('动能折算不乘效率。计算所需电磁力矩时，电机先加速自己的转子，再把剩余力矩交给减速器。此处 τₒ 已含连杆、外载与输出侧加速所需的力矩，不能提前重复加转子惯量。');
    eq(tex`K_t I_{\rm req}=\frac{\tau_o}{\eta n}+J_m n\alpha_o,\qquad
         \frac{\mathrm d I_{\rm req}}{\mathrm dn}
         =\frac{J_m\alpha_o-\tau_o/(\eta n^2)}{K_t}`);
    p('当加速度和负载力矩都为正，若只考虑这个瞬时电流，导数为零给出 n = √(τₒ / (η Jₘ αₒ))。默认参数得到 90 左右，这时电压已超限。最小电流点不能直接当选型答案。');
    h('从反电动势画出峰值包络');
    p('采用直流等效模型，自洽的 SI 约定下 Kₑ 和 Kₜ 数值相同。忽略绕组电感压降，V 是驱动实际能施加的等效电压上限。无刷电机的线电压、相电压、峰值和有效值约定必须先统一。');
    eq(tex`V_{\rm req}=K_e n\omega_o+R I_{\rm req},\qquad
        I_{\rm cap}=\max\!\left(0,\min\!\left[I_{\rm peak},\frac{V-K_e n\omega_o}{R}\right]\right)`,
       tex`\tau_{\rm cap}=\min\!\left(\tau_{\rm gear},\;\eta n\max(0,K_t I_{\rm cap}-J_m n\alpha_o)\right)`);
    p('峰值电流决定低速平台，反电动势决定高速斜边。减速器允许的输出力矩还会把平台削平。图里输出力矩降到零时，连要求的转子加速度都可能做不到。');
    chapter('heat','峰值通过后，还要算一整段动作');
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
      ['同一台电机从 24 换到 48，输出端反射惯量变成几倍？',['两倍','四倍','一半'],1,'动能里的角速度要平方。'],
      ['实测支撑段一直有电流，脉冲外按零计算会怎样？',['低估平均铜耗','只影响峰值电压','不会影响热评估'],0,'每段电流的平方都要按时间累计。'],
      ['转速很高，电流环追不上需求，先用什么判断电压是否够？',['只看空载转速','计算反电动势与电阻压降之和','只看额定功率'],1,'还要为实际驱动损失和电感压降留量。']
    ],driveSource,['maxon · 电机数据与工作范围','https://www.maxongroup.com/medias/sys_master/8798985748510.pdf?attachment=true'],
       ['maxon · I²t 与绕组保护','https://support.maxongroup.com/hc/en-us/articles/4412763373970-maxon-controllers-I2t-Limitation-Motor-winding-protection'],
       ['核对关节摩擦与惯量','read.html?course=actuator-sysid']);
    return;
  }

  if(key==='dynamics'){
    lab('让两根杆走相同路径，快一倍要多大力矩？',
      '把髋固定在支架上，腿悬空。给定两个角和它们随时间的变化，反推电机必须提供的力矩。髋角从竖直向下量起，逆时针为正。膝角是小腿相对大腿的角度。所有两维读数按髋、膝排列。',
      '先慢放一周期，再固定相位 90°，把频率从 0.75 调到 1.5 Hz。重力项保持不变，惯性项随频率平方放大。改变负载，观察髋和膝哪一侧的峰值增加更多。');
    p('教学参数为均匀杆，大腿 0.40 m、4 kg，小腿 0.36 m、3 kg。末端配重点质量可调。没有接触、摩擦或电机惯量。动画只按指定角度运动，右图没有执行器限幅。');
    h('为什么玄盾伸直时也有重力矩？');
    p('点「竖直下垂」，均匀杆的质心都在髋轴正下方。玄盾的各段质心有偏置，重力作用线可能错开关节轴。三维读数逐段计算质心加速度和绕质心的转动力矩，再投影到髋、膝两轴。末端配重放在玄盾踝俯仰轴心。');
    p('再比较「水平静止」和「玄盾髋限位」。图中髋角 90° 对应模型左髋 −90°，超过 −76° 的下限。此时只有均匀杆继续计算。换到 76° 后就能在同一角度比较两种模型。');
    chapter('derive','从质心轨迹推到质量矩阵');
    p('取水平向右为 x，竖直向上为 z。记 q₁ 为髋角，q₂ 为膝角，rᵢ = lᵢ/2。先写每个质心和末端的位置。');
    eq(tex`e(\theta)=(\sin\theta,-\cos\theta)^\top,\qquad p_1=r_1e(q_1)`,
       tex`p_2=l_1e(q_1)+r_2e(q_1+q_2),\qquad p_L=l_1e(q_1)+l_2e(q_1+q_2)`);
    p('每根杆同时平移和自转。均匀细杆绕自身质心的转动惯量是 mᵢ lᵢ²/12。令 u、v 分别为髋、膝角速度，小腿的绝对角速度就是 u + v。L 表示末端点质量。');
    eq(tex`T=\tfrac12\sum_{i=1,2,L}m_i\|\dot p_i\|^2+
       \tfrac12 I_1u^2+\tfrac12 I_2(u+v)^2,\qquad V=g\sum_i m_i z_i`);
    p('速度平方展开时，两个方向导数的内积为 cos q₂。整理为 u²、u(u+v)、(u+v)² 三项。A 汇总绕髋的第一段惯量，B 是小腿与末端绕膝的惯量，C 决定姿态相关的耦合。');
    eq(tex`A=\tfrac13m_1l_1^2+(m_2+m_L)l_1^2,\quad B=(\tfrac13m_2+m_L)l_2^2,\quad C=(m_2/2+m_L)l_1l_2`,
       tex`2T=Au^2+2C\cos q_2\,u(u+v)+B(u+v)^2=\dot q^\top M\dot q`,
       tex`M=\begin{bmatrix}A+B+2C\cos q_2&B+C\cos q_2\\ B+C\cos q_2&B\end{bmatrix}`);
    p('M 对称，行列式为 AB − C² cos² q₂。两根杆在本例都有质量和长度，所以 M 正定。即使膝盖不加速，髋加速度也通过 M₂₁ 影响膝力矩。');
    h('为什么还要加速度耦合项和重力项');
    eq(tex`\frac{\mathrm d}{\mathrm dt}\frac{\partial(T-V)}{\partial\dot q}
           -\frac{\partial(T-V)}{\partial q}=\tau=M\ddot q+c+G`,
       tex`c=C\sin q_2\begin{bmatrix}-2uv-v^2\\u^2\end{bmatrix},\quad
       G=\begin{bmatrix}g_1\sin q_1+g_2\sin(q_1+q_2)\\g_2\sin(q_1+q_2)\end{bmatrix}`);
    p('这里 g₁ = (m₁/2 + m₂ + mL) gl₁，g₂ = (m₂/2 + mL) gl₂。对 q₁ 方程，动能本身不含 q₁，但动量里的 cos q₂ 随时间变化，给出 −C sin q₂·v(2u+v)。重力项用势能对角度求导。');
    p('点「水平静止」。膝只托住小腿，力矩为 3 × 9.81 × 0.18 ≈ 5.30 N·m。髋还要托住大腿，力矩为 9.81 × (4 × 0.20 + 3 × 0.58) ≈ 24.92 N·m。');
    chapter('algorithms','RNEA、CRBA 和 ABA 各回答什么');
    rows(['已知量','要求的量','递推方式'],
      ['位置、速度、加速度','RNEA 求力矩','由根到末端传播速度和加速度，再由末端到根累计刚体受力与力矩，投影到关节轴'],
      ['位置','CRBA 求 M','把子树惯量变换到父坐标系并合成，按关节运动方向装配矩阵'],
      ['位置、速度、力矩','ABA 求加速度','由外向内消去子关节加速度，得到关节化惯量与偏置力，再由内向外回代']);
    p('小例子里可以直接解线性方程。下面只演示 ABA 中消去未知量的思想。真正的 ABA 在树上递推，避免显式组装整块质量矩阵。');
    eq(tex`b=\tau-c-G,\qquad \ddot q_1=\frac{b_1-M_{12}b_2/M_{22}}{M_{11}-M_{12}^2/M_{22}},
      \quad\ddot q_2=\frac{b_2-M_{21}\ddot q_1}{M_{22}}`);
    sample('NumPy · 水平伸直时，给髋额外 1 N·m',`import numpy as np
M = np.array([[1.2549333333333337, .3456], [.3456, .1296]])
G = np.array([24.9174, 5.2974])
tau = G + np.array([1., 0.])
ddq = np.linalg.solve(M, tau - G)
print(ddq)  # [ 3. -8.] rad/s²
np.testing.assert_allclose(M @ ddq + G, tau)`);
    p('复算动画时用 q₁ = q₁₀ + Aₛ sin φ、q₂ = q₂₀ − Aₛ sin(2φ)/2，φ = 2πft，摆幅 Aₛ 换成弧度。人形落脚后还要计入接触力 Jᵀλ，浮动基座的六个速度方向没有直接驱动，不能把固定髋模型直接搬过去。');
    end([
      ['悬腿静止时，重力矩一定为零吗？',['一定','取决于重力作用线与关节轴'],1,'水平伸直时重力矩就很大。'],
      ['给定姿态、速度和电机力矩，要算无约束加速度，用哪个？',['ABA','RNEA','CRBA 单独就能算完'],0,'ABA 直接做无约束前向动力学。'],
      ['保持路径和相位不变，频率加倍，速度项 c 如何变化？',['两倍','四倍','不变'],1,'这一模型的 c 由两个角速度的乘积构成。']
    ],['Modern Robotics §8.1 · 拉格朗日动力学',mr+'chapter-8-1-lagrangian-formulation-of-dynamics-part-1-of-2/'],pin,
      ['Pinocchio · 正逆动力学练习','https://gepettoweb.laas.fr/doc/stack-of-tasks/pinocchio/devel/doxygen-html/md_doc_d-practical-exercises_4-dyn.html']);
    return;
  }

  if(key==='balance'){
    lab('推一下机器人，脚还来得及迈出去吗？',
      '从静止开始，水平冲量瞬间改变速度。看看三个点怎样移动。若捕获点落在原来的支撑区内，就把压力中心移到它下方。越界时先用脚尖或脚跟挡一下，再试着一步落在新的捕获点。',
      '依次试「脚内恢复」「及时迈步」「出脚太晚」「低摩擦」。滑动时间可以停在换脚前后比较。为了分清几何和受力约束，图中始终画出理想需求，即便实际达不到。');
    p('玄盾对照把各连杆质量相加，按质量加权求零位质心。地面取左脚碰撞盒的最低面，支撑半长取接触角点沿前进方向跨度的一半。把这段支撑区居中，再让初始质心投影落在中心，沿用图中的对称假设。点「带入玄盾零位（取整）」可按滑块精度试算，三维区的对照读数保留原始精度。');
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
    chapter('capture','为什么等 100 ms，落脚点就变了');
    p('将状态组合成两个长度量。ξ 对应发散分量，也叫瞬时捕获点。另一个分量 ζ 会向固定的 p 衰减。');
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
    p('默认初始捕获点在前方 14.28 cm，原支撑半长 10 cm。等 280 ms 后需迈到约 21.41 cm。再迟 100 ms，目标就超过 26 cm。若设步长上限 25 cm，晚落地的方案便不成立。');
    p('图中用理想新脚中心作为目标，未利用新脚内的额外 CoP 调节。最低摩擦系数取初始、切换前与切换后三个时刻所需 |x−p|/h 的最大值。固定 p 时，|x−p| 在每个光滑段内是凸的，切换后又单调衰减。实际可恢复范围还取决于摆腿速度、脚底尺寸、角动量和地形。');
    end([
      ['刚受推时，质心仍在脚上方就一定能不迈步恢复吗？',['能','还要看水平速度和摩擦'],1,'捕获点包含速度，不能仅靠质心投影判断。'],
      ['ξ 已越过脚尖，p 固定在脚尖。ξ 与脚尖的距离随时间怎样变？',['按指数增长','线性增长','恒定'],0,'发散分量的时间常数是 1/ω。'],
      ['双脚腾空时，足底 CoP 应怎么记录？',['沿用上一帧','写零','标记无效'],2,'法向力为零时比值无定义。']
    ],tedrake,['Pratt 等 · Capture Point，2006','https://www.cs.cmu.edu/~cga/legs/Pratt_Goswami_Humanoids2006.pdf'],
      ['Modern Robotics · 摩擦锥',mr+'12-2-1-friction/'],['对照 IMU 与重力方向','read.html?course=humanoid-imu']);
    return;
  }

  lab('双脚不动，手往前伸，骨盆该往哪边移？',
    '手去拿前面的重物，前脚会越来越吃力。点「重物远伸」，看蓝点被哪条边拦住。再点「双脚站宽」，对比能否够到。拖动优先级开关，用同一个目标比较严格优先和加权折中。',
    '这是双支撑、准静态、平面两变量的可复算问题。脚和手的位置用几何逆解画出，负载和压力中心由力平衡计算。先解这个小问题，再看浮动基座控制器需要补哪些变量。');
  p('三维对照保留教学解的骨盆位移，按玄盾的杆长和关节限位近似摆出同一任务。把目标拉近，观察肘部受限时手的位置偏差。再用显示姿态下各连杆的模型质心坐标和左手负载，绕计划支撑中点取矩。所得压力中心只复核这帧姿态，不参与上图优化。');
  chapter('derive','把任务写成雅可比，再看看剩下的自由度');
  p('取两脚中点为原点，前脚在 +b、后脚在 −b。骨盆和肩保持竖直对齐。s 是骨盆的水平位移，a 是手相对肩的水平伸距，两者均用米。手高度固定在肩下 0.20 m，肩高 1.22 m。');
  eq(tex`q=(s,a)^\top,\quad x_h=s+a,\qquad J_h=\frac{\partial x_h}{\partial q}=[1\;\;1],\quad
     \dot x_h=J_h\dot q`);
  p('例如手要向前 10 cm，骨盆前移 5 cm、手相对肩再伸 5 cm，可以满足任务，也使两项增量的平方和最小。现在让骨盆后退 2 cm，同时让手相对肩再伸 2 cm，手的世界坐标不变。这就是零空间运动。');
  eq(tex`J_h^+=\tfrac12[1\;\;1]^\top,\qquad
    N=I-J_h^+J_h=\tfrac12\begin{bmatrix}1&-1\\-1&1\end{bmatrix},\quad J_h N=0`,
    tex`\dot q=J_h^+\dot x_h^*+N\,v_{\rm post}`);
  p('这里变量都是长度，采用欧氏最小范数。一般 WBC 同时含角度和位移，权重与单位需要明确。接近奇异时可加阻尼，但阻尼逆构造的 N 一般不再严格满足 JN = 0。逐轴截断也可能破坏高优先级任务。');
  h('从每只脚至少保留 5% 总重得到斜边');
  p('将身体 35 kg 集中在骨盆水平位置，手部载荷为 m，肢体自身质量忽略。两脚只提供竖直法向力。对中点取矩再求解两个脚的载荷。');
  eq(tex`\rho=\frac{m}{35+m},\quad p=\frac{35s+m(s+a)}{35+m}=s+\rho a,\qquad W=(35+m)g`,
    tex`F_++F_-=W,\quad b(F_+-F_-)=Wp,\qquad F_\pm=\tfrac W2(1\pm p/b)`);
  p('每只脚承担不少于 0.05W，等价于 |p| ≤ 0.9b。这是本题选取的载荷余量。图里的青色区域还要求 |s| ≤ 0.14 m，−0.05 ≤ a ≤ 0.55 m。腿两段各 0.45 m，髋高 0.72 m，臂两段各 0.30 m。仅按两圆相交固定弯曲分支作图，没有考虑关节限位和自碰。');
  chapter('qp','同一个多边形，两种求解目标');
  h('严格优先 · 先保手，再选姿态');
  p('把多边形上所有顶点的 s + a 算一遍，就得到可达区间的两端。先把目标 d 投到这个区间得到 d*，再在直线 s + a = d* 上尽量保持直立与放松姿态。');
  eq(tex`\min_{s+a=d^*}\;w_s s^2+(a-a_0)^2,\quad a_0=0.18,\qquad
       s_{\rm free}=\frac{d^*-a_0}{1+w_s}`);
  p('将 a = d* − s 代入约束，求出 s 允许的线段。把无约束最优值夹到线段内，就得到严格优先解。');
  h('加权折中 · 同时惩罚手误差和姿态偏移');
  eq(tex`\min_{(s,a)\in\mathcal P}\;12(s+a-d)^2+w_s s^2+(a-0.18)^2`);
  p('这是正定二次规划。先测试无约束驻点。若越界，逐条边令 q = q₀ + tΔq，代入代价后成为一元二次函数，把最优 t 限到 [0,1]，最后取代价最小的候选。有限权重会允许手部误差，即便目标在可行域内。');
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
