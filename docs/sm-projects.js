import {mountPractice} from './sm-practice.js';
const pinned='d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0';
export const projects=[
 {
  title:'四拍落脚',system:'NumPy',file:'sm_reinforce.py',lesson:4,path:'neural',
  task:'观察脚本里的 score 和 grad。每拍的导数等于「实际是否选右 − 选右概率」乘提示方向。四拍相加，再乘这一局的得分，最后对 128 局取均值。',
  holes:[['score =','合并四拍的对数概率梯度'],['grad =','按本局奖励加权，对整批取平均']],
  cmd:'python -m pip install numpy\npython sm_reinforce.py',
  observed:'在种子 7 下，四次全中的理论概率从 0.0625 变到 0.9678。每拍独立且左右对称，因此全中的概率是 sigmoid(w) 的四次方。',
  checks:['初始 w = 0，手算四拍全中的概率为 1/16。','运行 100 批后，全中概率超过 0.90。','将更新改成减号，解释为什么表现变差。'],
  debug:'w 始终为 0 时先打印 hit.sum()。如果它始终为零，核对 right 的布尔值和 x 的正负号，别拿 0 与 −1 直接比较。'
 },
 {
  title:'倒立摆',system:'PyTorch',file:'sm_pendulum.py',lesson:6,path:'source/ppo',
  task:'看 GAE 如何从后往前算，再看 PPO 如何比较新旧策略。0.025 秒走一步，偏角达到 0.5 rad 就重置。先检查终止掩码，再核对新旧密度是否针对同一个动作。',
  holes:[['delta =','计算 TD 残差，倒下时截断'],['carry =','把未来优势折回这一拍'],['ratio =','对新旧对数密度之差取指数'],['policy =','选择保守项，改成最小化的损失']],
  cmd:'python -m pip install torch\npython sm_pendulum.py',
  observed:'CPU、PyTorch 2.5.1、种子 7 的一次运行中，64 个固定初始角均匀分布在 ±0.25 rad 内，初始角速度为零。用策略均值评估，平均平衡时长从 26.06 步增到 200 步。这个测试只看直立附近的平衡，没测从下垂位置摆起。',
  checks:['倒下的那一拍，价值与优势都不会借用下一局。','40 轮结束后，平均至少保持 180 / 200 步。','更换种子重跑，记下第二次的平均步数。'],
  debug:'如果概率比一开始就远离 1，检查是否错误地用 tanh 后的力矩求原始高斯密度。只有传给摆的控制量需要压缩。'
 },
 {
  title:'AMP 奖励',system:'PyTorch',file:'ppo_amp_joint.py',lesson:7,path:'source/amp',
  task:'示范是 1 Hz 的正弦轨迹。拼出策略帧对，计算风格分与判别器输入梯度。用完全相同的种子跑两次，只改变风格权重。即使权重为零，代码也训练 D，方便对照它的打分。',
  holes:[['z =','把动作前后的两列特征拼为四列'],['style =','按最小二乘打分转成非负风格奖励'],['gradient, =','对示范输入求导，保留计算图']],
  cmd:'python -m pip install torch\npython ppo_amp_joint.py --style-weight 0 --seed 7\npython ppo_amp_joint.py --style-weight 0.3 --seed 7',
  observed:'在 CPU 上用 PyTorch 2.5.1 和种子 7 分别训练 160 轮。权重为 0 的一组，最后一轮 task 为 0.0000（保留四位小数）。权重为 0.3 的一组，task 为 0.8589，style 为 0.7511。两次训练采到了不同的动作，所以这里的结果和上面拖动滑杆得到的数值可能不同。判别器 D 即便总输出 0，风格分也有 0.75，判断动作像不像还得看轨迹。',
  checks:['每个策略帧对都是 4 列，顺序与示范一致。','列出两次运行最后三次打印的 task、style、D_expert 和 D_policy。','权重为 0 时，mixed = task。权重为 0.3 时，mixed ≈ 0.7 × task + 0.3 × style，允许 0.001 的舍入误差。'],
  debug:'若 D 恒给相同分数，先检查两种样本的单位和顺序，再检查 d_optimizer 是否持有 disc.parameters()。示范输入的梯度惩罚需要 create_graph=True。'
 },
 {
  title:'B93 回放',system:'CPU 回放',file:'sm_b93.py',lesson:11,
  task:'用 Ubuntu 或 WSL，先装好 Git 和 uv。下面的命令会把开源库克隆到新目录，安装 CPU 回放所需的依赖。把脚本保存到 supermimic 根目录，跑一次随库权重即可。',
  holes:[['root_cm =','逐帧计算根位置的欧氏距离，再求均方根和厘米值'],['joint_deg =','跳过根位置和四元数，求关节均方根误差并转为度']],
  setup:`git clone https://github.com/luckyeven/supermimic.git
cd supermimic
git switch --detach ${pinned}
uv venv --python 3.10 .venv-play
uv pip install --python .venv-play/bin/python -r requirements-play.txt`,
  cmd:'.venv-play/bin/python sm_b93.py',
  train:`uv sync --locked --no-dev &&
.venv/bin/python -c "import torch; assert torch.cuda.is_available()" &&
bash scripts/b93.sh resume --iterations 32 --envs 256`,
  after:`run="$(cat logs/B93-current.txt)"
if [ -n "$run" ] && [ "$run" = "$(cat logs/B93-checkpoint.txt)" ] &&
   [ "$(cat "logs/$run/exit-code.txt")" = 0 ]; then
    .venv-play/bin/python sm_b93.py "logs/$run"
else
    echo "本轮未正常结束或未写入存档，请先查看 train.log"
fi`,
  observed:'脚本逐段输出前行、三种起身和回旋踢的误差。根位置按三轴距离计算，关节误差在所有帧和关节上求均方根。first_alert_s 记录根高度偏差超过 25 cm 或竖直朝向余弦差超过 0.8 的最早时刻。None 表示没有触发这两项提示，仍需看回放。',
  checks:['记下基线的 step、hash 以及五段动作的误差。','若做了续训，核对两次的目录、步数和权重标识，用相同的五段动作复测。','若有两份权重，对比误差和首次超限时刻，再按用途挑选。'],
  debug:'若出现 Checkpoint source mismatch，回到第 12 课检查动作、模型与存档版本。若数值相同，检查两次打印的 hash 和 step。32 步用于验证流程，不能据此断言策略已经变好。'
 }
];
export function starter(project,full){
 let lines=full.split('\n');
 for(const [prefix,hint] of project.holes){
  const ids=lines.map((line,i)=>line.trimStart().startsWith(prefix)?i:-1).filter(i=>i!==-1);
  if(ids.length!==1)throw Error('练习行已变化 '+prefix);
  const i=ids[0];
  lines[i]=lines[i].match(/^\s*/)[0]+prefix+' ...  # TODO '+hint;
 }
 return lines.join('\n');
}
export function mount(root,{go,option,signal,setLesson}){
 const q=s=>root.querySelector(s);
 let persistent=true,cleanup=()=>{};
 const key='sm-capstone-'; // Keep notes and checks written by the previous page.
 function read(k){try{return localStorage.getItem(key+k)||''}catch{persistent=false;return ''}}
 function save(k,value){try{localStorage.setItem(key+k,value)}catch{persistent=false}status()}
 function status(){q('.cp-status').textContent=persistent?'笔记和勾选只保存在当前浏览器。':'浏览器无法保存，离开前请复制笔记。'}
 const mem=projects.map((p,i)=>({done:p.checks.map((_,j)=>!!read(i+'-'+j)),memo:read('notes'+i)}));
 root.innerHTML=`<div class="cp-tabs" role="group" aria-label="选择练习">${projects.map((p,i)=>`<button data-work="${i}"><span>0${i+1}</span> ${p.title}</button>`).join('')}</div><div class="cp-body"></div>`;
 signal.addEventListener('abort',()=>cleanup(),{once:true});
 function show(i){
  cleanup();
  const p=projects[i],state=mem[i],abort=new AbortController();
  setLesson?.(p.lesson,i+1);
  root.querySelectorAll('[data-work]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.work===i)));
  q('.cp-body').innerHTML=`<section class="card cp-main"></section>
  <aside class="card cp-side"><div class="cp-explain"></div>
   ${p.setup?'<a href="replay.html?clip=L01">看完整的前行动作 ↗</a>':'<button data-review>'+['看梯度怎么算','逐行读 PPO','逐行读 AMP'][i]+' →</button>'}
   <label class="cp-notes">随手记<textarea aria-label="实验笔记" placeholder="记下你观察到的变化…" rows="2"></textarea></label>
   <small class="cp-status st-note"></small>
  </aside>
  <details class="card cp-files">
   <summary>在本机复现 · ${p.system} <span>选做</span></summary>
   <p>${p.task}</p>
   ${p.setup?'<h3>准备回放环境</h3><pre tabindex="0" data-setup></pre>':''}
   <h3>${p.file}</h3><div class="st-actions"><div class="seg"><button data-example="1" disabled>完整脚本</button><button data-example="0" disabled>自己填空</button></div><button data-copy disabled>复制代码</button><a class="st-pill" data-save href="examples/${p.file}" download="${p.file}">保存完整脚本</a></div>
   <p class="st-note" data-tip></p><pre tabindex="0" aria-label="Python 练习代码"><code>正在载入脚本…</code></pre>
   <h3>在脚本目录运行</h3><pre tabindex="0" data-cmd></pre>
   <h3>${p.setup?'怎样读输出':'一次运行的结果'}</h3><p>${p.observed}</p>
   ${p.train?`<details class="cp-train"><summary>另做一次 GPU 续训和对比</summary>
    <p>按<a href="index.html#sm-7">第 11 课</a>准备好 CUDA 环境。在刚才的仓库里续训 32 步，只检查训练、保存和复测是否跑通。已有本地存档时，resume 会从最近保存的权重继续。</p>
    <pre tabindex="0" data-train></pre>
    <p>等脚本退出，再核对本次训练目录和保存目录。两者一致且退出码为 0 时，下面的命令才会比较随库权重和新存档。</p>
    <pre tabindex="0" data-after></pre></details>`:''}
   <details class="cp-checks"><summary>运行后核对</summary>${p.checks.map((task,j)=>`<label><input type="checkbox" data-task="${j}" ${state.done[j]?'checked':''}><span>${task}</span></label>`).join('')}</details>
   <details><summary>结果对不上，先查哪里？</summary><p>${p.debug}</p></details>
  </details>`;
  const stop=mountPractice(q('.cp-main'),i);
  const memo=q('textarea');memo.value=state.memo;memo.oninput=()=>{state.memo=memo.value;save('notes'+i,memo.value)};
  for(const el of root.querySelectorAll('[data-task]'))el.onchange=()=>{state.done[+el.dataset.task]=el.checked;save(i+'-'+el.dataset.task,el.checked?'1':'')};
  if(q('[data-review]'))q('[data-review]').onclick=()=>go(...p.path.split('/'));
  status();
  for(const name of ['cmd','setup','train','after'])if(p[name])q('[data-'+name+']').textContent=p[name];
  const files=q('.cp-files'),code=q('.cp-files pre code'),copy=q('[data-copy]'),link=q('[data-save]');
  let url,loading=false;
  cleanup=()=>{stop();abort.abort();if(url)URL.revokeObjectURL(url)};
  files.ontoggle=async()=>{
   if(!files.open||loading||abort.signal.aborted)return;
   loading=true;
   try{
    const res=await fetch('examples/'+p.file,{signal:abort.signal});if(!res.ok)throw Error(p.file);
    const full=await res.text();if(abort.signal.aborted)return;
    const parts=[starter(p,full),full];
    url=URL.createObjectURL(new Blob([parts[0]],{type:'text/plain;charset=utf-8'}));
    function tab(k){
     files.querySelectorAll('[data-example]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.example===k)));
     code.textContent=parts[k];copy.textContent='复制代码';
     link.textContent=k?'保存完整脚本':'保存填空版';link.href=k?'examples/'+p.file:url;
     q('[data-tip]').textContent=k?'保存为 '+p.file+'，按下方命令在本机运行。':'先补齐 '+p.holes.length+' 处带 TODO 的省略号，再运行。完整脚本可以随时对照。';
     const pre=code.parentElement;pre.scrollTop=pre.scrollLeft=0;
     if(!k){
      const line=parts[k].slice(0,parts[k].indexOf('# TODO')).split('\n').length;
      pre.scrollTop=Math.max(0,line-5)*parseFloat(getComputedStyle(pre).lineHeight);
     }
    }
    files.querySelectorAll('[data-example]').forEach(b=>{b.disabled=false;b.onclick=()=>tab(+b.dataset.example)});
    copy.disabled=false;
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(code.textContent);copy.textContent='已复制'}catch{const r=document.createRange();r.selectNodeContents(code);getSelection().removeAllRanges();getSelection().addRange(r);copy.textContent='已选中，请复制'}};
    tab(1);
   }catch{
    loading=false;
    if(!abort.signal.aborted)code.textContent='脚本未载入。可用上方链接保存完整脚本，或收起后重新展开。';
   }
  };
 }
 for(const b of root.querySelectorAll('[data-work]'))b.onclick=()=>show(+b.dataset.work);
 show(/^[1-4]$/.test(option)?Number(option)-1:0);
}
