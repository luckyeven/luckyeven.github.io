import {stages,lessons,activity,record,browserStore,activityKey,stageHref,courseHref} from './study-path.js?v=atlas1';

const byId=id=>document.getElementById(id);
const grid=byId('routeStages'),progress=byId('routeProgress');
const num=n=>String(n).padStart(2,'0');
const storage=browserStore();
const node=(tag,label,cls)=>{
 const n=document.createElement(tag);
 if(label)n.textContent=label;
 if(cls)n.className=cls;
 return n;
};
function link(href,title,cls){
 const a=node('a',title,cls);a.href=href;
 if(href.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer';}
 return a;
}
function check(label,description,key){
 const wrap=node('label','','path-check');
 const box=node('input');
 box.type='checkbox';box.setAttribute('aria-label',description);
 wrap.append(box,label);
 box.onchange=()=>{
   if(!record(storage,key,box.checked))notice.textContent='浏览器未允许保存，进度未更新。';
   refresh();
 };
 return {wrap,box};
}
const board=node('div','','path-overview'),guide=node('p','','path-note');
const notice=node('span','','path-status');notice.setAttribute('role','status');
const meter=node('progress');meter.max=lessons.length;meter.setAttribute('aria-label','全程练习完成度');
const summary=node('b'),next=link('#roadmap','','path-next');
const tracks=node('nav','','path-track');tracks.setAttribute('aria-label','十阶段路线');
const panels=node('div','','path-panels');
const entries=[],rows=[];
board.append(summary,meter,next);
grid.append(board,guide,notice,tracks,panels);
const indexFromURL=()=>{
 if(location.hash==='#gait-stage')return 5;
 const n=Number(new URLSearchParams(location.search).get('stage'));
 if(Number.isInteger(n)&&n>=1&&n<=stages.length)return n-1;
 const {marked}=activity(storage);
 const {stage=1}=lessons.find(l=>!marked.has(l.id))||{};
 return stage-1;
};
let current=indexFromURL();
function select(index,scroll=false){
 current=index;
 for(const [i,row] of rows.entries()){
  row.panel.hidden=i!==current;
  row.button.setAttribute('aria-current',i===current?'step':'false');
 }
 const active=rows[current].button;
 if(tracks.scrollWidth>tracks.clientWidth)
  tracks.scrollLeft=active.offsetLeft-tracks.offsetLeft-6;
 if(scroll)window.scrollTo(0,0);
}
function move(index,scroll=false){
 const loc=new URL(stageHref(index+1),location.href);
 history.replaceState(null,'',loc);
 select(index,scroll);
}
for(const stage of stages){
 const {number,title,index,id}=stage;
 const panel=node('section','','path-panel');panel.id=id==='gait'?'gait-stage':'stage-'+id;
 const button=link(stageHref(number),'','path-tab');
 const count=node('span','','path-count');
 button.setAttribute('aria-controls',panel.id);
 button.append(node('span',num(number),'path-no'),node('strong',title),count);
 button.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();move(index,panels.getBoundingClientRect().top<91);
 };
 tracks.append(button);
 const titleRow=node('div','','path-heading');
 const caption=node('div');
 const minutes=stage.lessons.reduce((t,v)=>t+v.minutes,0);
 caption.append(node('small','阶段 '+num(number)+'　·　'+stage.lessons.length+' 课　·　约 '+minutes+' 分钟'),node('h3',title));
 const milestone=check('阶段自查完成','完成阶段 '+title,'stage:'+id);
 titleRow.append(caption,milestone.wrap);
 panel.append(titleRow,node('p',stage.task,'path-task'));
 for(const l of stage.lessons){
  const item=node('article','','path-exercise');
  const head=node('div','','path-row');
  const base=link(courseHref(l.id),l.title);
  const title=node('h4');title.append(base);
  const practice=check('练习完成','完成练习 '+l.title,l.id);
  head.append(title,node('small',l.minutes+' 分钟'),practice.wrap);
  item.append(head);
  for(const [k,v] of [['练习',l.exercise],['自查',l.goal]]){
   const p=node('p');p.append(node('strong',k),node('span',v));item.append(p);
  }
  entries.push({l,item,input:practice.box});panel.append(item);
 }
 const more=node('details','','path-more');
 const moreBody=node('div');
 for(const [label,href] of stage.extra)moreBody.append(link(href,label));
 more.append(node('summary','实验与延伸阅读 · '+stage.extra.length),moreBody);
 panel.append(more);
 const nav=node('div','','path-stepnav');
 for(const offset of [-1,1]){
  const neighbor=stages[index+offset];if(!neighbor)continue;
  const n=link(stageHref(neighbor.number),offset<0?'← '+neighbor.title:neighbor.title+' →');
  n.onclick=e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
   e.preventDefault();move(neighbor.index,true);rows[neighbor.index].button.focus({preventScroll:true});
  };
  nav.append(n);
 }
 panel.append(nav);panels.append(panel);
 rows.push({button,count,panel,check:milestone.box,stage});
}
function refresh(){
 const {marked,stageChecks,migrated,partial}=activity(storage);
 for(const {l,item,input} of entries){
  input.checked=marked.has(l.id);item.classList.toggle('done',input.checked);
 }
 for(const {stage,button,count,check,panel} of rows){
  check.checked=stageChecks[stage.id];panel.classList.toggle('done',check.checked);
  count.textContent=(check.checked?'✓ ':'')+stage.lessons.filter(l=>marked.has(l.id)).length+' / '+stage.lessons.length;
  button.classList.toggle('done',check.checked);
 }
 progress.textContent='阶段自查　'+Object.values(stageChecks).filter(Boolean).length+' / '+stages.length;
 summary.textContent='练习　'+marked.size+' / '+lessons.length;
 meter.value=marked.size;
 const l=lessons.find(c=>!marked.has(c.id));
 next.href=l?courseHref(l.id):'./#xuandun';
 next.textContent=l?(marked.size?'下一课 · ':'开始 · ')+l.title+' →':'回顾玄盾实验 →';
 const notes=['用时按阅读和短练习估算。练习和阶段自查分别记录在本机，与课程已读状态分开。'];
 if(migrated.length)notes.push('阶段 '+migrated.map(x=>num(x.number)).join('、')+' 沿用旧版自查记录。');
 if(partial)notes.push('强化学习与 PPO 已合并，原两项中已完成一项。');
 guide.textContent=notes.join(' ');
}
function restore(){
 refresh();
 select(indexFromURL());
 // The portal makes the roadmap visible after dispatching study-roadmap.
 requestAnimationFrame(()=>{
  if(!grid.getClientRects().length)return;
  select(current);
  if(location.hash==='#gait-stage')window.scrollTo(0,0);
 });
}
restore();
document.addEventListener('study-roadmap',restore);
for(const name of ['hashchange','popstate','pageshow'])window.addEventListener(name,()=>{
 if(['#gait-stage','#roadmap'].includes(location.hash))restore();
});
window.addEventListener('storage',e=>{if(!e.key||e.key===activityKey)refresh();});
