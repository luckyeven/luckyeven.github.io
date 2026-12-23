import {mountWorldPair} from './sm-world-pair.js?v=674200';
// All angles below are illustrative. The seven differences are the inputs
// to a one-coordinate calculation, not outputs of the published checkpoint.
const log = [.50,.52,.55,.58,.61,.63,.64,.65];
const pred = [.50,.51,.53,.57,.59,.62,.63,.64];
const times = Array.from({length:7}, (_,i)=>i+1);
const fmt = (x,p=2)=>x.toFixed(p).replace('-', '−');
const bar = (title,note)=>`<div class="swm-head"><b>${title}</b><span>${note}</span></div>`;
const btn = (key,label,primary=false)=>`<button type="button" data-swm="${key}"${primary?' class="primary"':''}>${label}</button>`;
const actions = (...items)=>`<div class="swm-actions">${items.join('')}</div>`;
const output = (label,value)=>`<div class="swm-output"><span>${label}</span><strong>${value}</strong></div>`;

function storeRecord({el,find,report}){
 el.innerHTML = bar('经验池中的相邻两行','左膝角度 · rad')+`
  <div class="swm-log">
   <div><span>记录</span><span>回合</span><span>执行前</span><span>动作</span><span>结束</span></div>
   <div class="swm-entry"><span>第 1 行</span><span>A</span><b>0.50</b><b>a₁</b><span data-end>否</span></div>
   <div class="swm-transition"><i aria-hidden="true"></i><span>仿真推进 20 ms</span></div>
   <div class="swm-entry" data-next><span>第 2 行</span><span>—</span><span>—</span><span>—</span><span>—</span></div>
  </div>
  <p data-note>第 1 行保存动作 a₁ 及其执行前的状态。下一行按相同的顺序记录。</p>`+
  actions(btn('continue','展开第 2 行',true),btn('reset','环境重置'));
 function open(reset){
  find('.swm-log').classList.toggle('swm-split',reset);
  find('[data-end]').textContent=reset?'是':'否';
  find('.swm-transition span').textContent=reset?'本回合结束 · 重置':'执行 a₁ · 20 ms';
  const next=find('[data-next]');
  next.classList.add('swm-reveal');
  next.innerHTML=`<span>第 2 行</span><span>${reset?'B':'A'}</span><b>${reset?'0.30':'0.52'}</b><span>${reset?'a₁′':'a₂'}</span><span>否</span>`;
  find('[data-note]').textContent=reset?'重置后的 0.30 rad 是回合 B 的初始角度。两行分属不同回合，不能配对。':'0.52 rad 既是动作 a₁ 执行后的角度，也是动作 a₂ 执行前的角度。';
  for(const k of ['continue','reset'])find(k).setAttribute('aria-pressed',String((k==='reset')===reset));
  find('continue').textContent='同一回合';
  find('continue').classList.toggle('primary',!reset);
  find('reset').classList.toggle('primary',reset);
  report(reset?'第 1 行的结束标记切断两行之间的联系。':'同一回合内，第 2 行的状态为第 1 行动作提供预测目标。');
 }
 find('continue').onclick=()=>open(false);
 find('reset').onclick=()=>open(true);
}

function gate({el,find,report}){
 el.innerHTML=bar('连续窗口的采样条件','同一环境 · 无重置')+`
  <div class="swm-slots">${log.map((_,i)=>`<span>${i+1}</span>`).join('')}</div>
  <div class="swm-toggle"><b>记录长度</b>${actions(btn('seven','7 行'),btn('eight','8 行'))}</div>
  <div class="swm-toggle"><b>学习调度</b>${actions(btn('off','等待'),btn('on','允许'))}</div>
  <div class="swm-gate" role="status"></div>`;
 let full=false,allowed=false;
 function refresh(initial=false){
  for(const [key,value] of [['seven',!full],['eight',full],['off',!allowed],['on',allowed]])
   find(key).setAttribute('aria-pressed',String(value));
  find('.swm-slots').classList.toggle('swm-full',full);
  const ready=full&&allowed;
  const text=ready?'可抽取 8 行窗口，开始拟合动力学。':full?'窗口长度已满足要求，调度器尚未分配学习次数。':
    allowed?'调度器已允许学习。记录不足 8 行，本次跳过。':'还缺 1 行记录，调度器处于等待状态。';
  find('.swm-gate').classList.toggle('swm-ready',ready);
  find('.swm-gate').innerHTML=`<b>${ready?'允许采样':'继续采集'}</b><span>${text}</span>`;
  if(!initial)report(text,ready);
 }
 find('seven').onclick=()=>{full=false;refresh()};
 find('eight').onclick=()=>{full=true;refresh()};
 find('off').onclick=()=>{allowed=false;refresh()};
 find('on').onclick=()=>{allowed=true;refresh()};
 refresh(true);
}

