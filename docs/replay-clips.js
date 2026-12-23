import {seriesNames} from './motions/series.js?v=674200';

const $=id=>document.getElementById(id);
const groupName=c=>seriesNames[c.series]||c.series;
const normalize=value=>value.toLowerCase().replace(/\s+/g,'');

export function installClipPicker(trigger,clips,fps,onChange){
 const picker=$('clipPicker'),search=$('clipSearch'),groups=$('clipGroups'),list=$('clipResults');
 const duration=c=>((c.count-1)/fps).toFixed(2)+' 秒';
 const categories=new Map([['','全部']]);
 for(const c of clips)categories.set(c.series,groupName(c));
 let category='';

 function update(c){
  trigger.value=c.id;
  $('clipTitle').textContent=c.title;
  $('clipCode').textContent=c.id;
  $('clipInfo').textContent=' · '+groupName(c)+' · '+duration(c);
 }
 update(clips.find(c=>c.id===trigger.value));
 function pick(c){
  picker.close();
  if(c.id===trigger.value)return;
  update(c);
  onChange();
 }
 const filters=[];
 for(const [id,name] of categories){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=name;
  const count=document.createElement('span');
  button.append(count);
  button.onclick=()=>{category=id;render()};
  groups.append(button);
  filters.push({id,button,count});
 }
 // Keep the selected row and keyboard focus stable while filtering.
 const catalogue=clips.map(c=>{
  const button=document.createElement('button');
  button.type='button';
  button.value=c.id;
  const title=document.createElement('strong'),meta=document.createElement('span');
  title.textContent=c.title;
  meta.textContent=[c.id,groupName(c),duration(c)].join(' · ');
  button.append(title,meta);
  button.onclick=()=>pick(c);
  return {c,button,key:normalize([c.id,c.title,groupName(c)].join(' '))};
 });
 let rows;
 const empty=document.createElement('button');
 empty.type='button';
 empty.id='clipReset';
 empty.textContent='没有匹配的动作，清空筛选';
 empty.onclick=()=>{category='';search.value='';render();search.focus()};
 function render(){
  const term=normalize(search.value),counts=new Map();
  let shown=0;
  for(const {c,button,key} of rows){
   const hit=key.includes(term);
   if(hit){
    counts.set('',(counts.get('')||0)+1);
    counts.set(c.series,(counts.get(c.series)||0)+1);
   }
   button.hidden=!hit||Boolean(category&&category!==c.series);
   if(!button.hidden)shown++;
  }
  for(const {id,button,count} of filters){
   button.setAttribute('aria-pressed',String(id===category));
   count.textContent=counts.get(id)||0;
  }
  $('clipCount').textContent=shown+' 段';
  empty.hidden=shown>0;
  list.scrollTop=0;
 }
 trigger.onclick=()=>{
  category='';
  search.value='';
  // Keep the current choice first without starting the list midway through the catalogue.
  const current=catalogue.find(row=>row.c.id===trigger.value);
  rows=[current,...catalogue.filter(row=>row!==current)];
  for(const row of rows)row.button.setAttribute('aria-current',String(row===current));
  list.replaceChildren(...rows.map(row=>row.button),empty);
  picker.showModal();
  groups.scrollTop=0;
  render();
  if(matchMedia('(pointer:fine)').matches)search.focus({preventScroll:true});
 };
 search.oninput=()=>render();
 search.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='ArrowDown'||e.key==='Enter'){
   e.preventDefault();
   const match=rows.find(row=>!row.button.hidden);
   if(e.key==='Enter')match?.button.click();
   else match?.button.focus();
  }
 };
 list.onkeydown=e=>{
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  e.preventDefault();
  const visible=rows.filter(row=>!row.button.hidden);
  const index=visible.findIndex(row=>row.button===e.target);
  if(e.key==='ArrowUp'&&index===0)search.focus();
  else visible[index+(e.key==='ArrowDown'?1:-1)]?.button.focus();
 };
 $('clipClose').onclick=()=>picker.close();
 picker.addEventListener('click',e=>{if(e.target===picker)picker.close()});
}
