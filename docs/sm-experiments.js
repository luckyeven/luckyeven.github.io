import {signalFrame} from './sm-signal.js?v=3';
// Small deterministic exercises. There is no downloaded model or inferred training data.
const fixed=(x,n=3)=>x.toFixed(n).replace(/^-0\.0+$/,'0.'+'0'.repeat(n));
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const front='var(--nn-front)',gradient='var(--nn-back)',pin='var(--nn-pin)',reference='var(--nn-sub)';
const plot=(label,body,h=168)=>`<svg role="img" aria-label="${label}" viewBox="0 0 340 ${h}" fill="none" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const line=(a,b,c,d,col='currentColor',opacity=.2,dash=false)=>`<path d="M${a} ${b}L${c} ${d}" stroke="${col}" opacity="${opacity}" ${dash?'stroke-dasharray="3 4"':''}/>`;
const label=(x,y,txt,col='currentColor',anchor='middle',size=12)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${col}" font-size="${size}" font-weight="550">${txt}</text>`;
const dot=(x,y,col)=>`<circle cx="${x}" cy="${y}" r="4.8" fill="${col}" stroke="var(--surface)" stroke-width="1.5"/>`;
const curve=(xs,x,y,f,col,other=false)=>`<path d="${xs.map((v,i)=>(i?'L':'M')+fixed(x(v),2)+' '+fixed(y(f(v)),2)).join(' ')}" stroke="${col}" stroke-width="${other?1.6:2.6}" ${other?'stroke-dasharray="5 4" opacity=".8"':''}/>`;
const slider=(name,title,min,max,step,value)=>`<label class="sx-slider"><span>${title}</span><output></output><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-param="${name}" aria-label="${title}"></label>`;
const toggles=names=>`<div class="sx-options">${names.map((s,i)=>`<button type="button" data-choice="${i}" aria-pressed="${i===0}">${s}</button>`).join('')}</div>`;
const facts=items=>items.map(([name,value])=>`<span>${name}<strong>${value}</strong></span>`).join('');

export function advantages(gamma,lambda){
 const r=[.5,.2,1],v=[1,.8,.6,0],d=r.map((u,i)=>u+gamma*v[i+1]-v[i]),a=[0,0,0,0];
 for(let t=2;t>=0;t--)a[t]=d[t]+gamma*lambda*a[t+1];
 return {r,v,d,a};
}
export function density(x,mu,sd){return Math.exp(-.5*((x-mu)/sd)**2)/(sd*Math.sqrt(2*Math.PI))}
export function surrogate(r,a,epsilon){return Math.min(r*a,Math.max(1-epsilon,Math.min(1+epsilon,r))*a)}
export function feedback(k,cut=false){
 const b=1-.5*k,x2=b*b;
 return {b,x2,loss:.5*x2*x2,grad:(cut ? .5 : 1)*(-b*x2)};
}

