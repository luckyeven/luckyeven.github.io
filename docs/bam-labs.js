const fmt = (v, digits=3) => v.toFixed(digits);
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));

export function electrical(p,e,omega,vin,load,sag,kp) {
  const v = Math.max(6,vin-sag*load);
  const emf = p.kt*omega;
  const raw = kp*p.gain*e;
  let u = raw;
  if (p.current_limit) {
    const r = Math.sqrt(emf*emf+4*v*p.R*p.current_limit);
    u = clamp(raw,(emf-r)/(2*v),(emf+r)/(2*v));
  }
  const duty = clamp(u,-1,1);
  const amps = (duty*v-emf)/p.R;
  return {v,emf,raw,duty,amps,torque:p.kt*amps,supply:duty*amps,limited:u!==raw,saturated:duty!==u};
}

export function budget(p,m,e,w,scale=1,warp=false) {
  const S = Math.exp(-Math.pow(Math.abs(w)/p.dtheta_stribeck,p.alpha));
  const load = Math.abs(p.load_friction_external*e-p.load_friction_motor*m);
  const slow = S*(p.friction_stribeck+
    Math.abs(p.load_friction_external_stribeck*e-p.load_friction_motor_stribeck*m));
  const use = warp || (Math.sign(m)!==Math.sign(e) && Math.abs(m)!==Math.abs(e));
  const quad = use ? S*(Math.abs(m)>Math.abs(e)
    ?p.load_friction_external_quad*e*e:p.load_friction_motor_quad*m*m) : 0;
  const loss = scale*(p.friction_base+load+slow+quad);
  const visc = p.friction_viscous*Math.abs(w);
  return {S,load,slow,quad,loss,visc};
}

function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text!==undefined) n.textContent=text;
  if (cls) n.className=cls;
  return n;
}
function button(text,fn) {
  const b=node('button',text);
  b.type='button'; b.onclick=fn;
  return b;
}
function select(area,title,items) {
  const label=node('label',title);
  const input=node('select');
  for (const [key,text] of items) input.add(new Option(text,key));
  label.append(input); area.append(label);
  return input;
}
function meter(area) {
  const dl=node('dl',undefined,'bam-values');
  area.append(dl);
  return (rows)=>{
    dl.replaceChildren(...rows.map(([s,t])=>{
      const box=node('div');
      box.append(node('dt',s),node('dd',t));
      return box;
    }));
  };
}
function numbers(box,defs,update) {
  const group=node('div',undefined,'study-controls');
  box.append(group);
  const inputs=defs.map(([label,min,max,step,value])=>{
    const l=node('label',undefined,'study-range');
    const title=node('span',label), out=node('output',value);
    const range=node('input');
    Object.assign(range,{type:'range',min,max,step,defaultValue:value});
    range.setAttribute('aria-label',label);
    title.append(out); l.append(title,range); group.append(l);
    range.oninput=()=>{out.value=range.value;update();};
    return range;
  });
  return inputs;
}
const gears=[['mg','金属齿轮 · MG'],['plastic','塑料齿轮 · XL330']];
function controls(area,params,defs,update) {
  const box=node('div',undefined,'bam-lab');
  area.append(box);
  const bar=node('div',undefined,'bam-bar');
  box.append(bar);
  const gear=select(bar,'模型',gears);
  const inputs=numbers(box,defs,draw);
  const display=meter(box);
  const note=node('div',undefined,'gait-output');
  box.append(note);
  function draw(){
    const [rows,text]=update(params[gear.value],...inputs.map(i=>i.valueAsNumber));
    display(rows);
    note.textContent=text;
  }
  bar.append(button('复位',()=>{
    gear.selectedIndex=0;
    for(const input of inputs) {
      input.value=input.defaultValue;
      input.parentNode.querySelector('output').value=input.value;
    }
    draw();
  }));
  gear.onchange=draw; draw();
}

export function motorLab(area,params) {
  controls(area,params,[
    ['位置误差（rad）',-1.6,1.6,.01,.9],['转速（rad/s）',-12,12,.1,0],
    ['供电（V）',6.5,8.2,.1,7.4],['上一拍力矩绝对值之和（N·m）',0,8,.1,0],
    ['压降系数（V / N·m）',0,.2,.01,.1],['固件 P 增益',50,400,10,200]
  ],(p,...args)=>{
    const r=electrical(p,...args);
    const state=[r.limited?'供电侧限流生效':'',r.saturated?'占空比到达物理边界':''].filter(Boolean).join('，')||'占空比在允许区间内';
    return [[['有效电压',fmt(r.v,2)+' V'],['反电动势',fmt(r.emf)+' V'],
      ['原始 → 实际占空比',fmt(r.raw)+' → '+fmt(r.duty)],['等效绕组电流',fmt(r.amps)+' A'],
      ['供电侧电流估计',fmt(r.supply)+' A'],['电机力矩',fmt(r.torque,4)+' N·m']],
      state+'。'+(r.supply<0?'理想功率为负，实际回馈取决于驱动和电源。':r.torque*args[1]<0?'力矩与速度方向相反，电机在制动。':'这里显示电机产生的力矩，尚未经过机械摩擦与负载。')];
  });
}

