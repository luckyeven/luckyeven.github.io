// Commands run in the reader's own checkout. No local files are read by the page.
import {clips} from './motions/verified-index.js?v=674200';
import {seriesNames} from './motions/series.js?v=674200';

const preview = id=>`.venv-play/bin/python - <<'PY'
from pathlib import Path
from scripts.b93_play_policy import Simulator
${id==='F07'?'from scripts.b93_turn import TurnJudge\n':''}s = Simulator(Path('checkpoints/latest'))
s.reset('${id}')
${id==='F07'?'judge = TurnJudge(s)\n':''}for _ in range(len(s.seq['ref']) - 1):
    ${id==='F07'?'judge':'s'}.tick()
print('${id}', s.t, 'steps', s.actor.step)${id==='F07'?'\nprint(judge.result())':''}
PY`;

export function trainingCommand(platform,task,steps=32,envs=256,id='F04',flips=false){
 const win=platform==='windows';
 if(task==='play'){
  if(!clips.some(c=>c.id===id))throw new Error('Unknown motion');
  return win?String.raw`.\B93-play.cmd checkpoints/latest --motion ${id} --loop`:preview(id);
 }
 if(task==='status')return win?String.raw`.\B93.ps1 status`:`run="logs/$(cat logs/B93-current.txt)"
tail -n 20 "$run/train.log"
cat "$run/status.json"`;
 if(!['start','resume'].includes(task))throw new Error('Unknown training mode');
 return win?String.raw`.\B93.ps1 ${task} -Iterations ${steps} -Envs ${envs}${flips?' -Flips':''}`:
  `bash scripts/b93.sh ${task} --iterations ${steps} --envs ${envs}${flips?' --flips':''}`;
}

export function mountTraining(host){
 host.innerHTML=`<div class="sm-run">
  <div class="run-top"><a href="https://github.com/luckyeven/supermimic" target="_blank" rel="noopener">GitHub · SuperMimic ↗</a>
   <select aria-label="运行终端" data-shell><option value="windows">PowerShell</option><option value="linux">Ubuntu / WSL</option></select>
  </div>
  <div class="run-switch" role="group" aria-label="选择操作">
   <button type="button" data-job="play">回放</button><button type="button" data-job="resume">续训</button>
   <button type="button" data-job="start">从头训练</button><button type="button" data-job="status">看进度</button>
  </div>
  <div class="run-params" data-preview>
   <label style="min-width:0">回放动作<select style="max-width:100%" data-motion></select></label>
  </div>
  <div class="run-params" data-training hidden>
   <label>训练步数<select data-steps><option>32</option><option>2000</option><option>20000</option></select></label>
   <label>并行环境<select data-envs><option>64</option><option>128</option><option selected>256</option><option>512</option><option>1096</option></select></label>
   <label>采样策略<select data-focus><option value="all">常规训练</option><option value="flip">翻腾强化</option></select></label>
  </div>
  <p role="status"></p>
  <pre data-lang="仓库根目录"><code></code></pre>
  <small>首次使用先完成下方环境安装。这里生成命令，复制到本机终端运行。</small>
 </div>`;
 const el=q=>host.querySelector(q);
 const motion=el('[data-motion]'),groups=new Map();
 for(const {id,series,title} of clips){
  if(!groups.has(series)){
   const group=document.createElement('optgroup');
   group.label=seriesNames[series];
   groups.set(series,group);
   motion.append(group);
  }
  groups.get(series).append(new Option(title+' · '+id,id));
 }
 motion.value='F04';
 let task='play';
 function draw(){
  const platform=el('[data-shell]').value,win=platform==='windows';
  const steps=Number(el('[data-steps]').value),envs=Number(el('[data-envs]').value);
  for(const button of host.querySelectorAll('[data-job]'))button.setAttribute('aria-pressed',String(task===button.dataset.job));
  const training=task==='start'||task==='resume',flips=el('[data-focus]').value==='flip';
  el('[data-preview]').hidden=task!=='play';
  el('[data-training]').hidden=!training;
  const budget=`${(steps*envs).toLocaleString('en-US')} 条训练样本。${steps===32?'32 步只用来检查流程。':'完成后保留本次目录。'}${flips?'保留全部动作，增加翻腾专项练习。':''}`;
  el('p').textContent={
   play:win?'使用随附权重循环播放。左右键切换动作，L 退出循环。':'在 CPU 上跑完整段，打印仿真步数和权重步数。'+(motion.value==='F07'?'末跳另列空中转角和落地判定。':'全程不打开窗口。'),
   resume:'从上次保存处继续，首次从仓库权重起步。预计新增 '+budget,
   start:'从随机初始化开始。首次存档后，默认续训将指向这次训练。预计采集 '+budget,
   status:'在同一仓库另开终端。首份状态写出前，先看训练日志。'
  }[task]+(win&&training?' 需要 WSL 的 Ubuntu 环境。':'');
  el('pre code').textContent=trainingCommand(platform,task,steps,envs,motion.value,flips);
 }
 host.addEventListener('change',draw);
 host.addEventListener('click',e=>{
  const button=e.target.closest('[data-job]');
  if(button){task=button.dataset.job;draw()}
 });
 draw();
}
