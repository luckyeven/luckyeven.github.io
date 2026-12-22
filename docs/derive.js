import {values,goal} from './step-plot.js?v=2';
import {decode,encode,cases,sample,trace,simulate} from './step-model.js?v=1';
import {stepChart} from './step-chart.js?v=1';
const byId=id=>document.getElementById(id);
const f=(n,d=2)=>n.toFixed(d);
const s=decode(location.search),root=byId('stepPlot');
const inputs={j:'inertiaInput',kp:'stiffnessInput',kd:'dampingInput',hz:'stepHz',delay:'stepDelay',lag:'stepLag',limit:'stepLimit',drag:'stepDrag',gap:'stepGap',noise:'stepNoise'};
const units={delay:' ms',lag:' ms',limit:' N·m',drag:' N·m·s/rad',gap:' mrad',noise:' mrad'};
const lessons={
  reset:'基准与当前重合。先试试惯量加倍，力矩相同，初始角加速度会怎样变？',
  load:'增益不变。起步仍有 8 N·m，初始角加速度却从 80 降到 40 rad/s²。',
  ratio:'超调量恢复了，首峰却更晚。自然角频率仍然只有基准的 1/√2。',
  both:'角度曲线完全重合。切到力矩图，同一时刻的控制力矩也随惯量加倍。'
};
let continuous,sim;
function shareURL(){
  const url=new URL('derive.html',location.href);
  url.search=encode(s);url.hash='experiment';
  return url;
}
function sync(){
  byId('stepShare').textContent='';
  byId('stepURL').hidden=true;
  try{
    const url=shareURL();
    if(url.href!==location.href)history.replaceState(history.state,'',url);
  }catch{}
}
const chart=stepChart(root,time,z=>{zoom(z);sync()});
function draw(){
  for(const el of document.querySelectorAll('#experiment [data-zoom]'))el.setAttribute('aria-pressed',Number(el.dataset.zoom)===s.zoom);
  for(const el of document.querySelectorAll('#experiment [data-plot]'))el.setAttribute('aria-pressed',el.dataset.plot===s.plot);
  byId('stepUnits').textContent=(s.plot==='q'?'rad':'N·m')+'　横轴 ms';
  chart.plot(s,continuous,sim);
  time(s.ms);
}
function zoom(z){s.zoom=z;draw()}
function time(ms){
  s.ms=ms;
  byId('stepMs').value=ms;
  byId('msReading').textContent=ms+' ms';
  const angle=s.plot==='q',val=r=>f(r[s.plot],angle?4:2);
  byId('stepData').textContent='基准 '+val(sample(cases.reset,ms))+'　当前 '+val(continuous[ms])+(sim?'　离散 '+val(sim.points[ms]):'')+(angle?' rad':' N·m');
  if(chart.visible(ms))chart.move(ms);
  else draw();
}
function refresh(){
 const {j:J,kp,kd}=s;
 const {omega,zeta,overshoot,peak,t90}=values(J,kd,kp);
 const a=kd/(2*J),r=omega*Math.sqrt(Math.abs(1-zeta*zeta));
 for(const [k,id] of Object.entries(inputs)){
   const el=byId(id);
   el.value=s[k];
   if(units[k])el.parentElement.querySelector('output').textContent=s[k]+units[k];
 }
 const exact=Number(byId('dampingInput').value)!==kd;
 byId('jReading').textContent=f(J)+' kg·m²';
 byId('pReading').textContent=kp+' N·m/rad';
 byId('dReading').textContent=(exact?'≈ ':'')+f(kd,exact?4:2)+' N·m·s/rad';
 const z=f(zeta,zeta!==1&&Math.abs(zeta-1)<.00005?6:4);
 byId('condition').textContent=(zeta===0?'无阻尼':zeta<1?'欠阻尼':zeta===1?'临界阻尼':'过阻尼')+'　ζ = '+z;
 byId('substitution').textContent='ωₙ = √('+kp+' / '+f(J)+') ≈ '+f(omega)+' rad/s，ζ = '+(zeta===1?'1':zeta===.5?'0.5':f(kd,exact?4:2)+' / (2√('+kp+' × '+f(J)+'))')+'。';
 byId('poles').textContent='特征根　'+(zeta<1?(a===0?'':'−'+f(a)+' ')+'± j'+f(r):zeta===1?'−'+f(a)+'（重根）':f(-a+r)+' 与 '+f(-a-r))+' s⁻¹';
 byId('prediction').textContent=peak===null?
    '单调趋近，超调为 0。首次达到目标角的 90% 需要 '+f(t90*1000,1)+' ms。':
    '首峰约在 '+f(1000*peak,1)+' ms，角度 '+f(goal*(1+overshoot/100),4)+' rad，超调 '+(overshoot<.005?'小于 0.005':f(overshoot))+'%。'+(peak>1?'首峰在图示时间窗外。':'')+(zeta===0?'此后持续振荡。':'');
 byId('peakStat').textContent=peak===null?'无首峰':peak>1?'> 1 s':f(1000*peak,1)+' ms';
 byId('overStat').textContent=peak===null?'0%':(overshoot<.005?'<0.005':f(overshoot))+'%';
 byId('effortStat').textContent=f(kp*goal,1)+' N·m';
 const selected=Object.keys(cases).find(key=>Object.entries(cases[key]).every(([k,v])=>s[k]===v));
 byId('stepTakeaway').textContent=lessons[selected]||'初始角加速度 = '+f(kp*goal,1)+' / '+f(J)+' ≈ '+f(kp*goal/J,1)+' rad/s²。';
 for(const b of document.querySelectorAll('#experiment [data-case]')){
   b.setAttribute('aria-pressed',b.dataset.case===selected||(b.dataset.case==='critical'&&zeta===1)||(b.dataset.case==='heavy'&&kd===14));
 }
 continuous=trace(s);
 sim=s.sim?simulate(s):null;
 byId('stepSim').checked=!!sim;
 byId('samplePanel').hidden=byId('simKey').hidden=!sim;
 if(sim){
   const m=sim.points[sim.arrival],p=sim.points[sim.peak];
   byId('sampleResult').textContent='目标在 '+sim.arrival+' ms 生效。驱动力矩被限幅 '+sim.clippedMs+' ms。1 s 内最大输出角为 '+f(p.q,4)+' rad（'+sim.peak+' ms）。';
   byId('sampleMath').textContent='PD 每 '+(1000/s.hz)+' ms 更新。'+sim.arrival+' ms 这一拍，按反馈计算出 '+f(m.raw,3)+' N·m，限幅后为 '+f(m.tau,3)+' N·m。此刻轴速 '+f(m.v,3)+' rad/s，净角加速度为 ('+f(m.tau,3)+' − '+s.drag+' × ('+f(m.v,3)+')) / '+f(J)+' ≈ '+f((m.tau-s.drag*m.v)/J,2)+' rad/s²。';
 }
 draw();
}
for(const [key,id] of Object.entries(inputs)){
 const el=byId(id);
 el.addEventListener('input',()=>{
   if(key==='j'||key==='kp')s.kd=byId('dampingInput').valueAsNumber;
   s[key]=Number(el.value);
   refresh();
 });
 el.addEventListener('change',sync);
}
for(const b of document.querySelectorAll('#experiment [data-case]')){
 b.onclick=()=>{
   const type=b.dataset.case;
   if(cases[type])Object.assign(s,cases[type]);
   else s.kd=type==='critical'?2*Math.sqrt(s.kp*s.j):14;
   refresh();sync();
 };
}
for(const el of document.querySelectorAll('#experiment [data-plot]'))el.onclick=()=>{s.plot=el.dataset.plot;draw();sync()};
for(const el of document.querySelectorAll('#experiment [data-zoom]'))el.onclick=()=>{zoom(Number(el.dataset.zoom));sync()};
byId('stepMs').oninput=e=>time(e.target.valueAsNumber);
byId('stepMs').onchange=sync;
root.addEventListener('pointerup',sync);
root.addEventListener('touchend',sync);
byId('stepSim').onchange=e=>{s.sim=Number(e.target.checked);refresh();sync()};
byId('stepCopy').onclick=async()=>{
  const url=shareURL().href;
  try{
    await navigator.clipboard.writeText(url);
    byId('stepShare').textContent='链接已复制，含参数、游标和缩放。';
  }catch{
    const input=byId('stepURL');
    input.value=url;input.hidden=false;input.select();
    byId('stepShare').textContent='请复制下方的实验链接。';
  }
};
refresh();
if(window.ResizeObserver)new ResizeObserver(draw).observe(root);
else addEventListener('resize',draw);

