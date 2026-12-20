import {paperPreview} from './b93-practice.js';
const math = String.raw;
const fmt = (x, digits = 3) => Number(x.toFixed(digits)).toString();
const pct = x => fmt(100 * x, 1) + '%';

function topic(name, chapter, formula, read, controls, result, exercise) {
  return {name, chapter, formula, read, controls, result, exercise};
}

export const topics = {
  phase: topic('读懂双脚接触','contact',
    math`\phi_R=(\phi_L+0.5)\bmod 1,\quad c_i=\mathbf 1[\phi_i<d]`,
    '将同一只脚两次落地之间归一化为一个周期。d 是每只脚在地面的时间占比，左右脚相差半周期。两脚都承力叫双支撑，两脚都离地叫腾空。这里画的是理想时序，实际接触还要由传感器判定。',
    [['支撑占比 d',.3,.95,.01,.6],['周期 T（秒）',.4,1.6,.05,.8]],
    (d,t) => '每周期双支撑 '+fmt(t*Math.max(0,2*d-1))+' s，单支撑 '+fmt(t*(1-Math.abs(2*d-1)))+' s，腾空 '+fmt(t*Math.max(0,1-2*d))+' s。',
    '把 d 从 0.6 调到 0.4。双支撑与腾空互换，但单支撑占比相同。判断走或跑时要看两条接触序列。'),
  route: topic('把站立和转向分开','commands',
    math`I_{stand}=\mathbf 1[\|v^*_{xy}\|<0.05]\,\mathbf 1[|\omega^*|<0.10]`,
    '两个条件要同时成立才启用静止项。平移用 m/s，转动用 rad/s。这里用一组教学死区，参数可根据手柄静止噪声重新估计。',
    [['前进 vx（m/s）',-.5,.5,.01,0],['侧移 vy（m/s）',-.5,.5,.01,0],['偏航 ω（rad/s）',-1,1,.05,.6]],
    (x,y,w) => '平移指令幅值 '+fmt(Math.hypot(x,y))+' m/s。当前为'+(Math.hypot(x,y)<.05?(Math.abs(w)<.1?'站立，启用静止项。':'原地转向，关闭静止项。'):(Math.abs(w)<.1?'平移。':'边走边转。')),
    '保持前两项为零，调节偏航。若分类只看平移，原地转向就会和站立共用惩罚。'),
  goal: topic('停到目标位置和朝向','stop',
    math`e=\sqrt{\|p-p^*\|^2+4r^2\sin^2(\Delta\psi/2)}`,
    '在身体周围对称放置半径为 r 的标记点。纯转动造成的位移是弦长，平移和转动的交叉项在求均方时相消。算出的 e 以米计，便于把转角与位置放在同一张图上。',
    [['位置偏差（m）',0,.6,.01,.1],['航向偏差（°）',-180,180,5,90],['标记点半径 r（m）',.05,.5,.01,.2]],
    (d,a,r) => '转角对应弦长 '+fmt(2*r*Math.abs(Math.sin(a*Math.PI/360)))+' m，合成位置误差 '+fmt(Math.hypot(d,2*r*Math.sin(a*Math.PI/360)))+' m。',
    '把位置偏差归零，再将方向转到 90°。半径越大，终点朝向在这个指标里越重要。'),
  delay: topic('控制延迟会落在哪个子步','transfer',
    math`n=\tau/\Delta t,\quad |\Delta q|\approx |\dot q|\tau`,
    '以 5 ms 物理步和 20 ms 策略周期为例。延迟期间关节若近似匀速，旧反馈与当前角度的差可由角速度乘延迟估计。先把毫秒换成秒。',
    [['延迟 τ（ms）',0,80,1,13],['关节速度（rad/s）',0,12,.5,4]],
    (ms,v) => fmt(ms/5)+' 个物理步，约 '+fmt(ms/20)+' 个策略周期。反馈角差约 '+fmt(v*ms/1000)+' rad。',
    '13 ms 介于第 2、3 个物理步之间。分别跑 10 与 15 ms 对照，记录模拟器在哪个子步真正换入指令，别把 13 填成延迟步数。'),
  estimate: topic('测量更准，还是策略更会用','observations',
    math`e_{\mathrm{RMS}}=\sqrt{(1-p)e_s^2+p e_c^2}`,
    '把普通时段和换脚时段拆开。p 是换脚样本占比，两个 e 分别是各时段的速度均方根误差。合并时先对平方按帧数加权，再开根号。',
    [['普通段误差（m/s）',0,.5,.01,.05],['换脚段误差（m/s）',0,1,.01,.45],['换脚帧占比（%）',1,100,1,10]],
    (s,c,p) => '整体速度 RMSE '+fmt(Math.sqrt((1-p/100)*s*s+p/100*c*c))+' m/s，换脚段为 '+fmt(c)+' m/s。',
    '把换脚帧降到 2%，观察总体数字如何掩盖触地误差。要验证估计能否改善控制，还要记录相同步态下的闭环表现。'),
  smooth: topic('微小输入噪声会变成多大动作','rewards',
    math`G=\frac{\|\pi(o+\delta)-\pi(o)\|_2}{\|\delta\|_2}`,
    '固定确定性策略及循环网络的记忆，只改变归一化输入中的一个通道。两次输出的距离除以输入扰动大小，得到该方向的局部放大倍数。',
    [['输入扰动幅度',.001,.1,.001,.01],['动作差的范数',0,.2,.001,.04],['动作缩放（rad）',.1,.8,.05,.25]],
    (d,a,s) => '局部放大倍数 '+fmt(a/d)+'，统一缩放下目标角差的范数 '+fmt(s*a,4)+' rad。',
    '多测几个扰动方向和姿态，单次比值不能充当整个网络的 Lipschitz 上界。'),
  style: topic('风格分如何改变训练方向','imitation',
    math`r_S=\max(0,1-(D-1)^2/4),\quad r=(1-w)r_G+wr_S`,
    '使用最小二乘 AMP 的教学例。D 是判别器原始分数，rG 是任务分，w 是风格权重。先从输出算风格，再对两个分数加权。其他动作先验要按自己的打分函数解释。',
    [['判别分 D',-1.5,1.5,.05,.6],['任务分',0,1,.01,.6],['风格权重 w',0,1,.05,.3]],
    (d,t,w) => {const s=Math.max(0,1-(d-1)**2/4);return '风格分 '+fmt(s)+'，任务贡献 '+fmt(t*(1-w))+'，风格贡献 '+fmt(s*w)+'，合计 '+fmt(t*(1-w)+s*w)+'。';},
    '保持任务分不变，提高风格权重。若总分上升但速度误差不变，提升来自计分方式。'),
  tracking: topic('同一个脚印，换个坐标系会怎样','imitation',
    math`p^b=R_z(-\psi)(p^w-p_{root}^w)`,
    '先减根位置，再绕竖轴反向旋转。下方以世界坐标中根到脚的位移为输入，只移除航向，保留竖直方向。局部位置可比较姿势，世界坐标仍用于检查路线。',
    [['世界 Δx（m）',-.6,.6,.01,.2],['世界 Δy（m）',-.6,.6,.01,.1],['身体航向（°）',-180,180,5,90]],
    (x,y,a) => {const t=a*Math.PI/180;return '机体前向 '+fmt(x*Math.cos(t)+y*Math.sin(t))+' m，左向 '+fmt(-x*Math.sin(t)+y*Math.cos(t))+' m。';},
    '航向 90° 时，世界正 y 对应身体正前。把手和脚用同一基准转换，再分别评估局部动作与全局漂移。'),
  clock: topic('步频、步幅与摆腿时间','contact',
    math`v\approx 2l/T,\qquad T_{swing}=(1-d)T`,
    'T 是同一只脚两次着地间隔，包含左右两步。l 是相邻两次异侧着地的平均前进量，d 是单脚支撑占空比。稳态直行时，周期前进距离约为 2l。',
    [['单步长度 l（m）',.05,.9,.01,.32],['完整周期 T（秒）',.35,1.5,.05,.8],['支撑占比 d',.3,.8,.01,.6]],
    (l,t,d) => '每秒 '+fmt(2/t,2)+' 步，平均速度 '+fmt(2*l/t)+' m/s，每次摆腿可用 '+fmt(t*(1-d))+' s。',
    '缩短周期并同比减小步长，速度仍相近。关节须在更短时间内收腿，比较峰值速度与腾空时间。'),
  optimization: topic('一次更新看见了多少步','baseline',
    math`N=BT,\qquad U=K\lceil N/M\rceil`,
    'B 是并行环境数，T 是每环境采样长度，K 是复用轮数。这里用固定 256 条的小批量 M，保留末批，无提前停止。单条轨迹长度按 50 Hz 计算。',
    [['环境数 B',16,2048,16,128],['每环境步数 T',8,128,8,24],['复用轮数 K',1,10,1,5]],
    (b,t,k) => '共 '+b*t+' 条转移，单条轨迹覆盖 '+fmt(t/50)+' s，合计 '+k*Math.ceil(b*t/256)+' 次梯度更新。',
    '让 B 加倍、T 减半。总样本量没有变化，单条轨迹能覆盖的动作过程却缩短一半。离策略训练另记回放抽样量。'),
  accel: topic('IMU 常偏会怎样积累','observations',
    math`\Delta v(t)=\int_0^t b_a\,\mathrm dt=b_a t`,
    '假设姿态和重力补偿正确，水平加速度仍有常值偏差。即使机器人实际静止，直接积分也会产生不断增长的速度误差。这个试验单独隔离常偏。',
    [['残余偏差（m/s²）',-.1,.1,.005,.02],['积累时间（秒）',0,30,.5,10]],
    (b,t) => '积分速度误差 '+fmt(b*t)+' m/s，累计位置误差 '+fmt(.5*b*t*t)+' m。',
    '将偏差反号，比较误差方向。实际测试再分别引入重力投影误差、振动和起步加速度，观察滤波对延迟的影响。'),
  push: topic('等一步以后还能收回来吗','recovery',
    math`\omega_0=\sqrt{g/h},\quad \xi(t)-p=(\xi_0-p)e^{\omega_0 t}`,
    '假设质心高度 h 恒定、支点 p 固定、忽略角动量率。线性倒立摆满足 ẍ=ω₀²(x−p)，令 ξ=x+ẋ/ω₀ 就可得到一阶发散解。这里从质心正好位于支点上方开始。',
    [['质心高度 h（m）',.4,1.2,.01,.8],['初始侧向速度（m/s）',-.8,.8,.01,.25],['等待时间（ms）',0,350,5,100]],
    (h,v,t) => {const w=Math.sqrt(9.81/h);return '初始偏移 '+fmt(v/w*100,2)+' cm，等待后 '+fmt(v/w*Math.exp(w*t/1000)*100,2)+' cm，放大至 '+fmt(Math.exp(w*t/1000),2)+' 倍。';},
    '把时间从 0 调到 150 ms。实际还要考虑踝力矩、有限脚掌、摆腿可达性和地面运动，这个结果用于估算时间敏感度。'),
  energy: topic('如何公平比较步态能耗','evaluation',
    math`C_{+}=\frac{\sum_{k,j}\max(\tau_{kj}\dot q_{kj},0)\Delta t}{mgd}`,
    '逐关节计算机械功率，保留正功再积分。除以重量与行进距离的乘积得到无量纲正机械运输成本。电池能耗还含驱动损耗和整机用电，需要另测。',
    [['正机械功（J）',10,3000,10,600],['整机质量（kg）',10,100,1,50],['行进距离（m）',1,30,.5,5]],
    (e,m,d) => '每米正功 '+fmt(e/d,1)+' J/m，正机械运输成本 '+fmt(e/(m*9.81*d))+'。',
    '若用功相同、路程减半，运输成本翻倍。原地站立距离接近零，改报平均功率和关节温升。'),
  kinematics: topic('从轴的变化推到足端','model',
    math`\Delta p\approx J(q)\Delta q,\quad J_j=\hat a_j\times(p-o_j)`,
    '取一根转轴作局部检查。a 是世界系转轴方向，o 是轴上一点。足端到轴的垂距为 r，转过微小角度时沿切向移动约 rΔq。旋转方向翻转时切向符号也翻转。',
    [['垂直力臂 r（m）',.01,.9,.01,.3],['微小关节角（rad）',-.1,.1,.005,.02]],
    (r,q) => '局部切向位移约 '+fmt(1000*r*q,2)+' mm，圆弧两端直线距离 '+fmt(2000*r*Math.abs(Math.sin(q/2)),3)+' mm。',
    '先对左腿单轴做正向微扰，再做负向微扰。用正运动学结果核对实际轴号与符号。'),
  load: topic('多一件负载，压力中心要移多少','recovery',
    math`\Delta p\approx F_h h/(mg)`,
    '作静态量级估计。水平外力 Fh 在高度 h 处产生倾覆力矩，脚底合力作用点移动提供反向力矩。假设总法向力约等于重力、没有其他支撑、忽略加速度。',
    [['水平外力（N）',-80,80,2,30],['作用高度（m）',.2,1.6,.05,1],['总质量（kg）',15,100,1,50]],
    (f,h,m) => '外力矩 '+fmt(f*h,2)+' N·m，平衡此力矩所需的有符号力臂约 '+fmt(100*f*h/(m*9.81),2)+' cm。',
    '把力作用点降到原来一半。若需要的位移超出支撑区，还要考虑换脚或其他接触，动态行走需用实际合力与动量变化。'),
  world: topic('模型梯度和物理响应同向吗','imitation',
    math`g\approx[J(a+\epsilon)-J(a-\epsilon)]/(2\epsilon)`,
    '从同一状态对一个动作分量做对称扰动，其他控制量、随机种子与后续控制器相同。用物理仿真回报差估计局部斜率，再与已求出的模型梯度比较。',
    [['正扰动回报',-2,2,.01,.52],['负扰动回报',-2,2,.01,.48],['模型梯度',-5,5,.1,-1]],
    (a,b,g) => {const fd=(a-b)/.02;return '取 ε=0.01，仿真差分 '+fmt(fd)+'，模型梯度 '+fmt(g)+'。'+(g*fd>0?'两者同向。':g*fd<0?'方向相反。':'至少一方为零，无法判定同向。');},
    '触地顺序改变时，中心差分可能跨越动力学切换边界。用多个扰动幅度复查，独立保留接触发生变化的样本。'),
  terrain: topic('地图过期时，台阶边缘移了多远','terrain',
    math`e_{xy}\approx v\Delta t,\quad m=m_0-|e_{xy}|`,
    '在没有运动补偿的直行近似中，感知、推理和传输消耗的时间都会转化为地图相对机体的位置误差。m₀ 取计划落脚时足缘距台阶边界的最近距离。',
    [['前行速度（m/s）',0,2,.05,.8],['地图年龄（ms）',0,300,5,80],['原边距（cm）',0,20,.5,8]],
    (v,t,m) => '沿前进方向已移动 '+fmt(v*t/10,2)+' cm，按最不利方向估计剩余边距 '+fmt(m-v*t/10,2)+' cm。',
    '边距变负表示原有余量无法覆盖这项误差。若做过里程计补偿，应以补偿残差替代原始位移。'),
  support: topic('从踏面宽度扣掉脚掌和误差','terrain',
    math`m=(W-w)/2-|e|`,
    '一维居中落脚模型。W 是可承力表面宽度，w 是脚掌沿同一轴的投影全宽，e 是实际落脚中心相对踏面中心的偏移。余量取左右两侧较小值。',
    [['踏面宽度（cm）',8,45,1,22],['脚掌投影（cm）',5,30,1,12],['落点偏移（cm）',-12,12,.5,3]],
    (w,f,e) => {const m=(w-f)/2-Math.abs(e);return '最窄边余量 '+fmt(m,1)+' cm。'+(m<0?'脚掌投影已越界。':m===0?'恰好贴边。':'在这个方向仍有余量。');},
    '机器人转身时要重新投影脚掌轮廓。足缘在平面内只说明几何可容纳，实际承力还受材料、姿态和摩擦影响。'),
  timing: topic('把延迟换成走过的距离','transfer',
    math`T_{age}=T_{obs}+T_{plan}+T_{hold},\quad d=vT_{age}`,
    '假设各阶段串行。观测传到控制器时已有一定年龄，规划与动作保持又增加等待。以匀速前行估算命令生效前机器人走过的距离。存在并行流水时直接用实测时间戳差。',
    [['观测年龄（ms）',0,150,5,40],['推理与保持（ms）',0,250,5,60],['速度（m/s）',0,2.5,.05,.8]],
    (a,b,v) => '总年龄 '+(a+b)+' ms，约 '+fmt((a+b)/20,2)+' 个 50 Hz 周期，移动 '+fmt(v*(a+b)/10,2)+' cm。',
    '对比均值和最慢 1% 的时间。平均能按时输出，仍可能在切换动作块的某一帧错过落脚时机。'),
  risk: topic('少量成功试验能说明什么','evaluation',
    math`\hat p=k/n,\quad P(\text{零失败}\mid p)=p^n`,
    '假设相同测试分布上独立试验 n 次，每次成功概率为 p。即使真实成功率低于 100%，有限次测试也可能一次都不失败。重复回放同一条确定性轨迹不能当成独立样本。',
    [['假设每次成功率（%）',75,100,.5,95],['独立测试次数',1,200,1,20]],
    (p,n) => 'k 是实际成功次数，预期失败 '+fmt(n*(1-p/100),2)+' 次，一次失败也没看到的概率 '+pct((p/100)**n)+'。',
    '将试验从 20 次提高到 100 次，再分别为直行和转弯统计。样本只来自平地时，增加数量不能回答楼梯表现。'),
  slip: topic('支撑脚相对地面滑了多远','contact',
    math`s=\sum_k c_k\|v_{foot,k}^{xy}-v_{surface,k}^{xy}\|\Delta t`,
    '只累加承力帧。足底接触点与表面速度要在同一坐标系中表示。下方只取一个水平方向，并假设整段速度不变。',
    [['脚部速度（m/s）',-.5,.5,.01,.12],['表面速度（m/s）',-.5,.5,.01,.1],['承力时长（秒）',.05,1,.05,.4]],
    (f,g,t) => '相对滑速 '+fmt(Math.abs(f-g))+' m/s，累计滑移 '+fmt(100*Math.abs(f-g)*t,2)+' cm。',
    '把表面速度调到与脚相同。若使用脚踝原点而非接触点，足底滚动还会带来额外速度。'),
  diversity: topic('一批数据里能看见多少次难例','imitation',
    math`P(N_{rare}=0)=(1-p)^B`,
    '假设每次独立有放回抽取片段，难例比例为 p，批量为 B。只看总时长无法知道里面有多少次后退、转向或失衡恢复。',
    [['难例比例（%）',0,15,.1,1],['独立抽取片段数',8,512,8,64]],
    (p,b) => '平均每批有 '+fmt(b*p/100,2)+' 个难例，整批没有难例的概率为 '+pct((1-p/100)**b)+'。',
    '把 64 个相邻的帧当作 64 个独立片段会高估覆盖。实际采样先抽动作或事件，再抽时间窗。'),
  residual: topic('残差是否用尽了动作余量','imitation',
    math`q_d=\mathrm{clip}(q_{base}+s\Delta a,q_{min},q_{max})`,
    '以位置目标型残差为例。qbase 是底稿，Δa 是归一化修正，s 把修正换成 rad。这里示范允许区间 [−0.6,0.6] rad。给力矩或潜变量加残差时要改成相应单位。',
    [['基础目标（rad）',-.6,.6,.01,.52],['归一化修正',-1,1,.05,.6],['修正尺度（rad）',.05,.6,.05,.25]],
    (q,a,s) => {const raw=q+a*s,cmd=Math.min(.6,Math.max(-.6,raw));return '限幅前 '+fmt(raw)+' rad，输出 '+fmt(cmd)+' rad，实际改动 '+fmt(cmd-q)+' rad。';},
    '调大修正量直到碰到限位。若网络输出继续增加而关节目标不再变化，应分别记录限幅前后动作。')
};