// The same columns rotate into rows on a phone. The arrows always connect
// action i to prediction i, which belongs to the following buffer entry.
function matrix(match){
 const tag=match?'button':'div';
 return `<div class="swm-matrix">
  <div class="swm-axis"><span>行号</span><span>仿真</span><span>动作</span><span>预测</span></div>
  ${log.map((q,i)=>`<${tag} class="swm-col" data-index="${i}" ${match?`type="button" aria-label="匹配第 ${i+1} 行，仿真角度 ${fmt(q)} 弧度"`:''}>
   <span>${i+1}</span><b>${fmt(q)}</b><span>${i<7?['a₁','a₂','a₃','a₄','a₅','a₆','a₇'][i]:'—'}</span>
   <strong>${i?match&&i<7?fmt(pred[i]):'·':'起点'}</strong></${tag}>`).join('')}
 </div>`;
}
function rollout({el,find,report,signal}){
 el.innerHTML=bar('用记录的动作连续预测','左膝角度 · rad')+matrix(false)+`
 <p data-note></p>`+actions(btn('restart','起点'),btn('once','输入 a₁',true),btn('play','连续推演'));
 const cols=[...el.querySelectorAll('.swm-col')];
 let n=0, timer;
 function stop(){
  clearInterval(timer); timer=null;
  find('play').textContent='连续推演';
 }
 function show(i){
  n=i;
  cols.forEach((col,k)=>{
   col.classList.toggle('swm-selected',k===n);
   col.classList.toggle('swm-used',k<n);
   if(k)col.lastElementChild.textContent=k<=n?fmt(pred[k]):'·';
  });
  find('[data-note]').innerHTML=i?
   `第 ${i} 次预测　${i===1?'起始状态':'上次预测'} <b>${fmt(pred[i-1])}</b>　→　动作 ${i}　→　<b>${fmt(pred[i])} rad</b>`:
   '第 1 行提供起始状态。第 2 至 8 行的仿真角度保留用于核对。';
  find('once').textContent=['输入 a₁','输入 a₂','输入 a₃','输入 a₄','输入 a₅','输入 a₆','输入 a₇','预测完成'][i];
  find('restart').disabled=!i;
  find('play').disabled=find('once').disabled=i===7;
  if(i===7)stop();
  if(i>0)report(i===7?'7 个已记录动作生成 7 个预测。第 7 次预测的输入取自前次预测的 0.63 rad。':
   `第 ${i} 次预测为 ${fmt(pred[i])} rad，下一次预测从此状态开始。`,i===7);
 }
 find('restart').onclick=()=>{stop();show(0);report('推演从第 1 行重新开始。',false)};
 find('once').onclick=()=>{stop();show(n+1)};
 find('play').onclick=()=>{
  if(timer){stop();return}
  find('play').textContent='暂停推演';
  timer=setInterval(()=>el.closest('[hidden]')?stop():show(n+1),700);
  show(n+1);
 };
 el.parentElement.addEventListener('suspend',stop,{signal});
 signal.addEventListener('abort',stop,{once:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
 show(0);
}

function align({el,find,report,signal}){
 el.innerHTML=bar('第 7 次预测的监督目标','左膝角度 · rad')+matrix(true)+`
 <div class="swm-match">${btn('drag','第 7 次 · 0.64')}
 <p data-note role="status">将预测值拖至对应的仿真记录，或直接选择行号。</p></div>`;
 const cols=[...el.querySelectorAll('.swm-col')];
 const chip=find('drag');
 const note=find('[data-note]');
 function point(col){
  for(const c of cols)c.classList.toggle('swm-hover',c===col);
 }
 function pair(col){
  const i=Number(col.dataset.index);
  for(const c of cols){
   c.classList.toggle('swm-selected',c===col);
   c.classList.toggle('swm-miss',c===col&&i!==7);
   c.setAttribute('aria-pressed',String(c===col));
  }
  cols[7].lastElementChild.textContent=i===7?'0.64':'·';
  if(i===7){
   cols[6].classList.add('swm-used');
   note.textContent='第 8 行与预测时刻一致。误差为 0.64 − 0.65 = −0.01 rad。';
   report('第 7 次预测对应第 8 行。按关节角误差尺度 0.1 rad 换算，单项损失为 (−0.01 / 0.1)² = 0.01。');
  }else{
   cols[6].classList.remove('swm-used');
   note.textContent=i===6?'第 7 行记录 a₇ 执行前的状态。数值相等，时刻不同。':'第 '+(i+1)+' 行早于 a₇ 的执行结果。应选择动作执行后的记录。';
   report('监督目标按时刻匹配。第 7 行中的动作 a₇ 把状态推进一拍。',false);
  }
 }
 cols.forEach(c=>c.onclick=()=>pair(c));
 const under=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('.swm-col');
 let origin=null;
 chip.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  origin=e;
  chip.setPointerCapture(e.pointerId);
  chip.classList.add('swm-dragging');
 };
 chip.onpointermove=e=>{
  if(e.pointerId!==origin?.pointerId)return;
  chip.style.transform=`translate(${e.clientX-origin.clientX}px,${e.clientY-origin.clientY}px)`;
  point(under(e));
 };
 function end(){
  origin=null;
  chip.style.transform='';
  chip.classList.remove('swm-dragging');
  point(null);
 }
 chip.onpointerup=e=>{
  if(e.pointerId!==origin?.pointerId)return;
  const col=under(e);
  end();
  if(col&&cols.includes(col))pair(col);
 };
 chip.onpointercancel=chip.onlostpointercapture=end;
 chip.onclick=e=>{
  if(e.detail===0)cols[0].focus();
  else if(!cols.some(c=>c.classList.contains('swm-selected')))note.textContent='选择一行仿真记录，与第 7 次预测进行时间对齐。';
 };
 signal.addEventListener('abort',end,{once:true});
}

// A scalar teaching model: fixed per-action increments dᵢ plus the same b
// at each recurrence. ∂q̂ᵢ/∂b=i. Channel scaling and Adam lr follow the config.
function fit(base,target,b){
 const angle=times.map(i=>base[i]+i*b);
 const residual=angle.map((q,i)=>q-target[i+1]);
 const loss=residual.reduce((s,e)=>s+(e/.1)**2,0)/7;
 const terms=residual.map((e,i)=>2*e*(i+1)/(.1**2*7));
 const grad=terms.reduce((s,n)=>s+n,0);
 const clipped=grad/Math.max(1,Math.abs(grad));
 return {angle,residual,loss,terms,grad,clipped};
}
const first=fit(pred,log,0);
function adamStep(old,g){
 const t=old.t+1;
 const m=.9*old.m+.1*g;
 const v=.999*old.v+.001*g*g;
 const b=old.b-.0002*(m/(1-.9**t))/(Math.sqrt(v/(1-.999**t))+1e-8);
 return {t,b,m,v};
}
const updated=adamStep({t:0,b:0,m:0,v:0},first.clipped);

function gradients({el,find,report}){
 el.innerHTML=bar('单关节算例 · 共享偏置 b','b = 0')+`
 <p>设每步角度增量为固定项加 b。第 i 次预测的角度共包含 i 个 b，对 b 求导得 i。</p>
 <div class="swm-terms">${times.map(i=>`<button type="button" disabled style="--i:${7-i};--len:${Math.abs(first.terms[i-1])*40}%"><small>第 ${i} 次</small><i style="--len:${Math.abs(first.residual[i-1])*4000}%"></i><b>${fmt(first.residual[i-1])}</b></button>`).join('')}</div>
 <div class="swm-detail" data-term>反传前，柱高表示角度误差的绝对值。角度误差 e = 预测 − 仿真，单位为 rad。平均损失为 Σ(e / 0.1)² / 7。</div>
 `+actions(output('平均损失',fmt(first.loss,4)),output('梯度之和','<span data-total>—</span>'),btn('back','反向传播',true));
 const terms=[...el.querySelectorAll('.swm-terms button')];
 function inspect(i){
  terms.forEach((term,k)=>term.setAttribute('aria-pressed',String(i===k)));
  find('[data-term]').innerHTML=`第 ${i+1} 次梯度贡献　2 × (${fmt(first.residual[i])}) × ${i+1} / (7 × 0.1²) ≈ <b>${fmt(first.terms[i],3)}</b>`;
 }
 terms.forEach((term,i)=>term.onclick=()=>inspect(i));
 find('back').onclick=()=>{
  terms.forEach((term,i)=>{
   term.disabled=false;
   term.querySelector('i').removeAttribute('style');
   term.querySelector('b').textContent=fmt(first.terms[i]);
   term.setAttribute('aria-label',`第 ${i+1} 次预测的梯度贡献为 ${fmt(first.terms[i],3)}，展开计算`);
  });
  inspect(6);
  find('[data-total]').textContent=fmt(first.grad,3);
  find('back').disabled=true;
  find('back').textContent='已反传';
  report('反传后，各柱表示单拍梯度贡献的大小，带符号的贡献之和约为 '+fmt(first.grad,3)+'。选择柱形可查阅单项计算。反向传播仅计算梯度，偏置 b 仍为 0。');
 };
}

function update({el,find,report,count}){
 const after=fit(pred,log,updated.b);
 el.innerHTML=bar('同一输入下的预测对比','单关节算例 · Adam')+`
 <div class="swm-steps">
 ${output('原始梯度',fmt(first.grad,3))}<span>→</span>${output('范数裁剪',fmt(first.clipped))}<span>→</span>${output('偏置 b','<span data-b>0.0000</span>')}
 </div>
 <div class="swm-compare">
  <div><b>第 7 次预测</b><span>仿真 0.6500 rad</span></div>
  <div><span>更新前</span><i></i><strong>0.6400</strong></div>
  <div><span>更新后</span><i></i><strong data-pred>—</strong></div>
 </div>
 <p data-note>Adam 初始动量为 0。首次更新时，校正后的梯度均值为 −1，均方值为 1。学习率为 0.0002。</p>
 `+actions(btn('write','写入参数',true),btn('again','同输入复算'));
 find('again').disabled=true;
 find('write').onclick=()=>{
  count(1);
  find('[data-b]').textContent=fmt(updated.b,4);
  find('[data-note]').textContent='忽略分母中的微小常数，b ≈ 0 − 0.0002 × (−1) / √1 = 0.0002。';
  find('write').disabled=true;
  find('write').textContent='已写入';
  find('again').disabled=false;
  find('again').classList.add('primary');
  report('第一次参数更新已完成。原有预测保留，复算使用新的偏置。',false);
 };
 find('again').onclick=()=>{
  find('[data-pred]').textContent=fmt(after.angle[6],4);
  find('.swm-compare').style.setProperty('--delta',((after.angle[6]-.64)/.01*100)+'%');
  find('.swm-compare').classList.add('swm-shift');
  find('[data-note]').textContent='7 次预测共引入 7 次偏置。0.6400 + 7 × 0.0002 ≈ 0.6414 rad。';
  find('again').textContent='复算完成';
  find('again').disabled=true;
  report(`本例中，单关节平均损失从 ${fmt(first.loss,4)} 降至 ${fmt(after.loss,4)}。复算没有再次写入参数。`);
 };
}
function nextBatch({el,find,report,count}){
 // The second window uses different increments and starts with the updated b.
 const second=fit([.45,.47,.49,.50,.51,.52,.54,.55],[.45,.48,.50,.51,.52,.54,.55,.57],updated.b);
 const final=adamStep(updated,second.clipped);
 el.innerHTML=bar('连续两个小批的参数传递','每批 1024 个窗口')+`
 <p>下表从每批各取一个窗口，沿用单关节算例。第二批的梯度根据第一次更新后的偏置计算。</p>
 <div class="swm-batch">
  <div><span>批次</span><span>输入 b</span><span>损失</span><span>梯度</span><span>更新后 b</span></div>
  <div><b>1</b><span>0.0000</span><span>${fmt(first.loss,4)}</span><span>${fmt(first.grad,3)}</span><b>${fmt(updated.b,4)}</b></div>
  <div><b>2</b><b>${fmt(updated.b,4)}</b><span>—</span><span>—</span><span>—</span></div>
 </div>
 <p data-note>第 2 批从 b = ${fmt(updated.b,4)} 开始。两个小批各自执行一次完整的优化步骤。</p>
 `+actions(btn('predict','前向预测',true),btn('back','反向传播'),btn('write','写入参数'));
 const cells=find('.swm-batch').lastElementChild.children;
 const notes=[
  `第二批的第 7 次预测为 ${fmt(second.angle[6],4)} rad，仿真记录为 0.5700 rad。`,
  `对第二批损失求导得到 ${fmt(second.grad,3)}，范数裁剪后为 ${fmt(second.clipped)}。偏置保持不变。`,
  `Adam 沿用第一批的动量。第二次写入后，偏置约为 ${fmt(final.b,4)}。`
 ];
 const keys=['predict','back','write'];
 const values=[fmt(second.loss,4),fmt(second.grad,3),fmt(final.b,4)];
 keys.forEach((key,i)=>{
  find(key).disabled=i>0;
  find(key).onclick=()=>{
   cells[i+2].textContent=values[i];
   cells[i+2].classList.add('swm-added');
   find('[data-note]').textContent=notes[i];
   find(key).disabled=true;
   if(i<2){
    find(keys[i+1]).disabled=false;
    find(keys[i+1]).classList.add('primary');
   }else count(2);
   report(['第二批使用第一次更新后的模型进行预测。','第二批的梯度已计算，更新次数仍为 1。','动力学参数已更新 2 次。想象阶段固定这组参数，策略根据预测状态重新生成动作。'][i],i===2);
  };
 });
}

const scenes={3:storeRecord,4:gate,5:rollout,6:align,7:gradients,8:update,9:nextBatch};
export function mountWorld(container,step,api){
 const el=document.createElement('div');
 el.className='swm-view';
 container.replaceChildren(el);
 const find=k=>el.querySelector(/^[a-z]+$/.test(k)?'[data-swm="'+k+'"]':k);
 if(step!==5)return scenes[step]({el,find,...api});
 const switcher=document.createElement('div');
 switcher.className='swm-mode';
 switcher.innerHTML='<button data-lab-pair>玄盾双机对照</button><button data-lab-single>单关节推演</button>';
 const pair=document.createElement('div');
 pair.className='swm-pair';
 container.prepend(switcher,pair);
 const [both,single]=switcher.children;
 const controller=new AbortController();
 let mounted=false;
 const suspend=()=>controller.abort();
 api.signal.addEventListener('abort',suspend,{once:true});
 function show(dual){
  container.dispatchEvent(new Event('suspend'));
  pair.hidden=!dual;el.hidden=dual;
  both.setAttribute('aria-pressed',String(dual));single.setAttribute('aria-pressed',String(!dual));
  if(dual&&!mounted){mountWorldPair(pair,controller.signal,api.report);mounted=true}
  api.report('',false);
 }
 scenes[step]({el,find,...api});
 both.onclick=()=>show(true);single.onclick=()=>show(false);
 show(true);
}
