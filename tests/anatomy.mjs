import {test} from 'node:test';
import assert from 'node:assert/strict';
import {model} from './helpers/b93.mjs';
import {motion} from '../docs/b93-data.js';
import {poseFromFrame} from '../docs/b93-model.js';
import {worldState,gravityHold,support,toePaths,toes} from '../docs/anatomy-motion.js';
import {regionGuide} from '../docs/anatomy.js';
const close=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} differs from ${b}`);

test('all 31 axes have navigable lesson, physics and engineering links',()=>{
  for(const joint of model.joints){
    const g=regionGuide(joint.name);
    assert.equal(g.name,joint.name);
    assert.ok(g.label&&g.label!==joint.name);
    assert.ok(g.lessons.length>=3);
    for(const item of g.lessons)assert.match(item.href,/^read\.html\?course=[a-z0-9-]+#b93-live$/);
    for(const path of ['viewer','engineering','physics'])assert.ok(g[path].endsWith('?joint='+joint.name));
  }
  assert.equal(regionGuide('left_ankle_roll').lessons[0].key,'parallel-ankle');
  assert.equal(regionGuide('neck_pitch').lessons[0].key,'humanoid-imu');
});
test('fixed-base gravity compensation equals d(Mgz)/dq for all axes',()=>{
  const pose=poseFromFrame(),h=1e-6;
  for(const row of [null,motion.walk.frames[15],motion.run.frames[5]]){
    if(row)Object.assign(pose,poseFromFrame(row));
    const data=worldState(model,pose);
    for(const [i,j] of model.joints.entries()){
      const q=pose.q[i];
      const height=delta=>{pose.q[i]=q+delta;return worldState(model,pose).com[2];};
      const derivative=(height(h)-height(-h))/(2*h)*model.mass*9.81;
      pose.q[i]=q;
      close(gravityHold(model,data,j),derivative,5e-7);
    }
  }
});
test('two vertical reactions balance gravity and both horizontal moments only with valid contact',()=>{
  const pose=poseFromFrame(),home=worldState(model,pose),W=model.mass*9.81;
  const forces=support(model,home);
  close(forces.reduce((v,f)=>v+f.force,0),W);
  for(const i of [0,1])close(forces.reduce((v,f)=>v+f.p[i]*f.force,0),home.com[i]*W);
  pose.q[3]=.4;
  assert.equal(support(model,worldState(model,pose)),null);
  pose.q[3]=0;pose.move[2]=.01;
  assert.equal(support(model,worldState(model,pose)),null);
  pose.move[2]=-.01;
  assert.equal(support(model,worldState(model,pose)),null);
});
test('foot markings follow the front contact patches through the gait cycle',()=>{
  for(const p of toes(model,worldState(model,poseFromFrame())))close(p[2],0);
  for(const clip of [motion.walk,motion.run]){
    const traces=toePaths(model,clip);
    for(const [side,trace] of traces.entries()){
      assert.deepEqual(trace[0],trace.at(-1));
      assert.equal(trace.length,clip.frames.length+1);
      const i=18;
      assert.deepEqual(trace[i],toes(model,worldState(model,poseFromFrame(clip.frames[i])))[side]);
      assert.ok(Math.max(...trace.map(p=>p[2]))>.01);
    }
  }
});
