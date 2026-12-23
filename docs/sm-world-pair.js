// A second, isolated experiment. Both sequences use the actions from CPU
// Play. The prediction is recurrent and never takes a later simulator state.
import {worldTrace as trace} from './sm-world-trace.js?v=674200';
import {mountLayers} from './sm-layers.js?v=674200';
import {lessonModel,euler} from './b93-lesson.js';
import {basePosition,forward,sub} from './b93-fk.js';
import {axes} from './b93-play-control.js?v=674200';
import {jointLabel} from './b93-names.js';
import {mountCPU} from './sm-urdf-cpu.js?v=1';

const radToDeg=180/Math.PI;
const knee=axes.findIndex(([name])=>name==='left_knee_pitch');
const fmt=(x,digits=5)=>x.toFixed(digits).replace('-','−');

function pose(row){
 const [x,y,z,w,i,j,k]=row;
 return {move:sub([x,y,z],basePosition),rot:euler([i,j,k,w]),q:row.slice(7)};
}

export function worldFrame(index,updated=false,selection=-1){
 if(!Number.isInteger(index)||index<0||index>=trace.recorded.length)throw RangeError('预测步数超出范围');
 const real=pose(trace.recorded[index]),pred=pose((updated?trace.updated:trace.prediction)[index]);
 const errors=real.q.map((q,i)=>Math.abs(q-pred.q[i]));
 const joint=selection>=0?selection:index?errors.indexOf(Math.max(...errors)):knee;
 return {real,pred,errors,joint};
}

const cell=(key,name)=>`<div class="wp-cell"><b>${name}</b>
 <div data-wp="${key}" class="wp-model"><span>加载中…</span><i hidden></i></div>
 <output data-wp="${key}Q"></output></div>`;

