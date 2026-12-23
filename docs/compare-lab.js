import {faults,evaluate,stages,joint,column,verify,L,N} from './compare-model.js?v=1';
const $=id=>document.getElementById(id),put=(id,value)=>{$(id).textContent=value};
const fixed=(v,n=5)=>v.toFixed(n).replace(/^-/,'−');
const query=new URLSearchParams(location.search);
const valid=(k,n,max)=>/^\d+$/.test(query.get(k))&&+query.get(k)<max?+query.get(k):n;
const inferMode=k=>Object.hasOwn(faults,k)?k:'swap';
let mode=inferMode(query.get('fault')),t=valid('frame',7,L),j=valid('joint',3,N);
let signal=['target','tau','action'].includes(query.get('signal'))?query.get('signal'):'target';
let rows,first,timer,copyTimer;
const unit=()=>signal==='tau'?' N·m':signal==='target'?' rad':'';
const experimentUrl=()=>{
  const url=new URL(location.pathname,location.href);
  url.search=new URLSearchParams({fault:mode,frame:t,joint:j,signal});
  return url.href;
};
function updateLink(){
  try{history.replaceState(null,'',experimentUrl())}catch{}
  $('shareText').hidden=true;
  put('share','复制实验链接');
}
function inputLabel(i){
  return column(i).replace('槽 ','历史位置 ');
}
function load(){
  rows=Array.from({length:L},(_,i)=>evaluate(i,mode));
  first=rows.findIndex(r=>r.first!==-1);
  put('cause',faults[mode][1]);
  $('firstFrame').hidden=first<0;
  if(first>=0)put('firstFrame','查看首次异常（帧 '+first+'）');
  render();
}
function plot(){
  const svg=$('chart'),w=svg.clientWidth,h=svg.clientHeight;
  if(!w||!h)return;
  const l=52,r=w-19,top=14,bottom=h-27;
  const data=['a','b'].map(k=>rows.map(row=>row[k][signal][j]));
  const hi=Math.max(...data.flat()),lo=Math.min(...data.flat());
  const pad=Math.max(.0005,(hi-lo)*.08),upper=hi+pad,lower=lo-pad;
  const x=n=>l+(r-l)*n/(L-1),y=v=>top+(bottom-top)*(upper-v)/(upper-lower);
  svg.setAttribute('viewBox','0 0 '+w+' '+h);
  svg.setAttribute('aria-label',joint(j)+' '+$('quantity').selectedOptions[0].text+'，第 '+t+' 帧，训练端 '+fixed(data[0][t])+unit()+'，部署端 '+fixed(data[1][t])+unit());
  const parts=[];
  for(let i=0;i<=4;i++){
    const v=upper-(upper-lower)*i/4;
    parts.push('<path d="M'+l+' '+y(v)+'H'+r+'" stroke="var(--edge)"/>',
      '<text x="'+(l-6)+'" y="'+(y(v)+4)+'" fill="var(--muted)" font-size="12" text-anchor="end">'+fixed(v,signal==='tau'?2:3)+'</text>');
  }
  for(const n of [0,16,32,48,63]){
    parts.push('<text x="'+x(n)+'" y="'+(h-6)+'" fill="var(--muted)" font-size="12" text-anchor="middle">'+n+'</text>');
  }
  parts.push('<text x="4" y="'+(h-6)+'" font-size="12" fill="var(--muted)">帧号</text>');
  parts.push('<path d="M'+x(t)+' '+top+'V'+bottom+'" stroke="var(--muted)" stroke-dasharray="2 3"/>');
  data.forEach((values,k)=>{
    const color=k?'var(--trial)':'var(--blue)';
    parts.push('<path d="'+values.map((v,n)=>(n?'L':'M')+x(n).toFixed(2)+' '+y(v).toFixed(2)).join('')+
      '" fill="none" stroke="'+color+'" stroke-width="2.35" stroke-linejoin="round" stroke-dasharray="'+(k?'6 4':'none')+'"/>',
      '<circle cx="'+x(t)+'" cy="'+y(values[t])+'" r="'+(k?3:5)+'" fill="'+color+'" stroke="var(--paper)"/>');
  });
  svg.innerHTML=parts.join('');
}
function render(){
  const {a,b,errors,first:stage,r}=rows[t],miss=stage!==-1;
  $('frame').value=t;$('prev').disabled=!t;$('next').disabled=t===L-1;
  put('time','帧 '+t+' / 63 · '+(t*20)+' ms');
  $('finding').parentNode.classList.toggle('ok',!miss);
  put('finding',miss?'第 '+t+' 帧 · '+stages[stage][1]+'先偏离':'第 '+t+' 帧 · 各项一致');
  let context='全部 64 帧均在容差内。';
  if(miss){
    const key=stages[stage][0],i=errors[stage].first;
    const pair=(a,b)=>'训练端 '+fixed(a,6)+'　部署端 '+fixed(b,6);
    const prefix=stage===0?'历史位置 '+i+'　训练端读帧 '+a.slots[i]+'，部署端读帧 '+b.slots[i]:stage===1?
      inputLabel(i)+'\n'+pair(a.x[i],b.x[i]):joint(i)+'\n'+pair(a[key][i],b[key][i])+' '+stages[stage][2];
    context=prefix;
    if(!stage&&errors[1].count)context+='\n首个不同输入为 x['+errors[1].first+']。';
  }else if(first>=0)context='这一拍没有暴露错误。第 '+first+' 帧首次出现偏差。';
  put('context',context);
  const precision=signal==='tau'?3:5;
  put('trainValue',fixed(a[signal][j],precision)+unit());
  put('deployValue',fixed(b[signal][j],precision)+unit());
  const boxes=stages.map(([key,label,units],s)=>{
    const box=document.createElement('section'),error=errors[s],bad=error.first>=0;
    if(bad)box.className=s===stage?'bad start':'bad';
    const i=bad?error.first:s===0?4:s===1?310+j:j;
    const texts=[label+' · '+(bad?error.count+' 处':'一致'),s===0?'历史位置 '+i:s===1?inputLabel(i):joint(i)+(units?' '+units:''),
      '训练端 '+(s===0?a.slots[i]:fixed(a[key][i],6)),'部署端 '+(s===0?b.slots[i]:fixed(b[key][i],6))];
    texts.forEach((text,n)=>{
      const el=document.createElement(n?'span':'strong');el.textContent=text;
      if(n>1)el.className='num';
      box.append(el);
    });
    return box;
  });
  $('stages').replaceChildren(...boxes);
  put('worked',joint(j)+' · 从动作算到力矩');
  const channel=mode==='swap'&&[3,9].includes(j)?12-j:j;
  put('inputTrace','原始反馈 q = '+fixed(r.q[j])+' rad，dq = '+fixed(r.dq[j])+' rad/s。历史序列末尾 x['+(310+j)+'] 的相对角来自'+
    '训练端帧 '+a.slots[4]+' 的'+joint(j)+' 和部署端帧 '+b.slots[4]+' 的'+joint(channel)+'，读数分别为 '+fixed(a.x[310+j])+'、'+fixed(b.x[310+j])+'。');
  for(const [label,row,id] of [['训练端',a,'trainCalc'],['部署端',b,'deployCalc']]){
    const test=row===b,k=test&&mode==='remap'&&[3,9].includes(j)?12-j:j;
    const q0=test&&mode==='zero'&&j===3 ? .45 : (j===3||j===9) ? .4 : 0;
    const scale=test&&mode==='scale' ? .5 : .25;
    put(id,label+' · 用动作 ['+k+']\nq* ≈ '+fixed(q0,2)+' + '+fixed(scale,2)+' × ('+fixed(row.action[k])+') = '+fixed(row.target[j])+' rad\nτ ≈ 80 × ('+fixed(row.target[j])+' − ('+fixed(r.q[j])+')) − 3 × ('+fixed(r.dq[j])+') = '+fixed(row.tau[j],3)+' N·m');
  }
  plot();
  if(!timer)updateLink();
}
function stop(){
  clearInterval(timer);timer=null;put('play','慢放');
}
function seek(value){
  stop();t=Math.min(L-1,Math.max(0,value));render();
}
function init(){
  const {peak,reference}=verify();
  put('verification','64 帧参考核验通过。动作最大绝对差分别为 '+reference.toExponential(2)+'（PyTorch 对 ONNX Runtime）和 '+peak.toExponential(2)+'（浏览器复算对 ONNX Runtime）。');
  for(const [key,[title]] of Object.entries(faults))$('fault').add(new Option(title,key));
  for(let i=0;i<N;i++)$('joint').add(new Option(joint(i),i));
  $('fault').value=mode;$('quantity').value=signal;$('joint').value=j;
  $('fault').onchange=e=>{stop();mode=inferMode(e.target.value);load()};
  $('joint').onchange=e=>{stop();j=+e.target.value;render()};
  $('quantity').onchange=e=>{stop();signal=e.target.value;render()};
  $('frame').oninput=e=>seek(+e.target.value);
  $('firstFrame').onclick=()=>seek(first);
  $('prev').onclick=()=>seek(t-1);
  $('next').onclick=()=>seek(t+1);
  $('play').onclick=()=>{
    if(timer){stop();updateLink();return}
    if(t===L-1)t=0;
    put('play','暂停');
    timer=setInterval(()=>{t++;if(t===L-1)stop();render()},150);
    render();
  };
  $('chart').onclick=e=>{
    const rect=$('chart').getBoundingClientRect();
    seek(Math.round((e.clientX-rect.left-52)/(rect.width-71)*(L-1)));
  };
  $('share').onclick=async()=>{
    stop();updateLink();
    try{
      await navigator.clipboard.writeText(experimentUrl());
      put('share','已复制链接');
      clearTimeout(copyTimer);
      copyTimer=setTimeout(()=>put('share','复制实验链接'),2100);
    }catch{
      const box=$('shareText');box.hidden=false;box.value=experimentUrl();box.select();
    }
  };
  $('experiment').hidden=false;$('loadMessage').hidden=true;
  load();
  window.addEventListener('resize',plot);
  window.addEventListener('pagehide',()=>{stop();updateLink()});
}
try{init()}catch(e){
  $('experiment').hidden=true;$('loadMessage').hidden=false;
  put('loadMessage','参考数据未通过检查，已停止回放。请刷新页面或查看 Python 示例。');
  console.error(e);
}
