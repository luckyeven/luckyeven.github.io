// Node.js 22.7+   node --test tests/diagnose.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarios,trace,readLog,compare,exampleLogs,jointFields} from '../docs/diagnose-math.js';
import {csv,simulate} from '../docs/twin-math.js';

const near=(x,y,eps=1e-9)=>assert.ok(Math.abs(x-y)<eps,x+' != '+y);
const logs=mode=>exampleLogs(mode).map(readLog);
test('七个实验全滑块范围均为有限、递增的记录',()=>{
  assert.equal(Object.keys(scenarios).length,7);
  for(const [id,{knob:[,,lo,hi,step]}] of Object.entries(scenarios)){
    for(let i=0;i<=Math.round((hi-lo)/step);i++){
      const {rows,peak}=trace(id,+(lo+step*i).toFixed(6));
      assert.ok(rows.every((row,k)=>row.every(Number.isFinite)&&(!k||row[0]>rows[k-1][0])));
      near(Math.abs(rows[peak][1]-rows[peak][2]),Math.max(...rows.map(r=>Math.abs(r[1]-r[2]))));
    }
  }
  assert.throws(()=>trace('vibration',26));
  assert.throws(()=>trace('ankle',Infinity));
});
test('教学反例的方向、量纲和时序',()=>{
  const a=trace('mismatch').rows[10];
  near(a[1]+a[2],.84);near(a[3],a[1]);near(a[4],a[2]);
  const vibration=trace('vibration',25).rows;
  near(vibration[5][3],-2.4);near(vibration[4][3],0);
  assert.ok(Math.abs(vibration.at(-2)[1])>.09);
  assert.ok(Math.abs(vibration.at(-2)[2])<.001);
  const start=trace('start').rows;
  near(start[0][1],.08);near(start[4][1],0);
  assert.ok(trace('yaw',.1).rows.every(r=>r[1]===r[2]));
  assert.ok(trace('yaw').rows.some(r=>r[1]!==r[2]));
  assert.deepEqual(trace('amp').rows.at(-1).slice(1,3),[97,50]);
  assert.deepEqual(trace('amp',0).rows.at(-1).slice(1,3),[50,50]);
  assert.deepEqual(trace('bus').rows.at(-1),[40,2.4,0,6,1080,540]);
  const ankle=trace('ankle').rows[40];
  near(ankle[1],19.130738,1e-5);near(ankle[2],-20);
});
test('同一时基逐帧比较，保留序号缺口和工况分组，首处分叉只报告一次',()=>{
  const [a,b]=logs('gait');
  const result=compare(a,b,{shiftMs:-12});
  assert.deepEqual(result.missing,[3,0]);assert.deepEqual(result.drops,[0,3]);
  assert.equal(result.pairs.length,398);
  assert.equal(result.first,62);near(result.pairs[result.first].a.t,.31);
  assert.ok(result.pairs.every(p=>Math.abs(p.skewMs)<1e-6&&p.a.seq===p.b.seq));
  assert.deepEqual(result.pairs.filter(p=>p.discontinuity).map(p=>p.a.seq),[0,248]);
  assert.deepEqual(result.byPhase.map(r=>[r.phase,r.count]),[['ready',60],['walk',237],['stop',101]]);
  assert.equal(result.totals.b.p99,58);
  near(result.totals.a.slip,.006);
  assert.equal(compare(a,a).first,-1);
  assert.ok(compare(a,b).pairs.length<result.pairs.length);
  assert.throws(()=>compare(a,b,{shiftMs:20000}),/无可比/);
  assert.throws(()=>compare(a,b,{threshold:0}),/阈值/);
});
test('关节日志可读虚拟机器人真实导出，同关节同帧不丢失，不混轴',()=>{
  for(const dof of [23,29]){
    const run=simulate({dof});
    const a=readLog(csv(run,9));
    assert.equal(a.axis,'L_KNEE_P');
    const result=compare(a,a,{toleranceMs:0});
    assert.equal(result.pairs.length,run.rows.length);assert.equal(result.totals.a.slip,null);
    near(result.totals.gapRMSE,0);
    assert.throws(()=>compare(a,readLog(csv(run,0))),/关节名/);
    assert.throws(()=>compare(a,logs('gait')[0]),/模式/);
  }
  assert.equal(compare(...logs('joint'),{shiftMs:-12}).first,69);
});
test('BOM、双引号、逗号、转义、列重排和无支撑相',()=>{
  const a=readLog('\uFEFF"phase",delay_ms,contact,t_s,foot_mps,seq,saturated,cmd_mps,v_mps\r\n"walk,""a""",42,0,1,8,90,0,.1,.2\r\n"walk,""a""",39,0,2,9,91,1,.1,.1\r\n');
  const r=compare(a,a);
  assert.equal(r.byPhase[0].phase,'walk,"a"');assert.equal(r.totals.a.slip,null);
  near(r.totals.a.rmse,.1/Math.sqrt(2));near(r.totals.b.p95,42);near(r.totals.b.sat,.5);
});
test('拒绝不同工况与命令，临近帧只匹配一次',()=>{
  const source=(rows)=>readLog([jointFields.join(','),...rows.map(([t,s,x='ok',u=0])=>[t,x,u,.1,0,3,s,'knee'].join(','))].join('\n'));
  const a=source([[1,0],[1.001,1],[1.002,2],[1.003,3],[1.004,4],[1.005,5]]);
  const b=source([[1.0011,20],[1.0021,21,'stop'],[1.003,22,'ok',.5],[1.005,23]]);
  const r=compare(a,b,{toleranceMs:2});
  assert.deepEqual(r.pairs.map(p=>p.a.seq),[1,5]);assert.deepEqual(r.rejected,{cmd:1,phase:1});
  assert.equal(r.pairs[1].discontinuity,true);
});
test('异常数据不得作为正常帧加入验收',()=>{
  const first='0,ready,0,0,0,0,0,knee',second='1,ready,0,0,0,0,1,knee';
  const check=(v,h=jointFields.join(','))=>assert.throws(()=>readLog([h,first,v].join('\n')));
  for(const row of ['1,ok,0,NaN,0,0,1,knee','1,ok,0,1,2,0,1,knee','2,ok,1,,1,1,4,knee',
    '1,ok,1,0,0,-1,1,knee','0,ready,0,0,0,0,1,knee','2,ok,1,0,1,1,0,knee',
    '1,ok,0,0,0,0,1,hip','1,ok,0,0,0,0,1,knee,extra'])check(row);
  check(second,'t_s,phase,q_des_rad,q_rad,saturated,delay_ms,seq,seq');
});

test('虚拟人形左膝 25 / 60 ms 在施力后一帧出现角度偏差',()=>{
  const logs=[25,60].map(delay=>readLog(csv(simulate({delay}),9)));
  const result=compare(...logs,{threshold:.0001,cmdTolerance:.01});
  assert.equal(result.pairs.length,801);
  assert.equal(result.first,6);near(result.pairs[result.first].a.t,.03);
});
