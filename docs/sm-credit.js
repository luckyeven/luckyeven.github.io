// Scalar illustration of the actor pass. Each use of k gets a local gradient.
// No optimizer step: scrubbing the rollout never changes the selected weight.
const H=16,gamma=.99;

export function credit(k,tail=true){
 const rows=[];
 let x=1,loss=0;
 for(let t=0;t<H;t++){
  const action=-k*x,next=x+.5*action,reward=-.5*next**2,discount=gamma**t;
  loss-=discount*reward;
  rows.push({x,action,next,reward,discount});
  x=next;
 }
 const value=-.5*x**2;
 const seed=tail?gamma**H*x:0;
 if(tail)loss-=gamma**H*value;
 let carry=seed,sum=0;
 for(let t=H-1;t>=0;t--){
  const r=rows[t];
  r.future=carry;
  r.direct=r.discount*r.next;
  r.adjoint=r.direct+carry;              // dL/dx_{t+1}
  r.actionGrad=.5*r.adjoint;            // fixed dynamics, variable input
  r.grad=-r.x*r.actionGrad;             // partial contribution of this k
  sum+=r.grad;
  r.sum=sum;
  carry=r.adjoint-k*r.actionGrad;        // identity branch + policy branch
 }
 return {rows,value,seed,loss,grad:sum,sensitivity:.5*(1-.5*k)**(H-1)};
}
const fmt=(n,p=5)=>Number(n.toFixed(p)).toString().replace('-','−');
const sub=n=>String(n).split('').map(c=>'₀₁₂₃₄₅₆₇₈₉'[c]).join('');

