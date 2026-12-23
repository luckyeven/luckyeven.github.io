import test from 'node:test';
import assert from 'node:assert/strict';
import {pass,traceParameter,update} from '../docs/sm-neural.js';

const p=[.6,-.4,.1,-.7,.5,-.1,.8,-.6,.05],y=.2;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12, a+' ≠ '+b);
test('forward summands and backward factors reproduce every neuron and derivative',()=>{
 for(const nl of [false,true])for(const x of [[.5,-.25],[-.75,1],[0,0]]){
  const r=pass(p,x,y,nl);
  for(const i of p.keys()){
   const {products,factors}=traceParameter(p,x,r,i,nl);
   close(products.reduce((a,b)=>a+b),i<6?r.z[Math.floor(i/3)]:r.a);
   close(factors.reduce((a,[,b])=>a*b,1),r.g[i]);
   assert.equal(factors.length,[4,4,3,4,4,3,2,2,1][i]);
  }
 }
});
test('v1=0 cuts only the hidden branch and v1 itself can recover',()=>{
 const cut=p.with(6,0),x=[.5,-.25],zeros=p.map(()=>0);
 const r=pass(cut,x,y);
 assert.ok(r.g.slice(0,3).every(a=>a===0));
 assert.ok(r.g.slice(3).every(a=>a!==0));
 assert.equal(traceParameter(cut,x,r,0).factors[1][1],0);
 const next=update(cut,r.g,zeros,zeros,1,.1,false).p;
 assert.deepEqual(next.slice(0,3),cut.slice(0,3));
 assert.notEqual(next[6],0);
 assert.ok(Math.abs(pass(next,x,y).e)<Math.abs(r.e));
});
