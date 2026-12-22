import {catalogIndex,findGroups} from './search-engine.js?v=guide3';

const $=id=>document.getElementById(id);
function elem(tag,cls,text){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
}
function action(label,callback,cls=''){
  const button=elem('button',cls,label);
  button.type='button';button.onclick=callback;return button;
}
function destination(href,label,cls){
  const a=elem('a',cls,label);a.href=href;
  if(a.origin!==location.origin){a.target='_blank';a.rel='noopener noreferrer';}
  return a;
}
const historyKey='notes-session-search-v1';
function recentQueries(){
  try{
    const raw=JSON.parse(sessionStorage.getItem(historyKey));
    if(Array.isArray(raw))return raw.filter(x=>typeof x==='string'&&x.length<=100).slice(0,5);
  }catch{}
  return [];
}
const samples=['过阻尼','左膝','并联踝','Kp Kd','PPO','四元数'];
const kindOrder=['课程','关节','实验','工具','故障','教学机器人','章节','研究','代码','社区'];
const tagName=kind=>kind==='章节'?'小节':kind;
function renderGroup(group,filter,terms){
  const row=filter==='全部'||filter==='课程'?group.match:
    [group.match,...group.others].find(x=>x.kinds.has(filter))||group.match;
  const article=elem('article','result-entry');
  article.dataset.result=group.href;
  article.dataset.kind=row.kind;
  const course=group.href.startsWith('read.html?course=');
  const link=destination(row.href,undefined,'found');
  link.dataset.result=row.href;
  const copy=elem('span','found-copy');
  const generic=row.kind==='章节'&&row.courseTitle&&/^(公式|方法|课程导航|工程实践|来源|交互实验|参考资料|小测|课后自测|更多实验)$/.test(row.title);
  const title=elem('strong','found-title',generic?row.courseTitle:row.title);
  copy.append(title);
  const subtitle=generic?[row.title,row.headings?.split('|')[0]].filter(Boolean).join(' · '):course&&row.courseTitle&&row.title!==row.courseTitle?row.courseTitle:row.desc;
  if(subtitle&&subtitle!==title.textContent)copy.append(elem('small',row.joint?'found-joint':'',subtitle));
  const jump=elem('span','found-open',row.joint?'整机 3D ↗':link.target?'↗':'→');
  link.append(elem('b','found-kind',tagName(row.kind)),copy,jump);
  article.append(link);
  const more=new Map();
  const add=(href,label)=>{
    if(href!==row.href&&!more.has(href))more.set(href,label);
  };
  if(row.joint)for(const [label,href] of row.related)add(href,label);
  if(group.href==='motions.html'){
    for(const clip of group.others)add(clip.href,clip.title);
    add(group.href,'全部动作');
  }
  if(course){
    const candidates=[group.match,...group.others];
    // A matching chapter may double as a lab. Keep its original destination
    // and provide direct access to the complete lesson.
    for(const r of candidates){
      if(r.href===group.href)continue;
      let title=r.heading||r.title;
      if(r.kind==='教学机器人')title='教学机器人联动';
      if(r.href.endsWith('#lab')&&r.kind==='实验')title='交互实验';
      add(r.href,title);
    }
    add(group.href,'完整课程');
  }
  if(more.size){
    const links=elem('div','found-related');
    for(const [href,label] of more){
      const a=destination(href,label);
      a.dataset.result=href;
      links.append(a);
    }
    // Keep the route restored by the reader accessible even if initially folded.
    if(links.children.length>4){
      const extra=elem('details','found-extra');
      extra.append(elem('summary','','更多入口 · '+(links.children.length-3)));
      while(links.children.length>3)extra.append(links.children[3]);
      links.append(extra);
    }
    article.append(links);
  }
  // Mark literal words only, preserving punctuation, exact case and safe DOM text.
  if(terms){
    for(const node of copy.children){
      const text=node.textContent,i=text.toLowerCase().indexOf(terms.toLowerCase());
      if(i<0)continue;
      node.replaceChildren(text.slice(0,i),elem('mark','',text.slice(i,i+terms.length)),text.slice(i+terms.length));
    }
  }
  return article;
}

