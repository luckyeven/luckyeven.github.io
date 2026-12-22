const svg={
 right:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6 6-6-6 6-6',chev:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',ext:'M6 18 18 6M6 6h12v12',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',menu:'M3 6h18M3 12h18M3 18h18',x:'m6 6 12 12M18 6 6 18',check:'m4 12 5 5L20 6',circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-13 0 3 3 5-6',
 play:'M7 4.5 20 12 7 19.5Z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',reset:'M4 10a8.2 8.2 0 1 1 1 7M4 4v6h6',
 steps:'M5 8a2 2 0 1 0 0-4 2 2 0 1 0 0 4Zm14 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7 6h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10',
 motion:'M3 12h4l3-9 4 18 3-9h4',book:'M4 5q5-2 8 1 3-3 8-1v14q-4-2-8 0-4-2-8 0ZM12 6v13',box:'m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
 brain:'M12 2 3 7l9 5 9-5ZM3 12l9 5 9-5M3 17l9 5 9-5',target:'M12 21a9 9 0 1 1 9-9M12 17a5 5 0 1 1 0-10m0 5 8-8m-4-1v5h5',
 flag:'M5 21V4q4.5-3 9 0T21 4v10q-3.5 3-8 0T5 14',code:'m8 7-5 5 5 5M16 7l5 5-5 5M14 3l-4 18',grid:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',eye:'M2 12Q12-4 22 12 12 28 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 lab:'M8 3h8m-6 0v7L4 20q-.5 1 1 1h14q1.5 0 1-1l-6-10V3M8 14h8',wave:'M4 12v1m4-6v10m4-14v18m4-15v12m4-8v4',
 chart:'m3 3 0 17 18 0M6 15l5-6 4 3 6-7',stop:'M5 5v14m14-14v14m-11-7 8-6v12Z',skip:'M19 5v14M5 5l9 7-9 7Z',prev:'M5 5v14M19 5l-9 7 9 7Z',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.3',
 archive:'M3 5h18v4H3zm2 4v11h14V9m-9 4h4',clock:'M12 21a9 9 0 1 1 0-18 9 9 0 1 1 0 18ZM12 7v5l4 2'
};
function I(n,w=18){return `<svg viewBox="0 0 24 24" aria-hidden="true" width="${w}" height="${w}" fill="${['play','pause','skip','prev'].includes(n)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${svg[n]}"/></svg>`}
Object.assign(svg,{
  locate:'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  way:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
  spark:'M10 3Q9 12 2 12q7 0 8 9 1-9 8-9-7 0-8-9Zm9-1v6m-3-3h6',
  swap:'M4 8h15l-4-4m5 12H5l4 4',layers:'M12 2 2 7l10 5 10-5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  turn:'M6 3v10q0 4 4 4h10m-5-5 5 5-5 5',
  arrow:'M12 3v17m-6-6 6 6 6-6', compass:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',
  medal:'M5 4h14v4q0 8-7 8T5 8ZM5 6H2q0 6 5 6m12-6h3q0 6-5 6m-7 4v3l-3 2h10l-3-2v-3'
})
function artSvg(content,w,h,name='',params=''){return `<svg class="${name}" aria-hidden="true" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" ${params}>${content}</svg>`}
function clouds(){
 let cloud=`<defs><linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#ffffff" stop-opacity=".14"/></linearGradient><g id="cot"><path fill="url(#haze)" d="M1 55Q5 36 26 38Q26 17 50 20C68 -15 105 1 107 30Q130 23 136 40Q155 40 159 55Z"/></g><g id="kite"><path fill="#fff" d="M0 9Q14 2 23 9Q28 0 45 2Q29 3 24 13Q12 6 0 9Z"/></g></defs>`;
 let item=[[270,-2,.99],[-32,69,.73],[315,175,1.18],[-56,289,1.4],[300,402,.87],[14,481,.68],[300,559,1.2],[-78,679,1.1],[277,777,.71],[-14,908,1.1],[337,969,.7],[96,986,.47]];
 return artSvg(cloud+item.map(([x,y,z])=>`<use href="#cot" transform="translate(${x} ${y}) scale(${z})" opacity=".86"/>`).join('')+[[19,51,.67],[49,44,.4],[321,275,.64],[345,260,.42],[35,498,.47],[52,488,.4],[324,765,.59],[316,758,.35]].map(([x,y,z])=>`<use href="#kite" transform="translate(${x} ${y}) scale(${z})"/>`).join(''),390,1010,'cloudsheet','preserveAspectRatio="none"')
}
function balloon(){return artSvg(`<defs><linearGradient id="bln" x2=".3" y2="1"><stop stop-color="#fff5b9"/><stop offset=".3" stop-color="#ffac65"/><stop offset="1" stop-color="#f27d48"/></linearGradient></defs><g transform="rotate(8 25 33)"><path fill="url(#bln)" d="M25 1C-1 1-6 25 19 46H31C56 25 51 1 25 1Z"/><path fill="#fffbe9" d="M24 1C7 10 16 31 23 46H19C0 20 10 5 24 1M27 1C39 11 37 30 28 46H32C51 20 39 3 27 1Z"/><path stroke="#926853" d="M20 46l2 6m8-6-2 6"/><path fill="#956445" d="M20 52h10l-1 6h-8z"/></g>`,50,61,'balloon')}
function trail(path,name='',width=12){return `<g class="${name}" stroke-linecap="round" fill="none" stroke-linejoin="round"><path d="${path}" class="outline" stroke-width="${width}"/><path d="${path}" class="dash" stroke-width="3.3" stroke-dasharray="5 8"/></g>`}
function airWay(){
 const ps=['M91 101 C39 243 297 194 298 352','M298 352 C332 493 80 449 89 602','M89 602 C49 740 293 703 298 852','M298 852 Q319 995 195 988'];
 return artSvg(ps.map((p,i)=>trail(p,win(i*2)&&win(i*2+1)?'reached':'',13)).join('')+[0,1,2].map(i=>`<g transform="translate(${i===0?193:194} ${i*250+225})"><path d="M0-16 13 0 0 16-13 0Z" stroke="#fff" stroke-width="2.2" fill="#ffb347"/><path d="M0-13 0 0-10 0Z" fill="#ffef95"/><path d="M0 0 10 0 0 13Z" fill="#f18228"/></g>`).join(''),390,1000,'airline','preserveAspectRatio="none"')
}

