import {createLab} from './labs.js?v=reading2';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search);
const type=params.has('course')?'course':params.has('paper')?'paper':'repo',key=params.get(type);
const storeKey=type+':'+key;
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function link(text,href){const e=el('a',text);try{const u=new URL(href,location.href);if(['http:','https:'].includes(u.protocol))e.href=u.href;}catch{}if(e.origin!==location.origin){e.target='_blank';e.rel='noopener noreferrer';}return e;}
function paragraph(parent,text,cls){if(!text)return;const e=el('p',text,cls);parent.append(e);return e;}
function list(parent,items,ordered=false){if(!items?.length)return;const e=el(ordered?'ol':'ul');for(const item of items)e.append(el('li',typeof item==='string'?item:item.text));parent.append(e);return e;}
function section(id,title){const s=el('section');s.id=id;s.append(el('h2',title));$('article').append(s);const a=el('a',title);a.href='#'+id;$('toc').append(a);return s;}
async function json(url){const r=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('内容暂时无法载入');return r.json();}
function readState(){try{return JSON.parse(localStorage.getItem('humanoid-radar-read-v1'))||{};}catch{return{};}}
function markState(){const val=Boolean(readState()[storeKey]);$('markRead').textContent=val?'已读':'标记已读';$('markRead').setAttribute('aria-pressed',String(val));}
$('markRead').addEventListener('click',()=>{const s=readState();if(s[storeKey])delete s[storeKey];else s[storeKey]=new Date().toISOString();try{localStorage.setItem('humanoid-radar-read-v1',JSON.stringify(s));}catch{}markState();});
try{if(localStorage.getItem('humanoid-radar-large')==='true')document.body.classList.add('reader-large');}catch{}
$('font').addEventListener('click',()=>{document.body.classList.toggle('reader-large');try{localStorage.setItem('humanoid-radar-large',document.body.classList.contains('reader-large'));}catch{}$('font').setAttribute('aria-pressed',String(document.body.classList.contains('reader-large')));});
function renderEquations(lesson){if(!lesson.equations?.length)return;const s=section('equations','公式');for(const [i,eq]of(lesson.equations||[]).entries()){const box=el('div',undefined,'equation-card');box.append(el('h3',eq.label||'核心关系式'),el('div',eq.origin||'简化模型','equation-origin'));const math=el('div',eq.tex,'math-display');math.dataset.tex=eq.tex;box.append(math);if(eq.symbols?.length){const table=el('table',undefined,'symbol-table'),head=el('thead'),tr=el('tr');tr.append(el('th','符号'),el('th','含义与单位'));head.append(tr);table.append(head);const body=el('tbody');for(const row of eq.symbols){const tr=el('tr'),td=el('td',row[0]);td.dataset.inlineMath=row[0];tr.append(td,el('td',row[1]));body.append(tr);}table.append(body);box.append(table);}const details=el('details',undefined,'formula-details');details.open=true;details.append(el('summary','推导步骤'));list(details,eq.steps,true);box.append(details);if(eq.example){const example=el('div',undefined,'worked-example');example.append(el('strong','算例'));paragraph(example,eq.example);box.append(example);}paragraph(box,eq.caution,'callout source-note');s.append(box);}}
function renderCode(lesson,repoLesson,repo){const d=repoLesson||lesson;if(!repo&&!d.code&&!d.files?.length&&!lesson.codeNotes)return;const s=section('code',type==='course'?'代码示例':'源码');if(repo&&type!=='repo'){s.append(repoLesson?link('打开 '+repo+' 的完整代码导读','read.html?repo='+encodeURIComponent(repo)):link('查看配套仓库 '+repo,'https://github.com/'+repo));}if(d.code){paragraph(s,d.code.context);const win=el('div',undefined,'code-window');win.append(el('div','示例 · '+(d.code.language||'Python'),'code-caption'));const pre=el('pre'),code=el('code',d.code.sample);pre.append(code);win.append(pre);s.append(win);if(d.code.explanation?.length){for(const item of d.code.explanation){const p=el('div',undefined,'repo-step');p.append(el('h3',item.line),el('p',item.text));s.append(p);}}}
if(d.files?.length){const map=el('div',undefined,'code-map');for(const f of d.files){const box=el('div',undefined,'code-file');box.append(link(f.path,f.url));if(type!=='repo'||!d.method?.some(step=>step.text===f.description))paragraph(box,f.description);if(f.functions?.length)paragraph(box,'函数与符号：'+f.functions.join('、'));if(f.sha)box.append(el('small','版本 '+f.sha.slice(0,12)));map.append(box);}s.append(map);}else if(lesson.codeNotes){paragraph(s,lesson.codeNotes);}
}
function mathRender(){if(!window.katex)return;for(const e of document.querySelectorAll('[data-tex]'))try{katex.render(e.dataset.tex,e,{displayMode:true,throwOnError:false,strict:'ignore',trust:false});}catch{}for(const e of document.querySelectorAll('[data-inline-math]')){const t=e.dataset.inlineMath;if(/\\|_|\^|\{|=/.test(t))try{katex.render(t,e,{throwOnError:false,strict:'ignore',trust:false});}catch{}}}
function readProgress(){const total=document.documentElement.scrollHeight-innerHeight;const pct=total>0?Math.max(0,Math.min(100,scrollY/total*100)):100;$('progress').style.width=pct+'%';$('readingPosition').textContent='阅读进度 '+Math.round(pct)+'%';let active;for(const s of $('article').children)if(s.getBoundingClientRect().top<190)active=s.id;for(const a of $('toc').children)a.setAttribute('aria-current',String(a.hash==='#'+active));}
async function main(){if(!key)throw Error('没有指定论文或仓库，请从研究目录打开中文解读。');if(type==='course'&&key==='rsl-rl'){
  const {renderRslGuide}=await import('./rsl-guide.js');
  await renderRslGuide({section, link});
  showReader();
  return;
}
const index=await json('lessons/index.json');let lesson,row;
if(type==='course'&&key==='ppo-amp'){
  lesson=await json('amp-course.json');
  row={title:'PPO + Adversarial Motion Priors',category:'强化学习实战'};
}else if(type==='course'){
  const isBook=key.startsWith('book-');
  const courses=await json(isBook?'book-notes.json':'deployment-course.json?v=imu-review');
  const position=courses.findIndex(course=>course.id===key);
  if(position<0)throw Error('没有找到这节课。');
  lesson=courses[position];
  row={title:isBook?lesson.book+' · '+lesson.author:'',category:isBook?'教材笔记':'训练到真机',previous:courses[position-1],next:courses[position+1]};
}else{
  const entry=index[type==='paper'?'papers':'repos'][key];
  if(!entry)throw Error('这条内容尚未收录，请返回目录重新选择。');
  const [all,catalog]=await Promise.all([json('lessons/'+entry.file),json(type==='paper'?'papers.json':'repos.json')]);
  lesson=all.find(x=>(x.id||x.repo)===key);
  row=catalog.find(x=>(x.id||x.repo)===key);
}
if(!lesson||!row)throw Error('解读内容未找到，请返回目录重试。');document.title=lesson.titleZh+' · 具身智能笔记';$('back').href='./#'+(type==='course'?(key.startsWith('book-')?'book-shelf':key==='ppo-amp'?'roadmap':'training-chain'):type==='paper'?'papers':'repos');$('readerTitle').textContent=lesson.titleZh;$('originalTitle').textContent=row.title||row.repo||'';$('eyebrow').textContent=row.category;$('lead').textContent=lesson.intro;$('readingMeta').append(...(row.date?[el('span',row.date)]:[]));
if(lesson.bookUrl)$('readingMeta').append(link('在线原书',lesson.bookUrl));
if(type==='paper')$('readingMeta').append(link('论文原文',row.url));else if(type==='repo') $('readingMeta').append(link('GitHub 仓库','https://github.com/'+key));
if((type==='repo'&&key==='leggedrobotics/rsl_rl')||(type==='course'&&['isaac-lab','train-gait'].includes(key))){
  $('readingMeta').append(link('RSL-RL 分版本训练教程','read.html?course=rsl-rl'));
}
const overview=lesson.problem?section('problem','研究问题'):null;if(overview)paragraph(overview,lesson.problem);if(overview&&lesson.readingLevel==='abstract')paragraph(overview,'方法概述据论文摘要整理。公式和实验为配套示例。','callout source-note');if(overview&&lesson.readingLevel==='unavailable')paragraph(overview,'原文待核对，此处列出背景资料。','callout source-note');
const method=section('method','方法');for(const item of lesson.method||[]){if(item.title)method.append(el('h3',item.title));paragraph(method,item.text);}renderEquations(lesson);
if(lesson.equations?.length){const simulation=section('simulation','交互实验');if(lesson.demoNote)paragraph(simulation,lesson.demoNote,'callout source-note');for(const demo of lesson.demos||[lesson.demo])simulation.append(createLab(demo));}
let repo=type==='repo'?key:row.repo,repoLesson;
if(type==='paper'&&repo&&index.repos[repo]){try{const rs=await json('lessons/'+index.repos[repo].file);repoLesson=rs.find(x=>x.repo===repo);}catch{}}
renderCode(lesson,repoLesson,repo);
if(lesson.evidence||lesson.limitations){const evidence=section('evidence',lesson.evidence?'实验与局限':'局限');paragraph(evidence,lesson.evidence);if(lesson.evidence&&lesson.limitations)evidence.append(el('h3','局限'));paragraph(evidence,lesson.limitations,'callout source-note');}const practical=section('practical','工程实践');list(practical,lesson.practical,true);
if(type==='repo'){const papers=await json('papers.json');const related=papers.filter(p=>p.repo===key&&index.papers[p.id]);if(related.length){practical.append(el('h3','配套论文'));const cards=el('div',undefined,'related-cards');for(const p of related)cards.append(link(index.papers[p.id].titleZh,'read.html?paper='+p.id));practical.append(cards);}}
const sources=section('sources','来源'),ul=el('ul',undefined,'source-list');for(const source of lesson.sources||[]){const li=el('li'),a=link(source.label,source.url);try{a.append(el('small',new URL(source.url).hostname));}catch{}li.append(a);ul.append(li);}sources.append(ul);if(row.previous||row.next){
 const navigation=section('lessons','课程导航');
 const links=el('div',undefined,'related-cards');
 for(const [label,course] of [['上一章',row.previous],['下一章',row.next]])if(course)links.append(link(label+' · '+course.titleZh,'read.html?course='+course.id));
 navigation.append(links);
}showReader();}
function showReader(){$('loading').hidden=true;$('reader').hidden=false;markState();mathRender();if(!window.katex)window.addEventListener('load',mathRender,{once:true});readProgress();window.addEventListener('scroll',readProgress,{passive:true});window.addEventListener('resize',readProgress);if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView());}
main().catch(error=>{const p=el('p',error.message),a=link('返回研究目录','./');$('loading').replaceChildren(el('h2','暂时无法打开解读'),p,a);});
