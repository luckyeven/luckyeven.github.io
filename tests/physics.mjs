import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import init from '../docs/vendor/mujoco/mujoco.js';
import {defaults,derive,standing,solve} from '../docs/physics-core.js';
import {model} from './helpers/b93.mjs';

const read=name=>readFileSync(new URL('../docs/'+name,import.meta.url));
const wasmBinary=gunzipSync(Buffer.concat(Array.from({length:6},(_,i)=>read('vendor/mujoco/core-4.2.0-'+i+'.bin'))));
const mj=await init({wasmBinary});
const xml=read('model/xuandun_b93.xml').toString();
const run=c=>solve(mj,xml,c);
const knee=defaults(model.joints.find(j=>j.name==='left_knee_pitch'));
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);

test('vendored MuJoCo single-thread WASM and B93 joint order',()=>{
  assert.equal(mj.mj_versionString(),'4.2.0');
  assert.equal(createHash('sha256').update(wasmBinary).digest('hex'),'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
  assert.deepEqual(derive(xml,knee).names,model.joints.map(j=>j.name));
  assert.throws(()=>derive(xml,{...knee,joint:'missing'}));
});
test('each real MJCF joint compiles alone and retains its torque, travel and mass',()=>{
  for(const j of model.joints){
    const r=run(defaults(j));
    assert.equal(r.dofs,1);near(r.mass,model.mass);
    assert.ok(r.target>=j.lower&&r.target<=j.upper);
    near(r.effort,j.effort);
    assert.equal(r.samples.length,401);
    for(const {q,v,torque} of r.samples){
      assert.ok(Number.isFinite(q+v));assert.ok(Math.abs(torque)<=j.effort+1e-7);
    }
  }
});
test('one-axis servo uses external load, delayed feedback and saturation',()=>{
  const a=run(knee),b=run({...knee,law:'G'}),c=run({...knee,load:2}),d=run({...knee,delay:40});
  near(b.samples.at(-1).q,b.target,.0001);
  assert.ok(a.samples.at(-1).q<a.target-.02);
  near(c.mass,a.mass+2);
  assert.ok(c.samples[20].q<a.samples[20].q);
  assert.ok(d.peak>a.peak);
  near(d.samples[5].torque,d.samples[0].torque);
  const limit=run({...knee,target:55,kp:360});
  assert.ok(limit.saturated>0);near(limit.peakTorque,60);
});
test('free base contacts support the B93 weight, low friction increases sliding',()=>{
  const rest=run({...standing,push:0}),a=run(standing),b=run({...standing,mu:.65});
  assert.equal(rest.dofs,6);
  near(rest.samples.at(-1).fz,rest.mass*9.81,.02);
  for(const x of [a,b,rest])for(const p of x.samples)near(p.fz,p.normal,1e-5);
  const peak=r=>Math.max(...r.samples.map(s=>s.slip||0));
  assert.ok(peak(a)>.1&&peak(b)<.01);
  assert.ok(a.peakSlide>b.peakSlide+.02);
  assert.equal(a.samples.filter(s=>s.push).length,36);
  assert.ok(a.samples.some(s=>s.cop));
});
test('floating B93 hold frees 31 axes and ends at the declared cutoff',()=>{
  const r=run({...standing,strategy:'hold',mu:.65});
  assert.equal(r.dofs,37); assert.equal(r.samples[0].root.length,38);
  assert.ok(r.stopped);assert.ok(r.samples.at(-1).t<2);
  assert.ok(r.samples.at(-1).tilt>35*Math.PI/180);
});
