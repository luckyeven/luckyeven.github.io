const pinned='d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0';
export const projects=[
 {
  title:'四拍落脚',system:'NumPy',file:'sm_reinforce.py',lesson:4,path:'neural',
  ask:'连续四次踩中才给 1 分。只靠最后一次反馈，怎么让机器人在看到向右的提示时，更愿意迈右脚？',
  task:'写出每局 log 概率对 w 的导数。每拍的导数等于「实际是否选右 − 选右概率」乘提示方向。四拍相加，再乘这一局的得分，最后对 128 局取均值。',
  holes:[['score =','合并四拍的对数概率梯度'],['grad =','按本局奖励加权，对整批取平均']],
  cmd:'python -m pip install numpy\npython sm_reinforce.py',
  observed:'在种子 7 下，四次全中的理论概率从 0.0625 变到 0.9678。每拍独立且左右对称，因此全中的概率是 sigmoid(w) 的四次方。',
  checks:['初始 w = 0，手算四拍全中的概率为 1/16。','运行 100 批后，全中概率超过 0.90。','将更新改成减号，解释为什么表现变差。'],
  debug:'w 始终为 0 时先打印 hit.sum()。如果它始终为零，核对 right 的布尔值和 x 的正负号，别拿 0 与 −1 直接比较。'
 },
 {
  title:'稳住倒立摆',system:'PyTorch',file:'sm_pendulum.py',lesson:6,path:'source/ppo',
  ask:'给铰接倒立摆一个向左的初始偏角。Actor 只看到角度和角速度，能让摆保持直立 5 秒吗？',
  task:'补齐 GAE 递推和 PPO 的负裁剪目标。0.025 秒走一步，偏角达到 0.5 rad 就重置。先检查终止掩码，再核对新旧密度是否针对同一个动作。',
  holes:[['delta =','计算 TD 残差，倒下时截断'],['carry =','把未来优势折回这一拍'],['ratio =','对新旧对数密度之差取指数'],['policy =','选择保守项，改成最小化的损失']],
  cmd:'python -m pip install torch\npython sm_pendulum.py',
  observed:'CPU、PyTorch 2.5.1、种子 7 的一次运行中，64 个固定初始角均匀分布在 ±0.25 rad 内，初始角速度为零。用策略均值评估，平均平衡时长从 26.06 步增到 200 步。这个测试只看直立附近的平衡，没测从下垂位置摆起。',
  checks:['倒下的那一拍，价值与优势都不会借用下一局。','40 轮结束后，平均至少保持 180 / 200 步。','更换种子重跑，记下第二次的平均步数。'],
  debug:'如果概率比一开始就远离 1，检查是否错误地用 tanh 后的力矩求原始高斯密度。只有传给摆的控制量需要压缩。'
 },
 {
  title:'给 PPO 加上 AMP',system:'PyTorch',file:'ppo_amp_joint.py',lesson:7,path:'source/amp',
  ask:'任务奖励只看关节角度。给判别器看两帧角度和角速度，策略会怎样调整自己的摆动？',
  task:'示范是 1 Hz 的正弦轨迹。拼出策略帧对，计算风格分与判别器输入梯度。用完全相同的种子跑两次，只改变风格权重。即使权重为零，代码也训练 D，方便对照它的打分。',
  holes:[['z =','把动作前后的两列特征拼为四列'],['style =','按最小二乘打分转成非负风格奖励'],['gradient, =','对示范输入求导，保留计算图']],
  cmd:'python -m pip install torch\npython ppo_amp_joint.py --style-weight 0 --seed 7\npython ppo_amp_joint.py --style-weight 0.3 --seed 7',
  observed:'同一种子下用 CPU 和 PyTorch 2.5.1 实测。风格权重为 0 时，第 160 轮的 task 只有 0.0000（四位小数）。权重调到 0.3 后，第 10 轮 task 一度接近 0，第 160 轮回到 0.8589，style 为 0.7511。D 输出接近 0 时风格分就接近 0.75，单凭这个分数无法确认动作已经像示范。换一组种子再试，比较两组趋势是否重复。',
  checks:['每个策略帧对都是 4 列，顺序与示范一致。','列出两次运行最后三次打印的 task、style、D_expert 和 D_policy。','第 160 轮的混合奖励等于 0.7 × task + 0.3 × style，允许 0.001 舍入误差。'],
  debug:'若 D 恒给相同分数，先检查两种样本的单位和顺序，再检查 d_optimizer 是否持有 disc.parameters()。示范输入的梯度惩罚需要 create_graph=True。'
 },
 {
  title:'复测玄盾 B93',system:'CUDA 训练 · CPU 回放',file:'sm_b93.py',lesson:11,path:'iteration',
  ask:'新存档在行走上更准，起身却更容易失衡，你会留下哪一个？',
  task:'按第 11 课准备 Ubuntu 或 WSL 环境。把脚本放到新克隆的仓库根目录，先单独回放基线。训练 32 步检查流程，确认存档后再复测。若要延长训练，保留这次的目录和步数。已有本地存档时 resume 会读取最近保存的训练。',
  holes:[['root_cm =','逐帧计算根位置的欧氏距离，再求均方根和厘米值'],['joint_deg =','跳过根位置和四元数，求关节均方根误差并转为度']],
  cmd:`git clone https://github.com/luckyeven/supermimic.git
cd supermimic
git switch --detach ${pinned}
uv venv --python 3.10 .venv-play
uv pip install --python .venv-play/bin/python -r requirements-play.txt
# 将下方 sm_b93.py 保存到当前目录
.venv-play/bin/python sm_b93.py
uv sync --locked --no-dev
.venv/bin/python -c "import torch; assert torch.cuda.is_available()"
bash scripts/b93.sh resume --iterations 32 --envs 256`,
  after:`# 等待训练完成，核对第 11 课中的日志和保存步数
run="logs/$(cat logs/B93-checkpoint.txt)"
.venv-play/bin/python sm_b93.py "$run"`,
  observed:'脚本比较五段动作。根位置按三轴距离计算，关节误差在所有帧和关节上求均方根。first_alert_s 记录根高度偏差超过 25 cm 或竖直朝向余弦差超过 0.8 的最早时刻。None 表示没有触发这两项提示，仍需看回放。',
  checks:['记录两个目录、步数和权重标识。若步数没变，先检查训练是否写入。','两份权重都在相同的行走、三段起身和回旋踢上复测。','列出每段动作的误差和首次超限时刻，按用途解释自己的取舍。'],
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
 let n=/^[1-4]$/.test(option)?Number(option)-1:0,id=0;
 const q=s=>root.querySelector(s);
 const mem={};let persistent=true;
 function read(key){try{return localStorage.getItem('sm-capstone-'+key)||''}catch{persistent=false;return ''}}
 function save(key,value){try{localStorage.setItem('sm-capstone-'+key,value)}catch{persistent=false}}
 function refresh(){
  root.querySelectorAll('[data-work]').forEach((el,i)=>el.querySelector('small').textContent=mem[i].done.filter(Boolean).length+' / 3');
  q('.cp-status').textContent=persistent?'勾选和笔记保存在本机浏览器。':'当前浏览器无法保存，离开前请复制笔记。';
 }
 projects.forEach((p,i)=>mem[i]={done:p.checks.map((_,j)=>!!read(i+'-'+j)),memo:read('notes'+i)});
 root.innerHTML=`<div class="cp-tabs">${projects.map((p,i)=>`<button data-work="${i}"><span>0${i+1}</span> ${p.title} <small></small></button>`).join('')}</div><div class="cp-body"></div>`;
 async function show(i){
  n=i;const p=projects[i],version=++id;
  setLesson?.(p.lesson,i+1);
  root.querySelectorAll('[data-work]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.work===n)));
  q('.cp-body').innerHTML=`<section class="card cp-main"><span class="st-note">${p.system}</span><h2>${p.ask}</h2><p>${p.task}</p>
   <div class="cp-files"><div class="st-actions"><div class="seg"><button data-example="0" aria-pressed="true">起始代码</button><button data-example="1" aria-pressed="false">参考实现</button></div><button data-copy disabled>复制</button><a class="st-pill" href="examples/${p.file}" download>保存完整脚本</a></div>
   <p class="st-note">在本机保存为 <code>${p.file}</code>。起始代码中的 ... 需要补齐。网页不执行 Python。</p>
   <pre tabindex="0" aria-label="项目代码"><code>正在载入脚本…</code></pre></div>
   <h3>${p.after?'在新目录开始训练':'在脚本目录中运行'}</h3><pre tabindex="0">${p.cmd}</pre>
   ${p.after?`<h3>确认保存后，另行运行复测</h3><pre tabindex="0">${p.after}</pre>`:''}
   <button data-review>查看${i===0?'梯度实验':i===3?'训练回放':'源码与公式'} →</button>
  </section>
  <aside class="card cp-side"><h2>验收记录</h2>${p.checks.map((task,j)=>`<label><input type="checkbox" data-task="${j}" ${mem[n].done[j]?'checked':''}><span>${task}</span></label>`).join('')}
   <textarea aria-label="实验笔记" placeholder="参数、实际输出、下次只改哪一项…" rows="4"></textarea>
   <small class="cp-status st-note"></small>
   <h3>${i===3?'指标说明':'复算对照'}</h3><p>${p.observed}</p>
   <details><summary>结果对不上时先查哪里？</summary><p>${p.debug}</p></details>
  </aside>`;
  const memo=q('textarea');memo.value=mem[n].memo;memo.oninput=()=>{mem[n].memo=memo.value;save('notes'+n,memo.value);refresh()};
  for(const el of root.querySelectorAll('[data-task]'))el.onchange=()=>{mem[n].done[+el.dataset.task]=el.checked;save(n+'-'+el.dataset.task,el.checked?'1':'');refresh()};
  q('[data-review]').onclick=()=>go(...p.path.split('/'));refresh();
  try{
   const res=await fetch('examples/'+p.file,{signal});if(!res.ok)throw Error(p.file);
   const full=await res.text(),parts=[starter(p,full),full];if(version!==id||signal.aborted)return;
   const code=q('.cp-files pre code'),copy=q('[data-copy]');copy.disabled=false;
   function tab(k){
    root.querySelectorAll('[data-example]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.example===k)));
    copy.textContent='复制';code.textContent=parts[k];
    const pre=code.parentElement;pre.scrollTop=0;
    if(!k){
      const line=parts[k].slice(0,parts[k].indexOf('# TODO')).split('\n').length;
      pre.scrollTop=Math.max(0,line-5)*parseFloat(getComputedStyle(pre).lineHeight);
    }
   }
   root.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>tab(+b.dataset.example));
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(code.textContent);copy.textContent='已复制'}catch{const r=document.createRange();r.selectNodeContents(code);getSelection().removeAllRanges();getSelection().addRange(r);copy.textContent='已选中，请复制'}};
   tab(0);
  }catch(e){if(!signal.aborted&&version===id)q('.cp-files pre code').textContent='无法显示练习，请打开上方完整脚本。'}
 }
 for(const b of root.querySelectorAll('[data-work]'))b.onclick=()=>show(+b.dataset.work);
 return show(n);
}
