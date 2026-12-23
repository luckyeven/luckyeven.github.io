import {joints,links,mass} from './axis-data.js';
import {quickSolve} from './physics-axis.js';
import {shapes} from './physics-shapes.js';
import {RAD} from './b93-model.js?v=8';
import {defaults,standing,mountPoint,holdGains} from './physics-core.js?v=lab2';
import {jointLabel} from './b93-names.js';
import {sceneViewer,traceChart} from './physics-view.js?v=fast2';

const $=id=>document.getElementById(id);
const url=new URL(location.href);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const laws={P:'仅 P',PD:'PD',G:'PD + 重力补偿'};
const support={lock:'锁定全部关节',hold:'31 轴 PD 保持'};
const metrics={
  joint:[
    {label:'角度 · °',sample:r=>r.q/RAD,target:a=>a.target/RAD},
    {label:'角速度 · rad/s',sample:r=>r.v},
    {label:'力矩 · N·m',sample:r=>r.torque},
    {label:'限幅前力矩 · N·m',sample:r=>r.command}
  ],
  contact:[
    {label:'滑速 · mm/s',sample:r=>r.slip===null?null:r.slip*1000},
    {label:'双踝位移 · mm',sample:r=>r.dx*1000},
    {label:'骨盆倾角 · °',sample:r=>r.tilt/RAD},
    {label:'竖向反力 · N',sample:r=>r.fz},
    {label:'前向反力 · N',sample:r=>r.fx},
    {label:'质心高度 · m',sample:r=>r.com[2]}
  ]
};
const n=(v,d=1)=>Number(v.toFixed(d)).toString().replace('-','−');
const err=(run)=>Math.abs(run.samples.at(-1).q-run.target)/RAD;
const peakSlip=run=>run.peakSlip??Math.max(...run.samples.map(r=>r.slip??0))*1000;
let robot,viewer,worker,ready=false,sequence=0,queued=false,busy=false,requestTick;
let c,joint,primary,secondary,referenceLaw,referenceMode='friction',referenceMu=.65;
let playing=0,last=0,at=0,frame=0,preview=false;
const graph=traceChart($('chart'),t=>{if(primary){preview=false;pause();show(t);}});
const setStatus=(msg,ok=false)=>{$('stat').textContent=msg;$('stat').dataset.ok=String(ok);};
let offline=false,engineProgress='准备中',contactRecord;
function pending(){
  const source=primary?.quick?'单轴速算':primary?.recorded?'默认回放':'';
  const progress=offline?'引擎离线':engineProgress;
  setStatus([source,'MuJoCo '+progress].filter(Boolean).join(' · '));
  $('engine-note').hidden=false;
  $('engine-retry').hidden=!offline;
  $('engine-note').querySelector('span').textContent=offline
    ?'完整引擎未载入，单轴速算仍可使用。'
    :source?'引擎就绪后会按当前参数重新计算，完成后即可导出 CSV。':'下载期间可以先调整实验参数。';
}
function hideError(){$('error').hidden=true;}
function fail(error,terminal){
  console.warn(error);
  if(terminal&&robot){
    worker?.terminate();ready=false;busy=false;queued=true;offline=true;
    pending();
    if(!primary)$('comparison-note').textContent='本组参数需要完整引擎，请重试。';
    return;
  }
  pause();clearTimeout(requestTick);
  setStatus(terminal?'引擎载入失败':'参数未能求解');
  if(terminal)worker?.terminate();
  $('comparison-note').textContent='暂无计算结果。';
  $('error').hidden=false;
  $('error').querySelector('p').textContent=terminal?'无法启动本地物理引擎。请检查网络并使用支持 WebAssembly 和 gzip 解压的浏览器。':'计算未完成，请调整参数或恢复默认值。'+error;
  $('retry').textContent=terminal?'重新加载':'恢复默认';
  $('retry').onclick=()=>terminal?location.reload():$('reset').click();
}
function pick(node,caption,options,selected,handler){
  const label=document.createElement('label'),select=document.createElement('select');
  label.append(caption,select);select.setAttribute('aria-label',caption);
  for(const [key,value] of Object.entries(options))select.add(new Option(value,key));
  select.value=selected;select.onchange=()=>handler(select.value);
  $(node).append(label);
}
function slider(key,label,min,max,step,unit,precision=0,parent='inputs'){
  const root=document.createElement('label'),output=document.createElement('span'),input=document.createElement('input');
  input.setAttribute('aria-label',label);
  const get=()=>key==='refMu'?referenceMu:c[key];
  Object.assign(input,{type:'range',min,max,step,value:get()});
  function read(){output.textContent=n(get(),precision)+unit;input.setAttribute('aria-valuetext',output.textContent);}
  input.oninput=()=>{
    if(key==='refMu')referenceMu=input.valueAsNumber;
    else c[key]=input.valueAsNumber;
    read();queue();
  };
  read();root.append(label,output,input);$(parent).append(root);
}
function comparative(){
  if(c.mode==='joint')return {...c,law:referenceLaw};
  return {...c,...(referenceMode==='friction'?{mu:referenceMu}:{strategy:c.strategy==='hold'?'lock':'hold'})};
}
function comparison(){
  $('comparison').replaceChildren();
  if(c.mode==='joint'){
    pick('comparison','对照控制器',Object.fromEntries(Object.entries(laws).filter(([k])=>k!==c.law)),referenceLaw,v=>{referenceLaw=v;queue();});
  }else{
    pick('comparison','对照条件',{friction:'改变摩擦系数',strategy:c.strategy==='lock'?'换成 31 轴 PD':'换成刚体锁定'},referenceMode,v=>{referenceMode=v;comparison();queue();});
    if(referenceMode==='friction')slider('refMu','对照摩擦系数',.02,1.2,.01,'',2,'comparison');
  }
}
function setup(mode,name){
  const bench=mode==='joint';
  joint=robot.joints.find(j=>j.name===name)??robot.joints.find(j=>j.name==='left_knee_pitch');
  c=bench?defaults(joint):{...standing};
  referenceLaw='G';referenceMode='friction';referenceMu=.65;
  url.searchParams.delete(bench?'mode':'joint');
  url.searchParams.set(bench?'joint':'mode',bench?joint.name:mode);
  history.replaceState(null,'',url);
  $('modelLink').href='xuandun.html?joint='+joint.name;
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  for(const id of ['modes','inputs','metric','comparison','steps'])$(id).replaceChildren();
  for(const [i,m] of metrics[mode].entries())$('metric').add(new Option(m.label,i));
  $('brief').textContent=bench?'调节反馈延迟，比较两种控制器的角度误差。':'调节地面摩擦，观察受推后脚底是否打滑。';
  if(bench){
    pick('modes','测试关节',Object.fromEntries(robot.joints.map(j=>[j.name,jointLabel(j.name)])),joint.name,v=>setup('joint',v));
    pick('modes','本次控制器',laws,c.law,v=>{
      if(v===referenceLaw)referenceLaw=c.law;
      c.law=v;comparison();queue();
    });
    slider('target','目标角',Math.ceil(joint.lower/RAD-1e-7),Math.floor(joint.upper/RAD+1e-7),1,'°');
    slider('delay','反馈延迟',0,80,1,' ms');
    slider('kp','位置增益 Kp',0,c.kp*3,.5,'',1);
    slider('kd','速度增益 Kd',0,Math.max(c.kd*3,1),c.kd<1?.01:.1,'',2);
    slider('load',mountPoint(c.joint)[2]+'附载',0,4,.1,' kg',1);
    $('model-note').textContent='两组共用延迟和负载，限矩 ±'+n(joint.effort,2)+' N·m。纯 P 控制不使用 Kd。';
    $('note-title').textContent='固定基座的单轴台架';
    $('notes').innerHTML=`<p>仅释放${jointLabel(joint.name)}，其他关节锁在零位。移除地面与碰撞，保留重力。附载等效为固定在${mountPoint(c.joint)[2]}的半径 10 mm 实心球。橙色箭头表示附载重力。</p>
      <details><summary>控制器如何计算力矩</summary><p>控制器用 Kp 乘以目标角与实际角之差，再减去 Kd 与角速度的乘积。Kp 的单位是 N·m/rad，Kd 的单位是 N·m·s/rad。启用重力补偿时，再加上该轴的偏置力矩。反馈延迟同时作用于角度、速度和补偿项，起始阶段没有足够的历史数据时使用初值。</p></details>
      <p>试着将反馈延迟从 0 调到 40 ms，观察力矩达到上限的时间有多长。点选模型可以切换关节。</p>`;
    $('steps').innerHTML='<a href="read.html?course=beyondmimic-pd">增益推导</a><a href="read.html?course=dynamics">关节动力学</a>';
    $('source-info').textContent='执行器按 MJCF 中的 gear = 1 与 ctrlrange 限幅。单轴转动惯量含下游连杆，未另加摩擦和背隙。';
  }else{
    pick('modes','本次支承方式',support,c.strategy,v=>{c.strategy=v;comparison();queue();});
    slider('push','胸部推力',-300,300,5,' N');
    slider('pulse','推力时长',40,400,10,' ms');
    slider('mu','地面摩擦系数',.02,1.2,.01,'',2);
    $('model-note').textContent='第 0.30 s 施力。正值朝前（+X），负值朝后。摩擦系数同时写入地面和 41 个碰撞盒。';
    $('note-title').textContent='双足接触与稳定性';
    $('notes').innerHTML='<p>两组实验均释放骨盆的六个自由度。刚体模式把全部关节锁在零位。PD 模式保留 31 个关节，各轴独立跟踪零位，未使用主动平衡策略。骨盆倾角超过 35° 时，该组计算停止，以免把跌倒后的碰撞计入站立数据。</p><p>橙色箭头为施加在上体质心的水平推力。绿色箭头从压力中心出发，表示地面反力的前向与竖直分量。箭头长度单独缩放，标签显示竖向反力。</p><details><summary>脚底滑速与踝部位移的区别</summary><p>滑速取各接触点水平速率的加权平均值，权重为法向力。双脚离地时该值留空。双踝位移是两个踝中心沿 X 方向位移的均值。即使脚底没滑，脚板转动也会带动踝中心移动。MuJoCo 的接触软约束可能产生微小滑移。</p></details>';
    $('steps').innerHTML='<a href="read.html?course=balance">接触与平衡</a><a href="read.html?course=wbc">全身控制</a>';
    $('source-info').textContent='零位保持采用示例 Kp / Kd（SI 单位）。'+['踝','髋膝','腰','肩肘','腕颈'].map((label,i)=>label+' '+holdGains(['ankle','hip','waist','shoulder','neck'][i]).join(' / ')).join('，')+'。合力来自浮基约束力，压力中心与滑速取自地面接触点。';
  }
  comparison();
  viewer.focus(bench?robot.joints.indexOf(joint):-1);
  queue();
}
function queue(){
  pause();++sequence;
  queued=true;primary=secondary=null;
  $('chart').replaceChildren();$('readings').replaceChildren();
  for(const id of ['play','restart','csv','timeline'])$(id).disabled=true;
  $('time').textContent='—';
  hideError();
  $('comparison-note').textContent=ready?'正在计算两组响应…':'正在载入完整引擎。';
  $('main-key').textContent='本次';$('ref-key').textContent='对照';$('mark-key').hidden=true;
  if(!ready){
    pending();
    if(c.mode==='joint'){
      const run=quickSolve(c),reference=quickSolve(comparative());
      if(run&&reference)accepted({run,reference},true);
      else $('comparison-note').textContent='当前工况超出速算范围，等待 MuJoCo 求解。';
    }else if(c.strategy==='lock'&&c.mu===standing.mu&&c.push===standing.push&&
             c.pulse===standing.pulse&&referenceMode==='friction'&&referenceMu===.65){
      const token=sequence;
      contactRecord??=fetch('./model/physics-contact.bin?v=fast1').then(async r=>{
        if(!r.ok)throw Error('无默认记录');
        const ds=r.body.pipeThrough(new DecompressionStream('gzip'));
        return new Response(ds).json();
      });
      contactRecord.then(pair=>{
        if(token!==sequence||ready||busy)return;
        if(JSON.stringify(pair.run.config)!==JSON.stringify(c)||
          JSON.stringify(pair.reference.config)!==JSON.stringify(comparative()))return;
        pair.run.recorded=true;
        accepted(pair,true);
      }).catch(()=>{contactRecord=null;});
    }else $('comparison-note').textContent='已记录当前设置，等待 MuJoCo 求解。';
    return;
  }
  setStatus('正在计算两组响应');
  clearTimeout(requestTick);requestTick=setTimeout(send,110);
}
function send(){
  if(!ready||busy||!queued)return;
  busy=true;queued=false;
  if(!primary)$('comparison-note').textContent='正在计算两组响应…';
  worker.postMessage({id:sequence,main:c,comparison:comparative()});
}
function plot(){
  if(!primary)return;
  const metric=metrics[c.mode][+$('metric').value];
  graph.draw(primary,secondary,metric);
  $('mark-key').hidden=c.mode==='joint'&&!metric.target;
  $('mark-key').textContent=c.mode==='joint'?'目标角':'施力时段';
  graph.mark(primary.samples[frame]);
}
function fit(run){
  if(c.mode==='joint')return laws[run.config.law];
  return referenceMode==='friction'?'摩擦系数 '+n(run.config.mu,2):support[run.config.strategy];
}
// Label both curves explicitly even when only the values differ.
function results(rows,warning){
  const root=$('comparison-note');
  const table=document.createElement('table');
  table.setAttribute('aria-label','本次与对照组的仿真结果');
  const head=table.createTHead().insertRow();
  for(const caption of ['指标','本次','对照']){
    const th=document.createElement('th');th.scope='col';th.textContent=caption;head.append(th);
  }
  const body=table.createTBody();
  for(const [label,a,b] of rows){
    const tr=body.insertRow(),th=document.createElement('th');
    th.scope='row';th.textContent=label;tr.append(th);
    tr.insertCell().textContent=a;tr.insertCell().textContent=b;
  }
  root.replaceChildren(table);
  if(warning)root.append(warning);
}
function summary(){
  $('main-key').textContent='本次 · '+fit(primary);
  $('ref-key').textContent='对照 · '+fit(secondary);
  const a=primary,b=secondary;
  if(c.mode==='joint'){
    const exceeded=a.peakSpeed>joint.velocity||b.peakSpeed>joint.velocity;
    results([
      ['2 秒末角度误差',n(err(a),2)+'°',n(err(b),2)+'°'],
      ['超调量',n(a.peak/RAD)+'°',n(b.peak/RAD)+'°'],
      ['力矩饱和时间',Math.round(1000*a.saturated)+' ms',Math.round(1000*b.saturated)+' ms']
    ],(exceeded?'有轨迹超过 URDF 速度上限。':'')+
      (Math.max(a.limit,b.limit)>.00001?'软限位最大越界 '+n(Math.max(a.limit,b.limit)/RAD,3)+'°。':''));
  }else{
    const cut=[a,b].map((x,i)=>x.stopped?(i?'对照':'本次')+'在 '+n(x.samples.at(-1).t,3)+' s 截止':'').filter(Boolean).join('，');
    results([
      ['峰值滑速',n(peakSlip(a))+' mm/s',n(peakSlip(b))+' mm/s'],
      ['最大骨盆倾角',n(a.peakTilt/RAD,2)+'°',n(b.peakTilt/RAD,2)+'°']
    ],cut?cut+'，各组统计至各自的截止帧。':'两组均计算至 2 s。');
  }
}
function accepted({run,reference},early=false){
  const keepTime=!!primary&&!early;
  primary=run;secondary=reference;
  for(const id of ['play','restart','timeline'])$(id).disabled=false;
  $('csv').disabled=early;
  $('timeline').max=run.samples.length-1;
  frame=keepTime?Math.min(Math.round(at/run.samples[1].t),run.samples.length-1):0;
  plot();summary();
  const labels=c.mode==='joint'?['当前角度','角速度','输出力矩']:['滑速','骨盆倾角','竖向反力'];
  $('readings').innerHTML=labels.map(name=>'<span>'+name+'<b></b></span>').join('');
  if(early)pending();
  else{
    $('engine-note').hidden=true;
    setStatus('MuJoCo · '+run.dofs+' 自由度 · '+n(run.mass,2)+' kg',true);
  }
  if(!keepTime)preview=true;
  show(keepTime?Math.min(at,run.samples.at(-1).t):c.mode==='joint'?.16:.4);
}
function show(t,now){
  if(!primary)return;
  const rows=primary.samples;
  frame=t>=rows.at(-1).t?rows.length-1:Math.min(rows.length-2,Math.round(t/rows[1].t));
  const row=rows[frame];
  at=t;
  $('time').textContent=row.t.toFixed(3)+' s';$('timeline').value=frame;
  $('timeline').setAttribute('aria-valuetext',$('time').textContent);
  const values=c.mode==='joint'?[n(row.q/RAD,2)+'°',n(row.v,2)+' rad/s',n(row.torque,2)+' N·m']:
    [row.slip===null?'无接触':n(row.slip*1000)+' mm/s',n(row.tilt/RAD,2)+'°',n(row.fz)+' N'];

  $('readings').querySelectorAll('b').forEach((b,i)=>{b.textContent=values[i];});
  graph.mark(row);
  viewer.show(row,c,now);
}
function pause(){
  if(playing)cancelAnimationFrame(playing);
  playing=0;viewer?.idle();$('play').textContent='播放';
}
function play(){
  if(!primary)return;
  pause();
  if(preview||frame===primary.samples.length-1)show(0);
  preview=false;
  last=performance.now();
  $('play').textContent='暂停';
  function tick(now){
    const next=at+Math.max(0,now-last)*.001*Number($('rate').value);
    last=now;
    if(next>=primary.samples.at(-1).t){show(primary.samples.at(-1).t);pause();return;}
    show(next,now);playing=requestAnimationFrame(tick);
  }
  playing=requestAnimationFrame(tick);
}
function csv(){
  const bench=c.mode==='joint';
  const columns=bench?'t_s,q_rad,dq_rad_s,torque_Nm,request_Nm,target_rad,kp,kd,delay_ms,load_kg,law':
    't_s,slip_m_s,ankle_dx_m,tilt_rad,fx_N,fz_N,push_N,contacts,mu,applied_N,duration_ms,strategy';
  const rows=['run,'+columns];
  for(const [index,run] of [primary,secondary].entries()){
    const p=run.config;
    for(const s of run.samples)rows.push([index===0?'A':'B',s.t,...(bench?
      [s.q,s.v,s.torque,s.command,run.target,p.kp,p.law==='P'?0:p.kd,p.delay,p.load,p.law]:
      [s.slip,s.dx,s.tilt,s.fx,s.fz,s.push,s.contacts,p.mu,p.push,p.pulse,p.strategy])].join(','));
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));
  a.download='教学机器人-'+(bench?c.joint:'contact')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