const gae={
 title:'从落地时刻逆序计算优势',hint:'本例在第 3 拍结束回合。重播递推过程，观察落地奖励对前两拍优势估计的影响。',
 controls:slider('g','折扣 γ',0,1,.01,.90)+slider('l','残差衰减 λ',0,1,.01,.8),frames:()=>3,initial:2,interval:1600,
 draw({g,l},f){
  const {r,v,d,a}=advantages(g,l),t=2-f;
  const grid=range(3,i=>{
   const x=2+i*116;
   return `<g opacity="${i<t ? .55 : 1}"><rect x="${x}" y="3" width="104" height="109" rx="12" fill="var(--plate)" stroke="${i===t?front:'none'}"/>
   ${label(x+52,23,['起步','摆腿','落地'][i])}${label(x+52,45,'r = '+fixed(r[i],1))}
   ${label(x+52,64,'V = '+fixed(v[i],1))}${label(x+52,85,'δ = '+fixed(d[i]),'var(--nn-ink)')}
   ${label(x+52,103,i<t?'A 待算':'A = '+fixed(a[i],4),front)}</g>`+
   (i<2?line(x+52,119,x+52,130,front,.65)+line(x+52,130,x+168,130,front,i<t ? .23 : 1)+label(x+110,135,'←',front,'middle',22):'');
  }).join('');
  return [plot('从第三拍向前递推优势，当前第 '+(t+1)+' 拍',grid,144),
   [['当前 t',t],['乘数 γλ',fixed(g*l,4)],['优势 A'+t,fixed(a[t],5)]],
   'A'+t+' = '+fixed(d[t])+' + '+fixed(g*l,4)+' × '+fixed(a[t+1],5)+' ≈ '+fixed(a[t],5)+'。'+(t===2?'回合已结束，未来项为零。':t===1?(a[t]>0&&d[t]<0?'本拍残差为负，加入落地时刻的折扣残差后，优势估计为正。':'调整 λ，观察落地残差对摆腿阶段的贡献。'):'令 λ = 0，验证本拍优势 A 与残差 δ 相等。')];
 }
};
const gaussian={
 title:'同一动作在新旧策略下的概率密度',hint:'单轴高斯策略 · 虚线是旧策略，实线是新策略。固定样本 a = 0.30，比较两条曲线与竖线交点的高度。',
 controls:slider('mu','均值 μ',-.05,.45,.01,.2)+slider('sd','标准差 σ',.04,.25,.01,.1),
 frames:()=>51,initial:25,interval:60,
 advance(p,f){p.mu=+(-.05+f*.01).toFixed(2)},
 draw({mu,sd}){
  const x=v=>30+(v+.3)*300,y=v=>140-v*12,old=v=>density(v,.2,.1),now=v=>density(v,mu,sd);
  const xs=range(201,i=>i*.005-.3),p=now(.3),ratio=p/old(.3);
  const body=[0,5,10].map(t=>line(30,y(t),330,y(t))+label(19,y(t)+4,t)).join('')+
   [-.2,0,.2,.4,.6].map(v=>label(x(v),158,fixed(v,1))).join('')+
   curve(xs,x,y,old,reference,true)+curve(xs,x,y,now,front)+line(x(.3),14,x(.3),140,pin,1)+dot(x(.3),y(old(.3)),reference)+dot(x(.3),y(p),front)+
   label(34,15,'概率密度',front,'start')+label(327,15,'a = 0.30',pin,'end');
  return [plot('高斯概率密度随均值和标准差改变',body),[['旧密度',fixed(old(.3))],['新密度',p<.001?'<0.001':fixed(p)],['密度比 ρ',ratio<.001?'<0.001':fixed(ratio)]],
   'log π新(a) = '+fixed(Math.log(p))+'。'+(Math.abs(ratio-1)<.00001?'两条曲线在样本处等高。将均值设为 0.30，再减小 σ。':ratio>1?'新策略在样本处的概率密度较高。密度可大于 1，曲线在给定区间下的面积表示该区间的概率。':'新策略在样本处的概率密度较低。保持均值不变，减小 σ，观察密度比的变化。')];
 }
};
const clipping={
 title:'优势符号与 PPO 目标的裁剪区间',hint:'虚线为 ρA，实线为取较小值后的代理目标。竖直实线指向当前样本，浅色区域是裁剪区间。',
 controls:toggles(['正优势 +0.4','负优势 −0.4'])+slider('rho','概率密度比 ρ',.4,1.6,.01,1.30)+slider('eps','裁剪宽度 ε',.05,.4,.01,.2),
 frames:()=>61,initial:45,interval:65,advance(p,f){p.rho=+(.4+f*.02).toFixed(2)},
 draw({rho,eps},f,choice){
  const a=choice?-.4:.4,x=v=>34+(v-.4)*240,y=v=>(choice?12:140)-v*188;
  const xs=range(121,i=>.4+i*.01),score=r=>surrogate(r,a,eps),flat=choice?rho<1-eps:rho>1+eps;
  const body=`<rect x="${x(1-eps)}" y="10" width="${2*eps*240}" height="132" rx="6" fill="${front}" opacity=".09"/>`+
    [0,.2,.4,.6].map(k=>{const v=choice?-k:k;return line(34,y(v),322,y(v))+label(29,y(v)+4,fixed(v,1),'currentColor','end')}).join('')+
    [.4,1-eps,1+eps,1.6].map(v=>label(x(v),160,fixed(v,2))).join('')+
    line(x(1),11,x(1),140,'currentColor',.45,true)+curve(xs,x,y,r=>r*a,reference,true)+curve(xs,x,y,score,front)+
    line(x(rho),10,x(rho),140,pin,1)+dot(x(rho),y(score(rho)),front);
  return [plot('PPO 裁剪目标随密度比变化',body),[['原目标',fixed(rho*a)],['取较小值',fixed(score(rho))],['对 ρ 的斜率',Math.abs(rho-(choice?1-eps:1+eps))<1e-8?'折点':flat?'0':fixed(a,1)]],
    flat?'代理目标进入平坦区间。该样本对密度比的导数为零。':(choice?'优势为负时，左侧为平坦区间。此处增大密度比将降低代理目标。':'优势为正时，右侧为平坦区间。此处减小密度比将降低代理目标。')];
 }
};

