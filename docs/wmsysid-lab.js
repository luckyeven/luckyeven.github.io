// One frozen, differentiable, analytic velocity model. All readings are synthetic.
// z = [(J - .10)/.40, (b - .20)/1.20]. No weights or simulator are loaded.
const dt=.02, steps=60, scale=.1, count=200;
export const truth=Object.freeze([.2,1/3]);
const physical=([j,b])=>[.1+.4*j,.2+1.2*b];
const command=(k,A)=>.6+(Math.floor(k/10)%2?-A:A);
const sigmoid=x=>1/(1+Math.exp(-x));

export function velocities(z,A){
  const [J,b]=physical(z), values=[1];
  for(let k=0;k<steps;k++){
    const v=values[k];
    values.push(v+dt*(command(k,A)-b*v)/J);
  }
  return values;
}

// Differentiate each state with respect to normalized parameters. The initial
// velocity is fixed. Only steps 1..60 contribute to loss and GN curvature.
export function evaluate(z,A,obs=velocities(truth,A)){
  const [J,b]=physical(z), v=velocities(z,A);
  const decay=1-dt*b/J;
  let dj=0, db=0, jj=0, jb=0, bb=0, gj=0, gb=0, loss=0, sq=0;
  for(let k=0;k<steps;k++){
    dj=decay*dj-.4*(v[k+1]-v[k])/J;
    db=decay*db-1.2*dt*v[k]/J;
    const r=(v[k+1]-obs[k+1])/scale, u=dj/scale, w=db/scale;
    const factor=2*r/(1+r*r);
    loss+=Math.log1p(r*r);
    sq+=r*r;
    gj+=factor*u;
    gb+=factor*w;
    jj+=u*u;
    jb+=u*w;
    bb+=w*w;
  }
  // Compare full/diagonal Laplace scales in physical units. Fixed R and κ=1
  // here illustrate the matrix arithmetic only, not empirical coverage.
  const a=jj+12,d=bb+12,det=a*d-jb*jb;
  return {J,b,z,v,loss:loss/steps,rmse:scale*Math.sqrt(sq/steps),
    grad:[gj/steps,gb/steps],curvature:[jj,jb,bb],
    full:[.4*Math.sqrt(d/det),1.2*Math.sqrt(a/det)],
    diagonal:[.4/Math.sqrt(a),1.2/Math.sqrt(d)]};
}

export function identify(A=1.5){
  if(!Number.isFinite(A)||A<0||A>2)throw new RangeError('力矩幅值需在 0 至 2 N·m 之间');
  const obs=velocities(truth,A), frames=[];
  const x=[0,0],m=[0,0],s=[0,0];
  for(let t=0;t<=count;t++){
    const z=x.map(sigmoid), frame=evaluate(z,A,obs);
    frames.push(frame);
    if(t===count)break;
    for(let i=0;i<2;i++){
      const g=frame.grad[i]*z[i]*(1-z[i]);
      m[i]=.9*m[i]+.1*g;
      s[i]=.999*s[i]+.001*g*g;
      const mh=m[i]/(1-.9**(t+1)), sh=s[i]/(1-.999**(t+1));
      x[i]-=.08*mh/(Math.sqrt(sh)+1e-8);
    }
  }
  return {obs,frames};
}

