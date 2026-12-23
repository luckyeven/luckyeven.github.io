import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actorPass} from '../docs/sm-actor-lab.js';

test('actor lab follows the goal and observation branches independently',()=>{
 const a=actorPass(.6,-.5),b=actorPass(.6,-.4);
 assert.ok(Math.abs(a.z-.541)<.001);
 assert.ok(Math.abs(a.loss-.30708)<.00001);
 assert.equal(a.z,b.z);
 assert.ok(Math.abs(b.a-a.a+.04)<1e-12);
 assert.ok(Math.abs(a.n.reduce((s,v)=>s+v,0))<1e-12);
});
test('both encoder and decoder gradients agree with numerical differentiation',()=>{
 for(const g of [-1,-.6,0,.2,.6,1])for(const o of [-1,-.5,0,.6,1]){
  const {weights,grad,next,loss}=actorPass(g,o);
  assert.ok(actorPass(g,o,next).loss<=loss);
  grad.forEach((val,k)=>{
   const h=1e-6,calc=d=>actorPass(g,o,weights.map((w,i)=>i===k?w+d:w)).loss;
   assert.ok(Math.abs((calc(h)-calc(-h))/(2*h)-val)<1e-8);
  });
 }
});
