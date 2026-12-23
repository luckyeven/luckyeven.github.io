import test from 'node:test';
import assert from 'node:assert/strict';
import {statePath,returnPath,rolloutExample} from '../docs/sm-flow-rollout.js';

function slope(fn,x){
 const h=1e-6;
 return (fn(x+h)-fn(x-h))/(2*h);
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);

test('the negative return gradient includes the survival weight and the value cap',()=>{
 for(const p of [0,.2,.4,1]){
  const reward=returnPath(p,0);
  near(reward.total,rolloutExample(p).total);
  near(reward.grad,-(.99**2)*.9*(1-p));
  for(const branch of [1,2]){
   const value=returnPath(p,branch);
   assert.equal(value.capped,branch===2);
   near(value.total,rolloutExample(p,value.input).total);
   near(value.grad,slope(v=>-rolloutExample(p,v).total,value.input));
   if(branch===2)assert.equal(value.grad,0);
  }
 }
});

test('freezing preserves the input Jacobian and detach blocks only its gradient path',()=>{
 for(const upstream of [-3,-.3,0,2,3]){
  const frozen=statePath(upstream),cut=statePath(upstream,true);
  near(frozen.next,.74);
  near(frozen.psi,.3);
  near(frozen.contribution,slope(a=>upstream*statePath(upstream,false,a).next,.8));
  assert.equal(cut.psi,frozen.psi);
  assert.equal(cut.next,frozen.next);
  assert.equal(cut.upstream,frozen.upstream);
  assert.equal(cut.contribution,0);
 }
});
