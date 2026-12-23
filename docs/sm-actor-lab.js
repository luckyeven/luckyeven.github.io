// A one-step scalar teaching model. The four adjustable weights are w, v, c, d.
// Only the operation order follows models.py. All constants here are illustrative.
const initial=[.3,.5,.8,-.4], rate=.1;
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const pdf=x=>Math.exp(-.5*x*x)/Math.sqrt(2*Math.PI);
// After LayerNorm with unit gain and zero bias |n| <= sqrt(2) for three channels.
// Integrate the standard normal density by its power series in this small range.
function cdf(x){
 let term=x,sum=x;
 for(let k=1;k<=20;k++){term*=-x*x/(2*k);sum+=term/(2*k+1)}
 return .5+sum/Math.sqrt(2*Math.PI);
}
export function actorPass(g,o,weights=initial){
 const [w,v,c,d]=weights;
 const x=[w*g+.1,-.5*g+.3,.4*g-.4];
 const mu=mean(x),sd=Math.sqrt(mean(x.map(t=>(t-mu)**2))+1e-5);
 const n=x.map(t=>(t-mu)/sd);
 const h=n.map(t=>t*cdf(t));
 const u=v*h[0]+.25*h[1]-.2*h[2],z=Math.tanh(u);
 const a=c*z+d*o,q=o+.5*a,error=q-g,loss=.5*error**2;
 const da=.5*error,dz=c*da,du=dz*(1-z*z);
 const dn=n.map((t,i)=>du*[v,.25,-.2][i]*(cdf(t)+t*pdf(t)));
 // All three outputs of LayerNorm depend on x[0].
 const dx=(dn[0]-mean(dn)-n[0]*mean(n.map((t,i)=>t*dn[i])))/sd;
 const grad=[g*dx,du*h[0],da*z,da*o];
 const next=weights.map((t,i)=>t-rate*grad[i]);
 return {g,o,weights,x,mu,sd,n,h,u,z,a,q,error,loss,da,dz,du,dn,dx,grad,next};
}
const f=(x,n=3)=>Math.abs(x)<.5*10**(-n)?'0':x.toFixed(n).replace('-','−');
const vec=a=>'['+a.map(t=>f(t)).join(', ')+']';
const groups=[['目标编码',0],['动作解码',5],['反向传播',9],['更新权重',14]];
const groupOf=step=>groups.filter(([,start])=>step>=start).length-1;

