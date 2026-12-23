// Scalar examples for the imagined rollout. All displayed numbers use the
// order in policy_learner.py: score, apply survival, then bootstrap.
import {credit} from './sm-credit.js?v=2';

const H=16, gamma=.99;
const f=(x,p=3)=>x.toFixed(p).replace('-','−');
const series=(n,render)=>Array.from({length:n},(_,j)=>render(j)).join('');
export function rolloutExample(p2=.2,value=2.8){
 let survival=1,rewards=0;
 const weights=[];
 for(let t=0;t<H;t++){
  const w=gamma**t*survival;
  weights.push(w);
  rewards+=(t===H-1 ? .028 : .04)*w;
  survival*=1-(t===0 ? .1 : t===1 ? p2 : 0);
 }
 const tailWeight=gamma**H*survival;
 // This example sets V_max = 3 solely to illustrate the cap.
 const tail=tailWeight*Math.min(value,3);
 return {weights,rewards,survival,tailWeight,tail,total:rewards+tail};
}

const group=(label,choices)=>`<div class="sr-choices" role="group" aria-label="${label}">${choices.map((label,i)=>`<button type="button" data-sr-choice="${i}">${label}</button>`).join('')}</div>`;
const slider=(label,key,min,max,step,value)=>`<label class="sr-range"><b>${label}</b><output data-sr="${key}"></output><input data-sr-slider="${key}" type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
const node=(name,value)=>`<div class="sr-node"><span>${name}</span><b>${value}</b></div>`;
const arrow=(back=false)=>`<i aria-hidden="true" class="sr-arrow${back?' sr-reverse':''}"></i>`;
const link=()=>`<div class="sr-link">${arrow()}${arrow(true)}</div>`;
const note=(text='')=>`<div class="sr-note" data-sr="note">${text}</div>`;
const out=key=>`<span data-sr="${key}"></span>`;
const chart=(label,bar)=>`<div role="group" aria-label="${label}" class="sr-chart">${series(H,i=>`<button type="button" data-sr-beat="${i}"><span class="sr-bar">${bar(i)}</span><span>${i+1}</span></button>`)}</div>`;

export function mountRollout(el,step,{signal,state,report}){
 const s=state.rollout??={};
 const q=sel=>el.querySelector(sel);
 const all=sel=>[...el.querySelectorAll(sel)];
 const field=key=>q('[data-sr="'+key+'"]');
 const put=(key,value)=>field(key).textContent=value;
 const select=(list,index)=>list.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
 function frame(title,tag,content){
  el.innerHTML=`<div class="sr-lab sr-lab-${step}"><div class="sr-head"><b>${title}</b><span>${tag}</span></div>${content}</div>`;
 }
 function choose(key,render){
  const buttons=all('[data-sr-choice]');
  const show=changed=>{
   select(buttons,s[key]??0);
   render(s[key]??0,changed);
  };
  buttons.forEach((b,i)=>b.onclick=()=>{s[key]=i;show(true)});
  show(false);
  return ()=>show(true);
 }
 const range=(key,callback)=>{
  q('[data-sr-slider="'+key+'"]').oninput=e=>{s[key]=Number(e.target.value);callback()};
 };
 const p=s.p2??.2;
 const example=rolloutExample(p);

 if(step===10){
  const angles=[.50,.52,.55,.58,.61,.63,.64,.65];
  const y=a=>10+Math.round((.65-a)*500);
  frame('选取一行记录','左膝角度 · rad',`
   <div class="sr-sample" role="group" aria-label="选择想象起点">
    <svg viewBox="0 0 800 100" preserveAspectRatio="none" aria-hidden="true">
     <polyline vector-effect="non-scaling-stroke" points="${angles.map((a,i)=>[50+100*i,y(a)]).join(' ')}"/>
    </svg>
    ${angles.map((a,i)=>`<button type="button" aria-label="第 ${i+1} 行，左膝角 ${a} rad"><span style="--sr-y:${y(a)}%"><b>${f(a,2)}</b></span><small>${i+1}</small></button>`).join('')}
   </div>
   <div class="sr-line">${node('仿真记录',out('row'))}${arrow()}${node('初始状态 s₀',out('angle'))}${arrow()}${node('想象环境','首拍观测')}</div>
   ${note('状态、前一动作、仿真条件及参考时刻确定起点。历史计算图在此断开。')}`);
  const rows=all('.sr-sample button');
  function show(i,user){
   select(rows,i);
   put('row','第 '+(i+1)+' 行');
   put('angle',f(angles[i],2)+' rad');
   if(user)report(`选中第 ${i+1} 行，左膝起始角为 ${f(angles[i],2)} rad。本批共抽取 1024 个起点，分别启动想象轨迹。`);
  }
  rows.forEach((b,i)=>b.onclick=()=>{s.row=i;show(i,true)});
  show(s.row??1,false);
 }

 if(step===11){
  s.theta??=1.6;
  frame('比较动作来源','单参数算例',`
   ${group('动作来源',['策略重新计算','读取旧动作'])}
   ${slider('策略参数 θ','theta',1.2,2,.01,s.theta)}
   <div class="sr-line">${node('策略参数 θ',out('weight'))}${link()}${node(out('source'),out('rule'))}${link()}${node('动作 a',out('a'))}</div>
   ${note()}`);
  const update=choose('action',(old,user)=>{
   const a=old ? .8 : s.theta*.5;
   put('weight',f(s.theta,2));
   put('theta',f(s.theta,2));
   put('source',old?'经验池':'策略网络');
   put('rule',old?'固定记录':'θ × 0.5');
   put('a',f(a));
   q('.sr-line').classList.toggle('sr-recorded',!!old);
   put('note',old?'旧动作固定为 0.800。它与当前参数 θ 无计算依赖，对 θ 的梯度贡献为 0。':'动作 a = θx。输入固定时，∂a/∂θ = x = 0.5。橙色箭头表示动作梯度传回策略。');
   if(user)report(old?'更改当前策略参数，历史记录保持原值。':'策略参数每增加 0.01，当前算例中的动作增加 0.005。前向数值相同时，两种动作仍有不同的梯度路径。');
  });
  range('theta',update);
 }

 if(step===12){
  const ref=rolloutExample(0);
  s.p2??=.2;
  s.beat??=2;
  frame('调节第 2 拍终止概率','16 拍 · 0.32 s',`
   ${slider('终止概率','p2',0,1,.01,s.p2)}
   <div class="sr-legend"><span>基准值 · 0</span><span>调节后</span><small>纵轴为奖励乘数</small></div>
   ${chart('选取拍次对照奖励乘数',i=>`<i style="height:${100*ref.weights[i]}%"></i><i></i>`)}
   ${note()}
   <p>第 1 拍终止概率为 0.10，第 3 至 16 拍均为 0。折扣因子为 0.99。</p>`);
  const bars=all('[data-sr-beat]');
  function draw(user){
   const {weights}=rolloutExample(s.p2);
   const i=s.beat;
   put('p2',f(s.p2,2));
   select(bars,i);
   bars.forEach((b,j)=>{
    b.title=`第 ${j+1} 拍，基准 ${f(ref.weights[j])}，当前 ${f(weights[j])}`;
    b.setAttribute('aria-label',b.title);
    b.querySelector('i+i').style.height=100*weights[j]+'%';
   });
   const factor='0.99'+(i>1?'<sup>'+i+'</sup>':'')+' × 0.90'+(i>1?' × '+f(1-s.p2,2):'');
   field('note').innerHTML=`第 ${i+1} 拍　${i?factor+' ≈ ':''}<b>${f(weights[i])}</b>　<span>基准 ${f(ref.weights[i])}</span>`;
   if(user)report(`前两拍的奖励乘数为 1 和 0.891。第 3 拍起的乘数为基准值的 ${Math.round(100*(1-s.p2))}%。`);
  }
  bars.forEach((b,i)=>b.onclick=()=>{s.beat=i;draw(true)});
  range('p2',()=>draw(true));
  draw(false);
 }

 if(step===13){
  frame('选择梯度截断范围','detach()',`
   ${group('截断对象',['仅价值副本','副本与累计奖励'])}
   <div class="sr-branch">
    <div class="sr-stem"><b>逐拍记录</b><span>奖励 r、终止概率 p<br>价值网络输入</span></div>
    <div class="sr-branch-row">${link()}${node('策略回报',out('status'))}</div>
    <div class="sr-branch-row sr-cut">${link()}${node('价值副本','梯度截断')}</div>
   </div>
   ${note()}`);
  choose('copy',(both,user)=>{
   q('.sr-branch-row').classList.toggle('sr-cut',!!both);
   put('status',both?'奖励路径截断':'奖励路径保留');
   put('note',`16 拍加权奖励之和为 ${f(example.rewards)}。两种设置的前向结果相同。`+(both?'对照设置中，累计奖励无法向策略传回梯度。':'训练时仅对价值副本调用 detach()，橙色箭头表示梯度回传。'));
   if(user)report(both?'在加入末端估值前截断累计奖励将丢失该部分梯度。末端估值仍有独立的回传路径。':'价值拟合读取已截断的副本。策略损失仍可沿各拍奖励反向传播。');
  });
 }

 if(step===14){
  const {rewards,tail,total,tailWeight}=example;
  frame('比较末端估值的贡献','第 16 拍后',`
   ${group('总回报的组成',['计入末端估值','仅累计奖励'])}
   <div class="sr-stack">
    <div class="sr-legend"><span>奖励 ${f(rewards)}</span><span>尾项 ${out('tail')}</span></div>
    <div class="sr-stack-bar"><i style="width:${100*rewards/total}%"></i><i></i></div>
    <div class="sr-sum"><span>轨迹回报</span><b data-sr="sum"></b></div>
   </div>
   ${note()}
   <p>前 15 拍奖励均为 0.04，末拍为 0.028，末端估值为 2.8。第 2 拍终止概率为 ${f(p,2)}。</p>`);
  choose('tail',(omit,user)=>{
   put('tail',f(omit?0:tail));
   put('sum',f(omit?rewards:total));
   q('.sr-stack-bar i+i').style.width=(omit?0:100*tail/total)+'%';
   put('note',omit?'对照组只计入 16 拍的折扣奖励。':`尾项 = 0.99¹⁶ × ${f(example.survival)} × 2.8 ≈ ${f(tail)}`);
   if(user)report(`末端估值的权重为 ${f(tailWeight)}。计入末端估值后，两组回报相差 ${f(tail)}。`);
  });
 }

 if(step===15){
  frame('追踪负回报的偏导数','单条轨迹',`
   ${group('求导分支',['第 3 拍奖励','末端估值','估值超上限'])}
   <div class="sr-line">${node(out('variable'),out('input'))}${link()}${node('回报 G',out('return'))}${link()}${node('损失 L = −G',out('loss'))}</div>
   ${note()}
   <p>算例取估值上限为 3，其他输入固定。训练时再对整批轨迹的损失取平均。</p>`);
  choose('path',(path,user)=>{
   const capped=path===2;
   const data=rolloutExample(p,capped?3.4:2.8);
   const w=path?data.tailWeight:data.weights[2];
   put('variable',path?'末端估值 V':'第 3 拍奖励 r');
   put('input',capped?'3.4 → 3.0':path?'2.8':'0.04');
   put('return',f(data.total));
   put('loss',f(-data.total));
   q('.sr-line').classList.toggle('sr-capped',capped);
   put('note',capped?'估值高于上限，截平区间内 ∂L/∂V = 0。':`∂L/∂${path?'V':'r'} = ${path?'−γ¹⁶ S₁₆':'−γ² S₂'} ≈ ${f(-w)}。负号来自损失定义 L = −G。`);
   if(user)report(capped?'估值截平仅阻断对原始估值的梯度。各拍奖励和存活权重仍可参与反传。':path?'估值未触及上限。Critic 的权重固定，梯度可经其输入传回末状态。':'第 3 拍的奖励系数由前两拍的存活概率和折扣因子共同决定。');
  });
 }

 if(step===16){
  s.upstream??=2;
  frame('比较冻结参数与截断梯度','标量算例',`
   ${group('预测状态的梯度路径',['冻结动力学参数','再切断预测状态'])}
   <div class="sr-line">${node('动作 a','0.80')}${link()}${node('动力学参数','ψ = 0.3')}${link()}${node('预测状态 s′','0.74')}</div>
   ${slider('上游梯度 ∂L/∂s′','upstream',-3,3,.1,s.upstream)}
   ${note()}
   <p>前向计算为 s′ = 0.50 + ψa。蓝色表示前向计算，橙色表示反传。两种设置均冻结 ψ。</p>`);
  const update=choose('detach',(cut,user)=>{
   put('upstream',f(s.upstream,1));
   q('.sr-line').classList.toggle('sr-detached',!!cut);
   put('note',cut?'预测状态经 detach() 截断。该路径对动作的梯度贡献为 0。':`预测路径　∂L/∂a = ${f(s.upstream,1)} × 0.3 = ${f(s.upstream*.3,2)}`);
   if(user)report(cut?'前向预测保持 0.74。动作变化惩罚等其他路径仍可提供梯度。':'动力学参数不累积新梯度。模型对动作的局部导数仍为 0.3。');
  });
  range('upstream',update);
 }

 if(step===17){
  const {rows}=credit(.2,true),max=Math.max(...rows.map(r=>Math.abs(r.grad)));
  frame('从第 16 拍向前追溯','共享策略参数 k',`
   <div class="sr-legend"><span>待累加</span><span>已累加</span><small>柱高为 |g|</small></div>
   ${chart('查看各拍对策略参数的梯度贡献',i=>`<i style="height:${100*Math.abs(rows[i].grad)/max}%"></i>`)}
   <div class="sr-controls"><button type="button" data-sr="back">向前一拍</button><button type="button" data-sr="play">连续反传</button><button type="button" data-sr="start">回到末拍</button></div>
   ${note()}
   <p>独立算例取 a = −kx、k = 0.2，计入末端估值，各拍均存活。16 次调用共享同一参数。</p>`);
  const bars=all('[data-sr-beat]');
  let index=s.backward??H-1,timer;
  const stop=()=>{
   clearTimeout(timer);timer=null;
   put('play',index?'连续反传':'重新反传');
  };
  function show(i,user){
   index=s.backward=i;
   select(bars,index);
   bars.forEach((b,j)=>{
    b.classList.toggle('sr-passed',j>=i);
    b.setAttribute('aria-label',`第 ${j+1} 拍，贡献 ${f(rows[j].grad,5)}`);
   });
   field('back').disabled=!i;
   put('note',`第 ${i+1} 拍贡献 g = ${f(rows[i].grad,5)}　累计 ${H-i} 拍，梯度和为 ${f(rows[i].sum,5)}。`);
   if(user)report(i?`第 ${i+1} 拍的动作梯度为 ${f(rows[i].actionGrad,5)}。乘以局部导数 −x = ${f(-rows[i].x,5)}，得到该拍对 k 的贡献。`:`16 项贡献之和为 ${f(rows[0].sum,5)}。一次反向传播得到同一参数的总梯度，优化器尚未写入。`,i===0);
  }
  function tick(){
   if(!index)return stop();
   put('play','暂停反传');
   timer=setTimeout(()=>{if(el.hidden)return stop();show(index-1,true);tick()},520);
  }
  const jump=i=>{show(i,true);stop()};
  bars.forEach((b,i)=>b.onclick=()=>jump(i));
  field('back').onclick=()=>jump(Math.max(0,index-1));
  field('start').onclick=()=>jump(H-1);
  field('play').onclick=()=>{
   if(timer)return stop();
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)return jump(0);
   if(!index)show(H-1,true);
   tick();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
  el.addEventListener('suspend',stop,{signal});
  signal.addEventListener('abort',stop,{once:true});
  show(index,false);
  stop();
 }
}