const chapters=[...document.querySelectorAll('.proof-body > section')];
const links=[...document.querySelectorAll('.proof-nav a')];
const rail=document.querySelector('.proof-nav');
let raf=0,active=-1;
function mark(){
 raf=0;
 const offset=rail.scrollWidth>rail.clientWidth?rail.getBoundingClientRect().bottom+30:145;
 let current=0;
 chapters.forEach((s,i)=>{if(s.getBoundingClientRect().top<offset)current=i});
 if(scrollY+innerHeight>=document.documentElement.scrollHeight-3)current=chapters.length-1;
 if(current===active)return;
 active=current;
 links.forEach((n,i)=>i===active?n.setAttribute('aria-current','location'):n.removeAttribute('aria-current'));
 const n=links[active];
 if(rail.scrollWidth>rail.clientWidth)rail.scrollLeft=n.offsetLeft-(rail.clientWidth-n.offsetWidth)/2;
 else if(rail.scrollHeight>rail.clientHeight)rail.scrollTop=n.offsetTop-rail.clientHeight/2;
}
function track(){if(!raf)raf=requestAnimationFrame(mark)}
addEventListener('scroll',track,{passive:true});
addEventListener('resize',track);
function prepare(){
 for(const el of document.querySelectorAll('.eq')){
   if(window.katex)katex.render(el.textContent,el,{throwOnError:false,displayMode:true,trust:false});
   el.setAttribute('tabindex','0');
 }
 function position(){
   const target=chapters.find(s=>'#'+s.id===location.hash);
   if(target)target.scrollIntoView({block:'start'});
   mark();
 }
 position();
 if(document.fonts)document.fonts.ready.then(()=>{
   for(const el of document.querySelectorAll('.eq'))if(el.scrollWidth<=el.clientWidth+1&&!el.classList.contains('desk-math'))el.removeAttribute('tabindex');
   position();
 });
}
if(document.readyState==='loading'||!window.katex)document.addEventListener('DOMContentLoaded',prepare,{once:true});
else prepare();
// Restore only a known article, with its section, when arriving from that tab.
try{
 const u=new URL(document.referrer);
 if(u.origin===location.origin&&u.pathname===new URL('read.html',location).pathname){
   const back=byId('returnLesson'),memory=JSON.parse(sessionStorage.getItem('notes-proof-return')||'null');
   if(memory?.source===u.search&&memory?.section)u.hash=memory.section;
   u.searchParams.set('resume','1');
   back.href=u.href;
   back.textContent='← 返回原文';
 }
}catch{}
