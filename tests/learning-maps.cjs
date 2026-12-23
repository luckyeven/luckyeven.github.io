// node tests/learning-maps.cjs with the same jsdom environment as site-dom.cjs.
const assert=require('node:assert/strict');
const {install,byId,all,until}=require('./site-dom.cjs');
async function main(){
 const w=install('index.html');
 const dialog=byId('lmLesson');
 dialog.showModal=()=>{dialog.open=true};
 dialog.close=()=>{dialog.open=false};
 const smKey='b93-supermimic-map-v1',old=JSON.stringify({last:'ppo',pass0:true,pass1:true});
 localStorage.setItem(smKey,old);
 const {learningMaps:maps,mapAt}=await import('../docs/map-courses.js');
 const {catalogIndex}=await import('../docs/search-engine.js');
 const index=new Set(catalogIndex([]).map(row=>row.href));
 await import('../docs/notebook.min.js');
 await import('../docs/sm-map.js');
 const route=hash=>{history.replaceState(null,'','/'+hash);w.dispatchEvent(new Event('popstate'))};
 const filters=all('#maps [data-filter]');
 assert.equal(byId('maps').hidden,false);
 assert.equal(byId('home').hidden,true);
 assert.equal(maps.length,7);
 assert.match(all('.lm-card')[0].textContent,/自测 2 \/ 12/);
 assert.equal(all('.lm-card .lm-watermark').length,6);
 for(const [i,course] of maps.entries()){
   const card=all('.lm-card')[i];
   assert.equal(card.querySelector('.lm-watermark')?.textContent,course.sm?undefined:'课程未完成');
   const advice=card.querySelector('.lm-advice');
   if(course.sm){assert.equal(advice,null);continue}
   assert.equal(advice.textContent,course.note?'建议只看原论文和论文笔记':'建议只看原论文');
   assert.deepEqual([...advice.querySelectorAll('a')].map(a=>a.getAttribute('href')),[course.paper,course.note].filter(Boolean));
 }
 for(const [i,n] of [7,2,3,2].entries()){
   filters[i].click();
   assert.equal(all('.lm-card:not([hidden])').length,n);
 }
 filters[0].click();
 assert.deepEqual(all('.lm-card .lm-primary').map(a=>a.hash),maps.map(c=>c.hash));
 for(const hash of ['#map-ppo/0','#map-ppo/13','#map-ppo/1/2','#map-unknown','#map-ppo/01','#map-supermimic','#home/1']){
   assert.equal(mapAt(hash),null);
   route(hash);assert.equal(byId('maps').hidden,false);
 }
 route('#home');
 assert.match(byId('smTrail').textContent,/继续第 06 课/);
 for(const c of maps){
   assert.equal(c.units.length,4);
   assert.equal(c.lessons.length,12);
   assert.ok(index.has('./'+c.hash));
   if(c.sm)continue;
   route(c.hash);
   const current=()=>byId('mapRoute').querySelector('[data-start]');
   assert.equal(current().hash,c.lessons[0].hash);
   assert.equal(all('.lm-stage').length,4);
   assert.equal(all('.lm-board a').length,12);
   assert.equal(byId('navLinks').querySelector('[aria-current=true]').hash,'#maps');
   const {default:rows}=await import('../docs/maps/'+c.id+'.js');
   assert.equal(rows.length,c.lessons.length);
   for(const l of c.lessons){
     assert.ok(index.has('./'+l.hash),l.hash);
     assert.equal(mapAt(l.hash)?.lesson,l);
     const [content,example,prompt,options,answer,reason]=rows[l.index];
     assert.equal(new Set(options).size,3);
     assert.ok(Number.isInteger(answer)&&options[answer]);
     assert.ok([content,example,prompt,reason].every(s=>typeof s==='string'&&s.length>6));
     route(l.hash);
     await until(()=>dialog.open&&all('#lmLesson [data-option]').length===3);
     assert.equal(byId('lmHeading').textContent,l.title);
     assert.equal(byId('lmPrompt').textContent,prompt);
     const choices=all('#lmLesson [data-option]');
     const bar=byId('mapRoute').querySelector('progress');
     choices[(answer+1)%3].click();
     assert.equal(bar.value,l.index);
     choices[answer].click();choices[answer].click();
     assert.equal(bar.value,l.index+1);
     assert.ok(dialog.textContent.includes(reason));
     assert.equal(all('.lm-board a.lm-done').length,l.index+1);
     dialog.querySelector('[data-dismiss]').click();
     assert.ok(!dialog.open);
     assert.equal(location.hash,c.hash);
     assert.equal(current().hash,c.lessons[(l.index+1)%12].hash);
   }
 }
 route('#maps');
 assert.equal(all('.lm-card').filter(row=>row.textContent.includes('12 / 12')).length,6);
 assert.equal(localStorage.getItem(smKey),old);
 route('#map-ppo');byId('mapRoute').querySelector('[data-step="3"]').click();
 await until(()=>byId('lmPrompt'));
 dialog.querySelector('.lm-bottom .lm-primary').click();
 await until(()=>byId('lmPrompt')&&location.hash==='#map-ppo/5');
 dialog.querySelector('[data-dismiss]').click();
 await until(()=>!dialog.open&&location.hash==='#map-ppo');
 route('#map-twist2/2');route('#labs');
 await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(dialog.open,false);
 assert.equal(byId('labs').hidden,false);
 console.log('PASS · 7 maps, 72 lessons & quizzes, filters, search, isolated progress, direct URLs and Back');
 w.close();
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
