// Run with the same jsdom dependency as site-dom.cjs.
// After *reviewing* a change to the formula order, update with --record.
const {install,until,byId,root}=require('./site-dom.cjs');
const {readFileSync,writeFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const file=__dirname+'/proof-order.json';
const read=name=>JSON.parse(readFileSync(root+'/'+name,'utf8'));
const load=name=>import(pathToFileURL(root+'/'+name).href);

async function run(){
 const proof=await load('proof.js'),{courses}=await load('engineering.js');
 const keys=[...new Set([...courses,...read('deployment-course.json'),...read('book-notes.json')].map(x=>x.id).concat('rsl-rl','ppo-amp'))].map(id=>'course='+id);
 keys.push(...Object.keys(read('lessons/index.json').repos).map(id=>'repo='+encodeURIComponent(id)));
 const signatures={};let total=0,inline=0,groups=0;
 async function check(key,scope){
  const list=[...scope.querySelectorAll(key==='derive'?'.eq':'[data-tex]')];
  const before=scope.textContent;
  const cleanup=await proof.install(scope,key);
  assert.equal(before===scope.textContent,true,key+' changed the text of the lesson');
  const rows=[...scope.querySelectorAll('.proof-ready')];
  const records=new Set();
  for(const [i,f] of list.entries()){
   const g=proof.explain(f);
   assert(g&&g.group.includes(f),key+' has no derivation at '+(i+1));
   assert(f.matches('[role=button][tabindex="0"]'),key);
   total++;
  }
  for(const f of rows){
   const g=proof.explain(f);
   assert(g?.title&&g.symbols.length&&g.steps.length>=2,key+' · '+g?.title);
   for(const [symbol,meaning] of g.symbols)assert(symbol&&meaning,key+' · '+g.title+' · '+symbol);
   for(const step of g.steps)assert(step?.trim(),key);
   if(records.has(g))continue;
   records.add(g);
   const box=document.createElement('div');
   proof.render(box,f);
   assert.equal(box.querySelectorAll('.proof-line').length,g.group.length,key);
   assert(!box.querySelector('.katex-error'),key+' · '+g.title);
   box.querySelector('.proof-tabs button:last-child').click();
   assert(!box.querySelector('.proof-symbols').hidden);
   if(g.group.length>1){
    box.querySelector('.proof-row button').click();
    assert.equal(box.querySelectorAll('.proof-line:not([hidden])').length,g.group.length);
   }
  }
  inline+=rows.length-list.length;
  groups+=new Set(list.map(proof.explain)).size;
  if(list.some(n=>!n.closest('.equation-card'))){
   const tex=list.map(n=>n.dataset.tex||n.textContent.trim().replaceAll('\r',''));
   signatures[key]=[tex.length,createHash('sha256').update(JSON.stringify(tex)).digest('hex').slice(0,16)];
  }
  cleanup?.();
 }
 for(const [i,key] of keys.entries()){
  const w=install('read.html','?'+key);
  try{
   await import(pathToFileURL(root+'/reader.js').href+'?proof='+i);
   await until(()=>!byId('reader').hidden||byId('loading').querySelector('h2'));
   assert(!byId('reader').hidden,key);
   await check(key,byId('article'));
  }finally{w.close()}
 }
 const sm=await load('sm-course.js'),{route}=await load('sm-route.js');
 const w=install('index.html');
 for(const [i,{html}] of sm.lessons.entries()){
  const a=document.createElement('article');a.innerHTML=html;document.body.append(a);
  await check('sm-'+route[i].id,a);a.remove();
 }
 w.close();
 const d=install('derive.html');
 await check('derive',document.querySelector('.proof-body'));d.close();
 const paper=install('read.html','?paper=2612.25700');
 await import(pathToFileURL(root+'/reader.js').href+'?proof=paper');
 await until(()=>!byId('reader').hidden);
 assert(byId('article').querySelector('[data-tex]'));
 await proof.install(byId('article'),'paper=2612.25700');
 assert(!document.querySelector('.proof-ready,#proof-style'));paper.close();
 if(process.argv.includes('--record'))writeFileSync(file,JSON.stringify(signatures,null,2)+'\n');
 assert.deepEqual(signatures,JSON.parse(readFileSync(file,'utf8')),'Review the affected proof ranges when an equation changes.');
 console.log({lessons:keys.length+sm.lessons.length+1,total,groups,inline});
}
run().then(()=>process.exit(0)).catch(error=>{console.error(error);process.exit(1)});
