// The eight experiments below are deterministic counterexamples. None is a
// trace, fit or recommended tuning range for a specific robot.
const f=(n,d=3)=>String(+n.toFixed(d)).replace('-','−');
const values=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const best=(a,b,l,r)=>Math.abs(a-b)<1e-9?'两者同分':a>b?l:r;
const amp=d=>Math.max(0,1-(d-1)**2/4);
const sq=x=>x*x;

// One positive-advantage sample; σ is fixed. At the exact upper kink use
// the flat subgradient. The input of the density is always the old action.
function clipped([rate,eps,sigma]){
 let mu=0;
 return values(13,k=>{
  const rho=Math.exp((.04-sq(.2-mu))/(2*sq(sigma)));
  const point={x:k,a:rho,b:1+eps,mu,kl:sq(mu/sigma)/2};
  if(rho<1+eps)mu+=rate*rho*(.2-mu)/sq(sigma);
  return point;
 });
}
function shift([delay,dead,tau]){
 const w=2*Math.PI*2,wt=w*tau/1000;
 return values(201,i=>{
  const x=i*5,theta=w*x/1000;
  const motor=8*Math.sin(theta-w*delay/1000-Math.atan(wt))/Math.hypot(1,wt);
  return {x,a:Math.sign(motor)*Math.max(0,Math.abs(motor)-dead),b:8*Math.sin(theta)};
 });
}