const rollout={
 title:'世界模型拟合与策略优化的计算路径',hint:'切换训练路径。相邻圆点间隔一拍，前向计算从左向右展开，反向传播从末拍向起点传回梯度。',
 controls:toggles(['训练世界模型','训练策略']),frames:c=>c?33:15,initial:0,interval:355,
 draw(p,f,c){
  const n=c?16:7,back=f>n,t=back?2*n-f:f,dx=308/n,at=i=>16+dx*i;
  const steps=range(n+1,i=>`<circle cx="${at(i)}" cy="89" r="${i===t?7:4}" fill="${i===t&&back?gradient:i<=Math.min(f,n)?front:'var(--rule)'}"/>`+
   (i===0||i===n||(!c||i%4===0)?label(at(i),114,c?'t'+i:95+i):'')).join('');
  const body=label(8,17,c?'初态来自经验池 · 其后重新决策':'8 行同回合日志 · 记录动作固定',front,'start')+
   label(8,42,c?'Actor → 动作 → 动力学 → 奖励':'日志动作 → 动力学 → 与下一行比较','currentColor','start',14)+
   line(16,89,324,89)+line(16,89,at(Math.min(f,n)),89,front,1)+steps+
   (back?line(324,64,at(t),64,gradient,1)+label(at(t),69,'←',gradient,'middle',20):label(at(t),70,'↓',front,'middle',17))+
   label(8,145,back?(c?'← 对动作求导，更新 Actor':'← 对模型参数求导，更新动力学'):(c?'由预测状态闭环展开':'递推预测状态，逐步对照仿真记录'),back?gradient:front,'start',13);
  let explain;
  if(!f)explain=c?'经验池仅提供初始状态。16 拍的动作均由当前策略依据各拍观测重新计算。':'初始状态取自第 95 行，第 96 至 102 行分别提供 7 次预测的监督目标。';
  else if(back)explain=c?'世界模型参数冻结。回报梯度经模型对输入的导数传回当前动作，累积至各拍共享的 Actor 参数。':'先汇总各步预测误差，再对动力学参数求导。日志中的动作保持固定，策略不参与本次更新。';
  else if(c)explain=t===16?'Critic 根据末端预测状态估计窗口之后的价值。随后从策略损失开始反向传播。':'Actor 读取第 '+(t-1)+' 步的状态，模型预测第 '+t+' 步。奖励也参与反传。';
  else explain='输入第 '+(94+t)+' 帧的日志动作和'+(t===1?'真实初态':'上一步的预测状态')+'，用第 '+(95+t)+' 帧记录检验预测。';
  return [plot('训练路径时间轴，'+explain,body,158),[['前向步数',Math.min(n,f)+' / '+n],['覆盖时间',Math.min(n,f)*20+' ms'],['当前位置',back?'反传 · '+t:'前向 · '+t]],explain,{back}];
 }
};

