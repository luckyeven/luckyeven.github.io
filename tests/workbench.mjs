import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {model} from './helpers/b93.mjs';
import {closure,driveInfo,driveCsv} from '../docs/engineering-math.js';
import {axes} from '../docs/b93-play-control.js';

const data=JSON.parse(readFileSync(new URL('../docs/model/b93-engineering.json',import.meta.url),'utf8'));

test('工程中心与 B93 运动树相符，成对驱动的电机不重复计数',()=>{
  const rows=driveInfo(model,data);
  assert.equal(rows.length,31);
  const single=rows.filter(r=>r.transmission==='direct');
  assert.equal(single.length,23);
  assert.equal(Object.keys(data.drives).length,5);
  const ids=[...single.map(r=>r.motors[0]),...Object.values(data.parallel).flatMap(g=>g.motors)];
  assert.equal(ids.length,31);
  assert.equal(new Set(ids).size,31);
  assert.deepEqual(ids.sort(),Object.values(data.drives).flatMap(m=>m.modules).sort());
  assert.equal(Object.keys(data.parallel).length,4);
  assert.throws(()=>driveInfo(model,{...data,revision:'B92'}));
});

test('按关节名匹配回放参数，区分短时额定、单机峰值、基础限矩与训练限矩',()=>{
  const rows=driveInfo(model,data,[...axes].reverse());
  assert.deepEqual(rows,driveInfo(model,data));
  assert.throws(()=>driveInfo(model,data,axes.slice(1)));
  assert.throws(()=>driveInfo(model,data,[axes[1],...axes.slice(1)]));
  for(const j of rows){
    const [,,,limit,kp,kd]=axes.find(a=>a[0]===j.name);
    assert.deepEqual([j.trainingEffort,j.kp,j.kd],[limit,kp,kd]);
    if(j.transmission==='direct'){
      assert.equal(j.effort,j.drive.s2);
      assert.equal(limit,j.drive.peak);
    }else{
      assert.ok(Math.abs(j.effort/j.drive.s2-limit/j.drive.peak)<1e-6);
    }
  }
  const [header,...records]=driveCsv(rows).split('\r\n').map(line=>line.split(','));
  assert.equal(records.length,31);
  const get=name=>Object.fromEntries(header.map((k,i)=>[k,records.find(r=>r[0]===name)[i]]));
  const knee=get('right_knee_pitch'),ankle=get('right_ankle_pitch');
  assert.deepEqual([knee.model,knee.motor_rated_S2_Nm,knee.motor_peak_Nm,knee.urdf_effort_Nm,knee.training_effort_Nm],
    ['PA100-20-18','60','300','60','300']);
  assert.equal(+ankle.motor_peak_Nm,90);
  assert.ok(Math.abs(+ankle.training_effort_Nm-86.776668)<1e-6);
});

for(const [name,g] of Object.entries(data.parallel)){
  test(name+' 零位、杆长与双轴导数，21 × 21 个区间中点',()=>{
    const neutral=closure(g,[0,0]);
    for(const [i,m] of neutral.rods.entries()){
      assert.ok(Math.abs(m.theta)<1e-6);
      m.jac.forEach((v,j)=>assert.ok(Math.abs(v-g.J0[i][j])<1e-6));
    }
    for(let i=0;i<21;i++)for(let j=0;j<21;j++){
      const q=[i,j].map((s,k)=>g.q_min[k]+(s+.5)*(g.q_max[k]-g.q_min[k])/21);
      const state=closure(g,q);
      assert.ok(state.residual<1e-6);
      assert.ok(Number.isFinite(state.condition)&&state.condition>=1-1e-8);
      for(let k=0;k<2;k++){
        const shifted=h=>closure(g,q.map((v,d)=>d===k?v+h:v)).rods;
        const h=1e-6,hi=shifted(h),lo=shifted(-h);
        state.rods.forEach((m,r)=>{
          const delta=hi[r].theta-lo[r].theta;
          const derivative=Math.atan2(Math.sin(delta),Math.cos(delta))/(2*h);
          assert.ok(Math.abs(m.jac[k]-derivative)<1e-6);
        });
      }
    }
    assert.throws(()=>closure(g,[g.q_max[0]+.01,0]),RangeError);
    assert.throws(()=>closure(g,[NaN,0]),RangeError);
  });
}
