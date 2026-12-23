// Reader, project map and simulators share the same equation inspector.
// Never decorate a paper or use DOM order across different lessons.
const all=(root,selector)=>[...root.querySelectorAll(selector)];
const make=(tag,cls,text)=>{
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(text!=null)n.textContent=text;
 return n;
};
const txt=n=>n?.textContent?.trim()||'';
const source=f=>f.dataset.tex||txt(f.querySelector('annotation'))||txt(f);
const active=new WeakMap();
const bam='course=microduck-bam';
const shared={
 'repo=Rhoban%2Fbam':n=>n,
 'repo=pollen-robotics%2Fmicroduck_rl':n=>n+17,
 'repo=pollen-robotics%2Fmicroduck':n=>n===9?19:n
};
async function library(key){
 if(key==='derive')return import('./proof-basics.js');
 if(key==='course=book-math')return import('./proof-math.js');
 if(key.startsWith('sm-')||key==='repo=SuperVisualMimic%2FSuperVisualMimic')return import('./proof-project.js?v=674200');
 if(/^course=(beyondmimic-pd|motor-sizing|dynamics|balance|wbc|parallel-ankle|first-order|bode|actuator-sysid)$/.test(key))return import('./proof-control.js');
 if(/^course=(twin|estimation|retarget|realtime|identification|training-debug|world-model|policy-io|train-gait|microduck-bam|humanoid-imu|rsl-rl|ppo-amp)$/.test(key))return import('./proof-applied.js');
 if(key.startsWith('repo='))return {};
 return import('./proof-extras.js');
}
function parseSymbols(text){
 return text.split('|').map(pair=>{
  const i=pair.indexOf('：');
  return i<0?[pair,'']:[pair.slice(0,i),pair.slice(i+1)];
 });
}
function lesson([title,symbols,steps,caution],group){
 return {title,symbols:parseSymbols(symbols),steps,caution,group};
}
// Prefer the course's own data for standard equation cards. Copy only plain
// strings and the original symbol TeX, never the generated MathML + HTML.
function fromCard(f){
 const card=f.closest('.equation-card');
 if(!card)return;
 const get=q=>txt(card.querySelector(q));
 const symbols=all(card,'.symbol-table tbody tr').map(tr=>{
  const cell=tr.cells[0];
  return [cell.dataset.inlineMath||txt(cell),txt(tr.cells[1]),!!cell.querySelector('.katex')];
 });
 return {title:get('h3'),group:[f],symbols,steps:all(card,'.formula-details li').map(txt),
   caution:get('.source-note'),example:get('.worked-example p'),origin:get('.equation-origin')};
}
export function explain(f){return active.get(f)}
function mark(f,guide,open){
 if(active.has(f))return;
 active.set(f,guide);
 const count=guide.group.length;
 const label=count>1?'连看 '+count+' 式':'看推导';
 f.classList.add('proof-ready');
 if(f.matches('div.math-display,.eq,[data-tex].display'))f.dataset.proofLabel=label;
 f.title=guide.title+' · 符号与推导';
 f.setAttribute('role','button');f.tabIndex=0;
 f.setAttribute('aria-haspopup','dialog');
 f.setAttribute('aria-label',f.title+' · '+label+' · '+source(f));
 // Reader formulas already support keyboard activation and the chapter index.
 if(f.classList.contains('desk-math'))return;
 f.addEventListener('click',e=>{
  if(!e.target.closest('button,a,.study-term')&&window.getSelection()?.isCollapsed!==false)open(f);
 });
 f.addEventListener('keydown',e=>{
  if(e.target===f&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(f)}
 });
}
const skip='.proof-ready,[data-tex],.katex,button,a,summary,textarea,input,select,label,script,style,svg,canvas,dialog,nav,.code-window,pre:not(.sim-code),[contenteditable]';
// Prose sometimes contains a formula in the middle of a sentence. Do not
// replace its parent's HTML (it may contain links, controls or live results).
function prose(root,items,open){
 const inspect=node=>{
  if(node.nodeType!==3||!node.parentElement||node.parentElement.closest(skip))return;
  const raw=node.data;
  for(const [needle,...body] of items){
   const i=raw.indexOf(needle);
   if(i<0)continue;
   if(needle==='['&&!/^\[\d+ × \d+\]$/.test(raw))continue;
   let f=node.parentElement.closest('pre.sim-code');
   if(f&&!/^(δₜ =|L_D =)/.test(txt(f)))return;
   if(!f){
    const before=raw.slice(0,i).split(/[。！？；\n]/).at(-1);
    const after=raw.slice(i+needle.length).split(/[。！？；\n]/)[0];
    // A word or number used as a stable anchor for live calculations
    // should expose the surrounding calculation, not just its prefix.
    const full=!/[=≈÷≤≥×√^∑]/.test(needle)||/[=≈]$/.test(needle)||needle.includes('min(');
    const start=full?i-before.trimStart().length:i;
    const end=i+needle.length+(full?after.trimEnd().length:0);
    const part=node.splitText(start);
    const tail=part.splitText(end-start);
    f=make('span','proof-inline');
    part.replaceWith(f);f.append(part);
    mark(f,lesson(body,[f]),open);
    if(tail.length)inspect(tail);
    if(node.length)inspect(node);
   }else mark(f,lesson(body,[f]),open);
   return;
  }
 };
 function scan(n){
  if(n.nodeType===3)return inspect(n);
  if(n.nodeType!==1||n.closest(skip))return;
  const tree=document.createTreeWalker(n,window.NodeFilter.SHOW_TEXT);
  const found=[];
  while(tree.nextNode())if(items.some(([s])=>tree.currentNode.data.includes(s)))found.push(tree.currentNode);
  found.forEach(inspect);
 }
 scan(root);
 // Only rescan replaced text, not the entire lesson on every slider input.
 const observer=new window.MutationObserver(changes=>{
  for(const change of changes)for(const n of change.addedNodes){
   if(n.isConnected&&n.nodeType===1&&!n.matches('.proof-inline')&&!n.closest('svg,canvas,.katex'))scan(n);
   if(n.isConnected&&n.nodeType===3&&items.some(([s])=>n.data.includes(s)))inspect(n);
  }
 });
 observer.observe(root,{subtree:true,childList:true});
 return ()=>observer.disconnect();
}
export async function install(root,key,open=popup){
 if(!root||new URLSearchParams(location.search).has('paper'))return;
 const map=shared[key],id=map?bam:key;
 const {guides,extras}=await library(id);
 if(!root.isConnected)return;
 const nodes=all(root,key==='derive'?'.eq':'[data-tex]');
 const groups=guides?.[id]||[];
 for(const [start,end,...body] of groups){
  const group=nodes.filter((_,i)=>{
   const n=map?map(i+1):i+1;
   return n>=start&&n<=end;
  });
  const record=lesson(body,group);
  group.forEach(f=>mark(f,record,open));
 }
 for(const f of nodes){
  if(!active.has(f)){
   const record=fromCard(f);
   if(record)mark(f,record,open);
  }
 }
 const items=[...(extras?.[id]||[])];
 if(root.querySelector('.lab-result')){
  const {samples}=await import('./proof-labs.js');
  for(const sample of samples)if(!items.some(([key])=>key===sample[0]))items.push(sample);
 }
 if(!root.isConnected)return;
 for(const f of nodes){
  const guide=active.get(f);
  if(!guide)continue;
  const card=f.closest('.equation-card');
  if(card)for(const p of all(card,'.worked-example p,.formula-details li')){
   if(/[=≈≤≥]/.test(txt(p))&&!p.querySelector('a,button'))mark(p,{...guide,group:[f,p],example:''},open);
  }
 }
 if(!nodes.length&&!items?.length)return;
 if(!document.getElementById('proof-style')){
  const css=make('link');css.id='proof-style';css.rel='stylesheet';
  css.href=new URL('./proof.css',import.meta.url).href;document.head.append(css);
 }
 if(items.length)return prose(root,items.sort((a,b)=>b[0].length-a[0].length),open);
}
function math(node,raw,displayMode=true){
 if(window.katex)window.katex.render(raw,node,{displayMode,throwOnError:false,strict:'ignore',trust:false});
 else node.textContent=raw;
}
// Distinguish indices (e.g. K_d) from literal variable names in code.
function writeSymbol(dt,name){
 let start=0;
 for(const m of name.matchAll(/\b([A-Za-z])_([a-zA-Z0-9]+)(?!\w)|([α-ω])_([a-zA-Z0-9]+)(?!\w)/gu)){
  dt.append(name.slice(start,m.index)+(m[1]||m[3]),make('sub','',m[2]||m[4]));
  start=m.index+m[0].length;
 }
 dt.append(name.slice(start));
}
function action(title,click){
 const b=make('button','',title);b.type='button';b.onclick=click;return b;
}
export function render(host,selected){
 const {symbols,steps,caution,example,group,origin}=active.get(selected);
 const sheet=make('div','proof-sheet');
 const equations=make('div','proof-lines');
 const focus=group.indexOf(selected);
 const tabs=make('div','proof-tabs');
 const glossary=make('dl','proof-symbols'),reason=make('ol','proof-steps');
 for(const [name,meaning,tex] of symbols){
  const dt=make('dt');
  if(tex)math(dt,name,false);else writeSymbol(dt,name);
  glossary.append(dt,make('dd','',meaning));
 }
 for(const step of steps)reason.append(make('li','',step));
 const panels=[reason,glossary];
 const toggle=idx=>{
  panels.forEach((p,i)=>{
   p.hidden=i!==idx;
   tabs.children[i].setAttribute('aria-pressed',String(i===idx));
  });
 };
 tabs.append(action('逐步推导',()=>toggle(0)),action('符号释义',()=>toggle(1)));
 toggle(0);
 group.forEach((f,i)=>{
  const line=make('div','proof-line');
  const formula=make('div','proof-expression');
  if(f.matches('[data-tex],.eq'))math(formula,source(f));
  else formula.textContent=txt(f);
  if(group.length>1)line.append(make('span','proof-number',String(i+1)));
  if(i===focus)line.setAttribute('aria-current','true');
  line.hidden=i!==focus;
  line.append(formula);equations.append(line);
 });
 if(group.length>1){
  const summary=make('div','proof-row');
  const count=make('span','', '第 '+(focus+1)+' / '+group.length+' 式');
  const b=action('展开整组公式',()=>{
   const expand=b.getAttribute('aria-expanded')==='false';
   [...equations.children].forEach((line,i)=>line.hidden=!expand&&i!==focus);
   b.setAttribute('aria-expanded',String(expand));
   b.textContent=expand?'只看所选公式':'展开整组公式';
   const row=equations.children[focus];
   equations.scrollTop=row.offsetTop-equations.offsetTop-(equations.clientHeight-row.offsetHeight)/2;
  });
  b.setAttribute('aria-expanded','false');summary.append(count,b);sheet.append(summary);
 }
 sheet.append(equations,tabs,reason,glossary);
 if(caution)sheet.append(make('p','proof-caution',caution));
 if(example){
  const more=make('details','proof-example');
  more.append(make('summary','','代入算例'),make('p','',example));sheet.append(more);
 }
 if(origin)sheet.append(make('small','proof-origin',origin));
 host.append(sheet);
 // Retain readable type on phones and make long equations pannable by keyboard.
 if(sheet.isConnected&&group.some(f=>f.matches('[data-tex],.eq'))){
  const hint=make('p','proof-pan','长公式可左右滑动');
  hint.hidden=true;equations.after(hint);
  const measure=()=>{
   if(!sheet.isConnected)return;
   let overflow=false;
   for(const box of all(equations,'.proof-expression')){
    if(box.clientWidth&&box.scrollWidth>box.clientWidth+1){
     box.tabIndex=0;overflow=true;
    }else box.removeAttribute('tabindex');
   }
   hint.hidden=!overflow;
  };
  sheet.querySelector('.proof-row button')?.addEventListener('click',measure);
  window.requestAnimationFrame(measure);
  document.fonts?.ready.then(measure);
 }
}
let dialog;
function popup(f){
 if(!dialog){
  dialog=make('dialog','proof-popup');dialog.setAttribute('aria-labelledby','proof-heading');
  const title=make('h2');title.id='proof-heading';
  const head=make('div','proof-header');
  const close=action('×',()=>dialog.close());close.setAttribute('aria-label','关闭公式讲解');
  head.append(title,close);dialog.append(head,make('div','proof-scroll'));
  document.body.append(dialog);
  dialog.addEventListener('click',e=>{
   if(e.target!==dialog)return;
   const r=dialog.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  window.addEventListener('hashchange',()=>dialog.close());
 }
 dialog.querySelector('h2').textContent=active.get(f).title;
 const body=dialog.querySelector('.proof-scroll');body.replaceChildren();render(body,f);
 dialog.showModal();body.scrollTop=0;
}
