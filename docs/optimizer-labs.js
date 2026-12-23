import {trace, nsPath, polar2, singular2} from './optimizer-math.js?v=opt1';

function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(label,fn){
  const b=el('button',label); b.type='button'; b.onclick=fn; return b;
}
function svg(tag,attrs,text){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(text!==undefined)n.textContent=text;
  return n;
}
const fmt=(x,d=4)=>Number(x.toFixed(d)).toString().replace('-','−');
const signed=(x,d=5)=>(+x.toFixed(d)>0?'+':'')+fmt(x,d);
const box=cls=>el('div',undefined,cls);
const signal='var(--nn-front)',update='var(--nn-write)',gradient='var(--nn-back)',ink='var(--nn-sub)';
function field(parent,label,min,max,step,value,change,format=fmt){
  const wrap=el('label',undefined,'study-range'),name=el('span',label),out=el('output'),input=el('input');
  Object.assign(input,{type:'range',min,max,step});
  input.setAttribute('aria-label',label);
  function set(x){
    input.value=x;out.value=format(input.valueAsNumber);
    input.setAttribute('aria-valuetext',out.value);
  }
  set(value);input.oninput=()=>{set(input.valueAsNumber);change();};
  name.append(out);wrap.append(name,input);parent.append(wrap);
  return {get:()=>input.valueAsNumber,set};
}
function lab(area,title){
  const root=box('response-lab opt-lab');
  root.id=area.id==='optimizers'?'adam-lab':area.id+'-lab';
  const choices=box('response-actions'),view=box('opt-view'),actions=box('response-actions opt-steps');
  const knobs=box('study-controls'),status=box('opt-caption');
  status.setAttribute('role','status');
  root.append(el('h3',title),choices,view,actions,knobs,status);area.append(root);
  return {root,choices,view,actions,knobs,status};
}
function buttons(parent,labels,choose){
  const group=labels.map((label,i)=>button(label,()=>choose(i)));parent.append(...group);
  return i=>group.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
}
// Advance discrete snapshots. Changing any control cancels playback.
function timeline(lab,start,end,initial,title,draw){
  let timer;
  const play=button('播放',()=>{
    if(timer){stop();return;}
    if(cursor.get()===end)go(start);
    play.textContent='暂停';
    timer=setInterval(()=>{go(cursor.get()+1);if(cursor.get()===end)stop();},800);
  });
  const back=button('上一步',()=>go(cursor.get()-1)),next=button('下一步',()=>go(cursor.get()+1));
  lab.actions.append(play,back,next);
  const cursor=field(lab.actions,title,start,end,1,initial,()=>go(cursor.get()),v=>v+' / '+end);
  function stop(){clearInterval(timer);timer=null;play.textContent=cursor.get()===end?'重播':'播放';}
  function go(i){
    cursor.set(Math.min(end,Math.max(start,i)));
    back.disabled=cursor.get()===start;next.disabled=cursor.get()===end;
    if(!timer)stop();
    draw();
  }
  lab.root.addEventListener('input',stop);
  lab.root.addEventListener('click',e=>{if(e.target!==play)stop();},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  return {get:cursor.get,go};
}
function metrics(pairs){
  const dl=el('dl',undefined,'opt-metrics');
  for(const [name,value] of pairs){
    const cell=box('opt-metric');cell.append(el('dt',name),el('dd',value));dl.append(cell);
  }
  return dl;
}
function stepBars(data,index,seek){
  const row=box('opt-gradients');
  const peak=Math.max(1,...data.map(Math.abs));
  data.forEach((g,i)=>{
    const b=button(signed(g,1),()=>seek(i+1));
    b.setAttribute('aria-label','第 '+(i+1)+' 步，梯度 '+g);
    b.setAttribute('aria-pressed',String(i===index));
    const bar=el('i');bar.style.height=(Math.abs(g)/peak*25)+'%';
    bar.style.background=gradient;
    bar.style[g>0?'bottom':'top']='50%';
    b.append(bar,el('span',String(i+1)));row.append(b);
  });
  return row;
}
function compareRows(items){
  const list=box('opt-bars');
  const extent=Math.max(1e-12,...items.map(row=>Math.abs(row[1])));
  for(const [title,value,color] of items){
    const row=box('opt-bar'),track=box('opt-track'),fill=el('i');
    const size=Math.abs(value)/extent*49;
    Object.assign(fill.style,{width:size+'%',left:(value<0?50-size:50)+'%',background:color});
    track.append(fill);row.append(el('span',title),track,el('strong',signed(value)));list.append(row);
  }
  return list;
}

export function adamLab(area){
  const ui=lab(area,'梯度变号前后的权重变化');
  const streams=[[-2,1,1,0,0,-6,1,1,1,1,1,1],[1,1,1,1,8,1,1,1,1,1,1,1],Array(12).fill(-2)];
  let selected=0;
  const mark=buttons(ui.choices,['突然反向','一次尖峰','恒定梯度'],i=>{
    selected=i;time.go([2,6,1][i]);
  });
  const time=timeline(ui,1,12,2,'梯度步数',draw);
  const beta1=field(ui.knobs,'一阶记忆 β₁',0,.99,.01,.9,draw);
  const beta2=field(ui.knobs,'二阶记忆 β₂',.8,.999,.001,.999,draw);
  const lr=field(ui.knobs,'学习率 η',.001,.05,.001,.01,draw);
  ui.choices.append(button('恢复初值',()=>{selected=0;beta1.set(.9);beta2.set(.999);lr.set(.01);time.go(2);}));
  function draw(){
    mark(selected);
    const series=streams[selected],t=time.get(),i=t-1,g=series[i],eta=lr.get();
    const grads=series.slice(0,t).map(x=>[[x]]);
    const state=method=>trace(grads,{method,lr:eta,beta1:beta1.get(),beta2:beta2.get(),momentum:beta1.get()})[i];
    const a=state('adam'),s=state('sgd'),m=state('momentum'),delta=a.delta[0][0];
    const label=el('div','输入梯度 gₜ　·　点任一列回放到该步','opt-sub');
    const history=stepBars(series,i,time.go);
    const previous=ui.view.querySelector('.opt-gradients');
    const focused=previous?.contains(document.activeElement);
    ui.view.replaceChildren(label,history,
      metrics([['一阶矩 m',fmt(a.m[0][0],6)],['二阶矩 v',fmt(a.v[0][0],6)],
        ['修正后 m̂',fmt(a.mHat[0][0],5)],['修正后 v̂',fmt(a.vHat[0][0],5)]]),
      el('div','本步权重变化 Δw　·　左减右增，同一步共用刻度','opt-sub'),
      compareRows([['SGD',s.delta[0][0],ink],['动量 SGD',m.delta[0][0],signal],['Adam',delta,update]]));
    if(focused)history.children[i].focus({preventScroll:true});
    const why=!g?'当前梯度为零，检查一阶矩是否还保留了过去的方向。':
      delta*g>0?'这一步 Adam 与普通 SGD 反向。把 β₁ 降到 0，再看两者的符号。':
      selected===1&&t>5?'尖峰已经过去，梯度平方仍留在 v 中。试着缩短二阶记忆。':
      '分子决定更新的符号，分母调节步长。';
    ui.status.textContent='第 '+t+' 步，g = '+signed(g)+'，Adam 的 Δw = '+signed(delta,6)+'，更新后 w = '+fmt(a.w[0][0],6)+'。'+why;
  }
  time.go(2);
}

export function decayLab(area){
  const ui=lab(area,'数据梯度为零时的权重衰减');
  let skipped=false;
  const mark=buttons(ui.choices,['梯度张量为 0','grad 为 None'],i=>{skipped=i===1;draw();});
  const w=field(ui.knobs,'初始权重',.02,2,.02,2,draw);
  const decay=field(ui.knobs,'衰减系数 λ',0,.5,.01,.1,draw);
  ui.choices.append(button('小权重 0.02',()=>{w.set(.02);skipped=false;draw();}),
    button('恢复 2.00',()=>{w.set(2);decay.set(.1);skipped=false;draw();}));
  function draw(){
    mark(+skipped);
    const x=w.get(),wd=decay.get(),lr=.1;
    const after=method=>skipped?x:trace([[[0]]],{initial:[[x]],lr,decay:wd,method})[0].w[0][0];
    const a=after('adam'),b=after('adamw');
    ui.view.replaceChildren(el('div','首次更新 · η = 0.1 · 初始动量为零','opt-sub'),
      metrics([['原权重',fmt(x)],['Adam + L₂',fmt(a,6)],['AdamW',fmt(b,6)]]),
      compareRows([['Adam + L₂',a-x,gradient],['AdamW',b-x,update]]));
    ui.status.textContent=skipped?'PyTorch 里这两种优化器都会跳过 grad 为 None 的参数。当前参数的步数和矩估计也不变。':
      wd===0?'衰减已关闭，两个优化器都不移动这个权重。':
      'Adam 将 '+fmt(wd*x,6)+' 计入梯度，AdamW 直接把原权重乘 '+fmt(1-lr*wd,5)+'。'+
      (a<0?'耦合的 L₂ 正则项使权重越过零点。':'将初始权重设为 0.02，比较两种更新后的权重符号。');
  }
  draw();
}

function matrixCard(title,matrix){
  const card=box('opt-card'),grid=box('opt-matrix');
  card.append(el('span',title),grid);
  const bound=Math.max(1,...matrix.flat().map(Math.abs));
  for(const x of matrix.flat()){
    const c=el('b',fmt(x,3));
    c.style.backgroundColor='rgba('+(x<0?'214,95,34':'26,115,180')+','+(.035+.16*Math.abs(x)/bound)+')';
    grid.append(c);
  }
  return card;
}

// Plot the full image of the unit circle, including rank-one and zero maps.
function footprint(title,m,color){
  const card=box('opt-footprint'),sv=singular2(m);
  card.append(el('strong',title));
  const s=svg('svg',{viewBox:'0 0 224 194',role:'img','aria-label':title+' 的奇异值 '+sv.map(v=>fmt(v,4)).join('、')});
  const cx=112,cy=97,r=43;
  const map=t=>{
    const c=Math.cos(t),d=Math.sin(t);
    return [cx+r*(m[0][0]*c+m[0][1]*d),cy-r*(m[1][0]*c+m[1][1]*d)];
  };
  s.append(svg('path',{d:'M15 97H209M112 7V187',stroke:'var(--nn-border)'}),
    svg('circle',{cx,cy,r,fill:'none',stroke:'var(--nn-neutral)','stroke-dasharray':'4 4'}));
  const path=Array.from({length:161},(_,i)=>map(i*Math.PI/80).map(x=>x.toFixed(3)).join(',')).join(' ');
  s.append(svg('polygon',{points:path,fill:color,'fill-opacity':.12,stroke:color,'stroke-width':2.5,'stroke-linejoin':'round'}));
  const [x,y]=map(0);
  s.append(svg('line',{x1:cx,y1:cy,x2:x,y2:y,stroke:color,'stroke-width':1.7}),
    svg('circle',{cx:x,cy:y,r:4,fill:color}));
  card.append(s,el('span','σ = '+sv.map(x=>fmt(x,3)).join(' / ')));
  return card;
}

export function muonLab(area){
  const ui=lab(area,'矩阵更新的方向与尺度');
  const matrices=[[[5,4],[4,5]],[[9,0],[0,1]],[[3,1],[0,1]],[[2,1],[4,2]],[[0,0],[0,0]]];
  let current=0,history=false;
  const mark=buttons(ui.choices,['相关梯度','对角梯度','非对称','秩一','全零'],i=>{current=i;time.go(time.get());});
  const past=button('加入上一批',()=>{history=!history;draw();});
  ui.choices.append(past);
  const time=timeline(ui,0,5,0,'NS 迭代次数',draw);
  ui.choices.append(button('第 5 轮',()=>time.go(5)),button('重置矩阵',()=>{history=false;current=0;time.go(0);}));
  function draw(){
    mark(current);past.setAttribute('aria-pressed',String(history));
    const g=matrices[current],grads=history?[[[-2,0],[0,3]],g]:[g];
    const adam=trace(grads,{method:'adam'}).at(-1).dir;
    const u=trace(grads,{method:'muon'}).at(-1);
    const k=time.get(),x=nsPath(u.pre)[k],q=polar2(u.pre);
    const images=box('opt-pair'),cards=box('opt-cards');
    images.append(footprint('Adam 方向',adam,signal),footprint('Muon · X'+['₀','₁','₂','₃','₄','₅'][k],x,update));
    cards.append(matrixCard('当前梯度 G',g),matrixCard('动量方向 P',u.pre),matrixCard('第 '+k+' 轮 X',x),matrixCard('理想极因子 Q',q));
    ui.view.replaceChildren(images,cards);
    const tip=history?'前一批 G = diag(−2, 3)，两种算法都已保留历史。看 P 与当前梯度 G 有何不同。':
      current===4?'梯度与历史全为零，两个更新方向都为零。':
      current===3?'秩一输入只有一个非零奇异值。反复迭代也不会凭空补出第二个方向。':
      k===0?'X₀ 为归一化后的初值。播放可逐步查看两个奇异值的变化。':
      k===5?'这是第 5 轮的有限近似。对照下方的理想极因子，注意两者的差值。':
      '每轮多项式分别作用于奇异值。继续播放，观察数值能否一直靠近 1。';
    ui.status.textContent=tip+' 当前比较的是学习率缩放前的方向。';
  }
  time.go(0);
}
