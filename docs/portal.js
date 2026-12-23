import {installMaps} from './learning-maps.js';
import {mapAt} from './map-courses.js';
import {lessonAt} from './sm-route.js?v=1';
import {pathsB93,lessonsB93} from './b93-path.js?v=edit1';
import {courses,topics,tools,experiments,courseURL} from './engineering.js?v=atlas1';
import {attachSearch} from './search-ui.js?v=guide3';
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
 ['工程中心','机构分解与工程参数','engineering.html'],['教学机器人 3D','查看关节与限位','xuandun.html'],['物理实验','关节响应与接触力','physics.html'],
 ['模型下载','URDF 与网格','model/xuandun_b93.zip'],['关节参数','额定与峰值扭矩','engineering.html#drives'],['策略对比','选择训练框架与参考动作','replay.html']
].entries()){
 const a=link(href,undefined,'portal-tile');if(href.endsWith('.zip'))a.download='';
 const copy=el('span');copy.append(el('strong',title),el('small',desc));a.append(badge(i),copy);$('gateways').append(a);
}
function card(item){
 const a=link(item.href,undefined,'portal-card');
 a.append(el('strong',item.title),el('span',item.desc));
 return a;
}
function groupedCards(id,groups){
 const host=$(id);
 host.replaceChildren();
 for(const [title,items] of groups){
  if(!items.length)continue;
  const section=el('section'),grid=el('div',undefined,'gates');
  grid.append(...items.map(card));
  if(title)section.append(el('h3',title));
  section.append(grid);host.append(section);
 }
}
function b93Courses(group='全部'){
 const groups=['全部',...pathsB93.map(([name])=>name)];
 if(!groups.includes(group))group='全部';
 if(group!=='全部')$('partAll').open=true;
 switches($('b93Groups'),groups,group,value=>{
   const u=new URL(location.href);
   if(value==='全部')u.searchParams.delete('subject');else u.searchParams.set('subject',value);
   history.replaceState(null,'',u);b93Courses(value);
 });
 const list=$('b93Cards');list.replaceChildren();
 for(const [name,items] of pathsB93){
   if(group!=='全部' && group!==name)continue;
   const title=el('h3',name),grid=el('div',undefined,'gates');
   for(const [key,title,desc] of items)grid.append(card({href:'read.html?course='+key+'#b93-live',title,desc}));
   list.append(title,grid);
 }
}
const topicsForLabs=[...new Set(experiments.map(e=>e.category))];
const filter=$('labFilters');
filter.append(new Option('全部主题',''),...topicsForLabs.map(t=>new Option(t,t)));
filter.onchange=()=>{
 const u=new URL(location.href);
 if(filter.value)u.searchParams.set('lab',filter.value);else u.searchParams.delete('lab');
 if(u.hash==='#delay-lab')u.hash='labs';
 history.replaceState(null,'',u);
 laboratory(filter.value);
};
function laboratory(value){
 const selected=topicsForLabs.includes(value)?value:'';
 filter.value=selected;
 const demo=$('delay-lab');
 demo.hidden=!!selected&&selected!=='建模与控制';
 if(demo.hidden)demo.open=false;
 groupedCards('labList',topicsForLabs.filter(t=>!selected||selected===t)
  .map(t=>[selected?'':t,experiments.filter(e=>e.category===t)]));
}
const toolsByTopic=new Map([
 ['电机与机构',['motor-sizing','parallel-ankle']],
 ['关节控制',['beyondmimic-pd','twin','bode']],
 ['传感、通信与策略',['humanoid-imu','toolkit']]
]);
const toolGroups=new Map([...toolsByTopic.keys()].map(name=>[name,[]]));
for(const tool of tools){
 const course=new URL(tool.href,location.href).searchParams.get('course');
 const label=[...toolsByTopic].find(([,ids])=>ids.includes(course))?.[0]||'其他工具';
 if(!toolGroups.has(label))toolGroups.set(label,[]);
 toolGroups.get(label).push(tool);
}
groupedCards('toolList',toolGroups);
groupedCards('newCourses',[['',courses.filter(c=>c.anchor==='lab'&&c.id!=='beyondmimic-pd')
 .map(c=>({title:c.titleZh,desc:c.question,href:courseURL(c.id)}))]]);
