import {route as syllabus,groups,stages,objectives,lessonAt} from './sm-route.js?v=2';
const titles=syllabus.map(r=>r.title),total=titles.length;
const phase=i=>syllabus[i]?.stage;
const completed=j=>groups[j].every(win);
const enterStage=j=>groups[j].find(i=>!win(i))??groups[j][0];
const svg={
 copy:'M9 9h12v12H9zM5 15H3V3h12v2',
 edit:'M14 5H5a2 2 0 0 0-2 2v12q0 2 2 2h12q2 0 2-2v-8M8 16l1-4L19 2l3 3-10 10-4 1Z',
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
 return artSvg(ps.map((p,i)=>trail(p,completed(i)?'reached':'',13)).join('')+[0,1,2].map(i=>`<g transform="translate(${i===0?193:194} ${i*250+225})"><path d="M0-16 13 0 0 16-13 0Z" stroke="#fff" stroke-width="2.2" fill="#ffb347"/><path d="M0-13 0 0-10 0Z" fill="#ffef95"/><path d="M0 0 10 0 0 13Z" fill="#f18228"/></g>`).join(''),390,1000,'airline','preserveAspectRatio="none"')
}

const $=s=>document.querySelector(s), root=$('#smTrail'), dialog=$('#smPanel'), reader=$('#smReader'), locate=$('#smLocate');
const fields=[
 ['动作 ID、帧率和起止帧','关节名、顺序、零点和方向','角度单位、PD 增益和控制周期'],
 ['Actor 观测分组、维度与历史顺序','Critic 额外输入和回报目标','动作缩放、裁剪和目标角换算','三步 TD 残差、优势与 PPO 概率比','AMP 的正负样本、判别分与风格奖励'],
 ['留出序列的一步与多步预测误差','展开长度、奖励、末端价值','反传梯度与中心差分结果'],
 ['模型版本、测试动作、初态和仿真器','关节 RMSE、根位置误差与首次偏差帧','跌倒、足滑及下一轮修改']
];
const key='b93-supermimic-map-v1';
let state={},saved=true,active=-1, view, task=0, homeScroll, visited=-1;
function read(){
 try{state=JSON.parse(localStorage.getItem(key)||'{}')||{};if(typeof state!=='object'||Array.isArray(state))state={}}catch{state={};saved=false}
}
function write(){try{localStorage.setItem(key,JSON.stringify(state));saved=true}catch{saved=false}}
read();
const num=i=>String(i+1).padStart(2,'0'),win=i=>state['pass'+syllabus[i].key]===true;
const next=()=>titles.findIndex((_,i)=>!win(i)), count=()=>titles.filter((_,i)=>win(i)).length;
const resumeAt=()=>{
 const i=syllabus.findIndex(r=>r.key===state.last);
 return i>=0&&!win(i)?i:next();
};
// Enable project selection when there is another published route.
const projects=[{name:'SuperMimic',href:'#home'}];
const picker=()=>projects.length<2?'':`<button class="switch" data-pick>${I('layers',16)} 切换项目 ${I('down',13)}</button>`;
const paperId='2610.28480';
const paperLinks=`<nav class="paper-links" aria-label="SuperMimic 论文">
 <a href="https://arxiv.org/abs/${paperId}" target="_blank" rel="noopener noreferrer" aria-label="SuperMimic 原论文，前往 arXiv，在新标签页打开" title="arXiv · ${paperId}">原论文${I('ext',14)}</a>
 <a href="read.html?paper=${paperId}" aria-label="SuperMimic 中文精读">${I('book',16)}中文精读</a>
</nav>`;
const heading=`<div class="hrow"><h2>SuperMimic</h2>${paperLinks}</div>`;
const quick=`<div class="start-at" aria-label="直达课程">${[['rl','强化学习'],['actor','PPO'],['amp','AMP'],['5','世界模型'],['7','实训']].map(([id,name])=>`<a href="#sm-${id}" data-lesson="${lessonAt('#sm-'+id)}">${name}</a>`).join('')}</div>`;
const labs=`<div class="sm-studios"><a href="sm-studio.html#flow">${I('play',16)} <strong>训练全景</strong></a><a href="sm-studio.html#graph/b93">${I('brain',16)} 网络图</a><a href="sm-studio.html#projects">${I('edit',16)} 动手练习</a></div>`;
const links=`<div class="shortcuts"><a href="motions.html">${I('motion',16)} 动作库</a><a href="replay.html">${I('play',15)} 策略对比</a><a href="https://github.com/luckyeven/supermimic" target="_blank" rel="noopener noreferrer">${I('code',15)} GitHub</a></div><site-feedback compact></site-feedback>`;
function paint(){
 let n=resumeAt(),k=count(),bar=`<div class="bar"><i style="width:${100*k/total}%"></i></div>`;
 const intro=`<div class="pill">${I('way',16)} 人形机器人强化学习<a class="model-link" href="xuandun.html" title="查看三维模型，调节 31 个关节">${I('box',18)}整机 3D${I('chev',14)}</a></div>`,goal='<p>以左膝控制为例，逐步计算动作、回报与参数梯度，再用 SuperMimic 训练玄盾。</p>';
 root.innerHTML=`<aside class="rail"><div class="railInner">${intro}${heading}${goal}${quick}${labs}
 <div class="metarow">${picker()||`<span>${stages.length} 阶段 · ${total} 课</span>`}<b>自测 ${k} / ${total}</b></div>${bar}
 <div class="rlist">${stages.map((s,i)=>`<button data-jump="${i}" class="${i===phase(n)?'here':''}"><span>${completed(i)?I('check',15):num(i)}</span><b>${s}<small>${objectives[i]}</small></b>${I('chev',15)}</button>`).join('')}</div>
 <button class="smGo" data-lesson="${n<0?0:n}">${n<0?'从第 01 课复习':(k||state.last!=null)?'继续第 '+num(n)+' 课':'从第 01 课开始'}${I('right',18)}</button>${links}</div></aside>
 <div class="map"><div class="mapbody"><div class="mapintro">${intro}${heading}${picker()}${goal}${quick}${labs}
 <div class="progress"><span>${stages.length} 阶段 · ${total} 课</span>${bar}<b>自测 ${k} / ${total}</b></div>
 ${state.last!=null?`<button class="continue" data-lesson="${n<0?0:n}">${I('play',14)} ${n<0?'从第 01 课复习':'继续第 '+num(n)+' 课　'+titles[n]}${I('chev',14)}</button>`:''}${links}</div>
 <div class="skyarea">${clouds()}${airWay()}${balloon()}
 ${stages.map((name,j)=>`<article id="smLand${j}" class="port s${j} ${j%2?'flip':''}">
 <button class="islandShell" aria-label="进入${name}" data-lesson="${enterStage(j)}"><span class="isle isle${j}" aria-hidden="true"></span>
 ${j===phase(n)?'<img class="pilot" src="trailbot.webp" alt="教学机器人">':''}</button>
 <div class="plaque"><div class="over">阶段 <strong>${num(j)}</strong></div><h2>${name}</h2><p class="port-aim">${objectives[j]}</p>
 <div class="smallrows">${groups[j].map(i=>`<button class="entry ${win(i)?'done':i===n?'now':''}" data-lesson="${i}" aria-label="第 ${num(i)} 课 ${titles[i]}${win(i)?'，自测通过':''}" ${i===n?'aria-current="step"':''}><span class="num">${win(i)?I('check',14):num(i)}</span><b>${titles[i]}</b>${I('chev',13)}</button>`).join('')}</div>
 </div></article>`).join('')}</div>
 <a class="end" href="replay.html"><span class="cup">${I('flag',24)}</span><div><small>项目终点 · 自测 ${k} / ${total}</small><h2>进入策略对比</h2></div><span class="end-arrow">${I('right',17)}</span></a>
 <div class="foot">${saved?'自测进度保存在本机':'当前仅在本页保存进度'}</div></div></div>`;
 updateLocate();
}
function jump(i){$('#smLand'+i)?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
function updateLocate(){
 const on=active<0&&!$('#home').hidden&&innerWidth<=820&&scrollY>180&&root.getBoundingClientRect().bottom>140;
 locate.hidden=!on;
 if(on){
  let j=0;while(j<3&&$('#smLand'+(j+1))?.getBoundingClientRect().top<innerHeight*.45)j++;
  if(locate.dataset.j!==String(j)){locate.dataset.j=j;locate.innerHTML=`<b>SuperMimic ${I('locate',14)}</b><small>${num(j)}　${stages[j]}</small>`}
 }
}
locate.onclick=()=>jump(resumeAt()<0?3:phase(resumeAt()));
for(const e of ['scroll','resize','hashchange'])addEventListener(e,updateLocate,{passive:true});
function pop(title,body){
 dialog.innerHTML=`<div class="smtop"><b id="panelTitle">${title}</b><button data-close aria-label="关闭">${I('x',18)}</button></div><div class="smbody">${body}</div>`;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;dialog.querySelector('[data-close]').focus({preventScroll:true});
}
function close(){dialog.close()}
dialog.oncancel=e=>{e.preventDefault();close()};
dialog.onkeydown=e=>e.stopPropagation();
dialog.onclick=e=>{
 if(e.target!==dialog)return;
 const r=dialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
};
function lesson(i){
 if(!titles[i])return;
 if(dialog.open)close();
 if(i===active)return;
 if(active<0){homeScroll=scrollY;visited=i}
 const url=location.pathname+syllabus[i].hash;
 // A lesson change stays in the course. Back always returns to the map or referring list.
 if(active<0)history.pushState({fromMap:true},'',url);
 else history.replaceState(history.state,'',url);
 window.dispatchEvent(new PopStateEvent('popstate'));
}
function map(){
 if(history.state?.fromMap&&history.length>1)history.back();
 else location.hash='home';
}
function notebook(j){
 pop(stages[j]+' · 笔记',`<p>按需记录实验结果，留空不影响自测进度。可在「全部笔记」中导出。</p>${fields[j].map((label,i)=>`<label>${label}<textarea rows="3" maxlength="3000" data-note="n${j}${i}"></textarea></label>`).join('')}<div class="smnav"><button data-close>返回</button><button data-all-notes class="smGo">全部笔记</button></div><p role="status" id="noteStatus"></p>`);
 for(const el of dialog.querySelectorAll('textarea')){
  el.value=state[el.dataset.note]||'';
  el.oninput=()=>{state[el.dataset.note]=el.value;write();$('#noteStatus').textContent=saved?'已保存在本机':'存储不可用，请导出记录'}
 }
}
function summary(){
 pop('SuperMimic · 全部笔记',`<div class="smrows">${stages.map((v,j)=>`<button data-notebook="${j}">${v}<small>${fields[j].some((_,i)=>state['n'+j+i]?.trim?.())?'已记录':'未记录'}</small></button>`).join('')}</div>
 <div class="smnav"><button data-close>返回课程</button><button class="smGo" data-export>导出 Markdown</button></div>`);
}
function saveNotes(){
 let out='# SuperMimic · 教学机器人实验记录\n\n';
 stages.forEach((s,j)=>{
  out+='## '+s+'\n\n'+groups[j].map(i=>'- ['+(win(i)?'x':' ')+'] '+titles[i]+' 自测').join('\n')+'\n\n';
  fields[j].forEach((x,i)=>out+='### '+x+'\n\n'+(state['n'+j+i]||'未填写')+'\n\n')
 });
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/markdown'}));a.download='SuperMimic-实验记录.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function handle(e){
 const t=e.target.closest('[data-lesson],button');if(!t)return;
 const d=t.dataset;
 if('close'in d)close();
 else if('pick'in d)pop('切换项目',`<div class="smrows">${projects.map(({name,href})=>href==='#home'?`<button data-close aria-current="page">${name}${I('check')}</button>`:`<a href="${href}">${name}</a>`).join('')}</div>`);
 else if('jump'in d)jump(+d.jump);
 else if('lesson'in d){
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();lesson(+d.lesson);
 }
 else if('notebook'in d)notebook(+d.notebook);
 else if('allNotes'in d)summary();
 else if('export'in d)saveNotes();
}
root.addEventListener('click',handle);
dialog.addEventListener('click',handle);
let docTitle=document.title;
async function route(){
 const i=lessonAt(location.hash);
 if(i===active)return;
 if(dialog.open)close();
 const old=active,id=++task;
 view?.dispose();view=null;active=i;
 if(i<0){
  document.title=docTitle;reader.replaceChildren();paint();
  if(location.hash==='#home'||!location.hash){
   requestAnimationFrame(()=>{
    if(active>=0)return;
    if(homeScroll!=null&&visited===old)window.scrollTo(0,homeScroll);
    else $('#smLand'+phase(old))?.scrollIntoView({block:'center'});
    root.querySelector('.entry[data-lesson="'+old+'"]')?.focus({preventScroll:true});
    homeScroll=undefined;visited=-1;
   });
  }
  return;
 }
 document.title=titles[i]+' · SuperMimic 第 '+num(i)+' 课 · 人形机器人笔记';
 state.last=syllabus[i].key;write();
 reader.innerHTML='<div class="lesson-pending" role="status">正在载入第 '+num(i)+' 课…</div>';
 window.scrollTo(0,0);
 try{
  const [{openLesson},course,picker]=await Promise.all([
   import('./sm-reader.js?v=29'),import('./sm-course.js?v=28'),
   i===0?import('./sm-motion-picker.js?v=3'):null
  ]);
  if(task!==id)return;
  view=openLesson({reader,dialog,i,row:syllabus[i],course,picker,stages,titles,I,num,lesson,pop,close,map,
   passed:win(i),openNotes:()=>notebook(phase(i)),pass:()=>{
    state['pass'+syllabus[i].key]=true;write();
    return saved;
   }});
 }catch(e){
  if(task===id){
   console.error(e);
   reader.innerHTML='<div class="lesson-pending">课程暂时无法加载。<a href="#home">返回地图</a>　<button>重试</button></div>';
   reader.querySelector('button').onclick=()=>{active=-1;route()};
  }
 }
}
paint();route();
document.addEventListener('study-project',route);
addEventListener('storage',e=>{if((e.key===key||e.key===null)&&!dialog.open){read();if(active===-1)paint()}});
