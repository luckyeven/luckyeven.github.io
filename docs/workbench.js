import {loadModel,poseFromFrame,RAD} from './b93-model.js?v=8';
import {jointLabel} from './b93-names.js';
import {frameLink} from './b93-lesson.js';
import {closure,driveInfo,driveCsv} from './engineering-math.js?v=atlas2';
const $=id=>document.getElementById(id);
const el=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
const fmt=(x,n=2)=>Number(x.toFixed(n)).toString().replace('-','−');
const title={L_ankle:'左踝',R_ankle:'右踝',waist:'腰部',neck:'颈部',direct:'直连'};
const angle=x=>fmt(x/RAD,2)+'°';
const join=x=>x.motors.join(' / ');
function fields(node,rows){
 node.replaceChildren(...rows.map(([label,v])=>{
   const div=el('div');div.append(el('dt',label),el('dd',v));return div;
 }));
}
function bars(id,rows){
 $(id).replaceChildren(...rows.map(([label,v])=>{
  const div=el('div');div.append(el('small',label),el('b',v));return div;
 }));
}
function cell(row,items){
 for(const v of items){const td=el('td');td.append(v);row.append(td);}
 return row;
}
function urlSet(name,val){
 const u=new URL(location.href);
 if(val)u.searchParams.set(name,val);else u.searchParams.delete(name);
 history.replaceState(null,'',u);
}
function press(id,attribute,value){
 for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[attribute]===value));
}
function svgRoot(id){
 const root=$(id);root.replaceChildren();
 return (tag,values,t)=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(values))n.setAttribute(k,v);
  if(t!=null)n.textContent=t;
  root.append(n);return n;
 };
}