export function frictionLab(area,params) {
  controls(area,params,[
    ['上一拍驱动力矩（N·m）',-.9,.9,.01,.4],['外力矩（N·m）',-.9,.9,.01,-.25],
    ['转速（rad/s）',-5,5,.01,.1],['摩擦倍率',.9,1.1,.01,1]
  ],(p,m,e,w,k)=>{
    const c=budget(p,m,e,w,k), gpu=budget(p,m,e,w,k,true);
    const delta=gpu.loss-c.loss;
    return [[['低速权重 S',fmt(c.S,4)],['载荷一次项',fmt(c.load,5)],['低速增量',fmt(c.slow,5)],
      ['CPU 二次项',fmt(c.quad,6)],['CPU 摩擦上限',fmt(c.loss,6)],['Warp 公式上限',fmt(gpu.loss,6)]],
      '力矩单位为 N·m。分项显示倍率调整前的值，上限已含基础摩擦和倍率。黏性阻力幅值另计 '+fmt(c.visc,5)+' N·m。'+
      (Math.abs(delta)>5e-7?'两条公式的差为 '+fmt(delta,6)+' N·m，来自二次项的开关。':'这组输入下两条公式在当前显示精度内一致。')];
  });
}

const cases = [['base','金属齿轮 · 7.4 V · 20 ms'],['fast','金属齿轮 · 7.4 V · 0 ms'],
  ['slow','金属齿轮 · 7.4 V · 30 ms'],['low','金属齿轮 · 6.5 V · 20 ms'],['plastic','塑料齿轮 · 7.4 V · 20 ms']];
