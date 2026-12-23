import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ankleResponse } from '../docs/asimov-ankle.js';

function near(actual, expected, tol=1e-8) {
  assert.ok(Math.abs(actual - expected) < tol, `${actual} should be near ${expected}`);
}

test('equal motor gains decouple the upright ankle, direct gains produce a roll torque', () => {
  const zero = ankleResponse(0,0,.02,0);
  const direct = ankleResponse(0,0,.02,0,true);
  near(zero.motors[0].dp,2.02);
  near(zero.motors[1].dp,-2.02);
  for (const m of zero.motors) near(m.dr,-.80,.002);
  near(zero.pp, 224.422);
  near(zero.rr, 35.0264, .0001);
  near(zero.rollTorque,0);
  near(zero.rollParts[1],-zero.rollParts[0]);
  near(direct.rollTorque,-6.101,.001);
  near(Math.abs(direct.pr / direct.rr),1.8,.05);
  near(Math.abs(direct.pr / direct.pp),.3,.02);
  const stand=ankleResponse(-.3,0,.02,0);
  near(stand.pp / zero.pp,1.7,.03);
  near(stand.rr / zero.rr,1.5,.02);
});

test('rigid rods and implicit Jacobian are consistent with finite differences', () => {
  const h=1e-6;
  for (let step=0; step<=30; step++) for (const r of [0,-.05,.05]) {
    const p=-step/100;
    const angles=(p,r)=>ankleResponse(p,r,0,0).motors;
    angles(p,r).forEach(({joint,tip,dp,dr,length},i) => {
      near(Math.hypot(...joint.map((v,k)=>v-tip[k])),length);
      near(dp,(angles(p+h,r)[i].angle-angles(p-h,r)[i].angle)/(2*h),1e-6);
      near(dr,(angles(p,r+h)[i].angle-angles(p,r-h)[i].angle)/(2*h),1e-6);
    });
  }
});

test('motor contributions sum to the displayed torque; elastic energy agrees in both frames', () => {
  for (const direct of [false,true]) for (const p of [0,-.1,-.3]) {
    for (const ep of [0,-.02,.03]) for (const er of [0,-.03,.01]) {
      const s=ankleResponse(p,0,ep,er,direct);
      near(s.rollParts[0]+s.rollParts[1],s.rollTorque);
      const m=s.motors.reduce((sum,{dp,dr},i)=>sum+s.gains[i]*(dp*ep+dr*er)**2,0);
      near(m,s.pitchTorque*ep+s.rollTorque*er);
    }
  }
});
