// Text search deliberately matches complete identifiers, including comments.
// Keep line numbers outside textContent so copying a program is lossless.
const ident=/\b[A-Za-z_][A-Za-z_0-9]*\b/g;
export function matches(text,name){
  if(!/^[A-Za-z_][A-Za-z_0-9]*$/.test(name))return [];
  return Array.from(text.matchAll(ident)).filter(m=>m[0]===name).map(m=>m.index);
}
function node(tag,text,cls){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
function atClick(event,row){
  const {clientX:x,clientY:y}=event;
  if(x-row.getBoundingClientRect().left<parseFloat(getComputedStyle(row).fontSize)*2.1)return '';
  if(window.getSelection()?.toString())return '';
  const position=document.caretPositionFromPoint?.(x,y);
  const range=position?null:document.caretRangeFromPoint?.(x,y);
  const cursor=position?.offsetNode||range?.startContainer;
  const offset=position?.offset??range?.startOffset;
  if(!cursor||cursor.nodeType!==3||!row.contains(cursor))return '';
  const m=[...cursor.data.matchAll(ident)].find(match=>offset>=match.index&&offset<=match.index+match[0].length);
  return m?.[0]||'';
}
const managed=new WeakMap();
export function lineTools(pre,block=pre,numbering=1){
  if(managed.has(pre))return managed.get(pre);
  let rows=[],picked,marked=[],current=-1;
  const tools=node('div',undefined,'study-line-tools');
  const help=node('small','点行号高亮，点变量定位同名标识符');
  const search=node('input');search.type='search';search.placeholder='查找变量';search.maxLength=96;
  search.setAttribute('aria-label','在本段代码中查找标识符');
  const backward=node('button','↑'),forward=node('button','↓');
  backward.title='上一处';forward.title='下一处';
  for(const b of [backward,forward]){b.type='button';b.setAttribute('aria-label',b.title);}
  const status=node('output','');
  tools.append(search,status,backward,forward,help);
  function select(row,reveal){
    if(picked)picked.classList.remove('picked-line');
    picked=row;
    if(!row)return;
    row.classList.add('picked-line');
    if(reveal){
      const viewport=pre.getBoundingClientRect(),target=(marked[current]||row).getBoundingClientRect();
      pre.scrollTop+=target.top-viewport.top-pre.clientHeight*.32;
      if(target.left<viewport.left||target.right>viewport.right)
        pre.scrollLeft+=target.left-viewport.left-pre.clientWidth*.34;
      const next=row.getBoundingClientRect();
      if(next.top<130||next.top>innerHeight-32)row.scrollIntoView({block:'center',inline:'nearest'});
    }
  }
  function unmark(){
    for(const item of marked)item.replaceWith(document.createTextNode(item.textContent));
    for(const row of new Set(marked.map(m=>m.row)))row.normalize();
    marked=[];current=-1;
  }
  function navigate(next,reveal=true){
    const H=marked.length;
    forward.disabled=backward.disabled=H<2;
    if(!H){
      status.textContent=search.value?'0 处':'';
      return;
    }
    if(marked[current])marked[current].classList.remove('is-current');
    current=(H+next)%H;
    const hit=marked[current];
    hit.classList.add('is-current');
    status.textContent=(current+1)+' / '+H;
    select(hit.row,reveal);
  }
  function trace(name,row){
    unmark();select(null);
    if(name){
      for(const r of rows){
        const text=r.textContent,ids=matches(text,name);
        if(!ids.length)continue;
        const fragments=[];let start=0;
        for(const i of ids){
          const hit=node('mark',name,'study-match');hit.row=r;
          fragments.push(text.slice(start,i),hit);
          marked.push(hit);start=i+name.length;
        }
        r.replaceChildren(...fragments,text.slice(start));
      }
    }
    const index=row?marked.findIndex(hit=>hit.row===row):0;
    navigate(Math.max(0,index),!row);
    help.textContent=name?'仅按同名文本定位，含注释':'点行号高亮，点变量定位同名标识符';
  }
  backward.onclick=()=>navigate(current-1);
  forward.onclick=()=>navigate(current+1);
  search.oninput=()=>trace(search.value.trim());
  search.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();navigate(current+(e.shiftKey?-1:1));}
    if(e.key==='Escape'){search.value='';trace('');}
  };
  const refresh=()=>{
    search.value='';unmark();picked=null;
    if(!block.querySelector('[data-line]')){
      const lines=block.textContent.split('\n');
      if(lines.length<2)return;
      const children=lines.map((line,i)=>{
        const span=node('span',line);
        span.dataset.line=i+numbering;
        return span;
      });
      block.replaceChildren(...children.flatMap((row,i)=>i?['\n',row]:[row]));
    }
    rows=[...block.querySelectorAll('[data-line]')];
    for(const r of rows)r.classList.add('study-line');
    pre.classList.add('study-lines');
    pre.tabIndex=0;
    pre.before(tools);tools.hidden=false;
    trace('');
  };
  const handle={
    refresh,
    clear(){tools.hidden=true;rows=[];marked=[];current=-1;picked=null;},
    selectLine(row){search.value='';trace('');select(row);}
  };
  pre.addEventListener('click',e=>{
    const row=e.target.closest('.study-line');
    if(!row||window.getSelection()?.toString())return;
    const term=e.target.matches('.study-match')?e.target.textContent:atClick(e,row);
    if(term){search.value=term;trace(term,row);}
    else handle.selectLine(row===picked?null:row);
  });
  pre.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown'].includes(e.key)||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
    e.preventDefault();search.value='';unmark();navigate(0);
    const index=Math.max(0,Math.min(rows.length-1,rows.indexOf(picked)+(e.key==='ArrowUp'?-1:1)));
    select(rows[index],true);
  });
  managed.set(pre,handle);
  return handle;
}
export function decoratePrograms(article){
  for(const pre of article.querySelectorAll('pre:not(.study-lines)')){
    if(pre.closest('.file-view'))continue;
    const code=pre.querySelector('code')||pre;
    if(code.childElementCount||code.textContent.trim().split('\n').length<3)continue;
    if(!pre.closest('.code-window,.sim-listing,.gait-source,.rsl-code'))continue;
    const range=pre.closest('.sim-listing')?.querySelector('a[href*="#L"]')?.hash.match(/^#L(\d+)/);
    lineTools(pre,code,Number(range?.[1]||1)).refresh();
  }
}
