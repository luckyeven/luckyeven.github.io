import {courses as engineering,tools as toolkitLinks} from './engineering.js?v=atlas1';
import {placeReview} from './status-label.js';
import {readerState,courseKey,isRead} from './study-state.js?v=eng2';
import {paperDemo} from './paper-labs.js?v=eng1';
import {sharedDerivations} from './shared-derivations.js';
import {prepareCode} from './code-view.js?v=atlas1';
import {studyReader as attachStudy} from './study-reader.js?v=mobile1';
import {contractLab,gaitLab} from './b93-exercises.js?v=edit1';
import {createLab} from './labs.js?v=rl2';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search);
const type=params.has('course')?'course':params.has('paper')?'paper':'repo',key=params.get(type);
const storeKey=courseKey(type,key);
const special=type==='course'&&engineering.find(x=>x.id===key);
let savePosition=()=>{};
function styles(name){
 const css=el('link');css.rel='stylesheet';css.href=name+'.css?v='+(name.startsWith('pd-')?'step2':name==='toolkit'?'teach1':name==='advanced'?'nn1':'b93');
 const ready=new Promise(resolve=>{css.onload=css.onerror=resolve;});
 document.head.append(css);return ready;
}
async function renderEngineering(){
 const meta=$('readingMeta');
 document.title=special.titleZh+' · 人形机器人笔记';
 $('readerTitle').textContent=special.titleZh;
 $('originalTitle').textContent=special.question;
 $('eyebrow').textContent=special.category;
 $('lead').textContent=special.intro;
 const panel=key==='toolkit'?'tools':'labs';
 $('back').href='./#'+panel;
 const ctx={section,link,el,meta};
 if(['twin','toolkit','dynamics','retarget'].includes(key))meta.append(link('打开教学机器人 3D','xuandun.html'));
 if(key==='beyondmimic-pd'){
   const [m]=await Promise.all([import('./pd-course.js?v=deriv1'),styles('pd-course'),styles('pd-load'),styles('pd-transfer')]);
   m.renderPD(ctx);
 }else if(key==='twin'){
   const [m]=await Promise.all([import('./twin.js?v=teach1'),styles('twin')]);
   await m.renderTwin(ctx);
 }else if(key==='toolkit'){
   const [m]=await Promise.all([import('./toolkit.js?v=teach1'),styles('toolkit')]);
   await m.renderToolkit(ctx);
   const rest=section('more-tools','其他工程工具');
   const bar=el('div',undefined,'related-cards');
   for(const a of toolkitLinks)if(!a.href.startsWith('read.html?course=toolkit'))bar.append(link(a.title,a.href));
   rest.append(bar);
 }else if(['motor-sizing','dynamics','balance','wbc'].includes(key)){
   const [m]=await Promise.all([import('./mechanics.js?v=deriv1'),styles('mechanics')]);
   await m.renderMechanics(key,ctx);
 }else{
   const [m]=await Promise.all([import('./advanced.js?v=teach2'),styles('advanced')]);
   await m.renderAdvanced(key,ctx);
 }
 const nav=section('engine-next','更多实验'),bar=el('div',undefined,'related-cards');
 bar.append(link('交互实验','./#labs'),link('工具箱','./#tools'));
 nav.append(bar);showReader();
}
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function link(text,href){const e=el('a',text);if(href?.startsWith('#')){e.href=href;return e;}try{const u=new URL(href,location.href);if(['http:','https:'].includes(u.protocol))e.href=u.href;}catch{}if(e.origin!==location.origin){e.target='_blank';e.rel='noopener noreferrer';}return e;}
function paragraph(parent,text,cls){if(!text)return;const e=el('p',text,cls);parent.append(e);return e;}
function list(parent,items,ordered=false){if(!items?.length)return;const e=el(ordered?'ol':'ul');for(const item of items)e.append(el('li',typeof item==='string'?item:item.text));parent.append(e);return e;}
function section(id,title){const s=el('section');s.id=id;s.append(el('h2',title));$('article').append(s);const a=el('a',title);a.href='#'+id;$('toc').append(a);return s;}
async function json(url){const r=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('内容暂时无法载入');return r.json();}
function readState(){try{return JSON.parse(localStorage.getItem('humanoid-radar-read-v1'))||{};}catch{return{};}}
function markState(){const s=readState(), val=isRead(s,type,key);$('markRead').textContent=val?'已读':'标记已读';$('markRead').setAttribute('aria-pressed',String(val));}
addEventListener('pageshow',e=>{if(e.persisted)markState();});
addEventListener('storage',e=>{if(!e.key||e.key==='humanoid-radar-read-v1')markState();});
$('markRead').addEventListener('click',()=>{const s=readState();if(storeKey==='course:parallel-ankle'&&s['paper:closing-the-loop']){s[storeKey]=s['paper:closing-the-loop'];delete s['paper:closing-the-loop'];}if(s[storeKey])delete s[storeKey];else s[storeKey]=new Date().toISOString();try{localStorage.setItem('humanoid-radar-read-v1',JSON.stringify(s));}catch{}markState();});
try{if(localStorage.getItem('humanoid-radar-large')==='true')document.body.classList.add('reader-large');}catch{}
function updateFont(){
 const large=document.body.classList.contains('reader-large');
 const label=large?'恢复默认字号':'增大阅读字号';
 $('font').title=label;
 $('font').setAttribute('aria-label',label);
 $('font').setAttribute('aria-pressed',String(large));
}
updateFont();
$('font').addEventListener('click',()=>{
 const large=document.body.classList.toggle('reader-large');
 try{localStorage.setItem('humanoid-radar-large',large)}catch{}
 updateFont();
});
// A formula-specific check keeps older #simulation links useful even without a matching animation.
function symbolCheck(equations){
 const eq=equations?.find(x=>x.symbols?.length>=2);
 if(!eq)return;
 const pairs=eq.symbols.filter(([symbol,meaning],i,all)=>symbol&&meaning&&
    all.findIndex(x=>x[0]===symbol||x[1]===meaning)===i).slice(0,6);
 if(pairs.length<2)return;
 const panel=section('simulation','读公式自测');
 const math=el('div',eq.tex,'math-display');math.dataset.tex=eq.tex;
 panel.append(math);
 paragraph(panel,'为公式中的每个符号选择对应含义。');
 const choices=pairs.map(([,meaning],i)=>({meaning,i}));
 for(let i=choices.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [choices[i],choices[j]]=[choices[j],choices[i]];
 }
 const results=el('p');results.setAttribute('role','status');
 const answers=pairs.map(([symbol],i)=>{
   const row=el('label',undefined,'symbol-choice'),name=el('span',symbol),select=el('select');
   name.dataset.inlineMath=symbol;
   select.add(new Option('选择含义',''));
   for(const {meaning,i:index} of choices)select.add(new Option(meaning,index));
   const reply=el('span');
   row.append(name,select,reply);panel.append(row);
   select.onchange=()=>{
     const ok=select.value===String(i);
     reply.textContent=select.value===''?'':ok?'正确':'不匹配';
     const score=answers.filter((n,j)=>n.value===String(j)).length;
     results.textContent=score===pairs.length?'全部答对了。':'已答对 '+score+' / '+pairs.length+' 项';
   };
   return select;
 });
 panel.append(results,link('符号表与推导','#equations'));
}
function renderEquations(lesson){
  if(!lesson.equations?.length)return;
  const s=section('equations','公式');
  for(const [i,eq] of lesson.equations.entries()){
    const box=el('div',undefined,'equation-card');
    box.append(el('h3',eq.label||'核心关系式'),el('div',eq.origin||'简化模型','equation-origin'));
    const math=el('div',eq.tex,'math-display');math.dataset.tex=eq.tex;box.append(math);
    if(eq.symbols?.length){
      const table=el('table',undefined,'symbol-table'),head=el('thead'),tr=el('tr');
      tr.append(el('th','符号'),el('th','含义与单位'));head.append(tr);table.append(head);
      const body=el('tbody');
      for(const row of eq.symbols){
        const tr=el('tr'),td=el('td',row[0]);td.dataset.inlineMath=row[0];
        tr.append(td,el('td',row[1]));body.append(tr);
      }
      table.append(body);box.append(table);
    }
    const shared=type==='paper'&&sharedDerivations[key+'/'+(i+1)];
    if(shared){
      const [id,number]=shared;
      const a=link('查看这条公式的分步推导 →','read.html?paper='+encodeURIComponent(id)+'#proof-'+number);
      a.className='derivation-link';
      const p=el('p');p.append(a);box.append(p);
    }else{
      const details=el('details',undefined,'formula-details');
      if(type==='paper'){
        details.id='proof-'+(i+1);
        details.style.scrollMarginTop='155px';
      }
      details.open=true;details.append(el('summary','推导步骤'));list(details,eq.steps,true);box.append(details);
    }
    if(type==='paper'&&eq.tex==='\\tau=K_p(q_d-q)+K_d(\\dot q_d-\\dot q)'){
      const p=el('p','上式允许目标速度随时间变化。固定目标角、令目标速度为零时，可继续推导');
      p.append(link('单轴 PD 二阶方程','derive.html#pd'),'。');box.append(p);
    }
    if(eq.example){
      const example=el('div',undefined,'worked-example');
      example.append(el('strong','算例'));paragraph(example,eq.example);box.append(example);
    }
    paragraph(box,eq.caution,'callout source-note');s.append(box);
  }
}
function renderCode(lesson,repoLesson,repo){const d=lesson.study?lesson:(repoLesson||lesson);if(!repo&&!d.code&&!d.files?.length&&!lesson.codeNotes)return;const s=section('code',d.code?.heading||(type==='course'?'代码示例':'源码'));if(repo&&type!=='repo'){s.append(repoLesson?link('打开 '+repo+' 的完整代码导读','read.html?repo='+encodeURIComponent(repo)):link('查看配套仓库 '+repo,'https://github.com/'+repo));}if(d.code){paragraph(s,d.code.context);const win=el('div',undefined,'code-window');win.append(el('div','示例 · '+(d.code.language||'Python'),'code-caption'));const pre=el('pre'),code=el('code',d.code.sample);pre.append(code);win.append(pre);s.append(win);if(d.code.explanation?.length){for(const item of d.code.explanation){const p=el('div',undefined,'repo-step');p.append(el('h3',item.line),el('p',item.text));s.append(p);}}}
if(d.files?.length){const map=el('div',undefined,'code-map');for(const f of d.files){const box=el('div',undefined,'code-file');box.append(link(f.path,f.url));if(type!=='repo'||!d.method?.some(step=>step.text===f.description))paragraph(box,f.description);if(f.functions?.length)paragraph(box,'函数与符号：'+f.functions.join('、'));if(f.sha)box.append(el('small','版本 '+f.sha.slice(0,12)));map.append(box);}s.append(map);}else if(lesson.codeNotes){paragraph(s,lesson.codeNotes);}
}
function mathRender(){if(!window.katex)return;for(const e of document.querySelectorAll('[data-tex]'))try{katex.render(e.dataset.tex,e,{displayMode:true,throwOnError:false,strict:'ignore',trust:false});}catch{}for(const e of document.querySelectorAll('[data-inline-math]')){const t=e.dataset.inlineMath;if(/\\|_|\^|\{|=/.test(t))try{katex.render(t,e,{throwOnError:false,strict:'ignore',trust:false});}catch{}}}
// Focusing a control can center it in the viewport, leaving the previous
// section under the sticky header. Remember the section the reader used.
let usingSection=null;
function followScroll(){usingSection=null;}
for(const name of ['wheel','touchmove','hashchange'])window.addEventListener(name,followScroll,{passive:true});
window.addEventListener('keydown',event=>{
 if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(event.key))followScroll();
});
$('toc').addEventListener('click',followScroll);
function trackControl(event){
 if(!event.target.closest('button,input,select,textarea,summary'))return;
 const section=event.target.closest('#article > section');
 if(section?.id){usingSection=section;readProgress();}
}
for(const name of ['click','change','input'])$('article').addEventListener(name,trackControl,true);
let lastPercent=-1,lastSection=null;
function readProgress(){
 const total=document.documentElement.scrollHeight-innerHeight;
 const pct=total>0?Math.max(0,Math.min(100,scrollY/total*100)):100;
 const requested=location.hash.slice(1);
 let active;
 for(const s of $('article').children){
   const top=s.getBoundingClientRect().top;
   if(top<190||s.id===requested&&top<Math.min(310,innerHeight*.45))active=s.id;
   if(top>310)break;
 }
 if(usingSection){
   const r=usingSection.getBoundingClientRect();
   if(r.bottom>100&&r.top<innerHeight)active=usingSection.id;
   else followScroll();
 }
 $('progress').style.transform='scaleX('+pct/100+')';
 if(lastPercent!==Math.round(pct)){
   lastPercent=Math.round(pct);
   $('readingPosition').textContent='阅读进度 '+lastPercent+'%';
 }
 const section=active||$('article').firstElementChild?.id;
 if(active===lastSection)return;
 lastSection=active;
 savePosition(active);
 for(const a of $('toc').children){
   const selected=a.hash==='#'+section;
   if(a.getAttribute('aria-current')===String(selected))continue;
   a.setAttribute('aria-current',String(selected));
   if(selected){
     const r=a.getBoundingClientRect(),nav=$('toc'),b=nav.getBoundingClientRect();
     if(r.top<b.top||r.bottom>b.bottom)nav.scrollTop+=r.top-b.top;
     if(r.left<b.left||r.right>b.right)nav.scrollLeft+=r.left-b.left;
   }
 }
}
async function main(){if(!key)throw Error('请从课程或资料库选择要阅读的内容。');if(special)return renderEngineering();
if(type==='course'&&key==='rsl-rl'){
  const {renderRslGuide}=await import('./rsl-guide.js?v=humanoid3');
  await renderRslGuide({section, link});
  gaitLab(section('b93-window','教学机器人 · 采样窗口与膝角变化'),'rsl');
  $('readingMeta').append(link('从观测到关节动作','read.html?course=policy-io#flow'));
  const {addPractice}=await import('./gait.js?v=edit1');
  addPractice(key,{section,link});
  showReader();
  return;
}
const index=type==='course'?null:await json('lessons/index.json?v=asi1');let lesson,row,repoLesson;
if(type==='course'&&key==='ppo-amp'){
  lesson=await json('amp-course.json?v=rl2');
  row={title:'PPO + Adversarial Motion Priors',category:'强化学习实战'};
}else if(type==='course'){
  const isBook=key.startsWith('book-');
  const courses=await json(isBook?'book-notes.json?v=rl2':'deployment-course.json?v=teach1');
  const position=courses.findIndex(course=>course.id===key);
  if(position<0)throw Error('没有找到这节课。');
  lesson=courses[position];
  row={title:isBook?lesson.book+' · '+lesson.author:'',category:isBook?'教材笔记':'训练到真机',previous:courses[position-1],next:courses[position+1]};
}else{
  const entry=index[type==='paper'?'papers':'repos'][key];
  if(!entry)throw Error('这条内容尚未收录，请返回目录重新选择。');
  const [all,catalog]=await Promise.all([json('lessons/'+entry.file+'?v=asi1'),json(type==='paper'?'papers.json?v=asi1':'repos.json?v=asi1')]);
  lesson=all.find(x=>(x.id||x.repo)===key);
  $('article').dataset.scope=entry.level;
  row=catalog.find(x=>(x.id||x.repo)===key);
  if(lesson?.visualMimic==='paper')repoLesson=all.find(x=>x.repo===row?.repo);
}
if(!lesson||!row)throw Error('未找到这条内容，请返回目录重试。');document.title=lesson.titleZh+' · 人形机器人笔记';$('back').href='./#'+(type==='course'?(key.startsWith('book-')?'book-shelf':key==='ppo-amp'?'roadmap':'training-chain'):type==='paper'?'papers':'repos');$('readerTitle').textContent=lesson.titleZh;$('originalTitle').textContent=row.title||row.repo||'';$('eyebrow').textContent=[row.category,row.date].filter(Boolean).join(' · ');$('lead').textContent=lesson.intro;
if(type==='course'&&['actuator-sysid','microduck-bam','humanoid-imu','mujoco'].includes(key)){
  const imu=key==='humanoid-imu';
  $('readingMeta').append(link(imu?'低通滤波实验':'关节阶跃分析','read.html?course=first-order#'+(imu?'filter':'identify')),
    link('伯德图与扫频','read.html?course=bode'));
}
if(type==='course'&&['mujoco','train-gait','policy-io','actuator-sysid','export-policy','real-runtime','robot-model'].includes(key)){
  $('readingMeta').append(link('并联踝部署','read.html?course=parallel-ankle#deploy'));
}
const also={
 'book-math':['training-debug'], 'robot-model':['dynamics','motor-sizing'], 'humanoid-imu':['estimation'],
 'real-runtime':['realtime'], 'export-policy':['toolkit','twin'], 'policy-io':['twin','training-debug'],
 'actuator-sysid':['identification','motor-sizing'], 'mujoco':['twin','balance'], 'bode':['identification','twin'],
 'ppo-amp':['retarget','training-debug'], 'train-gait':['balance','wbc','world-model'], 'acceptance':['twin']
};
if(type==='course')for(const id of also[key]||[]){
 const c=engineering.find(c=>c.id===id);
 $('readingMeta').append(link(c.titleZh,id==='toolkit'?'read.html?course=toolkit#onnx':c.href));
}
if(lesson.bookUrl)$('readingMeta').append(link('在线原书',lesson.bookUrl));
if(type==='paper')$('readingMeta').append(link(row.source==='技术文章'?'作者原文':'论文原文',row.url));else if(type==='repo') $('readingMeta').append(link('GitHub 仓库','https://github.com/'+key));
if(type==='course'&&['parallel-ankle','humanoid-imu','real-runtime','acceptance'].includes(key)){
  const [topic,label]={
    'parallel-ankle':['ankle','并联踝增益映射'],
    'humanoid-imu':['imu','腰关节两侧的 IMU'],
    'real-runtime':['time','通信与执行延迟'],
    acceptance:['results','实机与仿真误差']
  }[key];
  $('readingMeta').append(link('Asimov 1 · '+label,'./#asimov-'+topic));
}
if(type==='paper'&&row.title){
 const info=el('details',undefined,'study-citation');
 info.setAttribute('name','study-actions');
 info.append(el('summary',row.authors?'原题与作者':'原题'),$('originalTitle'));
 if(row.authors)info.append(el('p',row.authors,'paper-authors'));
 $('readingMeta').append(info);
}
if((type==='repo'&&key==='leggedrobotics/rsl_rl')||(type==='course'&&['isaac-lab','train-gait'].includes(key))){
  $('readingMeta').append(link('RSL-RL 分版本训练教程','read.html?course=rsl-rl'));
}
if(type==='course'&&['book-math','ppo-amp','train-gait','isaac-lab','export-policy','humanoid-imu','real-runtime','mujoco'].includes(key)){
  $('readingMeta').append(link('观测 → 策略 → 关节动画','read.html?course=policy-io#flow'));
}
const isAmpCourse=type==='course'&&key==='ppo-amp';
if(isAmpCourse){
  const jump=el('a','按框架读源码');
  jump.href='#frameworks';
  $('readingMeta').append(jump,link('先读 PPO','read.html?paper=1707.06347'),link('策略优化器分组','read.html?course=book-math#optimizer-ppo'));
}
if(type==='course'&&['isaac-sim','isaac-lab','mujoco'].includes(key)){
  const {renderSimWorkshop}=await import('./sim-workshop.js?v=teach1');
  await renderSimWorkshop(key,{section,link});
}
if(isAmpCourse){
  $('readingMeta').append(link('从 URDF 动手写训练环境','read.html?course=isaac-lab#environment'));
}
const isGaitCourse=type==='course'&&key==='train-gait';
const needsGait=type==='course'&&!key.startsWith('book-')||type==='paper'||(type==='repo'&&['unitreerobotics/unitree_rl_lab','LeCAR-Lab/HumanoidVerse','leggedrobotics/rsl_rl','isaac-sim/IsaacLab','unitreerobotics/unitree_mujoco'].includes(key));
const readings=isGaitCourse?await json('gait-papers.json?v=asi1'):type==='paper'?await json('gait-papers.json?v=asi1').catch(()=>null):null;
const reading=type==='paper'?readings?.[key]:null;
const gait=needsGait&&(type!=='paper'||reading)?await import('./gait.js?v=edit1'):null;
if((type==='course'&&key==='parallel-ankle')||(type==='paper'&&key==='closing-the-loop')){
  const style=el('link');style.rel='stylesheet';style.href='ankle.css?v=ank1';
  const ready=new Promise(resolve=>{style.onload=style.onerror=resolve;});
  document.head.append(style);
  const [{renderAnkle},records]=await Promise.all([import('./ankle-course.js?v=edit1'),json('ankle-replay.json?v=ank1').catch(()=>null),ready]);
  renderAnkle({section,link,el,meta:$('readingMeta'),records,paper:type==='paper'});
} else if(type==='course'&&key==='policy-io'){
  const style=el('link');style.rel='stylesheet';style.href='policy.css?v=obs2';
  const ready=new Promise(resolve=>{style.onload=style.onerror=resolve;});
  document.head.append(style);
  const [{renderPolicy}]=await Promise.all([import('./policy-course.js?v=rl3'),ready]);
  renderPolicy({section,link,el,meta:$('readingMeta')});
} else if(type==='course'&&key==='book-math'){
  const style=el('link');style.rel='stylesheet';style.href='optimizer.css?v=opt2';
  const ready=new Promise(resolve=>{style.onload=style.onerror=resolve;});
  document.head.append(style);
  const [{renderMath}]=await Promise.all([import('./math-course.js?v=edit2'),ready]);
  renderMath({section,link,el,meta:$('readingMeta')});
} else if(type==='course'&&['first-order','bode'].includes(key)){
  const {renderResponse}=await import('./response-course.js?v=teach1');
  renderResponse(key,{section,link,el,meta:$('readingMeta')});
} else if(lesson.visualMimic){
  const {renderVisualMimic}=await import('./visual-mimic.js?v=edit1');
  renderVisualMimic(lesson.visualMimic,{section,link,el,meta:$('readingMeta')});
  renderCode(lesson,repoLesson,row.repo);
} else if(lesson.development){
  const {renderDevelopment}=await import('./development.js?v=edit1');
  renderDevelopment(lesson.development,{section,link,meta:$('readingMeta')});
} else if(lesson.bam){
  const [{renderBam},data]=await Promise.all([import('./bam.js?v=edit1'),json('bam-traces.json')]);
  renderBam(lesson.bam,data,{section,link,el,meta:$('readingMeta')});
  if(reading)gait.addReading(reading,readings,{section,link},key);
} else if(isGaitCourse){
  $('readingMeta').append(link('行走论文索引','#gait-papers'),link('步态指标计算','#evaluation'));
  gait.renderGaitCourse(readings,{section,link});
} else {
const overview=lesson.problem?section('problem','研究背景'):null;if(overview)paragraph(overview,lesson.problem);if(overview&&lesson.readingLevel==='abstract')paragraph(overview,'方法概述据论文摘要整理。公式和实验为配套示例。','callout source-note');if(overview&&lesson.readingLevel==='unavailable')paragraph(overview,'原文尚未核实，以下仅列背景资料。','callout source-note');
if(type==='course'&&key==='humanoid-imu'){
  const css=el('link');css.rel='stylesheet';css.href='imu.css?v=imuq1';
  const ready=new Promise(resolve=>{css.onload=css.onerror=resolve;});
  document.head.append(css);
  const [{renderQuaternion}]=await Promise.all([import('./imu-course.js?v=edit1'),ready]);
  renderQuaternion({section,link,el,meta:$('readingMeta')});
}
const studyReader=lesson.study?await import('./paper-reading.js?v=edit1'):null;
if(studyReader)studyReader.renderChapters(lesson,section);
else {
const method=section('method','方法');for(const item of lesson.method||[]){if(item.title)method.append(el('h3',item.title));paragraph(method,item.text);}
}
if(reading) {
  $('readingMeta').append(link('行走训练分析','#walking'),link('行走论文索引','read.html?course=train-gait#gait-papers'));
  gait.addReading(reading,readings,{section,link},key);
}
if(isAmpCourse){
  const [module,cases]=await Promise.all([import('./amp-frameworks.js?v=edit1'),json('amp-frameworks.json?v=edit1')]);
  module.renderAmpFrameworks({section,link},cases);
}
if(!reading?.useTopicEquation)renderEquations(lesson);
if(type==='course'&&key==='robot-model')contractLab(section('b93-contract','教学机器人 · 逐轴检查运动链'));
if(isAmpCourse)gaitLab(section('b93-style','教学机器人 · 用相邻姿态构造运动特征'),'amp');
const isWm=type==='paper'&&key==='2612.25700';
const isUkf=type==='paper'&&key==='2402.18380';
const demos=(lesson.demos||[lesson.demo]).filter(Boolean).map(demo=>
 type==='paper'&&!studyReader?paperDemo(key,demo):demo).filter(Boolean);
const keepOriginal=!reading||studyReader||(!reading.useTopicEquation&&(
 lesson.demo!=='tracking'||['tracking','route','goal'].includes(reading.topic)));
if(!isAmpCourse&&(lesson.equations?.length||reading)&&(reading||studyReader||isUkf||isWm||demos.length)){
 const simulation=section('simulation',isWm?'单轴实验 · 激励与可辨识性':reading?.useTopicEquation?'公式与交互实验':'交互实验');
 if(reading?.useTopicEquation)simulation.querySelector('h2').id='equations';
 if(reading&&!studyReader){
   if(key==='2612.03747'){
     simulation.append(link('打开 Sim2Real 教程，逐拍比较通信、动作延迟和关节起动','./#asimov-time'));
   }
   gait.lab(simulation,reading.topic);
   const {exercises}=await import('./gait-exercises.js?v=edit1');
   gait.addExercise(simulation,reading.topic,exercises);
 }
 if(isWm){
   const [m]=await Promise.all([import('./wmsysid-lab.js?v=wm1'),styles('wmsysid')]);
   $('readingMeta').append(link('单轴辨识实验','#simulation'),link('MK1 实机对照','#hardware'),link('Python 复算','#code'));
   m.renderWmLab(simulation);
   m.renderWmResults(lesson.hardware,{section,el,paragraph,link});
 }else if(isUkf){
   const [m]=await Promise.all([import('./advanced.js?v=teach2'),styles('advanced')]);
   m.ukfLab(simulation);
   simulation.append(link('状态估计与支撑脚校正','read.html?course=estimation#lab'));
 }else if(keepOriginal){
   if(lesson.demoNote)paragraph(simulation,lesson.demoNote,'callout source-note');
   if(studyReader)studyReader.renderLab(simulation,lesson.study.tag);
   if(lesson.study?.tag!=='supermimic')for(const demo of demos)simulation.append(createLab(demo));
 }
}
if(type==='paper'&&!reading&&!studyReader&&!isUkf&&!isWm&&!demos.length)symbolCheck(lesson.equations);
const repo=type==='repo'?key:row.repo;
if(type==='paper'&&repo&&index.repos[repo]){try{const rs=await json('lessons/'+index.repos[repo].file+'?v=edit1');repoLesson=rs.find(x=>x.repo===repo);}catch{}}
renderCode(lesson,repoLesson,repo);
if(type==='course'&&key==='export-policy'){
 const a=link('查看完整示例 verify_actor.py','examples/verify_actor.py?v=eng1');
 a.download='verify_actor.py';
 const c=$('code');c.append(el('h3','用 64 帧教学数据复算'));
 paragraph(c,'这里使用 23 个动作、5 帧合计 380 维观测的合成模型。它与前面 29 个动作的示例是两套接口，不能直接交换权重或输入。先用 NumPy 自测，再按脚本开头的依赖版本导出模型。');
 c.append(el('pre','python3 verify_actor.py --self-test\npython3 verify_actor.py --export lesson.onnx\npython3 verify_actor.py --export faulty.onnx --inject nan','rsl-code'),a);
 paragraph(c,'最后一条是故意注入的故障，应当在第 7 帧被拒绝。真实模型还要核对观测处理、关节顺序、动作缩放与饱和边界。');
 c.append(link('推算策略的输入与输出维数','read.html?course=toolkit#onnx'));
}
if (!$('article').querySelector('pre')) {
  const exercises = await json('lesson-exercises.json?v=teach1').catch(()=>[]);
  const example = exercises.find(item=>item.ids.includes(key));
  if (example) {
    const {listing} = await import('./gait.js?v=edit1');
    const calculation = section('calculation',example.title);
    listing(calculation, 'Python 3 · 教学算例', example.sample);
    calculation.append(el('h3','运行结果'), el('samp',example.output,'example-result'));
    paragraph(calculation, example.explain);
  }
}
if(isAmpCourse){
  const practice=$('code');
  practice.append(el('h3','单关节 PPO 与 AMP 的 CPU 练习'));
  paragraph(practice,'专家是一段正弦摆动，两帧的角度和角速度组成一个四维判别器输入。策略输出力矩，任务奖励衡量角度跟踪。策略和判别器各用一个优化器，风格奖励采用最小二乘形式。');
  paragraph(practice,'在 ppo_optimizer.step() 和 d_optimizer.step() 各停一次。前者更新 actor、critic 和 log_std，后者只更新风格判别器。这个例子只有一层隐藏单元。在下方的双隐藏层网络中，可以单独切换中间权重矩阵的优化器，比较 Muon 和 Adam。');
  practice.append(link('用 23 维策略对比 Adam 和 Muon','read.html?course=book-math#optimizer-ppo'));
  const download=link('下载单关节练习 ppo_amp_joint.py','examples/ppo_amp_joint.py');
  download.download='ppo_amp_joint.py';
  practice.append(download,el('pre','python -m pip install torch\npython ppo_amp_joint.py --iterations 160 --seed 7\npython ppo_amp_joint.py --iterations 160 --seed 7 --style-weight 0','rsl-code'));
  paragraph(practice,'后两条训练命令使用同一随机种子。第二次训练把风格权重置零。比较每次打印的 task、style 和两个 D 分数；原配置的 mixed 应等于 0.7 × task + 0.3 × style（显示值有四舍五入）。本例的默认权重的 CPU 复算在第 160 轮得到 task=0.8589、style=0.7511、mixed=0.8266。同一种子关闭风格项时，末批 task 接近 0。脚本仍会更新判别器，这一组只用于比较奖励的影响。');
}
renderEvidence(lesson);const practical=section('practical','工程实践');list(practical,lesson.practical,true);
if(studyReader)studyReader.renderPractice(lesson.study,{section,link});
if(type==='repo'){const papers=await json('papers.json?v=asi1');const related=papers.filter(p=>p.repo===key&&index.papers[p.id]);if(related.length){practical.append(el('h3','配套论文'));const cards=el('div',undefined,'related-cards');for(const p of related)cards.append(link(index.papers[p.id].titleZh,'read.html?paper='+p.id));practical.append(cards);}}
if(type!=='paper')gait?.addPractice(key,{section,link});
if(type==='course'&&['mujoco','actuator-sysid'].includes(key)){
  const links=el('div',undefined,'related-cards');
  links.append(link('MicroDuck 的 BAM 单摆实验','read.html?course=microduck-bam#replay'),
               link('M1 到 M6 的辨识与验证','read.html?paper=2410.08650'));
  practical.append(links);
}
}
if(type==='paper'&&key==='closing-the-loop')renderEvidence(lesson);
const sources=section('sources','来源'),ul=el('ul',undefined,'source-list');for(const source of lesson.sources||[]){const li=el('li'),a=link(source.label,source.url);try{a.append(el('small',new URL(source.url).hostname));}catch{}li.append(a);ul.append(li);}sources.append(ul);if(row.previous||row.next){
 const navigation=section('lessons','课程导航');
 const links=el('div',undefined,'related-cards');
 for(const [label,course] of [['上一章',row.previous],['下一章',row.next]])if(course)links.append(link(label+' · '+course.titleZh,'read.html?course='+course.id));
 navigation.append(links);
}
showReader(lesson.prereqs);
}
function renderEvidence(lesson){
 if(!lesson.evidence&&!lesson.limitations)return;
 const title=lesson.id==='closing-the-loop'?'模型对照与折算惯量':lesson.evidence?'实验与局限':'局限';
 const area=section('evidence',title);
 paragraph(area,lesson.evidence);
 if(lesson.inference){
   area.append(el('h3','读数与推算'));
   paragraph(area,lesson.inference);
 }
 if(lesson.evidence&&lesson.limitations)area.append(el('h3','局限'));
 paragraph(area,lesson.limitations,'callout source-note');
}
// Point each experiment to its prerequisites without duplicating the derivation.
function addPrerequisites(prereqs){
 const sections={
   'bode':['joint','pd','roots','response'],
   'first-order':['compare','pd','response'],
   'twin':['model','velocity','inertia','pd'],
   'actuator-sysid':['simulation','velocity','inertia','power'],
   'identification':['theory','velocity','gear'],
   'parallel-ankle':['torque','velocity','power'],
   'book-feedback':['simulation','pd','roots','response'],
   'book-modern-robotics':['simulation','velocity'],
   'book-underactuated':['simulation','inertia','quadratic'],
   'microduck-bam':['replay','inertia','power'],
   'isaac-sim':['bench','pd','response'],
   'mujoco':['motor','gear','pd'],
   'dynamics':['derive','quadratic'],
   'wbc':['floating','quadratic']
 };
 const names={velocity:'角速度与加速度',inertia:'转动惯量',power:'转矩与功率',gear:'惯量折算',quadratic:'速度二次项',pd:'单轴 PD',roots:'二次方程求根',response:'阶跃与超调'};
 const route=type==='paper'&&prereqs?.length
   ? [key==='closing-the-loop'?'jacobian':'equations',...prereqs]
   : type==='course'&&Object.hasOwn(sections,key)?sections[key]:null;
 if(route){
   const [id,...refs]=route;
   const target=$(id)?.querySelector('h2');
   if(target){
     const nav=el('div',undefined,'math-steps');
     nav.append(el('span','前置推导'));
     for(const ref of refs)nav.append(link(names[ref],'derive.html#'+ref));
     target.after(nav);
   }
 }
 $('article').addEventListener('click',e=>{
   const a=e.target.closest('a');
   if(!a||a.origin!==location.origin||a.pathname!==new URL('derive.html',location).pathname)return;
   const section=a.closest('section[id]');
   try{sessionStorage.setItem('notes-proof-return',JSON.stringify({source:location.search,section:section?.id}));}catch{}
 });
}
function showReader(prereqs){
  if(type==='paper')placeReview(key,$('article').dataset.scope);
  if(type==='course'&&['policy-io','export-policy','acceptance','twin','real-runtime','toolkit'].includes(key)){
    $('readingMeta').prepend(link('逐帧对照 · 找到首个偏差','compare.html?fault=swap&frame=7'));
  }
  addPrerequisites(prereqs);
  if(type==='course'&&['world-model','identification','actuator-sysid'].includes(key)){
    $('readingMeta').append(link('WMsysID · 世界模型辨识与负载适应','read.html?paper=2612.25700'));
  }
  if((type==='paper'&&key==='2508.08241')||(type==='repo'&&key==='HybridRobotics/whole_body_tracking')||
     (type==='course'&&['book-feedback','policy-io','motor-sizing','dynamics','actuator-sysid'].includes(key))){
    $('readingMeta').append(link('BeyondMimic · Kp 与 Kd 推导','read.html?course=beyondmimic-pd'));
  }
  const sample=$('article').querySelector('.b93-lesson,.transfer-body,.iq-scene');
  if(sample){
    const quick=sample.matches('.transfer-body')?sample.parentElement:sample;
    if(!quick.id)quick.id='b93-live';
    $('readingMeta').prepend(link('机器人实验','#'+quick.id));
    $('readingMeta').append(link('按部位选课','./#xuandun'));
  }
  savePosition=readerState({type,key,back:$('back'),article:$('article'),title:$('readerTitle').textContent});
  prepareCode($('article'),key);
  for (const panel of $('article').querySelectorAll('figure.file-view[id],#calculation')) {
    const label = panel.id==='calculation' ? '计算示例' : panel.id==='workshop-files' ? '完整源码' :
      panel.id==='upstream' ? '仓库源码' : panel.querySelector('.file-bar span')?.textContent;
    if (label) $('readingMeta').append(link(label, '#'+panel.id));
  }
  $('loading').hidden=true;$('reader').hidden=false;markState();mathRender();if(!window.katex)window.addEventListener('load',mathRender,{once:true});
  attachStudy(type,key,$('article'),$('formulaRail'));
  if(key==='2612.03747'||key==='asimovinc/cyclotron'){
    $('readingMeta').prepend(link('Sim2Real 动画','./#sim2real'),
      type==='paper'?link('Cyclotron 源码导读','read.html?repo=asimovinc%2Fcyclotron'):link('Asimov 1 论文笔记','read.html?paper=2612.03747'));
  }
  window.dispatchEvent(new Event('lesson-ready'));
  readProgress();
  window.addEventListener('scroll',readProgress,{passive:true});
  window.addEventListener('resize',()=>{lastSection=null;readProgress();});
  const target=location.hash&&document.getElementById(location.hash.slice(1));
  // The formula index already opens any closed details and centers the target.
  if(target&&!target.matches('[data-tex]'))requestAnimationFrame(()=>target.scrollIntoView());
}
// Continue rendering when an old bookmark only changes the section on this page.
if(type==='course'&&key==='acceptance'&&['#simulation','#b93-live'].includes(location.hash)){
 history.replaceState(history.state,'','#calculation');
}
if(type==='course'&&(key==='faults'||(key==='toolkit'&&location.hash==='#model')))location.replace('./#tools');
else main().catch(error=>{
 $('markRead').hidden=$('font').hidden=true;
 const p=el('p',error.message),a=link('浏览基础课程','./#roadmap'),b=link('打开资料库','./#index');
 $('loading').replaceChildren(el('h2','暂时无法打开内容'),p,a,'　',b);
});
