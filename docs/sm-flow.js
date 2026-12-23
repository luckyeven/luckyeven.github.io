import {sequence,phases,repo} from './sm-flow-steps.js';
import {mountCredit} from './sm-credit.js';

// A fixed layout lets readers follow the same actor across both environments.
const blocks={
 o:[64,40,'目标与观测','参考 + 身体','目标描述接下来想做什么，观测描述身体现在怎样。仿真采集时读传感器，想象时从预测状态合成传感器读数。'],
 a:[225,40,'策略 Actor','编码 → 解码','目标编码器压缩参考动作，动作解码器再读身体观测，合起来给每个关节一个指令。两处调用的是同一套权重 θ。'],
 e:[386,40,'刚体仿真','关节与接触','根据关节目标、接触、惯量等推进身体。仿真采集没有计算图。物理状态会变化，网络反传不会写入这里。'],
 b:[386,148,'经验池','仿真记录','同一个环境的连续记录用来训练动力学。单独抽出的一行可以用来启动想象。采过的动作不会跟着策略更新而改变。'],
 m:[225,148,'动力学模型','速度增量','从预测起点、目标角和仿真条件推算速度怎样变，再积分得到状态。拟合日志时改参数 ψ，训练策略时只需要它对输入的导数。'],
 i:[64,148,'想象环境','模型推演','WorldModelEnv 内部调用动力学模型，计算奖励和软终止概率，生成下一拍观测。两框拆开，便于看清环境和可学习参数各自的职责。'],
 r:[64,256,'策略回报','奖励 + 尾值','把每拍奖励乘上折扣和存活权重，最后加上窗口以后的估值。回报越高，负回报损失就越低。'],
 v:[225,256,'价值 Critic','整段估值','面对一个状态，输出从此时起的期望折扣回报。给策略提供尾值时权重 φ 固定，拟合价值目标时才更新。'],
 d:[386,256,'学习目标','固定数据','模型的答案来自刚体仿真，价值目标来自已切断梯度的想象记录。两种目标在不同阶段使用。']
};
const forward={
 oa:'M126 40H162',ae:'M287 40H323',eb:'M386 71V116',bm:'M324 148H288',mi:'M163 148H127',
 io:'M64 117V72',am:'M225 71V116',ir:'M64 179V224',vr:'M163 256H127',
 bi:'M355 117V107Q355 95 343 95H107Q95 95 95 107V116',
 md:'M257 179Q274 202 302 202T359 224',bd:'M386 179V224',
 iv:'M96 179Q113 202 141 202T198 224',
 id:'M96 179Q110 202 139 202H325Q346 202 359 224',
 dv:'M324 266H288',vd:'M287 246H323',
 rv:'M126 256H162',vi:'M198 225Q174 202 141 202T96 180',ri:'M64 225V180',
 im:'M126 148H162',ma:'M225 117V72',
 ia:'M96 117Q113 94 141 94T198 72',
 ao:'M163 40H127',oi:'M64 71V116',dm:'M359 225Q339 202 302 202T257 180'
};
const spine=['oa','ae','eb','bm','mi','io','am','ir','vr','bd','vd'];
const names={read:'前向计算',store:'记录与取样',grad:'反向传播',write:'写入权重'};
const actors=['m','a','v'],labels=['动力学','策略','价值'],limits=[2,1,20];

