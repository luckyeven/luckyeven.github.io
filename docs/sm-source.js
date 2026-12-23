const raw=String.raw;
const repo='https://github.com/luckyeven/supermimic/blob/d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0/';
const pages={
 ppo:['PPO','examples/sm_pendulum.py','倒立摆 · 2 维观测、1 维动作。示例使用 32 个隐藏单元，在 CPU 上实现第 6 课的训练循环。',2],
 amp:['PPO + AMP','examples/ppo_amp_joint.py','单关节 · 一对帧共 4 列。本例的每个小批先执行 PPO 更新，再训练判别器。第 7 课介绍的原论文先训练判别器。两种顺序都保留采集时的奖励。',3],
 b93:['SuperMimic','sm-snippets.json','玄盾 B93 · 选择行号，查阅对应的运算和梯度路径。各段摘自训练仓库，行号与原文件一致。',4]
};
const wm='wm_learner',pol='policy_learner',opt='learner_utils';
// Inline source positions are checked against the teaching programs and pinned upstream revision.
export const tour={
 ppo:[
 ['收集动作',45,52,49,raw`a\sim\mathcal N(\mu_\theta(x),\sigma^2)`,'采用旧策略，在 64 个倒立摆环境中各采集 48 步。old_lp 表示原始动作的对数密度，tanh 仅用于限制控制力矩。','no_grad 让 obs、a、old_lp、旧估值与奖励成为常量。此时没有优化器参与。'],
 ['倒推优势',53,61,58,raw`A_t=\delta_t+\gamma\lambda m_t A_{t+1}`,'摆杆越界时 mask 为 0，价值目标不含下一回合的估值。若采满 48 步时回合仍未结束，tail 使用末状态的估值。','先生成固定的 target = A + V，再标准化优势。改变优势的尺度不会重写 Critic 的目标。'],
 ['策略损失',63,69,67,raw`\rho=\exp(\log\pi_\theta-\log\pi_{old})`,'对同一采样动作重新计算概率密度。将原始概率比和裁剪后的概率比分别乘以优势，取二者的较小值。','ratio 对 Actor 参数和 log_std 可导，old_lp 保持固定。正优势样本的概率比超过 1.2 时，该样本的裁剪目标对策略的梯度为零。熵项仍可提供梯度。'],
 ['价值与熵',69,71,71,raw`L=L_\pi+0.5L_V-0.005H`,'策略损失 policy 按优势调整动作密度，均方误差 mse 衡量估值与目标的偏差，熵 H 鼓励策略保持探索。','Actor 与 Critic 的参数相互独立。价值项只对 Critic 求导。这个正态分布的熵只取决于 log_std。'],
 ['写回参数',71,75,73,raw`g=\nabla_{\theta,\phi,\ell}L`,'同一个 Adam 持有 Actor、Critic 和对数标准差。反向传播后，将合并梯度的范数限制在 1 以内，再由优化器更新参数。','旧动作、优势、目标和旧密度都没有梯度。区分 backward 写入 .grad 与 step 更新参数这两个操作。']
 ],
 amp:[
 ['组成帧对',22,33,33,raw`z=[q_t/A,\dot q_t/(A\omega),q_{t+1}/A,\dot q_{t+1}/(A\omega)]`,'示范是振幅 0.35 rad 的正弦摆动。将连续两帧拼成 4 列。策略用同样单位、同样顺序。','示范数值是常量。后续临时开启 requires_grad 以计算输入梯度，示范样本不参与参数更新。'],
 ['采集风格分',53,64,62,raw`s=\max(0,1-(D(z)-1)^2/4)`,'当 D(z) = 0 时，s = 0.75。style_weight = 0.3 时，这项给总奖励贡献 0.225。','第 50 行进入 no_grad。采集时 D 的输出用于计算奖励。更新 D 后，已保存的轨迹奖励保持不变。'],
 ['混合回报',65,75,71,raw`r=(1-\alpha)r_{task}+\alpha s`,'reward 已包含风格分。单关节持续摆动，采样段之间不重置。Critic 提供末状态估值。','从合成奖励得到的 advantage、targets 都是固定信号，D 不在下面的 PPO 计算图里。'],
 ['训练 PPO',81,89,87,raw`L=L_\pi+\tfrac12L_V-0.01H`,'策略分布、估值和探索尺度参与计算。ppo_optimizer 只持有这三组参数，D 有自己的优化器。','D 的 .grad 可能保留上一次判别器更新的梯度，PPO 损失不向 D 传播梯度。'],
 ['训练判别器',91,97,94,raw`L_D=\tfrac12(L_++L_-)+2\,\mathbb E\|\nabla_zD\|^2`,'示范和策略标签分别取 +1、−1。先对示范输入求一次导，再把梯度平方纳入判别器损失。这里的系数是单关节练习设置。','create_graph=True 保留这次求导的计算过程。反传能穿过梯度惩罚，d_optimizer 只更新 D。']
 ],
 b93:[
 ['展开七步',163,167,164,raw`\hat s_{k+1}=f_\psi(\hat s_k,a_k,c)`,'输入窗口包含 8 帧，代码从 0 开始编号。以第 0 帧的仿真状态为起点，依次输入前 7 帧的记录动作。每步预测为下一步提供状态。','动作已经存进经验池，Actor 不参与反传。七次调用共用同一套动力学权重。',wm],
 ['对齐真值',123,136,131,raw`L_{wm}=\frac{\sum_g n_g w_g\,\mathrm{MSE}_g}{\sum_g n_g}`,'用于对照的仿真状态取自第 1 至 7 帧，分别与 7 次预测配对。各组按通道数 n 和权重 w 合并。','第 136 行将状态损失交给动力学优化器。第 101–105 行已经重新启用动力学参数求导。',wm],
 ['合并误差',181,191,190,raw`L=\frac{\sum_g n_g w_g\,\overline{e_g^2}}{\sum_g n_g}`,'例如一组有 3 列，另一组有 31 列。先算各组的平均平方误差，再乘各自列数和权重。分母是总列数。','标量损失保留全部七次预测的计算图。分组加权改变各组的梯度贡献，各时刻的计算依赖保持不变。',wm],
 ['冻结动力学',83,88,87,raw`\frac{\partial f_\psi(s,a)}{\partial a}\ \text{仍然参与反传}`,'更新 Actor 时，eval 将模块切换到评估模式，requires_grad_(False) 关闭对该组参数的求导。','设预测值为 2a。系数 2 固定时，预测值对 a 的导数仍为 2。若在 no_grad 内执行整个预测，自动求导将无法沿此路径返回动作。',pol],
 ['想象与分流',105,115,110,raw`R=\sum_{t=0}^{15}\gamma^t S_t r_t+\gamma^{16}S_{16}V_{16}`,'每一步重新用 Actor 生成指令。开启生存掩码时，S 是前面各步继续概率的乘积。','Critic 的训练记录通过 detach 分离。策略回报 ret 直接累加原始 reward 的加权值，保留对 Actor 的梯度。',pol],
 ['末端价值',168,171,169,raw`B=\gamma^H\,p_{alive}\min(V(s_H),V_{max})`,'ActorCriticPolicyLearner 在 _bootstrap 中估计第 16 步以后的回报，按折扣与存活权重加权。','Critic 参数冻结。若估值未触及上限，价值仍能通过末状态影响 Actor。触及平坦区时，这条估值梯度会消失。',pol],
 ['Actor 更新',116,120,119,raw`L_\pi=\mathrm{mean}(-R+L_{aux})`,'最小化负回报。这里没有 PPO 的旧策略概率比。辅助项由策略实现决定。','传入的是 actor_params 和 actor_optimizers。只有这组参数在这一次调用里被改写。',pol],
 ['拟合 Critic',176,198,194,raw`L_V=\mathrm{mean}[(G^\lambda-V_\phi)^2]`,'先用无梯度的旧估值算目标，重新允许 Critic 参数求导。将数据分成 4 个小批，循环 5 轮。','20 次更新都使用固定目标。第 110 行留下的副本与策略计算图断开，梯度到不了 Actor。',pol],
 ['优化器内部',47,57,49,raw`g=\nabla L,\qquad \theta' = \operatorname{step}(\theta,g)`,'三个网络共用该函数。参数的更新范围由调用时传入的优化器组决定。第 12–36 行按层分配 Adam 与 Muon。','先清旧梯度，再反传，根据调用参数决定是否按范数和分量裁剪，最后逐个调用 step。',opt]
 ]
};
const hints=[
 [/zero_grad/,'清除该优化器所管理参数的旧梯度。set_to_none=True 时，未收到新梯度的参数可保持 .grad 为 None。'],
 [/\.backward\(/,'沿当前损失的计算图反向累加梯度，写入参与求导的叶子参数 .grad。这一行完成后权重仍是原值。'],
 [/(opt|optimizer)\.step\(/,'优化器读取自己管理的参数及其 .grad，结合学习率和内部状态改写权重。对 .grad 为 None 的参数跳过本次更新。'],
 [/clip_grad_norm_/,'当梯度总范数超过上限时，按同一比例缩小各分量。该操作不改变参数值。'],
 [/clip_grad_value_/,'启用时，再逐元素限制梯度幅值。这个操作发生在按范数缩放之后。'],
 [/\.detach\(/,'分离的是供 Critic 拟合的记录。下一行 ret 使用原来的 reward，故 Actor 仍能获得梯度。'],
 [/\.eval\(/,'eval() 切换模块的运行模式，本身不会阻断求导。'],
 [/\.requires_grad_\(False/,'冻结模块参数。若输入来自 Actor，输出仍然依赖输入，仍可继续反传。'],
 [/torch.no_grad/,'此段计算仅保留数值，不构建反向传播所需的计算图。'],
 [/create_graph=True/,'对示范输入求导，并为这个导数保留计算图，否则惩罚项不能继续对判别器权重求导。'],
 [/ratio.*exp\(/,'同一个动作的新旧对数密度相减，再取指数。策略没有变时，这个比值为 1。'],
 [/clamp\(0.8/,'先产生一份限制在 0.8 到 1.2 之间的候选比值，保留原始比值供 minimum 比较。'],
 [/\.minimum\(/,'根据优势符号选择更保守的那一项。正优势和负优势的平台分别落在区间的两侧。'],
 [/\.sample\(/,'采样得到的原始动作在更新时视为常量，梯度不经过采样过程。'],
 [/mask\[t\]/,'倒下后 mask 为零，切断上一局与重置后状态之间的联系。'],
 [/\.perm|randperm/,'重排采样索引。按照相同索引提取观测、动作和目标，避免打乱配对。'],
 [/^\s*loss_state =/,'各组均方误差先乘以组权重和通道数，求和后除以总通道数。']
];
const dictionary={
 group_mse:['均方误差','每组在批次、时间与通道上取平方误差的均值。'],weights:['w','组权重按误差尺度设定，并非神经网络中的可训练权重。'],widths:['n','每组包含的通道数，合计 74。'],obs:['o','决策时的观测。单关节示例中包含归一化的位置、速度和相位的正余弦。'],mask:['m','若摆倒下则是 0，其余时刻为 1。'],gamma:['γ','折算未来奖励的折扣因子。'],lam:['λ','控制后续时间差分残差对当前优势的贡献。'],delta:['δ','当前奖励加上折扣后的下一步估值，再减去当前估值。终止时省略下一步估值。'],carry:['Â','逆序递推中的当前优势，用于计算前一时刻的优势。'],gradient:['∇D','判别分数对示范帧对的输入梯度。'],critic:['V','输入状态，输出对未来收益的估计。'],actor:['μ','本页的高斯策略用网络输出动作均值。'],policy:['Lπ','倒立摆例子中最小化的策略损失。单关节代码中 policy 则是高斯分布对象。'],style_weight:['α','风格奖励在混合分数中的比例。'],alive:['S','到窗口末端仍然存活的权重。'],aux_loss:['Laux','策略附加的训练项。纯运动跟踪配置下可以是零。'],optimizer:['step','当前循环选中的优化器，持有一部分可训练参数。'],

 old_lp:['log π旧','采样时动作的对数密度，更新各轮中保持不变。'],ratio:['ρ','同一观测下，原始动作的新密度除以旧密度。'],adv:['Â','标准化后的优势，用于调整动作的概率密度。'],advantage:['Â','同一批样本的相对表现。'],reward:['r','当前步的奖励，PPO 和想象训练中的求导路径不同。'],target:['G','Critic 要拟合的固定回报。'],returns:['Gλ','由价值与多步奖励合成的回报目标。'],style:['s','把判别器输出映射成的非负风格分。'],expert_d:['D₊','判别器在示范帧对上的分数。'],policy_d:['D₋','判别器在策略帧对上的分数。'],term_prob:['p','该步终止概率，继续概率为 1−p。'],survival:['S','到当前时刻仍能继续的概率权重。'],ret:['R','从起点累加的想象回报。'],actions:['a','动力学训练时来自日志，策略训练时由 Actor 生成。'],loss_state:['Lwm','预测与仿真记录的加权误差。'],loss:['L','要最小化的标量。'],log_std:['ℓ','正态分布标准差的自然对数。'],pred_rep_states:['ŝ','连续预测得到的状态序列。'],value:['V','从当前状态出发的回报估计。']
};
export function mount(root,{signal,go,option,setLesson}){
 let key=Object.hasOwn(pages,option)?option:'b93',step=0,rev=0;
 root.innerHTML=`<div class="st-actions"><div class="seg">${Object.entries(pages).map(([k,p])=>`<button data-program="${k}">${p[0]}</button>`).join('')}</div><button data-link>打开网络图</button></div><p class="st-note sc-intro"></p><div class="sc-grid"><nav class="sc-steps card" aria-label="算法流程"></nav><div class="card sc-code"><b></b><div class="sc-lines"></div><a></a></div><section class="card sc-side"><h2></h2><div class="sc-tex"></div><p></p><div class="sc-hint" aria-live="polite"></div><div class="sc-vars"></div><div class="sc-def"></div><h3>梯度路径与参数更新</h3><p class="sc-path"></p></section></div><div class="sc-foot st-actions"><button data-before>← 上一步</button><button data-after class="primary">下一步 →</button></div>`;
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
    q('[data-after]').textContent=step===stages.length-1?'动手练习 →':'下一步 →';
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
