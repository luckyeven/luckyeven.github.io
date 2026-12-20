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
