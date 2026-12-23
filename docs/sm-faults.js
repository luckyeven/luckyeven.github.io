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
  name:'站着不迈步',topic:'奖励设计',lesson:['3','03 · 观测与奖励'],
  title:'发了前进指令，为什么站着得分更高？',
  try:'同一拍只比较两种动作。把起步代价往左拖，找出机器人迈步更划算的分界线。',
  axis:'起步代价 λ',unit:'',measure:'单拍奖励',legend:['跟上指令','站立'],
  controls:[['指令速度 c',.1,.8,.05,'m/s']],fault:[85,.4],contrast:[20,.4],
  series:([c])=>values(101,i=>({x:i/100,a:1-i/100,b:Math.exp(-sq(c/.4))})),
  read:({a,b},[c])=>[best(a,b,'迈步得分更高','站着得分更高'),
    '目标为 '+f(c)+' m/s 时，迈步多拿 '+f(1-b)+' 分的跟踪奖励。起步代价超过这个数，站立就会胜出。'],
  formula:'R = exp[−((v − c) / 0.4)²] − λ I(迈步)',
  explain:'站立时 v = 0，指示量 I 为 0。迈步时假设速度恰好达到 c，I 为 1。两项相等时 λ = 1 − exp[−(c / 0.4)²]。这里只算一拍。多步任务还要考虑后续回报和摔倒代价。',
  evidence:'固定指令，分别回放站立和迈步。把每项奖励乘上它的实际权重，再比较整段累计值。若站立总分已经更低，转查策略是否探索过起步动作。',
  quiz:['把速度目标调得很小，站立的跟踪分会怎样？','更高','更低',0,'v = 0 与目标更近，指数里的平方误差减小。']
 },
 {
  name:'步态僵硬',topic:'AMP',lesson:['amp','07 · AMP 判别器'],
  title:'走得准的那几步，为什么双臂几乎不摆？',
  try:'两段候选步态的速度跟踪分分别为 0.96 和 0.78。提高风格权重，再试着让判别器给两段动作相同的分数。',
  axis:'风格权重 α',unit:'',measure:'混合奖励',legend:['自然摆臂','双臂僵硬'],
  controls:[['自然摆臂的 D 分数',-1,1,.05,''],['僵硬步态的 D 分数',-1,1,.05,'']],
  fault:[10,.5,-.6],contrast:[50,.5,-.6],
  series:([d1,d2])=>values(101,i=>{const x=i/100;return {x,a:(1-x)*.78+x*amp(d1),b:(1-x)*.96+x*amp(d2)}}),
  read:({a,b},[d1,d2])=>{
   const gap=amp(d1)-amp(d2);
   return [best(a,b,'自然摆臂领先','僵硬步态领先'),
    '两段的风格分为 '+f(amp(d1))+' 和 '+f(amp(d2))+'。'+(gap>0?'两者同分时 α 约为 '+f(.18/(gap+.18))+'。再往上调，自然摆臂就能补回 0.18 的任务分差。':'判别器没有给自然摆臂更高的风格分。只提高 α，无法让它领先。')];
  },
  formula:'S(d) = max(0, 1 − (d − 1)² / 4)\nR = (1 − α) R任务 + α S(d)',
  explain:'沿用第 7 课的 AMP 风格奖励。用自然步态的总分减去僵硬步态的总分，得到 −0.18(1 − α) + α(S自然 − S僵硬)。这里把两段动作和判别器都固定，实际训练中两者都在变。',
  evidence:'按相近速度配对动作，检查肩、肘特征有没有传给判别器，示范中是否包含自然摆臂。再比较加权后的风格分和速度分。B93 动作跟踪课程没有这张判别器。',
  quiz:['若 D 只看下肢，两段动作仅上肢不同，它能区分吗？','可以','不能',1,'输入完全相同，固定的确定性判别器会给出相同分数。']
 },
 {
  name:'慢走学不会',topic:'命令采样',lesson:['3','03 · 观测与奖励'],
  title:'抽了 1,000 次速度命令，真正练到几次慢走？',
  try:'把低速命令调到 60%，先别动置零阈值。再把阈值降到 0.05 m/s，观察最左边四档。',
  axis:'速度档中心',unit:'m/s',measure:'预计次数 / 千次采样',legend:['保留为行走','最初抽到'],kind:'bars',
  controls:[['低速命令占比',0,100,5,'%'],['低于此速度就置零',0,.3,.05,'m/s']],
  fault:[2,20,.2],contrast:[2,60,.05],
  series:([p,cut])=>values(20,i=>{
   const b=i<4?10*p/4:10*(100-p)/16;
   return {x:(i+.5)/20,a:(i+.5)/20<cut?0:b,b};
  }),
  read:(_,params,rows)=>{
   const total=rows.slice(0,4).reduce((s,r)=>s+r.a,0);
   return ['每千次保留 '+f(total)+' 次慢走',
    '原本抽到 '+f(10*params[0])+' 次低于 0.2 m/s 的命令。'+(total===0?'当前没有慢走样本。先检查置零阈值和采样占比。':'约有 '+f(10*params[0]-total)+' 次被改成站立。再按实际执行的控制帧统计训练量。')];
  },
  formula:'每个低速档期望次数 = 1,000 × p / 4\n每个其余档期望次数 = 1,000 × (1 − p) / 16',
  explain:'把 0 到 1 m/s 分成 20 档，每档宽 0.05 m/s。先按概率 p 选择前四档或按 1 − p 选其余档，再在组内均匀抽取。低于阈值的命令全部改为 0。蓝柱叠在橙柱上，柱高是期望次数，可以有小数。站立不计入行走柱。',
  evidence:'记录指令生成后、置零后、送入策略前的三份直方图。命令保持时间不同时，另按控制帧计数。若低速已经覆盖，单独测从站立起步和从快走减速。',
  quiz:['置零阈值为 0.2 m/s 时，把低速采样占比加倍会怎样？','仍没有慢走命令','慢走机会加倍',0,'整个低速区间都被置零，采样权重再大也没有用。']
 },
 {
  name:'原地不转向',topic:'静止条件',lesson:['3','03 · 观测与奖励'],
  title:'线速度是零，机器人就应该站住吗？',
  try:'保持线速度为 0，拖动转向指令。观察站立罚分在哪个转速归零。',
  axis:'转向指令 |ω|',unit:'rad/s',measure:'转动时扣掉的站立分',legend:['同时检查转速','只看线速度'],kind:'step',
  controls:[['线速度大小 |v|',0,.2,.01,'m/s'],['静止转速阈值',.05,.6,.05,'rad/s']],
  fault:[35,0,.5],contrast:[35,0,.1],
  series:([v,yaw])=>values(101,i=>({x:i/100,a:+(v<.1&&i/100<yaw),b:+(v<.1)})),
  read:({a,b},[v,yaw])=>[!b?'线速度已达到行走阈值':a?'两种判定都要求站立':'新判定放开了转向',
    '两种规则都以 |v| < 0.1 m/s 为前提。'+(b?'转速达到 '+f(yaw)+' rad/s 时，蓝线停止扣分。':'当前 |v| = '+f(v)+' m/s，两种规则都不扣站立分。')],
  formula:'原规则 I = [|v| < 0.1]\n新规则 I = [|v| < 0.1] × [|ω| < ω₀]',
  explain:'方括号里的条件满足时取 1，否则取 0。假设实际转动时关节偏离站姿的代价为 1，图中显示罚分大小。解除站立罚分只是消除一个冲突，转动是否有收益还要看转速跟踪奖励。',
  evidence:'记录转向指令、实际偏航角速度和站立项掩码。原地转向时若站立项已关闭，检查指令坐标系、转向奖励和左右脚接触。不要把 m/s 与 rad/s 直接合成同一个阈值。',
  quiz:['旧规则下，线速度为零时把转速命令加倍能解除扣分吗？','可以','不能',1,'旧规则没有读取转速命令。']
 },
 {
  name:'PPO 更新过猛',topic:'策略优化',lesson:['ppo','06 · 策略梯度与裁剪'],
  title:'概率比还在 1 附近，策略为什么已经变了？',
  try:'旧均值为 0，抽到动作 0.2，优势为 1。先看第一步的概率比和 KL 散度，再降低学习率重算。',
  kind:'gaussian',axis:'更新次数',unit:'次',measure:'新旧策略密度比',legend:['样本概率比 ρ','正优势上界'],
  controls:[['学习率 η',.001,.12,.001,''],['裁剪宽度 ε',.05,.4,.05,''],['探索标准差 σ',.15,.4,.01,'']],
  fault:[1,.08,.2,.2],contrast:[1,.005,.2,.2],series:clipped,
  read:({a,b,mu,kl,x},[rate,eps,sigma])=>[
   '均值 '+f(mu)+'，KL = '+f(kl),
   x===0?'还没更新。初始梯度上升方向为 0.2 / σ²，第一步均值会到 '+f(rate*.2/sq(sigma))+'。':
   Math.abs(a-1)<1e-9&&kl>.01?'动作 0.2 到新旧均值的距离相同，样本密度没变。两条高斯曲线的中心却隔了 '+f(Math.abs(mu/sigma))+' 个标准差。':
   a>=b?'这个正优势样本进入裁剪平台，下一次更新对均值的贡献为零。':
   '均值已经移动了 '+f(Math.abs(mu/sigma))+' 个标准差。'+(mu>.2?'上一步越过了动作 0.2，下一步的梯度会把均值往回拉。':'该样本仍能改变均值。')],
  formula:'ρ = exp[(0.2² − (0.2 − μ)²) / (2σ²)]\nΔμ = η ρ (0.2 − μ) / σ²   当 ρ < 1 + ε\nKL(旧 ‖ 新) = μ² / (2σ²)',
  explain:'只训练一维高斯的均值，使用单个样本做梯度上升。正优势为 1，目标是 min(ρ, 1 + ε)，达到上界后取平台侧的零梯度。KL 比较整个分布，ρ 只比较抽中的一个动作。这个例子可以解释大步更新的风险，不能据此预测训练会在哪一轮崩溃。',
  evidence:'一起查看整批 KL、被裁剪的样本占比、策略标准差和梯度范数。固定同一批数据减少优化轮数，或单独降低学习率，逐次比较。这里的单样本学习率不能照搬到网络训练。',
  quiz:['把 ε 调小，能否保证第一次均值更新一定更小？','不能保证','一定会',0,'第一次更新前 ρ = 1，任意正的 ε 都使这个样本处在未裁剪区。']
 },
 {
  name:'预测越走越偏',topic:'世界模型',lesson:['5','09 · 世界模型的输入输出'],
  title:'每步只差一点，连续预测 16 步会差多少？',
  try:'把误差传递系数调到 1，比较第 1 步和第 16 步。再试 0.9 和 1.05，看偏差如何累积。',
  axis:'预测步数',unit:'步',measure:'关节角误差（°）',legend:['接着预测','每步喂真值'],
  controls:[['单步偏差 b',0,.5,.01,'°'],['误差传递系数 g',.8,1.1,.01,'']],
  fault:[16,.15,1.05],contrast:[16,.15,.9],
  series:([bias,gain])=>{
   let error=0;
   return values(33,k=>{if(k)error=gain*error+bias;return {x:k,a:error,b:k?bias:0}});
  },
  read:({x,a,b},[,g])=>['第 '+x+' 步相差 '+f(a)+'°',
   !x?'两种预测从同一个真实姿态开始。':b===0?'初值和每步偏差都是零，系数再大也不会凭空产生误差。':
   '相当于单步误差的 '+f(a/b,2)+' 倍。'+(g===1?'同向偏差逐步相加。':g<1?'早先的误差逐步衰减，长期会趋近 '+f(b/(1-g))+'°。':'早先的误差在后续预测中继续放大。')],
  formula:'e₀ = 0，eₖ₊₁ = g eₖ + b\neₖ = b (1 + g + … + gᵏ⁻¹)',
  explain:'只看一个关节，假设每步偏差方向不变。用真实姿态重新起算，相当于每步都把输入误差清零。接着预测则把上一步的误差带下去。这里用角度递推演示，真实 B93 学的是速度增量，再通过积分得到姿态。',
  evidence:'用同一段保留动作、相同初始状态和动作序列，对比单步和自由展开的误差。按预测步长、落脚与腾空阶段分组。若误差从第一步就大，先查坐标系、归一化和控制周期。',
  quiz:['当 g = 1、b = 0.1° 时，连续 16 步的误差是多少？','0.1°','1.6°',1,'每次增加 0.1°，总计 16 × 0.1°。']
 },
 {
  name:'仿真稳，实机摔',topic:'执行器',lesson:['8','12 · Sim2Sim 验收'],
  title:'理想力矩已经换方向，电机还在往哪边推？',
  try:'看 250 ms 附近的过零点。分别把纯延迟、摩擦死区和执行器时间常数调到零，找出哪项改变时序。',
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
  quiz:['把死区设为 0，能否抵消纯延迟？','不能','可以',0,'消除死区只能改变幅值和零输出区间，时间平移依旧存在。']
 },
 {
  name:'损失降，表现差',topic:'验收指标',lesson:['7','11 · 训练与选权重'],
  title:'预测损失在下降，为什么落脚反而更差？',
  try:'训练集中，落脚只占 5%。先观察第 0 和第 20 份存档，再调高落脚样本占比，看总误差能否揭示问题。',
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
  quiz:['只重新加权已有样本，模型的落脚预测会变吗？','会','不会',1,'统计口径变了，预测参数和策略仍是原来的。']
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
     ${ex.kind==='gaussian'?'<div class="fl-pdf"><span class="fl-caption">动作分布 · 橙色为旧策略，蓝色为新策略</span><svg role="img" aria-label="两条高斯曲线在旧动作 0.2 处的高度比等于上面的样本概率比。"></svg></div>':''}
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
      <h3>回到训练日志，先查什么？</h3>
      <p>${ex.evidence}</p>
      <details><summary>${ex.kind==='bars'?'这些次数':'这两条曲线'}怎么算？</summary><div class="fl-formula">${ex.formula}</div><p>${ex.explain}</p></details>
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
   q('.fl-quiz p').textContent=(i===quiz[3]?'答对了。':'再想一下。')+quiz[4];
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
