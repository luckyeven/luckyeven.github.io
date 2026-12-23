import {mountLayers} from './sm-layers.js?v=674200';
import {axes} from './b93-play-control.js?v=674200';
import {jointLabel} from './b93-names.js';
import {mountRobot,knee} from './sm-flow-robot.js?v=674200';
import {cycle} from './sm-cycle.js?v=674200';
import {repo} from './sm-flow-steps.js?v=674200';

// Play provides the two acquisition steps. Network fitting uses independent
// scalar examples. The last comparison changes only the knee output bias.
const fmt=(n,p=2)=>n.toFixed(p).replace('-','−');
const heading=(title,note)=>`<div class="fl-head"><strong>${title}</strong><span>${note}</span></div>`;
const row=(k,v,attr='')=>`<div class="fl-row"><span>${k}</span><b ${attr}>${v}</b></div>`;
const control=(key,text,primary=true)=>`<button data-fl="${key}" ${primary?'class="primary"':''}>${text}</button>`;
const range=n=>Array.from({length:n},(_,i)=>i);
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

export function actorUpdate(){
 // Two example bias gradients; the other entries are zero in this illustration.
 const raw=[1.2,-.06],norm=Math.hypot(...raw);
 const unit=raw.map(v=>v/Math.max(1,norm));
 const clipped=unit.map(v=>Math.max(-.1,Math.min(v,.1)));
 const initial=[.1,.32];
 const updated=initial.map((b,i)=>b-.0002*clipped[i]/(Math.abs(clipped[i])+1e-8));
 return {raw,norm,unit,clipped,initial,updated};
}

export function targets(){
 // The final two transitions of an illustrative trajectory. The soft
 // termination probabilities are both zero and the value cap is inactive.
 const V=[2.20,2.30,2.80], reward=[.04,.028];
 const result=[];
 let advantage=0;
 for(let i=1;i>=0;i--){
  const delta=reward[i]+.99*V[i+1]-V[i];
  advantage=delta+.99*.95*advantage;
  result[i]={v:V[i],next:V[i+1],reward:reward[i],delta,advantage,y:V[i]+advantage};
 }
 return result;
}
const target=targets()[1].y;
export const squared=value=>({loss:(value-target)**2,grad:2*(value-target)});

const action=cycle.play.action;
const targetAngle=i=>axes[i][1]+axes[i][2]*action[i];
function channelInspector(host,signal,first){
 host.innerHTML=`<summary>31 维动作与关节目标角</summary>
   <select aria-label="动作向量分量">${axes.map(([name],i)=>`<option value="${i}">a[${i}]　${jointLabel(name)}</option>`).join('')}</select>
   <div aria-hidden="true" class="fl-strip">${axes.map(()=>'<i></i>').join('')}</div>
   <p></p><small>L01 第 0 帧 · <a href="${repo}checkpoints/latest/latest.pt" target="_blank" rel="noopener">latest.pt</a> · 第 674,200 步。每个分量取自同一次 CPU Play 推理。${first?'模型按通道顺序标记关节，31 个分量由同一次前向计算产生。':'模型标记左膝。'}</small>
   <div class="fl-local">
    <button type="button" data-import>用本机 .pt 复算</button>
    <input type="file" accept=".pt" hidden>
    <small role="status">文件只在本机读取。复算使用相同的 L01 首帧输入。</small>
    <p hidden></p>
   </div>`;
 const select=host.querySelector('select');
 const button=host.querySelector('[data-import]'),file=host.querySelector('input');
 const note=host.querySelector('[role=status]'),comparison=host.querySelector('.fl-local p');
 let result;
 button.onclick=()=>file.click();
 file.onchange=async()=>{
  const selected=file.files[0];
  if(!selected)return;
  file.value='';button.disabled=true;result=null;comparison.hidden=true;
  note.textContent='正在核对来源、文件摘要和动作分支张量…';
  try{
   const {compareL01}=await import('./sm-compare-pt.js?v=674200');
   if(signal.aborted)return;
   const data=await compareL01(selected);
   if(signal.aborted)return;
   result=data;
   const id=data.course?'与课程权重相同':'与课程权重的文件摘要不同';
   note.textContent='第 '+data.step.toLocaleString('en-US')+' 步，'+id+'。31 维动作的最大绝对差为 '+data.maxDiff.toExponential(2)+'。动画保留课程数据。';
   select.onchange();
  }catch(error){
   if(!signal.aborted)note.textContent=error.message;
  }finally{button.disabled=false}
 };
 select.value=String(knee);
 select.onchange=()=>{
  const i=Number(select.value),[,home,scale]=axes[i];
  if(result){
   comparison.hidden=false;
   comparison.textContent='本机 a['+i+'] = '+fmt(result.out[i],6)+'，目标角 '+fmt(home+scale*result.out[i],5)+' rad。';
  }
  host.querySelectorAll('i').forEach((cell,j)=>cell.classList.toggle('fl-chosen',i===j));
  host.querySelector('p').textContent='目标角 ≈ '+fmt(home,3)+' + '+fmt(scale,4)+' × ('+fmt(action[i],5)+') ≈ '+fmt(targetAngle(i),5)+' rad';
 };
 select.onchange();
}

