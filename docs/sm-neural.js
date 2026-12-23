// Two scalar observations, two hidden neurons, one unconstrained scalar output.
const start=[.6,-.4,.1,-.7,.5,-.1,.8,-.6,.05];
const names=['w₁₁','w₁₂','b₁','w₂₁','w₂₂','b₂','v₁','v₂','c'];
const labels=['角度 → h₁','角速度 → h₁','h₁ 的偏置','角度 → h₂','角速度 → h₂','h₂ 的偏置','h₁ → 指令','h₂ → 指令','输出偏置'];
const f=(x,n=4)=>(Math.abs(x)>=1000?x.toExponential(2):Number(x.toFixed(n)).toString()).replace('-','−');
export function pass(p,x,y,nonlinear=true){
 const z=[0,3].map(i=>p[i]*x[0]+p[i+1]*x[1]+p[i+2]);
 const h=z.map(a=>nonlinear?Math.tanh(a):a);
 const a=p[6]*h[0]+p[7]*h[1]+p[8],e=a-y;
 const dz=h.map((v,j)=>e*p[j+6]*(nonlinear?1-v*v:1));
 return {z,h,a,e,dz,loss:e*e/2,g:[...dz.flatMap(d=>[d*x[0],d*x[1],d]),e*h[0],e*h[1],e]};
}
export function update(p,g,m,v,t,lr,adam){
 const m1=g.map((d,i)=>.9*m[i]+.1*d),v1=g.map((d,i)=>.999*v[i]+.001*d*d);
 const step=g.map((d,i)=>lr*(adam?(m1[i]/(1-.9**t))/(Math.sqrt(v1[i]/(1-.999**t))+1e-8):d));
 return {p:p.map((w,i)=>w-step[i]),step,m:m1,v:v1};
}
export function mount(root,{signal,go}){
 let p=[...start],x=[.5,-.25],y=.2,idx=0,phase=0,lr=.1,adam=false,nl=true,timer=null,m,v,t,prev;
 const q=s=>root.querySelector(s);
 const buttons=['前向','算损失','反传','更新'];
 root.innerHTML=`<div class="nn-area">
 <div class="card nn-left"><div class="st-actions"><div class="seg nn-seg">${buttons.map((s,i)=>`<button data-nphase="${i}">${i+1} · ${s}</button>`).join('')}</div>
 <button class="primary" data-auto>播放一次</button></div>
 <div class="nn-canvas"></div><label class="nn-mobile"><span></span><output></output><input aria-label="图上选中的参数" type="range" min="-2" max="2" step=".001"></label><div class="nn-desc" role="status"></div>
 <div class="nn-controls">${['膝角 x₁','角速度 x₂','目标指令 y'].map((s,i)=>`<label>${s} <output></output><input aria-label="${s}" type="range" data-input="${i}" min="-1" max="1" step=".05"></label>`).join('')}</div>
 </div>
 <div class="card nn-edit"><h2>改一个参数</h2><p class="st-note">选中连线或下表的数字，拖动滑杆，看看哪几个输出跟着变。</p>
 <div class="nn-weights">${names.map((n,i)=>`<button data-param="${i}"><span>${n}</span><b></b></button>`).join('')}</div>
 <label class="nn-label"><span></span><output></output><input aria-label="所选参数" type="range" min="-2" max="2" step=".001"></label>
 <div class="nn-check"></div>
 <div class="st-actions"><select aria-label="激活函数"><option>tanh</option><option>无激活</option></select><select aria-label="优化器"><option>SGD</option><option>Adam</option></select><select aria-label="学习率">${[.01,.05,.1,.5].map(n=>`<option value="${n}">η = ${n}</option>`).join('')}</select></div>
 <div class="st-actions"><button data-reset>还原</button><button data-again class="primary">再训练一步</button></div>
 <small class="st-note">手动改值或切换优化器会清空动量。三个滑杆均采用归一化示例值，其中 y 只用于算损失。</small>
 </div></div>
 <div class="nn-guide card"><h2>只有最终指令有目标，隐藏层听谁的？</h2>
 <p>把上方的 v₁ 调成 0，再点「反传」。这时 h₁ 虽然照常算出一个数，输出却完全用不到它。通往 h₁ 的三个参数梯度都是零。v₁ 本身仍可能收到梯度，下一步就能重新接上这条路。</p>
 <div class="nn-math"></div>
 <details open><summary>九个数从哪里来？</summary><p>第一层有两个神经元。每个神经元读两个数，各配一个权重，再加一个偏置，共 6 个参数。输出层再用 2 个权重和 1 个偏置。这里给了便于复算的初值。训练时常随机初始化权重，让不同单元从一开始就提取不同特征。偏置允许所有输入为零时仍给出非零输出。</p></details>
 <details><summary>关掉 tanh 会怎样？</summary><p>去掉激活，两层合起来是 a = V(Wx + b) + c = (VW)x + (Vb + c)，一层就能表示。打开 tanh，隐藏值接近 ±1 时斜率接近 0。把 b₁ 拉到 2，比较开关前后的反传。注意这时输出误差也跟着变了。</p></details>
 <details><summary>换成 Adam，为什么要保留前几步的梯度？</summary><p>SGD 只看当前梯度。Adam 用 m 记方向，用 v 记梯度平方的量级。前几步两者都从零开始，偏差修正后再相除。试着把学习率调到 0.5，连续训练，看看越过目标后 m 是否立刻变号。这是同一个样本的实验，不能据此判断泛化能力。</p><div class="nn-adam"></div></details>
 <details><summary>试一次让训练失控的设置</summary><p>还原后选「无激活」和 η = 0.5，把 x₁、x₂、y 分别调到 1、−1、−1。连续点「再训练一步」。这时较大的权重会同时放大输出误差和反传的斜率，下一次修正可能更猛。实验为方便观察会在数值过大前停住。还原后换成 η = 0.01，保持其他条件相同再试。</p></details>
 <details><summary>从这九个数到玄盾的 31 维动作</summary><p>这里的目标指令是人为指定的，便于观察平方损失。PPO 里没有人直接给每个关节一个正确答案，它按优势调整采到该动作的概率。玄盾把运动目标编码为 32 个数，再与 103 列观测拼起来，经过解码器得到 31 个指令。动作对想象回报的影响，决定反传从输出端带回多少梯度。</p>
 <div class="st-actions"><button data-open>展开 B93 策略</button><a href="index.html#sm-4">读第 8 课</a></div></details></div>`;
 const selections=root.querySelectorAll('select');
 const fields=[...root.querySelectorAll('[data-input]')];
 const range=q('.nn-label input'),mobile=q('.nn-mobile input');
 const auto=q('[data-auto]');
 const math=(sel,tex)=>{if(window.katex)window.katex.render(tex,q(sel),{throwOnError:false,displayMode:true});else q(sel).textContent=tex};
 function formula(){
 if(!nl){
 math('.nn-math',String.raw`\begin{aligned}h_j &= w_{j1}x_1+w_{j2}x_2+b_j\\a &= v_1h_1+v_2h_2+c,\quad L=\tfrac12(a-y)^2\\\frac{\partial L}{\partial w_{ji}}&=(a-y)\,v_j\cdot 1\cdot x_i\end{aligned}`);
 return;
 }
 math('.nn-math',String.raw`\begin{aligned}h_j &= \tanh(w_{j1}x_1+w_{j2}x_2+b_j)\\a &= v_1h_1+v_2h_2+c,\quad L=\tfrac12(a-y)^2\\\frac{\partial L}{\partial w_{ji}}&=(a-y)\,v_j\,(1-h_j^2)\,x_i\end{aligned}`);
 }
 math('.nn-adam',String.raw`\begin{aligned}m_t&=0.9m_{t-1}+0.1g_t\\v_t&=0.999v_{t-1}+0.001g_t^2\\w'&=w-\eta\frac{m_t/(1-0.9^t)}{\sqrt{v_t/(1-0.999^t)}+10^{-8}}\end{aligned}`);
 function resetState(){
  m=p.map(()=>0);v=p.map(()=>0);t=0;phase=0;prev=null;
 }
 function graph(r){
  const back=phase===2,lines=[[0,85,82,202,82,140,64],[1,85,222,202,82,175,123],[3,85,82,202,222,110,123],[4,85,222,202,222,140,240],[6,280,82,402,152,342,91],[7,280,222,402,152,342,218]];
  const edge=([j,a,b,c,d,xx,yy])=>{
   const path=back?`M${c} ${d}L${a} ${b}`:`M${a} ${b}L${c} ${d}`;
   const color=j===idx?'var(--ember)':back?'var(--positive)':'var(--sm-blue)';
   return `<g data-wire="${j}" style="color:${color}"><path d="${path}" stroke="currentColor" opacity="${j===idx?1:.47}" stroke-width="${j===idx?4:2}" marker-end="url(#nn-end)"/><path class="nn-flow" d="${path}" stroke="currentColor" stroke-width="3"/><path stroke="transparent" stroke-width="20" d="${path}"/><text x="${xx}" y="${yy}" fill="currentColor">${names[j]}</text></g>`;
  };
  const node=(a,b,name,value,bias)=>`<g ${bias!=null?'data-wire="'+bias+'"':''}><rect x="${a-39}" y="${b-37}" width="78" height="74" rx="20" fill="var(--plate)" stroke="${bias===idx?'var(--ember)':'var(--rule)'}" stroke-width="2"/><text x="${a}" y="${b-7}" fill="var(--ink)">${name}</text><text x="${a}" y="${b+17}" fill="var(--sm-blue)">${f(value,3)}</text>${bias!=null?`<text x="${a}" y="${b+58}" fill="${bias===idx?'var(--ember)':'var(--muted)'}">${names[bias]} ${f(p[bias],2)}</text>`:''}</g>`;
  q('.nn-canvas').innerHTML=`<svg viewBox="0 0 492 302" role="img" aria-label="从膝角和角速度经过两个隐藏单元到指令，当前指令为 ${f(r.a)}"><defs><marker id="nn-end" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="var(--muted)"/></marker></defs><g text-anchor="middle" font-size="18" font-weight="620"><g fill="var(--muted)"><text x="46" y="22">观测</text><text x="241" y="22">${nl?'tanh':'线性'}</text><text x="441" y="22">输出</text></g>${lines.map(edge).join('')}${node(46,82,'x₁',x[0])}${node(46,222,'x₂',x[1])}${node(241,82,'h₁',r.h[0],2)}${node(241,222,'h₂',r.h[1],5)}${node(441,152,'a',r.a,8)}</g></svg>`;
 }
 function render(){
  const r=pass(p,x,y,nl),s=prev&&phase===3?prev.r:r,before=prev&&phase===3?prev.p:p;
  const j=idx<3?0:1,term=idx%3===2?1:x[idx%3],slope=nl?1-s.h[j]**2:1;
  const chain=idx<6?[s.e,before[6+j],slope,term]:idx===8?[s.e]:[s.e,s.h[idx-6]];
  const line=chain.map(n=>f(n)).join(' × ')+' ≈ '+f(s.g[idx],6);
  const next=update(p,r.g,m,v,t+1,lr,adam);
  graph(r);
  const texts=[
   `h₁ 的加权和为 ${f(r.z[0])}，${nl?'经过 tanh 得到':'直接送出'} ${f(r.h[0])}。两个隐藏值乘各自的权重，再加 c，得到指令 ${f(r.a)}。`,
   `指令 ${f(r.a)}，目标 ${f(y)}。误差 e = ${f(r.e)}，损失 L = ½e² = ${f(r.loss,6)}。损失对指令的导数恰好等于 e。`,
   `从输出往回算。格子里显示九个梯度，参数暂时没动。点任意格子检查乘法，再点「更新」。`,
   `第 ${t} 次更新 · ${adam?'Adam':'SGD'}。损失从 ${f(s.loss,6)} 变为 ${f(r.loss,6)}。${r.loss>s.loss?'这一步走得太远，试着减小学习率。':'图上是用新参数重算的指令。'}`
  ];
  q('.nn-desc').textContent=phase===2?texts[phase]+' '+names[idx]+' 的梯度为 '+f(r.g[idx],6)+'。':texts[phase];
  root.querySelectorAll('[data-nphase]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===phase)));
  root.querySelectorAll('[data-param]').forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(i===idx));
   b.querySelector('b').textContent=f(phase===2?r.g[i]:p[i]);
   b.querySelector('span').textContent=(phase===2?'∂L/∂':'')+names[i];
  });
  q('.nn-label span').textContent=names[idx]+' · '+labels[idx];
  q('.nn-label output').textContent=f(p[idx]);
  range.min=Math.min(-2,Math.floor(p[idx]));range.max=Math.max(2,Math.ceil(p[idx]));range.value=p[idx];
  mobile.min=range.min;mobile.max=range.max;mobile.value=range.value;
  q('.nn-mobile span').textContent='拖动 '+names[idx]+' · '+labels[idx];
  q('.nn-mobile output').textContent=f(p[idx]);
  fields.forEach((el,i)=>{el.value=i<2?x[i]:y;el.previousElementSibling.textContent=f(+el.value)});
  const u=phase===3?prev.u:next;
  q('.nn-check').innerHTML=`<b>${names[idx]} 的梯度${phase===3?'（更新前）':''}</b><div>${line}</div><div>${phase===3?'这次更新':'按当前梯度更新'} · ${f(before[idx])} − (${f(u.step[idx],6)}) ≈ <strong>${f(u.p[idx],6)}</strong></div>${adam?'<div>m = '+f(u.m[idx],6)+'　v = '+f(u.v[idx],8)+'</div>':''}`;
 }
 function step(){
  const r=pass(p,x,y,nl),u=update(p,r.g,m,v,t+1,lr,adam);
  const candidate=pass(u.p,x,y,nl);
  if(!Number.isFinite(candidate.loss)||candidate.loss>10000||u.p.some(a=>Math.abs(a)>100)){
   phase=2;render();
   q('.nn-desc').textContent='暂停更新。这一步会让损失超过 10,000 或参数绝对值超过 100。实验保留了上一步的参数。减小学习率，或还原后比较 tanh 如何改变斜率。';
   return;
  }
  t++;
  prev={p,r,u};p=u.p;m=u.m;v=u.v;phase=3;render();
 }
 function stop(){clearInterval(timer);timer=null;auto.textContent='播放一次'}
 function choose(i){stop();idx=i;render()}
 q('.nn-canvas').onclick=e=>{let w=e.target.closest('[data-wire]');if(w)choose(+w.dataset.wire)};
 root.querySelectorAll('[data-param]').forEach(b=>b.onclick=()=>choose(+b.dataset.param));
 root.querySelectorAll('[data-nphase]').forEach((b,i)=>b.onclick=()=>{stop();if(i===3){if(phase!==3)step()}else{phase=i;render()}});
 auto.onclick=()=>{
  if(timer){stop();return}
  if(phase===3)phase=0;
  auto.textContent='暂停';render();
  timer=setInterval(()=>{if(phase===2){stop();step()}else{phase++;render()}},1800);
 };
 signal.addEventListener('abort',stop);
 q('[data-again]').onclick=()=>{stop();step()};
 q('[data-open]').onclick=()=>go('graph','b93');
 function change(){stop();resetState();render()}
 range.oninput=mobile.oninput=e=>{p[idx]=Number(e.target.value);change()};
 fields.forEach((el,i)=>el.oninput=()=>{if(i===2)y=+el.value;else x[i]=+el.value;change()});
 selections[0].onchange=e=>{nl=!e.target.selectedIndex;formula();change()};
 selections[1].onchange=e=>{adam=!!e.target.selectedIndex;change()};
 selections[2].onchange=e=>{lr=+e.target.value;stop();phase=0;render()};
 q('[data-reset]').onclick=()=>{
  p=[...start];idx=0;x=[.5,-.25];y=.2;nl=true;adam=false;lr=.1;
  selections[0].selectedIndex=selections[1].selectedIndex=0;selections[2].value=lr;formula();change();
 };
 q('[data-reset]').click();
}
