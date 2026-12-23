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
  ask:'每拍有一半机会踩对，连中四拍有多难？',
  hint:'每拍按提示选左脚或右脚，四拍全对才得 1 分。往右拖动 w，让全中率超过 90%。',
  label:'策略参数 w',range:[-2,5,.05,0],presets:[[0,'回到起点'],[3.65,'试试 3.65']],
  viz:bars,why:'为什么要乘四次？',
  text:'每拍独立选择，踩对的概率都是 p。两拍都踩对的概率是 p × p，四拍就是 p⁴。起初左右各占一半，平均 16 局才有 1 局得分。要让全中率达到 90%，每拍就得有约 97.4% 的把握。',
  note:'w 越大，策略越倾向于按提示落脚。脚本里用 p = 1 / (1 + exp(−w)) 算踩对的概率，再根据每局得分调整 w。',
  draw(q,v){
   const ps=streak(v);
   ps.forEach((p,j)=>{
    const row=q('.cp-bar:nth-child('+(j+1)+')');
    row.querySelector('i').style.width=100*p+'%';
    row.querySelector('b').textContent=percent(p);
   });
   return [v.toFixed(2),'四拍全中 '+percent(ps[3]),'单拍踩对的概率是 '+percent(ps[0])+'。'+(ps[3]>=.9?'全中率已超过 90%。':'平均每 1000 局，约有 '+Math.round(ps[3]*1000)+' 局得分。')];
  }
 },
 {
  ask:'从同一个角度松手，哪根摆先越线？',
  hint:'从偏转 0.25 弧度（约 14°）处静止释放。点播放，观察摆杆何时越过两侧的虚线。',
  label:'仿真步',range:[0,200,1,0],presets:[[0,'复位'],[16,'第 16 步'],[200,'5 秒']],ms:50,
  viz:pendulums,why:'越线后为什么停住了？',
  text:'偏角的绝对值达到 0.5 rad（约 28.6°），这一局就结束。左边停在第一次越线的位置，方便和右边比较。右边的策略根据偏角和角速度调节力矩，把摆扶回竖直附近。',
  note:'这是下方 PPO 脚本在 CPU 上的两段记录，取 64 个测试初始角中的最后一个。每步 0.025 秒，播放速度为半速。',
  draw(q,v){
   const {before,after,end}=pendulum(v);
   [before,after].forEach((angle,j)=>{
    const div=q('.cp-viz>div:nth-child('+(j+1)+')');
    div.querySelector('[data-arm]').setAttribute('transform','rotate('+angle*180/Math.PI+' 90 112)');
    div.querySelector('[data-angle]').textContent=angle.toFixed(3)+' rad';
   });
   return [v+' / 200',(v*.025).toFixed(3)+' 秒',v<end?'两根摆都还在界限内。留意它们往哪个方向转。':'训练前，第 '+end+' 步越线。'+(v===200?'训练后，5 秒内一直没有越线。':'训练后的摆仍在界限内。')];
  }
 },
 {
  ask:'风格权重调大，总奖励会变高吗？',
  hint:'任务分衡量关节跟得准不准，风格分来自 AMP 判别器。这一批动作分别得了 0.8589 和 0.7511。把风格权重调到 0，再调到 1。',
  label:'风格权重 α',range:[0,1,.05,.3],presets:[[0,'只看任务'],[.3,'恢复 0.30'],[1,'只看风格']],
  viz:()=>`<div class="cp-legend"><span style="color:${blue}">任务贡献 <b data-task-part></b></span><span style="color:${orange}">风格贡献 <b data-style-part></b></span></div>
   <div class="cp-mix"><i></i><i></i></div><div class="cp-legend st-note"><span>0</span><span>0.5</span><span>1</span></div>`,
  why:'权重改变了什么？',
  text:'混合奖励 = (1 − α) × 任务分 + α × 风格分。这批动作的风格分较低，所以风格占比越大，混合奖励越低。如果风格分高于任务分，结果就会反过来。',
  note:'这里用的是 α = 0.3 训练到第 160 轮的平均分。滑杆只给同一批动作重新算分。想看策略学成什么样，要用两组权重各训练一次。',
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
  ask:'左膝跟上参考动作了吗？',
  hint:'看玄盾 B93 前行时的左膝角度。先看第 95 帧，再往后挪 5 帧，两条线离得更远了吗？',
  label:'L01 帧号',range:[75,115,1,95],presets:[[75,'起点'],[95,'95 帧'],[100,'100 帧']],ms:90,
  viz:chart,why:'负号表示什么？',
  text:'这里用回放角减去参考角。负数表示这一帧的回放角更小。第 95 帧相差约 0.85°，第 100 帧相差约 2.58°。单帧偏差还分不清是动作幅度变小，还是时序错开了。沿着曲线找一找两条线的峰值。',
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
