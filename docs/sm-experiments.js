// Small deterministic exercises. There is no downloaded model or inferred training data.
const fixed=(x,n=3)=>x.toFixed(n).replace(/^-0\.0+$/,'0.'+'0'.repeat(n));
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const blue='var(--sm-blue)',green='var(--positive)',amber='var(--ember)';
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
 title:'从落地那一拍倒着算',hint:'三步教学算例 · 第三拍结束回合。点重播，观察后面的奖励怎样影响更早的判断。',
 controls:slider('g','折扣 γ',0,1,.01,.90)+slider('l','残差衰减 λ',0,1,.01,.8),frames:()=>3,initial:2,interval:1600,
 draw({g,l},f){
  const {r,v,d,a}=advantages(g,l),t=2-f;
  const grid=range(3,i=>{
   const x=2+i*116;
   return `<g opacity="${i<t ? .55 : 1}"><rect x="${x}" y="3" width="104" height="109" rx="12" fill="var(--plate)" stroke="${i===t?blue:'none'}"/>
   ${label(x+52,23,['起步','摆腿','落地'][i])}${label(x+52,45,'r = '+fixed(r[i],1))}
   ${label(x+52,64,'V = '+fixed(v[i],1))}${label(x+52,85,'δ = '+fixed(d[i]),d[i]<0?amber:green)}
   ${label(x+52,103,i<t?'A = ?':'A = '+fixed(a[i],4),blue)}</g>`+
   (i<2?line(x+52,119,x+52,130,blue,.65)+line(x+52,130,x+168,130,blue,i<t ? .23 : 1)+label(x+110,135,'←',blue,'middle',22):'');
  }).join('');
  return [plot('从第三拍向前递推优势，当前第 '+(t+1)+' 拍',grid,144),
   [['当前 t',t],['乘数 γλ',fixed(g*l,4)],['优势 A'+t,fixed(a[t],5)]],
   'A'+t+' = '+fixed(d[t])+' + '+fixed(g*l,4)+' × '+fixed(a[t+1],5)+' ≈ '+fixed(a[t],5)+'。'+(t===2?'回合已结束，未来项为零。':t===1?(a[t]>0&&d[t]<0?'这一拍的残差为负，落地的好结果却让优势转正。':'改变 λ，观察落地对摆腿的影响。'):'把 λ 调到 0，检查 A 是否等于本拍的 δ。')];
 }
};
const gaussian={
 title:'同一个动作，在新策略下有多常见？',hint:'单轴高斯策略 · 虚线是旧策略，实线是新策略。固定样本 a = 0.30，比较两条曲线在橙线处的高度。',
 controls:slider('mu','均值 μ',-.05,.45,.01,.2)+slider('sd','标准差 σ',.04,.25,.01,.1),
 frames:()=>51,initial:25,interval:60,
 advance(p,f){p.mu=+(-.05+f*.01).toFixed(2)},
 draw({mu,sd}){
  const x=v=>30+(v+.3)*300,y=v=>140-v*12,old=v=>density(v,.2,.1),now=v=>density(v,mu,sd);
  const xs=range(201,i=>i*.005-.3),p=now(.3),ratio=p/old(.3);
  const body=[0,5,10].map(t=>line(30,y(t),330,y(t))+label(19,y(t)+4,t)).join('')+
   [-.2,0,.2,.4,.6].map(v=>label(x(v),158,fixed(v,1))).join('')+
   curve(xs,x,y,old,green,true)+curve(xs,x,y,now,blue)+line(x(.3),14,x(.3),140,amber,1)+dot(x(.3),y(old(.3)),green)+dot(x(.3),y(p),blue)+
   label(34,15,'概率密度',blue,'start')+label(327,15,'a = 0.30',amber,'end');
  return [plot('高斯概率密度随均值和标准差改变',body),[['旧密度',fixed(old(.3))],['新密度',p<.001?'<0.001':fixed(p)],['密度比 ρ',ratio<.001?'<0.001':fixed(ratio)]],
   'log π新(a) = '+fixed(Math.log(p))+'。'+(Math.abs(ratio-1)<.00001?'两条曲线在样本处等高。把均值改为 0.30 再减小 σ。':ratio>1?'同一个样本在新分布下更常见。密度可以大于 1，区间下的面积才是概率。':'这个样本变得更少见。固定它，试试减小 σ 会怎样。')];
 }
};
const clipping={
 title:'哪个方向会停止增加收益？',hint:'虚线为 ρA，蓝线为取较小值后的代理目标。橙线指向当前样本，浅色区域是裁剪区间。',
 controls:toggles(['正优势 +0.4','负优势 −0.4'])+slider('rho','概率密度比 ρ',.4,1.6,.01,1.30)+slider('eps','裁剪宽度 ε',.05,.4,.01,.2),
 frames:()=>61,initial:45,interval:65,advance(p,f){p.rho=+(.4+f*.02).toFixed(2)},
 draw({rho,eps},f,choice){
  const a=choice?-.4:.4,x=v=>34+(v-.4)*240,y=v=>(choice?12:140)-v*188;
  const xs=range(121,i=>.4+i*.01),score=r=>surrogate(r,a,eps),flat=choice?rho<1-eps:rho>1+eps;
  const body=`<rect x="${x(1-eps)}" y="10" width="${2*eps*240}" height="132" rx="6" fill="${green}" opacity=".12"/>`+
    [0,.2,.4,.6].map(k=>{const v=choice?-k:k;return line(34,y(v),322,y(v))+label(29,y(v)+4,fixed(v,1),'currentColor','end')}).join('')+
    [.4,1-eps,1+eps,1.6].map(v=>label(x(v),160,fixed(v,2))).join('')+
    line(x(1),11,x(1),140,'currentColor',.45,true)+curve(xs,x,y,r=>r*a,green,true)+curve(xs,x,y,score,blue)+
    line(x(rho),10,x(rho),140,amber,1)+dot(x(rho),y(score(rho)),blue);
  return [plot('PPO 裁剪目标随密度比变化',body),[['原目标',fixed(rho*a)],['取较小值',fixed(score(rho))],['对 ρ 的斜率',Math.abs(rho-(choice?1-eps:1+eps))<1e-8?'折点':flat?'0':fixed(a,1)]],
    flat?'进入平坦段。仅看这一项，继续向有利方向移动已没有额外收益。':(choice?'负优势只在左侧变平。提高坏动作的概率仍会降低目标。':'正优势只在右侧变平。降低好动作的概率仍会降低目标。')];
 }
};