// The cursor is a sample index. The two presets store an index followed by
// physical parameters. The chart, point readings and diagnosis share one model.
export const experiments=[
 {
  name:'起步困难',topic:'奖励设计',lesson:['3','03 · 观测与奖励'],
  title:'起步代价与速度跟踪奖励的平衡点',
  try:'在同一控制周期内比较站立与迈步的奖励。逐步减小起步代价，确定两者奖励相等时的临界值。',
  axis:'起步代价 λ',unit:'',measure:'单拍奖励',legend:['跟上指令','站立'],
  controls:[['指令速度 c',.1,.8,.05,'m/s']],fault:[85,.4],contrast:[20,.4],
  series:([c])=>values(101,i=>({x:i/100,a:1-i/100,b:Math.exp(-sq(c/.4))})),
  read:({a,b},[c])=>[best(a,b,'迈步得分更高','站立得分更高'),
    '目标为 '+f(c)+' m/s 时，迈步增加 '+f(1-b)+' 分的跟踪奖励。起步代价超过该值时，站立奖励较高。'],
  formula:'R = exp[−((v − c) / 0.4)²] − λ I(迈步)',
  explain:'站立时 v = 0，指示量 I 为 0。迈步时假设速度恰好达到 c，I 为 1。两项相等时 λ = 1 − exp[−(c / 0.4)²]。该临界值仅适用于单步比较。多步任务还需计入后续回报和跌倒代价。',
  evidence:'固定指令，分别回放站立和迈步。把每项奖励乘上它的实际权重，再比较整段累计值。若站立总分较低而策略仍然静止，检查采样记录中的起步动作频率。',
  quiz:['降低正向目标速度，判断站立时跟踪分的变化。','更高','更低',0,'站立速度 v = 0 与目标速度之间的平方误差随之减小。']
 },
 {
  name:'步态僵硬',topic:'AMP',lesson:['amp','07 · AMP 判别器'],
  title:'速度跟踪与自然摆臂的奖励权衡',
  try:'自然摆臂和双臂僵硬的速度跟踪分分别为 0.78 和 0.96。逐步提高风格权重。再将两段动作的判别器分数设为相同值，重复比较。',
  axis:'风格权重 α',unit:'',measure:'混合奖励',legend:['自然摆臂','双臂僵硬'],
  controls:[['自然摆臂的 D 分数',-1,1,.05,''],['僵硬步态的 D 分数',-1,1,.05,'']],
  fault:[10,.5,-.6],contrast:[50,.5,-.6],
  series:([d1,d2])=>values(101,i=>{const x=i/100;return {x,a:(1-x)*.78+x*amp(d1),b:(1-x)*.96+x*amp(d2)}}),
  read:({a,b},[d1,d2])=>{
   const gap=amp(d1)-amp(d2);
   return [best(a,b,'自然摆臂领先','僵硬步态领先'),
    '两段的风格分为 '+f(amp(d1))+' 和 '+f(amp(d2))+'。'+(gap>0?'两者同分时 α 约为 '+f(.18/(gap+.18))+'。超过此值后，自然摆臂的风格优势抵消了速度跟踪的劣势。':'自然摆臂的风格分没有优势，单独提高 α 无法使其总分超过另一组。')];
  },
  formula:'S(d) = max(0, 1 − (d − 1)² / 4)\nR = (1 − α) R任务 + α S(d)',
  explain:'沿用第 7 课的 AMP 风格奖励。用自然步态的总分减去僵硬步态的总分，得到 −0.18(1 − α) + α(S自然 − S僵硬)。本实验固定两段动作和判别器的参数。实际训练中，策略和判别器分别更新。',
  evidence:'按相近速度配对动作，核对判别器输入中的肩、肘特征和示范中的摆臂幅度。比较加权后的风格分与速度分。B93 动作跟踪任务未使用 AMP 判别器。',
  quiz:['两段动作仅上肢不同。判断仅接收下肢特征的 D 能否区分两段动作。','可以','不能',1,'输入完全相同，固定的确定性判别器会给出相同分数。']
 },
 {
  name:'慢走样本不足',topic:'命令采样',lesson:['3','03 · 观测与奖励'],
  title:'每千次采样中有效低速指令的期望数量',
  try:'将低速指令占比调至 60%，保持置零阈值不变。再将阈值降至 0.05 m/s，对比最低四档的有效样本数。',
  axis:'速度档中心',unit:'m/s',measure:'预计次数 / 千次采样',legend:['保留为行走','原始采样'],kind:'bars',
  controls:[['低速命令占比',0,100,5,'%'],['速度置零阈值',0,.3,.05,'m/s']],
  fault:[2,20,.2],contrast:[2,60,.05],
  series:([p,cut])=>values(20,i=>{
   const b=i<4?10*p/4:10*(100-p)/16;
   return {x:(i+.5)/20,a:(i+.5)/20<cut?0:b,b};
  }),
  read:(_,params,rows)=>{
   const total=rows.slice(0,4).reduce((s,r)=>s+r.a,0);
   return ['每千次保留 '+f(total)+' 次慢走',
    '预计抽取 '+f(10*params[0])+' 次低于 0.2 m/s 的命令。'+(total===0?'当前没有慢走样本。先检查置零阈值和采样占比。':'约有 '+f(10*params[0]-total)+' 次被改成站立。再按实际执行的控制帧统计训练量。')];
  },
  formula:'每个低速档期望次数 = 1,000 × p / 4\n每个其余档期望次数 = 1,000 × (1 − p) / 16',
  explain:'把 0 到 1 m/s 分成 20 档，每档宽 0.05 m/s。先按概率 p 选择前四档或按 1 − p 选其余档，再在组内均匀抽取。低于阈值的命令全部改为 0。窄柱表示保留的行走指令，宽柱表示原始采样。柱高为期望次数，可以有小数。站立不计入行走柱。',
  evidence:'记录指令生成后、置零后、送入策略前的三份直方图。命令保持时间不同时，另按控制帧计数。若低速已经覆盖，单独测从站立起步和从快走减速。',
  quiz:['置零阈值为 0.2 m/s。将低速采样占比从 20% 增至 40%，判断保留的慢走指令数量。','仍没有慢走命令','慢走机会加倍',0,'低速区间内的全部指令均低于阈值，因此均被置零。']
 },
 {
  name:'原地不转向',topic:'静止条件',lesson:['3','03 · 观测与奖励'],
  title:'原地转向与静止判定的冲突',
  try:'保持线速度为 0，改变转向指令，记录站立罚分归零时的角速度。',
  axis:'转向指令 |ω|',unit:'rad/s',measure:'转动时的站立罚分',legend:['同时检查转速','仅检查线速度'],kind:'step',
  controls:[['线速度大小 |v|',0,.2,.01,'m/s'],['静止转速阈值',.05,.6,.05,'rad/s']],
  fault:[35,0,.5],contrast:[35,0,.1],
  series:([v,yaw])=>values(101,i=>({x:i/100,a:+(v<.1&&i/100<yaw),b:+(v<.1)})),
  read:({a,b},[v,yaw])=>[!b?'线速度已达到行走阈值':a?'两种判定都要求站立':'新规则解除站立罚分',
    '两种规则都以 |v| < 0.1 m/s 为前提。'+(b?'转速达到 '+f(yaw)+' rad/s 时，同时检查转速的新规则停止扣分。':'当前 |v| = '+f(v)+' m/s，两种规则都不扣站立分。')],
  formula:'原规则 I = [|v| < 0.1]\n新规则 I = [|v| < 0.1] × [|ω| < ω₀]',
  explain:'方括号里的条件满足时取 1，否则取 0。假设实际转动时关节偏离站姿的代价为 1，图中显示罚分大小。解除站立罚分后，策略仍需依靠角速度跟踪奖励学习转向。',
  evidence:'记录转向指令、实际偏航角速度和站立项掩码。原地转向时若站立项已关闭，检查指令坐标系、转向奖励和左右脚接触。线速度与角速度量纲不同，阈值应分别设置。',
  quiz:['线速度为零时，将转速指令加倍。判断旧规则能否解除站立罚分。','可以','不能',1,'旧规则只依据线速度判定静止状态。']
 },
 {
  name:'PPO 更新过大',topic:'策略优化',lesson:['ppo','06 · 策略梯度与裁剪'],
  title:'单个动作的概率比与策略分布的 KL 散度',
  try:'固定旧均值为 0，采样动作为 0.2，优势为 1。记录第一次更新后的概率比与 KL 散度，降低学习率后重新计算。',
  kind:'gaussian',axis:'更新次数',unit:'次',measure:'新旧策略密度比',legend:['样本概率比 ρ','正优势上界'],
  controls:[['学习率 η',.001,.12,.001,''],['裁剪宽度 ε',.05,.4,.05,''],['探索标准差 σ',.15,.4,.01,'']],
  fault:[1,.08,.2,.2],contrast:[1,.005,.2,.2],series:clipped,
  read:({a,b,mu,kl,x},[rate,eps,sigma])=>[
   '均值 '+f(mu)+'，KL = '+f(kl),
   x===0?'初始均值为 0，目标函数对均值的导数为 0.2 / σ²。第一次更新后的均值为 '+f(rate*.2/sq(sigma))+'。':
   Math.abs(a-1)<1e-9&&kl>.01?'动作 0.2 到新旧均值的距离相同，该动作处的密度相同。两个分布的均值相距 '+f(Math.abs(mu/sigma))+' 个标准差。':
   a>=b?'这个正优势样本进入裁剪平台，下一次更新对均值的贡献为零。':
   '均值已经移动了 '+f(Math.abs(mu/sigma))+' 个标准差。'+(mu>.2?'当前均值超过了采样动作 0.2，下一步梯度将使均值减小。':'该样本仍能改变均值。')],
  formula:'ρ = exp[(0.2² − (0.2 − μ)²) / (2σ²)]\nΔμ = η ρ (0.2 − μ) / σ²   当 ρ < 1 + ε\nKL(旧 ‖ 新) = μ² / (2σ²)',
  explain:'只训练一维高斯的均值，使用单个样本做梯度上升。正优势为 1，目标是 min(ρ, 1 + ε)，达到上界后取平台侧的零梯度。KL 比较整个分布，ρ 只比较抽中的一个动作。单个动作的密度保持不变时，两个分布的 KL 散度仍可能很大。',
  evidence:'一起查看整批 KL、被裁剪的样本占比、策略标准差和梯度范数。固定同一批数据减少优化轮数，或单独降低学习率，逐次比较。本例的学习率仅用于单样本计算。',
  quiz:['减小正的 ε，判断首次均值更新的幅度是否必然减小。','不能保证','一定会',0,'第一次更新前 ρ = 1，任意正的 ε 都使这个样本处在未裁剪区。']
 },
 {
  name:'预测误差累积',topic:'世界模型',lesson:['5','09 · 世界模型的输入输出'],
  title:'连续 16 步预测中的误差传播',
  try:'将误差传递系数设为 1，比较第 1 步和第 16 步的误差。分别取 0.9 和 1.05，比较误差的增长速度。',
  axis:'预测步数',unit:'步',measure:'关节角误差（°）',legend:['连续预测','每步输入真值'],
  controls:[['单步偏差 b',0,.5,.01,'°'],['误差传递系数 g',.8,1.1,.01,'']],
  fault:[16,.15,1.05],contrast:[16,.15,.9],
  series:([bias,gain])=>{
   let error=0;
   return values(33,k=>{if(k)error=gain*error+bias;return {x:k,a:error,b:k?bias:0}});
  },
  read:({x,a,b},[,g])=>['第 '+x+' 步相差 '+f(a)+'°',
   !x?'两种预测从同一个真实姿态开始。':b===0?'初始误差与单步偏差均为零，各时刻的误差均为零。':
   '相当于单步误差的 '+f(a/b,2)+' 倍。'+(g===1?'同向偏差逐步相加。':g<1?'早先的误差逐步衰减，长期会趋近 '+f(b/(1-g))+'°。':'早先的误差在后续预测中继续放大。')],
  formula:'e₀ = 0，eₖ₊₁ = g eₖ + b\neₖ = b (1 + g + … + gᵏ⁻¹)',
  explain:'取单个关节，假设各步偏差同向。每步输入真实姿态时，输入误差为零。连续预测将上一步的误差传入下一步。此处直接递推角度，B93 动力学模型预测速度增量，再通过积分得到姿态。',
  evidence:'用同一段保留动作、相同初始状态和动作序列，对比单步和自由展开的误差。按预测步长、落脚与腾空阶段分组。若误差从第一步就大，先查坐标系、归一化和控制周期。',
  quiz:['取 g = 1、b = 0.1°，计算连续预测 16 步后的误差。','0.1°','1.6°',1,'每次增加 0.1°，总计 16 × 0.1°。']
 },
 {
  name:'执行器滞后',topic:'执行器',lesson:['8','12 · Sim2Sim 验收'],
  title:'力矩换向时的执行器响应',
  try:'分别将纯延迟、摩擦死区和执行器时间常数设为零，比较 250 ms 附近的过零时刻和零输出区间。',
  axis:'时刻',unit:'ms',measure:'力矩（N·m）',legend:['简化执行器','理想指令'],
  controls:[['纯延迟 d',0,80,5,'ms'],['等效摩擦死区 F',0,4,.2,'N·m'],['时间常数 T',0,80,5,'ms']],
  fault:[55,50,1.4,30],contrast:[55,0,0,0],series:shift,
  read:({a,b},[d,dead,t])=>{
   const lag=d+1000*Math.atan(4*Math.PI*t/1000)/(4*Math.PI);
   return ['死区前的信号滞后 '+f(lag,1)+' ms',
    (a*b< -1e-8?'这一刻两者方向相反。':Math.abs(a)<1e-8&&Math.abs(b)>1e-8?'输出落在死区内。':'此刻力矩差的绝对值为 '+f(Math.abs(a-b),2)+' N·m。')+'死区会削小峰值、拉长零输出区间。'];
  },
  formula:'u(t) = 8 sin(ωt)，ω = 4π rad/s\nm(t) = 8 sin[ω(t − d) − atan(ωT)] / √(1 + (ωT)²)\ny = sign(m) max(0, |m| − F)',
  explain:'取频率 2 Hz 的稳态正弦信号。公式中的时间用秒，界面按毫秒显示。先经过纯延迟和一阶低通，再扣除等效死区。这里没有速度换向、接触或整机平衡动力学，不能用它预测摔倒或确定真机参数。',
  evidence:'先对齐采样时间戳，比较已记录的指令与反馈。逐项在仿真中复现延迟、带宽和摩擦，检查动作缩放、控制周期、关节顺序与限矩。当前图只展示单轴力矩偏差。',
  quiz:['将死区设为 0，判断此操作能否抵消纯延迟。','不能','可以',0,'消除死区只能改变幅值和零输出区间，时间平移依旧存在。']
 },
 {
  name:'局部性能退化',topic:'验收指标',lesson:['7','11 · 训练与选权重'],
  title:'整体预测损失与落脚阶段的跟踪误差',
  try:'落脚样本的初始占比为 5%。比较第 0 和第 20 份存档的两类误差。提高落脚样本占比后，重新比较平均损失与局部误差的变化方向。',
  axis:'存档序号',unit:'',measure:'速度均方误差（m²/s²）',legend:['训练集平均','落脚跟踪'],
  controls:[['落脚样本占比',0,100,5,'%'],['末次落脚预测偏差',0,.35,.01,'m/s']],
  fault:[20,5,.23],contrast:[20,5,.02],
  series:([p,end])=>values(21,k=>{
   const normal=.25-.22*k/20,bias=.05+(end-.05)*k/20;
   return {x:k,a:(1-p/100)*sq(normal)+p/100*sq(bias),b:sq(bias),bias};
  }),
  read:({x,a,b,bias},params,rows)=>[
   x===0?'从同一份存档开始':a<rows[0].a&&b>rows[0].b?'平均损失掩盖了落脚退化':b>rows[0].b?'落脚误差比起点更大':b<rows[0].b?'落脚误差比起点更小':'落脚误差没有改变',
   '落脚时模型高估 '+f(bias)+' m/s。为达到 0.4 m/s，策略给出指令 u = '+f(.4-bias)+' m/s。检验环境里，实际速度等于 u。'],
  formula:'L = (1 − p) e普通² + p e落脚²\nv预测 = u + e落脚，v实际 = u\nu = 0.4 − e落脚，跟踪误差² = e落脚²',
  explain:'构造 21 组数据，普通帧偏差从 0.25 线性降到 0.03 m/s，落脚帧从 0.05 线性变到所选的末值。把策略简化为在预测器中精确追到目标的控制器，u 与速度同单位。调整样本占比只会重新统计平均值，没有重新训练。对照参数假设落脚预测也有所改善。',
  evidence:'把候选策略放回同一个独立仿真环境，用相同参考动作、随机种子和起始帧复测。分别看终止率、存活步数、足部滑移和跟踪误差。单独检查落脚、转身、起身等少数片段。',
  quiz:['仅重新加权已有样本，判断模型对同一落脚动作的预测是否发生变化。','会','不会',1,'本次操作仅改变统计权重，预测模型与策略的参数保持不变。']
 }
];

