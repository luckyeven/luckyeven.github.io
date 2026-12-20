import {pathsB93,lessonsB93} from './b93-path.js?v=pd1';
import {courses,topics,tools,experiments,problems,courseURL,indexRows,lookup} from './engineering.js?v=pd1';
import {recent,saveReturn} from './study-state.js?v=eng2';

const $=id=>document.getElementById(id);
function el(tag,txt,cls){const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x;}
function link(href,label,cls){
  const a=el('a',label,cls);a.href=href;
  if(a.protocol==='https:'&&a.origin!==location.origin){a.target='_blank';a.rel='noopener noreferrer';}
  return a;
}
function switches(root,options,active,apply){
 root.replaceChildren(...options.map(label=>{
   const b=el('button',label);
   b.type='button';b.setAttribute('aria-pressed',String(label===active));
   b.onclick=()=>apply(label);return b;
 }));
}
const symbols=[
 'M16 3 29 10v13l-13 7-13-7V10zM3 10l13 7 13-7M16 17v13',
 'M4 23h24M7 23V12l9-7 9 7v11M12 23v-7h8v7',
 'M4 23h24M6 20l5-9 6 6 9-12M19 5h7v7',
 'M6 25l11-11M18 13l-1-6 6-3-1 5 5-1-3 6-6-1M4 27l2-2',
 'M3 17h6l3-9 6 17 4-12 3 4h4',
 'M5 7h8q3 0 3 4v16q0-4-3-4H5ZM27 7h-8q-3 0-3 4v16q0-4 3-4h8Z'
];
function badge(i){
 const box=el('span',undefined,'portal-icon tone-'+i),ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('aria-hidden','true');p.setAttribute('d',symbols[i]);svg.append(p);box.append(svg);return box;
}
for(const [i,[title,desc,href]] of [
 ['玄盾 3D','模型与关节限位','xuandun.html'],['训练到真机','环境、策略与部署','#training-chain'],['交互实验室','调参并观察响应','#labs'],
 ['工程工具箱','检查模型与日志','#tools'],['故障排查','对照七组异常','#cases'],['教材与笔记','公式推导与原书','#book-shelf']
].entries()){
 const a=link(href,undefined,'portal-tile');
 const copy=el('span');copy.append(el('strong',title),el('small',desc));a.append(badge(i),copy);$('gateways').append(a);
}
function cards(id,rows){
 $(id).replaceChildren(...rows.map((item,i)=>{
   const a=link(item.href,undefined,'portal-card');
   const head=el('div');head.append(el('span',item.kind||item.category||String(i+1).padStart(2,'0')),el('span','↗'));
   a.append(head,el('strong',item.title),el('span',item.desc));return a;
 }));
}
function b93Courses(group='全部'){
 const groups=['全部',...pathsB93.map(([name])=>name)];
 if(!groups.includes(group))group='全部';
 switches($('b93Groups'),groups,group,value=>{
   const u=new URL(location.href);
   if(value==='全部')u.searchParams.delete('subject');else u.searchParams.set('subject',value);
   history.replaceState(null,'',u);b93Courses(value);
 });
 const list=$('b93Cards');list.replaceChildren();
 for(const [name,items] of pathsB93){
   if(group!=='全部' && group!==name)continue;
   const title=el('h3',name),grid=el('div',undefined,'gates');
   for(const [i,[key,title,desc]] of items.entries()){
     const a=link('read.html?course='+key+'#b93-live',undefined,'portal-card');
     const head=el('div');head.append(el('span','练习 '+String(i+1).padStart(2,'0')),el('span','↗'));
     a.append(head,el('strong',title),el('span',desc));grid.append(a);
   }
   list.append(title,grid);
 }
}
const filters=['全部',...new Set(experiments.map(e=>e.category))];
function laboratory(filter){
 const selected=filters.includes(filter)?filter:'全部';
 switches($('labFilters'),filters,selected,label=>{
    const u=new URL(location.href);
    if(label==='全部')u.searchParams.delete('lab');else u.searchParams.set('lab',label);
    history.replaceState(null,'',u);laboratory(label);
 });
 cards('labList',experiments.filter(e=>selected==='全部'||e.category===selected));
}
cards('toolList',tools);cards('caseList',problems);
cards('newCourses',courses.filter(c=>c.anchor==='lab').map(c=>({...c,title:c.titleZh,desc:c.question,href:courseURL(c.id)})));
const paths={
 '入门学习':[['建立坐标系','book-modern-robotics'],['读四元数','humanoid-imu#quaternion'],['算一次逆动力学','dynamics#lab'],['计算 Kp 和 Kd','beyondmimic-pd'],['练习平衡','balance#lab'],['看一拍策略','policy-io#flow']],
 '强化学习':[['读观测张量','policy-io#tensor'],['训练第一条策略','rsl-rl'],['诊断 PPO','training-debug#lab'],['重定向动作','retarget#lab'],['复查 AMP','faults#amp'],['多步预测','world-model#lab']],
 '实机部署':[['核对模型','toolkit#model'],['对齐 ONNX','export-policy#code'],['确认并联映射','parallel-ankle#deploy'],['量化通信延迟','realtime#lab'],['比较两份日志','acceptance#simulation']]
};
let role='入门学习';
try{role=localStorage.getItem('notes-path')||role;}catch{}
function choose(label){
 role=Object.hasOwn(paths,label)?label:'入门学习';
 for(const [side,list] of [['chooseRole','suggestions'],['routeRole','rolePath']]){
   switches($(side),Object.keys(paths),role,choice=>{choose(choice);try{localStorage.setItem('notes-path',choice);}catch{}});
   $(list).replaceChildren(...paths[role].map(([txt,route],i)=>{
     const a=link(courseURL(...route.split('#')),undefined);a.append(el('span',String(i+1).padStart(2,'0')),el('strong',txt),el('span','→'));return a;
   }));
 }
 $('routeTitle').textContent=role==='入门学习'?'从零学习人形机器人':role+' · 建议顺序';
}
choose(role);
function resume(){
 const data=recent(),panel=$('lastStudy');
 panel.hidden=!data;if(!data)return;
 const url=new URL(data.href,location.href);url.searchParams.set('resume','1');
 const a=link(url.href,undefined);
 a.append(el('small','继续学习'),el('strong',data.title),el('span',data.section||'开篇'),el('b','→'));
 panel.replaceChildren(a);
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');if(!a)return;
 if(a.getAttribute('href')?.startsWith('#')&&location.search&&a.hash!==location.hash){
   if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();go(a.hash);}
 }else if(a.pathname.endsWith('/read.html'))saveReturn(a);
});
const groups=[['实验',experiments],['工具',tools],['故障',problems]];
const guides=Array.from(document.querySelectorAll('#training-chain a,#book-shelf a,#routeStages a'))
  .filter(a=>a.getAttribute('href').startsWith('read.html?course='))
  .map(a=>({title:a.textContent,href:a.getAttribute('href'),desc:a.closest('article')?.querySelector('h4')?.textContent||''}));
