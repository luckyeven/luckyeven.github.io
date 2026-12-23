// One sample, fixed at collection. All columns are recomputed from the same
// input so going backwards restores both the weights and the recorded data.
const fmt=(x,n=6)=>Number(x.toFixed(n)).toString().replace('-','−');
const row=(name,before,gradient,after,back,step,precision=6)=>
 ({name,before,gradient,after,back,step,precision});

export function ppoStep(reward){
 const h=.5, a=.4, w=.4, ell=Math.log(.1), u=1.2;
 const mu=w*h, sigma=Math.exp(ell), v=u*h, A=reward-v;
 // At the behaviour policy the ratio is 1. Both branches agree.
 const gw=-A*(a-mu)*h/sigma**2;
 const ge=-A*(((a-mu)/sigma)**2-1);
 const gu=(v-reward)*h, nw=w-.005*gw, ne=ell-.005*ge, nu=u-.1*gu;
 return {rows:[row('策略 w',w,gw,nw,1,2),row('探索 ℓ',ell,ge,ne,1,2),row('价值 u',u,gu,nu,1,3)],
  text:[
   '旧策略的均值为 0.2，标准差为 0.1，采样动作为 0.4。终点价值为 0，优势等于 '+fmt(reward)+' − 0.6 = '+fmt(A)+'。固定采样动作和价值目标。',
   '反传得到三项梯度。策略损失为 '+fmt(-A)+'，价值损失为 '+fmt(A*A/2)+'。策略与价值网络的参数均保持原值。',
   '策略参数沿负梯度更新，学习率为 0.005。重新计算后均值为 '+fmt(nw*h)+'，标准差为 '+fmt(Math.exp(ne))+'。价值权重仍为 1.2。',
   '价值网络的学习率是 0.1，更新后估值为 '+fmt(nu*h)+'。'+(Math.abs(A)<1e-10?'奖励等于旧估值。本例不含熵奖励，三项梯度均为零。':'将奖励调至 0.6，验证零优势下的参数更新量。')
  ]};
}
export function ampStep(task){
 const xm=.5, xp=-.5, w=.1, b=.05, dm=w*xm+b, dp=w*xp+b;
 const style=Math.max(0,1-(dp-1)**2/4),r=.5*(task+style),v=.7,A=r-v;
 const gw=2*(dm-1)*xm+2*(dp+1)*xp+10*w,gb=2*(dm-1)+2*(dp+1);
 const nw=w-.1*gw,nb=b-.1*gb,nextD=nw*xp+nb,mu=.2,gmu=-A*(.3-mu)/.1**2;
 return {rows:[row('判别 w',w,gw,nw,1,2),row('判别 b',b,gb,nb,1,2),row('价值 V',v,-A,v+.1*A,3,4),row('策略 μ',mu,gmu,mu-.01*gmu,3,5)],
  text:[
   '采样时判别器对策略动作的评分为 '+fmt(dp)+'。风格奖励为 '+fmt(style)+'，与任务分各占一半，存下的总奖励为 '+fmt(r)+'。',
   '示范目标是 +1，策略目标是 −1。两项拟合损失和梯度惩罚只对判别器求导。V 和 μ 不参与本次求导。',
   '判别器更新后，同一对策略帧的新评分为 '+fmt(nextD)+'。本批次仍使用采样时记录的奖励 '+fmt(r)+'。',
   '本次动作后回合结束。使用旧估值计算优势 '+fmt(r)+' − 0.7 = '+fmt(A)+'。V 和 μ 的梯度由该优势决定，判别器参数保持更新后的数值。',
   '用固定总奖励拟合价值。V 现在为 '+fmt(v+.1*A)+'。策略更新使用的优势仍为 '+fmt(A)+'，分数没有重新计算。',
   '均值更新到 '+fmt(mu-.01*gmu)+'。'+(Math.abs(A)<1e-10?'优势为零，均值和估值均保持不变。':'任务分跨过 0.65 时，策略梯度改变符号，判别器的更新量保持不变。')
  ]};
}
export function wmStep(error){
 const w=.4,h=.5,c=.02*9/16,scale=.1;
 const loss=(error/scale)**2/(7*74),d=2*error/(scale**2*7*74);
 const grad=d*c*h, nw=w-.0002*grad/(Math.abs(grad)+1e-8);
 const after=error+(nw-w)*c*h;
 return {rows:[row('末层 w',w,grad,nw,1,2,9)],
  text:[
   '仅保留第七拍左膝角的误差项。速度增量为 0.2 rad/s，角度误差为 '+fmt(error)+' rad，对总损失的贡献是 '+fmt(loss,9)+'。',
   '损失对角度的导数为 '+fmt(d,9)+'。经过积分乘 0.01125，再乘隐藏值 0.5，得到权重梯度 '+fmt(grad,9)+'。这里用的是采集时记录的动作，Actor 不参与本次反传。',
   '按 Adam 的第一步更新末层。'+(grad?'学习率是 0.0002，实际改变量为 '+fmt(nw-w,9)+'。':'这条路径没有误差，也没有历史动量，所以权重不变。')+'前六步和其余输入都保持固定。',
   '新速度增量为 '+fmt(nw*h,9)+' rad/s，新误差为 '+fmt(after,9)+' rad。'+(grad?'把误差调成相反数，观察更新方向。':'把误差改到零的任一侧，再观察更新方向。')
  ]};
}
const cases={
 ppo:{title:'末拍奖励对策略与价值更新的影响',name:'末拍奖励',min:0,max:1.2,step:.1,value:1,compute:ppoStep,
   names:['采样','反传','更新策略','更新价值'],hint:'选取一个终止样本。调整奖励，比较策略与价值网络的参数变化。'},
 amp:{title:'判别器更新后保留采样奖励',name:'任务分',min:0,max:1,step:.05,value:.8,compute:ampStep,
   names:['记分','D 反传','更新 D','算梯度','更新价值','更新策略'],hint:'固定两对运动样本，只改变这一次的任务分。'},
 wm:{title:'左膝误差对单个权重的梯度',name:'末步误差（rad）',min:-.02,max:.02,step:.001,value:.01,compute:wmStep,
   names:['预测','反传','更新','复算'],hint:'只保留末步这一条误差路径，按 Adam 首次更新计算。'}
};
// Keep the old sample in place. Only the parameters whose optimizer has
// stepped are used to draw the new distribution, scores and prediction.
const metric=(label,initial,now,span,unit='')=>({label,initial,now,span,unit});
export function weightPicture(id,number,index){
 const {rows}=cases[id].compute(number);
 const values=rows.map(r=>index>=r.step?r.after:r.before);
 const active=rows.filter(r=>index===r.step||index===r.back);
 const status=index===0?'参数保持原值':!active.length?'用新权重再预测一次':
  index===active[0].back?'算出梯度，尚未写入':active.every(r=>Math.abs(r.after-r.before)<1e-12)?'梯度为零，参数不动':
  '本步更新了'+active.map(r=>r.name).join('、');
 if(id==='ppo'){
  const [w,ell,u]=values,mu=w*.5,sigma=Math.exp(ell);
  const density=(m,s)=>Math.exp(-.5*((.4-m)/s)**2)/s;
  const ratio=density(mu,sigma)/density(.2,.1);
  return {status,mu,sigma,metrics:[metric('估值 V',.6,u*.5,.016)],
   caption:'均值 '+fmt(mu)+' · 动作 0.4 的密度比 '+fmt(ratio,3)};
 }
 if(id==='amp'){
  const [w,b,v,mu]=values;
  return {status,metrics:[metric('示范分 D',.1,w*.5+b,.085),metric('策略分 D',0,-w*.5+b,.085),metric('策略均值 μ',.2,mu,.035)],
   caption:'已存奖励 '+fmt((number+.75)/2)+' 保持不变 · 估值 '+fmt(v)};
 }
 const [w]=values;
 const displacement=(w-.4)*.5*.01125;
 return {status,metrics:[metric('权重变化',0,(w-.4)*1e6,210,'×10⁻⁶'),metric('角度修正',0,index===3?displacement*1e6:0,1.2,'μrad')],
  caption:index<3?'原始误差 '+fmt(number*1e6)+' μrad · 复算时才改变预测':'复算误差 '+fmt((number+displacement)*1e6,3)+' μrad · 1 μrad = 10⁻⁶ rad'};
}
function pictureView(id,el){
 const curve=Array.from({length:101},(_,j)=>{
  const x=(j-50)/15;
  return (j?'L':'M')+(x*50).toFixed(2)+' '+(-48*Math.exp(-x*x/2)).toFixed(3);
 }).join('');
 el.innerHTML=`<div class="wl-motion-head"><b></b><button type="button" data-wl-play>播放</button></div>
 ${id==='ppo'?`<svg role="img" viewBox="0 0 320 95" aria-label="灰虚线是采样时的分布，实线是当前策略，竖线是已采样的动作">
 <path d="M8 71H312" stroke="var(--rule)"/><path d="M260 24V71" stroke="var(--nn-pin)" stroke-dasharray="4 2"/>
 <g transform="translate(160 71)"><path class="wl-curve" d="${curve}" stroke="var(--nn-front)" stroke-width="3" fill="none"/>
 <path d="${curve}" stroke="var(--muted)" stroke-width="1.7" stroke-dasharray="4 4" fill="none"/></g>
 <g font-size="12" fill="var(--muted)"><text x="8" y="16">虚线 · 旧策略</text><text x="8" y="34" fill="var(--nn-front)">实线 · 当前</text><text x="260" y="16" fill="var(--nn-pin)" text-anchor="middle">旧动作 0.4</text>
 ${[0,.2,.4].map(a=>`<text x="${60+a*500}" y="89" text-anchor="middle">${a}</text>`).join('')}</g></svg>`:''}
 <div class="wl-meters"></div><div class="wl-intro">中线是初值，左减右增。每行刻度不同。</div><div class="wl-caption"></div>`;
 return (value,index)=>{
  const {status,mu,sigma,metrics,caption}=weightPicture(id,value,index);
  el.querySelector('b').textContent=status;
  el.querySelector('.wl-caption').textContent=caption;
  if(id==='ppo')el.querySelector('.wl-curve').style.transform=`translateX(${(mu-.2)*500}px) scale(${sigma/.1},${.1/sigma})`;
  const meters=el.querySelector('.wl-meters');
  if(!meters.children.length)meters.innerHTML=metrics.map(m=>`<div><span>${m.label}</span><i><em></em></i><span></span></div>`).join('');
  metrics.forEach(({initial,now,span,unit},j)=>{
   const row=meters.children[j];
   row.querySelector('em').style.left=(50+47*(now-initial)/span)+'%';
   row.lastElementChild.textContent=fmt(now,unit?3:5)+(unit?' '+unit:'');
  });
 };
}

