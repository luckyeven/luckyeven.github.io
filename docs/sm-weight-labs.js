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
   '旧策略选了 0.4，均值 0.2，标准差 0.1。终点价值为 0，优势等于 '+fmt(reward)+' − 0.6 = '+fmt(A)+'。旧动作和目标现在固定。',
   '反传得到三项梯度。策略损失为 '+fmt(-A)+'，价值损失为 '+fmt(A*A/2)+'。两张网各有自己的参数，当前值还没变。',
   '策略参数各自减去 0.005 乘以自己的梯度。再算一次，均值为 '+fmt(nw*h)+'，标准差为 '+fmt(Math.exp(ne))+'。价值权重仍为 1.2。',
   '价值网络的学习率是 0.1，更新后估值为 '+fmt(nu*h)+'。'+(Math.abs(A)<1e-10?'奖励刚好等于旧估值。这里没有熵奖励，三项梯度都是零。':'把奖励改为 0.6 再走一遍，观察哪些参数还会变。')
  ]};
}
export function ampStep(task){
 const xm=.5, xp=-.5, w=.1, b=.05, dm=w*xm+b, dp=w*xp+b;
 const style=Math.max(0,1-(dp-1)**2/4),r=.5*(task+style),v=.7,A=r-v;
 const gw=2*(dm-1)*xm+2*(dp+1)*xp+10*w,gb=2*(dm-1)+2*(dp+1);
 const nw=w-.1*gw,nb=b-.1*gb,nextD=nw*xp+nb,mu=.2,gmu=-A*(.3-mu)/.1**2;
 return {rows:[row('判别 w',w,gw,nw,1,2),row('判别 b',b,gb,nb,1,2),row('价值 V',v,-A,v+.1*A,3,4),row('策略 μ',mu,gmu,mu-.01*gmu,3,5)],
  text:[
   '先记下策略动作的旧分数 '+fmt(dp)+'。风格奖励为 '+fmt(style)+'，与任务分各占一半，存下的总奖励为 '+fmt(r)+'。',
   '示范目标是 +1，策略目标是 −1。两项拟合损失和梯度惩罚只对判别器求导。V 和 μ 还没参加这次计算。',
   '判别器走一步。同一对策略帧重新打分会得到 '+fmt(nextD)+'。这批数据仍用采样时记下的奖励 '+fmt(r)+'。',
   '这次动作后回合结束。用旧估值算优势 '+fmt(r)+' − 0.7 = '+fmt(A)+'。算出 V 和 μ 的梯度后，判别器的两行已经完成更新。',
   '用固定总奖励拟合价值。V 现在为 '+fmt(v+.1*A)+'。给策略的优势仍是 '+fmt(A)+'，分数没有重新计算。',
   '均值更新到 '+fmt(mu-.01*gmu)+'。'+(Math.abs(A)<1e-10?'优势为零，均值和估值都没动。':'改变任务分，让它跨过 0.65。策略梯度会换方向，判别器的更新保持不变。')
  ]};
}
export function wmStep(error){
 const w=.4,h=.5,c=.02*9/16,scale=.1;
 const loss=(error/scale)**2/(7*74),d=2*error/(scale**2*7*74);
 const grad=d*c*h, nw=w-.0002*grad/(Math.abs(grad)+1e-8);
 const after=error+(nw-w)*c*h;
 return {rows:[row('末层 w',w,grad,nw,1,2,9)],
  text:[
   '只看第七拍左膝角这一项。速度增量为 0.2 rad/s，角度误差为 '+fmt(error)+' rad，对总损失的贡献是 '+fmt(loss,9)+'。',
   '损失对角度的导数为 '+fmt(d,9)+'。经过积分乘 0.01125，再乘隐藏值 0.5，得到权重梯度 '+fmt(grad,9)+'。这里用的是采集时记录的动作，Actor 不参与本次反传。',
   '按 Adam 的第一步更新末层。'+(grad?'学习率是 0.0002，实际改变量为 '+fmt(nw-w,9)+'。':'这条路径没有误差，也没有历史动量，所以权重不变。')+'前六步和其余输入都保持固定。',
   '新速度增量为 '+fmt(nw*h,9)+' rad/s，新误差为 '+fmt(after,9)+' rad。'+(grad?'把误差调成相反数，观察更新方向。':'把误差改到零的任一侧，再观察更新方向。')
  ]};
}
const cases={
 ppo:{title:'末拍得几分，策略才会鼓励这个动作？',name:'末拍奖励',min:0,max:1.2,step:.1,value:1,compute:ppoStep,
   names:['采样','反传','改策略','改价值'],hint:'只看一个终止样本。拖动奖励，比较两张网的变化。'},
 amp:{title:'判别器改了分，旧奖励会变吗？',name:'任务分',min:0,max:1,step:.05,value:.8,compute:ampStep,
   names:['记分','D 反传','更新 D','算梯度','改价值','改策略'],hint:'固定两对运动样本，只改变这一次的任务分。'},
 wm:{title:'把左膝误差传回一个权重',name:'末步误差（rad）',min:-.02,max:.02,step:.001,value:.01,compute:wmStep,
   names:['预测','反传','更新','复算'],hint:'只保留末步这一条误差路径，按 Adam 首次更新计算。'}
};
function mountUpdate(box,id){
 const spec=cases[id],{name,min,max,step,value,names}=spec;
 box.innerHTML=`<div class="wl-title">${spec.title}</div>
 <div class="wl-hint">${spec.hint}</div>
 <label class="wl-range"><span>${name}</span><output></output>
 <input type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>
 <div class="wl-track" role="group" aria-label="选择计算步骤">${names.map((n,i)=>`<button type="button" data-phase="${i}">${n}</button>`).join('')}</div>
 <div class="wl-grid" role="table" aria-label="单样本参数更新"></div>
 <div class="wl-explain" aria-live="polite"></div>
 <div class="wl-nav"><button type="button" data-restart>恢复示例</button><button type="button" data-prev>上一步</button><button type="button" data-advance></button></div>`;
 const get=q=>box.querySelector(q),input=get('input'),next=get('[data-advance]'),prev=get('[data-prev]');
 const stages=[...box.querySelectorAll('[data-phase]')];
 let index=0;
 function draw(i){
  index=i;
  const {rows,text}=spec.compute(+input.value);
  get('output').textContent=fmt(+input.value);
  stages.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
  get('.wl-grid').innerHTML='<div role="row">'+['参数','初值','梯度','当前值'].map(n=>'<span role="columnheader">'+n+'</span>').join('')+'</div>'+
   rows.map(r=>{
    const active=i===r.step?'applied':i===r.back?'backprop':i>r.step?'done':'';
    return `<div role="row" class="${active}"><span role="rowheader">${r.name}</span><span role="cell">${fmt(r.before)}</span><span role="cell">${i<r.back?'—':fmt(r.gradient,r.precision)}</span><span role="cell">${fmt(i>=r.step?r.after:r.before,r.precision)}</span></div>`;
   }).join('');
  get('.wl-explain').textContent=text[i];
  prev.disabled=!i;
  next.textContent=i===names.length-1?'再走一遍':'下一步 · '+names[i+1];
 }
 stages.forEach((b,i)=>b.onclick=()=>draw(i));
 prev.onclick=()=>draw(Math.max(0,index-1)); next.onclick=()=>draw((index+1)%names.length);
 input.oninput=()=>draw(index);
 get('[data-restart]').onclick=()=>{input.value=value;draw(0)};
 draw(0);
}