function steps(s,after){
 const {g,o,x,mu,sd,n,h,u,z,a,q,error,loss,da,dz,du,dn,dx,grad}=s;
 const [,v,c,d]=s.weights;
 // Title, highlighted nodes, active edges, calculation, intuition, derivation.
 return [
  ['先试一次，只动身体观测','go','',
   '目标 g = '+f(g)+'　当前 o = '+f(o),
   '先拖动 o，观察编码 z 和动作 a。目标相同，编码就相同。解码器还能看到当前姿态，所以会换一个动作。',
   '把弯曲程度简化成一个数。g 是希望下一拍达到的位置，o 是现在的位置。两者用同一尺度，正值表示向前弯。图中显示完整试算，点下一步逐项拆开。'],
  ['同一个输入，三种线性组合','gh','gh',
   'x₀ = 0.3 × g + 0.1 ≈ '+f(x[0]),
   '三条通路各有一组权重和偏置。权重控制输入影响的方向和大小，偏置决定输入为零时的起点。',
   '第一层只有一个输入 g。另两项是 −0.5g + 0.3 和 0.4g − 0.4。三项合起来得到 x ≈ '+vec(x)+'。下标从 0 开始。'],
  ['LayerNorm 看同一层的三个数','h','',
   'n₀ = (x₀ − 均值) / s ≈ '+f(n[0]),
   '把三项一起移到零附近，再用同一个尺度缩放。即使只改第一项，另外两项也会受影响。反传时要记住这点。',
   'x ≈ '+vec(x)+'，均值约 '+f(mu)+'。每项减均值再平方，三项取平均，加 0.00001 后开方得到 s ≈ '+f(sd)+'。这里固定增益为 1、偏移为 0，所以 n ≈ '+vec(n)+'。'],
  ['GELU 如何改变一个数？','h','',
   'h₀ = n₀ × '+f(cdf(n[0]))+' ≈ '+f(h[0]),
   '乘数随输入变化。靠近零时约留一半，较大的正值保留得更多，负值也可能传到下一层。这样网络能表达弯曲的输入输出关系。',
   '乘数 Φ(n) 是标准正态分布在 n 左侧的面积。对 n ≈ '+vec(n)+' 的每个分量分别算 n × Φ(n)，得到 h ≈ '+vec(h)+'。'],
  ['把三项合成一个目标编码','hz','hz',
   'z = tanh('+f(u)+') ≈ '+f(z),
   '三项按不同权重相加，得到 u。tanh 把它压到 −1 和 1 之间。现在换个目标 g，观察 z 如何变化。',
   'u = 0.5h₀ + 0.25h₁ − 0.2h₂ ≈ '+f(u)+'。真实策略也把编码器的线性输出送入 tanh，每个编码分量分别处理。'],
  ['拼接保留两条线索','zoj','zj oj',
   '[z, o] ≈ '+vec([z,o]),
   '第一列是目标编码，第二列是身体观测。拼接只把两列排在一起，下一步才由解码器决定各看多少。',
   '拼接顺序要和训练时相同。对照 B93 的例子，32 列编码在前、103 列观测在后，观测的第 13 号分量落在第 45 号位置。'],
  ['解码器怎样决定动作？','ja','ja',
   'a = 0.8z − 0.4o ≈ '+f(a),
   '固定目标，把当前弯曲程度 o 增加 0.1。这个解码器给出的动作会减少 0.04。系数 −0.4 决定了这条反馈有多强。',
   '两项贡献分别是 '+f(c*z)+' 和 '+f(d*o)+'。这里把解码器缩成一层，真实解码器还有隐藏层。两者末层都是线性输出，动作后面没有再接 tanh。'],
  ['让动作影响下一拍','oaq','oq aq',
   'q′ = o + 0.5a ≈ '+f(q),
   '用一条可求导的公式代替复杂动力学。动作多给 0.01，预测位置就增加 0.005。反传需要的正是这个比例。',
   '0.5 是给这道题选的响应系数。SuperMimic 的世界模型从状态、处理后的动作和仿真条件预测速度增量，再积分得到下一状态。'],
  ['下一拍离目标多远？','gql','gl ql',
   'L = ½(q′ − g)² ≈ '+f(loss,5),
   '把预测位置和目标相减，再平方，偏差越大损失越大。乘 ½ 可以让求导时冒出的 2 正好消掉。',
   '有符号的误差 q′ − g ≈ '+f(error)+'。这里仅考虑一步位置偏差，真实训练还会累计多步奖励并估计后续价值。'],
  ['沿着预测找到动作梯度','lqa','ql aq',
   '∂L/∂a = (q′ − g) × 0.5 ≈ '+f(da),
   (da<0?'负号说明稍微增大动作可以减小损失。':da>0?'正号说明稍微减小动作可以减小损失。':'此处预测正好命中目标。')+'橙色数字表示斜率，权重还没改。',
   '先求损失对位置的斜率 ∂L/∂q′ = q′ − g，再乘 ∂q′/∂a = 0.5。目标和初始观测在这里当作给定条件。'],
  ['从解码器分出两条路径','ajz','ja zj',
   '∂L/∂z = '+f(da)+' × 0.8 ≈ '+f(dz),
   '要更新解码器，就把动作梯度分别乘 z 和 o。要把误差传给编码器，就乘连接 z 的权重 0.8。',
   '写成 a = cz + do。∂L/∂c = z × ∂L/∂a ≈ '+f(grad[2],5)+'，∂L/∂d = o × ∂L/∂a ≈ '+f(grad[3],5)+'。拼接时 z 放第一列，反传时取回第一列的梯度。'],
  ['穿过 tanh 时，梯度会缩小多少？','z','',
   '∂L/∂u = ∂L/∂z × (1 − z²) ≈ '+f(du),
   'tanh 在原点附近比较陡，在两端趋于平缓。z 越接近 ±1，传回编码器的这部分梯度就越小。',
   '把 z = tanh(u) 写成 (exp(2u) − 1) / (exp(2u) + 1)，按商法则求导得到 1 − z² ≈ '+f(1-z*z)+'。'],
  ['给编码器的末层算梯度','zh','hz',
   '∂L/∂v = h₀ × ∂L/∂u ≈ '+f(grad[1],5),
   'v 是 h₀ 前面的权重。若 h₀ 接近零，微调 v 对 u 的影响就很小。沿着同一条连接，还能算出传给 h₀ 的梯度。',
   'u = vh₀ + 0.25h₁ − 0.2h₂。对权重求导要乘输入，对输入求导要乘权重，所以 ∂L/∂h₀ = v × ∂L/∂u ≈ '+f(v*du,5)+'。'],
  ['三条路径汇回第一层','h','',
   '∂L/∂w = g × ∂L/∂x₀ ≈ '+f(grad[0],5),
   '第一层的权重 w 只直接改变 x₀，层归一化却会让它影响全部三项。三条路径的梯度先加起来，再乘输入 g。',
   'GELU 的斜率是 Φ(n) + nφ(n)，其中 φ 是标准正态密度。把 h 的梯度分别乘各自的斜率，得到 r = ∂L/∂n ≈ '+vec(dn)+'。对均值和尺度一起求导，∂L/∂x₀ = [r₀ − mean(r) − n₀ × mean(r × n)] / s ≈ '+f(dx,5)+'。mean 是三项取平均，r × n 逐项相乘。'],
  ['同时改四个权重，再算一遍','hzjaql','hz zj ja aq ql',
   '损失 '+f(loss,5)+' → '+f(after.loss,5),
   '每个权重减去 0.1 倍自己的梯度。保持输入不变，动作从 '+f(a,4)+' 变为 '+f(after.a,4)+'。退回上一步可看更新前的梯度。',
   '四项梯度都在同一套旧参数上求出。这里用一步梯度下降，只改四个权重，其余参数固定。真实训练使用自己的优化器和一批样本。']
 ];
}
const coords={g:[49,28],h:[170,28],z:[291,28],o:[170,106],j:[291,106],l:[49,184],q:[170,184],a:[291,184]};
const links=['gh','hz','zj','oj','ja','oq','aq','ql','gl'];
function picture(s,i,active,edges){
 const rev=groupOf(i)===2;
 const {g,o,x,n,h,z,a,q,loss,da,dz,du,error,dx}=s;
 const labels={
  g:['目标 g',f(g)],o:['当前 o',f(o)],
  h:i===1?['线性 x₀',f(x[0])]:i===2?['归一 n₀',f(n[0])]:['激活 h₀',f(h[0])],
  z:['编码 z',f(z)],j:['拼接','['+f(z,2)+', '+f(o,2)+']'],
  a:['动作 a',f(a)],q:['预测 q′',f(q)],l:['损失 L',f(loss,4)]
 };
 if(rev){
  labels.q=['∂L/∂q′',f(error)];
  labels.a=['∂L/∂a',f(da)];
  if(i>=10){labels.j=['取第 1 列',f(dz)];labels.z=['∂L/∂z',f(dz)]}
  if(i>=11)labels.z=['∂L/∂u',f(du)];
  if(i>=12)labels.h=['∂L/∂h₀',f(s.weights[1]*du)];
  if(i>=13)labels.h=['∂L/∂x₀',f(dx)];
 }
 const paths=links.map(edge=>{
  const on=edges.includes(edge);
  const back=rev&&['ql','aq','ja','zj','hz'].includes(edge);
  const [from,to]=back?[edge[1],edge[0]]:edge;
  const [x1,y1]=coords[from],[x2,y2]=coords[to];
  const dx=Math.sign(x2-x1),dy=Math.sign(y2-y1);
  const endX=x2-48*dx,endY=y2-25*dy;
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  return `<g class="al-edge${on?' on':''}"><path d="M${x1+dx*47} ${y1+dy*24} L${endX-dx*4} ${endY-dy*4}"/><path fill="currentColor" stroke="none" transform="translate(${endX} ${endY}) rotate(${angle})" d="M0 0 -7 -4v8Z"/></g>`;
 }).join('');
 const nodes=Object.entries(coords).map(([id,[x,y]])=>{
  const [name,value]=labels[id],on=active.includes(id);
  return `<g class="al-node${on?' on':''}" transform="translate(${x} ${y})"><rect x="-46" y="-23" width="92" height="46" rx="10"/><text y="-5">${name}</text><text class="al-num" y="14" font-size="${id==='j'&&!(rev&&i>=10)?13:16}">${value}</text></g>`;
 }).join('');
 const desc=Object.values(labels).map(([t,v])=>t+' '+v).join('，');
 return `<svg viewBox="0 0 340 212" role="img" aria-label="${desc}">${paths}${nodes}
  <text x="92" y="101" fill="var(--muted)" text-anchor="middle" font-size="13">对照</text>
  <text x="92" y="117" fill="var(--muted)" text-anchor="middle" font-size="13">目标</text></svg>`;
}
function weightsTable(s){
 const labels=['编码首层 w','编码末层 v','解码 c','解码 d'];
 return '<table aria-label="梯度下降前后"><thead><tr><th>权重</th><th>原值</th><th>梯度</th><th>新值</th></tr></thead><tbody>'+labels.map((label,i)=>'<tr><th>'+label+'</th><td>'+f(s.weights[i],1)+'</td><td>'+f(s.grad[i],4)+'</td><td>'+f(s.next[i],4)+'</td></tr>').join('')+'</tbody></table>';
}
export function mountActorLab(host){
 host.classList.add('al-lab');
 host.innerHTML=`<div class="viz-head"><h2>一个关节的前向与反传</h2></div>
 <div class="al-intro">策略用 3 个隐藏单元算出动作，再由简化的动力学公式预测关节位置。图中数值是教学示例。</div>
 <div class="units" role="group" aria-label="跳到计算阶段">${groups.map(([name,start])=>'<button type="button" data-al-tab="'+start+'">'+name+'</button>').join('')}</div>
 <div class="al-inputs">${[['目标 g','g',.6],['当前 o','o',-.5]].map(([label,name,v])=>`<label>${label}<b data-al-read="${name}"></b><input type="range" data-al="${name}" aria-label="${label}" min="-1" max="1" step=".05" value="${v}"></label>`).join('')}</div>
 <div class="al-chart"></div>
 <div class="al-controls">
  <button type="button" data-al-prev>上一步</button><button type="button" data-al-play>播放</button><button type="button" data-al-next>下一步</button><button type="button" data-al-reset>重置</button>
 </div>
 <div class="al-track"><input type="range" data-al-frame min="0" step="1" aria-label="计算步骤"><span></span></div>
 <div class="al-explain" aria-live="polite" aria-atomic="true"><strong></strong><div class="al-formula"></div><div class="al-why"></div></div>
 <div class="al-weights"></div>
 <details class="al-more"><summary>展开这一步的计算</summary><div></div></details>`;
 const q=s=>host.querySelector(s);
 const goal=q('[data-al=g]'),obs=q('[data-al=o]'),track=q('[data-al-frame]'),play=q('[data-al-play]');
 let index=0,timer=null;
 function draw(){
  const s=actorPass(+goal.value,+obs.value),after=actorPass(s.g,s.o,s.next);
  const frames=steps(s,after),last=frames.length-1;
  const [title,nodes,edges,calc,note,math]=frames[index],group=groupOf(index);
  host.dataset.alPhase=group;
  host.querySelectorAll('[data-al-tab]').forEach((b,k)=>b.setAttribute('aria-pressed',String(group===k)));
  q('[data-al-read=g]').textContent=f(s.g,2);
  q('[data-al-read=o]').textContent=f(s.o,2);
  q('.al-chart').innerHTML=picture(index===last?after:s,index,nodes,edges.split(' '));
  q('[data-al-prev]').disabled=index===0;
  q('[data-al-next]').disabled=index===last;
  track.max=last;track.value=index;track.setAttribute('aria-valuetext',(index+1)+' / '+frames.length+' '+title);
  q('.al-track span').textContent=(index+1)+' / '+frames.length;
  q('.al-explain strong').textContent=title;
  q('.al-formula').textContent=calc;
  q('.al-why').textContent=note;
  q('.al-weights').innerHTML=index===last?weightsTable(s):'';
  q('.al-more div').textContent=math;
  if(index===last)pause();
  play.textContent=timer?'暂停':index===last?'重播':'播放';
 }
 function pause(){
  clearInterval(timer);timer=null;host.classList.remove('al-running');
  play.textContent=index===+track.max?'重播':'播放';
 }
 function jump(i){pause();index=i;draw()}
 host.querySelectorAll('[data-al-tab]').forEach(b=>b.onclick=()=>jump(+b.dataset.alTab));
 goal.oninput=obs.oninput=()=>jump(index);
 track.oninput=()=>jump(+track.value);
 q('[data-al-prev]').onclick=()=>jump(index-1);
 q('[data-al-next]').onclick=()=>jump(index+1);
 q('[data-al-reset]').onclick=()=>{goal.value=goal.defaultValue;obs.value=obs.defaultValue;jump(0)};
 play.onclick=()=>{
  if(timer){pause();return}
  if(index===+track.max)index=0;
  else if(index===0)index=1;
  host.classList.add('al-running');
  timer=setInterval(()=>{
   if(!host.isConnected||!host.getClientRects().length)return pause();
   index++;draw();
  },5200);
  draw();
 };
 q('.al-more').ontoggle=()=>{if(q('.al-more').open)pause()};
 document.addEventListener('visibilitychange',pause);
 draw();
 return ()=>{pause();document.removeEventListener('visibilitychange',pause)};
}