const num=(x,n=4)=>Math.abs(x)>0&&Math.abs(x)<.001?x.toExponential(2):Number(x.toFixed(n)).toString();
function tag(type,cls,text){
  const node=document.createElement(type);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
}
const box=cls=>tag('div','wm-'+cls);
const label=s=>tag('span',null,s);
function button(caption,fn){
  const b=tag('button',null,caption);
  b.type='button';b.onclick=fn;
  return b;
}
function range(title,min,max,step,value,action){
  const row=tag('label','wm-range');
  const r=tag('input'), out=tag('span','wm-value');
  Object.assign(r,{type:'range',min,max,step,value});
  r.setAttribute('aria-label',title);
  r.oninput=()=>action(r.valueAsNumber);
  row.append(label(title),r,out);
  return {row,r,out};
}
function svg(name,attrs,text){
  const n=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(text!=null)n.textContent=text;
  return n;
}
function panel(charts,title,legend){
  const p=box('figure'),key=box('legend');
  const chart=svg('svg',{viewBox:'0 0 310 204',role:'img','aria-label':title});
  for(const [text,tone] of legend)key.append(tag('span','wm-'+tone,text));
  p.append(tag('strong',null,title),key,chart);
  charts.append(p);
  return chart;
}
const X=t=>39+250*t,Y=t=>168-146*t;
const tick=(x,y,text,anchor='middle')=>svg('text',{x,y,'text-anchor':anchor,fill:'currentColor','font-size':11},text);
const line=(x1,y1,x2,y2)=>svg('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-opacity':.18});
const trace=(pts,x,y)=>pts.map((pt,i)=>(i?'L':'M')+x(pt,i).toFixed(2)+' '+y(pt,i).toFixed(2)).join('');
function velocityPlot(chart,{frames,obs}){
  // Hold the scale fixed over the animation, even at the initial estimate.
  const values=frames.map(f=>f.v).concat([obs]);
  const lo=Math.min(...values.map(v=>Math.min(...v)),.7);
  const hi=Math.max(...values.map(v=>Math.max(...v)),1.3);
  const mid=(hi+lo)/2, width=(hi-lo)*1.1;
  const map=v=>Y(.5+(v-mid)/width);
  const path=v=>trace(v,(_,i)=>X(i/steps),map);
  chart.replaceChildren(tick(X(0),12,'rad/s','start'),tick(X(1),201,'时间 / s','end'));
  for(let i=0;i<=4;i++){
    const y=Y(i/4);
    chart.append(line(X(0),y,X(1),y),tick(X(0)-6,y+4,num(mid+width*(i/4-.5),2),'end'));
    const x=X(i/4);
    chart.append(line(x,Y(0),x,Y(1)),tick(x,Y(0)+15,num(1.2*i/4,1)));
  }
  const pred=svg('path',{fill:'none',stroke:'var(--wm-blue)','stroke-width':2,'stroke-dasharray':'5 3'});
  chart.append(svg('path',{d:path(obs),fill:'none',stroke:'var(--wm-teal)','stroke-width':3}),pred);
  return f=>pred.setAttribute('d',path(f.v));
}

// Draw the loss field once for each command. Grid points include the truth
// exactly, so the constant-velocity valley remains visible at any width.
function lossPlot(chart,{frames,obs},A){
  const N=45, colors=['#155496','#176aaf','#247ec0','#3698c5','#4bb2c4','#66ccc2','#8adac8','#b0e8d4','#cef3e6','#e4f7f0'];
  const buckets=colors.map(()=>'');
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){
    const z=[i/N,j/N],pred=velocities(z,A);
    let total=0;
    for(let k=1;k<=steps;k++)total+=Math.log1p(((pred[k]-obs[k])/scale)**2);
    const level=Math.min(colors.length-1,Math.floor(1.6*Math.log1p(100*total/steps)));
    const left=X(Math.max(0,(i-.5)/N)), top=Y(Math.min(1,(j+.5)/N));
    const dx=X(Math.min(1,(i+.5)/N))-left+.15,dy=Y(Math.max(0,(j-.5)/N))-top+.15;
    buckets[level]+='M'+left.toFixed(2)+' '+top.toFixed(2)+'h'+dx.toFixed(2)+'v'+dy.toFixed(2)+'h-'+dx.toFixed(2)+'Z';
  }
  chart.replaceChildren(tick(X(0),12,'b / (N·m·s/rad)','start'),tick(X(1),201,'J / (kg·m²)','end'));
  buckets.forEach((d,i)=>{if(d)chart.append(svg('path',{d,fill:colors[i]}));});
  for(let i=0;i<=4;i++)chart.append(tick(X(i/4),Y(0)+15,num(.1+.1*i,1)));
  for(let i=0;i<=3;i++)chart.append(tick(X(0)-6,Y(i/3)+4,num(.2+.4*i,1),'end'));
  const x=f=>X(f.z[0]),y=f=>Y(f.z[1]);
  const trail=svg('path',{fill:'none',stroke:'#6d341a','stroke-width':1.6});
  const now=svg('circle',{r:4.5,fill:'#ff873c',stroke:'#492505','stroke-width':1.4});
  const star=svg('path',{d:'M-8 0H8 M0 -8V8',stroke:'#fff','stroke-width':3,
    transform:'translate('+X(truth[0])+' '+Y(truth[1])+')'});
  chart.append(trail,star,now);
  return (f,i)=>{
    trail.setAttribute('d',trace(frames.slice(0,i+1),x,y));
    now.setAttribute('cx',x(f));now.setAttribute('cy',y(f));
  };
}

