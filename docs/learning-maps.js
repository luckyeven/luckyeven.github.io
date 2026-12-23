import {learningMaps} from './map-courses.js';

// Only the selected course's explanations and exercises are downloaded.
const chapters={
 ppo:()=>import('./maps/ppo.js?v=1'),amp:()=>import('./maps/amp.js?v=1'),
 sonic:()=>import('./maps/sonic.js?v=1'),twist2:()=>import('./maps/twist2.js?v=1'),
 supervisualmimic:()=>import('./maps/supervisualmimic.js?v=1'),twister:()=>import('./maps/twister.js?v=1')
};
const icons={
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2V5ZM9 3v16m6-14v16',
 book:'M12 6C9 4 6 3.4 2 4.5v14c4-1.1 7-.5 10 1.5 3-2 6-2.6 10-1.5v-14C18 3.4 15 4 12 6Zm0 0v14',
 next:'M4 12h16m-7-7 7 7-7 7',prev:'M20 12H4m7-7-7 7 7 7',ext:'M5 19 19 5M6 5h13v13',
 layers:'M12 3 2 8l10 5 10-5L12 3ZM2 12l10 5 10-5M2 16l10 5 10-5',
 chevron:'m9 5 7 7-7 7',close:'M5 5l14 14M19 5 5 19',check:'m5 12 5 5 9-10'
};
const icon=name=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const num=i=>String(i+1).padStart(2,'0');
const paint=c=>`--sky:${c.color[0]};--tint:${c.color[1]}`;
const total=c=>`${c.units.length} 阶段 · ${c.lessons.length} 课`;
const external='target="_blank" rel="noopener noreferrer"';
const noteLink=c=>c.note?`<a href="${c.note}">${icon('book')}论文笔记</a>`:'';
const paperLink=c=>`<a href="${c.paper}" ${external}>${icon('ext')}原论文</a>`;
const key=c=>c.sm?'b93-supermimic-map-v1':'notes-map-v1:'+c.id;
const memory=new Map();
function progress(c){
 let data=memory.get(c.id)||{};
 if(!memory.has(c.id))try{
   const parsed=JSON.parse(localStorage.getItem(key(c)));
   if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))data=parsed;
 }catch{}
 const passed=l=>data['pass'+l.key]===true;
 const last=c.lessons.find(l=>l.key===data.last);
 const count=c.lessons.filter(passed).length;
 const next=last&&!passed(last)?last:c.lessons.find(l=>!passed(l));
 return {count,next,passed,last,data};
}
function remember(c,l,pass=false){
 const {data}=progress(c);
 data.last=l.key;
 if(pass)data['pass'+l.key]=true;
 try{localStorage.setItem(key(c),JSON.stringify(data));memory.delete(c.id)}
 catch{memory.set(c.id,data)}
}
function tile(c,i,mini=false){
 return `<span class="lm-art lm-art-${i}" aria-hidden="true"><img src="maps/${c.id}${mini?'-mini':''}.webp?v=2" alt="" decoding="async" ${mini&&learningMaps.indexOf(c)>1?'loading="lazy"':''} style="left:${-100*(i%2)}%;top:${-100*Math.floor(i/2)}%"></span>`;
}
function trail(path,viewBox,marks){
 return `<svg class="lm-path" viewBox="${viewBox}" preserveAspectRatio="none" aria-hidden="true">
 <path d="${path}" class="lm-track"/><path d="${path}" class="lm-dots"/>
 ${marks.map(([x,y])=>`<g transform="translate(${x} ${y})"><path d="M0 -10 8 0 0 10-8 0Z" fill="#ffaf31" stroke="white" stroke-width="2"/><path d="M0 -8 -6 0H0Z" fill="#ffdf72"/><path d="M0 8 6 0H0Z" fill="#e7892d"/></g>`).join('')}</svg>`;
}
const preview=trail('M70 108 C138 108 134 65 210 65 S285 108 350 108 S430 65 490 65','0 0 560 170',[[141,87],[280,86],[420,86]]);
function card(c){
 const {count,last}=progress(c);
 const draft=!c.sm;
 const action=draft?'预览课程':(count===c.lessons.length?'复习':last||count?'继续':'进入')+'学习地图';
 const advice=draft?`<span class="lm-advice">建议只看${paperLink(c)}${c.note?'和'+noteLink(c):''}</span>`:'';
 return `<article class="lm-card${draft?' lm-draft':''}" data-topic="${c.tag}" style="${paint(c)}">
 <div class="lm-sky">${preview}${c.units.map(u=>tile(c,u.stage,true)).join('')}
 ${draft?'<span class="lm-watermark">课程未完成</span>':''}</div>
 <div class="lm-copy">
 <div class="lm-line"><h2>${c.name}</h2><span>${icon('map')}${count?`自测 ${count} / ${c.lessons.length}`:total(c)}</span></div>
 <p>${c.subtitle}</p>
 <div class="lm-cta">${advice}<a class="lm-primary" href="${c.hash}" aria-label="${draft?'预览':'进入'} ${c.name} 学习地图">${action}${icon('next')}</a>
 ${draft?'':noteLink(c)||paperLink(c)}</div></div></article>`;
}
function bar(c){
 const at=learningMaps.indexOf(c),n=learningMaps.length;
 const arrow=(dir,i)=>{
   const to=learningMaps[(at+i+n)%n];
   return `<a href="${to.hash}" aria-label="切换到 ${to.name}" title="${to.name}">${icon(dir)}</a>`;
 };
 return `<div class="lm-bar"><a href="#maps">${icon('prev')}全部地图</a><span>/</span><strong>${c.name}</strong>
 <label>${icon('layers')}<span>切换地图</span><select aria-label="切换学习地图">${learningMaps.map(m=>`<option value="${m.hash}" ${c===m?'selected':''}>${m.name}</option>`).join('')}</select></label>
 ${arrow('prev',-1)}${arrow('next',1)}</div>`;
}
function stage(c,u){
 const i=u.stage;
 const path=i%2?'M150 0 C150 188 450 128 450 316':'M450 0 C450 188 150 128 150 316';
 return `<article class="lm-stage" id="lm-stage-${i}">
 ${i?trail(path,'0 0 600 316',[[300,158]]):''}
 ${tile(c,i)}<div class="lm-board"><b>阶段 ${num(i)}</b><h2>${u.title}</h2><p>${u.goal}</p>
 ${u.items.map(l=>`<a href="${l.hash}" data-step="${l.index}"><span>${num(l.index)}</span>${l.title}${icon('chevron')}</a>`).join('')}</div></article>`;
}
function detail(c){
 return `${bar(c)}<div class="lm-layout" style="${paint(c)}">
 <aside class="lm-info"><b>${icon('map')}${c.type}</b><h1>${c.name}</h1><p>${c.small}</p>
 <div class="lm-papers">${paperLink(c)}${noteLink(c)}</div>
 <div class="lm-score"><span>${total(c)}</span><strong></strong></div>
 <progress max="${c.lessons.length}" value="0" aria-label="自测进度"></progress>
 <div class="lm-jumps">${c.units.map(({items,stage,title})=>`<button data-jump-to="${stage}"><span>${num(stage)}</span><b>${title}<small>第 ${num(items[0].index)} – ${num(items.at(-1).index)} 课</small></b>${icon('chevron')}</button>`).join('')}</div>
 <a class="lm-primary" data-start></a>
 </aside><div class="lm-world">${c.units.map(u=>stage(c,u)).join('')}</div></div>`;
}
function sync(root,c){
 const {passed,count,next,last}=progress(c);
 root.querySelector('.lm-score strong').textContent=`自测 ${count} / ${c.lessons.length}`;
 root.querySelector('progress').value=count;
 const start=root.querySelector('[data-start]');
 start.href=(next||c.lessons[0]).hash;
 start.innerHTML=(!next?'从第 01 课复习':count||last?`继续第 ${num(next.index)} 课`:'从第 01 课开始')+icon('next');
 for(const l of c.lessons){
   const a=root.querySelector(`[data-step="${l.index}"]`);
   a.setAttribute('aria-current',l===next?'step':'false');
   a.classList.toggle('lm-done',passed(l));
   a.setAttribute('aria-label',`第 ${num(l.index)} 课 ${l.title}${passed(l)?'，自测通过':''}`);
   a.firstElementChild.innerHTML=passed(l)?icon('check'):num(l.index);
 }
 for(const u of c.units){
   const jump=root.querySelector(`[data-jump-to="${u.stage}"]`);
   jump.setAttribute('aria-current',next?.stage===u.stage?'step':'false');
   jump.firstElementChild.innerHTML=u.items.every(passed)?icon('check'):num(u.stage);
 }
}

