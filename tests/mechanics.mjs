// node --test tests/mechanics.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {reflectInertia,drive,limb,swing,push,stance,g} from '../docs/mechanics-math.js';

function near(a,b,err=1e-10){assert.ok(Math.abs(a-b)<err,[a,b]);}

test('电动象限 · 功率平衡、速比平方和负载限制',()=>{
  const m=drive();
  near(m.current*.12*m.omega,42*6/.9+m.inertia*80*6);
  near(m.requiredVoltage*m.current,m.current*.12*m.omega+m.current*m.current*.22);
  near(4*m.inertia,drive({ratio:48}).inertia);
  near(m.loss,.22*.3*m.current**2);
  assert.deepEqual(m.limits,[]);
  assert.deepEqual(drive({duty:.95}).limits,['等效连续电流']);
  assert.deepEqual(drive({ratio:6}).limits,['峰值电流','等效连续电流']);
  assert.deepEqual(drive({ratio:72}).limits,['可用电压']);
  assert.deepEqual(drive({gearMax:10}).limits,['减速器输出力矩']);
  for(let ratio=3;ratio<=90;ratio++)for(let speed=0;speed<=20;speed++){
    const x=drive({ratio,speed,duty:0});
    assert.equal(x.limits.length===0,x.available>=42);
  }
  for(const bad of [{kt:0},{load:-1},{ratio:Infinity},{duty:1.2},{speed:NaN}])assert.throws(()=>drive(bad));
});

test('悬腿 · 水平静力、正定质量矩阵、功率等于机械能时间导数',()=>{
  const h=limb([Math.PI/2,0],[0,0],[3,-8]);
  near(h.torque[0],g*(4*.2+3*.58)+1);
  near(h.torque[1],3*g*.18);
  const cfg={q1:25,q2:-50,amplitude:20,hz:.75,payload:2},eps=1e-6;
  for(let i=0;i<100;i++){
    const t=i/10,r=swing(cfg,t),fast=swing({...cfg,hz:1.5},t);
    assert.ok(r.det>0&&r.M[0][0]>0);
    const dn=eps*2*Math.PI*cfg.hz;
    const diff=(swing(cfg,t+dn).energy-swing(cfg,t-dn).energy)/(2*eps);
    near(diff,r.dq[0]*r.torque[0]+r.dq[1]*r.torque[1],1e-7);
    for(const k of [0,1]){
      near(r.gravity[k],fast.gravity[k]);
      near(4*r.velocity[k],fast.velocity[k]);
      near(4*r.inertia[k],fast.inertia[k]);
    }
  }
});

test('LIPM · 初值、落脚连续性、捕获点和摩擦需求',()=>{
  const cfg={mass:60,height:.8,impulse:30,toe:.10,land:.28,reach:.35,friction:.4};
  near(push(cfg).target,.21405392612064483);
  assert.equal(push({...cfg,land:.4,reach:.25}).reachable,false);
  assert.equal(push({...cfg,friction:.07}).grip,false);
  assert.equal(push({...cfg,impulse:15}).step,false);
  for(let impulse=-40;impulse<=40;impulse++){
    const r=push({...cfg,impulse});
    near(r.at(0).x,0);near(r.at(0).v,impulse/cfg.mass);
    const prev=r.at(cfg.land-1e-10),land=r.at(cfg.land);
    near(prev.x,land.x,1e-9);near(prev.v,land.v,1e-9);
    near(r.at(10).x,r.target);
    for(let i=0;i<100;i++){
      const s=r.at(i/100);near(s.x+s.v/r.w,s.xi);
      assert.ok(Math.abs(s.x-s.p)<=cfg.height*r.needed+1e-9);
    }
  }
});

test('双支撑 · 严格优先解、载荷平衡和加权二次规划的一阶最优条件',()=>{
  const cfg={half:.15,load:15,goal:.6,penalty:2,hard:true};
  near(stance(cfg).hand,.52);
  near(stance({...cfg,half:.22}).hand,.583);
  for(const half of [.10,.15,.22])for(const load of [0,5,10,15,20])for(const goal of [0,.12,.41,.75])
  for(const penalty of [.5,3,15])for(const hard of [true,false]){
    const r=stance({half,load,goal,penalty,hard});
    assert.ok(Math.abs(r.s)<=.1400001&&r.a>=-.0500001&&r.a<=.5500001);
    assert.ok(r.right>=.05-1e-10&&r.right<=.95+1e-10);
    near(half*(2*r.right-1)*r.normal,g*(35*r.s+load*r.hand));
    if(hard)near(r.hand,Math.min(r.high,goal));
    else{
      const gs=r.weight*(r.hand-goal)+penalty*r.s;
      const ga=r.weight*(r.hand-goal)+r.a-.18;
      for(const [x,y] of r.poly)assert.ok(gs*(x-r.s)+ga*(y-r.a)>-1e-9);
    }
  }
});

test('惯量双向换算保持动能，非法参数应拒绝',()=>{
  for(const n of [6,24,51,76.5]){
    const m=reflectInertia(n,7.2e-5,.05);
    near(m.rotorAtJoint,drive({ratio:n}).inertia);
    near(m.loadAtMotor*n*n,.05);
    near(m.motorTotal*(n*6)**2/2,m.jointTotal*6**2/2);
  }
  assert.throws(()=>reflectInertia(0,1,1));
  assert.throws(()=>reflectInertia(1,-1,1));
});
