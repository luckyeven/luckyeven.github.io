import {traces} from './sm-pendulum-data.js';
import {study} from './sm-lab-data.js?v=492900';

export function streak(w){
 const p=1/(1+Math.exp(-w));
 return [p,p*p,p**3,p**4];
}
export function pendulum(step){
 const end=traces.before.length-1;
 return {before:traces.before[Math.min(step,end)],after:traces.after[step],end};
}
export function blend(alpha){
 const task=(1-alpha)*.8589,style=alpha*.7511;
 return {task,style,mixed:task+style};
}
export function knee(frame){
 const [ref,actual]=study.knee[frame].map(q=>q*180/(1e6*Math.PI));
 return {ref,actual,error:actual-ref};
}
const percent=p=>(p*100).toFixed(2)+'%';
const signed=v=>(v>0?'+':'')+v.toFixed(2)+'°';
const orange='var(--ember)',blue='var(--sm-blue)';
function bars(){
 return [1,2,3,4].map(k=>`<div class="cp-bar"><span>${k===1?'第 1 拍':'连中 '+k+' 拍'}</span><div><i></i></div><b></b></div>`).join('');
}
function pendulums(){
 return ['训练前','训练 40 轮后'].map((name,j)=>`<div style="color:${j?blue:orange}"><b>${name}</b>
  <svg viewBox="0 0 180 128" aria-hidden="true">
   <path fill="currentColor" opacity=".06" d="M90 112 L42.06 24.24 A100 100 0 0 1 137.94 24.24 Z"/>
   <path d="M42.06 24.24 90 112 137.94 24.24 M90 112V9" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 4" fill="none"/>
   <path d="M57 113h66" stroke="var(--muted)" stroke-width="2" stroke-linecap="round"/>
   <g data-arm><line x1="90" y1="112" x2="90" y2="18" stroke="currentColor" stroke-width="5"/><circle fill="currentColor" cx="90" cy="18" r="9"/></g>
   <circle fill="var(--book-bg)" stroke="var(--ink)" stroke-width="3" cx="90" cy="112" r="5"/>
  </svg><span data-angle></span></div>`).join('');
}
const x=f=>36+(f-75)*7.5,y=q=>145-(q-32)*7.8;
function chart(){
 const points=key=>Array.from({length:41},(_,i)=>x(75+i)+','+y(knee(75+i)[key]).toFixed(2)).join(' ');
 return `<div class="cp-legend"><span style="color:${blue}">━ 参考 <b data-ref></b></span><span style="color:${orange}">┄ 回放 <b data-actual></b></span></div>
 <svg viewBox="0 0 356 168" aria-hidden="true">
  <g font-size="11.5" fill="var(--muted)">
  ${[34,38,42,46].map(q=>`<path stroke="var(--rule)" d="M36 ${y(q)}h300"/><text x="4" y="${y(q)+4}">${q}°</text>`).join('')}
  ${[75,85,95,105,115].map(f=>`<text text-anchor="middle" x="${x(f)}" y="160">${f}</text>`).join('')}</g>
  <g stroke-linejoin="round" fill="none" stroke-width="2.25">
   <polyline stroke="${blue}" points="${points('ref')}"/><polyline stroke="${orange}" points="${points('actual')}" stroke-dasharray="5 3"/>
  </g>
  <g data-cursor><path d="M0 8v134" stroke="var(--muted)"/><circle fill="${blue}" stroke="var(--book-bg)" r="4.5"/><circle fill="${orange}" stroke="var(--book-bg)" r="4.5"/></g>
 </svg>`;
}
const exercises=[
 {
  ask:'单拍成功率与连续四拍的成功概率',
  hint:'每拍根据提示选择左脚或右脚，连续四拍均正确时得 1 分。调节参数 w，使四拍全中率超过 90%。',
  label:'策略参数 w',range:[-2,5,.05,0],presets:[[0,'回到起点'],[3.65,'设为 3.65']],
  viz:bars,why:'独立事件的联合概率',
  text:'各拍独立，每拍成功的概率均为 p。连续两拍成功的概率为 p²，连续四拍为 p⁴。初始 p = 0.5，平均每 16 局有 1 局得分。要使 p⁴ 达到 90%，单拍成功率需达到约 97.4%。',
  note:'w 越大，策略越倾向于按提示落脚。脚本用 p = 1 / (1 + exp(−w)) 计算单拍成功率，并根据一批样本的得分与梯度更新 w。',
  draw(q,v){
   const ps=streak(v);
   ps.forEach((p,j)=>{
    const row=q('.cp-bar:nth-child('+(j+1)+')');
    row.querySelector('i').style.width=100*p+'%';
    row.querySelector('b').textContent=percent(p);
   });
   return [v.toFixed(2),'四拍全中 '+percent(ps[3]),'单拍成功率为 '+percent(ps[0])+'。'+(ps[3]>=.9?'全中率已超过 90%。':'平均每 1000 局，约有 '+Math.round(ps[3]*1000)+' 局得分。')];
  }
 },
 {
  ask:'相同初始偏角下的倒立摆平衡',
  hint:'从偏角 0.25 rad（约 14°）处静止释放。播放两段轨迹，比较首次越过虚线的时刻。',
  label:'仿真步',range:[0,200,1,0],presets:[[0,'复位'],[16,'第 16 步'],[200,'5 秒']],ms:50,
  viz:pendulums,why:'越界条件与回合终止',
  text:'偏角绝对值达到 0.5 rad（约 28.6°）时，回合终止。左图保留首次越界时的摆杆位置。右图中的策略根据偏角和角速度调节力矩，使摆杆回到竖直位置附近。',
  note:'这是下方 PPO 脚本在 CPU 上的两段记录，取 64 个测试初始角中的最后一个。每步 0.025 秒，播放速度为半速。',
  draw(q,v){
   const {before,after,end}=pendulum(v);
   [before,after].forEach((angle,j)=>{
    const div=q('.cp-viz>div:nth-child('+(j+1)+')');
    div.querySelector('[data-arm]').setAttribute('transform','rotate('+angle*180/Math.PI+' 90 112)');
    div.querySelector('[data-angle]').textContent=angle.toFixed(3)+' rad';
   });
   return [v+' / 200',(v*.025).toFixed(3)+' 秒',v<end?'两组偏角均未超限，可比较摆杆的转动方向。':'训练前，第 '+end+' 步越线。'+(v===200?'训练后，5 秒内一直没有越线。':'训练后的摆仍在界限内。')];
  }
 },
 {
  ask:'AMP 风格权重与混合奖励',
  hint:'任务分衡量关节跟踪精度，风格分由 AMP 判别器输出换算得到。本批样本的两项得分分别为 0.8589 和 0.7511。比较 α = 0 与 α = 1 的混合奖励。',
  label:'风格权重 α',range:[0,1,.05,.3],presets:[[0,'只看任务'],[.3,'恢复 0.30'],[1,'只看风格']],
  viz:()=>`<div class="cp-legend"><span style="color:${blue}">任务贡献 <b data-task-part></b></span><span style="color:${orange}">风格贡献 <b data-style-part></b></span></div>
   <div class="cp-mix"><i></i><i></i></div><div class="cp-legend st-note"><span>0</span><span>0.5</span><span>1</span></div>`,
  why:'固定动作样本的加权计算',
  text:'混合奖励 = (1 − α) × 任务分 + α × 风格分。混合奖励对 α 的导数等于风格分减去任务分。本批样本的导数为 −0.1078，因此增大 α 会降低混合奖励。',
  note:'本例采用 α = 0.3 时第 160 轮的平均分。滑杆仅对同一批动作重新加权。评估风格权重对策略学习的影响需要按不同权重分别训练。',
  draw(q,v){
   const {task,style,mixed}=blend(v);
   q('[data-task-part]').textContent=task.toFixed(4);
   q('[data-style-part]').textContent=style.toFixed(4);
   q('.cp-mix i').style.width=100*task+'%';
   q('.cp-mix i+i').style.width=100*style+'%';
   return [v.toFixed(2),'混合奖励 '+mixed.toFixed(4),(1-v).toFixed(2)+' × 0.8589 + '+v.toFixed(2)+' × 0.7511 ≈ '+mixed.toFixed(4)];
  }
 },
 {
  ask:'左膝关节的角度跟踪误差',
  hint:'比较玄盾 B93 前行时的参考角度与仿真回放角度，记录第 95 帧和第 100 帧的角度偏差。',
  label:'L01 帧号',range:[75,115,1,95],presets:[[75,'起点'],[95,'95 帧'],[100,'100 帧']],ms:90,
  viz:chart,why:'误差符号与峰值位置',
  text:'误差等于回放角减去参考角。负值表示回放角较小。第 95 帧和第 100 帧的绝对误差分别约为 0.85° 和 2.58°。区分幅度偏差和时序偏差需要比较两条曲线的峰值及其出现时刻。',
  note:'曲线来自网站的 L01 仿真回放（第 492900 步，50 Hz），帧号从 0 开始。下方开源库自带的是第 482900 步权重，两次回放的数值会有差别。',
  draw(q,v){
   const {ref,actual,error}=knee(v),g=q('[data-cursor]');
   q('[data-ref]').textContent=ref.toFixed(2)+'°';
   q('[data-actual]').textContent=actual.toFixed(2)+'°';
   g.setAttribute('transform','translate('+x(v)+' 0)');
   g.children[1].setAttribute('cy',y(ref));
   g.children[2].setAttribute('cy',y(actual));
   return [String(v),'左膝偏差 '+signed(error),'回放 '+actual.toFixed(2)+'° − 参考 '+ref.toFixed(2)+'° ≈ '+signed(error)];
  }
 }
];
export function mountPractice(host,i){
 const {ask,hint,label,range:[min,max,step,start],presets,ms,viz,why,text,note,draw}=exercises[i];
 const q=s=>host.querySelector(s);
 host.innerHTML=`<h2>${ask}</h2><p>${hint}</p>
  <div class="cp-viz cp-viz-${i}">${viz()}</div>
  <label class="cp-dial">${label} <b data-value></b><input data-dial type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${start}"></label>
  <div class="st-actions">${ms?'<button class="primary" data-play>播放</button>':''}${presets.map(([to,name])=>`<button data-preset="${to}">${name}</button>`).join('')}</div>
  <div class="cp-result"><strong data-out></strong><p data-calc></p></div>`;
 const side=host.parentElement.querySelector('.cp-explain');
 side.innerHTML=`<h3>${why}</h3><p>${text}</p><p class="st-note">${note}</p>`;
 const dial=q('[data-dial]'),play=q('[data-play]');
 function paint(){
  const [value,answer,calc]=draw(q,Number(dial.value));
  q('[data-value]').textContent=value;
  q('[data-out]').textContent=answer;
  q('[data-calc]').textContent=calc;
  dial.setAttribute('aria-valuetext',value+'，'+answer);
 }
 let timer;
 function pause(){
  clearInterval(timer);timer=null;
  if(play)play.textContent=Number(dial.value)===max?'重播':'播放';
 }
 dial.oninput=()=>{pause();paint()};
 host.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{dial.value=b.dataset.preset;pause();paint()});
 if(play){
  play.onclick=()=>{
   if(timer){pause();return}
   if(Number(dial.value)===max){dial.value=min;paint()}
   play.textContent='暂停';
   timer=setInterval(()=>{
    dial.stepUp();paint();
    if(Number(dial.value)===max)pause();
   },ms);
  };
  document.addEventListener('visibilitychange',pause);
 }
 paint();
 return ()=>{pause();document.removeEventListener('visibilitychange',pause)};
}
