// Run from the repository with: node --test tests/replay-engine.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {compileActor,runPolicy,templatePolicy,validatePolicy} from '../docs/replay-engine.js';
import {simulate} from '../docs/replay-runtime.js';
import {trainSmall} from '../docs/replay-fit.js';
import {experiment} from '../docs/replay-experiment.js';
import {inspectTrack,peakDifference,describe} from '../docs/replay-lab.js';
import init from '../docs/vendor/mujoco/mujoco.js';

const read=name=>readFileSync(new URL('../docs/'+name,import.meta.url));
const xml=read('model/xuandun_b93.xml').toString();
const joints=[...xml.matchAll(/<motor name="([^"]+)"/g)].map(m=>m[1]);
const base=[30,0,1055];
const clip={fps:50,frames:Array.from({length:120},(_,i)=>Array.from({length:37},(_,j)=>
  j===15||j===22?5*Math.sin(i*.05):0))};

test('strict units, dimensions, numeric values, activation and joint order',()=>{
  const p=templatePolicy(joints);
  assert.equal(joints.length,31);
  assert.deepEqual(validatePolicy(p,joints),{input:31,step:31,total:992});
  for(const change of [
    q=>q.joints[1]=q.joints[0],q=>q.std=0,q=>q.history=1.25,
    q=>q.observations=['not-a-sensor'],q=>q.layers[0].weight[2][0]=NaN,
    q=>q.layers[0].weight[2].pop(),q=>q.layers[0].activation='constructor',
    q=>q.decimation=0,q=>q.kp=-1,q=>q.kd=[1,2],q=>q.action_clip=Infinity,
  ]){
    const malformed=structuredClone(p);change(malformed);
    assert.throws(()=>validatePolicy(malformed,joints));
  }
});
test('normalization, repeated initial history, oldest-first ordering and action clipping',()=>{
  const p=templatePolicy(joints);
  Object.assign(p,{observations:['phase'],history:2,mean:[.1,0],std:[.5,1],action_clip:.9});
  p.layers[0].weight=p.joints.map((_,j)=>j%2?[1,0]:[0,1]);
  const a=compileActor(p,joints);
  const first=a.infer({phase:[.2]}),second=a.infer({phase:[.95]});
  assert.ok(Math.abs(first[0]-.2)<1e-6&&Math.abs(first[1]-.2)<1e-6);
  assert.ok(Math.abs(second[0]-.9)<1e-6&&Math.abs(second[1]-.2)<1e-6);
});
test('held-out rows are excluded from fit and repeated training is deterministic',()=>{
  const fit=trainSmall(clip,joints);
  validatePolicy(fit.policy,joints);
  assert.ok(fit.rmseBefore>fit.rmseAfter&&fit.trainCount>fit.testCount);
  assert.deepEqual(fit,trainSmall(clip,joints));
  const alt=structuredClone(clip);
  alt.frames.at(-2)[4]=55;
  const other=trainSmall(alt,joints);
  assert.notEqual(other.rmseAfter,fit.rmseAfter);
  assert.deepEqual(other.policy,fit.policy);
  assert.ok(trainSmall(clip,joints,{epochs:80}).rmseAfter<fit.rmseAfter);
});
test('aborted jobs do not start physics',async()=>{
  const c=new AbortController();c.abort();
  await assert.rejects(runPolicy({signal:c.signal}),{name:'AbortError'});
});
test('both teaching methods use the same reference, initial state and PD gains',async()=>{
 const wasmBinary=gunzipSync(Buffer.concat(Array.from({length:6},(_,i)=>read('vendor/mujoco/core-4.2.0-'+i+'.bin'))));
 const mj=await init({wasmBinary});
 const run=policy=>simulate(mj,xml,compileActor(policy,joints),{clip,joints,base,policy});
 const limits=joints.map(name=>({name,lower:-2,upper:2}));
 for(const method of ['supervised','imagine']){
  const batch=experiment(clip,joints,{method,limits},run);
  assert.deepEqual(batch.runs.map(x=>x.epochs),[0,20,80]);
  for(const r of batch.runs){
   assert.deepEqual(r.policy.kp,batch.runs[0].policy.kp);
   assert.deepEqual(r.policy.kd,batch.runs[0].policy.kd);
   assert.equal(r.frames.length,clip.frames.length);
   assert.deepEqual(r.frames[0],batch.runs[0].frames[0]);
   assert.ok(Number.isFinite(r.score)&&r.rmseDeg>=0);
  }
  assert.match(describe(batch).title,/关节误差/);
 }
});
test('first warning compares against the matching frame, not absolute floor height',()=>{
 const r=structuredClone(clip);
 r.frames[1][33]=-250;
 r.frames[2][33]=-251;
 r.frames[4][34]=90;
 assert.equal(inspectTrack(clip,r).stop,2);
 r.frames[2][33]=0;
 assert.equal(inspectTrack(clip,r).stop,4);
 assert.equal(inspectTrack(r,r).stop,null);
 r.frames[1][4]=10;r.frames[7][5]=95;
 assert.deepEqual(peakDifference(clip.frames,r.frames,4),{index:1,joint:4,peak:10});
});
test('summary separates reduction of the training target error from physical tracking',()=>{
 const report=describe({method:'supervised',runs:[{}, {score:.036,rmseDeg:6.6,rootRmseM:1.177},{score:.005,rmseDeg:6.66,rootRmseM:1.192}]});
 assert.match(report.title,/指令误差下降，关节误差上升/);
 assert.match(report.detail,/1\.5 cm/);
});
test('MuJoCo rollout preserves source FPS, independent joint permutations and actuator clipping',async()=>{
  const wasmBinary=gunzipSync(Buffer.concat(Array.from({length:6},(_,i)=>read('vendor/mujoco/core-4.2.0-'+i+'.bin'))));
  const mj=await init({wasmBinary});
  const short={fps:60,frames:clip.frames.slice(0,22)};
  const run=policy=>simulate(mj,xml,compileActor(policy,joints),{clip:short,joints,base,policy});
  const p=templatePolicy(joints);
  const a=run(p);
  assert.equal(a.frames.length,22);assert.equal(a.rootWxyz.length,22);
  assert.ok(a.frames.every(f=>f.length===37&&f.every(Number.isFinite)));
  assert.ok(a.rootWxyz.every(q=>Math.abs(Math.hypot(...q)-1)<1e-8));
  assert.ok(a.rmseDeg>0&&a.rootRmseM>0&&a.saturation>=0&&a.saturation<=1);
  p.joints.reverse();p.kp.reverse();p.kd.reverse();
  assert.deepEqual(a,run(p));
  p.layers[0].bias.fill(3);
  const b=run(p);
  assert.ok(b.saturation>0&&b.rmseDeg!==a.rmseDeg);
  assert.notDeepEqual(a.frames,run(trainSmall(clip,joints).policy).frames);
});