const bptt={
 title:'中间状态的梯度截断',hint:'两步标量模型 · 上排为状态，下排为各步的梯度贡献。对比完整反传与截断 x₁ 两种设置，核对共享参数 k 的两项梯度贡献。',
 controls:toggles(['完整反传','截断 x₁'])+slider('k','反馈增益 k',0,1.8,.01,.4),frames:()=>5,initial:4,interval:1150,
 draw({k},f,cut){
  const {b,x2,loss,grad}=feedback(k,cut),part=-.5*b*x2;
  const body=[1,b,x2].map((x,i)=>{
    const u=55+115*i;
    return `<rect x="${u-47}" y="9" width="94" height="55" rx="10" fill="var(--plate)" stroke="${f===i?front:'none'}"/>`+
     label(u,30,['起点 x₀','一步 x₁','两步 x₂'][i])+label(u,51,f>=i?fixed(x,4):'…',front)+
     (i?label(u-57.5,41,'→',front,'middle',17):'');
  }).join('')+label(169,88,'共享参数 k = '+fixed(k,2),'currentColor','middle',13)+
  [0,1].map(i=>{const x=112+i*116,visible=f>=4-i,tint=cut&&!i?'var(--nn-error)':gradient;
   return line(x,99,x,116,visible?tint:'currentColor',visible?1:.15)+label(x,134,visible?(cut&&!i?'断开':fixed(part,5)):'…',visible?tint:reference)+label(x,153,i?'第二次使用':'第一次使用');
  }).join('');
  return [plot('共享反馈系数的两次梯度贡献',body,164),[['末端损失',f>=2?fixed(loss,5):'…'],['梯度合计',f>=4?fixed(grad,5):'…'],['更新后的 k',f>=4?fixed(k-.1*grad,5):'…']],
   ['从 x₀ = 1 开始。每步都乘以 b = 1 − 0.5k。','前向计算只用当前 k。截断梯度不会改变 x₁ 的数值。','损失等于 x₂² / 2。两次调用分别贡献一项梯度。','第二次决策贡献 −0.5 × x₁ × x₂。',cut?'截断后 x₁ 视为常量，第一次决策对 k 的梯度贡献为零。前向数值不变，本例总梯度减半。':'两个贡献相加。用学习率 0.1 做一次梯度下降，再与下文的有限差分核对。'][f],{back:f>2}];
 }
};
// One row represents one sample, each dot a group of features. Shapes follow
// the motion-only example. The four modules do not share a single loss.
const networkSrc='https://github.com/luckyeven/supermimic/blob/23875f311aa9ce45a14c4616f986a43e614c99d6/src/supermimic/';
export const networks=[
 {name:'目标编码',widths:[710,512,256,128,32],
  input:'策略读取 10 帧参考动作。每帧包含关节角、关节角速度、相对位置与旋转表示，共 71 个分量。各列按训练统计量归一化后输入编码器。',
  equation:'10 × (31 + 31 + 3 + 6) = 710',source:'models.py#L190-L203',
  output:'末层输出 32 维向量 u。每个分量可组合前一层的全部特征。编码共同描述目标，各维与关节之间没有预设的对应关系。',
  result:'u = W h + b',
  seed:'解码器输入的前 32 列来自目标编码 z。取这部分梯度，再乘 tanh 的斜率。若 z 接近 ±1，这条通路传回的梯度就很小。',
  derivative:'∂L/∂u = (∂L/∂z) × (1 − z²)',
  boundary:'目标编码器和动作解码器共用策略损失。训练时汇总各拍的梯度，同一次策略更新会调整两部分参数。仅在仿真器中采集动作时不做反传。'},
 {name:'动作解码',widths:[135,512,256,128,31],
  input:'同一目标下，左腿弯曲与伸直可能需要不同的动作指令。按环境逐行拼接目标编码 z 与本拍身体观测。',
  equation:'32 + (72 + 31) = 135',source:'models.py#L190-L203',
  output:'每个关节对应一个输出。末层保留线性值，随后按各轴比例换算目标角。以左膝为例，原始指令 0.826497 乘 π/4，零位为 0，结果约 0.649 rad。',
  result:'目标角 = 动作 × 缩放 + 零位',
  seed:'动作影响本拍代价，也会通过预测出的下一状态改变后续收益。把各条路径对动作的导数相加，再求输出层的梯度。这里用负回报作为损失。',
  derivative:'L = −平均想象回报',
  boundary:'拼接操作的反向传播按原列顺序拆分梯度。前 32 列传回目标编码器，后 103 列沿观测回到更早的想象步骤。各拍共用一套策略参数，优化器在汇总后更新一次。'},
 {name:'Critic',widths:[817,256,128,1],
  input:'地面摩擦等条件会改变落脚状态和后续回报。价值网络直接读取当前状态、完整目标和仿真条件，不经过策略的目标编码器。',
  equation:'72 + 710 + 35 = 817',source:'envs/world_model_env.py#L147-L153',
  output:'每个样本输出一个标量 V，表示从当前状态开始的期望折扣回报。末状态的价值用于估计想象窗口结束后的回报。',
  result:'V = W h + b',
  seed:'这里演示价值拟合。固定由奖励和旧估值算出的目标 R。若估值 V 偏高，平方误差对 V 的导数为正，沿负梯度可降低估值。下式只看一个样本。',
  derivative:'L = (V − R)²，∂L/∂V = 2(V − R)',
  boundary:'这次拟合只更新 Critic，目标和记录都已切断梯度。换到策略训练时，Critic 参数固定，末端估值对输入的导数仍可传回策略，超过估值上限的部分会被截断。'},
 {name:'动力学',widths:[138,512,512,256,37],
  input:'先将动作转换为目标角。分别归一化身体状态和目标角，再拼接摩擦等仿真条件。动力学拟合的监督信号来自仿真记录，参考动作另用于计算跟踪奖励。',
  equation:'72 + 31 + 35 = 138',source:'models.py#L78-L98',
  output:'网络预测基座线速度、角速度和各关节速度的变化量。积分器再用它们推进姿态。例如关节新速度等于旧速度加上这一拍的增量。',
  result:'3 + 3 + 31 = 37 个速度增量',
  seed:'把预测状态和仿真记录对齐。关节角、基座位置等误差分别按尺度加权，后续几拍的误差还会经过积分器传回本拍的速度增量。',
  derivative:'损失 = 各项加权平方误差的平均值',
  boundary:'用仿真记录拟合时，动作已给定，只更新动力学参数。换到策略训练时，动力学参数固定，但预测对动作的导数仍可传回解码器。'}
];
export function sizes(widths){
 return widths.map((out,i)=>i?out*(widths[i-1]+(i===widths.length-1?1:3)):0);
}
const formatCount=n=>n.toLocaleString('en-US');
const nameOf=(i,last)=>!i?'输入':i===last?'输出':'隐藏 '+i;
// Each forward operation has a matching reverse operation. The reverse walk
// zooms in on one use of the module rather than depicting a second forward pass.
export function layerWalk(c){
 const last=networks[c].widths.length-1;
 const forward=[{i:0,op:'input'}];
 for(let i=1;i<last;i++)for(const op of ['linear','norm','gelu'])forward.push({i,op});
 forward.push({i:last,op:'out'});
 if(!c)forward.push({i:last,op:'tanh'});
 const reverse=forward.slice().reverse().map(item=>({...item,back:true}));
 if(c)reverse.unshift({i:last,op:'seed',back:true});
 return [...forward,...reverse];
}
const walks=networks.map((_,c)=>layerWalk(c));
const actorSource='learners/policy_learner.py#L98-L125';
export function layerReadout(c,frame){
 const net=networks[c],w=net.widths,last=w.length-1;
 const {i,op,back}=walks[c][frame],n=w[i],d=w[i-1],layers=sizes(w);
 const first=c===0&&i===1;
 const hidden=i>0&&i<last,params=!i?'输入层表示样本特征，不含可训练权重。':
  formatCount(n*d)+' 个权重 + '+n+' 个偏置'+(hidden?' + '+n+' 个增益 + '+n+' 个平移量':'')+' = '+formatCount(layers[i])+'。';
 const info=(title,eq,body,more,code='models.py#L31-L44')=>({i,op,back:!!back,title,eq,body,more,code,params});
 if(!back){
  if(!i)return info(['参考运动输入','动作解码器输入','价值网络输入','预测所需的条件'][c],net.equation,net.input,
   '本例每批处理 64 行数据。每行是一条样本，列数是每条样本的特征数。所有行共用这套参数，增加样本数不会增加权重。',net.source);
  if(op==='linear')return info('线性变换','W ['+n+', '+d+'] × x ['+d+'] + b ['+n+']',
   '每个神经元把 '+d+' 个输入分别乘上权重，求和后加一个偏置。'+(first?'以正文第 95 帧为例，第一个神经元输出 −3.14530。':'使用 '+n+' 组权重和偏置，得到 '+n+' 个输出。'),
   '对一行输入 x，取权重矩阵 W 的第 j 行，得到 yⱼ = Σᵢ Wⱼᵢ xᵢ + bⱼ。PyTorch 把权重存成 [输出数, 输入数]。批量计算时把每条样本排成行，写成 Y = XWᵀ + b。');
  if(op==='norm')return info('层归一化','u = γ × (y − μ) / √(σ² + ε) + β',
   '将同一样本的 '+n+' 个分量减去均值，再除以加稳定项后的方差平方根。每列各有可学习的增益 γ 和偏移 β。'+(first?'第一项从 −3.14530 变到 −0.90172。':''),
   'μ 和 σ² 是当前样本这一层的均值和方差，每次前向都重新计算。ε 防止分母太小。输入端的归一化则沿用训练期间累计的统计量。');
  if(op==='gelu')return info('GELU 激活','h = u × Φ(u)',
   'Φ(u) 是标准正态分布曲线下，u 左侧的面积。'+(first?'当 u = −0.90172 时，这块面积约为 0.1836。两数相乘，得到 −0.16556。':'输入为 1 时约保留 84%，输入为 −1 时约保留 16%。同一个神经元对不同输入的响应会变。'),
   'GELU 不增加参数和列数。当输入趋于正无穷时，输出趋近输入。当输入趋于负无穷时，输出趋近于零。去掉层归一化与激活函数后，多层仿射变换可合并为一层。');
  if(op==='tanh')return info('限制目标编码范围','z = tanh(u)',
   '把每个编码分量限制在 −1 到 1 之间。示例中第一项从 −0.548123 变成约 −0.499112。再把这 32 列放在解码器输入的最前面。',
   'tanh 本身没有可训练的系数。表中的参数属于生成 u 的最后一个线性层。这里对目标编码限幅，解码器的动作输出端没有这一步。',net.source);
  return info('末层线性输出',net.result,net.output,'末层直接把 '+d+' 个特征映射成 '+n+' 个数。这里没有 LayerNorm 和 GELU。'+(c===0?'随后对编码应用 tanh 限幅。':''),['models.py#L190-L203','models.py#L78-L98','learners/policy_learner.py#L165-L171','representations.py#L363-L402'][c]);
 }
 if(!i)return info('梯度计算与参数写入','清空梯度 → 反传 → 裁剪 → 更新',net.boundary,
  '反传只计算并累积梯度，到 optimizer.step() 才写入参数。这份实现把各多层感知机中首尾之间的线性层权重交给 Muon，其余可训练参数交给 Adam。','learners/learner_utils.py#L13-L58');
 if(op==='tanh'||op==='seed')return info('从损失开始',net.derivative,net.seed,
  '梯度的每个分量表示损失对相应变量的偏导数。反向箭头沿计算依赖逆序传播，跨时刻的贡献累加至共享参数。',
  [actorSource,actorSource,'learners/policy_learner.py#L173-L198','learners/wm_learner.py#L113-L129'][c]);
 if(op==='gelu')return info('GELU 的反向传播','∂h/∂u = Φ(u) + u × φ(u)',
  '每个输入只影响自己这一列的激活值。把传回的梯度乘以该处的斜率。例如 u = 0 时，斜率为 0.5，传回的梯度也减半。',
  'h = u × Φ(u)。用乘积求导，第一项来自 u 的导数，第二项来自 Φ 的导数 φ。φ 是标准正态分布的概率密度。');
 if(op==='norm')return info('层归一化的反向传播','∂L/∂γ = g × ŷ，∂L/∂β = g',
  '对单个样本的一列，ŷ 表示标准化结果，g 表示损失对 u 的导数。增益 γ 的梯度由 g 和 ŷ 共同决定，偏移 β 的梯度等于 g。',
  '各样本对同一列增益和偏移的贡献要相加。再往前算时，均值和方差也依赖这一行全部 '+n+' 个数，所以一列的变化还会影响其他列。');
 return info('线性层的反向传播','∂L/∂W = g xᵀ，∂L/∂x = Wᵀg',
  '一条样本中，输出梯度 g 乘输入 x 得到权重梯度。再用转置后的权重矩阵，把 '+n+' 个输出的梯度汇回 '+d+' 个输入。',
  '线性层 y = Wx + b。连接 i 到 j 的权重梯度是 gⱼ xᵢ，偏置梯度是 gⱼ。对同一输入求导时，要把所有使用它的输出贡献相加。');
}
const network={
 title:'动作、价值与状态预测的前向计算和反向传播',hint:'选择网络与层，切换前向计算和反向传播。按钮上的数字为 B93 模型的实际层宽。',
 controls:toggles(networks.map(n=>n.name)),frames:c=>walks[c].length,initial:0,interval:3000,
 draw(p,f,c){
  const {widths:w}=networks[c],layers=sizes(w);
  const info=layerReadout(c,f),{i,back}=info;
  const sample=signalFrame(c,info,p.drive);
  return [sample.svg,[[back?'对应张量':'当前张量','64 × '+w[i]],['本层参数',formatCount(layers[i])],['模块参数',formatCount(layers.reduce((a,b)=>a+b,0))]],info.body,{...info,sample}];
 }
};

