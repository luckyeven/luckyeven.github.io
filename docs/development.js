import {cards, listing, table} from './gait.js?v=bam1';
import {base, btn, el, num, playback, plot, selfTest, svg} from './response-labs.js?v=dev1';

const tex = String.raw;

function kneelDrawing(tilt, active) {
  const canvas = svg('svg', {viewBox:'0 0 344 260', role:'img',
    'aria-label':'半跪姿势侧视图，躯干相对竖直方向前倾 '+tilt+' 度'});
  canvas.classList.add('dev-kneel');
  function line(parent, x1,y1,x2,y2,stroke,width=2,dash='none') {
    parent.append(svg('line',{x1,y1,x2,y2,stroke,'stroke-width':width,
      'stroke-linecap':'round','stroke-dasharray':dash}));
  }
  const joint = (parent, cx, cy, r=7) => parent.append(svg('circle',{
    cx,cy,r,fill:'#fff',stroke:'#254a7d','stroke-width':3}));
  const hipX=148, hipY=164;
  line(canvas,24,241,320,241,'#a8bed5');
  line(canvas,hipX,hipY,hipX,230,'#8cabc8',20);
  line(canvas,hipX,230,82,230,'#8cabc8',18);
  line(canvas,82,230,75,213,'#617f9e',12);
  joint(canvas,148,230);
  joint(canvas,82,230,5);
  line(canvas,hipX,hipY,214,164,'#426ca4',20);
  line(canvas,214,164,214,230,'#426ca4',16);
  line(canvas,205,235,241,235,'#244777',11);
  joint(canvas,214,164);
  joint(canvas,214,230,5);
  const trunk=svg('g',{transform:'translate('+hipX+' '+hipY+') rotate('+tilt+')'});
  line(trunk,0,-66,0,-95,'#5577a4',13);
  trunk.append(svg('rect',{x:-16,y:-113,width:33,height:30,rx:10,fill:'#2f5080'}),
    svg('rect',{x:1,y:-105,width:18,height:9,rx:4,fill:'#ace7f3'}),
    svg('path',{d:'M-21 -76 H20 L13 -14 Q0 5 -13 -14 Z',fill:'#c8def7',stroke:'#4975a9','stroke-width':2}));
  const arm=svg('g',{transform:'translate(0 -63) rotate('+(-tilt*1.25)+')'});
  line(arm,0,0,23,21,'#6386b0',12);
  line(arm,23,21,52,13,'#6386b0',10);
  joint(arm,0,0,6);
  joint(arm,23,21,4);
  trunk.append(arm);
  canvas.append(trunk);
  joint(canvas,hipX,hipY,8);

  const angle=tilt*Math.PI/180;
  const dx=Math.sin(angle), dy=Math.cos(angle);
  const cx=58, cy=145, color=active?'#078270':'#b65d1c';
  line(canvas,cx,cy,cx,54,'#496086',1.6,'4 4');
  line(canvas,cx,cy,cx+73*dx,cy-73*dy,color,3.5);
  canvas.append(svg('circle',{cx:cx+73*dx,cy:cy-73*dy,r:4,fill:color}));
  canvas.append(svg('path',{d:'M58 115 A30 30 0 0 1 '+(cx+30*dx)+' '+(cy-30*dy),
    fill:'none',stroke:color,'stroke-width':1.8}));
  canvas.append(svg('text',{x:22,y:40},'世界竖直轴'),
    svg('text',{x:24,y:166},'躯干轴 '+tilt+'°'),
    svg('text',{x:148,y:256,'text-anchor':'middle'},'后膝'),
    svg('text',{x:224,y:256,'text-anchor':'middle'},'前脚'));
  return canvas;
}

