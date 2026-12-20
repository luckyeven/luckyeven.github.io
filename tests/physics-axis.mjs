import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {model} from './helpers/b93.mjs';
import {joints,mass,links} from '../docs/axis-data.js';
import {quickSolve} from '../docs/physics-axis.js';
import {defaults,solve,standing} from '../docs/physics-core.js';
import init from '../docs/vendor/mujoco/mujoco.js';

const read=file=>readFileSync(new URL('../docs/'+file,import.meta.url));
const wasmBinary=gunzipSync(Buffer.concat(Array.from({length:6},(_,i)=>read('vendor/mujoco/core-4.2.0-'+i+'.bin'))));
const mj=await init({wasmBinary});
const xml=read('model/xuandun_b93.xml').toString('utf8');
const compare=(a,b)=>{
  if(!(Math.abs(a-b)<1e-7))assert.fail('single-axis mismatch '+a+' vs '+b);
};
function check(c){
  const a=quickSolve(c),b=solve(mj,xml,c);
  assert.equal(a?.quick,true,c.joint);
  assert.deepEqual(a.config,b.config);
  for(const field of ['mass','dofs','saturated','peak','peakSpeed','limit','peakTorque','effort','target','armature'])compare(a[field],b[field]);
  assert.equal(a.samples.length,b.samples.length);
  a.samples.forEach((x,k)=>{
    const y=b.samples[k];
    for(const field of ['t','q','v','torque','command'])compare(x[field],y[field]);
    if(c.load)x.pos.forEach((v,i)=>compare(v,y.pos[i]));
    else assert.equal(x.pos,null);
  });
  return a;
}
test('initial kinematics and mass match the complete B93 model',()=>{
  assert.deepEqual(joints,model.joints);
  assert.deepEqual(links,model.links.map(({name,mass,com})=>({name,mass,com})));
  assert.equal(mass,model.mass);
});
test('single-axis preview agrees with every default PD and gravity-compensated trace, including soft stops',()=>{
  let constrained=0;
  for(const j of joints)for(const law of ['PD','G']){
    if(check({...defaults(j),law}).limit>0)constrained++;
  }
  assert.ok(constrained>0);
});
test('single-axis preview retains delayed feedback, torque limits and payload locations',()=>{
  const fixture=name=>defaults(joints.find(j=>j.name===name));
  const knee=fixture('left_knee_pitch');
  check({...knee,delay:40});
  assert.ok(check({...knee,target:55,kp:360}).saturated>0);
  for(const name of ['right_ankle_pitch','waist_pitch','left_elbow_yaw','neck_pitch','right_wrist_yaw']){
    check({...fixture(name),load:2.7,law:'G'});
    check({...fixture(name),law:'P'});
  }
});
test('contact, unsafe extrapolations and invalid requests defer to the primary solver',()=>{
  const wrist=defaults(joints.find(j=>j.name==='left_wrist_pitch'));
  for(const cfg of [standing,null,{...wrist,joint:'bad'},{...wrist,delay:40},{...wrist,load:NaN},{...wrist,load:-1},{...wrist,kp:Infinity}]){
    assert.equal(quickSolve(cfg),null);
  }
});