export function mountWorldPair(host,signal,report){
 const el=document.createElement('div');
 el.className='wp-pair';
 host.replaceChildren(el);
 el.innerHTML=`<div class="wp-top"><b>玄盾 B93 · L01</b><span data-wp="time"></span></div>
 <div class="wp-twins">${cell('sim','刚体仿真')}${cell('wm','世界模型')}</div>
 <div class="wp-inspect">
  <select data-wp="joint" aria-label="对照关节">
   <option value="-1">最大角差</option>
   ${axes.map(([name],i)=>`<option value="${i}">${jointLabel(name)}</option>`).join('')}
  </select>
  <strong data-wp="error"></strong>
  <button type="button" data-wp="close" aria-pressed="false">特写</button>
 </div>
 <div class="wp-timing">
  <button type="button" data-wp="play">播放</button>
  <input type="range" min="0" max="7" step="1" data-wp="frame" aria-label="世界模型预测步数">
  <output data-wp="position"></output>
 </div>
 <div data-wp="layers"></div>
 <div class="wp-training">
  <p data-wp="loss" aria-live="polite"></p>
  <div class="wp-buttons">
   <button type="button" class="primary" data-wp="step"></button>
   <button type="button" data-wp="reset">还原</button>
  </div>
 </div>
 <details><summary>实验条件与参数范围</summary>
  <p>采用开源第 674,200 步的 latest.pt。左侧由 CPU Play 从 L01 起点运行至第 80 帧，再记录 7 拍动作和执行结果。右侧仅在第 80 帧读取仿真状态，之后将自己的预测状态与同一组记录动作送进下一拍。每拍 20 ms。</p>
  <p>输入包含 72 维状态、31 维目标角和 35 维仿真条件。足底摩擦系数取 0.9，基座质心取自模型，编码器偏差为零。网络输出 37 维速度增量，姿态由积分得到。图中圆环标记所选关节，红色随绝对角差增大，在 1° 时饱和。</p>
  <p>第 0 拍的网络图预览第一拍的计算。第 1 至 7 拍展示到达当前帧的计算。前向时，光点表示该组信号的平均绝对值。反传时，光点表示损失对该组信号的梯度绝对值均值。亮度在每层内单独缩放。</p>
  <p>每拍对根部位置、姿态、关节角和关节速度共 74 列按误差尺度归一化，计算平方均值，再对 7 拍取平均。反传时累计这 7 拍对共享参数的梯度。</p>
  <p>本实验单独更新模型副本的 37 个输出偏置。Adam 从空状态开始，学习率 0.0002，梯度范数上限为 1。其余参数保持原值。此处的更新不计入主流程，重算展示同一窗口上的拟合结果。</p>
 </details>`;
 const find=key=>el.querySelector('[data-wp="'+key+'"]');
 const view=mountLayers(find('layers'),signal,{model:'world',mini:true});
 const slider=find('frame'),jointMenu=find('joint'),play=find('play'),button=find('step');
 const models=[],records=['sim','wm'];
 let model,n=7,stage=0,close=false,timer,active;
 const focus=[trace.recorded[3][0],trace.recorded[3][1],.84];

 function pin(index){
  const viewer=models[index];
  if(!viewer||signal.aborted)return;
  const ring=find(records[index]).querySelector('i'),p=viewer.project(active.joint);
  ring.hidden=!p?.visible;
  if(!ring.hidden){
   ring.style.left=p.x+'px';ring.style.top=p.y+'px';
   ring.style.setProperty('--wp-hot',Math.min(100,active.errors[active.joint]*radToDeg*100)+'%');
  }
 }
 function showModels(){
  if(!model)return;
  const {real,pred,joint}=active;
  let center=focus;
  if(close){
   const angles=Object.fromEntries(model.joints.map(({name},i)=>[name,real.q[i]]));
   // Center both cameras on the same measured point, preserving displacement.
   center=forward(model,angles,real.rot,real.move).joints[model.joints[joint].name].p;
  }
  models.forEach((viewer,i)=>{
   viewer.view('angle',center,close?1.35:4.08);
   viewer.pose(i?pred:real);
   viewer.canvas.setAttribute('aria-label',(i?'世界模型':'刚体仿真')+'，第 '+(trace.start+n)+' 帧，'+jointLabel(axes[joint][0])+' '+fmt((i?pred:real).q[joint])+' rad');
  });
 }
 async function load(){
  model=await lessonModel();
  if(signal.aborted)return;
  if(model.joints.some(({name},i)=>name!==axes[i][0]))throw Error('玄盾关节顺序不匹配');
  // Two small CPU surfaces share the exact URDF mesh preview and camera.
  // This also leaves all WebGL contexts available for the main viewer.
  for(const [i,key] of records.entries()){
   const cell=find(key);
   const renderer=await mountCPU(cell,model);
   if(signal.aborted){renderer.dispose();return}
   cell.querySelector('span').hidden=true;
   models.push(renderer);
   renderer.canvas.addEventListener('b93-draw',()=>pin(i),{signal});
  }
  showModels();
 }

 function draw(animate=false){
  const updated=stage===3;
  active=worldFrame(n,updated,Number(jointMenu.value));
  const {joint,errors,real,pred}=active;
  const name=jointLabel(axes[joint][0]);
  slider.value=n;
  slider.setAttribute('aria-valuetext','第 '+n+' 拍，'+n*20+' 毫秒');
  find('time').textContent='第 '+(trace.start+n)+' 帧 · '+n*20+' ms';
  find('position').textContent=n+' / 7 拍';
  find('simQ').textContent=fmt(real.q[joint])+' rad';
  find('wmQ').textContent=fmt(pred.q[joint])+' rad';
  find('error').textContent=(!n&&jointMenu.value==='-1'?'起点重合':(jointMenu.value==='-1'?name+' ':'角差 ')+fmt(errors[joint]*radToDeg,3)+'°');
  showModels();
  const index=Math.max(0,n-1);
  const layers=updated?trace.recomputed[index]:stage===2?trace.update:stage===1?trace.backward[index]:trace.forward[index];
  // At the initial state show the input to transition 1. At later positions
  // the selected layer values belong to the transition ending at that frame.
  view.phase(stage===1?'back':stage===2?'update':'forward',animate,layers);
  find('loss').textContent=[
   '7 拍平均损失 '+fmt(trace.loss,7)+'。两侧使用相同的动作，右侧从自己的预测状态继续推演。',
   '损失梯度逐层传回输入端。37 个输出偏置的梯度范数为 '+fmt(trace.gradientNorm,6)+'。此时参数保持原值。',
   '仅写入 37 个输出偏置。左膝速度增量的偏置由 '+fmt(trace.bias[0],6)+' 变为 '+fmt(trace.bias[1],6)+'。右侧仍显示原预测。',
   '同一窗口重算，平均损失从 '+fmt(trace.loss,7)+' 降至 '+fmt(trace.newLoss,7)+'。'
  ][stage];
  button.dataset.wpAction=['back','update','forward','forward'][stage];
  button.textContent=['反向传播','更新输出偏置','用新偏置重算','查看原预测'][stage];
  find('wm').previousElementSibling.textContent=updated?'更新后预测':'世界模型';
 }
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function stop(){clearInterval(timer);timer=null;play.textContent=reduced.matches?'单步':'播放'}
 function pause(){stop();view.stop()}
 function seek(i){
  stop();n=Math.min(7,Math.max(0,Math.round(i)));draw();
 }
 play.onclick=()=>{
  if(timer){pause();return}
  if(n===7)n=0;
  if(reduced.matches){seek(n+1);return}
  draw();
  play.textContent='暂停';
  timer=setInterval(()=>{
   n++;draw(true);
   if(n===7)stop();
  },1100);
 };
 jointMenu.onchange=()=>draw();
 slider.oninput=()=>seek(+slider.value);
 find('close').onclick=()=>{
  close=!close;find('close').setAttribute('aria-pressed',String(close));
  find('close').textContent=close?'全身':'特写';showModels();
 };
 button.onclick=()=>{
  stop();stage=(stage+1)%4;
  if(!n)n=7;
  draw(!reduced.matches);
  if(stage===3)report?.('更新模型副本的 37 个输出偏置后，这 7 拍的平均损失降低。判断其他动作上的预测精度还需独立数据。主流程的参数和更新次数保持不变。');
  if(stage===0)report?.('',false);
 };
 find('reset').onclick=()=>{
  stage=0;close=false;jointMenu.value='-1';
  find('close').setAttribute('aria-pressed','false');
  find('close').textContent='特写';
  seek(7);
  report?.('',false);
 };
 host.closest('.sf-scene')?.addEventListener('suspend',pause,{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
 reduced.addEventListener('change',pause,{signal});
 signal.addEventListener('abort',()=>{stop();models.forEach(v=>v.dispose())},{once:true});
 stop();draw();
 load().catch(error=>{
  if(signal.aborted)return;
  for(const key of records)if(!find(key).querySelector('canvas'))find(key).querySelector('span').textContent='模型加载失败';
  console.warn('玄盾双机对照',error);
 });
 return {seek};
}
