import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groups, gains, scale, reflected, step} from '../docs/pd-math.js';

const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('G1 knee and both planetary stages reproduce S3 and action scale',()=>{
  const J=reflected(4.89e-5,4.5*5)+reflected(1.09e-5,5)+7.38e-5;
  near(J,groups[0].J,1e-12);
  const {omega,kp,kd}=gains(J);
  near(omega,20*Math.PI);
  near(kp,99.09843,5e-6);near(kd,6.30880,5e-6);
  near(scale(139,kp),0.35066147,5e-9);
  near(scale(139,kp)*kp,34.75);
  near(groups[2].J,2*groups[3].J);
  for(const group of groups){
    const {kp:p,kd:d}=gains(group.J);
    near(gains(group.J,20).kp,4*p);
    near(gains(group.J,20).kd,2*d);
    near(scale(group.effort,p)*p,group.effort*.25);
  }
});
test('ideal joint matches the differential equation below, at and above critical damping',()=>{
  for(const z of [0,.35,.99999,1,1.00001,2,3]){
    const J=.025,q=.6,{kp,kd}=gains(J,10,z),at=t=>step(J,kp,kd,q,t);
    near(at(0).q,0);near(at(0).v,0);near(at(0).tau,kp*q);
    if(z>0){near(at(4).q,q);near(at(4).v,0);}
    for(const t of [.001,.02,.064,.25]){
      const h=1e-6,mid=at(t);
      near((at(t+h).q-at(t-h).q)/(2*h),mid.v,1e-6);
      near(J*(at(t+h).v-at(t-h).v)/(2*h),mid.tau,1e-6);
      near(mid.p+mid.d,mid.tau);
      if(z>=1)assert.ok(mid.q<=q+1e-10&&mid.v>=0);
    }
    if(z===.35){
      const first=at(Math.PI/Math.sqrt(1-z*z)/(20*Math.PI));
      near(first.q,q*(1+Math.exp(-Math.PI*z/Math.sqrt(1-z*z))));
    }
  }
});
test('matching J in the tuning and the plant preserves angles, not torque',()=>{
  const solve=J=>{const {kp,kd}=gains(J);return step(J,kp,kd,.3,.06);};
  const a=solve(.01),b=solve(.03);
  near(a.q,b.q);near(3*a.tau,b.tau);
  assert.throws(()=>gains(-1));assert.throws(()=>step(1,1,-1,.2,0));
  assert.throws(()=>reflected(1,0));assert.throws(()=>scale(139,0));
});

import {tuning,responseMetrics} from '../docs/pd-math.js';
test('bidirectional tuning preserves both parameter pairs and physical scaling',()=>{
  for(const {J} of groups)for(const f of [3,8.329,10,25])for(const z of [0,.35,1,2,3]){
    const {kp,kd}=gains(J,f,z);
    const t=tuning(J,kp,kd);
    near(t.hz,f);near(t.zeta,z);near(t.critical,2*Math.sqrt(J*kp));
    const twice=tuning(2*J,kp,kd);
    near(twice.hz,f/Math.SQRT2);near(twice.zeta,z/Math.SQRT2);
  }
  assert.throws(()=>tuning(1,0,3));
  assert.throws(()=>tuning(1,2,-1));
});
test('first passage to 90% and overshoot agree with the continuous solution',()=>{
  for(const z of [0,.1,.35,.99999,1,1.00001,2,3,10,50]){
    const {kp,kd}=gains(.01234,7,z);
    const {t90,overshoot}=responseMetrics(.01234,kp,kd);
    near(step(.01234,kp,kd,1,t90).q,.9);
    assert.ok(step(.01234,kp,kd,1,t90*.9999).q<.9);
    if(z<1)near(overshoot,Math.exp(-Math.PI*z/Math.sqrt(1-z*z))*100);
    else assert.equal(overshoot,0);
  }
  near(responseMetrics(1,1,2).t90,3.889720169867429);
  near(responseMetrics(1,1,0).t90,Math.acos(.1));
  assert.ok(responseMetrics(1,1,4).t90>responseMetrics(1,1,2).t90);
});
