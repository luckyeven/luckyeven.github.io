import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lessons} from '../docs/sm-course.js';
import {chapters,links} from '../docs/sm-depth.js';
import {pass,update} from '../docs/sm-neural.js';
import {tour} from '../docs/sm-source.js';
import {projects,starter} from '../docs/sm-projects.js';
const file=name=>readFileSync(new URL('../docs/'+name,import.meta.url),'utf8');
test('91 concise explanations and routes cover all 12 lessons',()=>{
 assert.equal(lessons.length,12);
 assert.equal(chapters.flat().length,91);
 for(const [i,m] of lessons.entries()){
  assert.equal(chapters[i].length,m.html.match(/<h3>/g).length);
  for(const [url,label] of links[i]){
   assert.match(url,/^(?:(graph|source|neural|iteration|faults|projects)(\/(ppo|amp|b93|[1-8]))?|flow(\/(collect|world|imagine|back|critic|next))?)$/);
   assert.ok(label.length);
  }
 }
});
test('nine derivatives, central differences, disconnected branch and both optimizers',()=>{
 const p=[.6,-.4,.1,-.7,.5,-.1,.8,-.6,.05],h=1e-6,zeros=p.map(()=>0);
 for(const nl of [false,true])for(const x of [[.5,-.25],[1,-1],[-.1,.25]]){
  const calc=w=>pass(w,x,.2,nl),{g,loss}=calc(p);
  for(const [i,d] of g.entries()){
   const evalAt=step=>calc(p.map((val,j)=>val+(i===j?step:0))).loss;
   assert.ok(Math.abs((evalAt(h)-evalAt(-h))/(2*h)-d)<1e-8);
  }
  for(const adam of [true,false]){
   const updated=update(p,g,zeros,zeros,1,.01,adam);
   assert.ok(calc(updated.p).loss<loss);
   g.forEach((d,i)=>assert.ok(Math.abs(updated.p[i]-p[i]+.01*(adam?d/(Math.abs(d)+1e-8):d))<1e-10));
  }
  const stopped=calc(p.map((v,i)=>i===6?0:v));
  assert.ok(stopped.g.slice(0,3).every(d=>d===0));
 }
});
test('reference exercises and selected source rows are complete',()=>{
 const refs=JSON.parse(file('sm-snippets.json'));
 for(const p of projects){
  const src=file('examples/'+p.file),work=starter(p,src);
  assert.equal(work.match(/# TODO/g).length,p.holes.length);
  assert.ok(src.length>600);
 }
 for(const [k,items] of Object.entries(tour)){
  const code=k==='b93'?null:file('examples/'+projects[k==='amp'?2:1].file).split('\n');
  for(const [title,a,b,n,tex,info,grad,id] of items){
   assert.ok(title&&tex&&info&&grad);
   assert.ok(a<=n&&n<=b);
   assert.ok((id?refs[id][n]:code[n-1]).trim().length);
  }
 }
});
import {streak,pendulum,blend,knee} from '../docs/sm-practice.js';
import {traces} from '../docs/sm-pendulum-data.js';
test('browser exercises use the four-beat probability and recorded CPU samples',()=>{
 assert.deepEqual(streak(0),[.5,.25,.125,.0625]);
 assert.ok(streak(3.65)[3]>.90);
 assert.equal(blend(0).mixed,.8589);
 assert.equal(blend(1).mixed,.7511);
 assert.equal(blend(.3).mixed.toFixed(4),'0.8266');
 assert.deepEqual(pendulum(0),{before:.25,after:.25,end:16});
 assert.ok(traces.before.slice(0,-1).every(v=>Math.abs(v)<.5));
 assert.ok(pendulum(16).before>=.5);
 assert.equal(pendulum(200).before,pendulum(16).before);
 assert.equal(traces.after.length,201);
 assert.ok(traces.after.every(v=>Math.abs(v)<.5));
 assert.equal(knee(95).error.toFixed(2),'-0.85');
 assert.equal(knee(100).error.toFixed(2),'-2.58');
 for(let frame=75;frame<=115;frame++){
  const {ref,actual}=knee(frame);
  assert.ok(Math.min(ref,actual)>32&&Math.max(ref,actual)<49);
 }
});
test('practice links and commands keep training separate from CPU playback',()=>{
 assert.ok(links[6].some(([url])=>url==='projects/3'));
 assert.match(projects[3].cmd,/sm_b93\.py/);
 assert.doesNotMatch(projects[3].cmd,/resume|cuda/);
 assert.match(projects[3].train,/cuda.is_available/);
 assert.match(projects[3].after,/exit-code/);
 for(const f of ['sm-depth.js','sm-source.js','sm-map.js','sm-studio.js','sm-studio.html','sm-projects.js']){
  assert.doesNotMatch(file(f),/毕业项目|验收记录|做对应项目/);
 }
});