const entries=[...lessonsB93,...groups.flatMap(([kind,rows])=>rows.map(r=>({...r,kind}))),
  ...courses.map(c=>({title:c.titleZh,desc:c.intro,tags:c.keywords,href:courseURL(c.id),kind:'课程'})),
  ...[...topics,...guides].map(x=>({...x,kind:'课程'}))];
let searchRows=[],count=14,facet='全部',catalogReady=false;
function setIndex(rows){
 searchRows=indexRows(rows);
}
setIndex(entries);
document.addEventListener('notes-catalog',({detail})=>{
 const {papers,repos,communities,lessons}=detail;
 setIndex([...entries,
  ...papers.map(p=>({title:lessons.papers[p.id]?.titleZh||p.title,href:'read.html?paper='+encodeURIComponent(p.id),desc:p.title,tags:[p.authors,p.date,p.summary,p.id,p.category,p.repo].join(' '),kind:'研究'})),
  ...repos.map(p=>({title:p.repo,href:'read.html?repo='+encodeURIComponent(p.repo),desc:p.description,tags:lessons.repos[p.repo]?.titleZh,kind:'代码'})),
  ...communities.filter(p=>p.url?.startsWith('https://')).map(p=>({title:p.title,href:p.url,desc:p.description,tags:p.kind,kind:'社区'}))
 ]);
 catalogReady=true;if(!$('search').hidden)showResults(false);
});
function showResults(write=true){
 const text=$('findQuery').value.trim(),matches=text?lookup(searchRows,text):searchRows.filter(r=>r.kind==='实验').slice(0,8);
 const types=['全部',...new Set(matches.map(r=>r.kind))];
 if(!types.includes(facet)&&catalogReady)facet='全部';
 switches($('searchFilters'),types,facet,label=>{facet=label;count=14;showResults();});
 const rows=matches.filter(r=>facet==='全部'||r.kind===facet);
 $('searchInfo').textContent=(text?rows.length+' 条结果':'可先试试这些实验')+(!catalogReady?' · 研究资料载入中':'');
 if(write){
   const p=new URLSearchParams();
   if(text)p.set('q',text);if(facet!=='全部')p.set('kind',facet);if(count>14)p.set('n',count);
   history.replaceState(null,'',location.pathname+(p.size?'?'+p:'')+'#search');
 }
 $('searchItems').replaceChildren(...rows.slice(0,count).map(row=>{
   const a=link(row.href,undefined,'found');
   a.dataset.result=row.href;
   const group=el('span');group.append(el('strong',row.title));
   if(row.desc&&row.desc!==row.title)group.append(el('small',row.desc));
   a.append(el('b',row.kind),group,el('span','↗'));return a;
 }));
 if(!rows.length&&catalogReady)$('searchItems').append(el('p','换一个关键词，或试试「并联踝」「电机」「IMU」「步态」。'));
 $('showMore').hidden=count>=rows.length;
 if(!write&&catalogReady)restoreFocus($('searchItems'));
}
function restoreFocus(parent){
 const focus=new URLSearchParams(location.search).get('focus');
 const item=focus&&Array.from(parent.querySelectorAll('[data-result]')).find(n=>n.dataset.result===focus);
 if(item)requestAnimationFrame(()=>{item.scrollIntoView({block:'center'});item.focus({preventScroll:true});});
}
function go(hash,params=''){
 const url=location.pathname+(params?'?'+params:'')+hash;
 if(url!==location.pathname+location.search+location.hash)history.pushState(null,'',url);
 route();
}
function openFinder(text=''){
 go('#search',text?new URLSearchParams({q:text}).toString():'');
 $('findQuery').focus({preventScroll:true});
}
$('quickForm').onsubmit=e=>{e.preventDefault();openFinder($('quickQuery').value.trim());};
$('findForm').onsubmit=e=>{e.preventDefault();showResults();};
$('findQuery').oninput=()=>{count=14;facet='全部';showResults();};
$('showMore').onclick=()=>{count+=14;showResults();};
$('showSearch').onclick=()=>{if($('search').hidden)openFinder();else $('findQuery').focus();};
$('allSearch').onclick=e=>{e.preventDefault();e.stopPropagation();openFinder($('query').value.trim());};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('search').hidden){go('#home');$('showSearch').focus();return;}
 if(e.key==='/'&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.target.closest('input,textarea,select,[contenteditable]')){
   e.preventDefault();$('showSearch').click();
 }
});
const toggle=document.querySelector('.nav-toggle');
function showNav(open){
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'收起导航':'展开导航');
  $('navLinks').classList.toggle('is-open',open);
}
toggle.onclick=()=>showNav(toggle.getAttribute('aria-expanded')!=='true');
document.addEventListener('click',e=>{
 if(!toggle.contains(e.target))showNav(false);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape' && toggle.getAttribute('aria-expanded')==='true'){showNav(false);toggle.focus();}
});
const routeIds=['roadmap','training-chain','book-shelf','sim2real'];
const panes=['home','xuandun','labs','tools','cases','search','library',...routeIds];
const aliases={'gait-stage':'roadmap','control-response':'training-chain','walking-papers':'book-shelf','deploy-options':'training-chain',index:'library',repos:'library',papers:'library',communities:'library',sources:'library'};
function route(){
 const target=location.hash.slice(1);
 const tab=Object.hasOwn(aliases,target)?aliases[target]:panes.includes(target)?target:'home';
 for(const id of panes)$(id).hidden=id!==tab;
 $('course-nav').hidden=!routeIds.includes(tab);
 const nav=tab==='xuandun'?'labs':routeIds.includes(tab)?'roadmap':tab==='library'?'index':tab;
 for(const a of document.querySelectorAll('.head nav a,#course-nav a')){
   a.setAttribute('aria-current',String(a.hash==='#'+(a.closest('nav')?nav:tab)));
 }
 const p=new URLSearchParams(location.search);
 if(tab==='home')resume();
 if(tab==='xuandun')b93Courses(p.get('subject'));
 const selected=document.querySelector('.head nav [aria-current=true]');
 if(selected && selected.parentNode.scrollWidth>selected.parentNode.clientWidth){
   selected.parentNode.scrollLeft=selected.offsetLeft-selected.parentNode.offsetLeft-20;
 }
 if(tab==='labs')laboratory(p.get('lab'));
 if(tab==='search'){
   count=Math.max(14,Math.min(1000,parseInt(p.get('n'),10)||14));
   facet=p.get('kind')||'全部';$('findQuery').value=(p.get('q')||'').slice(0,100);showResults(false);
 }
 if(tab==='library')document.dispatchEvent(new Event('notes-library'));
 if(target&&target!==tab&&$(target)&&!['index','repos','papers','communities'].includes(target))$(target).scrollIntoView();
 else window.scrollTo(0,0);
}
for(const b of document.querySelectorAll('.counts [data-nav]'))b.onclick=()=>go('#'+b.dataset.nav);
addEventListener('hashchange',route);
addEventListener('popstate',route);
addEventListener('pageshow',e=>{if(e.persisted)resume();});
addEventListener('storage',e=>{
 if(!$('home').hidden&&(!e.key||e.key==='notes-recent-v2'))resume();
});
route();