const rollout={
 title:'模型在学下一步，还是策略在学怎么走？',hint:'切换两条训练路径。每格是一拍，蓝色表示前向计算，橙色表示损失或回报的梯度。这里显示计算顺序。',
 controls:toggles(['训练世界模型','训练策略']),frames:c=>c?33:15,initial:0,interval:355,
 draw(p,f,c){
  const n=c?16:7,back=f>n,t=back?2*n-f:f,dx=308/n,at=i=>16+dx*i;
  const steps=range(n+1,i=>`<circle cx="${at(i)}" cy="89" r="${i===t?7:4}" fill="${i===t&&back?amber:i<=Math.min(f,n)?blue:'var(--rule)'}"/>`+
   (i===0||i===n||(!c||i%4===0)?label(at(i),114,c?'t'+i:95+i):'')).join('');
  const body=label(8,17,c?'初态来自经验池 · 其后重新决策':'8 行同回合日志 · 记录动作固定',blue,'start')+
   label(8,42,c?'Actor → 动作 → 动力学 → 奖励':'日志动作 → 动力学 → 与下一行比较','currentColor','start',14)+
   line(16,89,324,89)+line(16,89,at(Math.min(f,n)),89,blue,1)+steps+
   (back?line(324,64,at(t),64,amber,1)+label(at(t),69,'←',amber,'middle',20):label(at(t),70,'↓',blue,'middle',17))+
   label(8,145,back?(c?'← 对动作求导，更新 Actor':'← 对模型参数求导，更新动力学'):(c?'由预测状态闭环展开':'用预测状态接着走，核对每一步'),back?amber:green,'start',13);
  let explain;
  if(!f)explain=c?'回放只给起点。16 次动作都由当前策略根据各自的观测重新计算。':'从第 95 行的状态出发。第 102 行是最后一个监督目标，不能凭空再走一步。';
  else if(back)explain=c?'世界模型参数冻结，但它对输入的导数仍在。回报经后续状态回到当前动作，最终更新共享的 Actor。':'把每步对照误差汇总再求导。这条路径只训练预测器，日志动作不会得到策略更新。';
  else if(c)explain=t===16?'最后一个预测状态交给 Critic 估计窗口之后的价值。下一步看梯度如何传回。':'Actor 读取第 '+(t-1)+' 步的状态，模型预测第 '+t+' 步。奖励也参与反传。';
  else explain='输入第 '+(94+t)+' 帧的日志动作和'+(t===1?'真实初态':'上一步的预测状态')+'，用第 '+(95+t)+' 帧记录检验预测。';
  return [plot('训练路径时间轴，'+explain,body,158),[['前向步数',Math.min(n,f)+' / '+n],['覆盖时间',Math.min(n,f)*20+' ms'],['当前位置',back?'反传 · '+t:'前向 · '+t]],explain];
 }
};