// Only the active boxes carry values. The names keep their positions even
// when their roles change (e.g. the critic at bootstrap vs. at regression).
const cues={
 'oa':['先读目标，再合入观测',{o:'目标与身体',a:'31 个动作'}],
 'ae':['动的是关节，参数没变',{a:'输出动作',e:'推进 20 ms'}],
 'eb':['把这一拍存进经验池',{e:'这一拍',b:'存状态和动作'}],
 'b':['等到能取出连续 8 行',{b:'检查行数'}],
 'bm':['用日志动作预测 7 拍',{b:'连续 8 行',m:'7 次预测'}],
 'md bd':['同一拍的预测对照日志',{m:'预测状态',b:'仿真状态',d:'算平方误差'}],
 'dm':['只算梯度，权重还没动',{d:'预测误差',m:'算参数梯度'}],
 'bi':['从日志选 1024 个起点',{b:'抽起点',i:'起点不求导'}],
 'io oa am mi':['新动作带来下一拍观测',{i:'预测下一拍',o:'新观测',a:'重算动作',m:'预测速度差'}],
 'ir io':['每拍计分，再看下一拍',{i:'更新状态',r:'累计奖励',o:'换参考帧'}],
 'id':['副本切断梯度，回报保留',{i:'保留梯度',d:'切断梯度'}],
 'iv vr':['末状态交给价值网络',{i:'第 16 拍后',v:'估计尾值',r:'加上尾值'}],
 'rv vi ri':['奖励和尾值都传回梯度',{r:'负回报',v:'梯度穿过',i:'对状态求导'}],
 'im ma ia':['两股梯度都回到动作',{i:'状态梯度',m:'梯度穿过',a:'合并梯度'}],
 'ao oi im ma':['从第 16 拍倒回第 1 拍',{a:'累加梯度',o:'传回观测',i:'传回状态',m:'梯度穿过'}],
 'dv vd':['用旧估值制作固定目标',{v:'先估值',d:'倒推目标'}],
 'vd':['同一批输入，重新估值',{v:'预测价值',d:'比较目标'}],
 'dv':['只对价值网络求梯度',{d:'估值差 −0.5',v:'算参数梯度'}],
 'oa ae eb':['下一拍才用新策略',{o:'新观测',a:'用新权重',e:'推进一拍',b:'追加记录'}]
};
export function describeStep(row){
 const key=row.edges.join(' ')||row.nodes[0],k=row.write;
 const frozen=row.nodes.filter(id=>(id==='m'||id==='v')&&(row.phase===2||row.phase===3));
 if(k){
  const old=row.counts[k]-(k==='v'?limits[2]:1);
  const cue=k==='m'?'只改动力学，策略不动':k==='v'?'价值网络更新 5 轮 × 4 批':'只改策略，旧动作不变';
  return {cue,frozen,hints:{[k]:old+' → '+row.counts[k]+' 次'}};
 }
 const [cue,hints]=cues[key];
 return {cue,hints,frozen};
}

