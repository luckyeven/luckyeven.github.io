// The state of a simulation lives in its URL. Section jumps never rewrite it.
const $=selector=>document.querySelector(selector);
const body=document.body;
const button=(name,cls)=>{
 const b=document.createElement('button');
 b.type='button';b.className=cls;b.textContent=name;return b;
};
function siteNavigation(){
 const head=$('header .reader-tools,.eng-header nav,.lab-header .head-actions,.phys-head,#studio header,.sf-replay>header nav');
 if(!head)return;
 const menu=button('','sf-menu');
 menu.setAttribute('aria-label','打开站点导航');
 menu.setAttribute('aria-haspopup','dialog');
 menu.title='站点导航';
 menu.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
 head.append(menu);
 const routes=[
  ['学习',[['./#home','项目地图'],['./#roadmap','基础课程'],['./#training-chain','训练到真机'],['./#xuandun','按部位选课']]],
  ['教学机器人',[['xuandun.html','整机 3D'],['engineering.html','工程中心'],['physics.html','物理实验'],['motions.html','动作室'],['replay.html','策略对比'],['./#sm-8','Sim2Sim 验收']]],
  ['资料与工具',[['./#index','资料库'],['./#search','全站搜索'],['./#labs','交互实验'],['./#tools','工具箱'],['compare.html','部署逐帧对照']]]
 ];
 let dialog;
 menu.addEventListener('click',()=>{
  if(!dialog){
   dialog=document.createElement('dialog');dialog.className='sf-dialog';
   dialog.setAttribute('aria-labelledby','sf-nav-title');
   dialog.innerHTML='<div class="sf-heading"><h2 id="sf-nav-title">站点导航</h2><button type="button" aria-label="关闭导航" autofocus>×</button></div>';
   dialog.querySelector('button').onclick=()=>dialog.close();
   for(const [name,links] of routes){
    const h=document.createElement('h3');h.textContent=name;
    const nav=document.createElement('nav');nav.setAttribute('aria-label',name);
    for(const [href,title] of links){
     const a=document.createElement('a');a.href=href;a.textContent=title;
     if(href==='replay.html'&&($('#frameworkPicker')?.hidden||$('#studio #replay'))){
      a.dataset.frameworkPicker='';
     }else if(a.pathname===location.pathname){
      a.href=location.href;a.setAttribute('aria-current','page');
      a.onclick=e=>{e.preventDefault();dialog.close()};
     }
     nav.append(a);
    }
    dialog.append(h,nav);
   }
   const theme=$('#studio header .theme-toggle');
   if(theme){
    const change=button(theme.title,'sf-mode');
    change.onclick=()=>theme.click();
    new MutationObserver(()=>{change.textContent=theme.title}).observe(theme,{attributes:true,attributeFilter:['title']});
    dialog.append(change);
   }
   dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
   });
   dialog.addEventListener('keydown',e=>e.stopPropagation());
   body.append(dialog);
  }
  const picker=dialog.querySelector('[data-framework-picker]');
  if(picker)picker.href=$('#frameworkSwitch, #studio #replay').href;
  dialog.showModal();
 });
}
// On a phone the active heading opens the same chapter chooser as the dock.
// Keep the original anchors alive for deep links, progress and formula selection.
function outline(){
 const nav=$('#toc,.proof-nav');
 const dock=$('.desk-index');
 if(!nav||!dock||!nav.firstElementChild)return false;
 const strip=button('','sf-here');
 strip.setAttribute('aria-haspopup','dialog');
 strip.innerHTML='<small></small><span></span>';
 const display=()=>{
  const row=nav.querySelector('[aria-current]:not([aria-current=false])')||nav.firstElementChild;
  if(!row)return;
  const n=[...nav.children].indexOf(row)+1;
  strip.querySelector('small').textContent=String(n).padStart(2,'0')+' / '+nav.childElementCount;
  strip.querySelector('span').textContent=row.textContent;
  strip.setAttribute('aria-label','打开章节目录，当前第 '+n+' 节，'+row.textContent);
 };
 strip.onclick=()=>dock.click();
 nav.before(strip);
 body.classList.add('sf-reading');
 display();
 new MutationObserver(display).observe(nav,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-current']});
 return true;
}
function reader(){
 if(!outline())return;
 const back=$('#back');
 if(!back)return;
 // readerState restores the originating location when arriving from a search or lesson.
 const locations={home:'项目地图',roadmap:'基础课程','training-chain':'训练到真机',
  xuandun:'按部位选课',labs:'交互实验',tools:'工具箱',
  search:'全站搜索',papers:'论文库',repos:'开源库',index:'资料库','book-shelf':'书架'};
 const id=back.hash.slice(1);
 const name=Object.hasOwn(locations,id)?locations[id]:(/^sm-[1-8]$/.test(id)?'项目课程':'上一页');
 back.textContent=name;
 back.setAttribute('aria-label','返回'+name);
 // Keep the experiment, original publication and version picker visible.
 const meta=$('#readingMeta');
 const links=[...meta.querySelectorAll(':scope > a')];
 const extra=meta.querySelector('.study-links');
 if(links.length<=3&&!extra)return;
 const keep=new Set(links.filter(a=>/^(论文原文|作者原文|GitHub 仓库|在线原书)$/.test(a.textContent)));
 for(const a of links)if(keep.size<2)keep.add(a);
 const rest=links.filter(a=>!keep.has(a));
 if(!rest.length)return;
 const group=extra||document.createElement('details');
 if(!extra){
  group.className='study-links';
  group.append(document.createElement('summary'),document.createElement('div'));meta.append(group);
 }
 const list=group.querySelector('div');
 list.prepend(...rest);
 group.querySelector('summary').textContent='关联资料 · '+list.childElementCount;
}
function jumps(){
 const sets=[
  ['.workstation',[['.lab-machine','观察模型'],['.inspector','调节关节'],['.about-model','图层说明']]],
  ['.rig',[['.phys-view','仿真视图'],['.phys-settings','实验参数'],['.phys-trace','响应曲线'],['.phys-info','实验条件']]],
  ['.c-grid',[['.c-diagnosis','选择故障'],['.c-chart','对比曲线'],['.c-flow','定位差异'],['.c-notes','复算方法']]]
 ];
 for(const [root,items] of sets){
  const el=$(root);if(!el)continue;
  const nav=document.createElement('nav');nav.className='sf-jumps';nav.setAttribute('aria-label','本页分区');
  const targets=items.map(([selector,name],i)=>{
   const target=$(selector),b=button(name,'sf-jump');
   b.onclick=()=>{
    if(target.matches('details'))target.open=true;
    target.scrollIntoView({block:'start'});
    if(!target.hasAttribute('tabindex'))target.tabIndex=-1;
    target.focus({preventScroll:true});
   };
   nav.append(b);
   return target;
  });
  el.before(nav);
  let ticking=false,current=-1;
  function update(){
   ticking=false;
   if(!nav.offsetHeight)return;
   const line=nav.getBoundingClientRect().bottom+60;
   const active=scrollY+innerHeight>=document.documentElement.scrollHeight-3?targets.length-1:
    targets.reduce((a,t,i)=>t.getBoundingClientRect().top<=line?i:a,0);
   if(active===current)return;
   if(current>=0)nav.children[current].removeAttribute('aria-current');
   nav.children[active].setAttribute('aria-current','location');
   current=active;
  }
  const schedule=()=>{if(!ticking){requestAnimationFrame(update);ticking=true}};
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule,{passive:true});
  new ResizeObserver(schedule).observe(nav);
  update();
  break;
 }
}
siteNavigation();
if($('#reader[hidden]'))addEventListener('lesson-ready',()=>queueMicrotask(reader),{once:true});
else reader();
jumps();
