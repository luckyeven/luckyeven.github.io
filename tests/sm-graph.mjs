import {test} from 'node:test';
import assert from 'node:assert/strict';
import {feedback,networks} from '../docs/sm-graph.js';

test('architecture inspector matches the three lesson profiles',()=>{
 const {ppo,amp,b93}=networks;
 assert.deepEqual(Object.values(ppo).map(n=>n.total),[245310,241409]);
 assert.equal(amp.d.total,690177);
 assert.equal(b93.a.total,773823);
 assert.equal(b93.w.total,477221);
 assert.equal(b93.v.total,243201);
 assert.ok(!('d' in b93));
 for(const set of Object.values(networks))for(const net of Object.values(set)){
  for(const {cols,at} of net.fields){
   assert.ok(cols[at]);
   assert.ok(cols.every(x=>x&&!x.includes('undefined')));
  }
 }
});
test('zero-based left knee indices include encoder features and the 6 base velocities',()=>{
 const {ppo,amp,b93}=networks;
 for(const [fields,sizes,indices] of [
  [ppo.a.fields,[813,31,31],[13,3,3]],
  [amp.d.fields,[160,1],[89]],
  [b93.a.fields,[710,103,135,31],[3,13,45,3]],
  [b93.w.fields,[138,37],[75,9]],
  [b93.v.fields,[817,1],[13]]]){
  assert.deepEqual(fields.map(f=>f.cols.length),sizes);
  indices.forEach((j,i)=>assert.match(fields[i].cols[j],/左膝/));
 }
 assert.match(b93.a.fields[0].cols[620],/相对位置/);
 assert.match(b93.a.fields[0].cols[650],/相对旋转/);
});
test('detaching the middle state preserves the value but removes one contribution',()=>{
 const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8);
 close(feedback(.4,false).grad,-.512);
 close(feedback(.4,false).loss,.2048);
 for(let i=2;i<=32;i++){
  const k=i*.05,full=feedback(k,false),cut=feedback(k,true),h=1e-5;
  close((feedback(k+h,false).loss-feedback(k-h,false).loss)/(2*h),full.grad);
  close(full.loss,cut.loss);
  close(full.grad,full.first+full.last);
  close(cut.grad,full.grad/2);
  close(cut.first,0);
 }
});