// Independent branches start together. Consecutive edges hand off one signal
// at a time, including each leg of the forward and backward rollout loops.
export function waves(edges){
 const arrival={};
 return edges.map(([from,to])=>{
  const wave=arrival[from]??0;
  arrival[to]=wave+1;
  return wave;
 });
}
function flash(start,stop,seconds){
 const step=(stop-start)*.16;
 return `<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;${start};${start+step};${stop-step};${stop};1" dur="${seconds}s" repeatCount="indefinite"/>`;
}
const qNode=(id,row,status,received,seconds)=>{
 const [x,y,title,sub]=blocks[id];
 const active=row.nodes.includes(id),net=actors.includes(id),locked=status.frozen.includes(id);
 let label=title,hint=sub;
 if(id==='d'){
  if(row.phase===1)[label,hint]=['状态损失','预测与日志'];
  if(row.phase===2||row.phase===3)[label,hint]=['想象副本','梯度断开'];
  if(row.phase===4)[label,hint]=row.kind==='store'?['价值目标','倒推回报']:['价值损失','估值与目标'];
 }
 if(id==='r'&&row.phase===3)label='策略损失';
 hint=status.hints[id]||hint;
 const writing=id===row.write;
 const lock=locked?`<g class="sf-lock" transform="translate(49 -25)"><circle r="12"/><path d="M-3 -1V-4a3 3 0 1 1 6 0V-1"/><rect x="-6" y="-2" width="12" height="9" rx="2"/></g>`:'';
 const mark=locked?'，权重冻结':writing?'，写入参数':'';
 return `<g transform="translate(${x} ${y})" data-fn="${id}" class="sf-node${net?' sf-net':''}${active?' sf-on':''}${locked?' sf-locked':''}${writing?' sf-write':''}" role="button" aria-label="了解${label}，${hint}${mark}" tabindex="0">
   <rect class="sf-box" x="-60" y="-29" width="120" height="58" rx="14"/>
   ${received.map(p=>`<rect class="sf-ripple" x="-60" y="-29" width="120" height="58" rx="14" opacity="0">${flash(p[0],p[1],seconds)}</rect>`).join('')}
   <text y="-3">${label}</text><text y="17" class="sf-small">${hint}</text>${lock}</g>`;
};
export function diagram(row,seconds=3){
 const status=describeStep(row),stages=waves(row.edges);
 const total=1+Math.max(0,...stages),received={};
 const paths=row.edges.map((key,i)=>{
  const path=forward[key];
  if(!path)throw Error('Missing route '+key);
  const start=(stages[i]+.04)/total,stop=(stages[i]+.78)/total;
  (received[key[1]]??=[]).push([(stages[i]+.64)/total,Math.min(.99,(stages[i]+1.16)/total)]);
  return `<path d="${path}" class="sf-lit" marker-end="url(#sf-head)"/>
   <circle r="5" class="sf-dot" opacity="0">${flash(start,stop,seconds)}
    <animateMotion dur="${seconds}s" path="${path}" keyPoints="0;0;1;1" keyTimes="0;${start};${stop};1" calcMode="linear" repeatCount="indefinite"/>
   </circle>`;
 });
 if(!paths.length)received[row.nodes[0]]=[[.03,.75]];
 const idle=spine.filter(k=>!row.edges.includes(k)&&!row.edges.includes(k[1]+k[0]));
 return `<defs><marker id="sf-head" orient="auto" viewBox="0 0 10 10" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" refX="8" refY="5"><path d="M0 0 10 5 0 10 2 5Z"/></marker></defs>
  <g class="sf-lines">${idle.map(k=>`<path d="${forward[k]}"/>`).join('')}${paths.join('')}</g>
  ${Object.keys(blocks).map(id=>qNode(id,row,status,received[id]||[],seconds)).join('')}`;
}
export function locate(option){
 const start=sequence.findIndex(row=>phases[row.phase][0]===option);
 if(start>=0)return start;
 const n=Number(option);
 return Number.isInteger(n)&&n>=1&&n<=sequence.length?n-1:0;
}
export function mount(root,{signal,option,setLesson}){
 const q=s=>root.querySelector(s);
 const last=sequence.length-1;
 root.innerHTML=`<section class="sf-shell">
  <div class="sf-tabs" role="group" aria-label="跳到训练阶段">${phases.map(([slug,label],j)=>`<button data-fp="${slug}"><small>0${j+1}</small>${label}</button>`).join('')}</div>
  <div class="sf-board card">
   <div class="sf-plate">
    <div class="sf-key"><strong></strong><button type="button" data-frerun aria-label="单独播放当前步骤">重演本步</button></div>
    <svg class="sf-diagram" viewBox="0 0 450 295" role="group" aria-label="本步计算路径，点方框读说明"></svg>
    <div class="sf-inspect" hidden><button aria-label="关闭模块解释">×</button><b></b><p></p></div>
    <div class="sf-counts" aria-label="本轮参数更新次数">${labels.map((label,j)=>`<div data-tally="${actors[j]}"><span>${label}</span><b></b><progress aria-label="${label}更新次数" max="${limits[j]}" value="0"></progress><small></small></div>`).join('')}</div>
   </div>
   <div class="sf-console">
    <div class="sf-track"><b></b><input type="range" min="1" max="${last+1}" step="1" aria-label="训练步骤"><span></span></div>
    <div class="sf-keys"><button data-fprev>上一步</button><button data-fplay class="primary">播放</button><button data-fnext>下一步</button><select aria-label="播放速度"><option value=".65">慢速</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select><button data-freset aria-label="从头开始" title="从头开始"><svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" fill="none" aria-hidden="true"><path d="M3 5v6h6M3.2 11a9 9 0 1 1 2 7"/></svg></button></div>
   </div>
   <div class="sf-copy">
    <h2 aria-live="polite"></h2><p data-story></p>
    <div class="sf-caption"></div><p class="st-note" data-why></p>
    <details class="sf-ref"><summary>查看这一步的源码</summary><a target="_blank" rel="noopener"></a><pre tabindex="0"><code></code></pre></details>
    <button class="sf-credit-link">展开 16 拍，算一遍梯度 ↓</button>
   </div>
  </div>
  <div class="sf-foot st-note"><span>点方框看模块说明。锁表示权重固定。图中计数只在优化器写入参数后增加。</span><span><a href="#iteration">逐帧回放</a><a href="#graph/b93">网络结构</a><a href="#source/b93">源码与公式</a></span></div>
 </section>
 <section id="flow-credit" class="card" tabindex="-1"></section>
 <p class="sf-license st-note">流程按 <a href="${repo}checkpoints/latest/config.json">SuperMimic 训练配置</a> 编排。源码节选省略公共缩进。© 2026 The SuperMimic Authors · <a href="${repo}LICENSE">Apache 2.0</a></p>`;
 const shell=q('.sf-shell'),svg=q('.sf-diagram'),inspect=q('.sf-inspect');
 const speed=q('.sf-keys select'),slider=q('.sf-track input'),play=q('[data-fplay]'),ref=q('.sf-ref');
 const tabs=[...root.querySelectorAll('[data-fp]')],meters=[...root.querySelectorAll('[data-tally]')];
 const rerun=q('[data-frerun]');
 let idx=locate(option),playing=false,timer,once=false;
 const period=()=>Math.min(3,6/Number(speed.value));
 function draw(n){
  idx=Math.min(last,Math.max(n,0));
  const row=sequence[idx],phase=phases[row.phase],status=describeStep(row);
  q('.sf-key strong').textContent=status.cue;
  setLesson(phase[2],sequence[idx-1]?.phase!==row.phase?phase[0]:idx+1);
  shell.dataset.kind=row.kind;
  slider.value=idx+1;
  slider.setAttribute('aria-valuetext',phase[1]+'，'+row.title);
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===row.phase)));
  q('.sf-track b').textContent=names[row.kind];
  q('.sf-track span').textContent=(idx+1)+' / '+(last+1);
  inspect.hidden=true;
  svg.innerHTML=diagram(row,period());
  svg.setAttribute('aria-label',row.title+'。'+row.body+'点方框读说明。');
  for(const meter of meters){
   const k=meter.dataset.tally;
   meter.querySelector('b').textContent=row.counts[k]+' 次';
   meter.querySelector('progress').value=row.counts[k];
   const active=row.nodes.includes(k),frozen=status.frozen.includes(k);
   let action='未参与';
   if(active){
    if(row.phase===4&&row.kind==='store')action='不求梯度';
    else if(row.write===k)action='已改权重';
    else if(frozen)action=row.kind==='grad'?'锁定 · 传梯度':'权重冻结';
    else if(row.kind==='grad')action='只算梯度';
    else if(row.phase===5)action='用新策略';
    else action='前向计算';
   }
   meter.querySelector('small').textContent=action;
   meter.classList.toggle('sf-in-use',active);
   meter.classList.toggle('sf-written',row.write===k);
  }
  q('.sf-copy h2').textContent=row.title;
  q('[data-story]').textContent=row.body;
  q('.sf-caption').textContent=row.caption;
  q('[data-why]').textContent=row.detail;
  const {ln,code,file}=row.source,end=ln+code.split('\n').length-1;
  ref.querySelector('code').textContent=code;
  const a=ref.querySelector('a'),lines='L'+ln+(end===ln?'':'-L'+end);
  a.textContent=file.split('/').at(-1)+' · '+lines+' ↗';
  a.href=repo+'src/supermimic/'+file+'#'+lines;
  q('[data-fprev]').disabled=idx===0;
  q('[data-fnext]').disabled=idx===last;
  svg.setCurrentTime?.(0);
  schedule();
 }
 function schedule(){
  clearTimeout(timer);
  play.textContent=playing?'暂停':idx===last?'重播':idx?'继续':'播放';
  play.setAttribute('aria-pressed',String(playing));
  rerun.textContent=once?'暂停本步':'重演本步';
  rerun.setAttribute('aria-pressed',String(once));
  rerun.setAttribute('aria-label',once?'暂停当前步骤':'单独播放当前步骤');
  if(playing||once){
   svg.unpauseAnimations?.();
   timer=once?setTimeout(pause,period()*1000):setTimeout(()=>idx===last?pause():draw(idx+1),6000/Number(speed.value));
  }else svg.pauseAnimations?.();
 }
 function jump(n){playing=once=false;draw(n)}
 function pause(){playing=once=false;schedule()}
 play.onclick=()=>{
  once=false;playing=!playing;
  if(playing&&idx===last)draw(0);
  else schedule();
 };
 rerun.onclick=()=>{
  if(once)return pause();
  once=true;playing=false;
  draw(idx);
 };
 slider.oninput=()=>jump(Number(slider.value)-1);
 speed.onchange=()=>draw(idx);
 q('[data-fprev]').onclick=()=>jump(idx-1);
 q('[data-fnext]').onclick=()=>jump(idx+1);
 q('[data-freset]').onclick=()=>jump(0);
 tabs.forEach(b=>b.onclick=()=>jump(locate(b.dataset.fp)));
 function describe(ev){
  const node=ev.target.closest('[data-fn]');
  if(!node)return;
  pause();
  inspect.hidden=false;
  inspect.querySelector('b').textContent=node.querySelector('text').textContent;
  const id=node.dataset.fn,row=sequence[idx];
  let now='';
  if(describeStep(row).frozen.includes(id))now=row.kind==='grad'?'这一步允许梯度穿过，但不改这里的权重。':'这一步只用已有权重做预测。';
  if(id===row.write)now='这一步优化器已写入新参数。';
  inspect.querySelector('p').textContent=now+blocks[id][4];
 }
 svg.onclick=describe;
 svg.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();describe(e)}};
 q('.sf-inspect button').onclick=()=>{inspect.hidden=true};
 ref.ontoggle=()=>{if(ref.open)pause()};
 const credit=q('#flow-credit');
 const stopCredit=mountCredit(credit,signal);
 play.addEventListener('click',stopCredit);
 rerun.addEventListener('click',stopCredit);
 credit.addEventListener('click',pause);
 q('.sf-credit-link').onclick=()=>{pause();credit.focus({preventScroll:true});credit.scrollIntoView({block:'start'})};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
 signal.addEventListener('abort',()=>{clearTimeout(timer);svg.pauseAnimations?.()},{once:true});
 draw(idx);
}
