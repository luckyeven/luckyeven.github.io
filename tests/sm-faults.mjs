import test from 'node:test';
import assert from 'node:assert/strict';
import {experiments as cases} from '../docs/sm-faults.js';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+' ≠ '+y);
const preset=(i,which='fault')=>{
 const [cursor,...params]=cases[i][which];
 return cases[i].series(params)[cursor];
};
test('eight fault cards contain finite readings at both presets and every parameter corner',()=>{
 assert.equal(cases.length,8);
 for(const ex of cases){
  const limits=ex.controls.reduce((list,c)=>list.flatMap(p=>[[...p,c[1]],[...p,c[2]]]),[[]]);
  for(const pars of [...limits,ex.fault.slice(1),ex.contrast.slice(1)]){
   const rows=ex.series(pars);
   assert.ok(rows[ex.fault[0]] && rows[ex.contrast[0]]);
   rows.forEach((r,i)=>{
    assert.ok(!i||r.x>rows[i-1].x);
    assert.ok(Object.values(r).every(Number.isFinite));
    assert.doesNotMatch(ex.read(r,pars,rows).join(' '),/NaN|undefined|Infinity/);
   });
  }
 }
});
test('reward ranking flips, but style cannot separate identical observations',()=>{
 for(const i of [0,1]){
  assert.ok(preset(i).a<preset(i).b);
  assert.ok(preset(i,'contrast').a>preset(i,'contrast').b);
 }
 for(const r of cases[1].series([.2,.2]))assert.ok(r.a<=r.b);
});
test('commands conserve sample mass, standstill mask respects both thresholds',()=>{
 const rows=cases[2].series([60,.05]);
 near(rows.reduce((s,r)=>s+r.b,0),1000);
 near(rows.slice(0,4).reduce((s,r)=>s+r.a,0),450);
 near(preset(3).a,1);
 near(preset(3,'contrast').a,0);
 near(cases[3].series([0,.1])[10].a,0);
 near(cases[3].series([.1,.1])[0].b,0);
});
test('PPO can move two standard deviations at unchanged sample density',()=>{
 const {mu,a,kl}=preset(4);
 near(mu,.4);near(a,1);near(kl,2);
 const rows=cases[4].series([.005,.2,.2]);
 assert.ok(rows[2].a>1.2);
 near(rows[2].mu,rows[12].mu);
});
test('rollout drift, motor dead zone and command phase',()=>{
 near(cases[5].series([.1,1])[16].a,1.6);
 near(cases[5].series([.1,1])[16].b,.1);
 assert.ok(preset(6).a*preset(6).b<0);
 for(const r of cases[6].series([0,0,0]))near(r.a,r.b);
 for(const r of cases[6].series([0,2,0]))near(Math.abs(r.a),Math.max(0,Math.abs(r.b)-2));
});
test('reweighting can hide an error but cannot change the controller',()=>{
 const low=cases[7].series([5,.23]),high=cases[7].series([100,.23]);
 assert.ok(low[20].a<low[0].a && low[20].b>low[0].b);
 low.forEach((row,i)=>{near(row.b,high[i].b);near(high[i].a,high[i].b)});
});