function kneelLab(area) {
  const lab=base(area,'抬起上身，分数怎样变化');
  const angle=lab.range('躯干前倾角',0,70,1,45,draw,'°');
  const threshold=lab.range('通过分数',.5,.8,.05,.7,draw);
  const setAngle=value=>{angle.set(value);draw();};
  playback(lab.actions,'从前倾到直立',4300,t=>setAngle(60*(1-t)));
  for(const value of [60,45,30,0]) lab.actions.append(btn(value+'°',()=>setAngle(value)));
  function draw() {
    const theta=angle.get(), p=threshold.get();
    const score=Math.cos(theta*Math.PI/180);
    const excess=Math.max(0,score-p);
    const pass=excess>1e-10;
    lab.paint([['躯干分数',num(score,4)],['通过条件','< '+num(Math.acos(p)*180/Math.PI,2)+'°'],
      ['超过门槛',num(excess,4)]],[],
      '假设下肢各项都已达标。'+(pass?'此刻躯干分数高于门槛。':'此刻躯干分数尚未超过门槛。')+
      '左侧两根轴移到同一个起点，便于量夹角。图中只改变姿态，未计算接触力。');
    lab.panel.append(kneelDrawing(theta,pass));
  }
  lab.watch(draw);
}

function gateLab(area) {
  const lab=base(area,'同一条前置分数，保留峰值还是只看这一拍');
  const values=[.32,.65,.88,.42,.60,.84,.52];
  const step=lab.range('当前帧',1,values.length,1,4,draw);
  const threshold=lab.range('通过分数 p',.5,.8,.05,.6,draw);
  const seek=value=>{step.set(value);draw();};
  playback(lab.actions,'播放七帧',5600,t=>seek(1+Math.floor(t*(values.length-1))));
  lab.actions.append(btn('上一帧',()=>seek(step.get()-1)),btn('下一帧',()=>seek(step.get()+1)),
    btn('过线后回落',()=>{threshold.set(.6);seek(4);}));
  function draw() {
    const n=step.get(), p=threshold.get(), current=values[n-1];
    const peaks=values.map((_,i)=>Math.max(...values.slice(0,i+1)));
    const once=Math.max(0,peaks[n-1]-p), now=Math.max(0,current-p);
    const xs=values.map((_,i)=>i+1);
    const points=data=>data.map((v,i)=>[i+1,v]);
    lab.paint([['本帧得分',num(current)],['主图边权重',num(once)],['持续边权重',num(now)]],
      [['当前分数',0],['回合内最高分',1],['门槛',2]],
      '第 '+n+' 帧，最高分为 '+num(peaks[n-1])+'。若子项换算后值为 1.5，这条边按历史最高分贡献 '+num(once*1.5,3)+
      '，按当前分数贡献 '+num(now*1.5,3)+'。'+(once>0 && now===0?'此刻只有保留历史的分支还能得分。':''));
    plot(lab.panel,{name:'前置节点分数',unit:'帧',xs,ys:[0,.25,.5,.75,1],height:210,guide:p,
      mark:[n,current],lines:[[points(values),0],[points(peaks),1,true]],points:true,choose:seek});
  }
  lab.watch(draw);
}

function resultsLab(area, data) {
  const metrics=[
    ['stand','站立成功率',v=>v+'%'],
    ['speed','速度 (m/s)',v=>v.toFixed(2)],
    ['standEpisode','首次站立',String],
    ['walkEpisode','首次行走',String]
  ];
  const box=el('div',undefined,'response-lab dev-results');
  const controls=el('div',undefined,'response-actions');
  const grid=el('div',undefined,'dev-grid');
  const note=el('div',undefined,'response-note');
  note.setAttribute('aria-live','polite');
  const key=el('p',undefined,'dev-key');
  let metric=0, selected=2, column=2;
  const tabs=metrics.map(([,name],i)=>btn(name,()=>{metric=i;draw();}));
  controls.append(...tabs);
  grid.append(el('strong','量表'),...data.thresholds.map(p=>el('strong',p+'%')));
  const rows=data.scales.map((scale,i)=>{
    const cells=data.thresholds.map((p,j)=>btn('',()=>{selected=i;column=j;draw();}));
    grid.append(el('strong',scale.name),...cells);
    return cells;
  });
  function draw() {
    const [field,label,format]=metrics[metric];
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===metric)));
    key.textContent=metric<2?'表 IV · 列是训练时的通过分数。'+(metric===1?'横线表示速度未列出。':''):
      '表 V · 单位为训练回合。数字越小，首次出现越早。横线表示该次训练未达到。';
    rows.forEach((cells,i)=>cells.forEach((cell,j)=>{
      const scale=data.scales[i], v=scale[field][j];
      cell.textContent=v===null?'—':format(v);
      cell.setAttribute('aria-pressed',String(i===selected&&j===column));
      cell.setAttribute('aria-label',scale.name+' '+data.thresholds[j]+'% '+label+' '+cell.textContent);
      cell.classList.toggle('dev-missing',v===null);
    }));
    const scale=data.scales[selected], stand=scale.stand[column], speed=scale.speed[column];
    const firstStand=scale.standEpisode[column], firstWalk=scale.walkEpisode[column];
    const title=el('strong',scale.name+' · '+data.thresholds[column]+'%');
    const final='站立成功率 '+stand+'%，'+(speed===null?'表中未报告速度。':'报告速度 '+speed.toFixed(2)+' m/s。');
    const first=firstStand===null?'两项在该次训练中都没有达到。':
      '站立节点首次出现在第 '+firstStand+' 回合，行走节点首次出现在第 '+firstWalk+' 回合。';
    const caution=speed!==null&&speed<=.5?'该速度低于正文的 0.5 m/s 行走判据。':'';
    note.replaceChildren(title,el('div',final+first+caution),el('div','图 1 中，站立的直接前置节点为'+scale.parents+'。'));
  }
  box.append(el('h3','四套量表 × 四档门槛'),controls,key,grid,note);
  area.append(box);
  draw();
}

