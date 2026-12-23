import {mountLayers} from './sm-layers.js?v=674200';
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
// Treat each bias as a weight applied to 1. Keep forward terms and the
// corresponding chain-rule factors in the same order as the selected path.
export function traceParameter(p,x,r,index,nl=true){
 const hidden=index<6;
 const unit=hidden?Math.floor(index/3):index-6;
 const at=hidden?unit*3:6;
 const input=hidden?x:r.h;
 const products=[p[at]*input[0],p[at+1]*input[1],p[at+2]];
 const slope=hidden&&nl?1-r.h[unit]**2:1;
 const factors=[['指令误差',r.e]];
 if(hidden)factors.push([names[unit+6],p[unit+6]],[nl?'tanh 斜率':'直线斜率',slope]);
 if(index%3!==2)factors.push([(hidden?'x':'h')+(index%3?'₂':'₁'),input[index%3]]);
 return {unit,hidden,at,input,products,factors};
}

const number=(x,n=3)=>Math.abs(x)>0 && Math.abs(x)<10**-n?x.toExponential(1).replaceAll('-','−'):f(x,n);
const signed=x=>x<0?'('+number(x)+')':number(x);
const hname=['h₁','h₂'];
function drawPath(p,x,r,idx,phase,nl){
 const back=phase===2;
 const unit=idx<6?Math.floor(idx/3):idx-6;
 const trace=phase!==1;
 const active=(k)=>trace&&(k===idx||idx<6&&k===6+unit);
 // Point the final reverse arrow at the selected parameter, never at a sensor.
 const edge=([k,x1,y1,x2,y2,u])=>{
  const on=active(k),chosen=idx===k;
  const cut=on&&idx<6&&p[unit+6]===0&&k>=6;
  const pulse=on&&!cut&&!(back&&k<6&&p[unit+6]===0);
  const xm=x1+(x2-x1)*u,ym=y1+(y2-y1)*u;
  const color=cut?'var(--nn-error)':on?'var(--nn-tone)':'var(--nn-sub)';
  const sx=back&&on?x2:x1,sy=back&&on?y2:y1;
  const ex=back&&on?chosen?xm:x1:x2,ey=back&&on?chosen?ym:y1:y2;
  const length=Math.hypot(ex-sx,ey-sy);
  const dx=(ex-sx)/length,dy=(ey-sy)/length;
  const deg=Math.atan2(dy,dx)*180/Math.PI;
  const headGap=chosen&&back?Math.min(24/Math.abs(dx),15/Math.abs(dy)):0;
  const line=`M${sx} ${sy}L${ex-dx*(headGap+6)} ${ey-dy*(headGap+6)}`;
  const delay=idx<6&&idx%3!==2&&(back?k<6:k>=6)?1:0;
  const caption=chosen&&on?names[k]:on?'×'+number(p[k]):names[k];
  return `<g class="nn-edge" data-wire="${k}" data-blocked="${cut}" style="color:${color}" aria-label="${labels[k]}，权重 ${f(p[k])}">
   <path d="M${x1} ${y1}L${x2} ${y2}" stroke="transparent" stroke-width="27"/>
   <path d="${line}" stroke="currentColor" stroke-width="${on?3:1.6}" stroke-dasharray="${cut?'4 5':'none'}" opacity="${on?1:.32}"/>
   <path d="M0 0 -9 -4.5v9Z" transform="translate(${ex-dx*headGap} ${ey-dy*headGap})rotate(${deg})" fill="currentColor" opacity="${cut?0:on?1:back?0:.55}"/>
   ${pulse?`<path class="nn-flow" d="${line}" pathLength="100" style="--delay:${delay*.85}s"/>`:''}
   <rect x="${xm-23}" y="${ym-14}" width="46" height="28" rx="9" fill="var(--book-bg)" stroke="${chosen?'var(--nn-tone)':'none'}" stroke-width="2"/>
   <text x="${xm}" y="${ym+6}" fill="${chosen?'var(--nn-tone)':'currentColor'}" font-size="${caption.length>4?14:18}" ${caption.length>5?'textLength="42" lengthAdjust="spacingAndGlyphs"':''}>${caption}</text>
  </g>`;
 };
 const node=(cx,cy,label,val,bias,isOn,timing)=>{
  const selected=bias===idx;
  const biasLabel=bias==null?'':names[bias]+' '+number(p[bias]);
  const color=isOn?'var(--nn-tone)':'var(--nn-sub)';
  const value=number(val),len=Math.min(1,Math.abs(val))*33;
  const offset=val<0?-len:0;
  return `<g transform="translate(${cx} ${cy})" ${bias!=null?'data-wire="'+bias+'"':''}>
   <rect x="-44" y="-36" width="88" height="72" rx="15" fill="${isOn?'var(--nn-active)':'var(--nn-panel)'}" stroke="${selected?'var(--nn-tone)':isOn?color:'var(--rule)'}" stroke-width="${isOn?2:1.5}"/>
   <text y="-14" fill="var(--ink)">${label}</text>
   <text y="10" fill="${color}" font-size="${value.length>6?15:19}" ${value.length>8?'textLength="78" lengthAdjust="spacingAndGlyphs"':''}>${value}</text>
   <path d="M-33 22H33" stroke="var(--muted)" opacity=".2" stroke-width="6" stroke-linecap="round"/>
   <path d="M0 16V28" stroke="var(--muted)" stroke-width="1.4"/>
   <rect x="${offset}" y="19" width="${len}" height="6" rx="2" fill="${color}" ${isOn?'class="nn-level" style="--delay:'+timing+'s"':''}/>
   ${bias==null?'':`<text y="56" font-size="16" ${biasLabel.length>8?'textLength="84" lengthAdjust="spacingAndGlyphs"':''} fill="${selected?'var(--nn-tone)':'var(--muted)'}">${biasLabel}</text>`}
  </g>`;
 };
 const wires=[[0,91,70,180,70,.50],[1,91,200,180,70,.28],[3,91,70,180,200,.28],
              [4,91,200,180,200,.50],[6,268,70,357,135,.47],[7,268,200,357,135,.47]];
 const hiddenNode=j=>{
   const path=back&&idx<6;
   const output=path?r.dz[j]:r.h[j];
   const delay=path||idx<6&&idx%3!==2 ? .73 : 0;
   return node(224,j?200:70,path?['δ₁','δ₂'][j]:hname[j],output,j*3+2,trace&&unit===j,delay);
 };
 const mode=back?'反向传播':phase===1?'计算损失':phase===3?'用新参数重算':'前向计算';
 return `<svg viewBox="0 0 448 265" role="img" aria-label="${mode}，选中 ${names[idx]}，${labels[idx]}。指令 ${f(r.a)}">
 <g font-size="18" font-weight="600" text-anchor="middle">
  <g fill="var(--muted)" font-size="17"><text x="47" y="19">观测</text><text x="224" y="19">${back&&idx<6?'梯度 ∂L/∂z':nl?'激活 tanh':'线性'}</text>
  <text x="401" y="19">${back?'梯度 ∂L/∂a':'指令'}</text></g>
  ${wires.filter(a=>!active(a[0])).map(edge).join('')}${wires.filter(a=>active(a[0])).map(edge).join('')}
  ${node(47,70,'膝角 x₁',x[0],null,trace&&(idx===0||idx===3),0)}
  ${node(47,200,'角速度 x₂',x[1],null,trace&&(idx===1||idx===4),0)}
  ${hiddenNode(0)}${hiddenNode(1)}
  ${node(401,135,back?'误差 e':'输出 a',back?r.e:r.a,8,true,back||idx===8||!trace?0:idx<6&&idx%3!==2?1.52:.73)}
 </g></svg>`;
}
function tokens(idx,phase,r,s,trace,y){
 const {products,at,factors}=trace;
 let entries;
 if(phase===0){
  entries=products.map((v,i)=>[names[at+i]+(i===2?'':' × '+(at===6?hname[i]:['x₁','x₂'][i])),v,i===idx%3]);
 }else if(phase===1){
  entries=[['指令 a',r.a],['目标 y',y],['误差 e',r.e,true]];
 }else if(phase===2){
  entries=factors.map(([label,value],i)=>[label,value,i===factors.length-1]);
 }else{
  entries=[['旧指令',s.a],['新指令',r.a,true],['目标',y]];
 }
 const join=phase===0?['+','+']:phase===1?['−','=']:phase===2?['×','×','×']:['→',''];
 return entries.map(([label,value,on],i)=>`${i?'<i>'+join[i-1]+'</i>':''}<span class="${on?'nn-on':''}"><small>${label}</small><b>${number(value)}</b></span>`).join('');
}