function drawMechanism(group,state){
 const put=svgRoot('diagram');
 const phi=Number($('phi').value)*RAD,cp=Math.cos(phi),sp=Math.sin(phi);
 const proj=([x,y,z])=>[cp*y-sp*x,.22*(cp*x+sp*y)-.9755*z];
 const neutral=closure(group,[0,0]);
 const pts=[neutral.pivot,...neutral.rods.flatMap(r=>[r.hub,r.crank,r.tip,r.motor])].map(proj);
 const lo=[0,1].map(i=>Math.min(...pts.map(v=>v[i])));
 const hi=[0,1].map(i=>Math.max(...pts.map(v=>v[i])));
 const centre=lo.map((v,i)=>(v+hi[i])/2);
 const k=Math.min(255/Math.max(hi[0]-lo[0],25),273/Math.max(hi[1]-lo[1],45));
 const xy=pt=>proj(pt).map((v,i)=>(v-centre[i])*k+(i?207:240));
 const tint=['var(--blue)','var(--accent)'];
 function line(a,b,stroke,width,dash='none'){
   put('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke,'stroke-width':width,'stroke-linecap':'round','stroke-dasharray':dash});
 }
 function circle(p,r,stroke,fill='var(--surface)',w=2){
   put('circle',{cx:p[0],cy:p[1],r,stroke,fill,'stroke-width':w});
 }
 const font={fill:'var(--ink)','font-size':15,'font-weight':600};
 const root=xy(state.pivot),tips=state.rods.map(r=>xy(r.tip));
 const left=xy(state.rods[0].hub)[0]<xy(state.rods[1].hub)[0]?0:1;
 put('polygon',{points:[root,...tips].map(v=>v.join(',')).join(' '),fill:'var(--edge)',stroke:'var(--muted)','stroke-width':2});
 for(const n of neutral.rods){
   line(xy(n.hub),xy(n.crank),'var(--muted)',2,'5 5');
   line(xy(n.crank),xy(n.tip),'var(--muted)',2,'5 5');
 }
 state.rods.forEach((r,i)=>{
   const c=tint[i],hub=xy(r.hub),crank=xy(r.crank),tip=xy(r.tip);
   line(xy(r.motor),hub,'var(--muted)',3);
   line(crank,tip,c,5);line(hub,crank,c,9);
   circle(hub,13,c);circle(hub,6,c,c);
   circle(tip,6,c);circle(crank,6,c);
   const sign=i===left?-1:1,tx=i===left?12:468,ty=hub[1]+(i===left?-40:47);
   line(hub,[tx-sign*60,ty],c,1.4);
   put('text',{...font,'text-anchor':i===left?'start':'end',x:tx,y:ty,fill:c},r.id);
   put('text',{...font,'text-anchor':i===left?'start':'end',x:tx,y:ty+20,fill:c},angle(r.theta));
 });
 circle(root,7,'var(--ink)');
 put('text',{...font,'text-anchor':'middle',x:root[0],y:root[1]+28},'输出轴心');
}
function coupling(data,model,selected){
 let pair;
 const ranges=[0,1].map(i=>{
  const label=el('label');label.className='eng-range';
  const name=el('span'),input=el('input'),output=el('output');
  input.type='range';input.step='any';label.append(name,input,output);
  input.oninput=draw;$('coupled').append(label);
  return {name,input,output};
 });
 function draw(){
   const g=data.parallel[pair];
   const results=$('pairData').closest('details');
   const vector=poseFromFrame();
   const q=ranges.map(({input,output},i)=>{
     const v=input.valueAsNumber*RAD;output.textContent=angle(v);
     vector.q[model.joints.findIndex(j=>j.name===g.joint_names[i])]=v;
     return v;
   });
   $('phi').nextElementSibling.textContent=$('phi').value+'°';
   try{
     const result=closure(g,q);
     drawMechanism(g,result);
     results.hidden=false;
     fields($('pairData'),[...result.rods.map(r=>[r.id+' 输出角 / 杆长',angle(r.theta)+' / '+fmt(r.length,2)+' mm']),
       ...result.rods.map(r=>['雅可比 J · '+r.id,r.jac.map(v=>fmt(v,4)).join('　')]),['条件数 κ₂',fmt(result.condition,3)],['最大杆长残差',result.residual<.00001?'< 0.00001 mm':fmt(result.residual,6)+' mm']]);
     $('solver').textContent=result.rods.some(r=>r.outside)?'电机角超过设定范围。':g.shaft_min?'两根杆都能闭合，电机角在设定范围内。':'两根杆都能闭合。该组没有提供轴端限位。';
     $('previewPair').href=frameLink(model,vector,g.joint_names[0]);
   }catch(e){
     $('solver').textContent=e.message;
     results.hidden=true;
     $('pairData').replaceChildren();$('diagram').replaceChildren();
     $('previewPair').removeAttribute('href');
   }
 }
 function set(key){
  pair=Object.hasOwn(data.parallel,key)?key:'L_ankle';
  const g=data.parallel[pair];
  press('pairs','pair',pair);
  ranges.forEach(({name,input},i)=>{
    name.textContent=jointLabel(g.joint_names[i]);
    input.setAttribute('aria-label',name.textContent);
    input.min=g.q_min[i]/RAD;input.max=g.q_max[i]/RAD;input.value=0;
  });
  draw();
 }
 $('phi').oninput=draw;$('neutral').onclick=()=>set(pair);
 for(const b of $('pairs').children)b.onclick=()=>{set(b.dataset.pair);urlSet('pair',pair);};
 set(new URLSearchParams(location.search).get('pair')||selected);
 return set;
}

function trace(model){
 const select=$('traceJoint');
 function plot(){
  const put=svgRoot('trace'),i=select.selectedIndex;
  const clips=[model.motion.walk,model.motion.run];
  const angles=clips.map(c=>c.frames.map(row=>row[i]));
  const lo=Math.floor(Math.min(...angles.flat())),hi=Math.max(lo+1,Math.ceil(Math.max(...angles.flat())));
  const y=v=>184-158*(v-lo)/(hi-lo);
  for(let i=0;i<=4;i++){
   const v=lo+(hi-lo)*i/4;
   put('path',{d:`M57 ${y(v)}H686`,fill:'none',stroke:'var(--edge)'});
   put('text',{x:53,y:y(v)+5,'text-anchor':'end',fill:'currentColor'},fmt(v,1)+'°');
   put('text',{x:57+629*i/4,y:212,'text-anchor':'middle',fill:'currentColor'},25*i+'%');
  }
  angles.forEach((v,k)=>{
    put('polyline',{points:v.concat(v[0]).map((a,i)=>[57+629*i/v.length,y(a)].join(',')).join(' '),fill:'none',
        stroke:k?'var(--accent)':'var(--blue)','stroke-linejoin':'round','stroke-width':3});
    $(k?'run':'walk').textContent=(k?'慢跑':'行走')+' · '+clips[k].period+' s';
  });
 }
 select.value='left_knee_pitch';select.onchange=plot;plot();
}

async function boot(){
 const [model,info]=await Promise.all([loadModel(),fetch('model/b93-engineering.json',{signal:AbortSignal.timeout(24000)}).then(r=>{
   if(!r.ok)throw Error('未读到工程数据');
   return r.json();
 })]);
 const rows=driveInfo(model,info);
 const initial=new URLSearchParams(location.search).get('joint');
 let current=rows.find(j=>j.name===initial)||rows.find(j=>j.name==='left_knee_pitch');
 let stage,mode='body',opening=false;
 $('status').textContent=`教学机器人 · ${rows.length} 关节 · ${Object.keys(info.drives).length} 种模组 · 约 ${model.mass.toFixed(2)} kg`;
 const pair=coupling(info,model,current.transmission);
 for(const j of rows){
   const text=jointLabel(j.name)+'　'+j.name;
   $('driveJoint').add(new Option(jointLabel(j.name),j.name));
   for(const n of ['joint','traceJoint'])$(n).add(new Option(text,j.name));
 }
 function choose(j,change=false){
   current=j;
   $('joint').value=$('driveJoint').value=j.name;
   $('driveModel').textContent=j.model+' ↗';
   $('driveModel').href=j.drive.source;
   const direct=j.transmission==='direct';
   $('driveInput').textContent=(direct?'直连':title[j.transmission]+'并联')+' · '+join(j);
   $('rated').textContent=fmt(j.drive.s2);
   $('peak').textContent=fmt(j.drive.peak);
   $('cap').textContent=fmt(j.trainingEffort,3);
   $('controlValues').replaceChildren(...[
     'URDF 限矩 '+fmt(j.effort,3)+' N·m','Kp '+fmt(j.kp,3)+' N·m/rad','Kd '+fmt(j.kd,3)+' N·m·s/rad'
   ].map(t=>el('span',t)));
   $('driveNote').textContent=direct?
     'S2 表示短时工作制。该轴训练和回放时采用模组峰值，覆盖基础 URDF 的限矩。':
     'S2 表示短时工作制。两台电机共同驱动两个方向，训练和回放使用该轴的折算限矩。实际可用扭矩随姿态和另一轴负载变化。';
   for(const tr of $('axes').rows)tr.classList.toggle('is-current',tr.dataset.joint===j.name);
   $('jointLabel').textContent=jointLabel(j.name);
   $('driveType').textContent=j.transmission==='direct'?'单轴直连':title[j.transmission]+'并联';
   $('chain').textContent='父连杆 '+j.parent+'  →  子连杆 '+j.child;
   fields($('details'),[
    ['驱动模组',j.model],['输入编号',join(j)],
    ['角度范围',angle(j.lower)+' 至 '+angle(j.upper)],
    ['训练限矩',fmt(j.trainingEffort,3)+' N·m']
   ]);
   fields($('jointExtra'),[
    ['局部轴向',j.axis.map(x=>fmt(x,3)).join(' / ')],
    ['单机短时额定 S2',fmt(j.drive.s2)+' N·m'],['单机峰值',fmt(j.drive.peak)+' N·m'],
    ['训练 Kp',fmt(j.kp,3)+' N·m/rad'],['训练 Kd',fmt(j.kd,3)+' N·m·s/rad'],
    ['URDF 力矩上限',fmt(j.effort,3)+' N·m'],['URDF 速度上限',fmt(j.velocity,3)+' rad/s'],
    ['子连杆质量',fmt(j.link.mass,3)+' kg'],['零位锁轴惯量',fmt(j.locked,6)+' kg·m²']
   ]);
   const query='?joint='+encodeURIComponent(j.name);
   $('act').href='physics.html'+query;
   $('link3d').href='xuandun.html'+query;
   $('linkDrive').href=j.transmission==='direct'?'#drives':'#parallel';
   $('linkDrive').textContent=j.transmission==='direct'?'驱动表 →':'并联解算 →';
   if(change){
    urlSet('joint',j.name);urlSet('pair',null);
    if(j.transmission!=='direct')pair(j.transmission);
   }
   stage?.focus(j.index,mode);
 }
 $('driveJoint').onchange=$('joint').onchange=e=>choose(rows[e.target.selectedIndex],true);
 choose(current);
 function explode(val){
  $('explode').value=val;
  $('amount').textContent=val+'%';
  $('explodeBtn').textContent=val?'复装':'分解';
  stage?.explode(val/100);
 }
 $('explode').oninput=e=>explode(e.target.valueAsNumber);
 $('explodeBtn').onclick=()=>explode($('explode').valueAsNumber?0:100);
 $('fit').onclick=()=>{explode(0);stage?.view('angle');};
 for(const b of $('modes').children)b.onclick=()=>{
  mode=b.dataset.mode;press('modes','mode',mode);stage?.focus(current.index,mode);
 };
 async function mount(){
  if(stage||opening)return;
  opening=true;
  function offline(){
   stage=null;$('stage').classList.remove('is-ready');
   $('machineInfo').textContent='静态预览 · 参数表可用';
   $('explodeBtn').disabled=$('explode').disabled=true;
  }
  try{
    const {mount}=await import('./b93-stage.js?v=8');
    stage=await mount($('stage'),model,{onPick:i=>choose(rows[i],true),onLost:offline,quality:$('meshDetail')});
    stage.pose(poseFromFrame());stage.focus(current.index,mode);
    $('stage').classList.add('is-ready');
    $('machineInfo').textContent=matchMedia('(pointer:coarse)').matches?'横拖旋转 · 点选连杆':'拖动旋转 · 滚轮缩放 · 点选连杆';
    $('explodeBtn').disabled=$('explode').disabled=false;
  }catch(e){console.warn(e);offline();}
 }
 function filter(){
   const mode=$('kind').value,term=$('filter').value.toLowerCase().trim();
   const subset=rows.filter(j=>(mode==='all'||(j.transmission==='direct')===(mode==='direct'))&&
     [j.name,jointLabel(j.name),j.model,...j.motors,j.parent,j.child].some(t=>t.toLowerCase().includes(term)));
   $('matches').textContent=subset.length+' / 31';
   $('axes').replaceChildren(...subset.map(j=>{
     const btn=el('button',jointLabel(j.name));
     btn.onclick=()=>{choose(j,true);location.hash='assembly';};
     const tr=cell(el('tr'),[btn,fmt(j.drive.s2),fmt(j.drive.peak),fmt(j.trainingEffort,3),
       fmt(j.effort,3),fmt(j.velocity,3),fmt(j.kp,3),fmt(j.kd,3),j.model,join(j),
       fmt(j.lower/RAD)+' ~ '+fmt(j.upper/RAD),title[j.transmission]]);
     tr.dataset.joint=j.name;
     tr.classList.toggle('is-current',j===current);
     return tr;
   }));
 }
 $('filter').oninput=filter;$('kind').onchange=filter;filter();
 for(const [name,drive] of Object.entries(info.drives)){
  const a=el('a',name+' ↗');a.href=drive.source;a.target='_blank';a.rel='noopener noreferrer';
  $('motors').append(cell(el('tr'),[a,drive.modules.length,drive.ratio,drive.s2,drive.peak,drive.rpm]));
 }
 const csv=driveCsv(rows);
 const axes=Object.fromEntries(rows.map(j=>[j.name,{...info.axes[j.name],
   urdf_effort_Nm:j.effort,urdf_velocity_rad_s:j.velocity,training_effort_Nm:j.trainingEffort,
   training_kp_Nm_per_rad:j.kp,training_kd_Nm_s_per_rad:j.kd}]));
 const jsonUrl=URL.createObjectURL(new Blob([JSON.stringify({...info,axes},null,2)],{type:'application/json'}));
 for(const a of document.querySelectorAll('a[download][href="model/b93-engineering.json"]')){
   a.href=jsonUrl;a.download='教学机器人_工程参数.json';
 }
 $('csv').href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const sim=info.simulation;
 bars('metrics',[['项目仿真版本','MuJoCo '+sim.version],['站立回放',sim.steps+' 步 / '+sim.steps*sim.dt+' s'],['最大绝对关节角',angle(sim.max_abs_q)],['力矩上限占比峰值',fmt(100*sim.max_tau_ratio,2)+'%']]);
 bars('changes',[['肩部相关碰撞帧',info.contacts.B92.shoulder+' → '+info.contacts.B93_reopen.shoulder],
 ['小腿相关碰撞帧',info.contacts.B92.shank+' → '+info.contacts.B93_reopen.shank],
 ['六件合计',fmt(Object.values(info.changeG).reduce((a,b)=>a+b,0),2)+' g']]);
 for(const [part,delta] of Object.entries(info.changeG)){
   $('parts').append(cell(el('tr'),[part,part.startsWith('B51')?'小腿承力壳':part.startsWith('S67')?'肩甲挡水边':'上臂随动唇',fmt(delta,3)]));
 }
 trace(model);
 const tabs=[...document.querySelectorAll('.eng-tabs a')];
 const resources=$('resources');
 for(const a of document.querySelectorAll('a[href="#resources"]'))a.addEventListener('click',()=>{
   resources.open=true;
   if(location.hash==='#resources')resources.scrollIntoView();
 });
 function page(){
  const downloads=location.hash==='#resources';
  const id=(downloads?tabs.find(t=>t.getAttribute('aria-current')==='true'):tabs.find(t=>t.hash===location.hash))?.hash.slice(1)||'assembly';
  for(const t of tabs){
    const active=t.hash==='#'+id;
    t.setAttribute('aria-current',String(active));
    $(t.hash.slice(1)).hidden=!active;
    if(active)t.parentElement.scrollLeft=Math.max(0,t.offsetLeft-14);
  }
  if(id==='assembly')mount();
  if(downloads){resources.open=true;resources.scrollIntoView();}
  else window.scrollTo(0,0);
 }
 window.addEventListener('hashchange',page);
 page();
}
boot().catch(e=>{
 console.error(e);
 $('status').textContent='工程数据未载入，模型包仍可下载。 ';
 const retry=el('button','重试');retry.onclick=()=>location.reload();$('status').append(retry);
});