function svg(tag,attrs,text) {
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
  if(text!==undefined)n.textContent=text;
  return n;
}
export function replay(area,traces) {
  const box=node('div',undefined,'bam-lab bam-replay');
  const bar=node('div',undefined,'bam-bar');
  const mode=select(bar,'对照条件',cases);
  box.append(bar);
  const screen=node('div',undefined,'bam-screen');
  const rig=svg('svg',{viewBox:'0 0 178 184',role:'img','aria-label':'单摆从垂直向下起算，正角向右摆'});
  rig.append(svg('path',{d:'M 9 99 A 104 104 0 0 0 169 99 M89 24 V156',fill:'none',stroke:'#c4d3e6','stroke-dasharray':'3 4'}));
  const makeRod=(color,width,ghost)=>{
    const g=svg('g',{});
    g.append(svg('line',{x1:89,y1:31,x2:89,y2:135,stroke:color,'stroke-width':width,'stroke-linecap':'round','stroke-dasharray':ghost?'6 5':'none'}),
      svg('circle',{cx:89,cy:135,r:10,stroke:color,'stroke-width':2,fill:ghost?'none':color}));
    rig.append(g);return g;
  };
  const targetRod=makeRod('#bb6719',2,true), actualRod=makeRod('#275fba',5,false);
  rig.append(svg('path',{d:'M 66 21 H112 L99 31 H79 Z',fill:'#7891ac'}),svg('circle',{cx:89,cy:31,r:6,fill:'#1f3556'}));
  rig.append(svg('text',{x:89,y:173,fill:'#385570','font-size':12,'text-anchor':'middle'},'摆长 0.15 m'));
  const plot=svg('svg',{viewBox:'0 0 428 212',role:'img','aria-label':'横轴为时间，纵轴为目标角、延迟目标角和仿真角'});
  const x=t=>39+374*t/1.4, y=q=>112-84*q;
  for(const v of [1,.5,0,-.5])plot.append(svg('line',{x1:39,x2:413,y1:y(v),y2:y(v),stroke:'#d6e1ee'}),
    svg('text',{x:32,y:y(v)+4,'text-anchor':'end'},v));
  for(const t of [0,.35,.7,1.05,1.4])plot.append(svg('text',{x:x(t),y:199,'text-anchor':'middle'},t));
  plot.append(svg('text',{x:6,y:12},'rad'),svg('text',{x:400,y:172},'s'));
  const lines=['#bb6719','#088373','#275fba'].map((color,i)=>{
    const path=svg('path',{stroke:color,'stroke-width':i===2?2.8:1.9,fill:'none','stroke-dasharray':['6 4','3 3','none'][i]});
    plot.append(path);return path;
  });
  const cursor=svg('line',{y1:16,y2:178,stroke:'#4e627a','stroke-width':1.3});
  const dot=svg('circle',{r:4.3,fill:'#275fba',stroke:'#fff'});
  plot.append(cursor,dot);
  screen.append(rig,plot);box.append(screen);
  const legend=node('div',undefined,'bam-legend');
  ['下发目标','延迟目标','仿真关节角'].forEach(s=>legend.append(node('span',s)));
  box.append(legend);
  const range=node('input');
  const last=traces.base.length-1;
  Object.assign(range,{type:'range',min:0,max:last,step:1,value:112});
  range.setAttribute('aria-label','物理步');
  box.append(range);
  let raf=0;
  function stop(){
    cancelAnimationFrame(raf);raf=0;play.textContent='慢放';
  }
  const play=button('慢放',()=>{
    if(raf){stop();return;}
    play.textContent='暂停';
    const start=performance.now(), first=range.valueAsNumber>=last?0:range.valueAsNumber;
    function step(now){
      const k=first+Math.floor((now-start)/20);
      range.value=Math.min(last,k);show();
      if(k>=last)stop();else raf=requestAnimationFrame(step);
    }
    raf=requestAnimationFrame(step);
  });
  function seek(k){stop();range.value=k;show();}
  const keys=node('div',undefined,'bam-bar');
  keys.append(play,button('−5 ms',()=>seek(+range.value-1)),button('+5 ms',()=>seek(+range.value+1)),
    button('起步',()=>seek(20)),button('换向',()=>seek(108)),button('归零',()=>seek(200)));
  box.append(keys);
  const display=meter(box);
  function show(){
    const [t,ref,delayed,q,w,m,f]=traces[mode.value][+range.value];
    targetRod.setAttribute('transform','rotate('+(-ref*180/Math.PI)+' 89 31)');
    actualRod.setAttribute('transform','rotate('+(-q*180/Math.PI)+' 89 31)');
    for(const key of ['x1','x2'])cursor.setAttribute(key,x(t));
    dot.setAttribute('cx',x(t));dot.setAttribute('cy',y(q));
    range.setAttribute('aria-valuetext',fmt(t*1000,0)+' ms');
    display([['时间',fmt(t*1000,0)+' ms'],['下发 → 延迟（rad）',fmt(ref,2)+' → '+fmt(delayed,2)],
      ['位置',fmt(q,4)+' rad'],['速度',fmt(w,3)+' rad/s'],
      ['电机力矩',fmt(m,4)+' N·m'],['摩擦上限',fmt(f,4)+' N·m']]);
  }
  function load(){
    stop();
    const rows=traces[mode.value];
    lines.forEach((path,i)=>path.setAttribute('d',rows.map((r,k)=>k===0?'M'+x(r[0])+' '+y(r[i+1]):
      (i===2?'L'+x(r[0])+' '+y(r[i+1]):'H'+x(r[0])+'V'+y(r[i+1]))).join(' ')));
    show();
  }
  range.oninput=()=>{stop();show();};
  mode.onchange=load;
  area.append(box);load();
}


export function compareLab(area,values) {
  const box=node('div',undefined,'bam-lab bam-compare');
  const bar=node('div',undefined,'bam-bar');
  box.append(bar);
  const mode=select(bar,'驱动与外载（N·m）',[
    ['0','驱动占优 · +0.40 / −0.25'],
    ['1','反驱占优 · +0.25 / −0.40'],
    ['2','无外载 · +0.40 / 0']
  ]);
  const [speed]=numbers(box,[['转速（rad/s）',0,6,.1,0]],draw);
  const max=Math.max(...values.flat(2));
  const rows=values.map((_,i)=>{
    const line=node('div','M'+(i+1),'bam-row'), track=node('span'), fill=node('i'), value=node('b');
    track.append(fill);line.append(track,value);box.append(line);
    return {fill,value};
  });
  function draw(){
    const index=Math.round(10*speed.valueAsNumber);
    rows.forEach(({fill,value},i)=>{
      const n=values[i][+mode.value][index];
      fill.style.width=(n/max*100)+'%';
      value.textContent=fmt(n,5);
    });
  }
  mode.onchange=draw;draw();area.append(box);
}
