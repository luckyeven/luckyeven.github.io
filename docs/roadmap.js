import {stages,lessons,activity,record,browserStore,activityKey,stageHref,courseHref,lessonFor,
  nextExercise,stageIndex,stageQuestions,quizScore,quizKey,readKey,answersFor,storeAnswer,stageQuizHref} from './study-path.js?v=guide2';
import {recent,isRead} from './study-state.js?v=eng2';

const grid=document.getElementById('routeStages'),progress=document.getElementById('routeProgress');
const num=n=>String(n).padStart(2,'0');
const storage=browserStore();
function node(tag,text,cls){
 const n=document.createElement(tag);
 if(text)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
function link(href,title,cls){
 const a=node('a',title,cls);a.href=href;
 if(href.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer';}
 return a;
}
function action(label,handler){
 const b=node('button',label);
 b.type='button';b.onclick=handler;
 return b;
}
const plainClick=e=>!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey;
function localRead(){
 try{return JSON.parse(storage.getItem(readKey))||{};}catch{return {};}
}
const notice=node('span','','path-status');notice.setAttribute('role','status');
function check(label,description,key){
 const wrap=node('label','','path-check');
 const box=node('input');
 box.type='checkbox';box.setAttribute('aria-label',description);
 wrap.append(box,label);
 box.onchange=()=>{
   notice.textContent=record(storage,key,box.checked)?'':'当前浏览器无法保存，进度未更新。';
   refresh();
 };
 return {wrap,box};
}
const board=node('div','','path-overview'),guide=node('p','','path-note');
const meter=node('progress');meter.max=lessons.length;meter.setAttribute('aria-label','全程练习完成度');
const summary=node('strong'),reading=node('span');
const resume=link('#roadmap','','path-resume');
const tracks=node('nav','','path-track');tracks.setAttribute('aria-label','全部阶段');
const pick=node('select');pick.setAttribute('aria-label','跳转到学习阶段');
const choose=node('div','','path-choose');
const prev=action('←',()=>move(current-1)),forward=action('→',()=>move(current+1));
prev.setAttribute('aria-label','上一阶段');forward.setAttribute('aria-label','下一阶段');
pick.onchange=()=>move(pick.selectedIndex);
const picker=node('label','','path-picker'),selection=node('span');
picker.append(selection,pick);
choose.append(prev,picker,forward);
const panels=node('div','','path-panels');
const entries=[],rows=[];
board.append(summary,meter,reading);
grid.append(board,resume,notice,choose,tracks,panels,guide);
let current=0,marked=new Set(),answers={};
const transient={};
const indexFromURL=()=>stageIndex(location,marked,recent()?.id);
function updateResume(){
 const last=recent();
 resume.hidden=!last;
 if(!last)return;
 const url=new URL(last.href,location.href);
 url.searchParams.set('resume','1');
 const lesson=typeof last.id==='string'?lessonFor(last.id.replace(/^course:/,'')):null;
 resume.href=url.href;
 const name=lesson?'阶段 '+num(lesson.stage)+' · '+lesson.title:last.title;
 const section=typeof last.section==='string'&&last.section?'　/　'+last.section:'';
 resume.replaceChildren(node('span','继续上次阅读'),node('strong',name+section),node('b','→'));
 resume.title=name+section;
}
function openQuiz(row){
 row.quiz.open=true;
 row.quiz.build();
 requestAnimationFrame(()=>{
   row.quiz.scrollIntoView({block:'start'});
   row.quiz.querySelector('summary').focus({preventScroll:true});
 });
}
function select(index,scroll=false){
 current=index;pick.selectedIndex=index;
 selection.textContent='切换阶段　'+num(index+1)+' / '+stages.length;
 prev.disabled=!index;forward.disabled=index===stages.length-1;
 for(const [i,row] of rows.entries()){
  row.panel.hidden=i!==current;
  row.button.setAttribute('aria-current',i===current?'step':'false');
 }
 if(scroll)window.scrollTo(0,0);
 const selected=rows[current].button;
 if(tracks.clientHeight){
   const delta=selected.offsetTop-tracks.scrollTop;
   if(delta<0||delta+selected.offsetHeight>tracks.clientHeight)tracks.scrollTop=selected.offsetTop-tracks.clientHeight/2;
 }
}
function move(index,scroll=false){
 if(!stages[index])return;
 history.replaceState(null,'',new URL(stageHref(index+1),location.href));
 select(index,scroll);
}
function stageLink(stage,label){
 const a=link(stageHref(stage.number),label);
 a.onclick=e=>{
  if(!plainClick(e))return;
  e.preventDefault();move(stage.index,true);
  const focus=tracks.clientHeight?rows[stage.index].button:pick;
  focus.focus({preventScroll:true});
 };
 return a;
}
function makeQuiz(stage){
 const details=node('details','','path-quiz');
 const caption=node('summary','阶段自测');
 const result=node('span','','path-score');
 const items=stageQuestions(stage);
 const cards=[];
 caption.append(result);
 details.append(caption);
 function paint(){
  const score=quizScore(stage,answers);
  result.textContent=score.attempted?'答对 '+score.correct+' / '+score.total:items.length+' 题';
  details.classList.toggle('passed',score.correct===score.total);
  for(const {q,report,buttons} of cards){
   const selected=answers[q.id];
   buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
   report.hidden=selected===undefined;
   if(report.hidden)continue;
   const right=selected===q.correct;
   const status=right?'答对了。':'正确选项是 '+String.fromCharCode(65+q.correct)+'。';
   report.classList.toggle('correct',right);
   report.textContent=status+q.explanation;
  }
 }
 function build(){
  if(cards.length)return;
  for(const [i,q] of items.entries()){
   const card=node('fieldset'),report=node('p','','path-feedback');
   report.setAttribute('role','status');
   card.append(node('legend',num(i+1)+'　'+q.prompt));
   const buttons=q.options.map((option,index)=>{
    const b=action('',()=>{
      const ok=storeAnswer(storage,q.id,index);
      if(ok){
       delete transient[q.id];notice.textContent='';
       refresh();
      }else{
       // The exercise remains usable for this visit when storage is blocked.
       transient[q.id]=index;refresh();
       notice.textContent='自测结果未保存，当前浏览器不允许写入。';
      }
    });
    b.append(node('span',String.fromCharCode(65+index)),node('span',option));
    card.append(b);return b;
   });
   card.append(report,link(courseHref(q.lesson),'复习 · '+lessonFor(q.lesson).title+' →'));
   details.append(card);cards.push({q,report,buttons});
  }
  paint();
 }
 details.build=build;
 details.ontoggle=()=>{if(details.open)build();};
 details.paint=paint;
 return details;
}
for(const stage of stages){
 const {number,title,id}=stage;
 const panel=node('section','','path-panel');panel.id=id==='gait'?'gait-stage':'stage-'+id;
 const button=stageLink(stage,'');button.className='path-tab';
 const count=node('span','','path-count');
 button.setAttribute('aria-controls',panel.id);
 button.append(node('span',num(number),'path-no'),node('strong',title),count);
 tracks.append(button);pick.append(new Option(num(number)+'　'+title,String(number)));
 const top=node('div','','path-top');
 const stat=node('div','','path-info'),heading=node('h3',title);
 const total=stage.lessons.reduce((t,v)=>t+v.minutes,0);
 const detail=node('span'),quiz=makeQuiz(stage);
 const next=link(stageHref(number),'','path-next');
 stat.append(node('span','阶段 '+num(number)+' / '+stages.length),node('span',stage.lessons.length+' 课 · 约 '+total+' 分钟'));
 const meta=node('div','','path-steps');
 const quizLink=link(stageQuizHref(number),'阶段自测 ↓');
 quizLink.onclick=e=>{if(plainClick(e)){e.preventDefault();openQuiz(rows[stage.index]);}};
 meta.append(next,quizLink);
 top.append(stat,heading,node('p',stage.task,'path-task'),meta);
 panel.append(top);
 const strip=node('div','','path-strip');
 strip.append(node('strong','本阶段课程'),detail);
 panel.append(strip);
 for(const [i,l] of stage.lessons.entries()){
  const item=node('article','','path-exercise');
  const head=node('div','','path-row');
  const base=link(courseHref(l.id),l.title);
  const title=node('h4');title.append(base);
  const practice=check('练习完成','完成练习 '+l.title,l.id);
  const read=node('span','','path-read');
  const info=node('div','','path-meta');
  info.append(node('span',l.minutes+' 分钟'),read);
  const identity=node('div');identity.append(title,info);
  head.append(node('span',num(i+1),'path-ordinal'),identity,practice.wrap);
  item.append(head);
  for(const [k,v] of [['练习',l.exercise],['自查',l.goal]]){
   const p=node('p');p.append(node('strong',k),node('span',v));item.append(p);
  }
  entries.push({l,item,input:practice.box,read});panel.append(item);
 }
 const more=node('details','','path-more');
 const moreBody=node('div');
 for(const [label,href] of stage.extra)moreBody.append(link(href,label));
 more.append(node('summary','实验与延伸阅读 · '+stage.extra.length),moreBody);
 const milestone=check('我已掌握本阶段内容','阶段自评 · '+title,'stage:'+id);
 const evaluation=node('div','','path-eval');
 evaluation.append(milestone.wrap,node('span','自评与答题结果分开记录。'));
 panel.append(quiz,evaluation,more);
 const nav=node('div','','path-stepnav');
 for(const offset of [-1,1]){
  const neighbor=stages[stage.index+offset];if(!neighbor)continue;
  nav.append(stageLink(neighbor,offset<0?'← '+neighbor.title:neighbor.title+' →'));
 }
 panel.append(nav);panels.append(panel);
 rows.push({button,count,panel,check:milestone.box,stage,next,detail,quiz,quizLink});
}
function refresh(){
 const state=activity(storage);
 marked=state.marked;
 answers={...answersFor(storage),...transient};
 const readState=localRead(),readLessons=new Set();
 for(const {l,item,input,read} of entries){
  input.checked=marked.has(l.id);item.classList.toggle('done',input.checked);
  const value=isRead(readState,'course',l.id);
  if(value)readLessons.add(l.id);
  read.textContent=value?'已读':'未读';
  read.classList.toggle('done',value);
 }
 let correct=0,questions=0;
 for(const {stage,button,count,check,panel,detail,next,quiz,quizLink} of rows){
  const {lessons}=stage;
  const done=lessons.filter(l=>marked.has(l.id)).length;
  const read=lessons.filter(l=>readLessons.has(l.id)).length;
  const score=quizScore(stage,answers);
  correct+=score.correct;questions+=score.total;
  check.checked=state.stageChecks[stage.id];panel.classList.toggle('done',check.checked);
  count.textContent=done+' / '+lessons.length;
  button.classList.toggle('done',done===lessons.length);
  pick.options[stage.index].textContent=num(stage.number)+'　'+stage.title+'　'+done+' / '+lessons.length;
  button.title='已读 '+read+' 课，完成练习 '+done+' 项，自测答对 '+score.correct+' 题';
  detail.textContent='已读 '+read+' / '+lessons.length+'　练习 '+done+' / '+lessons.length;
  const lesson=nextExercise(stage,marked);
  next.hidden=!lesson;
  if(lesson){
    next.href=courseHref(lesson.id);
    next.textContent=(done?'继续练习':'开始练习')+' · '+lesson.title+' →';
  }
  quizLink.textContent=(lesson?'阶段自测':'本阶段练习已完成 · 自测')+(score.attempted?' '+score.correct+'/'+score.total:'')+' ↓';
  quiz.paint();
 }
 progress.textContent='自评掌握 '+Object.values(state.stageChecks).filter(Boolean).length+' / '+stages.length+' 阶段';
 summary.textContent='练习 '+marked.size+' / '+lessons.length;
 meter.value=marked.size;
 reading.textContent='已读 '+readLessons.size+' / '+lessons.length+'　自测答对 '+correct+' / '+questions;
 const notes=['学习时长为估算值。阅读、练习、自测与掌握度分别保存在当前浏览器。'];
 if(state.migrated.length)notes.push('阶段 '+state.migrated.map(x=>num(x.number)).join('、')+' 沿用旧版自查记录。');
 if(state.partial)notes.push('强化学习与 PPO 已合并，原两项中已完成一项。');
 guide.textContent=notes.join(' ');
 updateResume();
}
function restore(){
 refresh();
 select(indexFromURL());
 // The portal makes the roadmap visible after dispatching study-roadmap.
 requestAnimationFrame(()=>{
  if(!grid.getClientRects().length)return;
  select(current);
  if(new URLSearchParams(location.search).get('quiz')==='1')openQuiz(rows[current]);
  else if(location.hash==='#gait-stage')window.scrollTo(0,0);
 });
}
restore();
document.addEventListener('study-roadmap',restore);
for(const name of ['hashchange','popstate','pageshow'])window.addEventListener(name,()=>{
 if(['#gait-stage','#roadmap'].includes(location.hash))restore();
});
window.addEventListener('storage',e=>{
 if(!e.key||[activityKey,readKey,quizKey,'notes-recent-v2'].includes(e.key))refresh();
});
