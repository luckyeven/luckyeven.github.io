import {table, cards, listing} from './gait.js?v=bam1';
import {replay, motorLab, frictionLab, compareLab} from './bam-labs.js';

const root='read.html?course=microduck-bam';
const paper='read.html?paper=2410.08650';
const library='read.html?repo=Rhoban%2Fbam';
const train='read.html?repo=pollen-robotics%2Fmicroduck_rl';
const robot='read.html?repo=pollen-robotics%2Fmicroduck';
const commit='7aa9bb8c2d6d926fb60972e3de121893a3d7d6ec';
const training='5cb94acc14fdaeca0e0e2b20e076b18761db0aaf';
const src='https://github.com/Rhoban/bam/blob/'+commit+'/bam/';
const rl='https://github.com/pollen-robotics/microduck_rl/blob/'+training+'/';
const cfg=rl+'src/mjlab_microduck/';
const rt='https://github.com/pollen-robotics/microduck/blob/e104504712a838519c437491c4b5540d5b4386c4/duck-control/src/';
const text=String.raw;

export function renderBam(view,data,{section,link,el,meta}) {
  const isCourse=view==='course';
  const isPaper=view==='paper';
  const isCode=view==='library';
  const isTrainer=view==='training';
  const isRuntime=view==='runtime';
  const refs=(area,...rows)=>cards(area,link,rows);
  const p=(area,...ss)=>area.append(...ss.map(s=>el('p',s)));
  const h=(area,s)=>area.append(el('h3',s));
  const part=(id,title,...lines)=>{
    const box=section(id,title);
    box.classList.add('bam-section');
    p(box,...lines);
    return box;
  };
  const math=(area,...formulas)=>{
    for (const tex of formulas) {
      const box=el('div',tex,'math-display');
      box.dataset.tex=tex;area.append(box);
    }
  };
  const download=()=>{
    const a=link('下载单摆实验脚本','examples/microduck_bam.py');
    a.download='microduck_bam.py';
    return a;
  };
  if(isCourse)meta.append(link('单摆回放','#replay'),link('M6 公式','#friction'),link('训练源码','#training'));
  else meta.append(link('MicroDuck · BAM 实战课',root));

  if(isCourse){
    const intro=part('method','先分清策略和舵机各做了什么',
      'MicroDuck 是一台小型双足机器人。策略每 20 ms 决定一次目标关节位置。目标交给舵机后，还要经历通信等待、位置环、驱动电压、传动阻力和外部负载。两条腿同时发力时，共用电池的电压也会变。',
      'BAM 的全名是 Better Actuator Models。它用辨识出的参数描述执行器，回答“这个目标给到这只舵机，下一刻能产生多少力矩”。PPO 仍然负责更新策略。换上 BAM 后，相同动作在仿真中产生的下一帧状态和奖励都可能变化。');
    table(intro,[['在这一层看什么','信号与单位','先检查哪个现象'],
      ['策略输出','动作 a、默认角 q₀、目标角 q*（rad）','零动作时左右腿是否回到预期姿态'],
      ['传输与反馈','到达时间、编码器位置、角速度','目标何时改变，反馈在何处采样'],
      ['舵机与传动','占空比、电压、力矩、摩擦上限','换向时是否限流，低速时能否起动'],
      ['物理求解器','惯量、重力、接触、实际关节角','悬空与承重时最早在哪一帧分叉']]);
    p(intro,'下文锁定 microduck_rl 5cb94ac 和它的 uv.lock 中的 BAM 7aa9bb8。MG 指项目中配套特定固件的金属齿轮版本。文中的电压、增益和摩擦参数属于这套仿真配置，不能直接当作新机器人的硬件额定值。');
    refs(intro,['论文里的六种模型',paper],['BAM 库',library],['MicroDuck RL',train],['实机运行时',robot]);
  }

  if(isCourse||isTrainer){
    const live=part('replay','逐帧看一次换向',
      '把一个 80 g、半径 2 cm 的实心球放在转轴下方 15 cm，忽略杆的质量。目标从 0 跳到 0.9 rad，再反向至 −0.55 rad，最后回零。橙色虚线是下发目标，绿色线是经过队列的目标，蓝色是仿真角。图中位置和速度取自每个物理步开始时，力矩是这一拍即将使用的值。');
    replay(live,data.traces);
    h(live,'先点「换向」，再向前走四帧');
    p(live,'默认组在 540 ms 收到新目标。延迟队列还在输出 +0.90 rad，关节角约 +0.812 rad，位置误差仍然为正。到 560 ms，误差变成约 −1.362 rad，电机力矩从约 +0.053 跳到 −0.605 N·m。角度不会立即反号，摆球在 685 ms 才穿过零位。',
      '把时间停在 560 ms，再切到 30 ms 延迟。此刻两组力矩方向相反。只看 50 Hz 采样点，很容易把 10 ms 的迟到误判成增益或关节方向错误。');
    table(live,[['只改变一项','220 ms 的角度','反向后首次过零'],
      ['基准 · 金属齿轮、7.4 V、20 ms','0.387 rad','685 ms'],['去掉延迟','0.484 rad','665 ms'],
      ['延迟增至 30 ms','0.336 rad','695 ms'],['供电改为 6.5 V','0.344 rad','690 ms'],['换塑料齿轮参数组','0.335 rad','690 ms']]);
    p(live,'曲线由 MuJoCo 3.10.0 和锁定版本的 BAM 在 CPU 上离线生成，每组 281 帧。实验固定供电和延迟，单轴无接触、无齿隙。塑料组同时改变了电机和传动参数，无法单凭这组数据分离齿轮材料的影响。');
    live.append(download());
    refs(live,['本机复现实验',root+'#code'],['查看 5 组逐帧数据','bam-traces.json']);
  }

  if(isCourse||isCode||isRuntime){
    const v=part('voltage','从角度误差推到电机力矩',
      '用一条简化的腿部指令跟踪变量。若默认角 0.35 rad，策略输出 0.20，动作缩放 1.0，位置目标是 0.55 rad。若延迟队列中的旧目标仍是 0.40 rad，编码器读到 0.37 rad，固件眼里的误差只有 0.03 rad。');
    math(v,text`q^*=q_0+s_a a,\qquad e=q^*_{k-\ell}-q_{\rm enc}`,
      text`d_0=K_{\rm fw}\underbrace{\frac{4096}{2\pi\cdot256\cdot885}}_{g}\, e`);
    p(v,'4096 把一圈分成编码器计数。除以 2π 后得到每弧度的计数。256 是 BAM 为 XL330 采用的经验增益除数，885 把 PWM 数值归一化。三者合起来 g≈0.0028774。固件 P 取 200 时，误差 1 rad 请求约 57.55% 的占空比。这个 200 的量纲和关节刚度 N·m/rad 不同。');
    h(v,'第一步，扣掉共用电池的压降');
    math(v,text`V_k=\max\!\left(V_{\min},V_0-\lambda\sum_j |\tau^{\rm motor}_{j,k-1}|\right)`);
    p(v,'同一机器人各关节上一拍电机力矩先取绝对值再求和，避免左右腿正负力矩相互抵消。7.4 V、压降系数 0.1 V/(N·m)、总量 3 N·m 时，有效电压为 7.1 V。系数是按力矩估算压降的经验量，不能直接作为电池内阻。');
    h(v,'第二步，转速越高，电压还能推多少电流');
    math(v,text`E=k_t\omega,\qquad I=\frac{Vd-E}{R}`,text`\tau_m=k_t I=\frac{k_t V}{R}d-\frac{k_t^2}{R}\omega`);
    p(v,'d 是限幅后的有符号占空比。Vd 是绕组的等效驱动电压。正转时反电动势 E 抵消一部分正向驱动电压，剩余量除以电阻才是模型电流。这里按 BAM 的等效关节侧模型，在 SI 单位里把反电动势常数与转矩常数写成同一个数。直接使用这份参数时无需再乘减速比。',
      '取金属齿轮模型的 kt≈0.35331、R≈2.52383 Ω，供电 7.4 V。误差 0.9 rad 时 d≈0.518。静止时电机力矩约 0.5365 N·m。保持误差不变，把速度改为 +4 rad/s，反电动势升到约 1.413 V，力矩降到 0.3387 N·m。');
    h(v,'第三步，解释 1 A 限流');
    math(v,text`I_{\rm supply}\approx dI,\quad Vd^2-Ed-RI_{\max}\leq 0`,text`d_{\pm}=\frac{E\pm\sqrt{E^2+4VRI_{\max}}}{2V}`);
    p(v,'在理想功率平衡近似下，令电源侧功率 V·I供 等于绕组输入功率 (Vd)·I，得到 I供≈dI。把电流式代入上限条件，移项得到上面的二次不等式。因为 V 为正，允许区间在两根之间。先把 d₀ 裁到两根之间，再裁到 [−1,1]。',
      '以静止为例，E=0 时占空比上限为 √(R·Imax/V)≈0.584。模型供电侧约 1 A 时，等效绕组电流可达约 1.71 A，力矩约 0.605 N·m。直接将力矩截成 kt×1 A 会得到不同的响应。这里用的是 MG 固件的供电侧估计，回馈、电流纹波与热限制还需要额外测量。');
    motorLab(v,data.parameters);
    p(v,'把位置误差改为 1.4 rad，再切换两款舵机。MG 的占空比先受到供电限制。塑料齿轮组采用项目混合模型中未绑定该限制的路径。切回 MG，把速度调成负值，观察反向制动时上下限如何随 E 平移。');
    h(v,'怎样和常用 PD 参数比较');
    math(v,text`K_p^{\rm local}=\frac{k_t V K_{\rm fw}g}{R},\qquad K_d^{\rm elec}=\frac{k_t^2}{R}`);
    p(v,'将未饱和的 d=Kfw·g·e 代回力矩式，就得到局部等效刚度和电气阻尼。MG 在 7.4 V 时分别约为 0.596 N·m/rad 与 0.0495 N·m·s/rad。供电降低会改变前者，目标进入限流区后也不再保持该斜率。机械黏性阻尼另计。');
    refs(v,['XL330 控制律与供电限流',src+'dynamixel/actuator.py#L79-L155'],['电机力矩实现',src+'actuator.py#L271-L292'],['共用电池压降',src+'mjlab.py#L600-L628']);
  }

  if(isPaper){
    meta.append(link('行走训练分析','#walking'),link('行走论文索引','read.html?course=train-gait#gait-papers'));
    const study=part('method','论文想分辨哪几种误差',
      '给关节同一条往返指令，比较空载与挂重两次轨迹。若差距只来自转动惯量，加速阶段应最明显。若很慢地反向仍出现长平台，而负载越大平台越长，就需要检查静摩擦和传动受力。作者用可更换质量和力臂的单摆构造可区分这些效应的记录。',
      '细读原文时分开看两个实验。第一组在单轴日志上辨识并验证模型，第二组将同一套参数放进双转动关节的机械臂。第二个关节运动会改变第一个关节感受到的负载，因此能检验模型在多体耦合下是否依然有效。');
    table(study,[['看原文哪里','要找的关系','为什么影响迁移'],['式 4 与算法 1','本步停住需要的力矩和可用摩擦上限','起步前的静摩擦不能只取速度符号'],['表 I 与第 V 节','改变质量、摆长和增益，设计四类轨迹','单一正弦难以分开惯量、阻尼和摩擦'],['图 5 与图 7','单摆留出误差和双关节误差的排序','单轴最优模型移到整机后可能改变排名']]);
    p(study,'论文测的是 MX-64、MX-106 和两种减速配置的 eRob80。下面列出 MicroDuck 的 XL330 参数作为后续工程应用，避免把论文的误差改善倍数套到这台双足机器人上。');
  }

  if(isCourse||isCode||isPaper){
    const f=part('friction','从库仑摩擦走到 M6',
      '把摩擦拆成两部分。B 是在当前速度和负载下，求解器可用的非黏性阻力矩上限，单位 N·m。b 是黏性阻尼系数，速度越大，b|ω| 越大。上限为 0.1 N·m 时，若只需 0.02 N·m 就能保持静止，关节只需抵消这 0.02 N·m。');
    table(f,[['模型','在黏性项之外怎样建模','用什么动作区分'],['M1','常量库仑上限 C','改变匀速速度，看残差是否仍与速度有关'],['M2','C 加低速 Stribeck 增量','从很慢加速到匀速，再减速穿过零点'],['M3','C 加正比于 |τₑ−τₐ| 的载荷项','同速度换两种质量'],['M4','同时考虑低速效应与载荷，载荷也影响低速增量','轻载和重载分别慢速换向'],['M5','电机侧和外载侧用不同系数','抬起负载与负载反推分别测试'],['M6','在 M5 上增加分支选择的低速二次项','比较多级载荷下的起动及反驱平台']]);
    h(f,'同一对力矩，六套参数各算一次');
    p(f,'BAM 在这个版本中为塑料齿轮 xl330 提供了六份独立辨识的参数，金属齿轮 MG 只提供 M6。下面统一用塑料齿轮模型，横条长度表示非黏性摩擦上限，单位 N·m。每格均由原库的 compute_frictions 计算。');
    compareLab(f,data.friction);
    p(f,'先保持零速，切换驱动占优和反驱占优。两组 |τₑ−τₐ| 都是 0.65 N·m，M3 和 M4 各自的输出不变，M5 与 M6 却能分辨两种受力。再提高转速，看低速增量退去。各模型使用不同的拟合结果，条形更长只代表阻力上限更大，不能按长短给准确度排名。');
    refs(f,['六份 XL330 参数','https://github.com/Rhoban/bam/tree/'+commit+'/bam/params/xl330']);
    h(f,'读公式时先标好力矩的时间戳');
    p(f,'以下按 MicroDuck 锁定的 BAM 实现书写。a 表示上一次求解后的执行器广义力，e 表示外载广义力。这里用下标 a、e 区分力矩来源。两者都以关节正方向为正。ω 为当前关节速度，S 控制低速增量。');
    math(f,text`S=\exp[-(|\omega|/\omega_s)^\alpha]`,
      text`L=|c_e\tau_e-c_a\tau_a|,\quad L_s=|s_e\tau_e-s_a\tau_a|`,
      text`B=C+L+S(C_s+L_s+Q)`);
    p(f,'零速时 S=1，速度达到 ωs 时 S=e⁻¹≈0.368。α 决定从高阻力区落下来的陡峭程度。L 和 Ls 先做带符号的加减再取绝对值。若先把两个力矩都取绝对值，就会丢失同向助推与相向对抗的区别。');
    h(f,'二次项为什么要选边');
    math(f,text`Q_{\rm CPU}=\begin{cases}c_{e2}\tau_e^2&\text{异号且 }|\tau_a|>|\tau_e|\\c_{a2}\tau_a^2&\text{异号且 }|\tau_e|>|\tau_a|\\0&\text{其他}\end{cases}`);
    p(f,'驱动力占优时用外载的平方，外载占优时用电机侧的平方。系数单位是 1/(N·m)。这里的分支按力矩大小与符号判断，实际机械功流向还要看速度。任一力矩为零时，被平方的小量也为零。',
      '同一锁定版本的两条实现有一处差异。NumPy 的 compute_frictions 要求符号不同且大小严格不等。mjlab 的二次项只按大小分支，相等时走另一支，没有同号屏蔽。下方按两份源代码分别计算，Warp 一栏是公式复算。');
    frictionLab(f,data.parameters);
    p(f,'用默认 MG 案例复算。τₐ=0.40、τₑ=−0.25 N·m，ω=0.1 rad/s。基础项约 0.00984，载荷项 0.10635，低速增量 0.11208，带权二次项 0.00021，合计约 0.22848 N·m。把外载改为 +0.25，两条实现相差约 0.000211 N·m。差异会随速度和载荷变化，需通过回放衡量它对轨迹的影响。');
    h(f,'为什么关节会停住');
    math(f,text`J\,\frac{\omega_{k+1}-\omega_k}{\Delta t}=\tau_m+\tau_e+\tau_f`,
      text`\tau_{\rm req}=-J\omega_k/\Delta t-\tau_m-\tau_e`,
      text`F=B+b|\omega_k|,\quad \tau_f=\mathrm{clip}(\tau_{\rm req},-F,F)`);
    p(f,'在单自由度参考积分器里，令下一步速度为零，就能解出所需摩擦力矩。若 J=0.004 kg·m²，ω=0.1 rad/s，Δt=0.005 s，驱动与外载的合力矩为 +0.03 N·m，那么需要 −0.11 N·m 才能停住。若 F=0.08，下一步速度仍有 0.0375 rad/s。若 F=0.14，实际只施加 −0.11 N·m。',
      '这是对 BAM 单摆参考算法的解释。接入 MuJoCo 时，B 和 b 分别写入摩擦约束和阻尼字段，接触、关节限位与多体耦合由引擎求解。不能先手动减去整份阻力再让引擎减一次。');
    refs(f,['CPU 分支',src+'model.py#L114-L197'],['Warp 分支',src+'mjlab.py#L440-L496'],['单摆的停转处理',src+'simulate.py#L40-L80']);
  }


  if(isCourse||isCode||isPaper){
    const fit=part('fit','怎样辨识一套能迁移的参数',
      '单摆的好处是负载可计算。令 θ 从竖直下垂起算，末端集中质量为 m，摆长为 l，重力矩为 −mgl sinθ，绕轴惯量约为 ml²。质量翻倍时两者都翻倍，摆长翻倍时重力矩加倍、惯量变成四倍。把两种变化分开采集，能帮助区分惯量和负载相关摩擦。真实摆杆还要计入杆自身质量、质心和转动惯量。');
    table(fit,[['原文第 V 节的轨迹','主要观察量','防止哪两项互相冒充'],
      ['定幅、频率渐增的往复','幅值衰减和相位差','等效惯量与命令延迟'],
      ['慢摆叠加小幅快速摆动','小运动有没有穿过低速阻力区','小幅死区与普通黏性项'],
      ['缓慢抬升再下降','反驱开始位置、平台持续时间','传动负载项与方向无关的常量摩擦'],
      ['抬升后释放的台架记录','比较驱动参与和释放时的衰减','电气反电动势与机械黏性阻尼']]);
    h(fit,'从日志复算一次目标函数');
    math(fit,text`\mathrm{MAE}=\frac{1}{T}\sum_{t=1}^T |q_t^{\rm sim}-q_t^{\rm log}|`);
    p(fit,'记录每次试验的质量、摆长、零位、增益、电压、目标角、编码器角与时刻。给候选参数初始化同一个状态，重放目标，再按采样时刻比较角度。控制误差要用仿真当前角重算。每一帧都把实测角写回仿真，会掩盖动态误差积累。');
    listing(fit,'Python · 相同平均误差也可能对应不同故障',`measured = [0., .1, .2, .3, .3]
lagged   = [0., 0., .1, .2, .3]
offset   = [.06, .16, .26, .36, .36]
for q in (lagged, offset):
    err = [a-b for a,b in zip(q, measured)]
    mae = sum(map(abs,err)) / len(err)
    print(round(mae,3), [round(x,3) for x in err])`);
    p(fit,'两组 MAE 都是 0.06 rad。第一组只在运动段落后，停下来就追上了。第二组的偏差始终是 +0.06 rad。把这一张平均分拆成静止、换向、匀速和承重四段，再分别比较峰值、时间差和稳态偏置。');
    h(fit,'读懂论文的改善倍数');
    p(fit,'原文用 CMA-ES 搜索参数，日志按 75% 和 25% 划分辨识与验证。图 5 中，每种执行器的最佳模型相对库仑加黏性基线，MAE 的比值如下。把“误差小了几倍”换算成降幅时，用 1−1/比值。');
    table(fit,[['单摆对象','基线 MAE / 最佳 MAE','相对降幅'],['MX-64','2.93','约 66%'],['MX-106','2.02','约 50%'],['eRob80:100','2.34','约 57%'],['eRob80:50','1.51','约 34%']]);
    p(fit,'图 7 的两关节机械臂给出了不同的选择。Dynamixel 组合上 M4 表现最佳，eRob80 组合上 M6 最佳。比较新关节时，保留未参与辨识的负载和增益，再留一组整腿动作。只有在这些条件下也改善，才值得保留更复杂的摩擦项。');
    if(isCode||isPaper){
      h(fit,'怎样沿着 bam.fit 读一次搜索');
      p(fit,'Logs 从目录读取已经处理的 JSON。用 --validation_kp 指定一个确实存在的增益值时，split 会把该增益的整批日志移出训练集。这是按增益留出的测试，与论文给出的固定比例划分是两种实验。objective 先创建模型，再向 Optuna 请求待优化参数，最后由 compute_score 做仿真和误差统计。',
        '若用 --reset_period 缩短连续模拟窗口，初期更容易看出局部拟合效果。最终要再做不周期复位的完整回放。输出文件每次取新名字，便于和上一次试验比较。');
      refs(fit,['日志字段与按增益切分',src+'logs.py#L17-L61'],['目标函数与参数搜索',src+'fit.py#L51-L111'],['闭环回放',src+'simulate.py#L82-L155']);
    }
    refs(fit,['原文图 5 和图 7','https://arxiv.org/pdf/2410.08650#page=6'],['电机与关节参数辨识','read.html?course=actuator-sysid']);
  }

  if(isCourse||isCode){
    const code=part('code','动手复现单摆实验',
      '将脚本保存到一个空目录，在该目录执行下面的命令。实验使用 Python 3.12、MuJoCo 3.10.0 和 BAM 指定提交。单摆采用绕负 y 轴的铰链，正角向右。MJCF 中直接放力矩电机，位置环由 BAM 计算。');
    code.append(download());
    listing(code,'终端 · 建立独立 CPU 环境',`python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install numpy colorama mujoco==3.10.0
git clone https://github.com/Rhoban/bam.git
git -C bam checkout --detach `+commit+`
export PYTHONPATH="$PWD/bam:$PWD"
python microduck_bam.py --case base --csv base.csv
python microduck_bam.py --case slow --csv slow.csv`);
    p(code,'--case 可选 base、fast、slow、low、plastic。CSV 以秒、弧度、弧度每秒和 N·m 记录。脚本只创建新文件，第二次运行时换一个输出文件名。去掉 --csv 可以直接在终端看关键帧。');
    listing(code,'Python · 从下载的脚本调用控制器',`from microduck_bam import servo, XML
import mujoco as mj
from bam.mujoco import MujocoController

m = mj.MjModel.from_xml_string(XML)
d = mj.MjData(m)
c = MujocoController(servo("mg", 7.4), "drive", m, d)
mj.mj_forward(m, d)
c.reset(d.qpos)
for k in range(45):
    c.set_q_target("drive", 0. if k < 24 else .9)
    c.update()
    if k in (24, 44):
        print(d.time, d.qpos[0], d.ctrl[0], m.dof_frictionloss[0])
    mj.mj_step(m, d)`);
    p(code,'第一处断点放在 k=24。0.120 秒时 q 仍为零，ctrl 已是 0.53653 N·m，摩擦上限约为 0.01248 N·m。第二处放在 k=44，q 约为 0.38718 rad。注意 update 在 mj_step 前，d.ctrl 此时是指令力矩。若放到积分之后打印，角度和控制量就错开一个子步。');
    h(code,'为什么要把上一拍的摩擦扣掉');
    math(code,text`\tau_e=-q_{\rm bias}+q_{\rm constraint}-q_{\rm friction}`);
    p(code,'式中的 q 项表示 MuJoCo 的广义力数组在目标自由度上的分量。qfrc_bias 带的是动力学方程左侧的偏置项，移到右侧要变号。接触与关节限位都在 qfrc_constraint 里，其中也有上一次施加的自由度摩擦。只扣掉该自由度自身的摩擦约束，才能避免把摩擦再次计入负载。',
      '读 q 的列用 jnt_qposadr，读速度与广义力的列用 jnt_dofadr，写控制用 actuator id。单摆三个编号恰好相同，带浮动基座的机器人上很容易错开。');
    table(code,[['每个物理步','读什么','写什么'],
      ['位置环与电机','本拍到达的目标、当前 q、ω、上一拍总负载','本拍 data.ctrl'],
      ['计算摩擦上限','上一次 qfrc_actuator、外载与当前速度','model.dof_frictionloss'],
      ['机械阻尼','辨识得到的 b','model.dof_damping'],
      ['积分','当前驱动输入和所有约束','新的 q、ω 与求解后的广义力']]);
    p(code,'dof_armature 表示折算到关节侧的附加转动惯量。BAM 控制器构造时已设置它。若原始模型也写了电机转子惯量，应逐项核对最终编译值。单摆实验保留 MuJoCo 的默认摩擦约束设置，MicroDuck 整机回放另设约束刚度和驱动力范围。');
    refs(code,['MujocoController.update',src+'mujoco.py#L103-L173'],['Warp 中的负载与写回',src+'mjlab.py#L630-L672'],['MicroDuck 的电机替换过程',rl+'scripts/infer_policy.py#L93-L156']);
  }

  if(isCourse||isTrainer){
    const setup=part('training','14 个动作，两套参数，一块电池',
      '以 Mjlab-Velocity-Flat-MicroDuck 的经典行走配置为例。动作是相对默认姿态的位置增量，缩放为 1.0。CPU 回放先还原目标关节角，再让延迟队列决定每个 5 ms 物理步实际采用哪条目标。每 4 个物理步才更新一次策略。');
    table(setup,[['配置项','项目设置','读代码时要核对'],
      ['金属齿轮','双侧 hip_pitch、双侧 knee、neck_pitch','共 5 个，xl330m288t-MG / m6，配套 V4 供电侧限流模型'],
      ['塑料齿轮','经典 14 动作中的其余 9 个','xl330 / m6，混合模型里用极大电流上限关掉该限制'],
      ['位置增益','kp_fw = 200','两种型号共享控制律，参数按关节排列'],
      ['供电与压降','6.5–8.2 V，系数 0–0.2，电压下限 6.0 V','按环境共享，压降用上一拍全部电机力矩的绝对值之和'],
      ['命令延迟','3–6 个物理步','15–30 ms，约 0.75–1.5 个策略周期'],
      ['速度任务摩擦倍率','0.9–1.1','按环境缩放摩擦上限，黏性阻尼单列']]);
    p(setup,'在 4096 个环境中，每台机器人有 14 个动作。目标是 [4096,14]，相同关节型号的参数排成 [14]，电压和摩擦倍率是 [4096,1]。末维为 1，就能把同一块电池的有效电压广播给这台机器的全部关节。');
    listing(setup,'NumPy · 为什么不能拆成两块电池',`import numpy as np
tau = np.array([[.3, -.2, .1], [.0, .2, -.1]])
vin = np.array([[7.4], [6.8]])
gain = np.array([[.1], [.2]])
load = np.abs(tau).sum(axis=1, keepdims=True)
voltage = np.maximum(6., vin-gain*load)
print(voltage.shape, voltage.ravel())
print(np.broadcast_to(voltage, tau.shape))`);
    p(setup,'第一台机器的三个关节合计 0.6 N·m，电压是 7.34 V。第二台也是 0.06 V 压降，剩 6.74 V。若把前两个关节和第三个关节各建一个独立电池，第一台就会分别得到 7.35 V 和 7.39 V。此时屈膝的负载不会完整传到颈部。');
    h(setup,'跟着源码看一次实例化');
    p(setup,'① microduck_constants.py 用正则表达式选择 5 个金属齿轮关节。bam_servos.py 用 fullmatch 匹配名称，后命中的配置覆盖先命中的配置。先打印最终关节名与类型，尤其要查重命名后的正则是否仍匹配。',
      '② resolve_joint_models 挑选能兼容两种控制律的执行器作为载体。vectorize_parameters 把每种参数按动作列拼成向量。项目给无供电限流的列填入 10⁶ A 作为数值占位，这个值没有硬件含义。',
      '③ FrictionDRBamActuator 为每个环境保存一份 friction_scale。先计算基础摩擦、低速、载荷和二次项，再乘倍率。直接随机化一次 dof_frictionloss，下一拍就可能被 BAM 重新写入。');
    h(setup,'加齿隙时，一根关节有两个角度');
    math(setup,text`q_{\rm enc}=q_{\rm main}+q_{\rm gap},\quad |q_{\rm gap}|\leq1^\circ`);
    p(setup,'Backlash 任务在每个舵机后串入一个被动铰链，单侧 1°，总游隙 2°。换向时主轴先动了 +0.6°，被动角刚好变了 −0.6°，输出端编码器可以一动不动。若位置环只读主轴，就会提前认为误差已经变小。',
      '这里的位置反馈与策略的关节观测跨过齿隙读取。反电动势和传动摩擦仍用主轴速度。被动轴不增加策略输出维数。时延会整体推迟指令，齿隙更容易在反向时留下空行程。把同向小阶跃和反向小阶跃排在一起，就能初步区分这两类现象。');
    refs(setup,['步态任务与动作缩放',cfg+'tasks/microduck_velocity_env_cfg.py#L266-L279'],['型号和延迟范围',cfg+'robot/microduck_constants.py#L162-L207'],['按关节组装参数',cfg+'bam_servos.py#L30-L100'],['摩擦缩放与齿隙反馈',cfg+'actuator/friction_dr_bam.py#L98-L194'],['被动轴与观测',cfg+'tasks/backlash.py#L42-L72']);
    const run=part('compare','怎样做整机对照',
      '在 Linux 与 CUDA 环境中使用项目自己的 uv.lock。下面是独立的整机工程，和上面的 CPU 单摆环境分开安装。先核对运行目录与依赖，再启动训练。');
    listing(run,'终端 · 训练官方速度任务',`git clone https://github.com/pollen-robotics/microduck_rl.git
cd microduck_rl
git checkout --detach `+training+`
uv sync --frozen
uv run --frozen train Mjlab-Velocity-Flat-MicroDuck --env.scene.num-envs 4096`);
    p(run,'已有导出的行走策略时，将 WALK 指向实际的 ONNX 文件。下面三次回放使用同一份策略。先确认模型对应的命令观测布局，采用新命令布局的模型需同时传入 --new-cmd-obs。回放需要图形环境。');
    listing(run,'终端 · 每次回放只改一个条件',`WALK=./output.onnx
uv run --frozen scripts/infer_policy.py --walking "$WALK" --vin 7.4 --vin-drop-gain 0.1
uv run --frozen scripts/infer_policy.py --walking "$WALK" --vin 7.4 --vin-drop-gain 0.1 --no-bam-delay
uv run --frozen scripts/infer_policy.py --walking "$WALK" --vin 7.4 --vin-drop-gain 0.0`);
    table(run,[['希望验证什么','只改哪里','读什么量'],
      ['命令延迟','第二条回放取消 BAM 延迟','第一步离地时刻、停稳时间、偏航误差'],
      ['电源耦合','第三条回放关闭负载压降','双腿同时发力时有效电压、膝目标误差'],
      ['混合齿轮','在基准回放后加 --plastic-gears','5 个被替换关节的力矩与响应，另看整机压降'],
      ['整体执行器模型','--no-bam 回到 XML 位置驱动','多项机理同时改变，只能当综合对照'],
      ['传动游隙','另训 Mjlab-Velocity-Flat-Backlash-MicroDuck','同向与反向启动差、低速换脚和脚尖擦地']]);
    p(run,'键盘回放适合找现象。要比较数字，应保存同一条带时戳的命令、多组随机种子和同一初态。先固定策略查它依赖什么，再分别重训策略检验哪种建模帮助迁移。仅仅关闭延迟导致的退化，说明策略对时序敏感，不能据此判断真实延迟越大越好。');
    refs(run,['训练和导出命令',rl+'README.md#quickstart'],['锁定版本',rl+'uv.lock'],['延迟队列',rl+'scripts/infer_policy.py#L71-L90'],['每个子步的调用顺序',rl+'scripts/infer_policy.py#L1940-L1950'],['行走日志分组评估','read.html?course=train-gait#evaluation']);
  }


  if(isRuntime||isCourse){
    const live=part('runtime','从仿真走到真实舵机',
      'MicroDuck 的实机代码加载 ONNX，再把动作还原成目标。仿真里那套电机力矩计算由物理舵机和驱动承担。把 BAM 算出的力矩再次叠到位置指令上，会改变训练时的控制结构。');
    table(live,[['核对项','训练或回放','运行时依据'],
      ['动作列','经典行走策略跳过嘴部','obs.rs 区分 61 维观测、14 动作与含嘴部的 65 维观测、15 动作'],
      ['零姿态','按默认关节角恢复目标','model.rs 的参考姿态与训练 HOME_FRAME 逐列对比'],
      ['内部增益','检查回放中 kp_fw 的生效值','bus.rs 中 set_gain 还会把积分和微分增益写成零'],
      ['固件与限流','MG 在位置模式模拟供电侧限流','model.rs 的 CURRENT_LIMIT_MA 为 1000，生效行为取决于固件']]);
    if(isRuntime){
      h(live,'用标签验证关节映射');
      listing(live,'Python · 在离线数组上做散布和回读',`names = ["hip", "mouth", "knee", "ankle"]
policy = ["hip", "knee", "ankle"]
labels = [11, 22, 33]
assert len(set(names)) == len(names)
idx = [names.index(k) for k in policy]
slots = [None] * len(names)
for j,x in zip(idx, labels):
    slots[j] = x
print(slots)
assert [slots[j] for j in idx] == labels`);
      p(live,'这里用 4 个简化的名字做离线示意。读回结果应为 [11, None, 22, 33]，其中 None 表示由另一个模块负责。换成真实模型时，从导出文件和机器人的实际名称表各取一次顺序，核对每个槽位。标签只用于检查数组，不能作为位置下发。',
        '若旧策略正常、新策略换向却突然抖动，先查 ONNX 输入宽度、命令块布局、上一动作和循环状态。再检查当前运行模式下的固件增益与版本。把这些变量固定后，才适合根据低速残差调整 BAM。');
    }
    refs(live,['策略形状检查',rt+'policy.rs#L1-L16'],['动作列映射',rt+'obs.rs#L444-L464'],['电流设置与固件',rt+'model.rs#L151-L154'],['位置环实际写入的增益',rt+'bus.rs#L735-L752']);
  }
  if(isCourse||isTrainer||isRuntime){
    const transfer=part('transfer','迁移到人形机器人的膝踝关节',
      '先画出自己机器人的控制边界。若策略下发目标角，驱动器内部闭合电流环和位置环，辨识对象就包含驱动器。若上位机已经计算 PD 力矩、底层只跟踪电流，则从力矩请求到实际输出开始建模。XL330 的编码器常数、经验除数和供电限流公式只适用于对应控制律。');
    table(transfer,[['症状','先保留的日志','下一次单变量对照'],
      ['悬空摆腿误差随速度增大','目标角、速度、母线电压、实际电流','同一轨迹只改速度，检查电压余量与电流带宽'],
      ['落脚承重后膝盖伸不直','关节角、输出力矩、足底接触、支撑相','比较轻载和重载，查载荷项与持续饱和'],
      ['换向时角度短暂停住','电机轴和输出轴两端时间对齐的角度','比较同向与反向小阶跃，区分齿隙和静摩擦'],
      ['单腿正常，双腿蹬地变软','同一供电支路的同步电压与各轴电流','回放相同动作，比较固定母线和实测电压曲线'],
      ['两边仿真第一拍就分叉','上次力矩、摩擦上限、队列与动作列','固定种子、静态初始条件和去重后的阻尼项']]);
    h(transfer,'先问参数在哪一侧');
    math(transfer,text`N=\omega_m/\omega_j,\qquad J_{\rm reflected}=N^2J_m`);
    p(transfer,'以刚性定传动比为例，转子的动能是 ½Jmωm²。代入 ωm=Nωj，关节侧的等效惯量就变成 N²Jm。若转子惯量是 2×10⁻⁵ kg·m²、传动比为 10，折算后是 0.002 kg·m²。已经在输出侧辨识出的 armature 不再折算。并联踝需要从两个电机到俯仰和横滚的局部雅可比，逐轴乘常数会漏掉耦合。',
      '建议先用台架记录验证模型，再把同一串目标角放到整腿仿真中。最后固定策略和评估命令，比较站立漂移、首步时差、原地转向误差、承力滑速和制动距离。保留未参与拟合的工况，单关节 MAE 和行走结果分开报告。');
    refs(transfer,['关节参数辨识','read.html?course=actuator-sysid'],['MuJoCo 闭环回放','read.html?course=mujoco#closed-loop'],['全向步态验收','read.html?course=train-gait#evaluation']);
  }
  const more=part('bam-links','相关笔记');
  const pages=[['course','MicroDuck · BAM 实战课',root],['paper','扩展摩擦模型论文',paper],['library','BAM 辨识和仿真源码',library],['training','MicroDuck RL 训练源码',train],['runtime','实机运行时与固件',robot]];
  refs(more,...pages.filter(([id])=>id!==view).map(([,name,path])=>[name,path]));
}
