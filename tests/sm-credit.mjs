import test from 'node:test';
import assert from 'node:assert/strict';
import {credit} from '../docs/sm-credit.js';

// Allow an independent perturbation of each occurrence of k, or of a₀.
// With all occurrences sharing k, dL/dk is the sum of the separate derivatives.
function simulate(k,tail,change=0,slot=-1,nudge=0){
 let x=1,loss=0;
 for(let t=0;t<16;t++){
  const action=-(k+(slot===t||slot===-1?change:0))*x+(t===0?nudge:0);
  x+=.5*action;
  loss+=.99**t*x*x/2;
 }
 return {x,loss:loss+(tail ? .99**16*x*x/2 : 0)};
}
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`);
function slope(fn){const h=1e-6;return (fn(h)-fn(-h))/(2*h)}
test('all 16 local derivatives sum to the shared parameter gradient',()=>{
 for(const tail of [false,true])for(const k of [0,.05,.12,.2,.3,.4]){
  const {rows,grad,loss,sensitivity}=credit(k,tail);
  assert.equal(rows.length,16);
  close(loss,simulate(k,tail).loss);
  close(rows[15].next,simulate(k,tail).x);
  close(grad,slope(h=>simulate(k,tail,h).loss));
  let sum=0;
  for(let t=15;t>=0;t--){
   const row=rows[t];
   close(row.grad,slope(h=>simulate(k,tail,h,t).loss));
   sum+=row.grad;
   close(row.sum,sum);
  }
  close(sum,grad);
  close(sensitivity,slope(h=>simulate(k,tail,0,-1,h).x));
  close(rows[0].actionGrad,slope(h=>simulate(k,tail,0,-1,h).loss));
 }
});
test('a frozen terminal value contributes its input derivative without changing actions',()=>{
 const on=credit(.2,true),off=credit(.2,false);
 close(on.loss-off.loss,-(.99**16)*on.value);
 close(on.grad-off.grad,-8*.99**16*.9**31);
 close(on.seed,.99**16*.9**16);
 close(off.seed,0);
 on.rows.forEach((r,t)=>close(r.action,off.rows[t].action));
});
