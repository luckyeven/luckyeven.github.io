import test from 'node:test';
import assert from 'node:assert/strict';
import {networks,sizes,layerWalk,layerReadout} from '../docs/sm-experiments.js';

test('A complete network walk reverses every hidden operation and counts each affine layer once',()=>{
 for(const [c,net] of networks.entries()){
  const walk=layerWalk(c),forward=walk.filter(o=>!o.back),back=walk.filter(o=>o.back);
  const hidden=net.widths.slice(1,-1).flatMap((_,i)=>['linear','norm','gelu'].map(op=>({i:i+1,op})));
  assert.deepEqual(forward.slice(1,1+hidden.length),hidden);
  assert.equal(forward.at(-1).op,c===0?'tanh':'out');
  assert.deepEqual(back.filter(o=>o.op!=='seed'),forward.slice().reverse().map(o=>({...o,back:true})));
  const layerSizes=sizes(net.widths);
  for(const [frame,{i}] of walk.entries()){
   const read=layerReadout(c,frame);
   for(const key of ['body','eq','title','params','code','more']){
    assert.ok(read[key].length);
    assert.doesNotMatch(read[key],/NaN|undefined|Infinity/);
   }
   assert.equal(read.i,i);
   if(i)assert.ok(read.params.endsWith('= '+layerSizes[i].toLocaleString('en-US')+'。'));
  }
  assert.match(layerReadout(c,walk.length-1).code,/learner_utils/);
 }
});
test('Each module has a distinct source of the upstream gradient',()=>{
 for(const [c,pattern] of [/tanh/,/回报/,/固定.*目标/,/仿真记录/].entries()){
  assert.match(layerReadout(c,layerWalk(c).findIndex(o=>o.back)).body,pattern);
 }
});
