// The small diagrams work locally, including inside the reading pack.
import {study} from './sm-lab-data.js?v=492900';
import {release,clips} from './motions/verified-index.js?v=492900';
const labTitle=['左膝跟上了吗？','从动作到力矩','拆开一帧观测','沿着网络读形状','世界模型预测什么？','梯度从哪里回来？','这次训练会停在哪一步？','逐段核对动作误差'];
const trace=[
 ['基座','10 维','高度 1、重力投影 3、机身线速度 3、机身角速度 3。占观测的第 0–9 列。'],
 ['关节角','31 维','第 10–40 列按 B93 轴表排列。第 95 帧的左膝在第 13 列，约 0.615794 rad。'],
 ['角速度','31 维','第 41–71 列给出 31 轴的当前速度。左膝在第 44 列，单位 rad/s。'],
 ['上次动作','31 维','第 72–102 列是上一次策略的原始输出。初始帧用零，后续帧沿用上一拍的值。']
];
const nets=[
 ['目标','710','10 个目标时刻。每个时刻有 62 个关节量、3 个相对位置分量和 6 个旋转分量。'],
 ['编码器','32','710 → 512 → 256 → 128 → 32。把未来动作压成一个经 tanh 限幅的向量。'],
 ['拼接','135','把 32 维向量放在前面，再接 103 维观测。改变顺序会给第一层送错输入。'],
 ['解码器','31','135 → 512 → 256 → 128 → 31。每个输出对应一个关节，随后换算成目标角。']
];
const dynamics=[
 ['状态','72','当前基座和关节状态。与 Actor 相比，这里去掉了 31 维上次动作。'],
 ['目标角','31','把本次动作乘以各轴缩放再加零位，得到这一拍要追赶的角度。'],
 ['上下文','35','训练环境提供的仿真参数与条件。三部分拼接成 138 维，送入动力学网络。'],
 ['速度增量','37','网络输出 3 维基座线速度增量、3 维角速度增量和 31 维关节速度增量。姿态还需要积分。']
];
const chain=[
 ['起点','x₀','从回放中取初态。把 k 设为 0.4，用简化模型 xₜ₊₁ = (1 − 0.5k)xₜ 做两步预测。'],
 ['第一步','x₁','x₁ = 0.8，第一步对 k 的导数是 −0.5。这个中间状态会影响下一步的输入。'],
 ['第二步','x₂','x₂ = 0.64。求导要加两条路径，−0.5 × 0.8 + 0.8 × (−0.5) = −0.8。'],
 ['损失','L','L = ½x₂²。反向传回的梯度为 0.64 × (−0.8) = −0.512。下文可以用数值差分验证。']
];
const layerRows=[trace,nets,dynamics,chain];
function layerDiagram(host,i){
 const stages=layerRows[i-2];
 const text=['四段合计 103 维 · 点选查看列号','Actor 前向计算 · 点选查看网络','三个输入，一组预测 · 点选查看','两步教学例子 · 点选各步'][i-2];
 const op=['+++','→→→','++→','→→→'][i-2];
 host.innerHTML='<small>'+text+'</small><div class="units">'+stages.map(([title,n],k)=>
  (k?'<span aria-hidden="true">'+op[k-1]+'</span>':'')+'<button type="button"><strong>'+n+'</strong>'+title+'</button>').join('')+'</div><p aria-live="polite"></p>';
 const buttons=[...host.querySelectorAll('button')];
 function choose(k){
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(k===j)));
  host.querySelector('p').textContent=stages[k][2];
 }
 buttons.forEach((b,k)=>b.onclick=()=>choose(k));choose(i===5?3:0);
}
function knee(host){
 const curve=study.knee,n=curve.length,angle=v=>v*180/(Math.PI*1e6);
 const angles=curve.flat().map(angle),lo=Math.floor(Math.min(...angles)/10)*10,hi=Math.ceil(Math.max(...angles)/10)*10;
 const x=k=>10+k/(n-1)*480,y=v=>95-85*(angle(v)-lo)/(hi-lo);
 const line=c=>curve.map((a,k)=>(k?'L':'M')+x(k).toFixed(1)+' '+y(a[c]).toFixed(1)).join('');
 host.innerHTML=`<small>L01 前行 · ${release.step} 步 · ${release.fps} Hz · 拖动滑块逐帧看误差</small>
 <div class="knee-chart"><svg viewBox="0 0 500 106" aria-label="左膝角度曲线，蓝色为参考，橙色为策略回放" role="img" fill="none" stroke-width="2.5">
 <path d="M10 10H490M10 52H490M10 95H490" stroke="currentColor" opacity=".12" stroke-width="1"/>
 <path d="${line(0)}" stroke="var(--blue)"/><path d="${line(1)}" stroke="var(--ember)"/>
 <line y1="3" y2="103" stroke="currentColor" opacity=".58" stroke-width="1.5"/><circle r="5" fill="var(--blue)"/><circle r="4" fill="var(--ember)"/></svg></div>
 <input type="range" aria-label="左膝采样帧" min="0" max="${n-1}" value="95">
 <output class="viz-read"></output>`;
 const input=host.querySelector('input'),dots=host.querySelectorAll('circle'),bar=host.querySelector('line');
 input.oninput=()=>{
  const k=+input.value;
  for(const attr of ['x1','x2'])bar.setAttribute(attr,x(k));
  dots.forEach((d,j)=>{d.setAttribute('cx',x(k));d.setAttribute('cy',y(curve[k][j]))});
  const [ref,run]=curve[k].map(angle);
  host.querySelector('output').innerHTML=`<b>第 ${k} 帧 · ${(k/50).toFixed(2)} s</b><span>参考 ${ref.toFixed(2)}°</span><span>仿真 ${run.toFixed(2)}°</span>`;
 };
 input.oninput();
}
function motor(host){
 host.innerHTML=`<small>仓库快照 · L01 · 第 95 帧 · 调节左膝策略输出</small>
 <div class="motor-scale"><div class="motor-arc"><svg viewBox="0 0 160 128" stroke="currentColor" stroke-linecap="round" stroke-width="11" fill="none" role="img" aria-label="左膝实测角与指令角对照">
 <path d="M82 12V62"/><path d="M82 62V115" stroke="var(--ember)" transform="rotate(35.282 82 62)"/>
 <g stroke="var(--blue)" stroke-width="5" stroke-dasharray="5 7"><path d="M82 62V121"/></g><circle cx="82" cy="62" r="9" fill="var(--surface)" stroke-width="5"/></svg></div>
 <div><span>实测角　35.28°</span><b></b><strong></strong></div></div>
 <label>动作 a <output></output><input type="range" min="-0.25" max="1.75" step="0.000001" value="0.809743" aria-label="左膝动作"></label>
 <small>保持当前角度与速度不变，估算左膝瞬时 PD 力矩，限幅 ±300 N·m。</small>`;
 const input=host.querySelector('input');
 input.oninput=()=>{
  const u=+input.value,q=u*Math.PI/4,torque=513.965652615*(q-.615794395)-32.720069677*.008653596;
  host.querySelector('g').setAttribute('transform','rotate('+(u*45)+' 82 62)');
  host.querySelector('output').textContent=u.toFixed(4);
  host.querySelector('b').textContent='目标角　'+(u*45).toFixed(2)+'°';
  host.querySelector('strong').textContent=Math.max(-300,Math.min(300,torque)).toFixed(2)+' N·m'+(Math.abs(torque)>300?' · 限幅':'');
 };input.oninput();
}
function plan(host){
 host.innerHTML=`<div class="plan-pick"><button type="button">从头训练</button><button type="button">从仓库快照续训</button></div>
 <div class="plan-rail"><span><small>起始步</small><b></b></span><i><em>+20,000</em></i><span><small>目标步</small><b></b></span></div>
 <p class="explain" aria-live="polite"></p>`;
 const buttons=host.querySelectorAll('button');
 function update(k){
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===k)));
  const steps=host.querySelectorAll('b');
  steps[0].textContent=k?'482,900':'0';steps[1].textContent=k?'502,900':'20,000';
  host.querySelector('p').textContent=k?'resume 会在已有步数上追加。若本机有更新的存档，请以实际加载的步数为起点。':'start 创建新的训练记录，从随机初始化的模型起步。这里按 20,000 步演示。';
 }
 buttons.forEach((b,j)=>b.onclick=()=>update(j));update(1);
}
function score(host){
 const warnings=clips.filter(c=>c.stop!=null);
 host.innerHTML=`<small>${release.step} 步</small>
 <div class="score-grid"></div><div class="score-caption"><span>${clips.length-warnings.length} 段未触发预警</span><span>${warnings.length} 段超限</span></div>
 <div class="score-pick"><select aria-label="选择验收动作"></select><a>同步对比 ↗</a></div><p aria-live="polite"></p>`;
 const sel=host.querySelector('select'),grid=host.querySelector('.score-grid');
 function set(i){
  const {id,jointRMSE:err,rootRMSE:root,stop,reason:cause}=clips[i];
  sel.selectedIndex=i;
  host.querySelector('a').href='replay.html?clip='+id;
  host.querySelector('p').textContent=(stop!=null?'第 '+stop+' 帧'+cause+'超限':'未触发高度或倾斜预警')+'。全段关节误差 '+err.toFixed(2)+'°，根位置误差 '+(root*100).toFixed(2)+' cm。';
  [...grid.children].forEach((el,j)=>el.classList.toggle('selected',j===i));
 }
 clips.forEach(({id,title,stop},i)=>{
  sel.add(new Option(id+' · '+title,id));
  const tile=document.createElement('span');tile.className=stop==null?'':'warning';
  tile.title=title;tile.onclick=()=>set(i);grid.append(tile);
 });
 sel.onchange=()=>set(sel.selectedIndex);
 set(Math.max(0,clips.findIndex(c=>c.id==='L01')));
}
export function mountVisual(el,i){
 el.innerHTML='<div class="viz-head"><h2>'+labTitle[i]+'</h2></div><div class="viz-content"></div>';
 const body=el.lastElementChild;
 if(i===0)knee(body);else if(i===1)motor(body);
 else if(i===6)plan(body);else if(i===7)score(body);
 else layerDiagram(body,i);
}
