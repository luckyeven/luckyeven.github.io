import {loadModel,poseFromFrame,createSampler,RAD} from './b93-model.js?v=6';
import {regionGuide} from './anatomy.js?v=atlas1';

const $=id=>document.getElementById(id);
const host=$('stage'),hint=$('hint'),pin=$('partPin'),expand=document.querySelector('.open-lab');
const buttons=[...document.querySelectorAll('[data-pose]')];
const names=['neck_yaw','left_shoulder_pitch','left_elbow_yaw','left_wrist_roll',
  'waist_yaw','left_hip_pitch','left_knee_pitch','left_ankle_pitch'];
const state=poseFromFrame(),sample=createSampler();
let selected='left_knee_pitch',owner=-1,model,engine,visible=false,started=false;
let requested='stand',clock,last=null,phase=0,renderedAngle='';
const regions=names.map(name=>{
  const {region}=regionGuide(name);
  const b=document.createElement('button');b.textContent=region;b.type='button';
  b.onclick=()=>{pick(name);init();};$('partPicker').append(b);
  return b;
});
function modelLink(){
  const guide=regionGuide(selected);
  expand.href=guide.viewer+'&pose='+requested;
  $('partViewer').href=guide.viewer;
}
function locate(){
  const p=engine?.project?.(owner);
  if(!p?.visible||owner<0){pin.hidden=true;return;}
  const width=host.clientWidth;
  const side=p.x>width/2,room=side?width-p.x:p.x;
  // Keep the tag in the viewport, even for a raised wrist or a close zoom.
  const right=room<(width<=560?98:140)?!side:side;
  const space=right?width-p.x:p.x;
  const leader=Math.max(9,Math.min(width<=560?22:58,space-(width<=560?92:124)));
  pin.style.setProperty('--line-width',Math.round(leader)+'px');
  pin.hidden=false;
  pin.classList.toggle('pin-right',right);
  pin.style.transform=`translate3d(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px,0)`;
  const value=Math.round((requested==='stand'?0:state.q[owner])/RAD)+'°';
  if(value!==renderedAngle){
    renderedAngle=value;
    pin.firstElementChild.textContent=regionGuide(selected).label+'  '+value;
  }
}
function pick(name){
  const g=regionGuide(name);
  selected=g.name;
  owner=model?.joints.findIndex(j=>j.name===selected)??-1;
  const j=model?.joints[owner];
  $('partLabel').textContent=g.label;
  $('partLimit').textContent=j?`${+(j.lower/RAD).toFixed(1)}° 至 ${+(j.upper/RAD).toFixed(1)}°`:'';
  $('partSpec').href=g.engineering;
  $('partPhysics').href=g.physics;
  $('partLessons').replaceChildren(...g.lessons.map((x,i)=>{
    const a=document.createElement('a');a.href=x.href;a.title=x.desc;
    const n=document.createElement('small');n.textContent=String(i+1).padStart(2,'0');
    const title=document.createElement('span');title.textContent=x.title;
    a.append(n,title);return a;
  }));
  for(const b of regions)b.setAttribute('aria-pressed',String(b.textContent===g.region));
  modelLink();
  renderedAngle='';
  if(engine){engine.focus(owner);locate();}
}
pick(selected);
function stop(){
  cancelAnimationFrame(clock);last=null;engine?.setPlaying(false);
}
function frame(now){
  if(!visible||document.hidden||requested==='stand'){stop();return;}
  const clip=model.motion[requested];
  if(last!==null)phase=(phase+Math.max(0,now-last)/1000/clip.period)%1;
  last=now;
  engine.pose(sample(clip,phase,state),now);
  clock=requestAnimationFrame(frame);
}
function play(){
  cancelAnimationFrame(clock);last=null;
  if(!engine){
    if(requested!=='stand')hint.textContent='模型载入后播放';
    return;
  }
  if(!visible||document.hidden){stop();return;}
  hint.textContent='拖动旋转 · 点选部位';
  if(requested==='stand'){stop();engine.pose(poseFromFrame());return;}
  clock=requestAnimationFrame(frame);
}
function fallback(){
  stop();$('resetView').disabled=true;host.classList.remove('is-ready');pin.hidden=true;engine=null;
  hint.textContent='静态预览';
  const reload=document.createElement('button');reload.type='button';reload.textContent='重试';
  reload.onclick=()=>location.reload();hint.append(' ',reload);
  for(const b of buttons)b.disabled=true;
}
async function init(){
  if(started)return;
  started=true;
  try{
    const [renderer,asset]=await Promise.all([import('./b93-stage.js?v=frost1'),loadModel()]);
    model=asset;
    const lite=navigator.connection?.saveData||/2g|3g/.test(navigator.connection?.effectiveType)||matchMedia('(max-width:760px)').matches;
    engine=await renderer.mount(host,model,{small:true,lesson:lite,onLost:fallback,onPick:i=>{
      if(model.joints[i])pick(model.joints[i].name);
    }});
    engine.canvas.addEventListener('b93-draw',locate);
    $('resetView').disabled=false;
    $('resetView').onclick=()=>engine?.view('angle');
    engine.pose(poseFromFrame());pick(selected);host.classList.add('is-ready');play();
  }catch(e){console.warn('三维预览不可用',e);fallback();}
}
for(const b of buttons)b.onclick=()=>{
  const pose=b.dataset.pose;
  if(requested!==pose)phase=0;
  requested=pose;
  for(const x of buttons)x.setAttribute('aria-pressed',String(x===b));
  modelLink();init();play();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else if(visible)play();});
function viewport(show){
  visible=show;
  if(!visible){stop();return;}
  if(started)play();
  else if(navigator.connection?.saveData)hint.textContent='点选姿态载入';
  else init();
}
if('IntersectionObserver' in window)new IntersectionObserver(a=>viewport(a.at(-1).isIntersecting)).observe(host);
else viewport(true);