// One second in trajectory time, shown over four seconds. No inference runs here.
async function intro(){
 const {poseFigure}=await import('./policy-figure.js?v=obs1');
 const fig=poseFigure(),tau=2*Math.PI,delay=.04;
 $('sketch').append(fig.svg);
 const q=t=>.46+.34*Math.sin(t*tau);
 const curve=lag=>Array.from({length:121},(_,i)=>(i?'L':'M')+(2+i/120*178).toFixed(2)+' '+(77-83*q(i/120-lag)).toFixed(2)).join(' ');
 $('goal').setAttribute('d',curve(0));$('actual').setAttribute('d',curve(delay));
 function joints(t){
   const a=Array(29).fill(0);
   for(const i of [0,1]){
     const u=t+i*.5;a[9+i]=q(u);a[i]=-.24-.38*Math.sin(u*tau-.62);
     a[13+i]=-a[i]-a[9+i];a[11+i]=.34*Math.sin(u*tau-.62);a[15+i]=i?-.15:.15;a[21+i]=-.38;
   }
   return a;
 }
 function show(t){
   const v=q(t-delay);
   $('kneeAngle').textContent=v.toFixed(3)+' rad';
   $('dot').setAttribute('cx',2+178*t);$('dot').setAttribute('cy',77-83*v);
   fig.draw({q:joints(t-delay),target:joints(t),view:.13});
   fig.svg.setAttribute('aria-label','左膝弯曲角滞后目标 40 毫秒的教学姿态');
 }
 let tick,elapsed=0;show(.22);
 function pause(){cancelAnimationFrame(tick);tick=0;$('preview').textContent=elapsed?'继续播放':'播放一周期';}
 $('preview').onclick=()=>{
   if(tick){pause();return;}
   const start=performance.now()-elapsed;
   function frame(now){
     if($('home').hidden||document.hidden){pause();return;}
     elapsed=Math.max(0,now-start);show(Math.min(1,elapsed/4000));
     if(elapsed>=4000){elapsed=0;pause();return;}
     tick=requestAnimationFrame(frame);
   }
   $('preview').textContent='暂停';tick=requestAnimationFrame(frame);
 };
}
intro();