function mountUpdate(box,id,signal){
 const spec=cases[id],{name,min,max,step,value,names}=spec;
 box.innerHTML=`<div class="wl-title">${spec.title}</div>
 <div class="wl-hint">${spec.hint}</div>
 <label class="wl-range"><span>${name}</span><output></output>
 <input type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>
 <div class="wl-track" role="group" aria-label="选择计算步骤">${names.map((n,i)=>`<button type="button" data-phase="${i}">${n}</button>`).join('')}</div>
 <div class="wl-motion"></div>
 <div class="wl-grid" role="table" aria-label="单样本参数更新"></div>
 <div class="wl-explain" aria-live="polite"></div>
 <div class="wl-nav"><button type="button" data-restart>恢复示例</button><button type="button" data-prev>上一步</button><button type="button" data-advance></button></div>`;
 const get=q=>box.querySelector(q),input=get('input'),next=get('[data-advance]'),prev=get('[data-prev]');
 const stages=[...box.querySelectorAll('[data-phase]')];
 const render=pictureView(id,get('.wl-motion')),play=get('[data-wl-play]');
 let index=0,timer=null;
 function stop(){
  clearInterval(timer);timer=null;
  play.textContent=index===names.length-1?'重播':'播放';
 }
 function select(i){stop();draw(i)}
 play.onclick=()=>{
  if(timer){stop();return}
  if(index===names.length-1)draw(0);
  timer=setInterval(()=>draw(index+1),2900);
  play.textContent='暂停';
 };
 if(signal){
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
  const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stop()});
  observer.observe(get('.wl-motion'));
  signal.addEventListener('abort',()=>{stop();observer.disconnect()},{once:true});
 }
 function draw(i){
  index=i;
  if(!timer||i===names.length-1)stop();
  render(+input.value,i);
  const {rows,text}=spec.compute(+input.value);
  box.dataset.wlStage=rows.some(r=>r.back===i)?'back':rows.some(r=>r.step===i)?'write':'front';
  get('output').textContent=fmt(+input.value);
  stages.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
  get('.wl-grid').innerHTML='<div role="row">'+['参数','初值','梯度','当前值'].map(n=>'<span role="columnheader">'+n+'</span>').join('')+'</div>'+
   rows.map(r=>{
    const active=i===r.step?'applied':i===r.back?'backprop':i>r.step?'done':'';
    return `<div role="row" class="${active}"><span role="rowheader">${r.name}</span><span role="cell">${fmt(r.before)}</span><span role="cell">${i<r.back?'—':fmt(r.gradient,r.precision)}</span><span role="cell">${fmt(i>=r.step?r.after:r.before,r.precision)}</span></div>`;
   }).join('');
  get('.wl-explain').textContent=text[i];
  prev.disabled=!i;
  next.textContent=i===names.length-1?'重新计算':'下一步 · '+names[i+1];
 }
 stages.forEach((b,i)=>b.onclick=()=>select(i));
 prev.onclick=()=>select(Math.max(0,index-1)); next.onclick=()=>select((index+1)%names.length);
 input.oninput=()=>select(index);
 get('[data-restart]').onclick=()=>{input.value=value;select(0)};
 draw(0);
}

