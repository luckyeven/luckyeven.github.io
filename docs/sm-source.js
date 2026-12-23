const raw=String.raw;
const repo='https://github.com/luckyeven/supermimic/blob/d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0/';
const pages={
 ppo:['PPO','examples/sm_pendulum.py','倒立摆 · 两个观测，一个动作。这里用 32 个隐藏单元，把第 6 课的公式放进能在 CPU 上跑的训练循环。',2],
 amp:['PPO + AMP','examples/ppo_amp_joint.py','单关节 · 一对帧共 4 列。本例每个小批先做 PPO，再训判别器。第 7 课原论文先训判别器。两者都保留采集时的奖励。',3],
 b93:['SuperMimic','sm-snippets.json','玄盾 B93 · 点击行号，看这行计算了什么、谁会收到梯度。每段保留仓库行号，省略未展示的上下文。',4]
};
const wm='wm_learner',pol='policy_learner',opt='learner_utils';
// Inline source positions are checked against the teaching programs and pinned upstream revision.
export const tour={
 ppo:[
 ['收集动作',45,52,49,raw`a\sim\mathcal N(\mu_\theta(x),\sigma^2)`,'用旧策略在 64 个摆上各跑 48 步。old_lp 是采到的原始动作的对数密度，tanh 只在控制力矩时用。','no_grad 让 obs、a、old_lp、旧估值与奖励成为常量。此时没有优化器参与。'],
 ['倒推优势',53,61,58,raw`A_t=\delta_t+\gamma\lambda m_t A_{t+1}`,'倒下时 mask 为 0，不把下一局的价值算回来。仅仅采满 48 步时，tail 仍用末状态的价值。','先生成固定的 target = A + V，再标准化优势。改变优势的尺度不会重写 Critic 的目标。'],
 ['策略损失',63,69,67,raw`\rho=\exp(\log\pi_\theta-\log\pi_{old})`,'用新策略给同一个动作重新打分。clipped 是另一条候选分支，只保留两条中得分较低的一条。','ratio 连着 Actor 和 log_std，old_lp 不连。正优势且比值已超过 1.2 时，该样本的裁剪项对策略没有梯度。熵项仍可能有。'],
 ['价值与熵',69,71,71,raw`L=L_\pi+0.5L_V-0.005H`,'policy 让好动作更常出现，mse 让估值靠近目标，熵 H 避免探索过早缩小。','两张网不共享参数。价值项只对 Critic 求导。这个正态分布的熵只取决于 log_std。'],
 ['写回参数',71,75,73,raw`g=\nabla_{\theta,\phi,\ell}L`,'同一个 Adam 持有 Actor、Critic 和对数标准差。反传后把合并梯度范数限制在 1 附近，再交给优化器。','旧动作、优势、目标和旧密度都没有梯度。点最后一行，区分写入 .grad 和修改参数。']
 ],
 amp:[
 ['组成帧对',22,33,33,raw`z=[q_t/A,\dot q_t/(A\omega),q_{t+1}/A,\dot q_{t+1}/(A\omega)]`,'示范是振幅 0.35 rad 的正弦摆动。将连续两帧拼成 4 列。策略用同样单位、同样顺序。','示范数值是常量。后面为求输入梯度临时开启 requires_grad，也不会把示范交给优化器。'],
 ['采集风格分',53,64,62,raw`s=\max(0,1-(D(z)-1)^2/4)`,'打 0 分时 s 为 0.75。style_weight = 0.3 时，这项给总奖励贡献 0.225。','第 50 行进入 no_grad。D 的输出只用于记下奖励。即使本轮 D 更新，旧轨迹里的分数也保持不变。'],
 ['混合回报',65,75,71,raw`r=(1-\alpha)r_{task}+\alpha s`,'reward 已包含风格分。单关节持续摆动，每段采完不重置，最后一个状态用 Critic 补估。','从合成奖励得到的 advantage、targets 都是固定信号，D 不在下面的 PPO 计算图里。'],
 ['训练 PPO',81,89,87,raw`L=L_\pi+\tfrac12L_V-0.01H`,'策略分布、估值和探索尺度参与计算。ppo_optimizer 只持有这三组参数，D 有自己的优化器。','D 在上一次更新后可能仍留有旧 .grad，不能据此认为 PPO 给它传了新梯度。'],
 ['训练判别器',91,97,94,raw`L_D=\tfrac12(L_++L_-)+2\,\mathbb E\|\nabla_zD\|^2`,'示范和策略标签分别取 +1、−1。先对示范输入求一次导，再把梯度平方纳入判别器损失。这里的系数是单关节练习设置。','create_graph=True 保留这次求导的计算过程。反传能穿过梯度惩罚，d_optimizer 只更新 D。']
 ],
 b93:[
 ['展开七步',163,167,164,raw`\hat s_{k+1}=f_\psi(\hat s_k,a_k,c)`,'第一个状态来自仿真记录。输入窗口有 8 帧，从第 0 帧出发，把前 7 条记录动作依次喂进去。下一拍继续用预测状态。','动作已经存进经验池，Actor 不参与反传。七次调用共用同一套动力学权重。',wm],
 ['对齐真值',123,136,131,raw`L_{wm}=\frac{\sum_g n_g w_g\,\mathrm{MSE}_g}{\sum_g n_g}`,'丢掉日志第 0 帧，剩下的 7 帧正好与预测配对。各组按通道数 n 和权重 w 合并。','第 136 行将状态损失交给动力学优化器。第 101–105 行已经重新启用动力学参数求导。',wm],
 ['合并误差',181,191,190,raw`L=\frac{\sum_g n_g w_g\,\overline{e_g^2}}{\sum_g n_g}`,'例如一组有 3 列，另一组有 31 列。先算各组的平均平方误差，再乘各自列数和权重。分母是总列数。','这个标量保留了通往七次预测的全部梯度。损失分组只改变贡献的权重，不会将前几拍断开。',wm],
 ['冻结动力学',83,88,87,raw`\frac{\partial f_\psi(s,a)}{\partial a}\ \text{仍然参与反传}`,'轮到 Actor 更新。eval 调整模块行为，requires_grad_(False) 才是关闭这组参数的梯度。','假如预测是 2a，固定系数 2 后，对 a 的斜率仍是 2。若把整个预测包在 no_grad 中，这条路就断了。',pol],
 ['想象与分流',105,115,110,raw`R=\sum_{t=0}^{15}\gamma^t S_t r_t+\gamma^{16}S_{16}V_{16}`,'每一步重新用 Actor 生成指令。开启生存掩码时，S 是前面各步继续概率的乘积。','一条路将记录 detach 后交给 Critic。另一条路直接把 reward 加入 ret，保留到 Actor 的导数。',pol],
 ['末端价值',168,171,169,raw`B=\gamma^H\,p_{alive}\min(V(s_H),V_{max})`,'这段来自 ActorCriticPolicyLearner 对 _bootstrap 的覆盖。它补上 16 步以后还可能拿到的收益。','Critic 参数冻结。若估值未触及上限，价值仍能通过末状态影响 Actor。触及平坦区时，这条估值梯度会消失。',pol],
 ['Actor 更新',116,120,119,raw`L_\pi=\mathrm{mean}(-R+L_{aux})`,'最小化负回报。这里没有 PPO 的旧策略概率比。辅助项由策略实现决定。','传入的是 actor_params 和 actor_optimizers。只有这组参数在这一次调用里被改写。',pol],
 ['拟合 Critic',176,198,194,raw`L_V=\mathrm{mean}[(G^\lambda-V_\phi)^2]`,'先用无梯度的旧估值算目标，重新允许 Critic 参数求导。将数据分成 4 个小批，循环 5 轮。','20 次更新都使用固定目标。第 110 行留下的副本与策略计算图断开，梯度到不了 Actor。',pol],
 ['优化器内部',47,57,49,raw`g=\nabla L,\qquad \theta' = \operatorname{step}(\theta,g)`,'这是三套网络复用的函数。调用方传哪组优化器，就改哪组参数。第 12–36 行按层分配 Adam 与 Muon。','先清旧梯度，再反传，根据调用参数决定是否按范数和分量裁剪，最后逐个调用 step。',opt]
 ]
};
const hints=[
 [/zero_grad/,'清除本优化器所管参数的旧梯度。set_to_none=True 时，未收到新梯度的参数可保持 .grad 为 None。'],
 [/\.backward\(/,'沿当前损失的计算图反向累加梯度，写入参与求导的叶子参数 .grad。这一行完成后权重仍是原值。'],
 [/(opt|optimizer)\.step\(/,'优化器读取自己管理的参数及其 .grad，结合学习率和内部状态改写权重。对 .grad 为 None 的参数跳过本次更新。'],
 [/clip_grad_norm_/,'若这组梯度的整体范数超限，按同一个比例缩小。改变的是梯度，权重还没变。'],
 [/clip_grad_value_/,'启用时，再逐元素限制梯度幅值。这个操作发生在按范数缩放之后。'],
 [/\.detach\(/,'分离的是供 Critic 拟合的记录。下一行 ret 使用原来的 reward，故 Actor 仍能获得梯度。'],
 [/\.eval\(/,'eval() 切换模块的运行模式，本身不会阻断求导。'],
 [/\.requires_grad_\(False/,'冻结模块参数。若输入来自 Actor，输出仍然依赖输入，仍可继续反传。'],
 [/torch.no_grad/,'本段计算只要数值，不记录反向传播需要的运算。'],
 [/create_graph=True/,'对示范输入求导，并为这个导数保留计算图，否则惩罚项不能继续对判别器权重求导。'],
 [/ratio.*exp\(/,'同一个动作的新旧对数密度相减，再取指数。策略没有变时，这个比值为 1。'],
 [/clamp\(0.8/,'先产生一份限制在 0.8 到 1.2 之间的候选比值，保留原始比值供 minimum 比较。'],
 [/\.minimum\(/,'根据优势符号选择更保守的那一项。正优势和负优势的平台分别落在区间的两侧。'],
 [/\.sample\(/,'先采样原始动作，更新时把它视作已发生的事实，不沿采样过程反传。'],
 [/mask\[t\]/,'倒下后 mask 为零，切断上一局与重置后状态之间的联系。'],
 [/\.perm|randperm/,'重排采样索引。按照相同索引提取观测、动作和目标，避免打乱配对。'],
 [/^\s*loss_state =/,'分组均方误差乘各组通道数再合并，避免把很小的一组和很大的一组当作同样多的通道。']
];
const dictionary={
 group_mse:['均方误差','每组在批次、时间与通道上取平方误差的均值。'],weights:['w','组权重按误差尺度设定，并非神经网络中的可训练权重。'],widths:['n','每组包含的通道数，合计 74。'],obs:['o','决策时的观测。单关节示例中包含归一化的位置、速度和相位的正余弦。'],mask:['m','若摆倒下则是 0，其余时刻为 1。'],gamma:['γ','折算未来奖励的折扣因子。'],lam:['λ','控制 GAE 向后累计多远。'],delta:['δ','眼前的奖励加折扣后的下一拍估值，减去原先的估值。'],carry:['Â','反向循环里当前时刻的优势，下一轮循环会用它修正前一拍。'],gradient:['∇D','判别分数对示范帧对的输入梯度。'],critic:['V','输入状态，输出对未来收益的估计。'],actor:['μ','本页的高斯策略用网络输出动作均值。'],policy:['Lπ','倒立摆例子中最小化的策略损失。单关节代码中 policy 则是高斯分布对象。'],style_weight:['α','风格奖励在混合分数中的比例。'],alive:['S','到窗口末端仍然存活的权重。'],aux_loss:['Laux','策略附加的训练项。纯运动跟踪配置下可以是零。'],optimizer:['step','当前循环选中的优化器，持有一部分可训练参数。'],

 old_lp:['log π旧','采样时动作的对数密度，更新各轮中保持不变。'],ratio:['ρ','同一观测下，原始动作的新密度除以旧密度。'],adv:['Â','用来给动作增减概率的标准化优势。'],advantage:['Â','同一批样本的相对表现。'],reward:['r','这一步拿到的奖励，PPO 和想象训练中的求导路径不同。'],target:['G','Critic 要拟合的固定回报。'],returns:['Gλ','由价值与多步奖励合成的回报目标。'],style:['s','把判别器输出映射成的非负风格分。'],expert_d:['D₊','判别器在示范帧对上的分数。'],policy_d:['D₋','判别器在策略帧对上的分数。'],term_prob:['p','该步终止概率，继续概率为 1−p。'],survival:['S','到当前时刻仍能继续的概率权重。'],ret:['R','从起点累加的想象回报。'],actions:['a','动力学训练时来自日志，策略训练时由 Actor 生成。'],loss_state:['Lwm','预测与仿真记录的加权误差。'],loss:['L','要最小化的标量。'],log_std:['ℓ','正态分布标准差的自然对数。'],pred_rep_states:['ŝ','连续预测得到的状态序列。'],value:['V','从当前状态出发的回报估计。']
};
export function mount(root,{signal,go,option,setLesson}){
 let key=Object.hasOwn(pages,option)?option:'b93',step=0,rev=0;
 root.innerHTML=`<div class="st-actions"><div class="seg">${Object.entries(pages).map(([k,p])=>`<button data-program="${k}">${p[0]}</button>`).join('')}</div><button data-link>打开网络图</button></div><p class="st-note sc-intro"></p><div class="sc-grid"><nav class="sc-steps card" aria-label="算法流程"></nav><div class="card sc-code"><b></b><div class="sc-lines"></div><a></a></div><section class="card sc-side"><h2></h2><div class="sc-tex"></div><p></p><div class="sc-hint" aria-live="polite"></div><div class="sc-vars"></div><div class="sc-def"></div><h3>谁拿到梯度？</h3><p class="sc-path"></p></section></div><div class="sc-foot st-actions"><button data-before>← 上一步</button><button data-after class="primary">下一步 →</button></div>`;
 const q=s=>root.querySelector(s);
 async function load(){
  const id=++rev,page=pages[key];step=0;
  setLesson?.(({ppo:6,amp:7,b93:10})[key],key);
  for(const b of root.querySelectorAll('[data-program]'))b.setAttribute('aria-pressed',String(b.dataset.program===key));
  q('.sc-intro').textContent=page[2];
  if(key==='b93')q('.sc-intro').insertAdjacentHTML('beforeend',' © 2026 The SuperMimic Authors · <a href="'+repo+'LICENSE">Apache 2.0</a>');
  q('.sc-grid').hidden=q('.sc-foot').hidden=true;
  try{
   const res=await fetch(page[1],{signal});if(!res.ok)throw Error('source');
   const data=key==='b93'?await res.json():(await res.text()).split('\n');
   if(id!==rev||signal.aborted)return;
   q('.sc-grid').hidden=q('.sc-foot').hidden=false;
   const stages=tour[key];
   function draw(){
    const [title,a,b,focus,tex,info,grad,file]=stages[step],isB=!!file;
    for(const btn of q('.sc-steps').children)btn.setAttribute('aria-pressed',String(+btn.dataset.stage===step));
    q('.sc-side h2').textContent=title;
    q('.sc-side p').textContent=info;q('.sc-path').textContent=grad;
    if(isB)setLesson?.(file===wm?9:10);
    q('.sc-code b').textContent=(isB?file+'.py':page[1].split('/')[1])+' · L'+a+'–'+b;
    const link=q('.sc-code a');
    link.href=isB?repo+'src/supermimic/learners/'+file+'.py#L'+a+'-L'+b:page[1];
    link.textContent=isB?'玄盾源码 · d7666ed ↗':'打开完整教学脚本 ↗';
    link.target='_blank';link.rel='noopener';
    if(window.katex)window.katex.render(tex,q('.sc-tex'),{throwOnError:false,displayMode:true});else q('.sc-tex').textContent=tex;
    q('.sc-lines').replaceChildren();
    for(let i=a;i<=b;i++){
     const line=isB?data[file][i]:data[i-1];if(!line?.trim())continue;
     const btn=document.createElement('button'),code=document.createElement('code');
     btn.dataset.line=i;code.textContent=line;btn.append(code);
     btn.onclick=()=>{
      for(const el of q('.sc-lines').children)el.setAttribute('aria-pressed',String(btn===el));
      const hint=hints.find(([re])=>re.test(line))?.[1];
      q('.sc-hint').textContent='L'+i+' · '+(hint||grad);
      q('.sc-path').parentElement.querySelector('h3').hidden=q('.sc-path').hidden=!hint;
      const vars=[...new Set(line.match(/[a-zA-Z_]+/g))].filter(k=>Object.hasOwn(dictionary,k));
      q('.sc-vars').replaceChildren();q('.sc-def').textContent='';
      for(const name of vars){
       const tag=document.createElement('button');tag.textContent=name+' → '+dictionary[name][0];tag.onclick=()=>q('.sc-def').textContent=dictionary[name][1];q('.sc-vars').append(tag);
      }
     };
     q('.sc-lines').append(btn);
    }
    const current=q('[data-line="'+focus+'"]'),box=q('.sc-lines');
    current.click();
    box.scrollTop+=current.getBoundingClientRect().top-box.getBoundingClientRect().top-(box.clientHeight-current.offsetHeight)/2;
    q('[data-before]').disabled=!step;
    q('[data-after]').textContent=step===stages.length-1?'做对应项目 →':'下一步 →';
   }
   q('.sc-steps').innerHTML=stages.map(([title],i)=>`<button data-stage="${i}">${i+1}　${title}</button>`).join('');
   for(const el of q('.sc-steps').children)el.onclick=()=>{step=+el.dataset.stage;draw()};
   q('[data-before]').onclick=()=>{step--;draw()};
   q('[data-after]').onclick=()=>{if(step===stages.length-1)go('projects',page[3]);else{step++;draw()}};
   draw();
  }catch(e){if(signal.aborted||id!==rev)return;q('.sc-intro').textContent='源码载入失败，点击上方算法名称重试。';console.error(e)}
 }
 for(const b of root.querySelectorAll('[data-program]'))b.onclick=()=>{key=b.dataset.program;load()};
 q('[data-link]').onclick=()=>go('graph',key);
 return load();
}