export function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function contactTrace(duty, duration) {
  const graph = el('div', undefined, 'gait-trace');
  for (const [name, offset] of [['左脚', 0], ['右脚', .5]]) {
    const row = el('div', name);
    const track = el('span');
    for (const start of [offset - 1, offset]) {
      const from = Math.max(start, 0);
      const end = Math.min(start + duty, 1);
      if (end <= from) continue;
      const bar = el('i');
      bar.style.left = from * 100 + '%';
      bar.style.width = (end - from) * 100 + '%';
      track.append(bar);
    }
    row.append(track);
    graph.append(row);
  }
  graph.append(el('small', '横轴为 0 至 ' + fmt(duration) + ' 秒，色块代表该脚承力。'));
  return graph;
}

export function lab(area, key) {
  const data = topics[key];
  const box = el('div', undefined, 'gait-lab');
  const formula = el('div', undefined, 'gait-formula');
  for (const tex of data.formula.split(/,\\q?quad /)) {
    const line = el('div', tex, 'math-display');
    line.dataset.tex = tex;
    formula.append(line);
  }
  const heading = el('h3', data.name);
  const controls = el('div', undefined, 'study-controls');
  const result = el('div', undefined, 'gait-output');
  result.setAttribute('aria-live', 'polite');
  const graph = el('div');
  const inputs = data.controls.map(([name, min, max, step, value]) => {
    const label = el('label', undefined, 'study-range');
    const caption = el('span', name), output = el('output', value);
    const input = el('input');
    Object.assign(input, {type:'range', min, max, step, value});
    input.setAttribute('aria-label', name);
    input.addEventListener('input', () => { output.value = input.value; });
    caption.append(output);
    label.append(caption, input);
    controls.append(label);
    return input;
  });
  let feed;
  function update() {
    const values = inputs.map(input => input.valueAsNumber);
    result.textContent = data.result(...values);
    feed?.(values);
    if (key === 'phase') graph.replaceChildren(contactTrace(...values));
    if (key === 'clock') graph.replaceChildren(contactTrace(values[2], values[1]));
  }
  controls.addEventListener('input', update);
  update();
  box.append(heading, el('small', '教学算例 · 参数可调'), formula, el('p', data.read), controls, graph, result, el('p', data.exercise));
  area.append(box);
  const query=new URLSearchParams(location.search);
  if(query.has('paper')||query.has('repo')){
    feed=paperPreview(area,key);
    feed?.(inputs.map(i=>i.valueAsNumber));
  }
}
