import test from 'node:test';
import assert from 'node:assert/strict';
import {model} from './helpers/b93.mjs';
import {boundedPose,euler,frameLink} from '../docs/b93-lesson.js';
import {legPoint,solveLeg,soleBounds} from '../docs/b93-exercises.js';
import {forward,sub,rpy} from '../docs/b93-fk.js';
import {lessonsB93} from '../docs/b93-path.js';

test('B93 reproduces the left knee workshop, without moving torso or other foot',()=>{
  const zero=forward(model);
  const bent=forward(model,{left_knee_pitch:Math.PI/6});
  const delta=sub(bent.links.L_FOOT.p,zero.links.L_FOOT.p);
  assert.deepEqual(delta.map(x=>+(x*1000).toFixed(1)),[-267.1,-28.1,75.5]);
  for(const name of ['R_FOOT','L_WRIST_Y_S','R_WRIST_Y_S'])assert.deepEqual(zero.links[name],bent.links[name]);
  assert.ok(Math.abs(zero.com[2]-.92)<.002);
  for(const f of ['L_FOOT','R_FOOT'])assert.ok(Math.abs(soleBounds(model,zero,f)[2][0])<.002);
});
test('B93 inverse kinematics uses the actual oblique knee axis and respects impossible targets',()=>{
  for(const q of [[-.3,.4],[-.5,.9],[-.9,.8]]){
    const {p,cols}=legPoint(model,q),e=1e-6;
    for(let i=0;i<2;i++){
      const x=[...q];x[i]+=e;
      sub(legPoint(model,x).p,p).forEach((v,n)=>assert.ok(Math.abs(v/e-cols[i][n])<1e-5));
    }
    assert.ok(solveLeg(model,[p[0],p[2]]).residual<.00011);
  }
  const target=solveLeg(model,[1.5,1.2]);
  assert.ok(target.residual>.3);
  assert.throws(()=>boundedPose(model,{q:target.q}),/31/);
  assert.equal(boundedPose(model,{angles:target.angles}).limited.length,0);
});
test('Quaternion orientation, upper and lower stops and local-only frame transfer',()=>{
  const a=.6,rotation=euler([0,Math.sin(a/2),0,Math.cos(a/2)]);
  assert.ok(Math.abs(rotation[1]-a)<1e-8);
  for(const s of [-1,1]){
    const m=rpy(euler([0,s*Math.SQRT1_2,0,Math.SQRT1_2]));
    assert.ok(Math.abs(m[6]+s)<1e-7);
  }
  const raw={left_hip_pitch:1,right_hip_pitch:-1};
  const p=boundedPose(model,{angles:raw,rot:rotation});
  assert.equal(p.limited.length,2);assert.equal(raw.left_hip_pitch,1);
  const url=new URL(frameLink(model,p,'left_hip_pitch'),'https://example.invalid/');
  assert.equal(url.searchParams.has('frame'),false);
  assert.equal(url.hash.slice(7).split(',').length,37);
  assert.equal(new Set(lessonsB93.map(x=>x.href)).size,lessonsB93.length);
});