const digits=n=>String(n+1).padStart(2,'0');
function chart(svg,ex,rows){
 const w=Math.max(225,Math.floor(svg.getBoundingClientRect().width));
 const h=ex.kind==='gaussian'?154:Math.round(Math.max(174,Math.min(w*.42,234)));
 const left=44,right=w-19,top=15,bottom=h-29;
 const bars=ex.kind==='bars',step=ex.kind==='step';
 const max=Math.max(...rows.map(r=>Math.max(r.a,r.b)));
 const topVal=bars?250:step?1:ex.kind==='gaussian'?2.5:
   max<=.125&&max>0 ? .125 : max<=1?1:max<=2.5?2.5:max<=8?8:Math.ceil(max/4)*4;
 const minVal=rows.some(r=>r.a<0||r.b<0)?-topVal:0;
 const axisX=k=>left+(right-left)*((k+(bars ? .5 : 0))/(rows.length-(bars?0:1)));
 const axisY=v=>bottom-(v-minVal)/(topVal-minVal)*(bottom-top);
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 const paths=['a','b'].map(key=>{
  if(bars)return rows.map((p,i)=>{
   const bw=(right-left)/rows.length*(key==='b' ? .78 : .44);
   return '<rect x="'+(axisX(i)-bw/2)+'" y="'+axisY(p[key])+'" width="'+bw+'" height="'+(bottom-axisY(p[key]))+'" rx="2"/>';
  }).join('');
  const d=rows.map((row,i)=>(!i?'M':step?'H':'L')+axisX(i).toFixed(2)+(step&&i?'V':' ')+axisY(row[key]).toFixed(2)).join(' ');
  const area=key==='a'&&ex.kind!=='gaussian'?
   '<path opacity=".085" fill="currentColor" d="'+d+' V'+axisY(0)+' H'+left+' Z"/>':'';
  return area+'<path class="fl-line" d="'+d+'"/>';
 });
 const ticks=step?1:bars||topVal===2.5||topVal===.125?5:4;
 const yAxis=values(ticks+1,j=>{
  const v=minVal+(topVal-minVal)*j/ticks,y=axisY(v);
  return '<path stroke="var(--rule)" d="M'+left+' '+y+'H'+right+'"/><text text-anchor="end" x="'+(left-7)+'" y="'+(y+4)+'">'+f(v)+'</text>';
 }).join('');
 const num=bars?5:4;
 const xAxis=values(num+1,j=>{
  const i=Math.round((rows.length-1)*j/num);
  const x=bars?left+(right-left)*j/num:axisX(i);
  return '<text text-anchor="middle" x="'+x+'" y="'+(bottom+20)+'">'+f(bars?j/num:rows[i].x)+'</text>';
 }).join('');
 const blue='<g class="fl-a">'+paths[0]+'</g>',orange='<g class="fl-b">'+paths[1]+'</g>';
 const slowZone=bars?'<rect x="'+left+'" y="'+top+'" width="'+(right-left)/5+'" height="'+(bottom-top)+'" fill="var(--sm-blue)" opacity=".07"/>':'';
 svg.innerHTML=slowZone+yAxis+xAxis+(bars?orange+blue:blue+orange)+
  '<g class="fl-marker"><path stroke="var(--muted)" stroke-dasharray="3 4" d="M0 '+(top-8)+' V'+(bottom+5)+'"/>'+
  '<circle r="6.5" fill="var(--ember)" stroke="var(--book-bg)" stroke-width="2"/><circle r="4" fill="var(--sm-blue)" stroke="var(--book-bg)" stroke-width="1.5"/></g>';
 const marker=svg.querySelector('.fl-marker');
 return {
  move(i){
   marker.setAttribute('transform','translate('+axisX(i)+' 0)');
   marker.children[1].setAttribute('cy',axisY(rows[i].b));
   marker.children[2].setAttribute('cy',axisY(rows[i].a));
  },
  index(ratio){
   const t=(ratio*w-left)/(right-left);
   return Math.max(0,Math.min(rows.length-1,bars?Math.floor(t*rows.length):Math.round(t*(rows.length-1))));
  }
 };
}

