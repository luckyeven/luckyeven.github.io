import {notes,saveNotes,snapshot,merge,decode,notesKey} from './desk-store.js?v=2';
import {concepts,prerequisites,lexicon,topicOf} from './desk-content.js?v=1';
import {offlineControls} from './desk-offline.js?v=1';

const $=(q,p=document)=>p.querySelector(q),all=(q,p=document)=>[...p.querySelectorAll(q)];
const el=(tag,label,cls)=>{const n=document.createElement(tag);if(label!==undefined)n.textContent=label;if(cls)n.className=cls;return n};
function button(label,run,cls){const b=el('button',label,cls);b.type='button';b.onclick=run;return b}
function link(title,path){const a=el('a',title,'desk-link');a.href=path;return a}
const isGuide=!!$('.derivation'),article=$('#article,.proof-body'),read=!!article;
const params=new URLSearchParams(location.search);
const type=['course','paper','repo'].find(k=>params.has(k)),course=params.get('course');
const page=isGuide?'derive.html':type?'read.html?'+type+'='+encodeURIComponent(params.get(type)):'';
let storage;try{storage=localStorage}catch{}
let drawer,content,heading,pin,sectionList=[],selected,bar,dockTitle,session=0,launch,dirty=false;
let previousY=scrollY,ticking=false,active=0;
const textOf=n=>(n?.textContent||'').trim().replace(/\s+/g,' ');
const tex=f=>f.dataset.tex||$('annotation',f)?.textContent||textOf(f);
const eqSelector='[data-tex],.proof-body .eq',pickSelector='p,li,blockquote,h2,h3,h4';
const getAnchor=node=>sectionList.find(s=>s.contains(node));
const hashNav=()=>isGuide?$('.proof-nav [aria-current]'):$('#toc a[aria-current="true"]');
function current(){return sectionList[active]||sectionList[0]}
function scrolled(){
 ticking=false;
 const y=scrollY;
 if(Math.abs(y-previousY)>8||y<50){
   document.body.classList.toggle('desk-slim',y>120&&y>previousY&&!$('.is-open'));
   previousY=y;
 }
 if(!bar)return;
 let i=sectionList.findIndex(s=>hashNav()?.hash==='#'+s.id);
 if(i<0||document.body.classList.contains('desk-focus')){
  i=sectionList.reduce((n,s,k)=>s.getBoundingClientRect().top<=175?k:n,0);
 }
 active=i;dockTitle.textContent='章节 '+(i+1)+' / '+sectionList.length;
 bar.firstElementChild.disabled=i===0;bar.lastElementChild.disabled=i===sectionList.length-1;
}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(scrolled)}},{passive:true});
function allowed(){return !dirty||confirm('放弃尚未保存的批注？')}
function close(){
 if(!allowed())return;
 dirty=false;session++;
 drawer?.close();document.body.classList.remove('desk-side-open');
 if(launch?.isConnected)launch.focus({preventScroll:true});
}
function build(){
 drawer=el('dialog',undefined,'desk-drawer');
 drawer.setAttribute('aria-labelledby','desk-title');
 heading=el('h2');heading.id='desk-title';
 const head=el('div',undefined,'desk-title'),quit=button('×',close,'desk-close');
 quit.setAttribute('aria-label','关闭阅读面板');
 pin=button('固定',()=>{
   const on=!drawer.classList.contains('pinned');
   drawer.close();drawer.classList.toggle('pinned',on);document.body.classList.toggle('desk-side-open',on);
   pin.textContent=on?'取消固定':'固定';
   pin.setAttribute('aria-pressed',String(on));
   on?drawer.show():drawer.showModal();
 },'desk-pin');
 pin.setAttribute('aria-pressed','false');
 head.append(heading,pin,quit);
 content=el('div',undefined,'desk-body');
 drawer.append(head,content);document.body.append(drawer);
 drawer.addEventListener('cancel',e=>{e.preventDefault();close()});
 drawer.addEventListener('click',e=>{
   if(e.target===drawer){
     const r=drawer.getBoundingClientRect();
     if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)close();
   }
   if(e.target.closest('a')&&!drawer.classList.contains('pinned'))close();
 });
 addEventListener('keydown',e=>{if(e.key==='Escape'&&drawer.open&&drawer.classList.contains('pinned'))close()});
 const narrow=matchMedia('(max-width:1099px)');
 narrow.addEventListener('change',()=>{
   if(narrow.matches&&drawer.open&&drawer.classList.contains('pinned'))pin.click();
 });
}
function show(name,title){
 if(!allowed())return false;
 if(!drawer)build();
 dirty=false;session++;
 heading.textContent=title;content.replaceChildren();
 if(!drawer.open){
   launch=document.activeElement;
   if(innerWidth<1100){drawer.classList.remove('pinned');pin.setAttribute('aria-pressed','false');pin.textContent='固定'}
   if(drawer.classList.contains('pinned')){document.body.classList.add('desk-side-open');drawer.show()}
   else drawer.showModal();
 }
 content.scrollTop=0;
 if(!['menu','edit','proof'].includes(name))content.append(button('‹ 学习工具',menu,'desk-back'));
 return true;
}
function jump(target){
 if(!target)return;
 if(!drawer?.classList.contains('pinned'))close();
 for(let parent=target.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
 const s=getAnchor(target);
 if(s){history.replaceState(null,'','#'+(target.id||s.id));active=sectionList.indexOf(s)}
 target.scrollIntoView({block:target===s?'start':'center'});
 requestAnimationFrame(scrolled);
}
function focusMode(){
 const on=document.body.classList.toggle('desk-focus');
 const here=sectionList[active];
 close();jump(here);bar.querySelector('.desk-utility').textContent=on?'退出专注':'工具';
}
function menu(){
 if(!show('menu','学习工具'))return;
 const add=(label,sub,fn)=>{
   const b=button('',fn,'desk-row');b.append(el('strong',label),el('small',sub));content.append(b);
 };
 if(read){
   add(document.body.classList.contains('desk-focus')?'退出专注':'专注阅读','切换正文与导航栏的显示',focusMode);
   add('章节与公式','点击正文公式，可查推导和算例',chapters);
   add('批注当前章节',textOf($('h2',current())),()=>editor(current()));
 }
 add('我的批注',notes(storage).length+' 条 · 仅保存在本机',notebook);
 add('中英术语',lexicon.length+' 个概念 · 公式与实验入口',terms);
 add('备份与离线阅读','合并学习记录，下载离线内容',data);
 content.append(link('训练与部署逐帧对照 ↗','compare.html?fault=swap&frame=7'),link('关节带载实验 ↗','derive.html#experiment'));
}
function chapters(){
 if(!show('chapters','章节与公式'))return;
 const entries=el('div',undefined,'desk-list');
 for(const [i,s] of sectionList.entries()){
   const title=textOf($('h2',s));
   const b=button(String(i+1).padStart(2,'0')+'　'+title,()=>jump(s),'desk-line');
   if(i===active)b.setAttribute('aria-current','location');
   entries.append(b);
   const fs=all(eqSelector,s);
   if(fs.length){
     const fold=el('details');fold.append(el('summary','查看 '+fs.length+' 条公式'));
     for(const f of fs){
       const pick=button('',()=>formula(f),'desk-formula');
       math(pick,tex(f));fold.append(pick);
     }
     entries.append(fold);
   }
 }
 content.append(entries);
}
function terms(){
 if(!show('terms','中英术语'))return;
 const input=el('input');input.type='search';input.placeholder='搜索中文、英文或缩写';input.setAttribute('aria-label','搜索术语');
 const list=el('div',undefined,'desk-list');
 const filter=()=>{
   list.replaceChildren();const q=input.value.trim().toLowerCase();
   for(const [zh,en,body,to] of lexicon){
     if(!(zh+' '+en+' '+body).toLowerCase().includes(q))continue;
     const group=el('div',undefined,'desk-entry');
     group.append(el('strong',zh),el('small',en),el('p',body));
     group.append(Object.hasOwn(concepts,to)?button('查看推导 →',()=>concept(to),'desk-back'):link('进入相关课程 →',to));
     list.append(group);
   }
   if(!list.children.length)list.append(el('p','暂未收录这个词。'));
 };
 input.oninput=filter;content.append(input,list);filter();
}
function math(p,raw){
 if(window.katex)katex.render(raw,p,{displayMode:true,throwOnError:false,strict:'ignore',trust:false});
 else p.textContent=raw;
}
let sourceDoc;
async function fullProof(id,container){
 const stamp=session;
 try{
   const root=isGuide?document:await (sourceDoc??=fetch('derive.html').then(async r=>{
     if(!r.ok)throw Error();return new DOMParser().parseFromString(await r.text(),'text/html');
   }));
   if(session!==stamp||!container.isConnected)return;
   const s=root.getElementById(id);container.replaceChildren();
   for(const n of s.children){
     if(n.matches('h2'))continue;
     if(n.classList.contains('eq')){
       const body=el('div',undefined,'desk-formula');math(body,tex(n));container.append(body);
     }else if(n.matches('dl'))for(const item of n.children)container.append(el(item.tagName==='DT'?'strong':'p',textOf(item)));
     else if(n.matches('p,.example'))container.append(el('p',textOf(n)));
     else if(n.matches('details'))for(const item of n.children){
       if(item.matches('.eq')){const d=el('div',undefined,'desk-formula');math(d,tex(item));container.append(d)}
       else container.append(el(item.matches('summary')?'strong':'p',textOf(item)));
     }
   }
 }catch{sourceDoc=null;container.textContent='暂时无法载入推导正文，请打开原章节。'}
}
function concept(id,from){
 const [name,brief,practice,href]=concepts[id];
 if(!show('proof',name))return;
 if(from)content.append(button('返回所选公式',()=>formula(from),'desk-back'));
 const tabs=el('div',undefined,'desk-tabs'),body=el('div',undefined,'desk-explain');
 const chain=el('div',undefined,'desk-chips');
 for(const key of prerequisites[id])chain.append(button(concepts[key][0],()=>concept(key,from)));
 const display=i=>{
   for(const [j,b] of [...tabs.children].entries())b.setAttribute('aria-pressed',String(j===i));
   body.replaceChildren();
   if(i===0){body.append(el('p',brief));if(chain.children.length)body.append(el('h3','前置知识'),chain)}
   if(i===1){const part=el('div','正在载入推导…');body.append(part);fullProof(id,part)}
   if(i===2)body.append(el('p',practice),link('动手验证 →',href));
 };
 ['快速理解','完整推导','工程应用'].forEach((t,i)=>tabs.append(button(t,()=>display(i))));
 content.append(tabs,body,link('打开原章节 →','derive.html#'+id));display(0);
}
let proof;
function formula(f){
 const guide=proof?.explain(f);
 if(guide){
   if(!show('proof',guide.title))return;
   proof.render(content,f);
   const actions=el('div',undefined,'proof-actions');content.append(actions);
   if(f.matches(eqSelector)&&getAnchor(f)){
     const saved=f.dataset.noted&&notes(storage).find(n=>n.id===f.dataset.noted);
     if(saved?.body)content.append(el('p',saved.body,'desk-text'));
     actions.append(button(saved?'编辑公式批注':'给公式写批注',()=>editor(f,saved||undefined),'desk-back'));
     const id=topicOf(f,course),topic=concepts[id];
     if(topic){
       actions.append(button('相关基础 · '+topic[0],()=>concept(id,f),'desk-link'));
       actions.append(link('进入对应实验 →',topic[3]));
     }
   }
   actions.append(button('学习工具',menu,'desk-back'));
   return;
 }
 const s=getAnchor(f),card=f.closest('.equation-card'),id=topicOf(f,course);
 if(!show('formula',textOf($('h3',card||f))||textOf($('h2',s))||'公式'))return;
 const chosen=el('div',undefined,'desk-formula');math(chosen,tex(f));content.append(chosen);
 const saved=f.dataset.noted&&notes(storage).find(n=>n.id===f.dataset.noted);
 if(saved?.body)content.append(el('p',saved.body,'desk-text'));
 content.append(button(saved?'编辑公式批注':'给公式写批注',()=>editor(f,saved||undefined),'desk-back'));
 const tabs=el('div',undefined,'desk-tabs'),box=el('div',undefined,'desk-explain');
 const topic=id?concepts[id]:null;
 const before=all('p,h3,h4',s).filter(p=>!p.contains(f)&&!p.closest('.step-panel,figure,form')&&(p.compareDocumentPosition(f)&4));
 const after=all('p',s).filter(p=>!p.closest('.step-panel,figure,form')&&(p.compareDocumentPosition(f)&2));
 const steps=card&&$('.formula-details',card),ref=card&&$('.derivation-link',card);
 const display=i=>{
   for(const [j,b] of [...tabs.children].entries())b.setAttribute('aria-pressed',String(i===j));
   box.replaceChildren();const explain=(s)=>{if(s)box.append(el('p',s))};
   if(i===0){
     if(card){
       explain(textOf($('.equation-origin',card)));
       for(const tr of all('tbody tr',card))explain((tr.querySelector('annotation')?.textContent||textOf(tr.cells[0]))+'　'+textOf(tr.cells[1]));
     }else explain(textOf(before.at(-1))||textOf(after[0])||textOf($('h2',s)));
     if(topic){if(!box.textContent.includes(topic[1]))explain(topic[1]);const row=el('div',undefined,'desk-chips');
       for(const p of prerequisites[id])row.append(button(concepts[p][0],()=>concept(p,f)));
       if(row.children.length)box.append(el('h3','前置知识'),row);
     }
   }else if(i===1){
     if(steps){const list=el('ol');for(const li of all('li',steps))list.append(el('li',textOf(li)));box.append(list)}
     else if(ref)box.append(link('前往共用推导 →',ref.href));
     else if(topic){const ctx=el('div');box.append(ctx);fullProof(id,ctx)}
     else{
       const start=before.slice().reverse().find(n=>n.matches('h3,h4'))||$('h2',s);
       explain(textOf(start));const local=all('p,[data-tex]',s).filter(n=>(n.compareDocumentPosition(start)&2)&&!n.closest('figure,.file-view'));
       const offset=local.indexOf(f);
       for(const n of local.slice(Math.max(offset-3,0),offset+3)){
         if(n.matches('[data-tex]')){const mathBox=el('div',undefined,'desk-formula');math(mathBox,tex(n));box.append(mathBox)}
         else explain(textOf(n));
       }
       box.append(button('在原文章节中对照',()=>jump(s),'desk-back'));
     }
     if(topic)box.append(link('相关基础 · '+topic[0]+' →','derive.html#'+id));
   }else{
     const example=card&&$('.worked-example p',card);
     explain(textOf(example)||(topic?topic[2]:textOf(after[0])));
     if(topic)box.append(link('进入对应实验 →',topic[3]));
     const lab=sectionList.find(v=>['lab','simulation','bode-lab','calculation','practice','practical','evidence','code'].includes(v.id)&&v!==s);
     if(lab)box.append(button('本篇 · '+textOf($('h2',lab)),()=>jump(lab),'desk-link'));
     if(!box.childElementCount)box.append(button('回到原文查看适用条件',()=>jump(f),'desk-link'));
   }
 };
 ['快速理解',(steps||ref||topic)?'完整推导':'前后文','工程应用'].forEach((t,i)=>tabs.append(button(t,()=>display(i))));
 content.append(tabs,box);display(0);
}

function candidates(section,kind){
 if(kind==='section')return [section];
 return all(kind==='formula'?eqSelector:pickSelector,section)
   .filter(n=>!n.closest('.step-panel,.file-view,pre,.lab-visual,form')&&!(n.matches('li')&&n.querySelector('p,li')));
}
function capture(n,selection){
 const s=getAnchor(n);if(!s)return null;
 const kind=n===s?'section':n.matches(eqSelector)?'formula':'passage';
 const pos=candidates(s,kind).indexOf(n);if(pos<0)return null;
 return {page,kind,pos,section:s.id,title:textOf($('#readerTitle')||$('h1')).slice(0,180),heading:textOf($('h2',s)).slice(0,180),
 quote:(kind==='formula'?tex(n):kind==='section'?'':selection||textOf(n)).slice(0,1800)};
}
function locate(record){
 const s=sectionList.find(x=>x.id===record.section);if(!s)return;
 const list=candidates(s,record.kind);
 const fits=n=>n&&(record.kind==='section'||(record.kind==='formula'?tex(n):textOf(n)).includes(record.quote));
 return fits(list[record.pos])?list[record.pos]:list.find(fits);
}
function paint(){
 if(!read)return;
 for(const n of all('.desk-mark',article)){n.classList.remove('desk-mark');delete n.dataset.noted}
 for(const record of notes(storage).filter(n=>n.page===page)){
   const n=locate(record);if(!n)continue;
   const mark=record.kind==='section'?$('h2',n):n;
   if(!mark)continue;
   mark.classList.add('desk-mark');mark.dataset.noted=record.id;
 }
}
function excerpt(note){
 const b=el('blockquote');
 if(note.kind==='formula'){b.className='desk-formula';math(b,note.quote)}
 else b.textContent=note.quote||note.heading;
 return b;
}
function editor(target,existing,selection){
 const draft=existing||capture(target,selection);
 if(!draft||!show('edit',existing?'编辑批注':'写批注'))return;
 const input=el('textarea');input.maxLength=2400;input.rows=6;input.value=draft.body||'';
 input.placeholder='记下你的推导、疑问或实验观察。留空只高亮。';input.setAttribute('aria-label','批注内容');
 input.oninput=()=>{dirty=input.value!==(draft.body||'')};
 const status=el('div');status.setAttribute('role','status');
 const save=button('保存到本机',()=>{
   try{
     const old=notes(storage);
     const item={...draft,body:input.value.trim(),id:draft.id||crypto.randomUUID(),time:Date.now()};
     saveNotes(storage,[item,...old.filter(n=>n.id!==item.id)]);
     dirty=false;paint();close();
   }catch{status.textContent='未能保存。请检查浏览器存储空间与权限。'}
 },'desk-action');
 const row=el('div',undefined,'desk-chips');
 row.append(save,button('取消',close));
 if(existing)row.append(button('删除',()=>{
   if(!confirm('删除这条批注和高亮？'))return;
   try{saveNotes(storage,notes(storage).filter(n=>n.id!==draft.id));dirty=false;paint();notebook()}
   catch{status.textContent='无法修改本机记录。'}
 }));
 content.append(el('small',draft.title+' · '+draft.heading),excerpt(draft),input,row,status);
 input.focus({preventScroll:true});
}
function notebook(){
 if(!show('notes','我的批注'))return;
 const list=el('div',undefined,'desk-list'),input=el('input');
 input.type='search';input.placeholder='在批注和摘录中搜索';input.setAttribute('aria-label','查找批注');
 function filter(){
   list.replaceChildren();
   const q=input.value.trim().toLowerCase(),items=notes(storage).filter(n=>[n.title,n.heading,n.quote,n.body].join(' ').toLowerCase().includes(q));
   items.sort((a,b)=>Number(b.page===page)-Number(a.page===page)||b.time-a.time);
   for(const note of items){
     const box=el('div',undefined,'desk-entry');
     box.append(el('small',note.title+' · '+note.heading),excerpt(note));
     if(note.body)box.append(el('p',note.body,'desk-text'));
     const row=el('div',undefined,'desk-chips');
     if(note.page===page){
       const mark=locate(note);
       if(!mark)box.append(el('small','正文有变动，保留原摘录。'));
       row.append(button(mark?'回到原文':'查看章节',()=>jump(mark||document.getElementById(note.section))));
     }else{
       row.append(link('打开原文',note.page+(note.page.includes('?')?'&':'?')+'note='+note.id+'#'+note.section));
     }
     row.append(button('编辑',()=>editor(null,note)));
     box.append(row);list.append(box);
   }
   if(!items.length)list.append(el('p',q?'没有找到对应的批注。':'在正文中选中一段文字，或点开一条公式，就能保存批注。只点击保存也可以高亮原段落。'));
 }
 content.append(input,list,button('备份或合并学习记录 →',data,'desk-back'));input.oninput=filter;filter();
}
function data(){
 if(!show('data','备份与离线阅读'))return;
 const out=el('p');out.setAttribute('role','status');
 const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
 const dl=button('导出 JSON',()=>{
  try{
    if(!storage)throw Error();
    const obj=snapshot(storage),url=URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'}));
    const a=link('下载',url);a.download='humanoid-study.json';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);out.textContent='备份已生成。文件含个人批注，请妥善保管。';
  }catch{out.textContent='无法读取本机记录，请检查浏览器存储权限。'}
 });
 const preview=el('div');
 file.onchange=async()=>{
   preview.replaceChildren();out.textContent='';
   try{
     const chosen=file.files[0];if(!chosen)return;
     if(chosen.size>4194304)throw Error();
     const pack=decode(await chosen.text());
     preview.append(el('p','待合并的备份中有 '+pack.notes.length+' 条批注、'+Object.keys(pack.read).length+' 篇已读、'+pack.lessons.length+' 项练习、'+Object.keys(pack.quiz).length+' 道自测。'),
       button('确认合并',()=>{
         try{
           merge(storage,pack);paint();preview.replaceChildren();
           out.textContent='合并完成。重新加载页面可查看更新后的学习进度。';
           preview.append(button('重新加载',()=>location.reload(),'desk-back'));
         }catch{out.textContent='合并失败，请检查本机存储空间。'}
       },'desk-action'));
   }catch{out.textContent='无法导入。请选择本站导出的 JSON 文件，最大 4 MB。'}
   finally{file.value=''}
 };
 const actions=el('div',undefined,'desk-chips');actions.append(dl,button('导入并预览',()=>file.click()));
 content.append(el('h3','跨设备迁移'),el('p','仅包含批注、已读、练习与自测。合并保留已完成项目，自测冲突时保留本机选项，同一条批注保留较新版本。'),actions,file,preview,out);
 const offline=el('div',undefined,'desk-entry');content.append(offline);
 offlineControls(offline,{button,el});
}
function attach(){
 if(!read||bar||!article.childElementCount)return;
 sectionList=all(':scope > section[id]',article);
 if(!sectionList.length)return;
 const prev=button('‹',()=>jump(sectionList[active-1]),'desk-prev'),next=button('›',()=>jump(sectionList[active+1]),'desk-next');
 prev.setAttribute('aria-label','上一节');next.setAttribute('aria-label','下一节');
 dockTitle=button('章节',chapters,'desk-index');
 const tool=button('工具',()=>document.body.classList.contains('desk-focus')?focusMode():menu(),'desk-utility');
 const note=button('写批注',()=>{
   const chosen=selected;
   editor(chosen?.target||sectionList[active],null,chosen?.text);
 },'desk-comment');
 note.onpointerdown=e=>{if(selected&&e.pointerType==='mouse')e.preventDefault()};
 bar=el('nav',undefined,'desk-dock');bar.setAttribute('aria-label','随身阅读工具');
 bar.append(prev,dockTitle,note,tool,next);document.body.append(bar);
 document.addEventListener('selectionchange',()=>{
   const sel=getSelection(),n=sel?.anchorNode;
   const target=(n?.nodeType===1?n:n?.parentElement)?.closest(pickSelector);
   const value=sel?.toString().replace(/\s+/g,' ').trim();
   selected=target&&value&&target.contains(sel.focusNode)&&article.contains(target)&&capture(target,value)?{target,text:value}:null;
   note.textContent=selected?'批注选段':'写批注';note.classList.toggle('ready',!!selected);
 });
 for(const f of all(eqSelector,article)){
   if(f.closest('button,a')||!getAnchor(f))continue;
   f.classList.add('desk-math');f.tabIndex=0;f.title='查看公式、推导与应用';
   f.setAttribute('aria-haspopup','dialog');
   f.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();formula(f)}});
 }
 article.addEventListener('click',e=>{
   if(!getSelection()?.isCollapsed||e.target.closest('button,a,summary,label,select,input,.study-term'))return;
   const f=e.target.closest('.desk-math');
   if(f){formula(f);return}
   const m=e.target.closest('.desk-mark');
   const n=m&&notes(storage).find(n=>n.id===m.dataset.noted);
   if(n)editor(null,n);
 });
 if(type!=='paper'){
   const key=isGuide?'derive':type+'='+encodeURIComponent(params.get(type));
   import('./proof.js').then(m=>{proof=m;return m.install(article,key,formula)});
 }
 paint();scrolled();requestAnimationFrame(scrolled);
 const id=params.get('note'),target=id&&notes(storage).find(n=>n.id===id&&n.page===page);
 if(target)requestAnimationFrame(()=>requestAnimationFrame(()=>jump(locate(target))));
}
addEventListener('storage',e=>{if(e.key===notesKey)paint()});
addEventListener('lesson-ready',attach);
for(const b of all('[data-desk]'))b.onclick=({data,menu,notes:notebook,terms})[b.dataset.desk];
if(isGuide||$('#reader:not([hidden])'))attach();
