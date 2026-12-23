import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {sequence,phases} from '../docs/sm-flow-steps.js';
import {diagram,locate} from '../docs/sm-flow.js';
import {route} from '../docs/sm-route.js';
import {links} from '../docs/sm-depth.js';
const base=process.env.B93_PROJECT_DIR;
test('playback covers the same actor in two environments and distinguishes backward from step',()=>{
 let count={m:0,a:0,v:0};
 const writes=[];
 for(const [i,row] of sequence.entries()){
  assert.equal(locate(String(i+1)),i);
  const svg=diagram(row);
  assert.equal(svg.match(/data-fn=/g).length,9);
  assert.equal((svg.match(/<animateMotion/g)||[]).length,row.edges.length);
  assert.doesNotMatch(svg,/undefined|NaN/);
  if(row.kind==='write'){
   assert.ok(row.write);
   count[row.write]+=row.write==='v'?20:1;
   writes.push(row.write);
  }else assert.equal(row.write,undefined);
  if(row.kind==='grad')assert.ok(row.edges.every(edge=>!/[eb]/.test(edge)));
  if(row.phase===1)assert.ok(!row.nodes.includes('a'));
  if(row.phase===2||row.phase===3)assert.ok(!row.nodes.includes('e'));
  if(row.phase===4)assert.ok(row.nodes.every(k=>'dv'.includes(k)));
  assert.deepEqual(row.counts,count);
 }
 assert.deepEqual(writes,['m','m','a','v']);
 assert.deepEqual(count,{m:2,a:1,v:20});
 assert.ok(sequence.at(-1).edges.includes('ae'));
 assert.ok(sequence.some(r=>r.edges.includes('ma')&&r.kind==='grad'));
 assert.ok(sequence.some(r=>r.edges.includes('vi')&&r.kind==='grad'));
 assert.ok(sequence.some(r=>r.edges.includes('id')&&r.source.code.includes('detach()')));
});
test('lesson links jump to the right phases and keep the previous chapter ID',()=>{
 assert.equal(route[7].hash,'#sm-4');
 assert.match(route[7].title,/策略与价值/);
 assert.doesNotMatch(route[7].title,/B93/);
 for(const [n,[slug]] of phases.entries())assert.equal(sequence[locate(slug)].phase,n);
 for(const [url] of links.flat()){
  if(url.startsWith('flow/'))assert.ok(phases.some(([k])=>url==='flow/'+k));
 }
 assert.equal(locate('999'),0);
 assert.equal(locate('nonsense'),0);
});
test('all displayed code matches the pinned Python implementation and training schedule',{skip:!base},()=>{
 const config=JSON.parse(readFileSync(join(base,'checkpoints/latest/config.json'))).runner_cfg;
 assert.deepEqual([config.wm.num_batches,config.wm.batch_size,config.wm.horizon],[2,1024,8]);
 assert.deepEqual([config.policy.num_batches,config.policy.batch_size,config.policy.horizon],[1,768,32]);
 assert.deepEqual([config.policy.gamma,config.policy.lam],[.99,.95]);
 for(const {source:{file,ln,code}} of sequence){
  const raw=readFileSync(join(base,'src/supermimic',file),'utf8').split(/\r?\n/);
  const actual=raw.slice(ln-1,ln-1+code.split('\n').length);
  const indent=Math.min(...actual.filter(l=>l.trim()).map(l=>l.match(/^ */)[0].length));
  assert.equal(actual.map(l=>l.slice(indent)).join('\n'),code,file+'#L'+ln);
 }
});
