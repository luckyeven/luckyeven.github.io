// Commands run in the reader's own checkout. No local files are read by the page.
const preview = `.venv-play/bin/python - <<'PY'
from pathlib import Path
from scripts.b93_play_policy import Simulator
s = Simulator(Path('checkpoints/latest'))
s.reset('L01')
for _ in range(len(s.seq['ref']) - 1):
    s.tick()
print('L01', s.t, 'steps', s.actor.step)
PY`;

export function trainingCommand(platform,task,steps=32,envs=256){
 const win=platform==='windows';
 if(task==='play')return win?String.raw`.\B93-play.cmd checkpoints/latest --four`:preview;
 if(task==='status')return win?String.raw`.\B93.ps1 status`:`run="logs/$(cat logs/B93-current.txt)"
tail -n 20 "$run/train.log"
cat "$run/status.json"`;
 if(!['start','resume'].includes(task))throw new Error('Unknown training mode');
 return win?String.raw`.\B93.ps1 ${task} -Iterations ${steps} -Envs ${envs}`:
  `bash scripts/b93.sh ${task} --iterations ${steps} --envs ${envs}`;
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
  <div class="run-params" hidden>
   <label>训练步数<select data-steps><option>32</option><option>2000</option><option>20000</option></select></label>
   <label>并行环境<select data-envs><option>64</option><option>128</option><option selected>256</option><option>512</option><option>1096</option></select></label>
  </div>
  <p role="status"></p>
  <pre data-lang="仓库根目录"><code></code></pre>
  <small>首次使用先完成下方环境安装。这里生成命令，复制到本机终端运行。</small>
 </div>`;
 const el=q=>host.querySelector(q);
 let task='play';
 function draw(){
  const platform=el('[data-shell]').value,win=platform==='windows';
  const steps=Number(el('[data-steps]').value),envs=Number(el('[data-envs]').value);
  for(const button of host.querySelectorAll('[data-job]'))button.setAttribute('aria-pressed',String(task===button.dataset.job));
  el('.run-params').hidden=task==='play'||task==='status';
  const budget=`${(steps*envs).toLocaleString('en-US')} 条训练样本。${steps===32?'32 步只用来检查流程。':'完成后保留本次目录。'}`;
  el('p').textContent={
   play:win?'用仓库自带的权重打开三个起身和助跑回旋踢。按 1–4 切换动作。':'用仓库自带的权重在 CPU 上跑完行走动作，打印仿真步数和权重步数。全程不打开窗口。',
   resume:'从上次保存处继续，首次从仓库权重起步。预计新增 '+budget,
   start:'从随机初始化开始。首次存档后，默认续训将指向这次训练。预计采集 '+budget,
   status:'在同一仓库另开终端。首份状态写出前，先看训练日志。'
  }[task]+(win&&!el('.run-params').hidden?' 需要 WSL 的 Ubuntu 环境。':'');
  el('pre code').textContent=trainingCommand(platform,task,steps,envs);
 }
 host.addEventListener('change',draw);
 host.addEventListener('click',e=>{
  const button=e.target.closest('[data-job]');
  if(button){task=button.dataset.job;draw()}
 });
 draw();
}