// A learner update is distinct from a call to the outer collection loop.
export function updateAt(i){
 const wm=Math.min(i,2),actor=Number(i>=3),critic=Math.max(i-3,0);
 return {wm,actor,critic,detail:i===0?'经验池已准备好。接下来先教动力学模型预测，策略还没开始想象。':
 i<=2?'第 '+i+' 批连续窗口。根据日志动作展开 7 次，状态预测误差只更新动力学参数。':
 i===3?'想象 16 步，沿着回报反传一次。动力学和末端 Critic 对输入求导，只有 Actor 的参数参与更新。':
 '拟合价值，第 '+Math.ceil(critic/4)+' 轮的第 '+((critic-1)%4+1)+' 小批。用固定的想象记录和目标，只更新 Critic。'+(i===23?'这时训练日志的 updates 才增加 1。':'')};
}
function mountSchedule(box){
 box.innerHTML=`<div class="wl-title">一次学习，三张网各改几次？</div>
 <div class="wl-hint">每格代表用一批梯度更新一张网。用两种优化器分管参数，仍算同一次网络更新。</div>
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
  prev.disabled=i===0;next.textContent=i===23?'再走一遍':'下一步';
 }
 input.oninput=()=>draw(+input.value);prev.onclick=()=>draw(Math.max(0,+input.value-1));
 next.onclick=()=>draw((+input.value+1)%24);q('[data-restart]').onclick=()=>draw(0);draw(0);
}
export function mountWeightLabs(root){
 for(const box of root.querySelectorAll('[data-weight-lab]')){
  const id=box.dataset.weightLab;
  if(id==='cycle')mountSchedule(box);
  else mountUpdate(box,id);
 }
}