export function renderWmLab(root){
  const card=box('lab'), presets=box('buttons'), buttons=box('buttons'), charts=box('charts'), stats=box('stats');
  const addStat=(caption,unit)=>{
    const item=box('metric'),v=tag('strong');
    item.append(label(caption),v,tag('small',null,unit));stats.append(item);
    return v;
  };
  const j=addStat('惯量 J','真值 0.18 kg·m²'),b=addStat('阻尼 b','真值 0.6 N·m·s/rad');
  const rms=addStat('速度 RMSE','rad/s'), loss=addStat('平均损失','无量纲');
  const speed=panel(charts,'角速度预测',[['━ 合成观测','teal'],['┄ 模型预测','blue']]);
  const field=panel(charts,'参数平面上的损失',[['＋ 真值','blue'],['● 当前估计','orange'],['深蓝处损失小','muted']]);
  const info=box('explain'),hint=box('explain');
  const reveal=tag('details'),uncertainty=box('sigma');
  reveal.append(tag('summary',null,'通过曲率检查参数可靠性'),uncertainty,
    tag('p',null,'在归一化参数 z 上累计各步的速度残差雅可比外积，按式 (4) 计算后换回物理单位。完整算法保留两列的关联，对角近似忽略关联。即使两种结果接近，也要看标准差本身。匀速收敛后 σJ 约为 0.1155 kg·m²，与区间上均匀分布的先验标准差相同。'),
    tag('p',null,'这里固定 R = (0.1 rad/s)² I、κ = 1，未拟合残差方差，未做覆盖率校准。这些数值只用于比较局部敏感性，不能当作实测置信区间。'));
  let A=1.5, iteration=0, run, drawV,drawL,request=0;
  const amp=range('力矩幅值 A',0,2,.05,A,reset);
  const cursor=range('迭代次数',0,count,1,0,n=>{pause();show(n);});
  const play=button('播放辨识',toggle),next=button('单步',()=>{pause();show(iteration+1);});
  const first=button('回到起点',()=>{pause();show(0);});
  const last=button('看第 200 步',()=>{pause();show(count);});
  play.className='wm-main';buttons.append(play,next,first,last);
  const options=[['匀速',0],['小扰动',.05],['交替加减速',1.5]].map(([name,value])=>{
    const btn=button(name,()=>reset(value));presets.append(btn);return {btn,value};
  });
  card.append(tag('strong','wm-prompt','比较两段速度曲线重合时的惯量估计'),
    tag('p',null,'先选「匀速」，看第 200 步。再选「交替加减速」，播放同样的辨识过程。观察损失图中的估计点能不能回到十字中心。'),
    presets,amp.row,info,charts,buttons,cursor.row,stats,hint,reveal,
    tag('small','wm-boundary','单轴合成实验 · 固定解析模型代替学习得到的世界模型。初速 1 rad/s，输入力矩在 0.6 + A 和 0.6 − A N·m 之间每 0.2 s 切换。每 20 ms 推演一次，连续 60 步。只拟合 J 和 b，未加入传感器噪声、执行延迟或接触。'));
  root.append(card);

  function show(n){
    iteration=Math.min(count,Math.max(0,n));
    const f=run.frames[iteration];
    cursor.r.value=iteration;cursor.out.textContent=iteration+' / '+count;
    j.textContent=num(f.J,5);b.textContent=num(f.b,5);
    rms.textContent=num(f.rmse,5);loss.textContent=num(f.loss,5);
    drawV(f);drawL(f,iteration);
    const error=Math.abs(f.J-.18)/.18*100;
    hint.textContent='惯量相对误差 '+num(error,2)+'%。'+(A===0?
      '当 b = 0.6 且速度恒为 1 时，输入力矩刚好抵消阻尼，净力矩为零。沿深蓝色横带换任何 J 都能匹配观测。':
      '力矩变化使角速度偏离初值。不同 J 会给出不同的加速度。留意深蓝区域在惯量方向有多宽。');
    uncertainty.replaceChildren(
      label('完整矩阵 / 对角近似 · 局部标准差'),
      label('σJ　'+num(f.full[0],5)+' / '+num(f.diagonal[0],5)+' kg·m²'),
      label('σb　'+num(f.full[1],5)+' / '+num(f.diagonal[1],5)+' N·m·s/rad'));
    first.disabled=iteration===0;next.disabled=last.disabled=iteration===count;
    if(!request)play.textContent=iteration===count?'重新播放':'播放辨识';
  }
  function pause(){
    if(request)cancelAnimationFrame(request);
    request=0;play.textContent=iteration===count?'重新播放':'播放辨识';
  }
  function toggle(){
    if(request){pause();return;}
    if(iteration===count)show(0);
    const t0=performance.now(),start=iteration;
    function step(now){
      if(!card.isConnected||document.hidden){pause();return;}
      const n=start+Math.floor(Math.max(0,now-t0)/50);
      if(n!==iteration)show(n);
      if(iteration===count)pause();
      else request=requestAnimationFrame(step);
    }
    play.textContent='暂停';request=requestAnimationFrame(step);
  }
  function reset(a){
    pause();A=a;run=identify(A);
    amp.r.value=A;amp.out.textContent=num(A,2)+' N·m';
    options.forEach(({btn,value})=>btn.setAttribute('aria-pressed',String(value===A)));
    const alt=evaluate([.85,truth[1]],A,run.obs);
    info.textContent='把真值 J = 0.18 换成 0.44 kg·m²，保持 b 不变，速度 RMSE 为 '+num(alt.rmse,5)+' rad/s。';
    drawV=velocityPlot(speed,run);drawL=lossPlot(field,run,A);show(0);
  }
  reset(A);
}

