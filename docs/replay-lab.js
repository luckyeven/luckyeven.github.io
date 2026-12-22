// Viewer rows are joint angles (deg), root position (mm) and roll/pitch/yaw (deg).
import {jointLabel} from './b93-names.js';
const vertical=row=>Math.cos(row[34]*Math.PI/180)*Math.cos(row[35]*Math.PI/180);
const $=id=>document.getElementById(id);

export function inspectTrack(clip,row){
 const reference=clip.frames;
 let stop=null,reason='',peak=0,peakAt=0;
 row.frames.forEach((pose,i)=>{
  const dz=Math.abs(pose[33]-reference[i][33]);
  const tilt=Math.abs(vertical(pose)-vertical(reference[i]));
  if(stop===null&&(dz>250||tilt>.8)){
   stop=i;
   reason=dz>250?'骨盆高度差超过 25 cm':'躯干倾斜偏差超限';
  }
  if(dz>peak){peak=dz;peakAt=i}
 });
 return {stop,reason,peak,peakAt};
}

// The largest visible difference between two rollouts is not a success criterion.
export function peakDifference(a,b,limit=a.length){
 let peak=0,index=0,joint=0;
 for(let i=0;i<limit;i++){
  for(let j=0;j<31;j++){
   const diff=Math.abs(a[i][j]-b[i][j]);
   if(diff>peak){peak=diff;index=i;joint=j}
  }
 }
 return {index,joint,peak};
}

export function describe({method,runs}){
 const [,a,b]=runs,metric=method==='imagine'?'推演':'指令';
 const direction=(x,y,precision)=>{
  const diff=+(y.toFixed(precision)) - +(x.toFixed(precision));
  return diff<0?'下降':diff>0?'上升':'持平';
 };
 const trend=direction(a.score,b.score,3);
 const joint=direction(a.rmseDeg,b.rmseDeg,2);
 const root=direction(a.rootRmseM*100,b.rootRmseM*100,1);
 const title=metric+'误差'+trend+'，关节误差'+joint;
 const change=Math.abs(Number((b.rootRmseM*100).toFixed(1))-Number((a.rootRmseM*100).toFixed(1))).toFixed(1);
 const detail='从 20 轮到 80 轮，骨盆位置误差'+root+(root==='持平'?'':'了 '+change+' cm')+'。';
 const advice=trend==='下降'&&joint==='上升'
 ?'连续控制时，上一步的落脚偏差会改变下一步的起点。仅凭拟合分数选模型，可能选错。'
 :joint==='下降'&&root==='上升'?'关节角度更准，身体却离目标位置更远。观察脚落地时的姿态。'
 :joint==='下降'&&root==='下降'?'这段动作的两项仿真误差都减小了。换一个动作，检验这个趋势能否复现。'
 :'两列仿真误差衡量不同的运动。慢放对应片段，观察手脚和躯干的差别。';
 return {title,detail:detail+advice};
}

export function reportLab(batch,selectResult){
 const {runs,method,details}=batch,imagined=method==='imagine';
 $('labType').textContent=imagined?'8 步推演':'指令拟合';
 $('fitMetric').textContent=imagined?'推演误差':'指令误差';
 const {title,detail}=describe(batch);
 $('verdict').textContent=title;
 $('evidence').textContent=detail;
 $('fitDefinition').textContent=imagined
 ?'推演误差　先用直接跟随时的记录拟合各关节的运动。每个测试窗口从记录中的姿态重新出发，推演 8 步，统计预测关节角与参考角的均方根误差。'
 :'指令误差　在留出的动作末段，比较控制器给出的角度指令和示范指令。示范指令等于下一帧参考角加上当前角度误差的 10%。当前关节角在参考角附近随机扰动 ±3°。';
 $('labSamples').textContent=(imagined
 ?'留出段内，动力学模型单步预测的角度误差为 '+details.oneStep.toFixed(3)+'°。'
 :'去掉需要跨边界取样的帧后，训练用 '+details.train+' 个样本，测试用 '+details.test+' 个。')+
 '参考速度由相邻参考帧计算，包含下一帧的信息。这里跟踪已知动作，没有预测未知动作。';
 const rows=$('labRows');rows.replaceChildren();
 const values=runs.map(run=>[run.score,run.rmseDeg,run.rootRmseM*100]);
 const formats=[3,2,1];
 const best=formats.map((precision,j)=>Math.min(...values.map(x=>x[j])).toFixed(precision));
 runs.forEach((run,i)=>{
  const tr=rows.insertRow(),th=document.createElement('th'),button=document.createElement('button');
  th.scope='row';tr.append(th);th.append(button);
  button.type='button';button.dataset.run=run.key;button.textContent=run.label;
  button.setAttribute('aria-label','对照参考动作播放'+run.label);
  button.onclick=()=>selectResult(run.key);
  formats.forEach((precision,j)=>{
   const cell=tr.insertCell(),text=values[i][j].toFixed(precision);
   cell.textContent=text+(j===2?' cm':'°');
   if(text===best[j])cell.className='lowest';
  });
 });
 $('labResults').hidden=false;
}

export function showFocus(clip,lines,right,joints){
 for(const b of $('labRows').querySelectorAll('button')){
  b.setAttribute('aria-pressed',String(b.dataset.run===right));
 }
 const [a,b]=lines;
 $('labIntro').textContent=a?.policy
  ?'两侧都在仿真。慢放两次动作中关节角度相差最大的一段，若触发预警，只比较首次预警前的部分。'
  :'左边是示范，右边是仿真。点「慢放片段」看机器人从哪里开始跟不上。';
 $('labFocus').hidden=!a||!b||a===b;
 if($('labFocus').hidden)return null;
 let message,where;
 if(!a.policy&&b.stop!=null){
  where=b.stop;message=b.reason.replace('超过','首次超过');
 }else{
  const until=Math.min(a.stop??a.frames.length,b.stop??b.frames.length);
  const {peak,joint,index}=peakDifference(a.frames,b.frames,Math.max(1,until));
  where=index;
  message=peak<.01?'两侧关节角几乎相同':jointLabel(joints[joint])+'相差 '+peak.toFixed(1)+'°';
 }
 $('focusText').textContent=(where/clip.fps).toFixed(2)+' s　'+message;
 $('slow').disabled=false;
 return where;
}