async function init(){
  robot={joints,mass,links:links.map((l,i)=>({...l,boxes:shapes[i]}))};
  viewer=sceneViewer(robot,j=>{if(c.mode==='joint'&&j!==c.joint)setup('joint',j);});
  setup(url.searchParams.get('mode')==='contact'?'contact':'joint',url.searchParams.get('joint'));
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{if(c.mode!==b.dataset.mode)setup(b.dataset.mode,joint.name);});
  $('reset').onclick=()=>setup(c.mode,joint.name);$('metric').onchange=plot;
  $('play').onclick=()=>playing?pause():play();
  $('restart').onclick=()=>{show(0);play();};
  $('timeline').oninput=()=>{preview=false;pause();show(primary.samples[+$('timeline').value].t);};
  $('csv').onclick=csv;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  if(reduced)$('rate').value='.25';
  $('engine-retry').onclick=startEngine;
  startEngine();
}
function startEngine(){
  offline=false;engineProgress='准备中';pending();
  try{worker=new Worker(new URL('./physics-engine.js?v=lab2',import.meta.url),{type:'module'});}
  catch(e){fail(e,true);return;}
  worker.onerror=()=>fail('worker',true);
  worker.onmessage=({data})=>{
    if(data.progress!==undefined){
      engineProgress=data.progress===100?'校验中':(data.retry?'重试 ':'')+data.progress+'%';
      pending();
      return;
    }
    if(data.ready){ready=true;engineProgress='计算中';pending();send();return;}
    busy=false;
    if(data.error&&!data.id){fail(data.error,true);return;}
    if(data.id===sequence){
      if(data.error)fail(data.error,false);else accepted(data);
    }
    send();
  };
}
init().catch(e=>fail(e,true));