export function mount(root,{signal,go}){
 let p=[...start],x=[.5,-.25],y=.2,idx=0,phase=0,lr=.1,adam=false,nl=true,timer=null,m,v,t,prev;
 const q=s=>root.querySelector(s);
 const buttons=['前向','算损失','反传','更新'];
 root.innerHTML=`<div class="nn-area">
 <div class="card nn-left"><div class="st-actions"><div class="seg nn-seg">${buttons.map((s,i)=>`<button data-nphase="${i}">${i+1} · ${s}</button>`).join('')}</div>
 <button class="primary" data-auto>播放一次</button></div>
 <div class="nn-switch" role="group" aria-label="网络规模"><button data-small aria-pressed="true">九个参数</button><button data-expand aria-pressed="false">展开为多层网络</button></div>
 <div class="nn-canvas"></div><div class="nn-large" hidden></div>
 <div class="nn-meter" role="img" aria-label="刻度尺表示指令与目标的距离，圆点是网络输出，竖线是目标">
  <div class="nn-meter-label"></div>
  <div class="nn-scale"><i class="nn-gap"></i><i class="nn-now"></i><i class="nn-before"></i><i class="nn-target"></i></div>
 </div>
 <div class="nn-tokens"></div><div class="nn-desc" role="status"></div>
 <label class="nn-mobile"><span></span><output></output><input aria-label="图上选中的参数" type="range" min="-2" max="2" step=".001"></label>
 <div class="nn-controls">${['膝角 x₁','角速度 x₂','目标指令 y'].map((s,i)=>`<label>${s} <output></output><input aria-label="${s}" type="range" data-input="${i}" min="-1" max="1" step=".05"></label>`).join('')}</div>
 </div>
 <div class="card nn-edit"><h2>单参数调节</h2><p class="st-note">选择连线或参数值，调节滑杆，比较隐藏层与输出层的变化。</p>
 <div class="nn-weights">${names.map((n,i)=>`<button data-param="${i}"><span>${n}</span><b></b></button>`).join('')}</div>
 <label class="nn-label"><span></span><output></output><input aria-label="所选参数" type="range" min="-2" max="2" step=".001"></label>
 <div class="nn-check"></div>
 <button type="button" data-zero>将 v₁ 置零并检查梯度</button>
 <div class="st-actions"><select aria-label="激活函数"><option>tanh</option><option>无激活</option></select><select aria-label="优化器"><option>SGD</option><option>Adam</option></select><select aria-label="学习率">${[.01,.05,.1,.5].map(n=>`<option value="${n}">η = ${n}</option>`).join('')}</select></div>
 <div class="st-actions"><button data-reset>还原</button><button data-again class="primary">再训练一步</button></div>
 <small class="st-note">手动改值或切换优化器会清空动量。三个滑杆均采用归一化示例值，其中 y 只用于算损失。</small>
 </div></div>
 <div class="nn-guide card"><h2>输出误差向隐藏层的传播</h2>
 <p>输出 a = v₁h₁ + v₂h₂ + c。当 v₁ = 0 时，∂a/∂h₁ = 0，因而损失对 w₁₁、w₁₂ 和 b₁ 的偏导数均为零。损失对 v₁ 的偏导数为 (a − y)h₁，仍可能非零。更新后若 v₁ 偏离零，梯度即可重新传至 h₁。</p>
 <div class="nn-math"></div>
 <details open><summary>网络参数的数量与初始化</summary><p>隐藏层包含两个神经元，各有两个输入权重和一个偏置，共 6 个参数。输出层有两个权重和一个偏置，全网共 9 个参数。本例采用固定初值，便于复算。训练时通常随机初始化权重，打破神经元之间的对称性。引入偏置后，即使输入为零，输出仍可为非零值。</p></details>
 <details><summary>非线性激活与梯度衰减</summary><p>移除激活函数后，a = V(Wx + b) + c = (VW)x + (Vb + c)，两层可合并为一次仿射变换。使用 h = tanh(z) 时，导数为 1 − h²。h 接近 ±1 时，导数趋近于零。将 b₁ 设为 2，对比两种设置下的激活导数和输出误差，两者均影响反向传播。</p></details>
 <details><summary>Adam 的一阶矩与二阶矩</summary><p>本例中的 SGD 直接使用当前梯度。Adam 对梯度及其平方分别计算指数移动平均，得到一阶矩 m 与二阶矩 v。两者从零初始化，更新前需进行偏差校正。将学习率设为 0.5，连续训练，比较输出越过目标前后当前梯度与 m 的符号。实验仅使用单个样本，结果不代表泛化能力。</p><div class="nn-adam"></div></details>
 <details><summary>过大学习率引起的数值不稳定</summary><p>还原后选「无激活」和 η = 0.5，把 x₁、x₂、y 分别调到 1、−1、−1。连续执行「再训练一步」。较大的权重可能同时放大输出误差和反向传播中的导数，导致更新幅度持续增大。实验在数值超过阈值前自动暂停。还原后仅将 η 改为 0.01，比较损失的变化。</p></details>
 <details><summary>单输出算例与 31 维动作策略</summary><p>本例采用指定目标与平方损失。PPO 依据优势和概率比调整采样动作的相对密度。玄盾的 SuperMimic 策略将 32 维运动目标编码与 103 维观测拼接，再通过解码器得到 31 维指令。动作对想象回报的影响通过链式法则传递至策略参数。</p>
 <div class="st-actions"><button data-open>展开实际策略网络</button><a href="index.html#sm-4">读第 8 课</a></div></details></div>`;
 const selections=root.querySelectorAll('select');
 const fields=[...root.querySelectorAll('[data-input]')];
 const range=q('.nn-label input'),mobile=q('.nn-mobile input');
 const auto=q('[data-auto]');
 let large;
 function scale(expanded){
  stop();
  q('.nn-canvas').hidden=expanded;q('.nn-large').hidden=!expanded;
  q('[data-small]').setAttribute('aria-pressed',String(!expanded));
  q('[data-expand]').setAttribute('aria-pressed',String(expanded));
  if(expanded){
   if(!large)large=mountLayers(q('.nn-large'),signal,{model:'tiny',example:{x,p,y,nl},
    onDirection(back){stop();phase=back?2:0;render(false,true)}});
   large.example({x,p,y,nl},phase);
  }else large?.stop();
 }
 q('[data-expand]').onclick=()=>scale(true);
 q('[data-small]').onclick=()=>scale(false);
 const math=(sel,tex)=>{if(window.katex)window.katex.render(tex,q(sel),{throwOnError:false,displayMode:true});else q(sel).textContent=tex};
 function formula(){
 const activation=nl?String.raw`\tanh(z_j)`:'z_j';
 const slope=nl?'(1-h_j^2)':'1';
 math('.nn-math',String.raw`\begin{aligned}
 z_j &=w_{j1}x_1+w_{j2}x_2+b_j,\quad h_j=${activation}\\
 a &=v_1 h_1+v_2 h_2+c,\quad L=\tfrac12(a-y)^2\\
 \delta_j &=\frac{\partial L}{\partial z_j}=(a-y)\,v_j\cdot${slope}\\
 \frac{\partial L}{\partial w_{ji}}&=\delta_j x_i,\qquad \frac{\partial L}{\partial b_j}=\delta_j\\
 \frac{\partial L}{\partial v_j}&=(a-y)h_j,\quad \frac{\partial L}{\partial c}=a-y
 \end{aligned}`);
 }
 math('.nn-adam',String.raw`\begin{aligned}m_t&=0.9m_{t-1}+0.1g_t\\v_t&=0.999v_{t-1}+0.001g_t^2\\w'&=w-\eta\frac{m_t/(1-0.9^t)}{\sqrt{v_t/(1-0.999^t)}+10^{-8}}\end{aligned}`);
 function resetState(){
  m=p.map(()=>0);v=p.map(()=>0);t=0;phase=0;prev=null;
 }
 function render(dragging=false,animate=false){
  q('.nn-area').classList.toggle('nn-dragging',dragging);
  q('.nn-area').classList.remove('nn-paused');
  const r=pass(p,x,y,nl),s=prev&&phase===3?prev.r:r,before=prev&&phase===3?prev.p:p;
  const trace=traceParameter(before,x,s,idx,nl);
  const {factors,hidden,unit,input,at}=trace;
  const line=factors.map(([,n])=>signed(n)).join(' × ')+' ≈ '+number(s.g[idx],6);
  const u=phase===3?prev.u:update(p,r.g,m,v,t+1,lr,adam);
  q('.nn-area').dataset.phase=phase;
  if(large&&!q('.nn-large').hidden)large.example({x,p,y,nl},phase,animate);
  q('.nn-canvas').innerHTML=drawPath(p,x,r,idx,phase,nl);
  q('.nn-tokens').innerHTML=tokens(idx,phase,r,s,trace,y);
  const limit=Math.max(1,Math.abs(r.a),Math.abs(s.a));
  const pos=value=>(50+46*value/limit)+'%';
  const meter=q('.nn-meter'),now=q('.nn-now');
  meter.style.setProperty('--target',pos(y));
  meter.style.setProperty('--before',pos(s.a));
  meter.style.setProperty('--left',pos(Math.min(r.a,y)));
  meter.style.setProperty('--gap',(46*Math.abs(r.e)/limit)+'%');
  const repaint=phase===3&&meter.dataset.step!==String(t);
  meter.dataset.step=phase===3?String(t):'';
  now.getAnimations?.().forEach(anim=>anim.cancel());
  now.style.left=pos(r.a);
  if(repaint&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
   now.animate?.([{left:pos(s.a)},{left:pos(r.a)}],{duration:800,easing:'ease-out'});
  }
  q('.nn-meter-label').innerHTML=`<span>指令 <b>${number(r.a)}</b></span><span>目标 <b>${f(y)}</b></span>${phase===3?'<span>更新前 '+number(s.a)+'</span>':'<span>相差 '+number(Math.abs(r.e))+'</span>'}`;
  const i=idx-at;
  const name=names[idx],weight=number(before[idx]);
  const gain=hidden?hname[unit]:'指令 a';
  const action=hidden?(nl?'tanh('+number(r.z[unit])+')':'加权和')+' ≈ '+number(r.h[unit]):'约为 '+number(r.a);
  const gradient=s.g[idx];
  const zero=gradient===0;
  const reason=hidden&&before[unit+6]===0?
    `${names[unit+6]} 为 0，${hname[unit]}  的变化不影响输出指令。`:
    i!==2&&input[i]===0?'输入为 0，对应权重与输入的乘积恒为 0。':
    s.e===0?'指令已经到达目标。':'链式法则中的一个因子为零。';
  const through=hidden&&i!==2&&!zero?'前三项相乘得 '+['δ₁','δ₂'][unit]+'，再乘 '+['x₁','x₂'][i]+'。':'';
  const description=[
   `${i===2?'偏置 '+name+' 直接加 '+signed(before[idx]):name+' 这条线贡献 '+weight+' × '+signed(input[i])+' ≈ '+number(trace.products[i])}。三项相加${hidden?'得 '+['z₁','z₂'][unit]+' = '+number(r.z[unit])+'，'+gain+' = '+action:'，指令 a '+action}。`,
   `指令${r.e>0?'偏大':r.e<0?'偏小':'正好等于目标'}。损失 L = ½ × 误差² ≈ ${number(r.loss,6)}。对指令求导得到误差 ${number(r.e)}，该导数是反向传播的起点。`,
   `${through}${name} 的梯度 ≈ ${number(gradient,6)}。${zero?reason:('只把 '+name+' 调大一点，损失会'+(gradient>0?'增大':'减小')+'。')}此时参数保持不变。`,
   `第 ${t} 次更新 · ${adam?'Adam':'SGD'}。${name} 从 ${weight} 变为 ${number(p[idx],6)}。损失 ${number(s.loss,5)} → ${number(r.loss,5)}，${r.loss>s.loss?'输出与目标的偏差增大，可降低学习率后比较。':r.loss<s.loss?'输出更接近目标。':'与目标的距离不变。'}`
  ];
  q('.nn-desc').textContent=description[phase];
  root.querySelectorAll('[data-nphase]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===phase)));
  root.querySelectorAll('[data-param]').forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(i===idx));
   b.querySelector('b').textContent=number(phase===2?r.g[i]:p[i],4);
   b.querySelector('span').textContent=(phase===2?'∂L/∂':'')+names[i];
  });
  q('.nn-label span').textContent=name+' · '+labels[idx];
  q('.nn-label output').textContent=number(p[idx],4);
  range.min=Math.min(-2,Math.floor(p[idx]));range.max=Math.max(2,Math.ceil(p[idx]));range.value=p[idx];
  mobile.min=range.min;mobile.max=range.max;mobile.value=range.value;
  q('.nn-mobile span').textContent='拖动 '+name+' · '+labels[idx];
  q('.nn-mobile output').textContent=number(p[idx],4);
  fields.forEach((el,i)=>{el.value=i<2?x[i]:y;el.previousElementSibling.textContent=f(+el.value)});
  q('.nn-edit h2').textContent=phase===2?'九个参数的梯度':phase===3?'更新后的参数':'单参数调节';
  q('.nn-edit .st-note').textContent=phase===2?'方框中的数值为损失对各参数的偏导数。滑杆调节选中的参数值。':phase===3?'九个参数依据同一轮梯度同时更新。选择参数值查看计算过程。':'选择连线并调节滑杆。色条以零为中心，左负右正。绝对值达到 1 时色条填满。';
  const nextStep=phase===3?'这次更新':'更新预览';
  q('.nn-check').innerHTML=`<b>${name} 的梯度${phase===3?'（更新前）':''}</b><div>${line}</div><div>${nextStep} · ${f(before[idx])} − (${number(u.step[idx],6)}) ≈ <strong>${number(u.p[idx],6)}</strong></div>${adam?'<div>m = '+number(u.m[idx],6)+'　v = '+number(u.v[idx],8)+'</div>':''}`;
 }

 function step(){
  const r=pass(p,x,y,nl),u=update(p,r.g,m,v,t+1,lr,adam);
  const candidate=pass(u.p,x,y,nl);
  if(!Number.isFinite(candidate.loss)||candidate.loss>10000||u.p.some(a=>Math.abs(a)>100)){
   phase=2;render();
   q('.nn-desc').textContent='暂停更新。本次更新将导致损失超过 10,000 或参数绝对值超过 100。实验保留上一步参数。可降低学习率，或还原后比较 tanh 对斜率的影响。';
   return;
  }
  t++;
  prev={p,r,u};p=u.p;m=u.m;v=u.v;phase=3;render();
 }
 function stop(){clearInterval(timer);timer=null;auto.textContent='播放一次';q('.nn-area').classList.add('nn-paused')}
 function choose(i){stop();idx=i;render()}
 q('.nn-canvas').onclick=e=>{let w=e.target.closest('[data-wire]');if(w)choose(+w.dataset.wire)};
 root.querySelectorAll('[data-param]').forEach(b=>b.onclick=()=>choose(+b.dataset.param));
 root.querySelectorAll('[data-nphase]').forEach((b,i)=>b.onclick=()=>{stop();if(i===3){if(phase!==3)step()}else{phase=i;render(false,i!==1)}});
 auto.onclick=()=>{
  if(timer){stop();auto.textContent='继续';return}
  if(phase===3)phase=0;
  auto.textContent='暂停';render(false,phase!==1);
  timer=setInterval(()=>{
   if(document.hidden||!root.isConnected||!root.getClientRects().length){stop();return}
   if(phase===2){stop();step()}else{phase++;render(false,phase===2)}
  },4200);
 };
 document.addEventListener('visibilitychange',stop);
 signal.addEventListener('abort',()=>{stop();document.removeEventListener('visibilitychange',stop)});
 q('[data-zero]').onclick=()=>{
  stop();p[6]=0;idx=0;resetState();phase=2;render();
  q(q('.nn-canvas').hidden?'.nn-large':'.nn-canvas').scrollIntoView({block:'center'});
 };
 q('[data-again]').onclick=()=>{stop();step()};
 q('[data-open]').onclick=()=>go('graph','b93');
 function change(dragging=false){stop();resetState();render(dragging)}
 range.oninput=mobile.oninput=e=>{p[idx]=Number(e.target.value);change(true)};
 fields.forEach((el,i)=>el.oninput=()=>{if(i===2)y=+el.value;else x[i]=+el.value;change()});
 selections[0].onchange=e=>{nl=!e.target.selectedIndex;formula();change()};
 selections[1].onchange=e=>{adam=!!e.target.selectedIndex;change()};
 selections[2].onchange=e=>{lr=+e.target.value;stop();phase=0;render()};
 q('[data-reset]').onclick=()=>{
  if(large)scale(false);
  p=[...start];idx=0;x=[.5,-.25];y=.2;nl=true;adam=false;lr=.1;
  selections[0].selectedIndex=selections[1].selectedIndex=0;selections[2].value=lr;formula();change();
 };
 q('[data-reset]').click();
}