// The sample is held fixed at 0.2, so the height ratio here is precisely
// the y value in the ratio chart. The two panels share the same cursor.
function normals(svg,rows,sigma){
 const width=Math.max(220,Math.round(svg.getBoundingClientRect().width));
 const lo=Math.min(0,...rows.map(r=>r.mu))-sigma*2.5;
 const hi=Math.max(.2,...rows.map(r=>r.mu))+sigma*2.5;
 const X=x=>5+(x-lo)*(width-10)/(hi-lo);
 const Y=(x,mu)=>67-55*Math.exp(-sq((x-mu)/sigma)/2);
 const curve=mu=>values(131,i=>{
  const x=lo+(hi-lo)*i/130;
  return (i?'L':'M')+X(x).toFixed(2)+' '+Y(x,mu).toFixed(2);
 }).join(' ');
 svg.setAttribute('viewBox','0 0 '+width+' 86');
 const sample=X(.2);
 svg.innerHTML='<path stroke="var(--rule)" d="M5 67H'+(width-5)+'"/>'+
  '<path class="fl-line fl-current"/><path class="fl-line fl-old" d="'+curve(0)+'"/>'+
  '<path stroke="var(--muted)" stroke-dasharray="3 3" d="M'+sample+' 3V68"/>'+
  '<circle cx="'+sample+'" cy="'+Y(.2,0)+'" r="5" fill="var(--ember)"/>'+
  '<circle cx="'+sample+'" r="3" stroke="var(--book-bg)" fill="var(--sm-blue)"/>'+
  '<text x="'+sample+'" y="82" text-anchor="middle">0.2</text>';
 const line=svg.querySelector('.fl-current'),point=svg.querySelectorAll('circle')[1];
 return i=>{
  line.setAttribute('d',curve(rows[i].mu));
  point.setAttribute('cy',Y(.2,rows[i].mu));
 };
}