export function renderDevelopment(data,{section,link,meta}) {
  let area;
  function chapter(id,title) {
    area=section(id,title);
    area.classList.add('response-section','dev-section');
  }
  const h=title=>area.append(el('h3',title));
  const p=(...texts)=>area.append(...texts.map(t=>el('p',t)));
  function eq(...lines) {
    for (const line of lines) {
      const math=el('div',line,'math-display');
      math.dataset.tex=line;
      area.append(math);
    }
  }
  meta.append(link('作者视频',data.video),link('半跪实验','#kneel'),link('奖励门控','#gates'),
    link('16 组对照','#results'),link('PyTorch 代码','#code'));

  chapter('walking','为什么第 12 回合就出现了行走，第 46 回合才出现站立');
  p('翻到原文表 V，找 GMFM 的 50% 一列。Walking 写着 12，Standing 却是 46。假如课程要求先站稳、再迈步，这两个数字看起来像是填反了。',
    '答案在图 1。四张图里，行走都有两条入边，一条来自站立，另一条来自爬行。任一前置节点在本回合超过门槛，策略就有机会从行走分支获得奖励。图 2 又把行走拆成躯干直立与向前速度。爬行得分过线只打开一条路径，后面的动作仍要靠策略探索。',
    '表 V 记录训练中第一次达到节点的回合。持续站立有另一套评估规则，需要躯干直立、头部高度过线，并连续维持 100 个控制步。第一次触发行走节点、站稳两秒、形成稳定的交替步态，记录的是三件不同的事。');
  h('你给机器人的是目标之间的关系');
  p('从仰卧开始，若只有一个向前速度奖励，手臂撑地、躯干翻转、把一只脚收到身体下方，都可能暂时拿不到好分。把它们拆成可测的中间目标，策略即使还站不起来，也能从更接近支撑姿态的动作里得到反馈。',
    '作者从四套儿童运动评估量表挑选机器人可以自行完成的粗大动作，排除依赖外物或检查者的项目。对来回翻身这样的双向关系，保留较早习得的方向，把图整理成有向无环图。量表决定奖励之间的依赖，PPO 负责学习连续的关节动作。训练中没有给出逐帧的人体参考轨迹。');
  table(area,[['量表','站立的直接前置节点','图 1 的结构差异'],
    ...data.scales.map(s=>[s.name+' · '+s.label,s.parents,s.contrast])]);
  p('假设同一回合中，机器人先坐起，随后趴下并爬行。早先达成的主图条件仍然有效。一个新回合开始后，机器人需要重新获得资格。训练更新保留的是网络参数，每个仿真环境的达标记录只属于它自己的这一回合。');

  chapter('kneel','半跪怎样把低位支撑接到站立');
  p('想象从地面起身时的一瞬间。一条腿仍用膝盖支撑，另一只脚已经踩到身体前方。这时前脚、前侧小腿和后膝的方向关系，和坐在地面时明显不同。对学习算法来说，奖励半跪提供了一个可以单独评价的中间姿态。',
    '原文图 2(b) 把半跪拆成四组条件。先看一只脚能否放平，再看同侧小腿是否直立、另一侧小腿是否处在跪姿，接着要求一侧大腿近水平、另一侧大腿朝上，最后才看躯干是否直立。左右互换都能形成候选姿态。');
  h('从旋转矩阵算出直立程度');
  p('把躯干局部坐标系中沿身体向上的单位向量记作 zₜ。若模型的局部第三轴正好沿躯干向上，旋转矩阵 R 将局部向量变到世界系，R 的第三列就是它在世界系的方向。世界向上单位向量记作 eᶻ。');
  eq(tex`\hat z_{\text{torso}}^{W}=R_{WT}\begin{bmatrix}0\\0\\1\end{bmatrix}`,
    tex`r_{\text{upright}}=\hat z_{\text{torso}}^{W}\cdot e_z^W=\cos\theta`);
  p('向量点积等于两个长度乘夹角的余弦。两根轴都已归一化，所以直立得 1，水平得 0，倒立得 −1。如果这个单项的通过分数为 0.7，要满足 cos θ > 0.7，夹角就要小于约 45.57°。');
  kneelLab(area);
  p('让前倾角停在 45°。分数约为 0.7071，把通过分数从 0.70 提到 0.75，同一个姿态就过不了线了。若设成 0.80，允许的夹角只剩约 36.87°。这个角度换算只对单个归一化点积成立。',
    '移植到自己的模型时，给机器人摆一个已知直立姿态，检查躯干向上轴与世界上方向的点积是否接近 1。若接近 0，先查局部轴的定义。若接近 −1，查正负号与旋转方向。不同 URDF 的局部轴朝向可能不同。');
  h('再把姿态分和运动分分开看');
  eq(tex`v_{\text{walk}}=v_{\text{root}}^W\cdot\hat x_{\text{root}}^W,\quad
    v_{\text{crawl}}=v_{\text{root}}^W\cdot\hat z_{\text{torso}}^W`);
  p('直立时，骨盆前方通常对应想走的方向。趴下后，沿躯干朝头顶的方向才更接近向前爬。两项都用根部速度，只换了投影轴。若速度已转到骨盆系，参与点积的方向也要转到同一坐标系。',
    '原文表 II 中的足部项还会看脚和根部的朝向是否一致。朝向正确的脚仍可能悬空，因此调试时可以另画足底高度、接触力和滑动速度，分辨策略有没有实际承重。');

  chapter('gates','一次达标和持续达标，代码差在哪一行');
  p('主图中的实线记录本回合曾经做到过什么。细分姿势的子图用虚线表示必须持续满足的条件。例如站立子图从脚放平开始，逐层检查小腿、大腿、躯干和手臂。若脚已经失去支撑姿态，之前做对过一次不能代替这一拍的检查。');
  h('式（1）计算一条边能通过多少奖励');
  eq(tex`[x]_+=\max(0,x)`,
    tex`a_{ij,t}=\begin{cases}
       [r_{i,t}-p_{ij}]_+ & \text{持续满足}\\
       [\max_{u\le t}r_{i,u}-p_{ij}]_+ & \text{回合内曾满足}
     \end{cases}`);
  p('i 是前置节点，j 是下一项。r 是前置节点的原始分数，p 是这条边的通过分数，a 是扣掉门槛后剩下的正数。刚好等于门槛时余量为 0，超过得越多，传给子项的系数越大。',
    '下面七帧是教学数据。第 3 帧到 0.88，第 4 帧掉到 0.42。把门槛设在 0.60，先自己判断哪条边还能传递奖励。');
  gateLab(area);
  h('式（2）把各条边的贡献加起来');
  eq(tex`R_t=\sum_j\sum_{i\in P(j)}a_{ij,t}\,m_j\,(r_{j,t}+b_j)`);
  p('P(j) 是指向 j 的父节点集合。若一个父节点的历史峰值为 0.88，门槛为 0.60，它的边权就是 0.28。为便于手算，取 mⱼ=2，子节点加偏置后的分数为 0.75。这条边的贡献是 0.28×2×0.75=0.42。另一条合格入边若还贡献 0.15，合起来就是 0.57。',
    '式（2）内层是求和。主图中，一条边过线就可能有贡献，多条过线还会累加。子图则有额外的资格条件，要求内部前置项同时合格。实现时先检查资格，再按有效边求和。若只把每条边的正数加起来，一条腿失去支撑时，另一条腿仍可能把后面的姿态奖励打开。');
  h('越靠后的动作如何获得足够权重');
  p('主图按从起点出发的最长路径层级安排倍率，随层级二次增长。子图第一项继承所在里程碑的倍率，后续第 ℓ 层按平方根增长。按第 1 层开始计，内部第 4 层是第一层的 2 倍。偏置 bⱼ 在运行中计算，用于把已激活奖励移到正值。');
  eq(tex`m_{\text{main}}\propto d^2,\qquad m_\ell=m_{\text{first}}\sqrt{\ell}`);
  p('作者给出了层级增长规律和偏置的用途。正文没有完整列出每个组合项如何归一化、偏置如何逐步计算、左右候选怎样合并。下面的程序把这些量当作已知输入，单独检验门控逻辑。');

  chapter('training','在 Isaac Lab 里，策略每一拍看到了什么');
  p('实验使用基于 Noetix Bumi 的 21 自由度仿真人形模型。作者在单张消费级 GPU 上并行运行 4096 个环境，报告显存用量低于 8 GB，每次训练上限为 1250 个回合，耗时少于 12 GPU 小时。不同图和不同门槛分别训练。');
  table(area,[['原文第 IV 节与表 III','配置','读训练代码时核对'],['仿真与控制','物理步长 0.005 s，控制 50 Hz','20 ms 更新一次动作，对应 4 个物理步'],['单回合','10 s','完整回合有 500 次决策，2000 个物理步'],['观测','419 维，涉及 22 个连杆','根部状态、相对骨盆的连杆状态、关节状态、上一动作和力矩命令、时序信号及回合进度'],['网络与算法','PPO，前馈 MLP','层宽依次为 800、400、200、100'],['动作','21 维归一化力矩指令','逐关节乘峰值力矩，再乘回合内的力矩系数'],['随机化','质量、阻尼及刚度倍率 0.8～1.2，摩擦倍率 0.7～1.3','还有观测噪声、动作噪声及周期性重力扰动']]);
  h('回合开始时，关节能用多大的力矩');
  eq(tex`s(t)=\min(1,t/5),\quad\tau_j(t)=u_j(t)\,\tau_{j,\max}\,s(t)`);
  p('t 以秒计，从本回合开始计时。作者在前半个回合把可用力矩从零线性提高到上限。假设某个关节的力矩上限为 10 N·m，归一化命令 0.6，在 2 秒时得到 2.4 N·m，5 秒时得到 6 N·m。重置后重新开始。',
    '这个时间安排会影响起身时刻。另有 16 个随时间变化的正弦信号，给策略提供周期信息。比较课程图时，这些训练辅助保持一致。若把网络换成关节目标角输出，再接 PD 控制器，就同时改变了动作接口，复现实验时应单独记录。');
  h('为什么前馈策略也能用带历史的奖励');
  p('回合内的达标峰值可以由环境维护，计算奖励时用它决定哪些项有效。策略前向只需要论文列出的观测。两个环境即使当前姿势相近，先前达成的节点不同，拿到的奖励也可能不同。要排查训练卡住的原因，最好把环境中的历史达标状态一起写进日志。');

  chapter('results','切换四档门槛，读懂 16 组实验');
  p('先选一个指标，再点对应格子。站立成功率和行走速度来自表 IV，首次站立与首次行走来自表 V。门槛是训练时扣除的前置分数，成功率是训练后按评估规则统计的结果。');
  resultsLab(area,data);
  h('读表时最容易混淆的三个数');
  p('GMFM 在 70% 门槛下的站立成功率为 100%，速度为 1.52 m/s，是表中最高的速度。门槛提高到 80% 后，站立仍有 99%，速度却降到 1.02 m/s。更严的姿势要求同时缩小了后续奖励可以生效的范围。',
    'PDMS 在 70% 下站立成功率为 99%，表列速度为 0.45 m/s。正文把行走成功定义为前向速度超过 0.5 m/s。因此不能把 99% 当作行走成功率。表中也没有给出逐回合的速度分布，单凭这一个速度无法反推出通过比例。',
    'BSID 从 60% 调到 70%，站立首次达标从第 18 回合推迟到第 400 回合，最终站立成功率却都是 99%。看最终结果会漏掉探索阶段的巨大差别。');
  h('给 PDMS 补上半跪，哪些结果变了');
  table(area,[['门槛','原始 PDMS · 站立率与速度','插入半跪子图后'],['50%','0%，速度未列出','学会站立和行走'],['60%','99%，0.95 m/s','未成功'],['70%','99%，0.45 m/s','未成功'],['80%','0%，速度未列出','未成功']]);
  p('原文第 V 节把半跪及其子图插在跪姿和站立之间，保留其余设置，四档门槛分别重训。补测只报告了定性结论。50% 组从坐地挪动转向成功起身，另外三组未成功。因而这次实验支持“中间支撑姿态能帮助某些课程跨过起身难点”，最合适的连接方式和门槛仍需要一起验证。');
  h('训练第几回合和执行第几秒');
  p('表 VI 换了一个问题。固定训练好的 GMFM 50% 策略，在经过随机化的一批仿真机器人上执行，统计各节点到达时刻的分位数。下面取部分行，单位为秒。');
  table(area,[['节点','第 5 百分位','中位数','第 95 百分位'],['坐姿','1.1','1.2','1.3'],['俯卧','1.5','1.6','1.7'],['跪姿','1.8','2.6','2.9'],['爬行','3.0','3.2','3.5'],['左半跪 · 躯干','3.2','3.4','3.7'],['站立 · 躯干','3.4','3.6','3.9'],['行走 · 前进','3.1','3.3','3.6']]);
  p('例如站立的躯干条件在 3.6 秒左右达到中位数。这个时间点还没有替你检查后续两秒是否持续站稳。各行是各自的分布，不能把每一行的中位数拼成某台机器人的实际动作顺序。');

  chapter('code','在 PyTorch 里验证门控和并行重置');
  p('下面是按论文公式写的教学实现。它用两行表示两个并行环境，每行两列表示两条前置边。第一段只验证边权计算和跨回合清零，第二段检查支撑姿态的同时达标条件。两段都可以在 CPU 上单独运行。');
  listing(area,'PyTorch · 两个环境独立保存历史',`import torch

# 行是环境，列是指向同一子节点的两条主图边。
history = torch.full((2, 2), -torch.inf)
threshold = torch.tensor([0.6, 0.6])

def step(scores, first_frame):
    # first_frame 表示当前输入已是新回合的第一帧。
    history[first_frame] = -torch.inf
    history.copy_(torch.maximum(history, scores))
    weights = (history - threshold).clamp_min(0)
    # 本例让子项 m * (r + b) 固定为 1.5。
    return weights.sum(dim=1) * 1.5

r0 = step(torch.tensor([[.88, .30], [.50, .80]]),
          torch.tensor([True, True]))
r1 = step(torch.tensor([[.42, .70], [.50, .30]]),
          torch.tensor([False, True]))
print(r0, r1)
torch.testing.assert_close(r0, torch.tensor([.42, .30]))
torch.testing.assert_close(r1, torch.tensor([.57, .00]))`);
  p('第一拍，环境 0 只有第一条边有效，得到 0.42。第二拍第一条边保留最高分 0.88，第二条边也过线，新增 (0.70−0.60)×1.5=0.15。环境 1 已经开始新回合，旧的 0.80 被清掉，所以得到 0。把第二拍的重置标志改为 False，就能看到历史错误地带过来会多出多少奖励。',
    '接入自动重置环境时，先结算旧回合最后一帧，再按环境编号清理历史，然后处理新回合。对更深的图，要按拓扑顺序更新。只让已具备上游资格的节点写入可传给后继的历史，避免未开放的节点先把高分存起来。');
  listing(area,'PyTorch · 躯干得分前，先查三个支撑条件',`import torch

# 同一时刻的脚、小腿、大腿三组前置分数。
support = torch.tensor([[.90, .85, .80],
                        [.90, .55, .80]])
torso = torch.tensor([.94, .94])
passed = (support > .60).all(dim=-1)
score = torch.where(passed, torso, 0.)
print(passed, score)
torch.testing.assert_close(score, torch.tensor([.94, 0.]))`);
  p('两台机器人的躯干都很直，第二台小腿只有 0.55。沿最后一维调用 all，让当前环境自己的三项一起通过。若把 dim 去掉，第二台的失败会让整批环境都拿不到这一项。这里的 0.94 是资格筛选后的躯干原始分数，后续还需按式（2）乘边权与倍率。');
  h('把它接到训练循环的哪个位置');
  p('先执行策略动作与物理子步，刷新连杆姿态、根部速度、接触与时间。用最新状态算节点分，再计算边权和当步总奖励。把这份奖励与旧观测、动作、价值和终止标记一起写入采样缓存。回合结束时只重置结束的环境。PPO 仍然从这批奖励算优势，策略网络的输出维度无需随里程碑数量增加。');

  chapter('practice','怎样验证机器人真的学会起身');
  p('先看图 5 中 50% 门槛下的四组连续画面，再对照作者视频，观察哪只脚先落平，后膝何时离地，躯干是落脚前还是落脚后抬起。然后用下面的记录方式检查自己的仿真实验。');
  table(area,[['症状','先画哪两条记录','下一步对照'],['一直坐地挪动','跪姿历史峰值、半跪激活比例','固定初态和预算，检查第一条长期为零的边'],['膝盖腾空也能过线','小腿朝向得分、膝部接触力','对照姿态分和承重状态，确认几何条件的含义'],['偶尔站直后立刻倒下','躯干得分、连续满足高度条件的步数','单独统计达到一次与持续 100 步的比例'],['能向前冲却无法连续迈步','根部前向速度、左右脚支撑时序','统计躯干保持、交替支撑、足底滑移与摔倒']]);
  h('做一组能解释结果的消融');
  p('先在同一套仿真模型上比较原 PDMS 和补入半跪的图。两个版本各跑四档门槛，使用相同的多组随机种子、初态分布、力矩增长曲线和采样预算。分别报告门控激活率、首次达到回合、持续站立率、超过速度门槛的回合比例和稳定行走时长。',
    '增加节点还可能改变最长路径和自动倍率。若想分清支撑姿态和倍率的作用，再加一组固定原有节点倍率的对照。若目标是从任意摔倒姿态恢复，还要另测俯卧、侧卧和带初速度的起点。这篇论文报告的是仿真中从仰卧出发的粗大运动训练。');
  h('与 AMP、SuperMimic 怎么衔接');
  p('发育图回答哪些姿态值得在这一拍给分。AMP 用参考动作和判别器给动作片段打风格分。SuperMimic 则研究如何利用可微世界模型训练动作跟踪策略。比如机器人已能从地面站起，但步幅左右不一致，可以先固定起身奖励，再在站稳后的片段上试验动作先验。这个组合属于后续实验设想。');
  cards(area,link,[['作者演示视频',data.video],['PPO 的优势估计','read.html?paper=1707.06347'],
    ['AMP 动作风格','read.html?paper=2104.02180'],['SuperMimic 世界模型','read.html?paper=2610.28480'],
    ['起身与跌倒恢复 · FRASA','read.html?paper=2410.08655'],
    ['行走训练与奖励拆解','read.html?course=train-gait#rewards']]);

  chapter('check','拿四个问题检验判断');
  selfTest(area,[
    ['门槛 0.6，本回合峰值 0.88，当前 0.42。主图边和持续边的权重各是多少？',
      ['0.28 和 0','1 和 0','0.28 和 0.28'],0,'主图保留最高分并扣掉门槛，持续边只看本帧，负值截成零。'],
    ['在 50 Hz 控制下，连续满足 100 步的站立判据对应多长时间？',
      ['0.5 秒','2 秒','5 秒'],1,'100 除以 50 等于 2 秒，不能直接乘 0.005 秒的物理步长。'],
    ['行走节点先于站立节点首次出现，哪一条信息最能解释？',
      ['网络有四层','训练存在动作噪声','爬行也有一条边指向行走'],2,'图 1 给行走提供了两条入口。一次过线与持续成功还要分开统计。'],
    ['PDMS 补入半跪后，原文明确报告在哪一档成功？',
      ['仅 50%','60% 和 70%','全部四档'],0,'第 V 节报告补测只在 50% 学会站立和行走。表 IV 给的是原图数据。']
  ]);
}