import {unroll,imagine} from '../docs/replay-imagine.js';

test('eight-step BPTT agrees with central differences, including target clipping',()=>{
  const q=Array.from({length:20},(_,i)=>.17*i-.3);
  const r=q.map((v,i)=>.1*Math.cos(i*.5)+v+.1);
  for(const hi of [.89,2]){
    const model={q,r,delta:q.map(()=>.13),lo:-2,hi,alpha:.45,beta:.22};
    const w=[.1,.4],x=unroll(model,2,w),eps=.00001;
    for(let k=0;k<2;k++){
      const y=h=>unroll(model,2,w.map((v,j)=>j===k?v+h:v)).loss;
      assert.ok(Math.abs(x.gradient[k]-(y(eps)-y(-eps))/(2*eps))<1e-7);
    }
  }
});
test('eight-step policy uses only the logged training prefix',()=>{
  const axes=joints.map(name=>({name,lower:-2,upper:2}));
  const log={frames:clip.frames.map(row=>row.map(v=>.87*v)),targets:clip.frames.slice(0,-1).map(row=>row.slice(0,31).map(v=>v*Math.PI/180))};
  const fit=imagine(clip,log,axes);
  validatePolicy(fit.policy,joints);
  assert.ok([fit.initial,fit.final,fit.oneStep].every(Number.isFinite));
  log.frames.at(-6)[5]+=.6;
  const next=imagine(clip,log,axes);
  assert.notEqual(next.oneStep,fit.oneStep);
  assert.deepEqual(next.policy,fit.policy);
});