function capture({step,el,find,report,signal,state,scene}){
 const first=step===1,last=step===23;
 el.classList.add('fl-capture');
 el.innerHTML=`<div class="fl-robot"></div>`+(first?
  `<div class="fl-inputs">
    <button data-input="0" aria-pressed="false"><span>参考运动</span><b>710 维</b></button>
    <i>+</i><button data-input="1" aria-pressed="false"><span>身体观测</span><b>103 维</b></button>
    <i>→</i><button data-action disabled><span>Actor</span><b>计算动作</b></button>
  </div>` :last?
  `<div class="fl-compare">${row('原记录 a[3]',fmt(action[knee],6))}${row('偏置调整后 a[3]','—','data-new')}</div>
  <div class="fl-control">${control('compare','用相同输入重新计算')}</div>` :
  `<div class="fl-clock"><button data-slow aria-label="慢放一个控制周期">慢放</button><span>0</span><input aria-label="仿真时间，毫秒" type="range" min="0" max="20" step="2.5" value="0"><span>20 ms</span><output>0 ms</output></div>`);
 const pose=mountRobot(find('.fl-robot'),signal,step);
 const channels=document.createElement('details');
 if(!last){
  channels.className='fl-channels';
  channels.hidden=first;
  el.append(channels);
  channelInspector(channels,signal,first);
 }
 if(first){
  const inputs=[...el.querySelectorAll('[data-input]')],run=find('[data-action]');
  const robot=find('.fl-robot'),switcher=document.createElement('div'),net=document.createElement('div');
  switcher.className='fl-switch';
  switcher.innerHTML='<button data-ml-robot aria-pressed="true">玄盾模型</button><button data-ml-actor aria-pressed="false">多层网络</button>';
  net.className='fl-stack';net.hidden=true;
  el.prepend(switcher);robot.after(net);
  const [body,network]=switcher.children,select=channels.querySelector('select');
  let job=0,viewer;
  function stop(){clearInterval(job);job=0}
  function screen(showNet){
   stop();robot.hidden=showNet;net.hidden=!showNet;
   body.setAttribute('aria-pressed',String(!showNet));network.setAttribute('aria-pressed',String(showNet));
   if(!showNet)viewer?.stop();
  }
  function channel(i){
   select.value=String(i);select.onchange();pose.focus(i);
  }
  function scan(){
   screen(false);
   if(reduced())return channel(knee);
   let i=0;
   channel(0);
   job=setInterval(()=>{
    if(++i===31){stop();channel(knee)}else channel(i);
   },108);
  }
  function openNet(){
   screen(true);
   viewer??=mountLayers(net,signal,{model:'actor',compact:true,onEnd:scan,
    onJoint(i){channels.hidden=false;channels.open=true;channel(i)}});
  }
  body.onclick=()=>screen(false);
  network.onclick=openNet;
  select.addEventListener('change',()=>{screen(false);pose.focus(+select.value)},{signal});
  robot.addEventListener('pointerdown',stop,{signal});
  robot.querySelector('[data-close]').addEventListener('click',()=>{stop();channel(knee)},{signal});
  channels.addEventListener('pointerdown',stop,{signal});
  scene.addEventListener('suspend',stop,{signal});
  signal.addEventListener('abort',stop,{once:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
  for(const [i,input] of inputs.entries())input.onclick=()=>{
   screen(false);channel(knee);
   const active=input.getAttribute('aria-pressed')!=='true';
   input.setAttribute('aria-pressed',String(active));
   channels.hidden=true;channels.open=false;
   input.lastElementChild.textContent=i?(active?'103 维已接入':'103 维'):(active?'710 → 32 维':'710 维');
   run.disabled=inputs.some(b=>b.getAttribute('aria-pressed')!=='true');
   run.lastElementChild.textContent='计算动作';
   report(!run.disabled?'32 维目标编码与 103 维观测合并为 135 维解码器输入。':active?(i?'身体观测包含 72 维状态表示和 31 维上一拍动作。':'编码器将参考运动压缩为 32 维特征。'):'策略计算需要两路输入。',false);
  };
  run.onclick=()=>{
   run.lastElementChild.textContent='31 维动作';
   channel(knee);openNet();viewer.playActor();
   channels.hidden=false;channels.open=true;
   report('第 4 个分量 a[3] = '+fmt(action[knee],6)+' 控制左膝。乘以 π/4 得到目标角 '+fmt(targetAngle(knee),5)+' rad。此时左膝仍处于初始角度。');
  };
 }else if(last){
  const compare=find('[data-fl="compare"]');
  let stage=0;
  compare.onclick=()=>{
   if(!stage){
    stage=1;
    const next=cycle.exercise.action[knee];
    find('[data-new]').textContent=fmt(next,6);
    report('固定 L01 首帧输入，仅给左膝输出加上第 18 步示例中的偏置增量 0.0002。其余 30 个分量保持不变。',false);
    compare.textContent='推进仿真并追加记录';
   }else{
    pose(20);compare.disabled=true;compare.textContent='已追加至经验池';
    report('仿真推进 20 ms，左膝角为 '+fmt(cycle.exercise.states.at(-1)[7+knee],6)+' rad。经验池保留原动作并追加新记录。此处只比较单个偏置的作用。');
   }
  };
 }else{
  const slider=find('.fl-clock input'),slow=find('[data-slow]'),output=find('output');
  let time=0,frame=0;
  function stop(){
   cancelAnimationFrame(frame);frame=0;
   slow.textContent=time===20?'重放':time?'继续':'慢放';
  }
  function seek(t){
   time=t;slider.value=t;output.textContent=t+' ms';const angle=pose(t);
   state.clock=t;
   if(t===20){
    stop();report('8 个子步后，左膝角由 '+fmt(cycle.play.states[0][7+knee],6)+' 降至 '+fmt(angle,6)+' rad，仍高于目标角 '+fmt(targetAngle(knee),5)+' rad。仿真改变了姿态，网络参数保持不变。');
   }else report((t?'完成 '+(t/cycle.dtMs)+' / 8 个子步':'初始姿态')+'，左膝角 '+fmt(angle,6)+' rad。控制器在每个子步使用同一目标角。',false);
  }
  slider.oninput=()=>{seek(+slider.value);stop()};
  slow.onclick=()=>{
   if(frame){stop();seek(time);return}
   if(time>=20)seek(0);
   if(reduced())return seek(20);
   const start=performance.now()-time*110;
   function tick(now){
    const n=Math.min(20,Math.max(0,cycle.dtMs*Math.floor((now-start)/(110*cycle.dtMs))));
    if(n!==time)seek(n);
    if(n<20)frame=requestAnimationFrame(tick);
   }
   slow.textContent='暂停';frame=requestAnimationFrame(tick);
  };
  if(state.clock){seek(state.clock);stop()}
  scene.addEventListener('suspend',stop,{signal});
  signal.addEventListener('abort',stop,{once:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
 }
}

function updateActor({el,find,report,count,signal}){
 const {raw,norm,unit,clipped,initial,updated}=actorUpdate();
 const arr=[raw,unit,clipped,updated];
 el.innerHTML=heading('策略参数的更新','两个偏置的首步 Adam 示例')+
  `<div class="fl-update-net"></div><div class="fl-grad"><span>运算</span><span>编码器</span><span>解码器</span>
   ${['原始梯度','范数裁剪','分量裁剪','更新后偏置'].map((k,i)=>`<div data-cut="${i}"><span>${k}</span><b></b><b></b></div>`).join('')}</div>
   <p data-work></p><div class="fl-control">${control('cut','范数裁剪')}</div>`;
 const net=mountLayers(find('.fl-update-net'),signal,{model:'actor',mini:true,
  title:'策略更新 · 结构示意',dims:[710,32,135,31],labels:['运动目标','编码器','拼接','解码器']});
 const btn=find('[data-fl="cut"]');
 let stage=0;
 function paint(){
  net.phase(stage===3?'update':'back',true,stage===3?[[0],[1],[0],[1]]:null);
  const cells=find('[data-cut="'+stage+'"]');
  cells.classList.add('fl-filled');
  cells.querySelectorAll('b').forEach((b,i)=>b.textContent=fmt(arr[stage][i],4));
  find('[data-work]').textContent=[
   '其余分量取零，梯度范数为 '+fmt(norm,4)+'。原偏置为 '+initial.map(x=>fmt(x,4)).join('、')+'。',
   '两项同除以 '+fmt(norm,4)+'，向量方向保持不变。',
   '仅第一项超过 0.1。裁剪完成后，两个偏置仍为 0.1000、0.3200。',
   '首步 Adam 的偏置校正使更新量为 −0.0002 g / (|g| + 10⁻⁸)。'
  ][stage];
  btn.dataset.clipAction=stage<2?'clip':'write';
  btn.textContent=['范数裁剪','分量裁剪','写入策略参数','已完成参数更新'][stage];
  if(stage===3){
   count(1);btn.disabled=true;
   report('两个偏置分别减小和增大约 0.0002。隐藏线性层权重另由 Muon 更新。');
  }
 }
 btn.onclick=()=>{stage++;paint()};paint();
}

function gae({el,find,report}){
 const samples=targets();
 el.innerHTML=heading('末两拍的价值目标','p = 0 · 末端估值 2.80')+
  `<div class="fl-table"><span>拍次</span><span>旧估值</span><span>奖励</span><span>优势</span><span>目标</span>
   ${samples.map((s,i)=>`<div data-gae="${i}"><b>${i+15}</b><span>${fmt(s.v)}</span><span>${fmt(s.reward,3)}</span><b>—</b><b>—</b></div>`).join('')}</div>
   <div class="fl-work" data-work>末拍之后的优势置零。先计算第 16 拍，再将其优势代入第 15 拍。</div>
   <div class="fl-control">${control('gae','计算第 16 拍')}</div>`;
 let i=1;
 const btn=find('[data-fl="gae"]');
 btn.onclick=()=>{
  const s=samples[i],cells=find('[data-gae="'+i+'"]');
  cells.classList.add('fl-filled');
  cells.children[3].textContent=fmt(s.advantage,3);
  cells.children[4].textContent=fmt(s.y,3);
  find('[data-work]').innerHTML=`δ = ${fmt(s.reward,3)} + 0.99 × ${fmt(s.next)} − ${fmt(s.v)} = ${fmt(s.delta,3)}<br>A = ${fmt(s.delta,3)} + 0.99 × 0.95 × ${i===1?'0':fmt(samples[1].advantage,3)} ≈ ${fmt(s.advantage,3)}`;
  btn.textContent=i?'计算第 15 拍':'目标已固定';
  if(!i){
   btn.disabled=true;
   report('第 16 拍的固定目标为 2.30 + 0.50 = 2.80。上一拍的优势还包含后一拍的贡献。');
  }
  i--;
 };
}

function batches({el,find,report}){
 el.innerHTML=heading('样本与目标的配对','1024 × 16 = 16384 行')+
  `<div class="fl-batches">${range(4).map(i=>`<button data-batch="${i}">第 ${i+1} 批<span>4096 行</span></button>`).join('')}</div>
  <p>固定一次随机排列。以下数值取自各批的示例样本，第一批沿用第 19 步的末拍。</p>
  <div class="fl-list">${row('样本行号','—','data-index')}${row('固定目标 y','—','data-y')}${row('当前预测 V','—','data-v')}</div>`;
 const samples=[[16,target,2.3],[350,2.5,2.45],[7854,2.71,2.85],[15022,2.4,2.4]];
 const btns=[...el.querySelectorAll('[data-batch]')];
 btns.forEach((b,k)=>b.onclick=()=>{
  btns.forEach((a,i)=>a.setAttribute('aria-pressed',String(k===i)));
  const [n,y,v]=samples[k];
  find('[data-index]').textContent=n;
  find('[data-y]').textContent=fmt(y);
  find('[data-v]').textContent=fmt(v);
  report('示例行的预测残差 V − y = '+fmt(v-y)+'。损失对 V 求导，固定目标不参与求导。');
 });
}

function lossCurve({el,find,report}){
 el.innerHTML=heading('单样本的平方损失','固定目标 y = 2.80')+
  `<svg viewBox="0 0 350 164" role="img" aria-label="抛物线为平方损失，直线为当前估值处的切线"></svg>
  <label class="fl-slider">估值 V <input type="range" step=".05" min="2.1" max="3.5" value="2.30"><output>2.30</output></label>
  <div class="fl-pair">${row('平方损失','0.25','data-loss')}${row('局部导数','−1','data-grad')}</div>
  <div class="fl-control">${control('descend','沿负梯度移动')}</div>`;
 const slider=find('input'),btn=find('button');
 const X=x=>185+(x-target)*187,Y=y=>135-y*155;
 function plot(interact){
  const v=+slider.value,{loss,grad}=squared(v);
  const x=X(v),y=Y(loss),dx=33,dy=dx*grad*155/187;
  find('svg').innerHTML=`<path d="M25 10V135H340" fill="none" stroke="var(--muted)" opacity=".65"/>
   <path d="M${X(2)} ${Y(.64)}Q185 ${Y(-.64)} ${X(3.6)} ${Y(.64)}" fill="none" stroke="var(--nn-front)" stroke-width="2.4"/>
   <path d="M${x} 135V${y}" stroke="var(--muted)" stroke-dasharray="3 3"/>
   <path d="M${x-dx} ${y+dy}L${x+dx} ${y-dy}" stroke="var(--nn-back)" stroke-width="2"/>
   <circle cx="185" cy="135" r="4" fill="var(--nn-sub)"/>
   <circle cx="${x}" cy="${y}" r="4.7" fill="var(--nn-back)" stroke="var(--book-bg)" stroke-width="1.6"/>
   <g fill="var(--muted)" font-size="12"><text x="7" y="19">L</text><text x="335" y="151">V</text>
    <text x="185" y="154" text-anchor="middle" fill="var(--nn-sub)">目标 2.80</text>
    <text x="${x}" y="${y-17}" fill="var(--nn-back)" font-weight="650" text-anchor="middle">${fmt(v)}</text></g>`;
  btn.disabled=Math.abs(grad)<1e-9;
  btn.textContent=btn.disabled?'已达到最小值':'沿负梯度移动';
  find('output').textContent=fmt(v);find('[data-grad]').textContent=fmt(grad);
  find('[data-loss]').textContent=fmt(loss,4);
  if(interact)report('2 × ('+fmt(v)+' − 2.80) = '+fmt(grad)+'。'+(btn.disabled?'当前估值等于目标。':'沿负梯度方向应'+(grad<0?'增大':'减小')+'估值。'));
 }
 slider.oninput=()=>plot(true);
 btn.onclick=()=>{slider.value=+slider.value+Math.sign(target-slider.value)*.05;plot(true)};
 plot(false);
}

function rounds({el,find,report,count,signal,scene}){
 el.innerHTML=heading('五轮小批量更新','目标 y 固定')+
  `<div class="fl-grid"><span></span>${range(4).map(i=>`<span>第 ${i+1} 批</span>`).join('')}
   ${range(5).map(j=>`<span>第 ${j+1} 轮</span>`+range(4).map(i=>`<b>${4*j+i+1}</b>`).join('')).join('')}</div>
  ${row('价值网络更新','0 / 20','data-steps')}
  <div class="fl-control">${control('one','更新一批',false)}${control('run','连续更新')}</div>`;
 let n=0,timer;
 const buttons=[...el.querySelectorAll('button')],cells=el.querySelectorAll('.fl-grid b');
 function stop(){clearInterval(timer);timer=null;buttons[1].textContent='连续更新'}
 function advance(){
  if(n>=20)return;
  cells[n++].classList.add('fl-filled');count(n);
  find('[data-steps]').textContent=n+' / 20';
  if(n===20){
   stop();buttons.forEach(b=>b.disabled=true);buttons[1].textContent='已完成';
   report('共完成 20 次小批量更新。经验池、策略参数和动力学参数在此阶段保持原值。');
  }else report('本批已更新价值参数。下一批将重新计算预测，沿用各行的固定目标。',false);
 }
 buttons[0].onclick=()=>{stop();advance()};
 buttons[1].onclick=()=>{
  if(timer)return stop();
  if(reduced()){while(n<20)advance();return}
  buttons[1].textContent='暂停';timer=setInterval(advance,350);
 };
 scene.addEventListener('suspend',stop,{signal});
  signal.addEventListener('abort',stop,{once:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
}
export function mountLab(el,step,api){
 const host=document.createElement('div');
 host.className='fl-lab';el.replaceChildren(host);
 const render=({18:updateActor,19:gae,20:batches,21:lossCurve,22:rounds})[step]||capture;
 render({...api,step,scene:el,el:host,find:sel=>host.querySelector(sel)});
}