function attachNetwork(host,go){
 const q=s=>host.querySelector(s),plot=q('.sx-plot');
 plot.insertAdjacentHTML('beforebegin',`<div class="sx-path"><button type="button" data-dir="0">前向计算 →</button>
 <button type="button" data-dir="1">← 反向传播</button><span></span></div>`);
 plot.insertAdjacentHTML('beforebegin',`<div class="sx-layerpick" role="group" aria-label="选一层"></div>
 <div class="sx-zoom">
 <div class="sx-cap">简化算例 · 每个隐藏层含 3 个神经元，权重为示例值</div>
 <label class="sx-probe"><span></span><output></output><strong></strong>
 <input aria-label="调整第一个归一化输入" type="range" min="-0.5" step="0.05" max="1" value="0.5" data-param="drive"></label>
 <div class="sx-current"><span></span><b></b></div></div>`);
 const zoom=q('.sx-zoom');
 zoom.append(plot);
 zoom.insertAdjacentHTML('beforeend','<div class="sx-insight"></div>');
 q('.sx-nav [data-step]').insertAdjacentHTML('beforebegin','<button type="button" data-sx-prev>上步</button>');
 q('.sx-nav [data-step]').textContent='下步';
 q('[data-sx-prev]').onclick=()=>go(Math.max(0,+q('[data-seek]').value-1));
 q('.sx-explain').insertAdjacentHTML('beforebegin','<div class="sx-readout"><b></b><span></span></div>');
 q('.sx-explain').insertAdjacentHTML('afterend',`<details class="sx-breakdown"><summary>真实网络的参数量、原理和源码</summary>
 <p></p><p></p><a target="_blank" rel="noopener"></a></details>`);
 q('.sx-breakdown summary').after(q('.sx-facts'));
 const walkStart=(c,back,i)=>walks[c].findIndex(o=>!!o.back===back&&(i==null||i===o.i));
 const layerpick=q('.sx-layerpick'),breakdown=q('.sx-breakdown'),directions=[...host.querySelectorAll('[data-dir]')];
 let choice=-1,reverse=false;
 for(const button of directions)button.onclick=()=>go(walkStart(choice,button.dataset.dir==='1'));
 breakdown.ontoggle=()=>{if(breakdown.open)go(+q('[data-seek]').value)};
 return (c,frame,read)=>{
  const {widths}=networks[c],{i,back,title,eq,more,params,code}=read;
  if(choice!==c){
   choice=c;
   layerpick.style.setProperty('--layers',widths.length);
   layerpick.innerHTML=widths.map((n,j)=>`<button type="button" aria-label="${nameOf(j,widths.length-1)}，${n} 列" data-layer="${j}"><span>${nameOf(j,widths.length-1)}</span><b>${n}</b></button>`).join('');
   [...layerpick.children].forEach((b,k)=>b.onclick=()=>go(walkStart(choice,reverse,k)));
  }
  const {sample}=read;
  q('[data-sx-prev]').disabled=frame===0;
  q('.sx-probe span').textContent=sample.input;
  q('.sx-probe output').textContent=sample.drive;
  q('.sx-probe strong').textContent='最终'+sample.output+' '+sample.result;
  q('.sx-current span').textContent=sample.phase;
  q('.sx-current b').textContent=sample.title;
  q('.sx-insight').textContent=sample.body;
  reverse=back;
  directions.forEach((b,k)=>b.setAttribute('aria-pressed',+back===k));
  [...layerpick.children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
  q('.sx-path span').textContent=(frame+1)+' / '+walks[c].length;
  q('[data-seek]').setAttribute('aria-valuetext',networks[c].name+'，'+nameOf(i,widths.length-1)+'，'+title);
  q('.sx-readout b').textContent=nameOf(i,widths.length-1)+' · '+title;
  q('.sx-readout span').textContent=eq;
  q('.sx-breakdown p').textContent=params;
  q('.sx-breakdown p+p').textContent=more;
  const link=q('.sx-breakdown a');link.href=networkSrc+code;link.textContent=code.split('/').pop().split('#')[0]+' ↗';
 };
}

const demos={network,rl:gae,actor:gaussian,ppo:clipping,wm:rollout,bptt};
export function mountExperiment(host,id,signal){
 const d=demos[id];
 host.innerHTML=`<div class="viz-head"><h2>${d.title}</h2></div><div class="sx" data-demo="${id}">
 <p class="sx-hint">${d.hint}</p><div class="sx-params">${d.controls}</div>
 <div class="sx-plot"></div><div class="sx-facts"></div>
 <div class="sx-nav"><button type="button" data-play></button><button type="button" data-step>单步</button>
 <input type="range" min="0" step="1" aria-label="动画进度" data-seek><button type="button" data-reset>重置</button></div>
 <p class="sx-explain"></p></div>`;
 const get=s=>host.querySelector(s),choices=[...host.querySelectorAll('[data-choice]')];
 const play=get('[data-play]'),seek=get('[data-seek]'),params={};
 let choice=0,frame=d.initial,timer=null;
 const explain=id==='network'?attachNetwork(host,n=>{stop();move(n)}):null;
 const inputs=[...host.querySelectorAll('[data-param]')];
 function paint(){
  for(const el of inputs){
   el.value=params[el.dataset.param];
   if(id!=='network')el.previousElementSibling.textContent=fixed(+el.value,2);
  }
  choices.forEach((el,i)=>el.setAttribute('aria-pressed',i===choice));
  play.textContent=timer?'暂停':frame===d.frames(choice)-1?'重播':'播放';
  seek.max=d.frames(choice)-1;seek.value=frame;
  const [svg,measures,text,read]=d.draw(params,frame,choice);
  if(read)get('.sx').dataset.reverse=read.back;
  get('.sx-plot').innerHTML=svg;get('.sx-facts').innerHTML=facts(measures);get('.sx-explain').textContent=text;
  explain?.(choice,frame,read);
 }
 function stop(){clearInterval(timer);timer=null}
 function move(n){
  frame=n;d.advance?.(params,n);
  if(frame>=d.frames(choice)-1)stop();
  paint();
 }
 function reset(){
  stop();choice=0;frame=d.initial;
  for(const el of inputs)params[el.dataset.param]=+el.defaultValue;
  paint();
 }
 inputs.forEach(el=>el.oninput=()=>{
  stop();params[el.dataset.param]=+el.value;
  if(id==='ppo')frame=Math.round((params.rho-.4)*50);
  if(id==='actor'&&el.dataset.param==='mu')frame=Math.round((params.mu+.05)*100);
  paint();
 });
 choices.forEach((el,i)=>el.onclick=()=>{stop();choice=i;if(id==='wm'||id==='network')frame=0;paint()});
 play.onclick=()=>{
  if(timer){stop();paint();return}
  if(frame>=d.frames(choice)-1)move(0);
  timer=setInterval(()=>move(frame+1),d.interval);paint();
 };
 get('[data-step]').onclick=()=>{stop();move((frame+1)%d.frames(choice))};
 get('[data-reset]').onclick=reset;
 seek.oninput=()=>{stop();move(+seek.value)};
 if(id==='network'&&typeof IntersectionObserver!=='undefined'){
  const observer=new IntersectionObserver(([entry])=>{if(timer&&!entry.isIntersecting){stop();paint()}});
  observer.observe(get('.sx-zoom'));
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();paint()}},{signal});
 signal.addEventListener('abort',stop,{once:true});
 reset();
}