function extra(l){
 const url=l.resource,externalLink=url.startsWith('https:');
 const title=url.includes('arxiv.org')?'阅读原论文':url.includes('github.com')?'查看源码':
   url.startsWith('#sm-')?'对照 SuperMimic 课程':url.startsWith('sm-studio')?'打开配套实验与代码':'阅读配套笔记';
 return `<a href="${url}" ${externalLink?'target="_blank" rel="noopener noreferrer"':''}>${title} ${icon(externalLink?'ext':'next')}</a>`;
}
const esc=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function installMaps(go){
 const hub=document.getElementById('maps'),grid=document.getElementById('lmGrid');
 const root=document.getElementById('mapRoute'),sm=document.getElementById('smMapsBar');
 const dialog=document.getElementById('lmLesson');
 const filters=[...hub.querySelectorAll('[data-filter]')];
 let topic='全部',active,reading,loadId=0;
 function applyFilter(){
   for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.filter===topic));
   for(const row of grid.children)row.hidden=topic!=='全部'&&row.dataset.topic!==topic;
 }
 for(const b of filters)b.onclick=()=>{topic=b.dataset.filter;applyFilter()};
 function home(){
   grid.innerHTML=learningMaps.map(card).join('');
   applyFilter();
 }
 function switchMap(e){
   if(e.target.matches('.lm-bar select'))go(e.target.value);
 }
 sm.innerHTML=bar(learningMaps[0]);
 sm.onchange=root.onchange=switchMap;
 root.onclick=e=>{
   const jump=e.target.closest('[data-jump-to]');
   if(jump){
     const stage=root.querySelector('#lm-stage-'+jump.dataset.jumpTo);
     stage.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
     stage.querySelector('a').focus({preventScroll:true});
   }
   const a=e.target.closest('[data-start],[data-step]');
   if(a&&!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey){
     e.preventDefault();go(a.hash,'',{state:{learningMap:active.hash}});
   }
 };
 function leave(){
   if(!reading)return;
   if(history.state?.learningMap===active.hash)history.back();
   else go(active.hash,'',{replace:true});
 }
 dialog.oncancel=e=>{e.preventDefault();leave()};
 dialog.onkeydown=e=>e.stopPropagation();
 dialog.onclick=e=>{
   if(e.target.closest('[data-dismiss]'))leave();
   else if(e.target===dialog){
     const rect=dialog.getBoundingClientRect();
     if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)leave();
   }
   const nav=e.target.closest('[data-page]');
   if(nav)go(nav.dataset.page,'',{replace:true,state:history.state});
 };
 async function show(c,l){
   const id=++loadId;
   dialog.style.cssText=paint(c);
   dialog.innerHTML=`<div class="lm-top"><b>${c.name} · 第 ${num(l.index)} 课</b>
    <button data-dismiss aria-label="返回学习地图">${icon('close')}</button></div>
    <div class="lm-body"><h2 id="lmHeading">${l.title}</h2><p class="lm-task">${l.task}</p>
    <div class="lm-text" aria-busy="true">正在载入课文…</div></div>`;
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=0;dialog.querySelector('[data-dismiss]').focus({preventScroll:true});
   const text=dialog.querySelector('.lm-text');
   let row;
   try{
     const mod=await chapters[c.id]();
     if(id!==loadId)return;
     row=mod.default[l.index];
   }catch{
     if(id!==loadId)return;
     text.removeAttribute('aria-busy');
     text.innerHTML=`<p>课文加载失败。请检查网络连接，或下载最新离线包。</p><button>重新载入</button> ${extra(l)}`;
     text.querySelector('button').onclick=()=>location.reload();
     return;
   }
   remember(c,l);sync(root,c);
   const [content,example,prompt,choices,answer,reason]=row;
   const next=c.lessons[l.index+1],previous=c.lessons[l.index-1];
   text.innerHTML=`<p>${esc(content)}</p>
    <div class="lm-example"><b>例子</b><p>${esc(example)}</p>${extra(l)}</div>
    <div class="lm-quiz" role="group" aria-labelledby="lmPrompt">
    <b>课后自测</b><h3 id="lmPrompt">${esc(prompt)}</h3>
    ${choices.map((choice,i)=>`<button data-option="${i}"><span>${'ABC'[i]}</span>${esc(choice)}</button>`).join('')}
    <div class="lm-reply" role="status"></div></div>
    <div class="lm-bottom">${previous?`<button data-page="${previous.hash}">${icon('prev')}上一课</button>`:''}
    ${next?`<button class="lm-primary" data-page="${next.hash}">下一课${icon('next')}</button>`:`<button class="lm-primary" data-dismiss>返回学习地图</button>`}</div>`;
   text.removeAttribute('aria-busy');
   const options=[...text.querySelectorAll('[data-option]')];
   const reply=text.querySelector('.lm-reply');
   options.forEach((button,i)=>button.onclick=()=>{
     const ok=i===answer;
     options.forEach(b=>b.removeAttribute('data-correct'));
     button.dataset.correct=String(ok);
     if(ok){remember(c,l,true);sync(root,c)}
     reply.dataset.correct=String(ok);
     reply.textContent=ok?'回答正确。'+reason+(memory.has(c.id)?' 当前进度仅在本页有效。':''):'再试一次。'+reason;
     reply.scrollIntoView({block:'nearest'});
   });
 }
 function refresh(){
   if(!hub.hidden)home();
   if(!root.hidden&&active)sync(root,active);
 }
 addEventListener('storage',e=>{if(!e.key||learningMaps.some(c=>key(c)===e.key))refresh()});
 addEventListener('pageshow',e=>{if(e.persisted)refresh()});
 return (tab,match)=>{
   const c=match?.course,l=match?.lesson;
   const same=tab==='mapRoute'&&active===c;
   const old=reading;
   if(!l||l!==old){
     loadId++;
     if(!l&&dialog.open)dialog.close();
   }
   active=tab==='mapRoute'?c:undefined;
   reading=l;
   if(tab==='maps')home();
   if(tab==='home')sm.querySelector('select').value='#home';
   if(active){
     if(!same)root.innerHTML=detail(c);
     root.querySelector('select').value=c.hash;
     sync(root,c);
     if(l&&old!==l)show(c,l);
     if(!l&&old&&same){
       const dest=root.querySelector(`[data-step="${old.index}"]`);
       dest.focus({preventScroll:true});
       dest.scrollIntoView({block:'nearest'});
     }
   }
   if(tab!=='smReader'){
     const title=active?`${l?l.title+' · ':''}${c.name} 学习地图`:tab==='home'?'SuperMimic 学习地图':'学习地图与交互实验';
     document.title=title+' · 人形机器人笔记';
   }
   return same;
 };
}