const paths={
 '入门学习':[['建立坐标系','book-modern-robotics'],['读四元数','humanoid-imu#quaternion'],['算一次逆动力学','dynamics#lab'],['计算 Kp 和 Kd','beyondmimic-pd'],['练习平衡','balance#lab'],['看一拍策略','policy-io#flow']],
 '强化学习':[['读观测张量','policy-io#tensor'],['训练第一条策略','rsl-rl'],['诊断 PPO','training-debug#lab'],['重定向动作','retarget#lab'],['对照 AMP 示范','ppo-amp#b93-live'],['多步预测','world-model#lab']],
 '实机部署':[['核对关节映射','robot-model#b93-contract'],['对齐 ONNX','export-policy#code'],['确认并联映射','parallel-ankle#deploy'],['量化通信延迟','realtime#lab'],['计算跟踪误差','acceptance#calculation']]
};
let role='入门学习';
try{role=localStorage.getItem('notes-path')||role;}catch{}
function choose(label){
 role=Object.hasOwn(paths,label)?label:'入门学习';
 {
   const side='chooseRole',list='suggestions';
   switches($(side),Object.keys(paths),role,choice=>{choose(choice);try{localStorage.setItem('notes-path',choice);}catch{}});
   $(list).replaceChildren(...paths[role].map(([txt,route],i)=>{
     const a=link(courseURL(...route.split('#')),undefined);a.append(el('span',String(i+1).padStart(2,'0')),el('strong',txt),el('span','→'));return a;
   }));
 }

}
choose(role);
function resume(){
 const data=recent(),panel=$('lastStudy');
 panel.hidden=!data;if(!data)return;
 const url=new URL(data.href,location.href);url.searchParams.set('resume','1');
 const a=link(url.href,undefined);
 a.append(el('small','上次阅读'),el('strong',data.title),el('span',data.section||'开篇'),el('b','→'));
 panel.replaceChildren(a);
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');if(!a)return;
 if(a.classList.contains('library-global')&&a.origin===location.origin&&!e.defaultPrevented&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
   e.preventDefault();go(a.hash,a.search.slice(1));
 }else if(a.getAttribute('href')?.startsWith('#')&&location.search&&a.hash!==location.hash){
   if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();go(a.hash);}
 }else if(a.pathname.endsWith('/read.html'))saveReturn(a);
});
const groups=[['实验',experiments],['工具',tools]];
const guides=Array.from(document.querySelectorAll('#training-chain a,#book-shelf a,#routeStages .path-row h4 a'))
  .filter(a=>a.getAttribute('href').startsWith('read.html?course='))
  .map(a=>({title:a.textContent,href:a.getAttribute('href'),desc:a.closest('article')?.querySelector('h4')?.textContent||''}));
const entries=[...lessonsB93,...groups.flatMap(([kind,rows])=>rows.map(r=>({...r,kind}))),
  ...courses.map(c=>({title:c.titleZh,desc:c.intro,tags:c.keywords,href:courseURL(c.id),kind:'课程'})),
  ...[...topics,...guides].map(x=>({...x,kind:'课程'}))];
