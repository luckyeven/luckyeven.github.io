// The viewer used by the flow and iteration lessons shares the movement
// library's URDF, visual meshes, joint frames and rendering code.
import {jointLabel} from './b93-names.js';
import {lessonModel} from './b93-lesson.js';
import {basePosition,forward} from './b93-fk.js';

export function mountXuandun(host,signal){
 host.classList.add('xd-stage');
 host.innerHTML=`<div class="xd-surface"></div>
  <span class="xd-name">玄盾 B93 <small>URDF</small></span>
  <div class="xd-controls"><button type="button" hidden data-hd>高清</button>
   <button type="button" data-close aria-pressed="false">左膝特写</button></div>
  <div class="xd-pin" hidden><i></i><b></b></div>
  <span class="xd-status" role="status">正在加载玄盾模型…</span>`;
 const find=s=>host.querySelector(s);
 const surface=find('.xd-surface'),zoom=find('[data-close]'),quality=find('[data-hd]');
 const pin=find('.xd-pin'),label=pin.querySelector('b'),line=pin.querySelector('i'),status=find('.xd-status');
 let model,knee=3,selected=3,stage,pose,anchor,close=false,epoch=0;
 function camera(){
  if(!stage||!pose)return;
  if(!close)stage.view('angle',anchor,4.08);
  else{
   const angles=Object.fromEntries(model.joints.map((j,i)=>[j.name,pose.q[i]]));
   const target=forward(model,angles,pose.rot,pose.move).joints.left_knee_pitch.p;
   stage.view('left',target,1.3);
  }
 }
 function setClose(enabled){
  close=enabled;
  if(close&&selected!==knee)update.focus(knee);
  zoom.setAttribute('aria-pressed',String(close));zoom.textContent=close?'全身视角':'左膝特写';
  camera();
 }
 zoom.addEventListener('click',()=>setClose(!close),{signal});
 function place(){
  const p=stage?.project(selected);
  pin.hidden=!p?.visible;
  if(pin.hidden)return;
  const w=surface.clientWidth,h=surface.clientHeight;
  const right=p.x<w*.62;
  const x=right?w-label.offsetWidth-9:9,y=Math.max(55,Math.min(h-39,p.y-48));
  const dx=p.x-(right?x:x+label.offsetWidth),dy=p.y-y-label.offsetHeight/2;
  pin.style.transform='translate('+x+'px,'+y+'px)';
  line.style.left=right?'0':'100%';line.style.width=Math.hypot(dx,dy)+'px';
  line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
 }
 function update(next){
  pose=next;
  if(!stage||signal.aborted)return;
  if(!anchor){
   anchor=[basePosition[0]+pose.move[0],pose.move[1],.87];camera();
  }
  const angle=pose.q[selected].toFixed(4)+' rad';
  const joint=selected===knee?'左膝':jointLabel(model.joints[selected].name);
  label.textContent=joint+' '+angle;
  stage.canvas.setAttribute('aria-label','玄盾 B93，31 轴，'+joint+'角 '+angle+'。拖动可旋转视角。');
  stage.pose(pose);
 }
 function release(){
  if(!stage)return;
  stage.canvas.removeEventListener('b93-draw',place);
  stage.dispose();stage=null;
 }
 signal.addEventListener('abort',()=>{epoch++;release()},{once:true});
 async function start(cpu=false){
  if(signal.aborted)return;
  const id=++epoch;
  release();pin.hidden=true;quality.hidden=true;
  try{
   model=await lessonModel();
   knee=model.joints.findIndex(j=>j.name==='left_knee_pitch');
   if(knee<0||model.joints.length!==31)throw Error('玄盾关节表不匹配');
   const create=cpu?(await import('./sm-urdf-cpu.js?v=1')).mountCPU:(await import('./b93-stage.js?v=9')).mount;
   if(id!==epoch)return;
   const view=await create(surface,model,{small:true,lesson:true,quality,onLost:()=>start(true)});
   if(id!==epoch){view.dispose();return}
   stage=view;status.hidden=true;
   host.dataset.renderer=cpu?'cpu':'webgl';
   stage.canvas.addEventListener('b93-draw',place);
   stage.focus(selected);
   if(pose){update(pose);camera()}
  }catch(e){
   if(id!==epoch)return;
   if(!cpu)return start(true);
   status.hidden=false;status.textContent='玄盾模型加载失败，请刷新页面。';
   console.warn('玄盾 URDF',e);
  }
 }
 update.focus=index=>{
  if(signal.aborted||!Number.isInteger(index)||index<0||index>=31)return;
  selected=index;
  if(close&&index!==knee)setClose(false);
  if(!stage)return;
  stage.focus(index);
  if(pose)update(pose);
 };
 start();
 return update;
}
