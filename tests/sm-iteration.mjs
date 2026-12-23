import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {iteration,modes} from '../docs/sm-iteration.js';
for(const n of [1096,256])test('B93 playback tracks one successful learning event for '+n+' environments',()=>{
 const rows=iteration(n);
 const totals=[0,0,0];
 for (const r of rows){
  if(r.step>=0)totals[r.step]++;
  assert.deepEqual(r.count,totals);
  assert.ok(r.frame===null||(r.frame>=80&&r.frame<=111));
 }
 assert.deepEqual(totals,[2,1,20]);
 assert.deepEqual(rows.filter(r=>r.step>=0).map(r=>r.step),[0,0,1,...Array(20).fill(2)]);
 assert.equal(rows.filter(r=>r.stage===1&&r.ln===163).length,14);
 assert.equal(rows.filter(r=>r.stage===2&&r.ln!==201).length,16);
 assert.deepEqual(rows.filter(r=>r.stage===3&&r.ln===49).map(r=>r.frame),Array.from({length:16},(_,i)=>110-i));
 assert.ok(rows.find(r=>r.stage===4&&r.ln===188).tensor.includes(n===1096?'16384':'4096'));
});
test('Player excerpts match pinned repository line numbers',{skip:!process.env.B93_PROJECT_DIR},()=>{
 for(const {src,file,ln} of iteration()){
  const lines=readFileSync(join(process.env.B93_PROJECT_DIR,'src/supermimic',file),'utf8').split('\n');
  const excerpt=lines.slice(ln-1,ln-1+src.split('\n').length);
  const pad=excerpt[0].match(/^ */)[0].length;
  assert.equal(excerpt.map(l=>l.slice(pad)).join('\n'),src,file+'#L'+ln);
 }
});
test('Frozen parameters still pass gradients from imagined outcomes to the actor',()=>{
 const states=iteration();
 const backward=states.filter(row=>row.stage===3&&row.ln===49);
 assert.equal(backward.length,16);
 for(const row of backward){
  assert.deepEqual(modes(row),['冻结','求梯度','冻结']);
  assert.deepEqual(row.count,[2,0,0]);
 }
 for(const row of states)assert.equal(modes(row).indexOf('更新'),row.step);
});