const showSearch=attachSearch(entries,go);
function go(hash,params='',{replace=false,state=null}={}){
 const url=location.pathname+(params?'?'+params:'')+hash;
 if(url!==location.pathname+location.search+location.hash)history[replace?'replaceState':'pushState'](state,'',url);
 route();
}
// Primary navigation shares the same URLs on touch and desktop layouts.
const dock=document.querySelector('.site-dock');
const icons=[
 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16',
 'M3 4q5-2 9 1 4-3 9-1v16q-5-2-9 1-4-3-9-1ZM12 5v16',
 'M9 3h6m-5 0v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M7 14h10',
 'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM8 7V4h8v3M2 12h20M10 12v2h4v-2',
 'M4 3v18M9 3v18M13 5l5-1 3 16-5 1ZM4 7h5M4 17h5'
];
for(const [i,a] of [...$('navLinks').children].entries()){
 const b=link(a.hash,['地图','课程','实验','工具','资料'][i]);
 b.setAttribute('aria-label',a.textContent);
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 path.setAttribute('d',icons[i]);svg.append(path);b.prepend(svg);dock.append(b);
}
const routeIds=['roadmap','training-chain','book-shelf','sim2real'];
const renderMaps=installMaps(go);
const panes=['maps','mapRoute','smReader','home','xuandun','labs','tools','search','library',...routeIds];
const chapterLinks=[...document.querySelectorAll('.chain-nav a')];
const chapters=chapterLinks.map(a=>$(a.hash.slice(1)));
const sectionRoutes=Object.fromEntries(chapters.map(s=>[s.id,'training-chain']));
let frame=0,previous=-1;
function updateChapter(){
 frame=0;
 if($('training-chain').hidden)return;
 const edge=Math.max(chapterLinks[0].parentElement.getBoundingClientRect().bottom+32,
   (parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingTop)||0)+
   (parseFloat(window.getComputedStyle(chapters[0]).scrollMarginTop)||0)+2);
 let active=0;
 chapters.forEach((s,i)=>{if(s.getBoundingClientRect().top<=edge)active=i;});
 if(window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2)active=chapters.length-1;
 if(active===previous)return;
 previous=active;
 chapterLinks.forEach((a,i)=>i===active?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
}
function trackChapter(){
 if(!frame&&!$('training-chain').hidden)frame=requestAnimationFrame(updateChapter);
}
addEventListener('scroll',trackChapter,{passive:true});
addEventListener('resize',trackChapter);
const simSections=Array.from(document.querySelectorAll('#asi-case > section'),s=>s.id);
let simReady;
function showSimGuide(target){
  // Only load the three interactive experiments when this tutorial is visited.
  if(!simReady){
    const styles=['asimov','asimov-ankle','asimov-time'].map(name=>new Promise(resolve=>{
      const css=document.createElement('link');
      css.rel='stylesheet';css.href=name+'.css'+(name==='asimov'?'?v=3':'');
      css.onload=css.onerror=resolve;document.head.append(css);
    }));
    simReady=Promise.all([import('./asimov.js?v=2'),...styles]).then(([lesson])=>{
      lesson.mountGuide($('asi-case'));
      $('asi-status').hidden=true;
    });
  }
  simReady.then(()=>{
    if(location.hash==='#'+target && simSections.includes(target))$(target).scrollIntoView();
  }).catch(error=>{
    $('asi-status').textContent='动画未能加载。请刷新重试，或先打开上方的论文笔记和代码导读。';
    console.error(error);
  });
}
const aliases={...sectionRoutes,...Object.fromEntries(simSections.map(id=>[id,'sim2real'])),smMore:'home','delay-lab':'labs','gait-stage':'roadmap','walking-papers':'book-shelf',index:'library',repos:'library',papers:'library',communities:'library',sources:'library'};
let routedURL;
function route(event){
 // Traversal between fragments can send popstate and then hashchange.
 // A second scroll reset would undo the map's saved reading position.
 if(event?.type==='hashchange'&&routedURL===location.href)return;
 if(location.hash==='#cases')history.replaceState(null,'',location.pathname+'#tools');
 routedURL=location.href;
 const target=location.hash.slice(1);
 if(target==='roadmap')document.dispatchEvent(new Event('study-roadmap'));
 const lesson=lessonAt('#'+target)>=0;
 const map=mapAt(location.hash);
 const tab=lesson?'smReader':map&&!map.course.sm?'mapRoute':Object.hasOwn(aliases,target)?aliases[target]:
   !['smReader','mapRoute'].includes(target)&&panes.includes(target)?target:'maps';
 document.body.dataset.pane=tab;
 for(const id of panes)$(id).hidden=id!==tab;
 document.documentElement.classList.remove('route-pending');
 $('quickForm').hidden=tab==='search';
 $('course-nav').hidden=!routeIds.includes(tab);
 $('lab-nav').hidden=!['labs','xuandun'].includes(tab);
 const nav=['home','mapRoute','smReader'].includes(tab)?'maps':tab==='xuandun'?'labs':routeIds.includes(tab)?'roadmap':tab==='library'?'index':tab;
 for(const a of document.querySelectorAll('.head nav a,#course-nav a,#lab-nav a,.site-dock a')){
   a.setAttribute('aria-current',String(a.hash==='#'+(a.closest('nav')?nav:tab)));
 }
 const p=new URLSearchParams(location.search);
 if(tab==='training-chain'){
   trackChapter();
   if(!$('chainPlot').childElementCount)import('./step-plot.js?v=2')
     .then(({drawResponse})=>drawResponse($('chainPlot'),.2,2,true))
     .catch(()=>{$('chainPlot').textContent='惯量加倍后，超调从 16.3% 增至 30.5%。';});
 }
 const keepMapPosition=renderMaps(tab,map);
 if(tab==='home')resume();
 if(tab==='smReader'){document.dispatchEvent(new Event('study-project'));return;}
 if(target==='delay-lab')$('delay-lab').open=true;
 if(tab==='xuandun')b93Courses(p.get('subject'));
 const selected=document.querySelector('.head nav [aria-current=true]');
 if(selected && selected.parentNode.scrollWidth>selected.parentNode.clientWidth){
   selected.parentNode.scrollLeft=selected.offsetLeft-selected.parentNode.offsetLeft-20;
 }
 if(tab==='labs')laboratory(target==='delay-lab'?'':p.get('lab'));
 if(tab==='search'){
   showSearch(p);
   document.dispatchEvent(new Event('notes-search'));
 }
 if(target==='sources')$('sources').open=true;
 if(tab==='library')document.dispatchEvent(new Event('notes-library'));
 if(tab==='sim2real'){
   if(target===tab)window.scrollTo(0,0);
   showSimGuide(target);
 }
 else if(target&&target!==tab&&$(target)&&!['index','repos','papers','communities'].includes(target))$(target).scrollIntoView();
 else if(!keepMapPosition)window.scrollTo(0,0);
 document.dispatchEvent(new Event('study-project'));
}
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
 const fig=poseFigure(),tau=2*Math.PI;let delay=.04,phase=.22;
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
   phase=t;const v=q(t-delay);
   $('kneeAngle').textContent=v.toFixed(3)+' rad';
   $('dot').setAttribute('cx',2+178*t);$('dot').setAttribute('cy',77-83*v);
   fig.draw({q:joints(t-delay),target:joints(t),view:.13});
   fig.svg.setAttribute('aria-label','左膝延迟 '+Math.round(delay*1000)+' 毫秒的教学姿态');
 }
 let tick,elapsed=0;
 const slider=$('delaySteps');
 slider.oninput=()=>{
   const n=Number(slider.value);
   delay=n*.02;
   $('actual').setAttribute('d',curve(delay));
   $('delayReadout').textContent=n+' 拍 · '+(20*n)+' ms';
   $('delayMath').textContent='相位滞后 '+(360*delay).toFixed(1)+'°，最大角度差约 '+(2*.34*Math.sin(Math.PI*delay)*180/Math.PI).toFixed(1)+'°。';
   show(phase);
 };
 slider.oninput();
 $('delay-lab').addEventListener('toggle',()=>{if(!$('delay-lab').open)pause()});
 function pause(){cancelAnimationFrame(tick);tick=0;$('preview').textContent=elapsed?'继续播放':'播放一个周期';}
 $('preview').onclick=()=>{
   if(tick){pause();return;}
   const start=performance.now()-elapsed;
   function frame(now){
     if($('labs').hidden||document.hidden){pause();return;}
     elapsed=Math.max(0,now-start);show(Math.min(1,elapsed/4000));
     if(elapsed>=4000){elapsed=0;pause();return;}
     tick=requestAnimationFrame(frame);
   }
   $('preview').textContent='暂停';tick=requestAnimationFrame(frame);
 };
}
intro();