const $=s=>document.querySelector(s), root=$('#smTrail'), dialog=$('#smReader'), locate=$('#smLocate');
const stages=['准备参考动作','强化学习基础','可微世界模型','训练与验收'];
const names=['动作起点','策略工坊','世界模型站','测试终点'];
const titles=['选动作，验帧率','关节映射与 PD','观测与奖励','Actor、Critic 与 PPO','学习动力学','想象轨迹与 BPTT','训练与选权重','Sim2Sim 验收'];
const awards=['关节映射表','策略输入输出表','梯度对照记录','跨仿真报告'];
const fields=[
 ['动作 ID、帧率和起止帧','关节名、顺序、零点和方向','角度单位、PD 增益和控制周期'],
 ['Actor 观测分组、维度与历史顺序','Critic 额外输入和回报目标','动作缩放、裁剪和目标角换算'],
 ['留出序列的一步与多步预测误差','展开长度、奖励、末端价值','反传梯度与中心差分结果'],
 ['模型版本、测试动作、初态和仿真器','关节 RMSE、根位置误差与首次偏差帧','跌倒、足滑及下一轮修改']
];
const key='b93-supermimic-map-v1';
let state={},saved=true,course,tex,active=-1;
function read(){
 try{state=JSON.parse(localStorage.getItem(key)||'{}')||{};if(typeof state!=='object'||Array.isArray(state))state={}}catch{state={};saved=false}
}
function write(){try{localStorage.setItem(key,JSON.stringify(state));saved=true}catch{saved=false}}
read();
const num=i=>String(i+1).padStart(2,'0'),win=i=>state['pass'+i]===true;
const next=()=>titles.findIndex((_,i)=>!win(i)), count=()=>titles.filter((_,i)=>win(i)).length;
const picker=()=>`<button class="switch" data-pick>${I('layers',16)} 切换项目 ${I('down',13)}</button>`;
const links=`<div class="shortcuts"><a href="motions.html">${I('motion',16)} 动作库</a><a href="replay.html">${I('play',15)} 策略对比</a><a href="#smMore">${I('box',15)} B93 选课</a></div>`;
function paint(){
 let n=next(),k=count(),bar=`<div class="bar"><i style="width:${k*12.5}%"></i></div>`;
 const intro=`<div class="pill">${I('way',16)} 项目学习地图</div>`,goal='<p>从选动作到训练 B93，再用自己的权重做 Sim2Sim 对比。</p>';
 root.innerHTML=`<aside class="rail"><div class="railInner">${intro}<h2 class="pcpick">SuperMimic</h2>${goal}
 <div class="metarow">${picker()}<b>自测　${k} / 8</b></div>${bar}
 <div class="rlist">${stages.map((s,i)=>`<button data-jump="${i}" class="${i===n>>1?'here':''}"><span>${win(i*2)&&win(i*2+1)?I('check',15):num(i)}</span>${s}${I('chev',15)}</button>`).join('')}</div>
 <button class="smGo" data-lesson="${n}">${k===8?'查看学习记录':k?'继续第 '+num(n)+' 课':'从第 01 课开始'}${I('right',18)}</button>${links}</div></aside>
 <div class="map"><div class="mapbody"><div class="mapintro">${intro}<div class="hrow"><h2>SuperMimic</h2>${picker()}</div>${goal}
 <div class="progress"><span>${k?'自测进度':'4 阶段 · 8 课'}</span>${bar}<b>${k} / 8</b></div>${links}</div>
 <div class="skyarea">${clouds()}${airWay()}${balloon()}
 ${names.map((name,j)=>`<article id="smLand${j}" class="port s${j} ${j%2?'flip':''}">
 <button class="islandShell" aria-label="进入${name}" data-lesson="${j*2+(win(2*j)&&!win(2*j+1)?1:0)}"><span class="isle isle${j}" aria-hidden="true"></span>
 ${j===n>>1?'<img class="pilot" src="trailbot.webp" alt="B93">':''}</button>
 <div class="plaque"><div class="over"><strong>${num(j)}</strong> ${stages[j]}</div><h2>${name}</h2>
 <div class="smallrows">${[j*2,j*2+1].map(i=>`<button class="entry ${win(i)?'done':i===n?'now':''}" data-lesson="${i}" aria-label="第 ${num(i)} 课 ${titles[i]}${win(i)?'，自测通过':''}" ${i===n?'aria-current="step"':''}><span class="num">${win(i)?I('check',14):num(i)}</span><b>${titles[i]}</b>${I('chev',13)}</button>`).join('')}</div>
 <button class="prize" data-award="${j}">${I('medal',15)} ${awards[j]}${I('chev',12)}</button></div></article>`).join('')}</div>
 <div class="end" data-lesson="-1"><span class="cup">${I('medal',26)}</span><div><small>项目终点 · 自测 ${k} / 8</small><h2>完成 Sim2Sim 对照报告</h2></div><button aria-label="查看项目记录" data-lesson="-1">${I('right',17)}</button></div>
 <div class="foot"><span>${saved?'自测与实验笔记保存在本机':'当前仅在本页保存进度'}</span><a href="replay.html">对比权重 ${I('ext',12)}</a></div></div></div>`;
 updateLocate();
}
function jump(i){$('#smLand'+i)?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
function updateLocate(){
 const on=!$('#home').hidden&&innerWidth<=820&&scrollY>180&&root.getBoundingClientRect().bottom>140;
 locate.hidden=!on;
 if(on){
  let j=0;while(j<3&&$('#smLand'+(j+1))?.getBoundingClientRect().top<innerHeight*.45)j++;
  if(locate.dataset.j!==String(j)){locate.dataset.j=j;locate.innerHTML=`<b>SuperMimic ${I('locate',14)}</b><small>${num(j)}　${stages[j]}</small>`}
 }
}
locate.onclick=()=>jump(next()<0?3:next()>>1);
for(const e of ['scroll','resize','hashchange'])addEventListener(e,updateLocate,{passive:true});
function pop(title,body,wide=false){
 if(!dialog.open){dialog.showModal()}
 dialog.classList.toggle('wide',wide);
 dialog.innerHTML=`<div class="smtop"><b id="smTopic">${title}</b><button data-close aria-label="关闭">${I('x',18)}</button></div><div class="smbody">${body}</div>`;
 dialog.scrollTop=0;dialog.querySelector('[data-close]').focus({preventScroll:true});
}
function close(){
 const i=active;active=-1;dialog.close();paint();
 if(/^#sm-[1-8]$/.test(location.hash))history.replaceState(null,'',location.pathname+location.search+'#home');
 const current=win(i)&&next()>=0?next():i;
 const target=i>=0?root.querySelector('.entry[data-lesson="'+current+'"]'):
  root.querySelector(innerWidth<=820?'.mapintro [data-pick]':'.rail [data-pick]');
 target?.focus({preventScroll:true});
 if(i>=0)jump(current>>1);
}
dialog.oncancel=e=>{e.preventDefault();close()};
dialog.onkeydown=e=>e.stopPropagation();
function formulas(){
 return tex??=new Promise(resolve=>{
  if(window.katex)return resolve();
  const l=document.createElement('link'),s=document.createElement('script');
  l.rel='stylesheet';l.href='vendor/katex/katex.min.css';s.src='vendor/katex/katex.min.js';s.onload=s.onerror=resolve;
  document.head.append(l,s);
 })
}
async function lesson(i){
 if(i===-1)return summary();
 if(!titles[i])return;
 const wasOpen=dialog.open;
 active=i;
 history.replaceState(null,'',location.pathname+location.search+'#sm-'+(i+1));
 const title=`第 ${num(i)} 课　·　${stages[i>>1]}`;
 if(!course||!wasOpen)pop(title,'<p>正在打开课程…</p>');
 try{course??=await import('./sm-course.js?v=5')}catch{pop(title,'<p>课程载入失败，请检查网络后刷新。</p><a href="">重新载入</a>');return}
 if(i!==active||!dialog.open)return;
 const m=course.lessons[i];
 pop(title,`<h2>${m.title}</h2><p class="lead">${m.summary}</p>
 <section class="prose">${m.html}</section>
 <section class="quiz"><small>随堂自测</small><h3>${m.question}</h3>
 ${m.options.map((o,j)=>`<button data-answer="${j}"><strong>${'ABCD'[j]}</strong>${o}</button>`).join('')}
 <p role="status" id="smFeedback">${win(i)?'已通过。'+m.why:''}</p></section>
 <div class="smnav"><button data-award="${i>>1}">${I('medal',15)}${awards[i>>1]}</button>
 <button class="smGo" data-lesson="${i===7?-1:i+1}">${i===7?'查看记录':'下一课'} ${I('right',16)}</button></div>`,true);
 const content=dialog.querySelector('.prose');
 content.querySelectorAll('a[href]').forEach(a=>{if(!a.getAttribute('href').startsWith('#')){a.target='_blank';a.rel='noopener noreferrer'}});
 course.mountLesson?.(content,i);
 if(content.querySelector('[data-tex]')){
  content.querySelectorAll('[data-tex]').forEach(el=>el.textContent=el.dataset.tex);
  await formulas();
  if(window.katex)content.querySelectorAll('[data-tex]').forEach(el=>{
   const displayMode=el.parentElement.childNodes.length===1;
   if(!displayMode)el.classList.add('inline');
   katex.render(el.dataset.tex,el,{throwOnError:false,displayMode});
  });
 }
}
function notebook(j){
 pop(awards[j],`<p>记录自己的实验结果。写入本机后可在终点导出。</p>${fields[j].map((label,i)=>`<label>${label}<textarea rows="3" maxlength="3000" data-note="n${j}${i}"></textarea></label>`).join('')}<div class="smnav"><button ${active>=0?'data-lesson="'+active+'"':'data-close'}>返回</button><button data-lesson="-1" class="smGo">全部记录</button></div><p role="status" id="noteStatus"></p>`);
 for(const el of dialog.querySelectorAll('textarea')){
  el.value=state[el.dataset.note]||'';
  el.oninput=()=>{state[el.dataset.note]=el.value;write();$('#noteStatus').textContent=saved?'已保存在本机':'存储不可用，请导出记录'}
 }
}
function summary(){
 pop('SuperMimic · 项目记录',`<h2>已通过 ${count()} / 8 节自测</h2><p>通过自测只记录理解进度。把实际训练和跨仿真的数据填入下表，再导出实验报告。</p><div class="smrows">${awards.map((v,j)=>`<button data-award="${j}">${v}<small>${fields[j].filter((_,i)=>state['n'+j+i]?.trim?.()).length} / 3 已填写</small></button>`).join('')}</div>
 <div class="smnav"><a href="replay.html">去做策略对比 ↗</a><button class="smGo" data-export>导出 Markdown</button></div>`);
}
function saveNotes(){
 let out='# SuperMimic · B93 实验记录\n\n';
 stages.forEach((s,j)=>{
  out+='## '+s+'\n\n'+[2*j,2*j+1].map(i=>'- ['+(win(i)?'x':' ')+'] '+titles[i]+' 自测').join('\n')+'\n\n';
  fields[j].forEach((x,i)=>out+='### '+x+'\n\n'+(state['n'+j+i]||'未填写')+'\n\n')
 });
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/markdown'}));a.download='SuperMimic-B93.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function handle(e){
 const t=e.target.closest('[data-lesson],button');if(!t)return;
 const d=t.dataset;
 if('close'in d)close();
 else if('pick'in d)pop('切换项目',`<div class="smrows"><button data-close><span>SuperMimic<small>动作跟踪 · 4 阶段 8 课</small></span>${I('circle',20)}</button></div><p>当前开放这一条路线。后续训练框架将在这里独立选择、分别保存学习进度。</p>`);
 else if('jump'in d)jump(+d.jump);
 else if('lesson'in d)lesson(+d.lesson);
 else if('award'in d)notebook(+d.award);
 else if('export'in d)saveNotes();
 else if('answer'in d){
  const m=course.lessons[active],yes=+d.answer===m.correct;
  dialog.querySelectorAll('[data-answer]').forEach(b=>b.className='');
  t.className=yes?'pass':'miss';
  if(yes){state['pass'+active]=true;write();paint()}
  $('#smFeedback').textContent=(yes?'正确。':'再想一步。')+m.why+(!saved?' 当前进度仅在本页有效。':'');
 }
}
root.addEventListener('click',handle);
dialog.addEventListener('click',handle);
function route(){
 const m=location.hash.match(/^#sm-([1-8])$/);
 if(m)lesson(+m[1]-1);else if(dialog.open){active=-1;dialog.close();paint()}
}
paint();route();addEventListener('hashchange',route);
addEventListener('storage',e=>{if((e.key===key||e.key===null)&&!dialog.open){read();paint()}});