export function mountCredit(host,signal){
 const end=2*H+1;
 if(signal?.aborted)return;
 host.innerHTML=`<h2>跨时间的梯度累积 · 16 拍标量算例</h2>
 <p class="st-note">简化算例中，每拍都用同一个参数 k 纠正身体偏差 x。上排柱形从左向右显示偏差，下排从右向左显示各拍对 k 的梯度贡献。</p>
 <div class="cr-layout">
  <div class="cr-track">
   <div class="cr-settings">
    <label class="cr-gain">策略 k <output data-cr-gain></output><input type="range" aria-label="策略参数 k" min="0" max="0.4" step="0.01" value="0.2" data-cr-k></label>
    <label><input type="checkbox" data-cr-tail checked> 计入末端估值</label>
   </div>
   <div class="cr-chart">
    <div class="cr-key">每拍结束时的偏差 x <span>前向 →</span></div>
    <div class="cr-bars" role="group" aria-label="点选每一拍，查看该拍的数值">${Array.from({length:H},(_,t)=>`<button type="button" data-cr-t="${t}"><i></i><span>${t+1}</span><i></i></button>`).join('')}</div>
    <div class="cr-key">每拍的梯度大小 |g| <span>← 反传</span></div>
   </div>
   <input type="range" aria-label="逐拍播放前向与反传" min="1" max="${end}" step="1" value="${end}" data-cr-seek>
   <div class="cr-control">
    <button type="button" data-cr-play class="primary">播放</button>
    <button type="button" data-cr-prev>上一步</button>
    <button type="button" data-cr-next>下一步</button>
    <button type="button" data-cr-swap></button>
   </div>
  </div>
  <div class="cr-readout">
   <div class="cr-caption"><h3 data-cr-label></h3><span data-cr-loss></span></div>
   <div class="cr-values"><div><span data-cr-what></span><b data-cr-value></b></div><div><span data-cr-total></span><b data-cr-sum></b></div></div>
   <p data-cr-note></p>
   <p data-cr-result></p>
  </div>
 </div>
 <details><summary>单步导数与数值验证</summary>
  <div class="cr-steps">
   <p>这是简化算例。初始偏差 x₀ = 1，每拍都存活，折扣 γ = 0.99。第 1 拍从 t = 0 开始。每步奖励 r = −x′²/2，末端价值 V = −cx₁₆²/2。固定 Critic 的参数 c = 1。将折扣回报取负，得到要最小化的损失 L。</p>
   <div><b data-cr-at></b><p data-cr-fwd></p></div>
   <div><b>损失对下一状态的导数</b><p data-cr-back></p></div>
   <div><b>动力学与策略的链式求导</b><p data-cr-local></p></div>
   <p data-cr-check></p>
  </div>
 </details>`;
 const q=sel=>host.querySelector(sel);
 const field=name=>q('[data-cr-'+name+']');
 const put=(name,value)=>field(name).textContent=value;
 const gain=field('k'),tail=field('tail'),seek=field('seek'),play=field('play');
 const bars=[...host.querySelectorAll('[data-cr-t]')];
 let current=end,timer=null,playing=false,model;
 function calculate(){
  const k=+gain.value;
  model=credit(k,tail.checked);
  put('gain',k.toFixed(2));
  put('loss','总损失 '+fmt(model.loss));
  const largest=Math.max(...model.rows.map(r=>Math.abs(r.grad)));
  bars.forEach((bar,i)=>{
   const row=model.rows[i];
   bar.children[0].style.height=100*row.next+'%';
   bar.children[2].style.height=100*Math.abs(row.grad)/largest+'%';
   bar.title='第 '+(i+1)+' 拍，偏差 '+fmt(row.next)+'，梯度贡献 '+fmt(row.grad);
   bar.setAttribute('aria-label',bar.title);
  });
  const h=1e-5,diff=(credit(k+h,tail.checked).loss-credit(k-h,tail.checked).loss)/(2*h);
  put('check',`当前总损失 L ≈ ${fmt(model.loss,6)}。加总 16 拍的贡献，dL/dk ≈ ${fmt(model.grad,6)}。让 k 分别增减 0.00001，把两次损失之差除以 0.00002，得到 ${fmt(diff,6)}。上排柱高以初始偏差为基准，下排柱高以本次最大的梯度绝对值为基准。`);
  put('result',`仅将第一拍动作增大 0.01，偏差增加 0.005。此后每拍的偏差增量乘以 1 − 0.5k = ${fmt(1-.5*k)}。到第 16 拍，偏差比原来多约 ${fmt(.01*model.sensitivity,7)}。`);
 }
 function draw(n){
  current=Math.max(1,Math.min(n,end));
  if(current===end)playing=false;
  const backward=current>H+1,boot=current===H+1;
  const t=backward?end-current:Math.min(current-1,H-1);
  const k=+gain.value,r=model.rows[t];
  const label=boot?'末端估值':(backward?'反传':'前向')+' · 第 '+(t+1)+' 拍';
  put('label',label);field('loss').hidden=boot;
  seek.value=current;seek.setAttribute('aria-valuetext',label);
  field('prev').disabled=current===1;field('next').disabled=current===end;
  put('swap',backward?'前向计算':'反向传播');
  host.dataset.crMode=backward?'back':boot?'tail':'forward';
  bars.forEach((bar,j)=>{
   bar.setAttribute('aria-pressed',String(j===t));
   bar.children[0].classList.toggle('cr-on',j<current);
   bar.children[2].classList.toggle('cr-on',backward&&j>=t);
  });
  if(backward){
   put('what','本拍贡献 g');put('value',fmt(r.grad));
   put('total',t?'已累加 '+(H-t)+' 拍':'总梯度 dL/dk');put('sum',fmt(r.sum));
   put('note',`损失对动作的导数为 ${fmt(r.actionGrad)}。乘上动作对 k 的局部导数 ${fmt(-r.x)}，就得到本拍贡献。`+(t?' 再把影响传回上一拍。':' 16 拍的贡献之和小于零，说明稍微增大 k 能让当前损失下降。'));
  }else if(boot){
   put('what','尾项对 x₁₆ 的导数');put('value',fmt(model.seed));
   put('total','总损失 L');put('sum',fmt(model.loss));
   put('note',tail.checked?`Critic 估值为 ${fmt(model.value)}。参数冻结，输入仍能求导。损失中的尾项是 −γ¹⁶V，它对 x₁₆ 的导数是 γ¹⁶x₁₆。`:'末端估值已禁用。尾项的导数为 0，第 16 拍奖励的导数依然会传回来。');
  }else{
   put('what','动作 a'+sub(t));put('value',fmt(r.action));
   put('total','偏差 x'+sub(t+1));put('sum',fmt(r.next));
   put('note',`偏差从 ${fmt(r.x)} 开始。策略给出 a = −kx，动力学把一半动作加回偏差，得到 x′ = x + 0.5a。本拍奖励为 ${fmt(r.reward)}。`);
  }
  put('at',`第 ${t+1} 拍，t = ${t}`);
  put('fwd',`偏差 x = ${fmt(r.x)}，动作 a = −kx ≈ ${fmt(r.action)}。更新后的偏差 x′ = x + 0.5a ≈ ${fmt(r.next)}。`);
  put('back',`本拍损失为 γᵗx′²/2，导数为 γᵗx′ ≈ ${fmt(r.direct)}。加上${t===H-1?'末端估值':'后面各拍'}传回的 ${fmt(r.future)}，得到 dL/dx′ ≈ ${fmt(r.adjoint)}。`);
  put('local',`模型系数固定为 0.5，所以 dL/da = 0.5 × dL/dx′ ≈ ${fmt(r.actionGrad)}。固定本拍的输入，∂a/∂k = −x，故 g ≈ ${fmt(r.grad)}。偏差还会直接传到 x′，合并两条路径得到 dL/dx = (1 − 0.5k) × dL/dx′ ≈ ${fmt((1-.5*k)*r.adjoint)}。`);
  schedule();
 }
 function schedule(){
  clearTimeout(timer);
  play.textContent=playing?'暂停':current===end?'播放全程':'继续';
  if(playing)timer=setTimeout(()=>draw(current+1),[1,H,H+1,H+2].includes(current)?2500:760);
 }
 function jump(n){playing=false;draw(n)}
 play.onclick=()=>{playing=!playing;if(current===end)draw(1);else schedule()};
 field('prev').onclick=()=>jump(current-1);
 field('next').onclick=()=>jump(current+1);
 field('swap').onclick=()=>jump(current===H+1?H+2:end+1-current);
 bars.forEach((bar,j)=>bar.onclick=()=>jump(current>H+1?end-j:j+1));
 seek.oninput=()=>jump(+seek.value);
 gain.oninput=tail.onchange=()=>{calculate();jump(current)};
 document.addEventListener('visibilitychange',()=>{if(document.hidden){playing=false;schedule()}},{signal});
 signal?.addEventListener('abort',()=>{playing=false;clearTimeout(timer)},{once:true});
 calculate();draw(end);
 return ()=>{playing=false;schedule()};
}
