// Run: node --test tests/ankle-math.mjs (Node 22+).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEG, rods, margins, polygon, project, pose, forward, solve, transmission,
} from '../docs/ankle-math.js';

const close = (x, y, eps=1e-11) =>
  assert.ok(Number.isFinite(x) && Math.abs(x-y) <= eps, `${x} ≠ ${y} ± ${eps}`);
const at = (p,r) => pose(DEG*p,DEG*r);
const dot = ([a,b],[x,y]) => a*x + b*y;
const sub = ([a,b],[x,y]) => [a-x,b-y];

test('零位杆长、装配支及 −0.363 rad 站姿刚度', () => {
  const zero = at(0,0);
  assert.ok(zero.valid);
  const lengths = [.1571396684111812,.22167107656822568];
  zero.links.forEach(({u,length,other},k) => {
    close(u,0); close(length,lengths[k]);
    assert.ok(Math.abs(other) > 2);
  });
  const a = pose(-.363,0);
  const b = transmission(a,[0,0],[0,0]);
  close(b.km[0][0],62.11,.01);
  close(b.km[1][1],19.32,.01);
  close(b.km[1][0],-.3714,.001);
  assert.equal(b.fraction,1);
  assert.ok(b.actual.every(v => v === 0));
});

test('几何可达、机械止挡、电机限角是三种独立检查', () => {
  const outside = at(-43,14), motor = at(30,0), impossible = at(25,12);
  assert.ok(outside.reachable && outside.motor && !outside.stop);
  assert.ok(motor.reachable && motor.stop && !motor.motor);
  assert.ok(motor.u[1] > rods[1].max);
  assert.ok(!impossible.reachable && !impossible.G);
  for (const a of [outside,motor,impossible]) {
    assert.equal(a.valid,false);
    assert.throws(() => transmission(a,[1,2],[3,4]),RangeError);
  }
  assert.throws(() => forward(motor.u),RangeError);
  assert.throws(() => forward(outside.u),RangeError);
});

test('欧氏投影满足全部半平面和投影最优条件，再检验电机限角', () => {
  assert.equal(polygon.length,6);
  for (let p=-60;p<=40;p+=2) for (let r=-30;r<=30;r+=3) {
    const requested = [p*DEG,r*DEG], q = project(...requested);
    assert.ok(Math.min(...margins(...q)) >= -1e-12);
    assert.deepEqual(project(...q),q);
    // All points in a convex polygon are convex combinations of its vertices.
    for (const v of polygon) assert.ok(dot(sub(requested,q),sub(v,q)) <= 1e-12);
  }
  const tip = pose(...project(-51*DEG,0));
  assert.ok(tip.stop && !tip.valid);
});

test('整数角度网格逐点复核杆长、连续装配支、雅可比差分和正逆往返', () => {
  let count=0, eG=0, eFK=0, eL=0;
  const h=1e-6;
  for (let p=-50;p<=30;p++) for (let r=-15;r<=15;r++) {
    const a=at(p,r);
    if (!a.valid) continue;
    count++;
    const q=forward(a.u).q;
    for (let j=0;j<2;j++) {
      const {tip,anchor,center,lever}=a.links[j];
      const length = Math.hypot(...tip.map((x,i)=>x-anchor[i]));
      eL=Math.max(eL,Math.abs(length-rods[j].length));
      close(Math.hypot(...tip.map((x,i)=>x-center[i])),Math.hypot(...rods[j].arm));
      assert.equal(Math.sign(lever),j ? -1 : 1);
      eFK=Math.max(eFK,Math.abs(q[j]-[a.p,a.r][j]));
      const plus=pose(a.p+(j?0:h),a.r+(j?h:0));
      const minus=pose(a.p-(j?0:h),a.r-(j?h:0));
      for (let i=0;i<2;i++) eG=Math.max(eG,Math.abs(a.G[i][j]-(plus.u[i]-minus.u[i])/(2*h)));
    }
  }
  assert.equal(count,2115);
  assert.ok(eL<1e-13 && eG<1e-7 && eFK<2e-10);
  console.log('valid poses',count,'max absolute errors',{eL,eG,eFK});
});

test('功率、饱和方向、反射惯量和可行力矩包络', () => {
  let power=0, energy=0;
  for (const [p,r] of [[0,0],[-20,8],[15,-14],[-40,15],[-47,-4]]) {
    const a=at(p,r);
    for (const torque of [[10,4],[-7,-8],[120,60],[-120,60],[0,120]]) {
      const v=[.45,-.35], b=transmission(a,torque,v,25);
      assert.ok(b.fraction>0 && b.fraction<=1);
      const peak=Math.max(...b.limited.map(Math.abs));
      assert.ok(peak<=25+1e-12);
      if (Math.max(...torque.map(Math.abs))>100) {
        assert.ok(b.fraction<1);
        close(peak,25);
      } else close(b.fraction,1);
      for (let i=0;i<2;i++) close(b.actual[i],b.fraction*torque[i]);
      power=Math.max(power,Math.abs(dot(b.actual,v)-dot(b.limited,b.rate)));
      close(b.pMotor,b.pAnkle);
      close(b.inertia[0][1],b.inertia[1][0]);
      const ePR=dot(v,b.inertia.map(row=>dot(row,v)))/2;
      const eAB=.00360972*dot(b.rate,b.rate)/2;
      energy=Math.max(energy,Math.abs(ePR-eAB));
      assert.ok(ePR>0);
      for (const corner of b.box) {
        const c=transmission(a,corner,v);
        for (const value of c.motor) close(Math.abs(value),25);
      }
    }
  }
  assert.ok(power<1e-11 && energy<1e-14);
  console.log('max differences',{power,energy});
});

test('拒绝无效输入与奇异线性系统', () => {
  assert.throws(()=>pose(Infinity,0),RangeError);
  assert.throws(()=>project(NaN,0),RangeError);
  assert.throws(()=>solve([[1,2],[3,6]],[1,1]),RangeError);
  assert.throws(()=>forward([1]),RangeError);
  assert.throws(()=>transmission(at(0,0),[1,2],[.1,NaN]),RangeError);
  assert.throws(()=>transmission(at(0,0),[1,2],[.1,.2],0),RangeError);
});
