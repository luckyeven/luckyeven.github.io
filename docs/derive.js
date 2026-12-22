import {drawResponse,values,kp,goal} from './step-plot.js?v=1';
const byId=id=>document.getElementById(id);
const Jinput=byId('inertiaInput'),Dinput=byId('dampingInput');
const f=(n,d=2)=>n.toFixed(d);
let critical=false;
function refresh(){
 const J=Jinput.valueAsNumber,kd=critical?2*Math.sqrt(kp*J):Dinput.valueAsNumber;
 const {omega,zeta,overshoot,peak,t90}=values(J,kd);
 const a=kd/(2*J),r=omega*Math.sqrt(Math.abs(1-zeta*zeta));
 byId('jReading').textContent=f(J)+' kg·m²';
 byId('dReading').textContent=(critical?'≈ ':'')+f(kd)+' N·m·s/rad';
 byId('condition').textContent=(zeta===0?'无阻尼':zeta<1?'欠阻尼':zeta===1?'临界阻尼':'过阻尼')+'　ζ = '+f(zeta,zeta!==1&&Math.abs(zeta-1)<.00005?6:4);
 byId('substitution').textContent='ωₙ = √(40 / '+f(J)+') ≈ '+f(omega)+' rad/s，ζ = '+(critical?'1':f(kd)+' / (2√(40 × '+f(J)+'))')+'。';
 byId('poles').textContent='特征根　'+(zeta<1?(a===0?'':'−'+f(a)+' ')+'± j'+f(r):zeta===1?'−'+f(a)+'（重根）':f(-a+r)+' 与 '+f(-a-r))+' s⁻¹';
 byId('prediction').textContent=peak===null?
    '单调趋近，超调为 0。首次达到目标角的 90% 需要 '+f(t90*1000,1)+' ms。':
    '首峰约在 '+f(1000*peak,1)+' ms，角度 '+f(goal*(1+overshoot/100),4)+' rad，超调 '+(overshoot<.005?'小于 0.005':f(overshoot))+'%。'+(peak>1?'首峰在图示时间窗外。':'')+(zeta===0?'此后持续振荡。':'');
 drawResponse(byId('stepPlot'),J,kd);
}
for(const input of [Jinput,Dinput])input.addEventListener('input',()=>{critical=false;refresh()});
for(const b of document.querySelectorAll('[data-case]')){
 b.onclick=()=>{
   const type=b.dataset.case;
   critical=type==='critical';
   if(type==='reset'||type==='load')Jinput.value=type==='reset'?.1:.2;
   Dinput.value=critical?2*Math.sqrt(kp*Jinput.valueAsNumber):type==='heavy'?9:2;
   refresh();
 };
}
refresh();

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
   for(const el of document.querySelectorAll('.eq'))if(el.scrollWidth<=el.clientWidth+1)el.removeAttribute('tabindex');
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