const bptt={
 title:'切断一条梯度路径',hint:'两步标量模型 · 蓝色为状态，橙色为梯度。切换中间状态是否 detach，再观察同一个 k 收到的两项贡献。',
 controls:toggles(['完整反传','截断 x₁'])+slider('k','反馈增益 k',0,1.8,.01,.4),frames:()=>5,initial:4,interval:1150,
 draw({k},f,cut){
  const {b,x2,loss,grad}=feedback(k,cut),part=-.5*b*x2;
  const body=[1,b,x2].map((x,i)=>{
    const u=55+115*i;
    return `<rect x="${u-47}" y="9" width="94" height="55" rx="10" fill="var(--plate)" stroke="${f===i?blue:'none'}"/>`+
     label(u,30,['起点 x₀','一步 x₁','两步 x₂'][i])+label(u,51,f>=i?fixed(x,4):'…',blue)+
     (i?label(u-57.5,41,'→',blue,'middle',17):'');
  }).join('')+label(169,88,'共享参数 k = '+fixed(k,2),'currentColor','middle',13)+
  [0,1].map(i=>{const x=112+i*116,visible=f>=4-i;
   return line(x,99,x,116,visible?amber:'currentColor',visible?1:.15)+label(x,134,visible?(cut&&!i?'断开':fixed(part,5)):'…',amber)+label(x,153,i?'第二次使用':'第一次使用');
  }).join('');
  return [plot('共享反馈系数的两次梯度贡献',body,164),[['末端损失',f>=2?fixed(loss,5):'…'],['梯度合计',f>=4?fixed(grad,5):'…'],['更新后的 k',f>=4?fixed(k-.1*grad,5):'…']],
   ['从 x₀ = 1 开始。每步都乘以 b = 1 − 0.5k。','前向计算只用当前 k。截断梯度不会改变 x₁ 的数值。','损失等于 x₂² / 2。接下来分别算两次使用 k 的贡献。','第二次决策贡献 −0.5 × x₁ × x₂。',cut?'x₁ 被当成常量，第一次决策的贡献丢失。前向数值没变，但梯度只剩一半。':'两个贡献相加。用学习率 0.1 做一次梯度下降，再与下文的有限差分核对。'][f]];
 }
};
// The frozen inference graph and training-only networks share a visual vocabulary.
// One dot stands for a group of channels. The labels give exact layer widths.
export const networks=[
 {name:'目标编码',widths:[710,512,256,128,32],input:'未来十个时刻按字段展开，目标归一化后，每个环境一行 710 列。',output:'末端再过 tanh，得到 32 维的目标编码 z。把它移到解码器的前 32 列。'},
 {name:'动作解码',widths:[135,512,256,128,31],input:'把目标编码 32 和归一化后的身体观测 103 拼在一起，左膝角的列索引是 45（从 0 开始）。',output:'线性输出 31 个动作。取左膝输出（索引 3）乘 π/4，再加零位，得到左膝目标角。'},
 {name:'Critic',widths:[817,256,128,1],input:'当前状态 72、完整目标 710 和仿真上下文 35。它不读 Actor 已压缩的目标编码。',output:'每个环境给出一个价值估计，用于补上想象窗口之后的收益。Play 无需调用它。'},
 {name:'动力学',widths:[138,512,512,256,37],input:'归一化状态 72、处理并归一化的目标角 31、仿真上下文 35。这里不接收未来十帧。',output:'线性层输出一拍的 37 个速度增量。先积分得到下一状态，再用正运动学和参考动作算分。'}
];
export function sizes(widths){
 return widths.map((out,i)=>i?out*(widths[i-1]+(i===widths.length-1?1:3)):0);
}
const network={
 title:'同一拍数据，四条网络路径',hint:'玄盾 B93 · 选一个模块，逐层看 64 个环境的张量如何变化。数字标注实际宽度，圆点只示意分组。',
 controls:toggles(networks.map(n=>n.name)),frames:c=>networks[c].widths.length,initial:0,interval:1550,
 draw(p,f,c){
  const {widths:w,input,output}=networks[c],layers=sizes(w),last=w.length-1;
  const points=w.map((n,i)=>range(n===1?1:Math.min(7,Math.round(Math.log2(n))),i=>i));
  const coord=(i,k)=>[25+i*(290/last),83+(k-(points[i].length-1)/2)*15];
  let wires='',nodes='';
  for(let i=0;i<w.length;i++){
   const active=i===f,col=active?blue:i<f?green:'var(--muted)',cx=coord(i,0)[0];
   if(active)nodes+=`<rect x="${cx-24}" y="3" width="48" height="158" rx="11" fill="${blue}" opacity=".09"/>`;
   nodes+=label(cx,21,i===0?'输入':i===last?'输出':'隐藏 '+i,col)+label(cx,153,w[i],col,'middle',14);
   for(let k=0;k<points[i].length;k++){
    const [x,y]=coord(i,k);
    if(i>0)for(let j=0;j<points[i-1].length;j++){
     wires+=line(...coord(i-1,j),x,y,col,active ? .26 : .075);
    }
    nodes+=`<circle cx="${x}" cy="${y}" r="4.3" stroke="${col}" fill="${active?blue:'var(--surface)'}" stroke-width="1.45"/>`;
   }
  }
  const info=!f?input:f===last?output:'权重 ['+w[f]+', '+w[f-1]+'] 先做线性变换，再做层归一化和 GELU。参数数目为 '+w[f]+' × ('+w[f-1]+' + 1 + 2)，其中 1 表示偏置，2 表示增益和偏移。';
  return [plot(networks[c].name+' 模块，层宽 '+w.join('、')+'。'+info,wires+nodes,165),
   [['当前张量','64 × '+w[f]],['本层参数',layers[f].toLocaleString('en-US')],['模块参数',layers.reduce((a,b)=>a+b,0).toLocaleString('en-US')]],info];
 }
};