// A learner update is distinct from a call to the outer collection loop.
export function updateAt(i){
 const wm=Math.min(i,2),actor=Number(i>=3),critic=Math.max(i-3,0);
 return {wm,actor,critic,detail:i===0?'经验池已满足采样条件。先拟合动力学模型，随后展开想象轨迹。':
 i<=2?'第 '+i+' 批连续窗口。根据日志动作展开 7 次，状态预测误差只更新动力学参数。':
 i===3?'想象 16 步，沿着回报反传一次。动力学和末端 Critic 对输入求导，只有 Actor 的参数参与更新。':
 '拟合价值，第 '+Math.ceil(critic/4)+' 轮的第 '+((critic-1)%4+1)+' 小批。用固定的想象记录和目标，只更新 Critic。'+(i===23?'这时训练日志的 updates 才增加 1。':'')};
}
function mountSchedule(box){
 box.innerHTML=`<div class="wl-title">一次学习中的网络更新次数</div>
 <div class="wl-hint">每格代表一次网络更新。同一批梯度由两个优化器分组处理时，仅计作一次更新。</div>
 <div class="wl-counts">${['动力学','Actor','Critic'].map((name,i)=>`<div><span>${name}</span><b></b><div class="wl-ticks" aria-hidden="true">${'<i></i>'.repeat([2,1,20][i])}</div></div>`).join('')}</div>
 <label class="wl-range"><span>已执行的网络更新</span><output></output><input type="range" min="0" max="23" step="1" value="0"></label>
 <div class="wl-explain" aria-live="polite"></div>
 <div class="wl-nav"><button type="button" data-restart>重置</button><button type="button" data-prev>上一步</button><button type="button" data-advance>下一步</button></div>`;
 const q=s=>box.querySelector(s),input=q('input'),prev=q('[data-prev]'),next=q('[data-advance]');
 function draw(i){
  input.value=i;
  const {wm,actor,critic,detail}=updateAt(i);
  box.querySelectorAll('.wl-counts>div').forEach((r,n)=>{
   const current=[wm,actor,critic][n],total=[2,1,20][n];
   r.querySelector('b').textContent=current+' / '+total;
   r.querySelectorAll('i').forEach((el,k)=>el.classList.toggle('filled',k<current));
  });
  q('output').textContent=i+' / 23';
  q('.wl-explain').textContent=detail;
  prev.disabled=i===0;next.textContent=i===23?'重新计算':'下一步';
 }
 input.oninput=()=>draw(+input.value);prev.onclick=()=>draw(Math.max(0,+input.value-1));
 next.onclick=()=>draw((+input.value+1)%24);q('[data-restart]').onclick=()=>draw(0);draw(0);
}
export function mountWeightLabs(root,signal){
 for(const box of root.querySelectorAll('[data-weight-lab]')){
  const id=box.dataset.weightLab;
  if(id==='cycle')mountSchedule(box);
  else mountUpdate(box,id,signal);
 }
}
