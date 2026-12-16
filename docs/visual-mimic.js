import {cards, listing, table} from './gait.js?v=svm1';
import {base, btn, el, num, playback, svg} from './response-labs.js?v=dev1';

const paper = 'read.html?paper=2612.23596';
const repo = 'read.html?repo=SuperVisualMimic%2FSuperVisualMimic';
const demo = 'https://supervisualmimic.github.io/#demo';
const previous = 'read.html?paper=2610.28480';

function p(area,...lines) {
  for (const line of lines) area.append(el('p',line));
}
function math(area,tex) {
  const block = el('div',tex,'math-display');
  block.dataset.tex=tex;
  area.append(block);
}
function exercise(area, question, answer) {
  const box=el('details',undefined,'formula-details');
  box.append(el('summary',question), el('p',answer));
  area.append(box);
}

function probeLab(area) {
  const {actions,range,paint,panel,watch}=base(area,'移动手掌，读出一个探针的 4 个数');
  const gap=range('表面间隙',-5,40,1,10,draw,' cm');
  const yaw=range('机身偏航角',-90,90,15,0,draw,'°');
  const preset=(d,a)=>{ gap.set(d); yaw.set(a); draw(); };
  playback(actions,'播放靠近过程',4600,u=>{gap.set(Math.round(40-45*u));draw();});
  actions.append(btn('刚好接触',()=>preset(0,0)),btn('转向 90°',()=>preset(10,90)),btn('复位',()=>preset(10,0)));
  function draw(){
    const d=gap.get(), a=yaw.get()*Math.PI/180;
    const c=Math.min(1,Math.max(-1,d/25)), w=Math.min(1,Math.max(0,1-c));
    const x=-Math.cos(a)*w, y=Math.sin(a)*w;
    const wall=270, radius=20, center=wall-radius-5*d;
    const normal='['+[c,x,y,0].map(v=>num(v,3)).join(', ')+']';
    const why=d<0?'负值表示两表面在几何上重叠。法向权重封顶为 1，穿透量不能直接当作接触力。':
      d===0?'表面刚好相切，距离项为零，法向恰好保留全部长度。':
      d>=25?'超出或到达 25 cm 时，距离项为 1，法向被压到零。该探针无法再区分更远的墙。':
      '把机身转动 90°，墙在世界里没动，但它在机身坐标中的法向变了。';
    paint([['距离项 c',num(c,2)],['权重',num(w,2)],['表面间距',d+' cm']],
      [['手掌碰撞球',0],['加权法向',1],['25 cm 边界',2]],
      '单探针特征 '+normal+'。'+why);
    const chart=svg('svg',{viewBox:'0 0 330 192',role:'img','aria-label':'俯视手掌与墙面，间距 '+d+' 厘米，法向权重 '+num(w)});
    const line=(x1,y1,x2,y2,stroke,width=1,dash='none')=>chart.append(svg('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash}));
    const text=(x,y,t,anchor='middle')=>chart.append(svg('text',{x,y,'text-anchor':anchor},t));
    const arrow=(ox,oy,dx,dy,color)=>{
      const len=Math.hypot(dx,dy);
      if(len<.1)return;
      const ex=ox+dx,ey=oy+dy,ux=dx/len,uy=dy/len,k=Math.min(7,len*.6);
      line(ox,oy,ex,ey,color,2.6);
      for(const sign of [-1,1])line(ex,ey,ex-k*ux+sign*k*.55*uy,ey-k*uy-sign*k*.55*ux,color,2.6);
    };
    chart.append(svg('rect',{x:wall,y:13,width:49,height:101,rx:2,fill:'#dce6f3'}));
    line(wall,13,wall,114,'#7b91ad',2);
    line(wall-125,22,wall-125,115,'#b65d1c',1.5,'4 3');
    text(wall-125,15,'25 cm');text(296,36,'墙');
    chart.append(svg('circle',{cx:center,cy:61,r:radius,fill:d<0?'#ffcba5':'#cde0ff',stroke:'#245ec0','stroke-width':2}));
    chart.append(svg('circle',{cx:center,cy:61,r:2.8,fill:'#245ec0'}));
    arrow(wall,27,-80*w,0,'#078270');
    for(const x of [center+radius,wall])line(x,64,x,103,'#7089a9',1,'3 2');
    line(center+radius,99,wall,99,d<0?'#b65d1c':'#245ec0',2);
    text(Math.min(286,(center+radius+wall)/2),119,d+' cm');
    line(10,130,320,130,'#d2deef');
    text(13,155,'机身前向', 'start');
    arrow(103,160,23*Math.cos(a),-23*Math.sin(a),'#245ec0');
    text(151,154,'机身系法向分量','start');
    text(151,176,'x = '+num(x,3)+'    y = '+num(y,3),'start');
    panel.append(chart);
  }
  watch(draw);
}

function lagLab(area) {
  const {range,paint,panel,watch,actions}=base(area,'相机慢四拍，机器人已经走了多远？');
  const speed=range('前进速度',0,4,.1,2,draw,' m/s');
  const lag=range('图像落后步数',0,6,1,4,draw,' 步');
  for(const n of [0,3,4])actions.append(btn(n===0?'同步':n+' 步延迟',()=>{lag.set(n);draw();}));
  function draw(){
    const k=lag.get(),ms=20*k,cm=ms*speed.get()/10;
    paint([['图像年龄',ms+' ms'],['前进距离',num(cm,1)+' cm'],['读取帧',k?'t − '+k:'t']],
      [['本体观测',0],['深度取样时刻',1]],
      '假设机身匀速直行且墙静止，前进距离 = 速度 × 图像年龄。这里只估计机身位移，绕轴旋转、摆臂和遮挡会让像素变化更复杂。'+
      (k===3||k===4?'当前是论文使用的延迟之一。':'当前是对照设置。'));
    const chart=svg('svg',{viewBox:'0 0 330 104',role:'img','aria-label':'十帧历史，深度图来自 '+ms+' 毫秒前'});
    for(let i=0;i<10;i++){
      const x=21+32*i,selected=i===9-k;
      chart.append(svg('rect',{x:x-12,y:39,width:24,height:27,rx:5,fill:selected?'#078270':'#245ec0'}));
      chart.append(svg('text',{x,y:57,'text-anchor':'middle',style:'fill:white'},i===9?'t':'−'+(9-i)));
      if(selected){
        chart.append(svg('line',{x1:x,x2:x,y1:24,y2:36,stroke:'#078270','stroke-width':2}));
        chart.append(svg('text',{x:Math.min(290,x),y:17,'text-anchor':'middle'},'深度图'));
      }
    }
    chart.append(svg('text',{x:8,y:90},'最早一帧  −180 ms'));
    chart.append(svg('text',{x:323,y:90,'text-anchor':'end'},'当前指令  0 ms'));
    panel.append(chart);
  }
  watch(draw);
}

function readPaper({section,link,meta}){
  meta.append(link('探针实验','#simulation'),link('图像延迟','#delay'),link('实验数据','#evidence'),link('团队在线演示',demo));
  const first=section('problem','先看一次翻墙，认清三种信息');
  p(first,'在团队演示里把 G1 引向箱子。先看它何时改变步幅，再看手接近箱沿时躯干怎样前倾。方向指令只说往哪里走，不指明哪只手先撑、在哪一帧起跳。');
  cards(first,link,[['操控仿真 G1',demo],['前一篇 · SuperMimic 的两步梯度',previous],['对应训练代码',repo]]);
  p(first,'把动作停在右手距墙 10 cm 的一刻。要解释这一拍，先分清谁在选动作，谁在预测动作的后果，谁在给动作打分。');
  table(first,[['模块','这一拍能读到什么','要回答的问题'],
    ['视觉策略','深度图、方向指令、近期本体观测','下一拍 29 个关节怎么动？'],
    ['特权跟踪器','未来参考动作，经共享解码器结合本体历史','如果知道示范，怎样完成这段动作？'],
    ['世界模型','状态、动作、地形探针、仿真参数','这样伸手，下一拍躯干会怎样运动？'],
    ['奖励与价值估计','参考轨迹用于评分，价值网络还可见特权地形信息','动作跟得好吗，以后还能继续吗？']]);
  p(first,'SuperMimic 已经能沿预测轨迹把动作误差传回策略。现在多了一面墙。同样的伸臂动作，在空地上只改变姿势，手掌接触墙面时却能撑起身体。如果动力学模型只看机器人，看起来相同的输入就会对应两种不同的后果。');
  const data=section('walking','动作、地形和指令怎样成为一条训练样本');
  p(data,'先把跑、撑、翻、落地等动作片段用运动匹配接起来，再按动作放障碍物，同时记录每一拍的方向指令。把箱子随便平移半米，示范的手就可能按在空气里，所以地形随机化需要保留动作与障碍物的几何关系。','主数据集有 1,322 条训练片段、296 条留出片段。每条轨迹配有 10 种地形变体，其中 8 种用于训练。评估既要留出动作，也要留出地形。想知道视觉策略能否临场选动作，评估时就不能给它未来的关节角。');
  const eq=section('equations','式 1–3 · 一面竖墙怎样进入动力学模型');
  math(eq,String.raw`\hat s_{t+1}=f_\omega(\hat s_t,a_t,\xi,\phi(\hat s_t))`);
  p(eq,'带帽的 s 是预测状态，a 是策略动作。ξ 包括脚底摩擦、关节标定偏移、躯干质心偏移。φ 回答的是当前身体和地形的相对位置。脚下的高度图能给出台阶高度，手正对着哪一面、还差多远才碰到墙，换成沿身体布置的探针更容易表达。');
  math(eq,String.raw`d_p=D(x_p)-r_p,\qquad c_p=\operatorname{clip}(d_p/\rho,-1,1)`);
  p(eq,'取碰撞球的球心或胶囊的端点 xₚ，查询它到地形的有符号距离 D。碰撞体有厚度，必须减半径 rₚ。若球心距墙 14 cm、半径 4 cm，则表面只剩 10 cm。除以 ρ = 25 cm 得到无量纲距离 0.4。');
  math(eq,String.raw`w_p=\operatorname{clip}(1-c_p,0,1),\qquad f_p=[c_p,\ w_p R^\top n_p]`);
  p(eq,'nₚ 是地形朝外的单位法向。R 把机身系转到世界系，因此反向表达用转置。设机身朝世界正 x，前方竖墙朝向机器人，法向是 (−1,0,0)。权重为 1 − 0.4 = 0.6，四个数就是 [0.4, −0.6, 0, 0]。同样的间隙如果在脚底，水平地面的法向会落在 z 分量上。');
  const lab=section('simulation','动手算一遍手与墙的距离');
  p(lab,'俯视图里，一个圆代表手掌的碰撞球。先点播放，再转动机身。上方绿箭头画在世界坐标系，下方读数转换到了机身坐标系。');
  probeLab(lab);
  p(lab,'G1 有 48 个探针，每个提供 1 个距离和 3 个法向分量，共 192 维。论文逐点定义特征。开源实现将全部距离放在前 48 列，后 144 列按点存放 xyz。两种写法包含相同信息，但训练已有权重时不能随意交换列。');
  listing(lab,'Python 3 · 两个探针，核对张量顺序',`def probe(gap_cm, normal_body):
    c = max(-1.0, min(1.0, gap_cm / 25.0))
    w = max(0.0, min(1.0, 1 - c))
    return c, [w * n for n in normal_body]

hand = probe(10, [-1, 0, 0])
foot = probe(5, [0, 0, 1])
features = [hand[0], foot[0]] + hand[1] + foot[1]
print([round(x, 2) for x in features])
assert features == [0.4, 0.2, -0.6, 0, 0, 0, 0, 0.8]`);
  p(lab,'前两列应为 0.4 和 0.2。若第二列读到 −0.6，说明你把每个点的四个数直接串起来了。');
  math(lab,String.raw`\mathcal L_{\rm WM}=\mathbb E_{\mathcal B}\left[\sum_{k=1}^{K}\ell(\hat s_{t+k},s_{t+k})\right],\quad K=8`);
  p(lab,'拟合模型时从仿真回放里取一段数据。第一拍用记录的起点和动作预测下一状态，第二拍用刚预测的姿态重算探针，再输入记录里的下一动作。循环 8 步并比较每一步。若每拍都把手放回记录的位置，就测不到第一拍错过墙面以后，误差怎样接着放大。');
  const joint=section('method','式 4–5 · 同一套关节控制，两种动作来源');
  math(joint,String.raw`z^m_t=\tanh E_m(g_t),\qquad z^v_t=\tanh E_v(I_t,c_t,h_t)`);
  math(joint,String.raw`a_t=D_\theta(z_t,h_t),\qquad z_t\in\{z^m_t,z^v_t\}`);
  p(joint,'每次给一个环境选一个分支。跟踪器把未来动作 g 编成 32 个数。视觉编码器先把深度图压到 128 维，再结合方向指令 c 和本体历史 h 生成同样宽的 32 维向量。两者共用解码器 D。这里 c 表示指令，和式 2 带探针下标的距离项含义不同。','把 4,096 个环境分成两半。2,048 个跟踪示范，2,048 个只看相机和机身传感器、接收方向指令。两批都产生训练数据，只有视觉组要渲染深度。两套编码器和共用的解码器从同一次训练开始更新。');
  const delay=section('delay','图像慢了，指令和关节角该不该一起延迟？');
  math(delay,String.raw`I_t=\operatorname{sg}\!\left(\mathcal R(\hat s_{t-\ell_t})\right),\quad \ell_t\in\{3,4\}`);
  p(delay,'控制频率为 50 Hz，每步 20 ms。实现从较早的身体状态渲染图像，指令仍取当前帧，本体历史也更新到当前帧。旧图像里尚未碰墙，最新的关节角速度却可能已经发生变化。');
  lagLab(delay);
  p(delay,'10 个连续采样点只有 9 段间隔，因此最早和最新两帧相差 180 ms。历史窗口从回放中的前序状态初始化。想象轨迹开始后，延迟队列会逐渐换成预测状态。');
  const grad=section('gradient','式 6–7 · 哪条梯度要断开，哪条必须留下');
  math(grad,String.raw`S_0=1,\quad S_{t+1}=S_t(1-p_t)`);
  math(grad,String.raw`J=\mathbb E\!\left[\sum_{t=0}^{H-1}\gamma^t S_t r_{t+1}+\gamma^H S_H V_\psi(\hat s_H)\right]`);
  p(grad,'策略在世界模型里向前推 H = 32 步，相当于 0.64 秒。r 评价预测的身体姿态、位置、速度和动作变化等。p 是这一步的软终止概率，S 是抵达这一步的概率。最后一项由价值网络补上视野以外的回报。','例如前两步奖励都是 1，首步结束概率为 0.2，折扣为 0.99。先忽略末端价值，前两项之和为 1 + 0.99 × 0.8 = 1.792。先计入当前奖励，再更新存活概率。');
  math(grad,String.raw`L_{\rm align}=\frac{\beta}{d}\sum_{t=0}^{H-1}\left\|z^v_t-\operatorname{sg}(z^m_t)\right\|_2^2`);
  p(grad,'取 d = 32、β = 0.1。对同一条视觉轨迹，额外用它对应的参考动作算出跟踪器的编码作为目标。某一维相差 0.4，其他维都相同，这一拍增加 0.1 × 0.4² / 32 = 0.0005。对该维视觉编码的导数是 2 × 0.1 × 0.4 / 32 = 0.0025。目标端停止梯度，对齐项只更新视觉编码器。','训练代码最小化 −J + L_align。回报项能沿解码器、动作、动力学和本体历史回传。图像上的 sg 只切断从像素回到渲染状态的路径，卷积编码器仍可从回报学习。冻结动力学权重也要保留下一状态对动作的导数。');
  listing(grad,'Python 3 · 用中心差分看清 stop-gradient',`theta, w, b = 0.2, 0.5, 0.25
image = 2 * theta

def loss(state, weight, freeze_image):
    pixel = image if freeze_image else 2 * state
    action = weight * pixel + b * state
    return 0.5 * (state + action - 1)**2

def slope(fn, x, h=1e-5):
    return (fn(x + h) - fn(x - h)) / (2 * h)

for stop in (False, True):
    ds = slope(lambda s: loss(s, w, stop), theta)
    dw = slope(lambda v: loss(theta, v, stop), w)
    print(stop, round(ds, 5), round(dw, 5))`);
  p(grad,'这是一个标量教学模型。两种计算都得到下一状态 0.45。重算像素时，损失对状态的导数为 −1.2375。把基准像素固定后变成 −0.6875。两次对视觉权重 w 的导数都是 −0.22。用数值差分验证截断时必须固定像素，否则测到的是另一张计算图。');
  results(section);
  const practice=section('practical','读完后，试着回答这三个问题');
  exercise(practice,'把 192 维探针直接拼给导出的策略，为什么不对？','训练时世界模型和特权价值网络知道几何体和机器人真值。视觉分支学到的是从深度图、指令和历史到动作的映射。导出的网络没有这个输入端口。');
  exercise(practice,'图像延迟 4 步，能把输出动作延迟 4 步来模拟吗？','前者改变决策时能看到的证据，后者改变动作实际生效的时刻。两者对本体历史和闭环相位的影响不同，应分别做对照。');
  exercise(practice,'为什么丢掉旧的参考轨迹，策略还会翻墙？','训练奖励和潜变量对齐已经把参考动作中的规律传给视觉分支。评估依旧需要方向指令；没有证据表明策略能自行规划任意一条新路线。');
  cards(practice,link,[['沿着训练循环读源码',repo+'#training'],['用导出记录查 Sim2Sim 偏差',repo+'#trace'],['行走训练 · 地形', 'read.html?course=train-gait#terrain']]);
}


function results(section) {
  const e=section('evidence','实验结果 · 先把分母和训练时间对齐');
  p(e,'团队用单张 RTX PRO 6000 Blackwell、4,096 个并行环境，在 MuJoCo Warp 采集。主测试从 296 条留出片段里选出 185 条越障任务。一条路线可能跨多个障碍，全部越过且结束时仍站立才算一次成功。');
  table(e,[['设置','GPU 时间','怎样读这个结果'],
    ['PHP5 · 图 4','1.3–1.6 小时','20 条留出越障片段 × 2 种地形，40 次全部通过。'],
    ['PHP 复训 · 图 4','40.8 小时','作者按公开 mjlab 移植版复训，约 27/40。PHP 团队原先发布的策略在这套测试也能达到 40/40。'],
    ['Parkour16 · 仓库 README','6.9 小时','3 次训练到第 90,000 次迭代的平均耗时。'],
    ['主基准 · 图 5','7.6 小时','三个随机种子平均 166.7/185，约 90.1%。']]);
  p(e,'所以“不到两小时”说的是五组数据的较小任务。40.8 小时是一次指定配置的复训成本，不能据此推断所有 PHP 实现的速度。主基准还包含连续越障，耗时和分数要放回各自的检查点看。');
  e.append(el('h3','拿掉地形，为什么误差在碰撞时放大？'));
  table(e,[['表 1 · 改动','8 步无接触误差','8 步接触误差','得分 / 185'],
    ['完整探针','0.21 cm','0.37 cm','166.7'],
    ['仅价值网络改用高度图','0.20 cm','0.35 cm','163.4'],
    ['世界模型改用高度图','0.26 cm','0.58 cm','155.8'],
    ['世界模型移除地形','0.30 cm','1.10 cm','67.0']]);
  p(e,'误差指开环预测 8 步后的根位置误差。没有障碍接触时，模型主要靠身体状态也能预测短期运动。一旦手要撑墙，少了墙面信息就容易漏掉支撑。对比最后一行和第一行，接触误差接近三倍。只改价值网络时，得分范围与原设置重叠，不能把每一分的差异都归因于表示方式。','图 7 还把两件事拆开测了。只训练视觉分支也能学会大部分技能，联合训练达到 150 次成功约快 1.7 倍。保留跟踪器却移除潜变量对齐，早期差别小，训练后期三个种子都明显退化。');
  e.append(el('h3','同一份策略换到别的仿真器'));
  table(e,[['表 2 · 仿真器','全部 / 185','单障碍 / 83','连续路线 / 102'],
    ['MuJoCo Warp','173','83','90'],['MuJoCo C','165.7','80.3','85.3'],['Genesis','157.3','80.0','77.3'],['Isaac Sim','138.3','72.3','66.0']]);
  p(e,'这张表从三个种子中取表现最好的策略导出，三个迁移环境各重复三次。173 是选中模型在训练仿真器的成绩，166.7 是不同种子的平均。各列单独四舍五入，分项相加可能差 0.1。','从 Warp 换到 Isaac Sim，单障碍减少 10.7 次成功，连续路线减少 24 次。可以先回放第一处失误，查相机时间、接触和关节目标。表格本身不能确定具体原因。');
  e.append(el('p','论文给出了跨物理仿真器的结果。所读版本的仓库说明演示来自仿真，尚未给出实体 G1 的同等测试结果。','callout source-note'));
}

function readRepo({section,link,meta}){
  meta.append(link('论文精读',paper),link('导出与回放','#trace'),link('在线演示',demo));
  const entry=section('training','先沿一轮训练走一遍');
  p(entry,'下方文件菜单固定在 afcf7351。先读 recipes.py 的 _ours，再看 runner.py 的 run。需要复核具体一行时，切换文件会自动跳到引用处。');
  table(entry,[['调用位置','关心的变量','检查方法'],
    ['recipes.py','slot_mix、lag','默认 motion 和 vision 各一半，velocity 为零。检查延迟是否为 (3, 4)。'],
    ['runner.py','step、should_train','采集一步并写入回放。论文配置平均每五个采集步做两轮更新，不能把迭代号当成策略更新次数。'],
    ['wm_learner.py','_rollout','用回放动作递推状态，下一拍的探针位置来自预测姿态。'],
    ['policy_learner.py','_train_batch','冻结世界模型参数，用当前策略产生新动作。把奖励、存活概率和对齐损失逐拍累积。'],
    ['models.py','_compute_aux_loss','只在视觉样本的行上取跟踪器目标，目标端 no_grad，历史输入 detach。']]);
  p(entry,'在世界模型更新里，动作来自回放，目标是预测准。在策略更新里，动作来自当前网络，目标是拿到高回报。把后一个循环整体包进 no_grad，会连同动作需要的梯度一起切掉。');
  cards(entry,link,[['查看对应源码','#upstream'],['用标量差分检查梯度',paper+'#gradient']]);
  const s=section('shapes','从输入到 29 个关节，把每一维对上');
  p(s,'取默认 G1 配置。单帧本体观测依次是重力投影 3、机身角速度 3、相对关节位置 29、关节速度观测 29、上一步动作 29，合计 93。十帧历史从旧到新排列。训练时以 B 表示批量，仓库的导出脚本固定 B = 1。');
  table(s,[['张量','形状','代码里的处理'],
    ['history','[B, 10, 93]','VisionPolicy 内部归一化，最后一行为当前帧。'],
    ['depth','[B, 5046]','58 × 87，按行展平。相机给出光轴方向的深度。'],
    ['command','[B, 15]','方向指令的独热码。0 站立、1 向前走、6 向前跑、11 后退，末三位保留。'],
    ['视觉 MLP 输入','[B, 1073]','128 个图像特征 + 15 个指令分量 + 930 个本体历史分量。'],
    ['共享解码器输入','[B, 962]','32 维 tanh 潜变量拼接归一化后的 930 维历史。'],
    ['action','[B, 29]','按执行器映射换成目标关节角。']]);
  p(s,'DepthEncoder 使用三层步幅为 2 的卷积，通道依次为 16、32、64。空间尺寸从 58×87 依次变成 29×44、15×22、8×11。展平得到 5,632 个数，线性投影和 ELU 后保留 128 个特征。换相机分辨率时，即使总像素数相同，也必须先核对投影几何和图像排列。');
  math(s,String.raw`D_{\rm in}=\frac{\operatorname{clip}(D_{\rm axis},0.3,3.0)-0.3}{3.0-0.3}-0.5`);
  p(s,'上式适用于无噪声输入，单位为米。中心像素和边缘像素的射线长度不同，先乘光线与光轴夹角的余弦。再截断，训练开启噪声时还要在缩放前加入噪声，所以不要假设带噪输出永远在 ±0.5 内。');
  listing(s,'Python 3 · 在接入相机前检查深度和张量维度',`from math import cos, radians

def clean_depth(ray_m, off_axis_deg):
    z = ray_m * cos(radians(off_axis_deg))
    return (max(0.3, min(3.0, z)) - 0.3) / 2.7 - 0.5

print([round(clean_depth(d, 0), 3) for d in (0.1, 1.65, 4)])
print(round(clean_depth(2, 60), 4))
obs = 3 + 3 + 3 * 29
history = 10 * obs
h, w = 58, 87
for _ in range(3):
    h, w = (h + 1) // 2, (w + 1) // 2
print(64*h*w, 128 + 15 + history, 32 + history)`);
  p(s,'应得到 [−0.5, 0, 0.5]、−0.2407 和 5632、1073、962。浮点舍入时中间的零可能显示为 −0.0。第二行用一个人为选取的夹角说明光轴投影。如果相机已经输出光轴深度，不要再乘一次余弦。');
  const t=section('commands','复现实验 · 先跑 PHP5，再扩大到 Parkour16');
  p(t,'下面是固定版本的 Linux 命令。训练和原仿真器评估需要 NVIDIA GPU。只读代码可直接使用本页文件菜单。要在独立目录复现时，先装环境，再只取 PHP5 数据，约 42 MB 的压缩包。训练依赖另计。');
  listing(t,'Shell · 可选安装与小数据集',`git clone https://github.com/SuperVisualMimic/SuperVisualMimic.git
cd SuperVisualMimic
git checkout --detach afcf73515ada4d6ad75f3705a7739e13ace77385
./install.sh --no-data
export PATH="$HOME/.local/bin:$PATH"
uv run svm download php5
uv run svm recipes`);
  listing(t,'Shell · PHP5 训练',`uv run svm train --clips php5 \\
  --runner.max-iterations 20001 \\
  --runner.snapshot-interval 2500`);
  p(t,'README 记录的 1.6 小时对应第 20,000 次迭代，测量机器为单张 96 GB RTX PRO 6000 Blackwell。首次调试先看日志中的环境分组、图像和奖励是否正常。24–32 GB 显卡可按作者建议追加 --num-envs 2048 --runner.policy.batch-size 2048，两项一起缩小，耗时和成绩都需要重测。');
  listing(t,'Shell · 另一个实验，完整 16 类障碍',`uv run svm download parkour16
uv run svm train --clips parkour16 \\
  --runner.max-iterations 90001`);
  p(t,'这是另开一次训练，并不自动接着 PHP5 的权重继续。仓库的动作数据下载不会附带已经训练好的 SuperVisualMimic 策略。后面的示例沿用 PHP5。');
  const trace=section('trace','同一组输入，先核对 ONNX 再看闭环');
  p(trace,'在仓库根目录找 PHP5 的训练记录，选择包含 actor.pt 的具体目录。可以用一次训练的主目录，也可以选 snapshots 下编号明确的检查点。');
  listing(trace,'Shell · 找到权重并选择评估目录',`find logs/SuperVisualMimic-G1 -name actor.pt -print
read -r -p "输入所选 PHP5 的 actor.pt 所在目录: " RUN
test -f "$RUN/actor.pt" && uv run svm eval --checkpoint-dir "$RUN" \\
  --interface vision --clips php5 --variant 8`);
  p(trace,'确认评估完成后，在同一终端导出。这里选择训练未见的变体 8。单次评估一个变体的结果不能直接与论文合并两个变体的 40 次测试对比。');
  listing(trace,'Shell · 导出、记录回放、MuJoCo C 闭环',`uv run svm export --checkpoint-dir "$RUN" --interface vision \\
  --clips php5 --variant 8 --out deploy/php5
uv run svm sim2sim --deploy deploy/php5 --check-trace
uv run svm sim2sim --deploy deploy/php5 --clips php5 --variant 8`);
  p(trace,'导出目录有 model.mjb、policy.onnx、meta.json 和 trace.npz。先看脚本 check_trace 的误差，再跑第三条闭环命令。训练仿真中出现过的状态能隔离策略接口的误差，闭环则会把第一次误差继续传到下一步。');
  table(trace,[['误差最先出现在哪里','优先核对什么'],
    ['observation','关节顺序、角速度坐标系、上一拍 action 和历史初始化。'],
    ['image','用 depth_clean 比较无噪声相机。检查外参、裁剪、光轴投影和自身遮挡。'],
    ['action','用 depth_seen 复送策略实际收到的图像。检查指令编码和重复归一化。'],
    ['targets','检查默认角、逐关节缩放和执行器索引。记录中的 action[t] 要与 ctrl[t+1] 比。'],
    ['单步一致，闭环发散','从同一初态重放相同动作，按首次接触分段比较物理时间步、摩擦和执行延迟。']]);
  listing(trace,'Python 3 · 只读导出文件，复核关节目标',`from pathlib import Path
import json
import numpy as np

folder = Path("deploy/php5")
meta = json.loads((folder / "meta.json").read_text())
with np.load(folder / "trace.npz", allow_pickle=False) as trace:
    action = trace["action"][:-1, 0]
    ctrl_next = trace["ctrl"][1:, 0]
index = np.asarray(meta["joint_actuator"], dtype=int)
q0 = np.asarray(meta["default_joint_pos"])
scale = np.asarray(meta["action_scale"])
expected = q0 + scale * action
actual = ctrl_next[:, index]
assert expected.shape == actual.shape and len(actual) > 0
error = np.abs(expected - actual)
t, j = np.unravel_index(error.argmax(), error.shape)
print("step", t, "joint", meta["joint_names"][j], "max rad", error[t, j])`);
  p(trace,'这个检查只取第一个环境，打印最大误差对应的时间步和关节。若量级异常，先用记录的动作核对这个映射，再查网络。它不能替代整段闭环测试。');
  cards(trace,link,[['论文中的跨仿真结果',paper+'#evidence'],['回到探针实验',paper+'#simulation'],['继续读 MuJoCo', 'read.html?course=mujoco#workshop']]);
}
export function renderVisualMimic(view,ui){
  if(view==='paper')readPaper(ui);
  else readRepo(ui);
}
