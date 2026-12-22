// node --test tests/b93-policy.mjs
// Set B93_V5_PT to the original step 482900 checkpoint for the PyTorch comparison.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {axes,robotHash,fingerprint} from '../docs/b93-play-control.js';
import {compileB93,runB93,validateActor} from '../docs/b93-policy.js';
import {simulateB93} from '../docs/b93-sim.js';
import {B93_FINGERPRINT,readB93} from '../docs/b93-weights.js';
import init from '../docs/vendor/mujoco/mujoco.js';

const read=name=>readFileSync(new URL('../docs/'+name,import.meta.url));
const list=(length,fn=()=>0)=>Array.from({length},(_,i)=>fn(i));
function actor(){
  const w={};
  for(const [k,n] of [['obs_normalizer',103],['goal_normalizers.motion',710]]){
    w[k+'._mean']=new Float32Array(n);
    w[k+'._std']=new Float32Array(n).fill(1);
  }
  for(const [prefix,n,last] of [['encoders.motion.',710,32],['decoder.',135,31]]){
    let width=n;
    for(const [i,h] of [512,256,128,last].entries()){
      w[prefix+3*i+'.weight']=new Float32Array(width*h);
      w[prefix+3*i+'.bias']=new Float32Array(h);
      if(i<3){
        w[prefix+(3*i+1)+'.weight']=new Float32Array(h).fill(1);
        w[prefix+(3*i+1)+'.bias']=new Float32Array(h);
      }
      width=h;
    }
  }
  return w;
}
const still=()=>({
  fps:50,joint_names:axes.map(([name])=>name),
  root_pos_w:list(8,()=>[.03,0,1.055]),root_quat_w:list(8,()=>[1,0,0,0]),
  root_lin_vel_w:list(8,()=>list(3)),root_ang_vel_w:list(8,()=>list(3)),
  joint_pos:list(8,()=>list(31)),joint_vel:list(8,()=>list(31))
});

test('B93 control profile and actor dimensions match the reader and MJCF',()=>{
  assert.equal(createHash('sha256').update(read('model/xuandun_b93.xml')).digest('hex'),robotHash);
  assert.equal(fingerprint,B93_FINGERPRINT);
  const w=actor();
  assert.ok(validateActor(w));
  assert.throws(()=>validateActor({...w,'decoder.0.weight':new Float32Array(103*512)}));
  assert.throws(()=>validateActor({...w,'encoders.motion.0.weight':undefined}));
  w['obs_normalizer._std'][0]=-1;
  assert.throws(()=>validateActor(w),/标准差/);
  w['obs_normalizer._std'][0]=0;
  w['decoder.9.bias'][0]=NaN;
  assert.throws(()=>validateActor(w),/NaN/);
});
test('previous raw action enters the decoder after the 32-D latent and 72 state values',()=>{
  const w=actor();
  w['decoder.0.weight'][32+72]=1;
  for(const i of [3,6,9])w['decoder.'+i+'.weight'][0]=1;
  const infer=compileB93(w),q=[0,0,1,1,0,0,0,...list(31)],v=list(37),seq=still();
  const a=infer(q,v,seq,0,list(31,i=>i===0?1:0));
  const b=infer(q,v,seq,0,list(31));
  assert.ok(a[0]>1&&a.slice(1).every(x=>x===0));
  assert.ok(b.every(x=>x===0));
});
test('cancelled request never starts the engine',async()=>{
  const c=new AbortController();
  c.abort();
  await assert.rejects(runB93({signal:c.signal}),{name:'AbortError'});
});
test('implicit position targets drive MuJoCo and report deviations without clipping the timeline',async()=>{
  const wasmBinary=gunzipSync(Buffer.concat(list(6,i=>read('vendor/mujoco/core-4.2.0-'+i+'.bin'))));
  const mj=await init({wasmBinary}),xml=read('model/xuandun_b93.xml').toString();
  const weights=actor(),seq=still(),run=()=>simulateB93(mj,xml,{weights,seq});
  const a=run();
  assert.deepEqual(run(),a);
  assert.deepEqual(a.frames[0],list(37));
  assert.equal(a.stop,null);
  assert.ok(a.rmseDeg>=0&&a.rootRmseM>0);
  weights['decoder.9.bias'][0]=4;
  seq.root_pos_w[3][2]+=.5;
  seq.root_quat_w[3]=[0,1,0,0];
  const b=run();
  assert.deepEqual(b.firstAction,[4,...list(30)]);
  assert.equal(b.stop,3);
  assert.equal(b.reason,'高度、倾斜');
  assert.ok(b.saturation>0&&b.saturation<=1);
  assert.equal(b.frames.length,8);
  assert.notDeepEqual(b.frames[1],a.frames[1]);
  seq.joint_names.reverse();
  assert.throws(run,/关节顺序/);
  seq.joint_names.reverse();
  seq.joint_vel[3][30]=NaN;
  assert.throws(run,/joint_vel/);
});
if(process.env.B93_V5_PT)test('full actor matches Python CPU Play with rotated goals and last-frame padding',async()=>{
  const {weights,step}=await readB93(Uint8Array.from(readFileSync(process.env.B93_V5_PT)).buffer);
  assert.equal(step,482900);
  const infer=compileB93(weights);
  const seq={
    root_pos_w:list(53,t=>[.003*t,-.001*t,.98+.02*Math.sin(.1*t)]),
    root_quat_w:list(53,t=>[.8,0,.6*Math.sin(.1*t),.6*Math.cos(.1*t)]),
    joint_pos:list(53,t=>list(31,i=>.4*Math.sin(i+.1*t))),
    joint_vel:list(53,t=>list(31,i=>2*Math.cos(i+.1*t)))
  };
  const q=[.02,-.01,1,.8,.36,0,.48,...list(31,i=>.3*Math.cos(i))];
  const v=list(37,i=>.2*Math.sin(i)),prev=list(31,i=>.25*Math.sin(i));
  // b93_play_policy.Actor outputs for this synthetic sequence, before home + scale * action.
  const expected=[
    [-.6503462,-.7164734,-.7380151,1.3370018,.5878797,-.3375951,1.9261836,1.1406201,.4523169,2.5765221,
      .1488285,-.4235406,1.3542566,3.2101367,-1.9007714,-1.7683607,.1784662,.3556327,-1.5277822,.7150968,
      -3.7798924,.7947494,-2.1110964,-.6127653,-.5009898,-.6189538,.5009013,-.5258494,-.2203057,.1891033,-3.2313344],
    [-.5824925,-1.0332434,-.8720427,.9373635,.8665735,-1.3517692,1.431156,1.6920302,.9207653,2.4867563,
      .3368766,-1.4282899,2.2397678,2.1851375,.0351859,-1.5295897,-.0257863,.3336591,-.8452185,-.312808,
      -3.4149678,1.5451274,-1.7137433,-.5952066,-.6703121,-.5857568,-.140802,-1.5529391,.3553895,.5329525,-3.7814271]
  ];
  for(const [i,t] of [0,42].entries()){
    const y=infer(q,v,seq,t,prev);
    assert.ok(y.every((x,j)=>Math.abs(x-expected[i][j])<1e-5));
  }
});
