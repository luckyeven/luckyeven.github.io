import {sequence,phases,repo} from './sm-flow-steps.js?v=674200';
import {mountCredit} from './sm-credit.js?v=3';
import {mountLab} from './sm-flow-lab.js?v=674200';
import {mountWorld} from './sm-flow-world.js?v=674200';
import {mountRollout} from './sm-flow-rollout.js?v=3';
import {guide,predictions} from './sm-flow-guide.js';

// A fixed layout lets readers follow the same actor across both environments.
const blocks={
 o:[64,40,'目标与观测','参考 + 身体','目标给出参考运动，观测描述当前身体状态。刚体仿真和想象环境分别从仿真状态和预测状态构造观测。'],
 a:[225,40,'策略 Actor','编码 → 解码','目标编码器压缩参考动作，动作解码器再读身体观测，合起来给每个关节一个指令。两处调用的是同一套权重 θ。'],
 e:[386,40,'刚体仿真','关节与接触','根据关节目标、接触、惯量等推进身体。仿真采集没有计算图。物理状态会变化，网络反传不会写入这里。'],
 b:[386,148,'经验池','仿真记录','同一个环境的连续记录用来训练动力学。单独抽出的一行可以用来启动想象。采过的动作不会跟着策略更新而改变。'],
 m:[225,148,'动力学模型','速度增量','根据当前状态、目标角和仿真条件估计速度增量，再积分得到状态。拟合日志时改参数 ψ，训练策略时只需要它对输入的导数。'],
 i:[64,148,'想象环境','模型推演','WorldModelEnv 内部调用动力学模型，计算奖励和软终止概率，生成下一拍观测。环境负责组织计算，动力学网络包含可学习参数。'],
 r:[64,256,'策略回报','奖励 + 尾值','将各拍奖励按折扣和存活概率加权求和，再加上加权末端估值。回报越高，负回报损失就越低。'],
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
 'oa':['目标编码与观测拼接',{o:'目标与身体',a:'31 个动作'}],
 'ae':['刚体仿真更新物理状态',{a:'输出动作',e:'推进 20 ms'}],
 'eb':['经验池写入仿真记录',{e:'这一拍',b:'存状态和动作'}],
 'b':['连续窗口的采样条件',{b:'检查行数'}],
 'bm':['依据历史动作预测 7 拍',{b:'连续 8 行',m:'7 次预测'}],
 'md bd':['预测与记录的逐拍配对',{m:'预测状态',b:'仿真状态',d:'算平方误差'}],
 'dm':['反向传播计算参数梯度',{d:'预测误差',m:'算参数梯度'}],
 'bi':['从记录中抽取 1024 个起点',{b:'抽起点',i:'起点不求导'}],
 'io oa am mi':['状态转移与观测更新',{i:'预测下一拍',o:'新观测',a:'重算动作',m:'预测速度差'}],
 'ir io':['奖励累计与存活权重更新',{i:'更新状态',r:'累计奖励',o:'换参考帧'}],
 'id':['价值拟合副本的梯度截断',{i:'保留梯度',d:'切断梯度'}],
 'iv vr':['价值网络估计末端价值',{i:'第 16 拍后',v:'估计尾值',r:'加上尾值'}],
 'rv vi ri':['奖励与末端价值的梯度路径',{r:'负回报',v:'梯度穿过',i:'对状态求导'}],
 'im ma ia':['动作梯度的两条来源',{i:'状态梯度',m:'梯度穿过',a:'合并梯度'}],
 'ao oi im ma':['从第 16 拍反传至第 1 拍',{a:'累加梯度',o:'传回观测',i:'传回状态',m:'梯度穿过'}],
 'dv vd':['依据旧估值计算固定目标',{v:'先估值',d:'倒推目标'}],
 'vd':['同一批输入，重新估值',{v:'预测价值',d:'比较目标'}],
 'dv':['只对价值网络求梯度',{d:'估值残差',v:'算参数梯度'}],
 'oa ae eb':['新策略参与下一次采集',{o:'新观测',a:'用新权重',e:'推进一拍',b:'追加记录'}]
};
export function describeStep(row){
 const key=row.edges.join(' ')||row.nodes[0],k=row.write;
 const frozen=row.nodes.filter(id=>(id==='m'||id==='v')&&(row.phase===2||row.phase===3));
 if(k){
  const old=row.counts[k]-(k==='v'?limits[2]:1);
  const cue=k==='m'?'动力学参数更新':k==='v'?'价值网络更新 5 轮 × 4 批':'策略参数更新';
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

const shortNames=['接入观测','推进仿真','存入经验池','检查采样条件','预测七拍','对齐记录','计算梯度','更新动力学','第二批更新','抽取起点','重新选动作','计算奖励','分离副本','末端估值','策略损失','冻结参数','跨拍反传','更新策略','固定目标','重新估值','计算梯度','更新价值','再次采集'];
const pad=n=>String(n).padStart(2,'0');
const paths={
 list:'M4 6h.1M8 6h12M4 12h.1M8 12h12M4 18h.1M8 18h12',
 lab:'M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
 graph:'M3 3h6v6H3zM15 15h6v6h-6zM6 9v9h9M9 6h9v9',
 code:'m8 6-6 6 6 6M16 6l6 6-6 6M14 3l-4 18',
 reset:'M3 5v6h6M3.2 11a9 9 0 1 1 2 7',step:'M4 12h15m-6-6 6 6-6 6',prev:'M20 12H5m6 6-6-6 6-6',
 check:'m5 12 4 4L19 6',close:'m6 6 12 12M6 18 18 6'
};
const icon=k=>`<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" fill="none" aria-hidden="true"><path d="${paths[k]}"/></svg>`;

export function mount(root,{signal,option,setLesson}){
 const q=sel=>root.querySelector(sel),all=sel=>[...root.querySelectorAll(sel)];
 // Keep the exercise high on narrow screens without losing the studio links.
 const nav=document.getElementById('st-nav');
 const menu=document.createElement('button');
 menu.className='sf-studio-toggle';menu.type='button';
 menu.innerHTML=icon('list')+'实验室导航';
 menu.setAttribute('aria-controls','st-nav');menu.setAttribute('aria-expanded','false');
 nav.before(menu);
 menu.onclick=()=>menu.setAttribute('aria-expanded',String(nav.classList.toggle('sf-show-nav')));
 signal.addEventListener('abort',()=>{menu.remove();nav.classList.remove('sf-show-nav')},{once:true});
 const last=sequence.length-1;
 const list=phases.map(([slug,label],j)=>`<div><h3>0${j+1}　${label}</h3>${sequence.map((r,k)=>r.phase===j?`<button data-goto="${k}"><span>${pad(k+1)}</span>${r.title}</button>`:'').join('')}</div>`).join('');
 root.innerHTML=`<section class="sf-shell card">
   <div class="sf-tabs" role="group" aria-label="训练阶段">${phases.map(([slug,label],j)=>`<button data-fp="${slug}"><small>0${j+1}</small><span>${label}</span><span class="sf-compact">${['采集','动力学','想象','反传','估值','再采集'][j]}</span></button>`).join('')}</div>
   <div class="sf-board">
    <div class="sf-heading sf-copy">
     <button data-menu aria-label="打开 23 步目录" aria-haspopup="dialog">${icon('list')}<span></span></button>
     <h2 aria-live="polite" tabindex="-1"></h2>
     <div class="sf-views seg" role="group" aria-label="显示内容">${['交互实验','计算路径','源码'].map((s,i)=>`<button data-view="${i}">${icon(['lab','graph','code'][i])}${s}</button>`).join('')}</div>
    </div>
    <div class="sf-stage">
     <div class="sf-scene"></div>
     <div class="sf-plate" hidden>
      <div class="sf-key"><strong></strong><button data-frerun>重演本步</button></div>
      <svg class="sf-diagram" viewBox="0 0 450 295" role="group" aria-label="本步计算路径"></svg>
      <div class="sf-inspect" hidden><button aria-label="关闭模块说明">×</button><b></b><p></p></div>
      <p>选择模块查看数值来源。锁形标记表示参数固定。</p>
     </div>
     <section class="sf-ref" hidden><div><a target="_blank" rel="noopener"></a><span>Python</span></div><pre tabindex="0"><code></code></pre><p></p></section>
    </div>
    <div class="sf-lesson">
     <div class="sf-type"><strong></strong><span>教学示例</span></div>
     <p data-story></p>
     <div class="sf-predict"></div>
     <div class="sf-note"><b></b><p data-guide></p></div>
     <div class="sf-evidence" aria-live="polite" hidden><b></b><p></p></div>
     <div class="sf-stats"><div data-count-label>本轮参数更新次数</div>
      <div class="sf-counts">${labels.map((label,j)=>`<div data-tally="${actors[j]}"><span>${label}</span><b></b><progress aria-label="${label}更新次数" max="${limits[j]}" value="0"></progress><small></small></div>`).join('')}</div>
     </div>
    </div>
    <div class="sf-console">
     <button data-fprev aria-label="上一步">${icon('prev')}<span>上一步</span></button>
     <div class="sf-track"><div class="sf-scale"><div aria-hidden="true">${sequence.map(()=>'<i></i>').join('')}</div><input type="range" min="1" max="${last+1}" step="1" aria-label="训练步骤"></div><span></span></div>
     <button data-fnext class="primary"></button>
    </div>
   </div>
   <details class="sf-principle"><summary>原理与公式</summary>
    <div><div><strong class="sf-caption"></strong><p data-why></p></div><div class="sf-formula"><div data-equation></div><p></p></div></div>
   </details>
   <div class="sf-tools">
    <div class="sf-keys"><button data-fplay>播放全流程</button><select aria-label="流程播放速度"><option value=".65">慢速</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>
     <button data-freset title="返回第 1 步" aria-label="返回第 1 步">${icon('reset')}</button></div>
    <button class="sf-credit-link" aria-controls="flow-credit" aria-expanded="false">16 拍梯度推导 ↓</button>
   </div>
   <dialog class="sf-index" aria-label="训练步骤目录"><header><h2>训练步骤</h2><button aria-label="关闭目录">${icon('close')}</button></header><div>${list}</div></dialog>
  </section>
  <section id="flow-credit" class="card" tabindex="-1" hidden></section>
  <div class="sf-foot st-note"><span>前两步与<a href="replay.html?clip=L01">策略对比</a>采用同一份<a href="${repo}checkpoints/latest/config.json">第 674,200 步权重</a>，展示 L01 首个控制周期。教学算例按常规训练推演 16 拍。翻腾专项使用 32 拍，策略批量为 768。</span><span><a href="#iteration">逐帧回放</a><a href="#graph/b93">网络结构</a><a href="#source/b93">源码与公式</a></span></div>
  <p class="sf-license st-note">源码节选仅移除公共缩进。© 2026 The SuperMimic Authors · <a href="${repo}LICENSE">Apache 2.0</a></p>`;
 const shell=q('.sf-shell'),scene=q('.sf-scene'),plate=q('.sf-plate'),svg=q('.sf-diagram'),inspect=q('.sf-inspect'),ref=q('.sf-ref'),index=q('.sf-index');
 const speed=q('.sf-keys select'),slider=q('.sf-track input'),play=q('[data-fplay]'),rerun=q('[data-frerun]');
 const tabs=all('[data-fp]'),meters=all('[data-tally]'),views=all('[data-view]');
 const prediction=q('.sf-predict'),evidence=q('.sf-evidence'),instruction=q('.sf-note');
 const credit=q('#flow-credit'),creditLink=q('.sf-credit-link'),state={};
 const choices=new Map(),completed=new Set();
 let idx=locate(option),view=0,playing=false,once=false,timer,stepController,stopCredit,written=0;
 const period=()=>Math.min(3,6/Number(speed.value));
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const stepInfo=()=>sequence[idx];
 const choosing=()=>predictions[idx+1]&&!choices.has(idx)&&view===0;
 const reflect=()=>{
  const row=stepInfo(),status=describeStep(row);
  for(const meter of meters){
   const k=meter.dataset.tally,active=row.nodes.includes(k),frozen=status.frozen.includes(k);
   const n=row.write===k&&!view?written:row.counts[k];
   meter.querySelector('b').textContent=n+' 次';
   meter.querySelector('progress').value=n;
   let action='未参与';
   if(active){
    if(row.phase===4&&row.kind==='store')action='不求梯度';
    else if(row.write===k)action=n===row.counts[k]?'已更新':n>(sequence[idx-1]?.counts[k]||0)?'更新中':'待更新';
    else if(frozen)action=row.kind==='grad'?'传回梯度':'参数固定';
    else if(row.kind==='grad')action='计算梯度';
    else if(row.phase===5)action='新策略';
    else action='前向计算';
   }
   if(!view&&k==='m'&&idx===15&&state.rollout?.detach)action='路径截断';
   if(!view&&k==='v'&&idx===14&&state.rollout?.path===2)action='估值截平';
   if(choosing())action=active?'待验证':'未参与';
   meter.querySelector('small').textContent=action;
   meter.classList.toggle('sf-in-use',active);
   meter.classList.toggle('sf-written',row.write===k&&n===row.counts[k]);
  }
 };
 function report(text,done=true){
  if(idx===1&&state.clock&& !choices.has(idx))choices.set(idx,-1);
  if(done)completed.add(idx);
  evidence.hidden=!text;
  evidence.querySelector('b').textContent=done?'实验结果':'计算记录';
  evidence.querySelector('p').textContent=text;
  evidence.classList.toggle('sf-done',done);
  updateNotes();
 }
 function updateNotes(){
  reflect();
  const row=stepInfo(),quiz=predictions[idx+1];
  const pending=choosing();
  q('[data-story]').textContent=pending&&idx!==1?quiz[0]:row.body;
  const prompt=view===1?describeStep(row).cue:view===2?'高亮行对应当前运算。选择文件名可查看完整函数。':guide[idx][0];
  instruction.querySelector('b').textContent=view===1?'当前路径':view===2?'源码定位':'实验操作';
  const pair=idx===4&&!view&&scene.querySelector('[data-lab-pair][aria-pressed=true]');
  if(idx===4)q('.sf-type span').textContent=pair?'L01 · 674,200 步':'教学算例';
  if(pair)q('[data-story]').textContent='从第 80 帧的相同姿态出发，两台玄盾执行同一串动作。左侧由 MuJoCo 积分，右侧由世界模型逐拍预测。两侧的角差反映预测误差的累积。';
  q('[data-guide]').textContent=pair?'播放 7 拍并观察标记关节。再对模型副本反传、调整输出偏置并重算。这次独立实验不计入主流程。切换到单关节推演可接续下一步的算例。':prompt;
  instruction.hidden=!!(!view&&(!evidence.hidden||pending));
  prediction.hidden=!quiz||!!view;
  shell.classList.toggle('sf-await',!!pending);
  if(quiz&&!view){
   const [title,answers,correct,reason]=quiz,choice=choices.get(idx);
   if(pending){
    prediction.innerHTML=`<div class="sf-q-top"><b>实验前判断</b><button data-skip>跳过</button></div>${idx===1?`<p>${title}</p>`:''}
     ${answers.map((s,i)=>`<button data-answer="${i}"><span>${'AB'[i]}</span>${s}</button>`).join('')}`;
    for(const button of all('[data-answer],[data-skip]'))button.onclick=()=>{
     choices.set(idx,Number(button.dataset.answer??-1));
     if(idx!==1)mountScene();
     updateNotes();
     if(idx===1&&!state.clock&&q('[data-slow]').textContent!=='暂停')q('[data-slow]').click();
     if(scene.getBoundingClientRect().top<0||matchMedia('(max-width:790px)').matches)q('.sf-heading').scrollIntoView({block:'start'});
    };
   }else{
    prediction.innerHTML=choice<0?'':`<div class="sf-answer"><b>${choice===correct?'判断一致':'判断修正'}</b>　${reason}</div>`;
    prediction.hidden=choice<0||(!evidence.hidden&&idx===1&&state.clock!==20);
   }
  }
 }
 function mountScene(){
  stepController?.abort();
  stepController=new AbortController();
  scene.replaceChildren();
  const step=idx+1;
  if(predictions[step]&&!choices.has(idx)&&step!==2){
   const preview={
    12:['终止概率','第 1 拍','第 2 拍','第 3 拍','p₀ = 0.10','p₁ 增大','p₂ = 0'],
    13:['同一次推演的两种用途','奖励 r','策略回报','价值目标','当前拍','参与求导','固定数据'],
    16:['前向预测','动作 a','动力学 f','预测状态','0.80','参数固定','0.74'],
    21:['单样本平方损失','估值 V','残差 V − y','目标 y','2.30','−0.50','2.80']
   }[step];
   scene.innerHTML=`<div class="sf-preview"><b>${preview[0]}</b><div>${preview.slice(1,4).map((s,i)=>`<div><span>${s}</span><strong>${preview[i+4]}</strong></div>`).join('')}</div><p>选择一项预测，或跳过判断直接进入实验。</p></div>`;
   return;
  }
  const render=step<=2||step>=18?mountLab:step<10?mountWorld:mountRollout;
  render(scene,step,{signal:stepController.signal,state,report,count:n=>{written=n;reflect()}});
 }
 function panel(next){
  view=next;
  shell.dataset.view=view;
  q('[data-count-label]').textContent=view&&stepInfo().write?'本步完成后的累计更新次数':'本轮参数更新次数';
  if(view)scene.dispatchEvent(new Event('suspend'));
  [scene,plate,ref].forEach((el,j)=>el.hidden=view!==j);
  views.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===view)));
  evidence.hidden=!!view||!evidence.querySelector('p').textContent;
  updateNotes();
  if(view===1){
   svg.setCurrentTime?.(0);
   once=!reduced()&&!playing;
  }
  if(view===2){
   const mark=ref.querySelector('mark');
   if(mark)ref.querySelector('pre').scrollTop=Math.max(0,mark.offsetTop-84);
  }
  schedule();
 }
 function source(row){
  const {ln,code,file}=row.source,end=ln+code.split('\n').length-1;
  const focus=[17,4,10,3,2,2,2,7,1,3,3,1,2,2,2,5,3,1,5,7,1,5,7][idx];
  const lines='L'+ln+(end===ln?'':'-L'+end),a=ref.querySelector('a');
  a.textContent=file.split('/').at(-1)+' · '+lines+' ↗';
  a.href=repo+'src/supermimic/'+file+'#'+lines;
  const node=ref.querySelector('code');
  node.replaceChildren();
  code.split('\n').forEach((text,i)=>{
   const line=document.createElement(i===focus-1?'mark':'span');
   line.dataset.ln=ln+i;
   line.textContent=text+(ln+i===end?'':'\n');node.append(line);
  });
  ref.querySelector('p').textContent=row.detail;
 }
 function draw(n){
  idx=Math.min(last,Math.max(n,0));
  const row=stepInfo(),phase=phases[row.phase],status=describeStep(row);
  const number=idx+1;
  written=sequence[idx-1]?.counts[row.write]||0;
  setLesson(phase[2],sequence[idx-1]?.phase!==row.phase?phase[0]:number);
  shell.dataset.kind=row.kind;shell.dataset.step=number;
  q('.sf-heading h2').textContent=row.title;
  q('[data-menu] span').textContent=pad(number)+' / '+(last+1);
  q('.sf-type strong').textContent=phase[1]+'　/　'+names[row.kind];
  q('.sf-type span').textContent=number<=2?'L01 · 674,200 步':number===23?'偏置对照实验':'教学算例';
  slider.value=number;
  slider.setAttribute('aria-valuetext',phase[1]+'，'+row.title);
  q('.sf-track span').textContent='第 '+number+' 步';
  all('.sf-scale i').forEach((seg,i)=>seg.className=i===idx?'current':i<idx?'past':'');
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===row.phase)));
  q('.sf-key strong').textContent=status.cue;
  inspect.hidden=true;
  svg.innerHTML=diagram(row,period());
  svg.setAttribute('aria-label',row.title+'。选择模块阅读说明。');
  q('.sf-caption').textContent=row.caption;
  q('[data-why]').textContent=row.detail;
  const eq=q('[data-equation]'),[,formula,note]=guide[idx];
  if(window.katex)window.katex.render(formula,eq,{throwOnError:false,displayMode:true});
  else eq.textContent=row.caption;
  q('.sf-formula p').textContent=note;
  source(row);
  q('[data-fprev]').disabled=idx===0;
  q('[data-fnext]').innerHTML=(idx===last?'本轮小结':shortNames[idx+1])+icon('step');
  q('[data-fnext]').setAttribute('aria-label',idx===last?'本轮小结':'下一步，'+shortNames[idx+1]);
  q('.sf-principle').open=false;
  creditLink.hidden=number<12||number>18;
  closeCredit();
  evidence.querySelector('p').textContent='';
  evidence.hidden=true;
  mountScene();
  panel(view);
 }
 function schedule(){
  clearTimeout(timer);
  play.textContent=playing?'暂停':idx===last?'重播全流程':'播放全流程';
  play.setAttribute('aria-pressed',String(playing));
  rerun.textContent=once?'暂停本步':'重演本步';
  rerun.setAttribute('aria-pressed',String(once));
  if(playing||once){
   if(!reduced()||once)svg.unpauseAnimations?.();
   timer=once?setTimeout(pause,period()*1000):setTimeout(()=>idx===last?pause():draw(idx+1),6000/Number(speed.value));
  }else svg.pauseAnimations?.();
 }
 function pause(){playing=once=false;schedule()}
 function jump(n,scroll=true){
  pause();draw(n);
  if(scroll&&(shell.getBoundingClientRect().top<0||matchMedia('(max-width:790px)').matches))shell.scrollIntoView({block:'start'});
 }
 function switchView(i){pause();closeCredit();panel(i)}
 views.forEach((b,i)=>b.onclick=()=>switchView(i));
 play.onclick=()=>{
  if(playing)return pause();
  closeCredit();playing=true;once=false;view=1;
  if(idx===last)draw(0);else panel(1);
  if(plate.getBoundingClientRect().top<0)shell.scrollIntoView({block:'start'});
 };
 rerun.onclick=()=>{
  if(once)return pause();
  once=true;playing=false;svg.setCurrentTime?.(0);schedule();
 };
 slider.oninput=()=>jump(Number(slider.value)-1,false);
 speed.onchange=()=>{svg.innerHTML=diagram(stepInfo(),period());schedule()};
 q('[data-fprev]').onclick=()=>jump(idx-1);
 q('[data-fnext]').onclick=()=>idx===last?summary():jump(idx+1);
 q('[data-freset]').onclick=()=>{view=0;choices.clear();completed.clear();state.clock=0;delete state.rollout;jump(0)};
 tabs.forEach(b=>b.onclick=()=>jump(locate(b.dataset.fp)));
 q('[data-menu]').onclick=()=>{
  pause();scene.dispatchEvent(new Event('suspend'));
  all('[data-goto]').forEach((b,i)=>{
   b.classList.toggle('sf-complete',completed.has(i));
   b.setAttribute('aria-current',i===idx?'step':'false');
  });
  index.showModal();index.querySelector('[aria-current="step"]').focus();
 };
 q('.sf-index header button').onclick=()=>index.close();
 all('[data-goto]').forEach((b,i)=>b.onclick=()=>{index.close();jump(i)});
 function describe(ev){
  const node=ev.target.closest('[data-fn]');
  if(!node)return;
  pause();
  inspect.hidden=false;
  inspect.querySelector('b').textContent=node.querySelector('text').textContent;
  const id=node.dataset.fn,row=stepInfo();
  let now='';
  if(describeStep(row).frozen.includes(id))now=row.kind==='grad'?'反传经过此模块，参数固定。':'此处使用固定权重进行预测。';
  if(id===row.write)now='本步由优化器写入参数。';
  inspect.querySelector('p').textContent=now+blocks[id][4];
 }
 svg.onclick=describe;
 svg.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();describe(e)}};
 q('.sf-inspect button').onclick=()=>{inspect.hidden=true};
 q('.sf-principle').ontoggle=e=>{if(e.target.open)pause()};
 function closeCredit(){
  stopCredit?.();credit.hidden=true;creditLink.setAttribute('aria-expanded','false');
  creditLink.textContent='16 拍梯度推导 ↓';
 }
 creditLink.onclick=()=>{
  if(!credit.hidden)return closeCredit();
  pause();credit.hidden=false;
  creditLink.setAttribute('aria-expanded','true');creditLink.textContent='收起梯度推导 ↑';
  scene.dispatchEvent(new Event('suspend'));
  stopCredit??=mountCredit(credit,signal);
  credit.focus({preventScroll:true});credit.scrollIntoView({block:'start'});
 };
 function summary(){
  pause();
  const modal=document.createElement('dialog');
  modal.className='sf-index sf-summary';
  modal.innerHTML=`<header><h2>本轮小结</h2><button aria-label="关闭小结">${icon('close')}</button></header>
    <p>一次学习事件中的参数更新次数</p>
    <div class="sf-totals">${labels.map((s,i)=>`<button data-review="${[7,17,21][i]}">${s}<b>${limits[i]} 次</b></button>`).join('')}</div>
    <p>从第 1 拍产生的动作出发，选择策略损失可反传的路径。</p>
    <button data-test="0">历史动作 → 刚体仿真 → 经验池</button><button data-test="1">重新生成的动作 → 可微动力学 → 想象回报</button>
    <p role="status"></p><button class="primary" data-start>返回训练起点</button>`;
  shell.append(modal);
  modal.onclose=()=>modal.remove();
  modal.querySelector('header button').onclick=()=>modal.close();
  modal.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>{modal.close();view=0;jump(+b.dataset.review)});
  modal.querySelectorAll('[data-test]').forEach((b,i)=>b.onclick=()=>{
   modal.querySelector('[role=status]').textContent=i?'策略参数通过新动作影响想象回报。反向传播计算梯度，优化器执行更新。':'仿真记录用于拟合动力学模型。采集过程没有保留自动求导图。';
   modal.querySelectorAll('[data-test]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
  });
  modal.querySelector('[data-start]').onclick=()=>{modal.close();q('[data-freset]').click()};
  modal.showModal();
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
 signal.addEventListener('abort',()=>{clearTimeout(timer);stepController?.abort();svg.pauseAnimations?.()},{once:true});
 draw(idx);
}
