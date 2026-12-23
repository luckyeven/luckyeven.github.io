import {installDepth} from './sm-depth.js?v=674200';
import {mountVisual} from './sm-visual.js?v=674200';
let math;
function formulas(){
 if(window.katex)return Promise.resolve();
 return math??=new Promise(resolve=>{
  const css=document.createElement('link'),script=document.createElement('script');
  css.rel='stylesheet';css.href='vendor/katex/katex.min.css';
  script.src='vendor/katex/katex.min.js';
  script.onload=resolve;script.onerror=()=>{math=null;resolve()};
  document.head.append(css,script);
 });
}
function codeTools(section,I){
 for(const pre of section.querySelectorAll('pre')){
  const code=pre.textContent.trimEnd(),box=document.createElement('div'),head=document.createElement('div');
  const label=document.createElement('span'),copy=document.createElement('button');
  box.className='command';head.className='command-head';
  label.textContent=pre.dataset.lang||(/^(?:from |import |def |print\(|>>> )/m.test(code)?'Python':/^(?:git |cd |uv |bash |nvidia-smi|python |which |ls |cat |pwd|find |tail |grep |source |\.\/)/m.test(code)?'终端':/B93\.ps1/.test(code)?'PowerShell':'示例');
  const buttonText=I('copy',15)+' 复制';
  copy.innerHTML=buttonText;copy.type='button';
  copy.onclick=async()=>{
   try{
    await navigator.clipboard.writeText(pre.textContent.trimEnd());
    copy.innerHTML=I('check',15)+' 已复制';
   }catch{
    const range=document.createRange(),selection=getSelection();
    range.selectNodeContents(pre);selection.removeAllRanges();selection.addRange(range);
    copy.textContent='已选中，长按复制';
   }
   setTimeout(()=>copy.innerHTML=buttonText,2000);
  };
  pre.before(box);head.append(label,copy);box.append(head,pre);
 }
}
function typeset(prose){
 const nodes=prose.querySelectorAll('[data-tex]');
 if(!nodes.length)return;
 nodes.forEach(el=>{
  el.textContent=el.dataset.tex;
  const parent=el.parentNode;
  el.classList.toggle('display',parent.children.length===1&&parent.textContent.trim()===el.dataset.tex.trim());
 });
 formulas().then(()=>{
  if(!window.katex||!prose.isConnected)return;
  nodes.forEach(el=>window.katex.render(el.dataset.tex,el,{displayMode:el.classList.contains('display'),throwOnError:false}));
 });
}
function readPref(name){
 try{return localStorage.getItem('sm-reading-'+name)}catch{return null}
}
function writePref(name,value){
 try{localStorage.setItem('sm-reading-'+name,String(value))}catch{}
}

export function openLesson({reader,dialog,i,row,course,picker:motionPicker,stages,titles,I,num,lesson,pop,close,map,passed,openNotes,pass}){
 const m=course.lessons[i],stage=row.stage,legacy=row.key,last=i===titles.length-1,select=s=>reader.querySelector(s);
 const key=(legacy===6?'at-v4-':legacy===0?'at-v3-':[3,4,5].includes(legacy)?'at-v5-':'at-v2-')+legacy,previous=Number(readPref(key));
 const icon=(n,size=18)=>I(n,size),theme=document.querySelector('.header .theme-toggle');
 const stop=new AbortController(),listen={signal:stop.signal};
 const lessonTitle='第 '+num(i)+' 课';
 reader.innerHTML=`
 <div class="lesson-top">
  <div class="lesson-bar">
   <button class="lesson-back" data-back aria-label="返回项目地图">${icon('back')}<span>项目地图</span></button>
   <button class="lesson-pick" data-select aria-label="切换课程，当前${lessonTitle}"><span>SuperMimic</span> ${lessonTitle} <i>/ ${titles.length}</i> ${icon('down',15)}</button>
   <div class="lesson-actions">
    <button data-font aria-label="调整正文字号" title="调整正文字号">文<span>字</span></button>
    <button data-theme-switch aria-label="切换主题">${theme.innerHTML}</button>
    <button data-note-open>${icon('edit',17)}<span>记笔记</span></button>
   </div>
  </div>
  <div class="read-meter"><i></i></div>
 </div>
 <div class="lesson-layout">
  <aside class="lesson-rail" aria-label="课内导航">
   <button class="course-name" data-select>${icon('layers',17)} SuperMimic ${icon('down',14)}</button>
   <b>${lessonTitle}　${m.title}</b>
   <nav class="chapter-list" aria-label="本课目录"></nav>
   <div class="lesson-arrows">
    <button data-previous ${i===0?'disabled':''}>${icon('back',16)}上一课</button>
    <button data-next>${last?'返回地图':'下一课'}${icon('right',16)}</button>
   </div>
  </aside>
  <article class="lesson-page${legacy===6?' sm-training':''}">
   <div class="lesson-hero stage${stage}">
    <div class="lesson-heading"><span class="lesson-phase">${icon('way',16)} 阶段 ${num(stage)}　${stages[stage]}</span>
    <h1 id="smTopic" tabindex="-1">${m.title}</h1></div>
    ${legacy===6?'':'<div aria-hidden="true" class="lesson-isle"></div>'}
    <p class="lead">${m.summary}</p>
    ${i===0?'<div class="motion-shortcuts"><button data-go-fields>读动作数据 ↓</button><button data-go-gmr>选修 · 动作重定向 ↓</button></div>':''}
    ${m.html.includes('data-weight-lab')?`<button data-go-update>${m.html.includes('data-weight-lab="cycle"')?'看三张网的更新顺序':'试算一次参数更新'} ↓</button>`:''}
    <button class="read-on" data-resume hidden></button>
   </div>
   <div class="lesson-body">
    <nav class="sd-depth" aria-label="阅读模式"></nav>
    <div class="sd-invite"></div>
    <section class="visual-lab" aria-label="本课交互示例"></section>
    <div class="prose">${m.html}</div>
    <section class="quiz">
     <div class="quiz-mark">${icon('target',17)} 随堂自测 <small>${passed?'已通过':''}</small></div>
     <h3>${m.question}</h3>
     ${m.options.map((o,j)=>`<button data-answer="${j}"><strong>${'ABC'[j]}</strong><span>${o}</span></button>`).join('')}
     <p role="status" id="smFeedback">${passed?'上次已答对。'+m.why:''}</p>
    </section>
    <div class="smnav">
     <button data-note-open>${icon('edit')} 实验笔记</button>
     <button class="smGo" data-next>${last?'返回地图':'下一课 · '+titles[i+1]} ${icon('right',17)}</button>
    </div>
   </div>
  </article>
 </div>
 <nav aria-label="阅读工具" class="reading-bottom">
  <button data-toc>${icon('menu')}目录</button>
  <button data-note-open>${icon('edit')}笔记</button>
  <button data-forward>下一节 ${icon('down',16)}</button>
  <site-feedback compact></site-feedback>
 </nav>`;
 const prose=select('.prose'),toc=select('.chapter-list'),resume=select('[data-resume]');
 if(i===0){
  if(!document.querySelector('link[data-sm-picker]')){
   const css=document.createElement('link');
   css.rel='stylesheet';css.href='sm-motion-picker.css?v=674200';css.dataset.smPicker='';
   document.head.append(css);
  }
  const pickerHost=select('.visual-lab'),code=select('[data-motion-example] code');
  pickerHost.addEventListener('motion-sample',({detail})=>{
   code.textContent=course.motionExample(detail);
   select('[data-motion-current]').textContent=detail.id+'.npz · 第 '+detail.frame+' 帧';
  },listen);
  motionPicker.mountMotionPicker(pickerHost);
  mountVisual(select('[data-knee-example]'),0);
 }else mountVisual(select('.visual-lab'),legacy,stop.signal);
 for(const slot of prose.querySelectorAll('[data-shapes]')){
  const clean=mountVisual(slot,Number(slot.dataset.shapes));
  if(typeof clean==='function')stop.signal.addEventListener('abort',clean,{once:true});
 }
 // Group only top-level lesson sections. Nested troubleshooting and examples remain in place.
 const chapters=[],names=[];
 let current;
 for(const el of [...prose.childNodes]){
  if(el.tagName==='H3'){
   const label=el.textContent;
   current=document.createElement('section');current.className='lesson-step';
   const marker=document.createElement('span');marker.textContent=num(chapters.length);
   marker.setAttribute('aria-hidden','true');el.prepend(marker);
   chapters.push(current);names.push(label);
   prose.append(current);
  }
  if(current)current.append(el);
 }
 chapters.push(select('.quiz'));names.push('随堂自测');
 for(const [j,part] of chapters.entries()){
  part.tabIndex=-1;part.id='sm-step-'+(j+1);
  const b=document.createElement('button'),n=document.createElement('span');
  n.textContent=j===chapters.length-1?'✓':num(j);
  b.append(n,names[j]);b.dataset.to=j;b.setAttribute('aria-controls',part.id);toc.append(b);
 }
 const controls=[...toc.children];
 const lab=select('[data-weight-lab]');
 if(lab){
  lab.tabIndex=-1;
  select('[data-go-update]').onclick=()=>{
   expand(lab);
   lab.scrollIntoView({block:'start',behavior:'instant'});
   lab.focus({preventScroll:true});schedule();
  };
 }
 if(i===0){
  select('[data-go-fields]').onclick=()=>{expand(chapters[0]);jump(0)};
  select('[data-core-quiz]').onclick=()=>jump(chapters.length-1);
  select('[data-go-gmr]').onclick=()=>{const j=names.findIndex(title=>title.startsWith('GMR'));expand(chapters[j]);jump(j)};
 }
 if(previous>0&&previous<chapters.length){
  resume.textContent='继续上次阅读 · '+names[previous]+' →';resume.hidden=false;
 }
 if(legacy===6)codeTools(select('.visual-lab'),I);
 codeTools(prose,I);
 course.mountLesson(prose,i,stop.signal);typeset(prose);
 let disconnect;
 import('./proof.js?v=674200').then(m=>m.install(prose,'sm-'+row.id)).then(cleanup=>{disconnect=cleanup});
 const fontSizes=[16,18,20];
 function font(value){reader.style.setProperty('--read-size',value+'px');reader.dataset.font=value}
 font(fontSizes.includes(+readPref('size'))?+readPref('size'):16);
 let cursor=-2,timer=0,frame=0,init=false;
 const meter=select('.read-meter i'),next=select('[data-forward]');
 function tick(){
  frame=0;
  if(!reader.isConnected||reader.hidden)return;
  const height=document.documentElement.scrollHeight-innerHeight;
  const pct=Math.min(1,Math.max(0,scrollY/Math.max(1,height)));
  meter.style.transform='scaleX('+pct+')';
  let j=-1;
  for(const part of chapters){if(part.getBoundingClientRect().top<112)j++;else break}
  if(height-scrollY<4)j=chapters.length-1;
  if(cursor!==j){
   cursor=j;
   controls.forEach((b,k)=>k===j?b.setAttribute('aria-current','location'):b.removeAttribute('aria-current'));
   const selected=controls[j];
   if(selected&&toc.clientHeight){
    const box=toc.getBoundingClientRect(),a=selected.getBoundingClientRect();
    if(a.bottom>box.bottom||a.top<box.top)toc.scrollTop+=a.top-box.top-box.height*.4;
   }
   if(init&&j>=0){
    clearTimeout(timer);timer=setTimeout(()=>writePref(key,j),220);
   }
   next.innerHTML=j===names.length-1?(last?'返回地图':'下一课')+icon('right',16):
    (j===names.length-2?'随堂自测':j<0?'开始阅读':'下一节')+icon('down',16);
  }
  init=true;
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(tick)}
 function jump(j){
  if(!chapters[j])return;
  if(dialog.open)close();
  chapters[j].scrollIntoView({block:'start',behavior:'instant'});
  chapters[j].focus({preventScroll:true});schedule();
 }
 function sheet(title,list){
  pop(title,'<div class="lesson-sheet"></div>');
  const host=dialog.querySelector('.lesson-sheet');
  for(const b of list)host.append(b);
  if(title==='SuperMimic · 全部课程'){
   const feedback=document.createElement('site-feedback');
   feedback.setAttribute('compact','');host.after(feedback);
  }
  const cur=host.querySelector('[aria-current]');
  if(cur)cur.scrollIntoView({block:'nearest'});
 }
 function picker(){
  sheet('SuperMimic · 全部课程',titles.map((t,j)=>{
   const b=document.createElement('button');b.innerHTML='<span>'+num(j)+'</span>'+t;
   if(j===i)b.setAttribute('aria-current','step');
   b.onclick=()=>{close();if(i!==j)lesson(j)};
   return b;
  }));
 }
 function contents(){
  sheet('本课目录',controls.map((el,j)=>{
   const b=el.cloneNode(true);b.onclick=()=>jump(j);return b;
  }));
 }
 function typography(){
  sheet('正文字号',fontSizes.map((size,j)=>{
   const b=document.createElement('button');b.style.fontSize=size+'px';b.textContent=['标准','大号','特大'][j]+'　'+size+' px';
   if(size===+reader.dataset.font)b.setAttribute('aria-current','true');
   b.onclick=()=>{
    const index=Math.max(0,cursor),section=chapters[index];
    const top=section.getBoundingClientRect().top;
    font(size);writePref('size',size);close();
    if(cursor>=0)window.scrollBy(0,section.getBoundingClientRect().top-top);
    schedule();
   };
   return b;
  }));
 }
 function answer(idx,b){
  const yes=idx===m.correct;
  reader.querySelectorAll('[data-answer]').forEach(el=>{el.className='';el.setAttribute('aria-pressed',String(el===b))});
  b.className=yes?'pass':'miss';
  const ok=!yes||pass();
  if(yes)select('.quiz-mark small').textContent='已通过';
  select('#smFeedback').textContent=(yes?'回答正确。':'答案有误。')+m.why+(ok?'':' 当前进度仅在本页有效。');
 }
 reader.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="#sm-"]');
  if(link&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
   const to=course.lessonAt(link.hash);
   if(to>=0){e.preventDefault();lesson(to);return}
  }
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if('back'in d)map();
  else if('select'in d)picker();
  else if('to'in d)jump(+d.to);
  else if('toc'in d)contents();
  else if('resume'in d)jump(previous);
  else if('font'in d)typography();
  else if('themeSwitch'in d){theme.click();b.innerHTML=theme.innerHTML}
  else if('previous'in d)lesson(i-1);
  else if('noteOpen'in d)openNotes();
  else if('answer'in d)answer(+d.answer,b);
  else if('forward'in d&&cursor<names.length-1)jump(cursor+1);
  else if('next'in d||'forward'in d){
   if(last)map();else lesson(i+1);
  }
 },listen);
 window.addEventListener('scroll',schedule,{...listen,passive:true});
 window.addEventListener('resize',schedule,listen);
 const expand=installDepth({reader,prose,i,row,signal:stop.signal,readPref,writePref,schedule,pop,dialog});
 const observer=new ResizeObserver(schedule);observer.observe(reader);
 select('h1').focus({preventScroll:true});tick();
 return {dispose(){
  disconnect?.();observer.disconnect();stop.abort();cancelAnimationFrame(frame);clearTimeout(timer);
  if(cursor>=0)writePref(key,cursor);
  reader.replaceChildren();
 }};
}
