// Store navigation, section and explicitly adjusted numerical sliders only.
// Never read local file names, text boxes, model bytes, telemetry, or comments.
const lastKey='notes-recent-v2', routeKey='notes-return-v1';
export const courseKey=(type,id)=>type==='paper'&&id==='closing-the-loop'?'course:parallel-ankle':type+':'+id;
export function isRead(state,type,key){
 const id=courseKey(type,key);
 return Boolean(state?.[id]||(id==='course:parallel-ankle'&&state?.['paper:closing-the-loop']));
}
export function recent(){
  try{
    const r=JSON.parse(localStorage.getItem(lastKey));
    if(r&&/^read\.html\?(course|paper|repo)=/.test(r.href)&&typeof r.title==='string')return r;
  }catch{}
}
export function saveReturn(anchor){
  try{
    const target=new URL(anchor.href);
    if(target.origin!==location.origin||!target.pathname.endsWith('/read.html'))return;
    const url=new URL(location.href);
    const card=anchor.closest('[data-result]');
    if(card)url.searchParams.set('focus',card.dataset.result);
    sessionStorage.setItem(routeKey,JSON.stringify({reader:target.search,source:url.search+url.hash}));
  }catch{}
}
export function readerState({type,key,back,article,title}){
  try{
    const rec=JSON.parse(sessionStorage.getItem(routeKey));
    if(rec?.reader===location.search&&typeof rec.source==='string'&&/^[?#]|^$/.test(rec.source))
      back.href='./'+rec.source;
  }catch{}
  const id=courseKey(type,key);
  const sliderKey='notes-sliders-v1:'+id;
  const sliderIds=new Map();
  if(type==='course'&&!['toolkit','faults','acceptance','twin'].includes(key)){
    for(const s of article.children){
      [...s.querySelectorAll('input[type=range]')].forEach((r,i)=>{
        if(r.closest('.file-view,.tk-panel')||r.disabled)return;
        const label=r.getAttribute('aria-label')||r.id;
        if(!label||/回放|时刻|进度|时间轴|帧号|播放位置/.test(label))return;
        sliderIds.set(r,s.id+'|'+i+'|'+label);
      });
    }
  }
  let prefs={};
  try{prefs=JSON.parse(localStorage.getItem(sliderKey))||{};}catch{}
  const resume=recent();
  if(resume?.id===id&&new URLSearchParams(location.search).get('resume')==='1'){
    for(const [r,name] of sliderIds){
      const v=prefs[name];
      if(Number.isFinite(v)&&v>=Number(r.min||0)&&v<=Number(r.max||100)){
        r.value=v;r.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }
  }
  article.addEventListener('input',e=>{
    if(!e.isTrusted||!sliderIds.has(e.target))return;
    prefs[sliderIds.get(e.target)]=e.target.valueAsNumber;
    try{localStorage.setItem(sliderKey,JSON.stringify(prefs));}catch{}
  });
  let timer=0,last='',next;
  function commit(){
    clearTimeout(timer);
    if(next)try{localStorage.setItem(lastKey,JSON.stringify(next));}catch{}
  }
  addEventListener('pagehide',commit);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)commit();});
  return active=>{
    const section=active&&document.getElementById(active);
    const hash=section&&article.contains(section)?'#'+active:'';
    const search=new URLSearchParams(location.search);search.delete('resume');
    const href='read.html?'+search+hash;
    if(href===last)return;
    last=href;
    next={href,id,title,section:section?.querySelector('h2')?.textContent||''};
    clearTimeout(timer);timer=setTimeout(commit,280);
  };
}
