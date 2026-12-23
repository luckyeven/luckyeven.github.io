import {bindB93} from './b93-lesson.js';
import {base, btn, el, num, plot, sample, svg} from './response-labs.js?v=edit2';

const X = [[2, -1], [1, 1], [0, 1]];
const target = [1, .2, -.2];
const dot = ([a,b], [x,y]) => a*x + b*y;
const fmt = value => num(value, 4);
const pair = values => '[' + values.map(fmt).join(', ') + ']';

function lessonLab(section, title) {
  const lab = base(section, title);
  lab.box.classList.add('math-lab','nn-example');
  return lab;
}

// Steps can be played, paused or examined individually with the same slider.
function timeline(lab, label, end, period, draw, caption=String, initial=0) {
  let timer;
  const cursor = lab.range(label, 0, end, 1, initial, update);
  function update() {
    cursor.out.value = caption(cursor.get());
    cursor.input.setAttribute('aria-valuetext', cursor.out.value);
    draw();
  }
  cursor.out.value = caption(initial);
  cursor.input.setAttribute('aria-valuetext',cursor.out.value);
  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = cursor.get() === end ? '重播' : cursor.get() ? '继续' : '播放';
  }
  function seek(step) {
    cursor.set(step);
    update();
    if (!timer || cursor.get() === end) stop();
  }
  const play = btn('播放', () => {
    if (timer) return stop();
    if (cursor.get() === end) seek(0);
    play.textContent = '暂停';
    timer = setInterval(() => seek(cursor.get()+1), period);
  });
  lab.actions.append(play, btn('上一步', () => seek(cursor.get()-1)),
    btn('下一步', () => seek(cursor.get()+1)), btn('回到起点', () => seek(0)));
  lab.box.addEventListener('input', stop);
  lab.box.addEventListener('click', e => { if (e.target !== play) stop(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return {get:cursor.get, seek};
}

export function matrixLab(section) {
  const lab = lessonLab(section, '逐帧计算矩阵与向量的乘积');
  const step = timeline(lab, '乘加步数', 6, 1150, draw);
  const w1 = lab.range('位置权重', -.6, .6, .02, .4, draw);
  const w2 = lab.range('速度权重', -.6, .6, .02, -.2, draw);
  lab.actions.append(btn('第一次更新', () => { w1.set(.22); w2.set(-.1); step.seek(6); }),
    btn('最小二乘解', () => { w1.set(.4); w2.set(-.2); step.seek(6); }));
  function draw() {
    const weights = [w1.get(), w2.get()];
    const values = X.map(row => dot(row, weights));
    const n = step.get(), r = Math.max(0,Math.ceil(n/2)-1), c = n%2 ? 0 : 1;
    const product = X[r][c]*weights[c];
    const note = n ? '第 '+(r+1)+' 帧，第 '+(c+1)+' 列。'+
      X[r][c]+' × ('+weights[c]+') = '+fmt(product)+'。'+
      (c ? '加上前一项，得到 '+fmt(values[r])+'。' : '暂存这一项，再乘第二列。')
      : '先选第 1 帧。每帧要做两次乘法，把乘积相加才得到这一帧的预测。';
    lab.paint([['帧号',r+1],['当前乘积',n ? fmt(product) : '—'],
      ['行内累加',n ? fmt(c ? values[r] : product) : '—']], [], note);
    const board = el('div', undefined, 'mml-matrices');
    function block(title, data, highlight) {
      const group = el('div', undefined, 'mml-block');
      group.append(el('strong',title));
      const grid = el('div', undefined, 'mml-grid');
      grid.style.gridTemplateColumns = 'repeat('+data[0].length+',1fr)';
      data.forEach((row,i) => row.forEach((x,j) => {
        const cell = el('span', x);
        if (highlight(i,j)) cell.classList.add('is-current');
        grid.append(cell);
      }));
      group.append(grid);
      return group;
    }
    board.append(block('X', X, (i,j) => n && i===r && j===c), el('b','×'),
      block('w',weights.map(x=>[x]),i=>n && i===c),el('b','='),
      block('预测',values.map((v,i)=>[n>=2*i+2 ? fmt(v) : '·']),i=>n && i===r));
    lab.panel.append(board);
  }
  lab.watch(draw);
}

// A square coordinate system preserves angles and orthogonal projections.
function axes(panel, label, xLabel, yLabel, origin, radius) {
  const canvas = svg('svg',{viewBox:'0 0 330 294',role:'img','aria-label':label});
  canvas.classList.add('mml-plane');
  panel.append(canvas);
  const scale = 119/radius;
  const xy = ([x,y]) => [163+(x-origin[0])*scale,144-(y-origin[1])*scale];
  function line(points, color, width=1.8, dashed=false) {
    canvas.append(svg('polyline',{points:points.map(v=>xy(v).join(',')).join(' '),
      stroke:color,fill:'none','stroke-width':width,'stroke-dasharray':dashed?'4 4':'none'}));
  }
  function point(v, color, size=4.5) {
    const [cx,cy]=xy(v);
    canvas.append(svg('circle',{cx,cy,r:size,fill:color,stroke:'white','stroke-width':1}));
  }
  const [cx,cy]=origin;
  const extent=1.06*radius;
  for(const offset of [-1,-.5,0,.5,1]) {
    const x=cx+radius*offset,y=cy+radius*offset;
    line([[x,cy-extent],[x,cy+extent]],'var(--nn-border)',1);
    line([[cx-extent,y],[cx+extent,y]],'var(--nn-border)',1);
    canvas.append(svg('text',{x:xy([x,y])[0],y:286,'text-anchor':'middle'},num(x,2)),
      svg('text',{x:37,y:xy([x,y])[1]+4,'text-anchor':'end'},num(y,2)));
  }
  line([[cx-extent,0],[cx+extent,0]],'var(--nn-neutral)',1.2);
  line([[0,cy-extent],[0,cy+extent]],'var(--nn-neutral)',1.2);
  canvas.append(svg('text',{x:304,y:xy([0,0])[1]+4},xLabel),svg('text',{x:xy([0,0])[0]+7,y:14},yLabel));
  return {line,point};
}

export function projectionLab(section) {
  const lab=lessonLab(section,'投影方向与残差');
  const angle=timeline(lab,'投影轴角度',180,42,draw,n=>(n-90)+'°');
  lab.actions.append(btn('沿位置轴',()=>angle.seek(90)),btn('几乎平行',()=>angle.seek(63)),
    btn('几乎垂直',()=>angle.seek(153)));
  function draw() {
    const deg=angle.get()-90, t=deg*Math.PI/180;
    const u=[Math.cos(t),Math.sin(t)], x=X[0], length=dot(u,x);
    const project=u.map(a=>a*length);
    const error=Math.hypot(x[0]-project[0],x[1]-project[1]);
    lab.paint([['轴的方向',deg+'°'],['有符号投影',fmt(length)],['残差长度',fmt(error)]],
      [['原观测 x',0],['投影',1],['丢掉的分量',2]],
      '投影坐标为 '+pair(project)+'。长度平方相加，'+fmt(length*length)+' + '+fmt(error*error)+' ≈ 5。穿过原点的虚线是投影轴。从观测点到投影轴的垂线段表示残差。');
    const {line,point}=axes(lab.panel,'向量及其在旋转直线上的投影','位置','速度',[0,0],2.5);
    line([u.map(v=>-v*2.5),u.map(v=>v*2.5)],'var(--plot-secondary)',1.4,true);
    line([[0,0],x],'var(--plot-primary)',3);
    line([project,x],'var(--plot-compare)',2.3,true);
    line([[0,0],project],'var(--plot-secondary)',3);
    point(x,'var(--plot-primary)');point(project,'var(--plot-secondary)');
  }
  lab.watch(draw);
}

export function neuronLab(section) {
  const lab=lessonLab(section,'沿计算图反传一次');
  const step=timeline(lab,'计算步骤',6,1350,draw);
  const w=lab.range('第一个权重',-1.5,1.5,.05,0,draw);
  lab.actions.append(btn('回到零点',()=>{w.set(0);step.seek(6);}),
    btn('负向饱和',()=>{w.set(-1.5);step.seek(6);}));
  function draw() {
    const z=2*w.get(), a=Math.tanh(z), delta=(a-1)*(1-a*a);
    const stages=[
      ['输入 x','[2, −1]','先固定第二个权重和偏置为 0，标签 y=1。'],
      ['加权和 z',fmt(z),'第一项是 2 乘第一个权重，第二项和偏置都是零。'],
      ['激活 a',fmt(a),'把加权和送进 tanh。激活值越接近 ±1，切线越平。'],
      ['损失 L',fmt((a-1)**2/2),'用输出减标签，平方后除以 2。前向计算到这里结束。'],
      ['∂L/∂a',fmt(a-1),'现在反向走。损失对输出的导数等于预测减标签。'],
      ['∂L/∂z',fmt(delta),'乘 tanh 当前的斜率 '+fmt(1-a*a)+'，得到传给加权和的梯度。'],
      ['∂L/∂w₁',fmt(2*delta),'分别乘输入 2 和 −1，两个权重的梯度为 '+pair([2*delta,-delta])+'。偏置梯度为 '+fmt(delta)+'。']
    ];
    const n=step.get();
    lab.box.dataset.phase=n<4?'forward':'back';
    lab.paint([['方向',n<4?'前向':'反向'],[stages[n][0],stages[n][1]],['局部斜率',fmt(1-a*a)]],
      [['tanh(z)',0],['切线',2]],stages[n][2]);
    const chain=el('div',undefined,'mml-chain');
    stages.forEach(([label,value],i)=>{
      const cell=el('div',undefined,i===n?'is-current':'');
      cell.append(el('span',label),el('strong',i<=n?value:'·'));
      chain.append(cell);
    });
    lab.panel.append(chain);
    const tangent=x=>a+(x-z)*(1-a*a);
    plot(lab.panel,{name:'激活值',unit:'z',xs:[-4,-2,0,2,4],ys:[-1.25,-.5,0,.5,1.25],height:185,
      lines:[[sample(-4,4,180).map(x=>[x,Math.tanh(x)]),0],
        [[[z-1,tangent(z-1)],[z+1,tangent(z+1)]],2,true]],mark:[z,a]});
  }
  lab.watch(draw);
}

function regression(w) {
  const errors=X.map((row,i)=>dot(row,w)-target[i]);
  const gradient=[0,1].map(j=>errors.reduce((s,e,i)=>s+e*X[i][j],0)/X.length);
  return {gradient,loss:errors.reduce((s,e)=>s+e*e,0)/(2*X.length)};
}

export function descentLab(section) {
  const lab=lessonLab(section,'不同学习率下的下降轨迹');
  lab.box.dataset.phase='update';
  const step=timeline(lab,'迭代次数',12,670,draw);
  const rate=lab.range('学习率 η',.05,1.2,.05,.3,draw);
  for (const eta of [.3,1,1.2]) lab.actions.append(btn('η = '+eta,()=>{rate.set(eta);step.seek(0);}));
  function draw() {
    const eta=rate.get(), path=[[0,0]];
    for(let i=0;i<step.get();i++) {
      const w=path.at(-1), {gradient}=regression(w);
      path.push(w.map((v,j)=>v-eta*gradient[j]));
    }
    const current=path.at(-1), {loss,gradient}=regression(current);
    const center=[.4,-.2];
    const radius=eta>1.1?3.2:.6;
    lab.paint([['位置权重',fmt(current[0])],['速度权重',fmt(current[1])],
      ['损失',loss<.0001?loss.toExponential(2):num(loss,6)]],
      [['迭代轨迹',0],['最小二乘解',1],['当前位置',2]],
      '此处梯度 '+pair(gradient)+'。'+(eta>1.1?'画面已缩小。跨过最低点之后，陡峭方向的误差逐步放大。':
        eta>.55?'迭代轨迹越过中心后折返。':'每步都沿负梯度方向移动，越靠近中心，步子越小。'));
    const {line,point}=axes(lab.panel,'两个参数的损失等高线与梯度下降轨迹','w₁','w₂',center,radius);
    // XᵀX has orthogonal principal directions at −π/8 and 3π/8.
    const angle=-Math.PI/8, ratio=Math.sqrt((4-Math.SQRT2)/(4+Math.SQRT2));
    for(const fraction of [.15,.32,.55,.78,1.02]) {
      const oval=sample(0,2*Math.PI,100).map(t=>{
        const a=radius*fraction*ratio*Math.cos(t),b=radius*fraction*Math.sin(t);
        return [center[0]+a*Math.cos(angle)-b*Math.sin(angle),center[1]+a*Math.sin(angle)+b*Math.cos(angle)];
      });
      line(oval,'var(--nn-neutral)',1.2);
    }
    line(path,'var(--plot-primary)',2);
    for(const v of path) point(v,'var(--plot-primary)',3);
    point(center,'var(--plot-secondary)',6);
    point(current,'var(--plot-compare)',4.5);
  }
  lab.watch(draw);
}

export function advantageLab(section) {
  const lab=lessonLab(section,'从末帧向前递推优势');
  const step=timeline(lab,'已回算的帧数',3,1600,draw);
  const lambda=lab.range('衰减系数 λ',0,1,.05,.8,draw);
  for (const value of [0,.8,1]) lab.actions.append(btn('λ = '+value,()=>{lambda.set(value);step.seek(3);}));
  function draw() {
    const rewards=[.2,.1,1], values=[.5,.4,.6,0], gamma=.9;
    const deltas=rewards.map((r,t)=>r+gamma*values[t+1]-values[t]);
    const advantages=[0,0,0,0], start=3-step.get(), factor=gamma*lambda.get();
    for(let t=2;t>=start;t--) advantages[t]=deltas[t]+factor*advantages[t+1];
    const precise=v=>num(v,5);
    const message=start===3?'真终止后没有下一段回报，先把 A₃ 置零。每一步填入一行。':
      'A'+start+' = '+fmt(deltas[start])+' + '+fmt(factor)+' × '+precise(advantages[start+1])+' = '+precise(advantages[start])+'。';
    lab.paint([['下一拍权重',fmt(factor)],['首帧优势',start?'—':precise(advantages[0])],
      ['首帧价值目标',start?'—':precise(advantages[0]+values[0])]],[],message);
    const grid=el('div',undefined,'mml-gae');
    for(const title of ['时刻','奖励','V','δ','优势']) grid.append(el('strong',title));
    rewards.forEach((r,t)=>{
      for(const v of [t,r,values[t],fmt(deltas[t]),t<start?'·':precise(advantages[t])]) {
        grid.append(el('span',v,t===start?'is-current':''));
      }
    });
    lab.panel.append(grid);
  }
  lab.watch(draw);
}

export function policyLab(section) {
  const lab=lessonLab(section,'同一动作在新旧策略下的概率密度');
  const preview=bindB93(section,{title:'区分策略均值与已采样动作',joint:'left_knee_pitch',camera:'left',
    note:'用教学映射 q = 0.45 + 0.25a 把标量动作放到左膝。模型显示均值对应的目标角，旧样本 a = 0.4 在整个实验中保持不变。'});
  const step=timeline(lab,'新策略均值 μ',120,65,draw,n=>String((n-40)/100),50);
  const advantage=lab.range('优势 A',-1,1,.1,.5,draw);
  const epsilon=lab.range('裁剪宽度 ε',.05,.4,.05,.2,draw);
  for(const [mu,a] of [[.1,.5],[.4,.5],[-.2,-.5],[.4,-.5]]) {
    lab.actions.append(btn('μ = '+mu+'，A = '+a,()=>{
      advantage.set(a);epsilon.set(.2);step.seek(Math.round((mu+.4)*100));
    }));
  }
  function draw() {
    const mu=(step.get()-40)/100, sigma=.5, action=.4, adv=advantage.get(), eps=epsilon.get();
    const density=(x,m)=>Math.exp(-.5*((x-m)/sigma)**2)/(sigma*Math.sqrt(2*Math.PI));
    const old=density(action,0), next=density(action,mu), ratio=next/old;
    const clipped=r=>Math.min(r*adv,Math.min(1+eps,Math.max(1-eps,r))*adv);
    const limited=clipped(ratio)<ratio*adv-1e-10;
    preview({angles:{left_knee_pitch:.45+.25*mu},detail:'均值目标 '+fmt(.45+.25*mu)+' rad　固定样本目标 0.55 rad。'+(limited?'裁剪的是代理目标，原动作没有改变。':'当前采用未裁剪的目标值。')});
    lab.paint([['新均值 μ',fmt(mu)],['密度比 r',fmt(ratio)],['单样本目标',fmt(clipped(ratio))]],
      [['新策略',0],['旧策略与未裁剪目标',2],['裁剪后目标',1]],
      '固定 a = 0.4。新密度 '+fmt(next)+' ÷ 旧密度 '+fmt(old)+'，未裁剪目标为 '+fmt(adv*ratio)+'。'+
      (adv===0?'优势为零，本条样本的策略梯度为零。':limited?'当前在平台上，这一项对密度比的斜率为零。':'当前保留 rA 的值。继续移动均值，观察下图是否进入平台。'));
    const xs=sample(-1.6,2,180);
    plot(lab.panel,{name:'动作密度',unit:'动作 a',xs:[-1.6,-.8,0,.4,.8,1.6,2],ys:[0,.2,.4,.6,.8],
      lines:[[xs.map(x=>[x,density(x,0)]),2,true],[xs.map(x=>[x,density(x,mu)]),0]],mark:[action,next]});
    const ratios=[0,1-eps,1+eps,1.6];
    const domain=adv<0?[-1.6,-1.2,-.8,-.4,0]:[0,.4,.8,1.2,1.6];
    plot(lab.panel,{name:'PPO 目标',unit:'密度比 r',xs:[0,.4,.8,1,1.2,1.6],ys:domain,
      lines:[[ratios.map(r=>[r,adv*r]),2,true],[ratios.map(r=>[r,clipped(r)]),1]],
      mark:[ratio,clipped(ratio),1]});
  }
  lab.watch(draw);
}