export function mount(root,{signal,option,setLesson}={}){
 const initial=/^[1-8]$/.test(option)?Number(option)-1:0;
 root.innerHTML='<div class="fl-shell"><nav class="fl-tabs" aria-label="故障案例">'+
  experiments.map((e,i)=>'<button data-fault="'+i+'"><span>'+digits(i)+'</span>'+e.name+'</button>').join('')+
  '</nav><div class="fl-select"><select aria-label="故障案例">'+experiments.map((e,i)=>'<option value="'+i+'">'+digits(i)+'　'+e.name+'</option>').join('')+
  '</select><button aria-label="上一个案例">←</button><button aria-label="下一个案例">→</button></div><div class="fl-case"></div></div>';
 const q=s=>root.querySelector(s);
 const tabs=[...root.querySelectorAll('[data-fault]')],picker=q('select'),body=q('.fl-case');
 const navButtons=root.querySelectorAll('.fl-select button');
 let current,release;
 tabs.forEach((b,i)=>b.onclick=()=>show(i));
 picker.onchange=()=>show(+picker.value);
 navButtons.forEach((b,i)=>b.onclick=()=>show(current+(i?1:-1)));
 signal?.addEventListener('abort',()=>release?.(),{once:true});
 function show(which){
  release?.();
  current=which;picker.value=which;setLesson?.([3,7,3,3,6,9,12,11][which],which+1);
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',''+(i===which)));
  navButtons[0].disabled=!which;navButtons[1].disabled=which===experiments.length-1;
  const ex=experiments[which],quiz=ex.quiz;
  body.innerHTML=`
   <div class="fl-heading">
    <div><span class="fl-topic">${digits(which)}　${ex.topic}</span><h2>${ex.title}</h2></div>
    <p>教学模拟 · 非实测数据</p>
   </div>
   <div class="fl-stage">
    <section class="card fl-chart">
     <div class="fl-caption">${ex.measure}</div>
     <div class="fl-stats">${ex.legend.map((name,j)=>'<div><span>'+name+'</span><strong></strong></div>').join('')}</div>
     <svg class="fl-plot" role="img" aria-label="${ex.measure}随${ex.axis}的变化。可拖动下面的滑杆逐点读取。"></svg>
     ${ex.kind==='gaussian'?'<div class="fl-pdf"><span class="fl-caption">动作分布 · 虚线为旧策略，实线为新策略</span><svg role="img" aria-label="两条高斯曲线在旧动作 0.2 处的高度比等于上面的样本概率比。"></svg></div>':''}
     <div class="fl-head"><label for="fl-x">${ex.axis}</label><output for="fl-x" aria-live="off"></output></div>
     <div class="fl-play">
       <button class="primary">播放</button>
       <button aria-label="前一个点">−</button>
       <input id="fl-x" type="range" min="0" step="1">
       <button aria-label="后一个点">＋</button>
     </div>
    </section>
    <section class="card fl-panel">
     <div class="seg"><button>故障示例</button><button>对照示例</button></div>
     <p>${ex.try}</p>
     <div class="fl-params">${ex.controls.map(([name,lo,hi,step],i)=>`<div class="fl-field"><div class="fl-head"><label for="fl-p${i}">${name}</label><output for="fl-p${i}"></output></div><input id="fl-p${i}" type="range" min="${lo}" max="${hi}" step="${step}"></div>`).join('')}</div>
     <div class="fl-result"><h3></h3><p></p></div>
    </section>
   </div>
   <div class="fl-notes">
    <section class="card">
      <h3>训练日志的核查要点</h3>
      <p>${ex.evidence}</p>
      <details><summary>${ex.kind==='bars'?'期望次数':'曲线数值'}的计算方法</summary><div class="fl-formula">${ex.formula}</div><p>${ex.explain}</p></details>
      <a href="index.html#sm-${ex.lesson[0]}">回看 ${ex.lesson[1]} ↗</a>
    </section>
    <section class="card fl-quiz">
     <h3>${quiz[0]}</h3>
     <div><button>${quiz[1]}</button><button>${quiz[2]}</button></div>
     <p role="status"></p>
    </section>
   </div>`;
  const plot=q('.fl-plot'),stats=body.querySelectorAll('.fl-stats strong');
  const [run,prev,next]=body.querySelectorAll('.fl-play button');
  const presets=[...body.querySelectorAll('.fl-panel button')];
  const params=[...body.querySelectorAll('.fl-params input')];
  const probe=q('#fl-x'),xValue=q('.fl-chart output'),reason=q('.fl-result h3'),reading=q('.fl-result p');
  const answers=body.querySelectorAll('.fl-quiz button');
  answers.forEach((btn,i)=>btn.onclick=()=>{
   answers.forEach((b,j)=>b.setAttribute('aria-pressed',''+(i===j)));
   q('.fl-quiz p').textContent=(i===quiz[3]?'判断正确。':'判断有误。')+quiz[4];
  });
  let offset,pars,rows,frame=0,graph,movePDF,fullSweep;
  function jump(i){
   offset=i;probe.value=i;
   const sample=rows[i];
   prev.disabled=!i;next.disabled=i===rows.length-1;
   graph.move(i);movePDF?.(i);
   const x=f(sample.x)+(ex.unit?' '+ex.unit:'');
   xValue.value=x;probe.setAttribute('aria-valuetext',x+'，'+ex.legend[0]+' '+f(sample.a,4)+'，'+ex.legend[1]+' '+f(sample.b,4));
   stats[0].textContent=f(sample.a,4);stats[1].textContent=f(sample.b,4);
   const [title,text]=ex.read(sample,pars,rows);
   reason.textContent=title;reading.textContent=text;
   const state=[i,...pars];
   presets.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(state.every((val,k)=>val===(j?ex.contrast:ex.fault)[k]))));
   if(!frame)run.textContent=i===rows.length-1?'重播':'播放';
  }
  function redraw(){
   graph=chart(plot,ex,rows);
   if(ex.kind==='gaussian')movePDF=normals(q('.fl-pdf svg'),rows,pars[2]);
   jump(offset);
  }
  function stop(){
   if(frame)cancelAnimationFrame(frame);
   frame=0;run.textContent=rows&&offset===rows.length-1?'重播':'播放';
  }
  function update([point,...values]){
   stop();
   offset=point;pars=values;rows=ex.series(pars);probe.max=rows.length-1;
   params.forEach((p,i)=>{
    p.value=pars[i];
    const text=f(pars[i])+(' '+ex.controls[i][4]).trimEnd();
    p.previousElementSibling.querySelector('output').value=text;
    p.setAttribute('aria-valuetext',text);
   });
   redraw();
  }
  function load(example){fullSweep=true;update(example)}
  presets[0].onclick=()=>load(ex.fault);
  presets[1].onclick=()=>load(ex.contrast);
  params.forEach(p=>p.oninput=()=>update([offset,...params.map(el=>+el.value)]));
  function seek(i){fullSweep=false;stop();jump(i)}
  probe.oninput=()=>seek(+probe.value);
  prev.onclick=()=>seek(Math.max(0,offset-1));
  next.onclick=()=>seek(Math.min(offset+1,rows.length-1));
  function pointAt(event){
   const bounds=plot.getBoundingClientRect();
   seek(graph.index((event.clientX-bounds.left)/bounds.width));
  }
  plot.onpointerdown=event=>{
   if(event.button!==0)return;
   plot.setPointerCapture(event.pointerId);
   pointAt(event);
  };
  plot.onpointermove=event=>{
   if(plot.hasPointerCapture(event.pointerId))pointAt(event);
  };
  run.onclick=()=>{
   if(frame){stop();return}
   if(fullSweep||offset===rows.length-1)jump(0);
   fullSweep=false;
   const from=offset,start=performance.now(),last=rows.length-1;
   const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?10000:7200;
   run.textContent='暂停';
   const tick=now=>{
    const wanted=Math.min(last,from+Math.floor((now-start)*last/duration));
    if(wanted>offset)jump(wanted);
    if(offset>=last)stop();else frame=requestAnimationFrame(tick);
   };
   frame=requestAnimationFrame(tick);
  };
  load(ex.fault);
  let width=plot.clientWidth;
  const resize=new ResizeObserver(()=>{
   if(width!==plot.clientWidth){width=plot.clientWidth;redraw()}
  });
  resize.observe(plot);
  release=()=>{stop();resize.disconnect()};
 }
 show(initial);
}
