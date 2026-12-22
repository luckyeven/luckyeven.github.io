import test from 'node:test';
import assert from 'node:assert/strict';
import {model} from './helpers/b93.mjs';
import {forward,boxCorners} from '../docs/b93-fk.js';
import {boundedPose} from '../docs/b93-lesson.js';
import {mechanicsRobot} from '../docs/mechanics-b93.js';
import {g,drive,driveDefaults,swing,push,stance} from '../docs/mechanics-math.js';

const robot=mechanicsRobot(model);
const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,[a,b]);
const swingCase={q1:25,q2:-50,amplitude:20,hz:.75,payload:2};

test('实验机左膝 · 锁踝惯量、速比行程和 URDF 限值独立于电机初筛',()=>{
  near(robot.leg.mass,7.171189812694);
  near(robot.J,.95930660546);
  const request={...driveDefaults,speed:7};
  assert.deepEqual(drive(request).limits,[]);
  const view=robot['motor-sizing'](request,drive(request));
  near(view.angles.left_knee_pitch,Math.PI/12);
  assert.match(view.detail,/速度超限/);
  const within={...request,ratio:3};
  assert.deepEqual(boundedPose(model,robot['motor-sizing'](within,drive(within))).limited,[]);
  const small={...request,ratio:2};
  assert.deepEqual(boundedPose(model,robot['motor-sizing'](small,drive(small))).limited,['left_knee_pitch']);
});

test('实验机悬腿 · 逐轴力矩与机构动量及势能的数值导数一致',()=>{
  // d/dt(M qdot) - dT/dq + dV/dq evaluated independently of the
  // accelerations and gyroscopic terms in the Newton-Euler implementation.
  const dt=1e-5;
  function at(time,axis=0,shift=0){
    const m=swing(swingCase,2*Math.PI*swingCase.hz*time);
    m.q[axis]+=shift;
    const angles={left_hip_pitch:-m.q[0],left_knee_pitch:-m.q[1]};
    const {M,torque}=robot.leg.solve(angles,m.dq,m.ddq,swingCase.payload);
    const frame=forward(model,angles);
    const U=g*(model.mass*frame.com[2]+swingCase.payload*frame.joints.left_ankle_pitch.p[2]);
    const p=M.map(row=>row[0]*m.dq[0]+row[1]*m.dq[1]);
    const T=(p[0]*m.dq[0]+p[1]*m.dq[1])/2;
    near(M[0][1],M[1][0]);
    assert.ok(M[0][0]*M[1][1]>M[0][1]**2);
    return {p,L:T-U,torque};
  }
  for(let i=0;i<24;i++){
    const t=i/(24*swingCase.hz),prev=at(t-dt),next=at(t+dt);
    for(const j of [0,1]){
      const dp=(next.p[j]-prev.p[j])/(2*dt);
      const dL=(at(t,j,dt).L-at(t,j,-dt).L)/(2*dt);
      near(at(t).torque[j],dp-dL,1e-6);
    }
  }
  const horizontal={...swingCase,q1:90,q2:0,amplitude:0};
  assert.deepEqual(boundedPose(model,robot.dynamics(horizontal,swing(horizontal,0))).limited,[]);
  const beyond={...horizontal,q1:135};
  const view=robot.dynamics(beyond,swing(beyond,0));
  assert.deepEqual(boundedPose(model,view).limited,['left_hip_pitch']);
  assert.match(view.detail,/暂停力矩对照/);
});

test('实验机平衡 · 足底最低面、质心高度和换脚方向',()=>{
  near(robot.reference.mass,73.4910252428);
  near(robot.reference.height,.91995862554);
  near(robot.reference.toe,.09984090691);
  const cfg={...robot.reference,impulse:30,land:.28,reach:.35,friction:.4};
  near(push(cfg).target,.163,.001);
  for(const impulse of [-40,-30,0,30,40]){
    const s={...cfg,impulse,time:cfg.land},r=push(s),view=robot.balance(s,r);
    assert.deepEqual(boundedPose(model,view).limited,[]);
    const f=forward(model,view.angles,undefined,view.move);
    const delta=f.links.L_FOOT.p[0]-f.links.R_FOOT.p[0];
    near(delta,r.step?r.target:0,.005);
    assert.equal(view.joint,r.step?'left_ankle_pitch':'right_ankle_pitch');
    near(view.move[0],r.at(s.time).x);
  }
});

test('实验机双支撑 · 伸手全程关节限位和足底接触误差',()=>{
  for(const half of [.1,.15,.22])for(const hard of [0,1])for(const goal of [0,.22,.44,.75]){
    const s={half,goal,hard,load:15,penalty:3},r=stance(s),view=robot.wbc(s,r);
    assert.deepEqual(boundedPose(model,view).limited,[]);
    near(view.move[0],r.s);
    const world=forward(model,view.angles,undefined,view.move);
    const span=world.links.L_FOOT.p[0]-world.links.R_FOOT.p[0];
    near(span,2*half,.005);
    for(const name of ['L_FOOT','R_FOOT']){
      const boxes=model.links.find(l=>l.name===name).boxes;
      const corners=boxes.flatMap(b=>boxCorners(world.links[name],b));
      near(Math.min(...corners.map(p=>p[2])),0,.006);
    }
  }
});