const demos={network,rl:gae,actor:gaussian,ppo:clipping,wm:rollout,bptt};
export function mountExperiment(host,id,signal){
 const d=demos[id];
 host.innerHTML=`<div class="viz-head"><h2>${d.title}</h2></div><div class="sx" data-demo="${id}">
 <p class="sx-hint">${d.hint}</p><div class="sx-params">${d.controls}</div>
 <div class="sx-plot"></div><div class="sx-facts"></div>
 <div class="sx-nav"><button type="button" data-play></button><button type="button" data-step>单步</button>
 <input type="range" min="0" step="1" aria-label="动画进度" data-seek><button type="button" data-reset>重置</button></div>
 <p class="sx-explain"></p></div>`;
 const get=s=>host.querySelector(s),inputs=[...host.querySelectorAll('[data-param]')],choices=[...host.querySelectorAll('[data-choice]')];
 const play=get('[data-play]'),seek=get('[data-seek]'),params={};
 let choice=0,frame=d.initial,timer=null;
 function paint(){
  for(const el of inputs){
   el.value=params[el.dataset.param];
   el.previousElementSibling.textContent=fixed(+el.value,2);
  }
  choices.forEach((el,i)=>el.setAttribute('aria-pressed',i===choice));
  play.textContent=timer?'暂停':frame===d.frames(choice)-1?'重播':'播放';
  seek.max=d.frames(choice)-1;seek.value=frame;
  const [svg,measures,text]=d.draw(params,frame,choice);
  get('.sx-plot').innerHTML=svg;get('.sx-facts').innerHTML=facts(measures);get('.sx-explain').textContent=text;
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
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();paint()}},{signal});
 signal.addEventListener('abort',stop,{once:true});
 reset();
}
