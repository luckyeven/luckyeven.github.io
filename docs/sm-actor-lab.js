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

function steps(s){
 const {g,o,x,mu,sd,n,h,u,z,a,q,error,loss,da,dz,du,dn,dx,grad}=s;
 const [,v,c,d]=s.weights;
 // Title, highlighted nodes, active edges, calculation, intuition, derivation.
 return [
  ['固定目标下的关节位置反馈','go','',
   '目标 g = '+f(g)+'　当前 o = '+f(o),
   '仅改变当前位置 o 时，目标编码 z 保持不变。解码器根据 o 调整动作 a，下一拍预测位置随之变化。表盘上的弧线表示预测位置与目标之间的偏差。',
   '本例用标量描述关节位置，g 表示下一拍目标位置，o 表示当前位置。图中归一化数值 1 对应向右转动 65°，仅用于示意。选择“下一步”查看各项计算。'],
  ['单输入的三路仿射变换','gh','gh',
   'x₀ = 0.3 × g + 0.1 ≈ '+f(x[0]),
   '三条通路各有一组权重和偏置。权重控制输入影响的方向和大小，偏置决定输入为零时的起点。',
   '第一层只有一个输入 g。另两项是 −0.5g + 0.3 和 0.4g − 0.4。三项合起来得到 x ≈ '+vec(x)+'。下标从 0 开始。'],
  ['LayerNorm 的均值与方差','h','',
   'n₀ = (x₀ − 均值) / s ≈ '+f(n[0]),
   '三个分量共用均值与方差。改变第一项会影响其余两项的归一化结果，反向传播需计入三条路径的贡献。',
   'x ≈ '+vec(x)+'，均值约 '+f(mu)+'。每项减均值再平方，三项取平均，加 0.00001 后开方得到 s ≈ '+f(sd)+'。这里固定增益为 1、偏移为 0，所以 n ≈ '+vec(n)+'。'],
  ['GELU 的逐分量计算','h','',
   'h₀ = n₀ × '+f(cdf(n[0]))+' ≈ '+f(h[0]),
   'GELU 的乘数随输入变化，输入接近零时约为 0.5。较大的正输入对应的乘数接近 1，负输入对应的乘数小于 0.5。由此引入非线性。',
   '乘数 Φ(n) 是标准正态分布在 n 左侧的面积。对 n ≈ '+vec(n)+' 的每个分量分别算 n × Φ(n)，得到 h ≈ '+vec(h)+'。'],
  ['目标编码的加权与限幅','hz','hz',
   'z = tanh('+f(u)+') ≈ '+f(z),
   '对三项加权求和得到 u，再通过 tanh 将编码限制在 −1 与 1 之间。改变目标 g，观察编码 z 的变化。',
   'u = 0.5h₀ + 0.25h₁ − 0.2h₂ ≈ '+f(u)+'。真实策略也把编码器的线性输出送入 tanh，每个编码分量分别处理。'],
  ['目标编码与身体观测的拼接','zoj','zj oj',
   '[z, o] ≈ '+vec([z,o]),
   '目标编码位于第一列，身体观测位于第二列。拼接保留原值，解码器分别对两列加权。',
   '拼接顺序要和训练时相同。对照 B93 的例子，32 列编码在前、103 列观测在后，观测的第 13 号分量落在第 45 号位置。'],
  ['解码器的动作输出','ja','ja',
   'a = 0.8z − 0.4o ≈ '+f(a),
   '固定目标，将当前位置 o 增加 0.1，解码器输出的动作减少 0.04。系数 −0.4 表示动作对当前位置的局部导数。',
   '两项贡献分别是 '+f(c*z)+' 和 '+f(d*o)+'。本例将解码器简化为一层。真实解码器含有隐藏层，两者的末层均为线性输出，未对动作施加 tanh。'],
  ['动作与下一拍位置预测','oaq','oq aq',
   'q′ = o + 0.5a ≈ '+f(q),
   '简化动力学中，动作每增加 0.01，预测位置增加 0.005。两者的变化量之比 0.5 为反传所需的局部导数。',
   '响应系数 0.5 仅用于本算例。SuperMimic 的世界模型从状态、处理后的动作和仿真条件预测速度增量，再积分得到下一状态。'],
  ['下一拍位置的平方误差损失','gql','gl ql',
   'L = ½(q′ − g)² ≈ '+f(loss,5),
   '损失取位置误差平方的一半。因子 ½ 与求导产生的系数 2 相消，损失对预测位置的导数恰为位置误差。',
   '有符号的误差 q′ − g ≈ '+f(error)+'。这里仅考虑一步位置偏差，真实训练还会累计多步奖励并估计后续价值。'],
  ['损失对动作的梯度','lqa','ql aq',
   '∂L/∂a = (q′ − g) × 0.5 ≈ '+f(da),
   (da<0?'负号说明稍微增大动作可以减小损失。':da>0?'正号说明稍微减小动作可以减小损失。':'预测位置与目标重合。')+'高亮数字表示局部导数，权重尚未更新。',
   '先求损失对位置的斜率 ∂L/∂q′ = q′ − g，再乘 ∂q′/∂a = 0.5。目标和初始观测在这里当作给定条件。'],
  ['解码器的参数梯度与输入梯度','ajz','ja zj',
   '∂L/∂z = '+f(da)+' × 0.8 ≈ '+f(dz),
   '动作梯度分别乘以 z 和 o，得到解码器的两个权重梯度。动作梯度乘以权重 0.8，得到目标编码 z 的梯度。',
   '写成 a = cz + do。∂L/∂c = z × ∂L/∂a ≈ '+f(grad[2],5)+'，∂L/∂d = o × ∂L/∂a ≈ '+f(grad[3],5)+'。拼接时 z 放第一列，反传时取回第一列的梯度。'],
  ['tanh 的局部导数与梯度衰减','z','',
   '∂L/∂u = ∂L/∂z × (1 − z²) ≈ '+f(du),
   'tanh 在原点附近比较陡，在两端趋于平缓。z 越接近 ±1，传回编码器的这部分梯度就越小。',
   '把 z = tanh(u) 写成 (exp(2u) − 1) / (exp(2u) + 1)，按商法则求导得到 1 − z² ≈ '+f(1-z*z)+'。'],
  ['编码器末层的权重梯度','zh','hz',
   '∂L/∂v = h₀ × ∂L/∂u ≈ '+f(grad[1],5),
   'v 是 h₀ 前面的权重。若 h₀ 接近零，微调 v 对 u 的影响就很小。沿着同一条连接，还能算出传给 h₀ 的梯度。',
   'u = vh₀ + 0.25h₁ − 0.2h₂。对权重求导要乘输入，对输入求导要乘权重，所以 ∂L/∂h₀ = v × ∂L/∂u ≈ '+f(v*du,5)+'。'],
  ['首层参数的梯度累积','h','',
   '∂L/∂w = g × ∂L/∂x₀ ≈ '+f(grad[0],5),
   '首层权重 w 直接影响 x₀，并通过层归一化间接影响三个输出。将三条路径对 x₀ 的梯度相加，再乘输入 g。',
   'GELU 的斜率是 Φ(n) + nφ(n)，其中 φ 是标准正态密度。把 h 的梯度分别乘各自的斜率，得到 r = ∂L/∂n ≈ '+vec(dn)+'。对均值和尺度一起求导，∂L/∂x₀ = [r₀ − mean(r) − n₀ × mean(r × n)] / s ≈ '+f(dx,5)+'。mean 是三项取平均，r × n 逐项相乘。'],
  ['同步更新四个权重并重新预测','hzjaql','hz zj ja aq ql',
   null,null,
   '四项梯度均在同一组旧参数上计算。本例每步仅更新四个权重，其余参数保持固定。训练库按批次求梯度，再由优化器分组更新。']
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
  const delay=(i===9||i===10||i===14)?edges.indexOf(edge)*.38:0;
  return `<g class="al-edge${on?' on':''}" style="--al-delay:${delay}s"><path d="M${x1+dx*47} ${y1+dy*24} L${endX-dx*4} ${endY-dy*4}"/><path fill="currentColor" stroke="none" transform="translate(${endX} ${endY}) rotate(${angle})" d="M0 0 -7 -4v8Z"/></g>`;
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
// Fixed geometry. The three indicators share a pivot and the same dimensionless
// scale. Convert to screen angle only for drawing, never in the dynamics.
const radial=(v,r)=>{
 const angle=v*65*Math.PI/180;
 return [110+r*Math.sin(angle),24+r*Math.cos(angle)];
};
function arc(from,to,r){
 if(Math.abs(to-from)<1e-7)return '';
 return 'M'+radial(from,r).join(' ')+' A'+r+' '+r+' 0 0 '+Number(to<from)+' '+radial(to,r).join(' ');
}
function dial(){
 const ticks=Array.from({length:21},(_,i)=>{
   const [x1,y1]=radial((i-10)/10,i%5?92:88);
   const [x2,y2]=radial((i-10)/10,96);
   return `<path d="M${x1} ${y1}L${x2} ${y2}"/>`;
 }).join('');
 return `<svg viewBox="0 0 220 140" role="img" aria-label="同一根连杆的当前、目标和下一拍预测">
   <g stroke="var(--muted)" fill="none" opacity=".5" stroke-width="1.35">${ticks}<path d="${arc(-1,1,96)}"/></g>
   <g fill="var(--muted)" font-size="13" text-anchor="middle"><text x="12" y="63">−1</text><text x="110" y="136">0</text><text x="208" y="63">+1</text></g>
   <path d="M80 5H140L130 23H90Z" fill="var(--rule)" stroke="var(--muted)" stroke-width="1.3"/>
   <path class="al-gap" stroke="var(--nn-error)" stroke-width="5" fill="none"/>
   <g data-needle="o" stroke="var(--muted)">
    <path d="M110 24V118" stroke-width="3" stroke-dasharray="4 3"/>
    <rect x="106" y="114" width="8" height="8" rx="1" fill="currentColor" stroke="none"/>
   </g>
   <g data-needle="g" stroke="var(--nn-pin)">
    <path d="M110 24V123" stroke-width="2" stroke-dasharray="5 3"/>
    <circle cx="110" cy="122" r="7" stroke-width="3" fill="var(--surface)"/>
    <circle cx="110" cy="122" r="2" fill="var(--nn-pin)"/>
   </g>
   <g data-needle="q" stroke="var(--nn-front)">
    <path d="M100 24L104 102Q110 112 116 102L120 24Z" fill="var(--surface)" stroke-width="2.5"/>
    <path d="M110 35V90" stroke-width="5" stroke-linecap="round"/>
    <circle cx="110" cy="101" r="4" stroke="none" fill="var(--nn-front)"/>
   </g>
   <circle cx="110" cy="24" r="12" fill="var(--plate)" stroke="var(--ink)" stroke-width="2"/>
   <circle cx="110" cy="24" r="5" fill="var(--ink)"/>
 </svg>`;
}
function dialState(panel,s){
 for(const name of ['g','o','q']){
   panel.querySelector('[data-needle='+name+']').style.transform=`rotate(${-65*s[name]}deg)`;
   panel.querySelector('[data-pos='+name+']').textContent=f(s[name]);
 }
 panel.style.setProperty('--al-pose',(-65*s.o)+'deg');
 panel.querySelector('.al-gap').setAttribute('d',arc(s.q,s.g,84));
 panel.querySelector('[data-pos=gap]').textContent=f(Math.abs(s.error));
 panel.querySelector('svg').setAttribute('aria-label',
   `当前 ${f(s.o)}，预测 ${f(s.q)}，目标 ${f(s.g)}，相差 ${f(Math.abs(s.error))}`);
}
// One command, one target and one observation throughout. Re-evaluate the
// gradients after each write. This is not a rollout from q' to the next q.
export function repeatSample(g,o,count=30){
 const runs=[actorPass(g,o)];
 for(let t=0;t<count;t++)runs.push(actorPass(g,o,runs[t].next));
 return runs;
}

// Signed strips use a common scale so the three channels can be compared
// before and after LayerNorm and GELU.
function channels(i,s){
 const stages={
  1:['线性 x',s.x],
  2:['归一 n',s.n],
  3:['激活 h',s.h],
  4:['对 u 的贡献',s.h.map((h,j)=>h*[s.weights[1],.25,-.2][j])],
  12:['∂L/∂h',[s.weights[1],.25,-.2].map(k=>s.du*k)],
  13:['∂L/∂n',s.dn]
 };
 const row=stages[i];
 if(!row){
  const trace={
    0:'编码 z '+f(s.z)+'　动作 a '+f(s.a),
    5:'目标编码在前，当前观测在后',
    6:'目标贡献 '+f(s.z*s.weights[2])+'　当前贡献 '+f(s.o*s.weights[3]),
    7:'当前位置 '+f(s.o)+'，移动量 '+f(.5*s.a),
    8:'预测 − 目标 = '+f(s.error),
    9:'损失 → 预测 → 动作，反向求斜率',
    10:'动作 → 拼接 → 目标编码',
    11:'梯度乘上 '+f(1-s.z*s.z)+'，再向前一层传',
    14:'动作 '+f(s.a)+'　预测 '+f(s.q)+'　目标 '+f(s.g)
  };
  return '<div class="al-trace">'+trace[i]+'</div>';
 }
 return `<div class="al-vector"><span>${row[0]}</span>${row[1].map((v,j)=>{
   const width=Math.abs(v)*100/(2*(i>=12?.65:1.5));
   return `<div><span>${j} · ${f(v)}</span><i><b style="width:${width}%;${v<0?'right':'left'}:50%"></b></i></div>`;
 }).join('')}</div>`;
}
function weightsTable(s,t){
 const labels=['编码首层 w','编码末层 v','解码 c','解码 d'];
 return '<table aria-label="梯度下降前后"><caption>第 '+t+' 次更新，逐项减去 0.1 × 梯度</caption><thead><tr><th>权重</th><th>原值</th><th>梯度</th><th>新值</th></tr></thead><tbody>'+labels.map((label,i)=>'<tr><th>'+label+'</th><td>'+f(s.weights[i],4)+'</td><td>'+f(s.grad[i],4)+'</td><td>'+f(s.next[i],4)+'</td></tr>').join('')+'</tbody></table>';
}
export function mountActorLab(host){
 host.classList.add('al-lab');
 host.innerHTML=`<div class="viz-head"><h2>单关节模型的前向计算与反向传播</h2></div>
 <div class="al-intro">实心杆标出下一拍的预测位置，空心圆标出目标。拖动“当前”滑块观察位置反馈，选择“更新权重”可在同一样本上连续更新 30 次。参数与数值均为教学示例。</div>
 <div class="units" role="group" aria-label="跳到计算阶段">${groups.map(([name,start])=>'<button type="button" data-al-tab="'+start+'">'+name+'</button>').join('')}</div>
 <div class="al-inputs">${[['目标 g','g',.6],['当前 o','o',-.5]].map(([label,name,v])=>`<label>${label}<b data-al-read="${name}"></b><input type="range" data-al="${name}" aria-label="${label}" min="-1" max="1" step=".05" value="${v}"></label>`).join('')}</div>
 <div class="al-stage">
   <div class="al-joint">${dial()}
    <div class="al-positions">${[['o','当前'],['q','预测'],['g','目标'],['gap','相差']].map(([key,label])=>`<span>${label}<b data-pos="${key}"></b></span>`).join('')}</div>
   </div>
   <div class="al-chart"></div>
 </div>
 <div class="al-strip"></div>
 <div class="al-repeat" hidden>
   <button type="button" data-al-many>更新至 30 步</button>
   <label><span>已更新 <b>1</b> 次</span><input type="range" data-al-count min="0" max="30" step="1" aria-label="同一样本更新次数" value="1"></label>
 </div>
 <div class="al-controls">
  <button type="button" data-al-prev>上一步</button><button type="button" data-al-play>播放</button><button type="button" data-al-next>下一步</button><button type="button" data-al-reset>重置</button>
 </div>
 <div class="al-track"><input type="range" data-al-frame min="0" step="1" aria-label="计算步骤"><span></span></div>
 <div class="al-explain" aria-live="polite" aria-atomic="true"><strong></strong><div class="al-formula"></div><div class="al-why"></div></div>
 <div class="al-weights"></div>
 <details class="al-more"><summary>本步计算过程</summary><div></div></details>`;
 const q=s=>host.querySelector(s);
 const goal=q('[data-al=g]'),obs=q('[data-al=o]'),track=q('[data-al-frame]'),play=q('[data-al-play]');
 const many=q('[data-al-many]'),count=q('[data-al-count]'),repeat=q('.al-repeat');
 const panel=q('.al-joint');
 let index=0,timer=null,trainTimer=null,history;
 function recalculate(){
  history=repeatSample(+goal.value,+obs.value);
  count.value=1;
 }
 function draw(){
  const [s]=history,frames=steps(s),last=frames.length-1;
  const [title,nodes,edges,calc,note,math]=frames[index],group=groupOf(index);
  const final=index===last,t=final?+count.value:0,shown=history[t];
  host.dataset.alPhase=group;host.dataset.alStep=index;
  host.querySelectorAll('[data-al-tab]').forEach((b,k)=>b.setAttribute('aria-pressed',String(group===k)));
  q('[data-al-read=g]').textContent=f(s.g,2);
  q('[data-al-read=o]').textContent=f(s.o,2);
  dialState(panel,shown);
  q('.al-chart').innerHTML=picture(shown,index,nodes,edges.split(' '));
  q('.al-strip').innerHTML=channels(index,shown);
  q('[data-al-prev]').disabled=index===0;
  q('[data-al-next]').disabled=final;
  track.max=last;track.value=index;track.setAttribute('aria-valuetext',(index+1)+' / '+frames.length+' '+title);
  q('.al-track span').textContent=(index+1)+' / '+frames.length;
  repeat.hidden=!final;
  repeat.querySelector('b').textContent=t;
  if(final&&timer)pause();
  if(t===30&&trainTimer)pause();
  many.textContent=trainTimer?'暂停更新':t===30?'重播 30 步':'更新至 30 步';
  q('.al-explain').setAttribute('aria-live',trainTimer?'off':'polite');
  q('.al-explain strong').textContent=final?(t===0?'回到更新前':t===1?title:'同一个输入，第 '+t+' 次更新后'):title;
  q('.al-formula').textContent=final?'损失 '+f(s.loss,5)+' → '+f(shown.loss,5):calc;
  q('.al-why').textContent=final?'固定当前位置和目标。动作从 '+f(s.a,4)+' 变为 '+f(shown.a,4)+'，预测误差的绝对值为 '+f(Math.abs(shown.error),4)+'。每次更新后均从同一起点重新预测。表盘上的弧线越短，误差越小。':note;
  q('.al-weights').innerHTML=t>0?weightsTable(history[t-1],t):'';
  q('.al-more div').textContent=final?'每一步使用更新后的参数重新计算动作、损失和四个梯度。'+math:math;
  play.textContent=timer?'暂停':final?'重播':'播放';
 }
 function pause(){
  clearInterval(timer);timer=null;
  clearInterval(trainTimer);trainTimer=null;
  host.classList.remove('al-running','al-training');
  q('.al-explain').setAttribute('aria-live','polite');
  play.textContent=index===+track.max?'重播':'播放';
  many.textContent=+count.value===30?'重播 30 步':'更新至 30 步';
 }
 function jump(i){pause();index=i;count.value=1;draw()}
 host.querySelectorAll('[data-al-tab]').forEach(b=>b.onclick=()=>jump(+b.dataset.alTab));
 goal.oninput=obs.oninput=()=>{recalculate();jump(index)};
 track.oninput=()=>jump(+track.value);
 count.oninput=()=>{pause();draw()};
 q('[data-al-prev]').onclick=()=>jump(index-1);
 q('[data-al-next]').onclick=()=>jump(index+1);
 q('[data-al-reset]').onclick=()=>{goal.value=goal.defaultValue;obs.value=obs.defaultValue;recalculate();jump(0)};
 const unavailable=()=>document.hidden||!host.isConnected||!host.getClientRects().length;
 many.onclick=()=>{
  if(trainTimer)return pause();
  if(+count.value===30)count.value=0;
  host.classList.add('al-training');
  trainTimer=setInterval(()=>{
    if(unavailable())return pause();
    count.stepUp();draw();
  },205);
  draw();
 };
 play.onclick=()=>{
  const resume=timer!==null;
  pause();
  if(resume)return;
  if(index===+track.max){index=0;count.value=1}
  else if(index===0)index=1;
  host.classList.add('al-running');
  timer=setInterval(()=>{
   if(unavailable())return pause();
   index++;draw();
  },4400);
  draw();
 };
 q('.al-more').ontoggle=()=>{if(q('.al-more').open)pause()};
 document.addEventListener('visibilitychange',pause);
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pause()});
 observer?.observe(host);
 recalculate();draw();
 return ()=>{pause();observer?.disconnect();document.removeEventListener('visibilitychange',pause)};
}