export function renderWmResults(data,{section,el,paragraph,link}){
  const area=section('hardware','MK1 实机 · 离线修正与在线适应');
  paragraph(area,data.intro);
  for(const item of data.cases){
    area.append(el('h3',item.title));
    paragraph(area,item.description);
    const wrap=el('div',undefined,'study-table wm-results');
    const table=el('table');
    table.setAttribute('aria-label',item.title);
    const header=table.createTHead().insertRow();
    for(const text of item.rows[0]){
      const th=el('th',text);th.scope='col';header.append(th);
    }
    const body=table.createTBody();
    for(const [name,...values] of item.rows.slice(1)){
      const row=body.insertRow(),th=el('th',name);th.scope='row';row.append(th);
      for(const v of values)row.insertCell().textContent=v;
    }
    wrap.append(table);area.append(wrap);
    for(const note of item.notes)paragraph(area,note);
  }
  area.append(el('h3','控制周期、更新耗时与收敛时间'));
  paragraph(area,data.timing);
  const links=el('div',undefined,'related-cards');
  links.append(link('可微世界模型 · 多步预测','read.html?course=world-model#lab'),
    link('执行器辨识 · 激励与回归','read.html?course=identification#lab'),
    link('关节扫频 · 延迟与相位','read.html?course=bode#sweep'));
  area.append(links);
}
