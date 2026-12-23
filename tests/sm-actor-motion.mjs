import {test} from 'node:test';
import assert from 'node:assert/strict';
import {repeatSample} from '../docs/sm-actor-lab.js';

test('repeated training re-evaluates on the same input after every weight update',()=>{
 for(const g of [-1,-.3,0,.6,1])for(const o of [-1,-.5,0,.8,1]){
  const runs=repeatSample(g,o);
  assert.equal(runs.length,31);
  for(let i=1;i<runs.length;i++){
   const a=runs[i-1],b=runs[i];
   assert.equal(b.g,g);
   assert.equal(b.o,o);
   assert.deepEqual(b.weights,a.next);
   assert.equal(b.q,o+.5*b.a);
   assert.ok(Number.isFinite(b.loss)&&b.loss<=a.loss);
  }
 }
});
