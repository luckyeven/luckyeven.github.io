import {loadGeometry} from './b93-buffers.js?v=3';
import {loadModel,loadMovement,poseFromFrame,sample} from './b93-model.js';
const host=document.querySelector('#stage'), hint=document.querySelector('#hint');
const buttons=[...document.querySelectorAll('[data-pose]')];
let requested='stand', engine, model, visible=false, live=false, clock, started=0, motion;
function choose(pose){
  requested=pose;
  for(const b of buttons)b.setAttribute('aria-pressed', String(b.dataset.pose===pose));
  document.querySelector('.open-lab').href='xuandun.html?pose='+pose;
}
function frame(now){
  if(!visible || document.hidden || requested==='stand' || !motion)return;
  const clip=motion[requested];
  engine.pose(poseFromFrame(sample(clip,Math.max(0,now-started)/1000/clip.period)));
  clock=requestAnimationFrame(frame);
}
async function play(){
  cancelAnimationFrame(clock);
  if(!engine)return;
  hint.textContent='拖动旋转';
  if(requested==='stand'){engine.pose(poseFromFrame());return;}
  if(!motion){
    hint.textContent='载入动作…';
    try {motion=await loadMovement(model.joints);}
    catch {choose('stand');hint.textContent='动作未载入，请重试';return;}
    hint.textContent='拖动旋转';
  }
  started=performance.now();
  cancelAnimationFrame(clock);frame(started);
}
function fallback(){
  cancelAnimationFrame(clock);
  host.classList.remove('is-ready');
  hint.textContent='静态预览';
  const reload=document.createElement('button');
  reload.type='button';reload.textContent='重试';
  reload.onclick=()=>location.reload();
  hint.append(' ',reload);
  for(const b of buttons)b.disabled=true;
}
async function init(){
  if(live)return;
  live=true;
  try{
    const [renderer,asset]=await Promise.all([import('./b93-stage.js?v=3'),loadModel(),loadGeometry()]);
    model=asset;
    engine=await renderer.mount(host,model,{small:true,onLost:fallback});
    engine.pose(poseFromFrame()); host.classList.add('is-ready');play();
  }catch(e){console.warn('三维预览不可用',e);fallback();}
}
for(const b of buttons)b.onclick=()=>{choose(b.dataset.pose);init();play();};
document.addEventListener('visibilitychange',()=>{if(!document.hidden && visible)play();});
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if(!visible)return;
  if(live)play();
  else if(navigator.connection?.saveData)hint.textContent='点选姿态载入';
  else init();
}).observe(host);