export function attachSearch(entries,go){
  const root=$('search'),field=$('findQuery'),results=$('searchItems'),facets=$('searchFilters');
  const browse=root.querySelector('a[href="#index"]');
  browse.classList.add('library-global');
  field.setAttribute('aria-controls','searchItems');
  field.setAttribute('enterkeyhint','search');
  const recent=elem('div','search-recent');
  const examples=elem('div','search-examples');
  const hints=elem('div','search-context');
  hints.append(recent,examples);$('findForm').after(hints);
  const usage=elem('span','search-keys','↑ ↓ 选择 · Enter 打开 · Esc 退出');
  usage.setAttribute('aria-hidden','true');
  const summary=$('searchInfo');
  const status=elem('span','search-count');
  summary.replaceChildren(status,usage);
  const retry=action('重试载入章节',()=>{failed=false;sections=null;ensureSections();display(false);},'search-retry');
  summary.after(retry);
  let chapters=null,sections,failed=false,complete=false,records=entries;
  let pageSize=14,filter='全部',matches=[],textLast=null,recentList=recentQueries();
  let index=catalogIndex(entries);
  function build(){
    index=catalogIndex(records,chapters?.courses);
    textLast=null;
    if(!root.hidden)display(false);
  }
  function ensureSections(){
    if(sections)return;
    sections=fetch('search-index.json?v=study2',{signal:AbortSignal.timeout?.(18000)})
      .then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();})
      .then(data=>{chapters=data;build();})
      .catch(()=>{failed=true;if(!root.hidden)display(false);});
  }
  function store(list){
    recentList=list;
    try{
      if(list.length)sessionStorage.setItem(historyKey,JSON.stringify(list));
      else sessionStorage.removeItem(historyKey);
    }catch{}
    showRecent();
  }
  function remember(){
    const q=field.value.trim();
    if(q)store([q,...recentList.filter(x=>x!==q)].slice(0,5));
  }
  function choose(q){
    field.value=q;filter='全部';pageSize=14;display();remember();
    field.focus({preventScroll:true});
  }
  function showRecent(){
    recent.hidden=!recentList.length;
    if(recent.hidden){recent.replaceChildren();return;}
    recent.replaceChildren(elem('span','','本次搜索'),...recentList.map(q=>action(q,()=>choose(q))),
      action('清空',()=>{store([]);field.focus();},'clear-searches'));
  }
  showRecent();
  examples.append(elem('span','','常用检索'),...samples.map(s=>action(s,()=>choose(s))));
  function reveal(href){
    if(!href)return;
    const target=[...results.querySelectorAll('a[data-result]')].find(a=>a.dataset.result===href);
    if(target)requestAnimationFrame(()=>{
      if(!target.isConnected||root.hidden)return;
      const folded=target.closest('details');
      if(folded)folded.open=true;
      target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
    });
  }
  function display(write=true){
    const q=field.value.trim();
    if(textLast!==q){
      matches=q?findGroups(index,q):index.filter(r=>r.kind==='实验').slice(0,8)
        .map(r=>({href:r.page,match:r,kinds:r.kinds,others:[]}));
      textLast=q;
    }
    const types=q?kindOrder.filter(k=>matches.some(g=>g.kinds.has(k))):[];
    const settled=complete&&(chapters||failed);
    if(!types.includes(filter)&&settled)filter='全部';
    const rows=filter==='全部'?matches:matches.filter(g=>g.kinds.has(filter));
    browse.href=q?'?'+new URLSearchParams({q})+'#index':'#index';
    retry.hidden=!failed;
    const prev=document.activeElement;
    const focus=write?null:results.contains(prev)?prev.dataset.result:new URLSearchParams(location.search).get('focus');
    const selected=facets.contains(prev)?prev.dataset.facet:null;
    facets.hidden=types.length<2;
    facets.replaceChildren(...['全部',...types].map(kind=>{
      const b=action(tagName(kind),()=>{filter=kind;pageSize=14;display();});
      b.dataset.facet=kind;
      const size=kind==='全部'?matches.length:matches.filter(g=>g.kinds.has(kind)).length;
      b.append(elem('span','facet-count',size));b.setAttribute('aria-pressed',String(kind===filter));return b;
    }));
    if(selected)[...facets.children].find(b=>b.dataset.facet===selected)?.focus({preventScroll:true});
    const showCount=rows.length>0||(settled&&!failed);
    const count=!q?'常用实验':showCount?rows.length+' 条结果':'';
    const loading=failed?'章节索引暂时不可用':!chapters?'正在载入课程小节':!complete?'正在载入资料':'';
    status.textContent=[count,loading].filter(Boolean).join(' · ');
    if(write){
      const params=new URLSearchParams();
      if(q)params.set('q',q);
      if(filter!=='全部')params.set('kind',filter);
      if(pageSize>14)params.set('n',pageSize);
      history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+'#search');
    }
    hints.hidden=!!q&&(rows.length>0||!settled);
    results.replaceChildren(...rows.slice(0,pageSize).map(group=>renderGroup(group,filter,q)));
    if(!rows.length&&settled&&!failed){
      const none=elem('div','found-empty');
      none.append(elem('strong','','没有匹配的结果'),elem('p','','可输入课程小节、公式符号或关节名，例如「ωₙ」「left_knee_pitch」。'));
      results.append(none);
    }
    $('showMore').hidden=pageSize>=rows.length;
    if(!write)reveal(focus);
  }
  document.addEventListener('notes-catalog',({detail})=>{
    const {papers,repos,communities,lessons}=detail;
    records=[...entries,
      ...papers.map(p=>({title:lessons.papers[p.id]?.titleZh||p.title,href:'read.html?paper='+encodeURIComponent(p.id),desc:p.title,tags:[p.authors,p.date,p.summary,p.id,p.category,p.repo].join(' '),kind:'研究'})),
      ...repos.map(p=>({title:p.repo,href:'read.html?repo='+encodeURIComponent(p.repo),desc:p.description,tags:lessons.repos[p.repo]?.titleZh,kind:'代码'})),
      ...communities.filter(p=>p.url?.startsWith('https://')).map(p=>({title:p.title,href:p.url,desc:p.description,tags:p.kind,kind:'社区'}))
    ];
    complete=true;build();
  });
  function visibleLinks(){
    return [...results.querySelectorAll('a')].filter(a=>!a.closest('details:not([open])'));
  }
  function open(text=''){
    go('#search',text?new URLSearchParams({q:text}).toString():'');
    field.focus({preventScroll:true});
  }
  function quick(){
    const q=$('quickQuery').value.trim();
    if(root.hidden||q&&field.value!==q)open(q);
    else field.focus();
    if(q)remember();
    $('quickQuery').value='';
  }
  $('quickForm').onsubmit=e=>{e.preventDefault();quick();};
  $('showSearch').onclick=quick;
  $('quickQuery').addEventListener('focus',ensureSections);
  $('findForm').onsubmit=e=>{e.preventDefault();remember();display();};
  field.oninput=e=>{if(!e.isComposing){filter='全部';pageSize=14;display();}};
  field.addEventListener('compositionend',()=>{filter='全部';pageSize=14;display();});
  results.addEventListener('click',e=>{if(e.target.closest('a'))remember();});
  $('showMore').onclick=()=>{
    const size=pageSize;
    pageSize+=14;display();
    results.children[size]?.querySelector('a')?.focus();
  };
  document.addEventListener('keydown',e=>{
    if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return;
    if(e.key==='Escape'&&!root.hidden){e.preventDefault();go('#home');$('showSearch').focus();return;}
    if(e.key==='/'&&!e.target.closest('input,textarea,select,[contenteditable]')){
      e.preventDefault();quick();return;
    }
    if(root.hidden||!['ArrowDown','ArrowUp'].includes(e.key))return;
    if(e.target!==field&&!results.contains(e.target))return;
    const targets=[field,...visibleLinks()];
    const pos=targets.indexOf(e.target);
    if(pos<0)return;
    e.preventDefault();
    const next=targets[Math.min(targets.length-1,Math.max(0,pos+(e.key==='ArrowDown'?1:-1)))];
    next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
  });
  return params=>{
    pageSize=Math.max(14,Math.min(1000,parseInt(params.get('n'),10)||14));
    filter=params.get('kind')||'全部';
    field.value=(params.get('q')||'').slice(0,100);
    ensureSections();display(false);
  };
}
