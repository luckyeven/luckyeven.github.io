import {loadModel,poseFromFrame,createSampler} from './b93-model.js?v=5';
const host=document.querySelector('#stage'), hint=document.querySelector('#hint');
const buttons=[...document.querySelectorAll('[data-pose]')];
const evaluate=createSampler(),state=poseFromFrame();
let requested='stand', engine, model, visible=false, live=false, clock, last=null, phase=0, motion;
function choose(pose){
  if(requested!==pose)phase=0;
  requested=pose;
  for(const b of buttons)b.setAttribute('aria-pressed', String(b.dataset.pose===pose));
  document.querySelector('.open-lab').href='xuandun.html?pose='+pose;
}
function stop(){
  cancelAnimationFrame(clock);last=null;
  engine?.setPlaying(false);
}
function frame(now){
  if(!visible||document.hidden||requested==='stand'||!motion){stop();return;}
  const clip=motion[requested];
  if(last!==null)phase=(phase+Math.max(0,now-last)/1000/clip.period)%1;
  last=now;
  engine.pose(evaluate(clip,phase,state),now);
  clock=requestAnimationFrame(frame);
}
function play(){
  cancelAnimationFrame(clock);
  last=null;
  if(!engine){
    if(requested!=='stand')hint.textContent='模型准备中，稍后自动播放';
    return;
  }
  if(!visible||document.hidden){stop();return;}
  hint.textContent='拖动旋转';
  if(requested==='stand'){stop();engine.pose(poseFromFrame());return;}
  clock=requestAnimationFrame(frame);
}
function fallback(){
  stop();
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
    const [renderer,asset]=await Promise.all([import('./b93-stage.js?v=5'),loadModel()]);
    model=asset;motion=model.motion;
    engine=await renderer.mount(host,model,{small:true,onLost:fallback});
    engine.pose(poseFromFrame());host.classList.add('is-ready');play();
  }catch(e){console.warn('三维预览不可用',e);fallback();}
}
for(const b of buttons)b.onclick=()=>{choose(b.dataset.pose);init();play();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else if(visible)play();});
new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if(!visible){stop();return;}
  if(live)play();
  else if(navigator.connection?.saveData)hint.textContent='点选姿态载入';
  else init();
}).observe(host);
