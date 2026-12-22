import test from 'node:test';
import assert from 'node:assert/strict';
import {diff,verify,evaluate,predict,faults,L,F,N,column} from '../docs/compare-model.js';

test('64 帧双端输入逐位相同，PyTorch、ONNX Runtime 与 JS 推理结果符合容差',()=>{
  const cross=verify();
  assert.ok(cross.peak<1e-6 && cross.reference<1e-6);
  for(let i=0;i<L;i++){
    const r=evaluate(i,'ok');
    assert.equal(r.first,-1);
    assert.deepEqual(r.a.x,r.b.x);
    assert.equal(r.a.x.length,380);
    assert.equal(r.a.tau.length,23);
    assert.equal(r.a.x[313],Math.fround(r.r.q[3]-.4));
  }
  assert.match(column(313),/左膝/);
});
test('八处配置错误的首个差异分属历史、观测和解码层',()=>{
  const kinds={swap:[1,9],history:[0,0],deg:[1,6],imu:[1,4],remap:[3,3],scale:[3,0],zero:[3,3],clock:[0,0]};
  assert.equal(Object.keys(faults).length,Object.keys(kinds).length+1);
  for(const [fault,[stage,index]] of Object.entries(kinds)){
    const r=evaluate(7,fault);
    assert.equal(r.first,stage);
    assert.equal(r.errors[stage].first,index);
    assert.ok(r.errors[4].count);
    for(let i=0;i<L;i++){
      const {a,b}=evaluate(i,fault);
      for(const p of [a,b])assert.ok([...p.x,...p.action,...p.target,...p.tau].every(Number.isFinite));
    }
  }
});
test('帧间隔、复位历史、左右膝默认角和力矩偏移可回代',()=>{
  assert.equal(evaluate(0,'history').first,-1);
  assert.deepEqual(evaluate(1,'history').b.slots,[1,0,0,0,0]);
  assert.deepEqual(evaluate(7,'clock').b.slots,[0,0,2,4,6]);
  assert.deepEqual(evaluate(7,'clock').b.target,evaluate(6,'clock').b.target);
  const z=evaluate(7,'zero'),s=evaluate(7,'swap');
  assert.ok(Math.abs((z.b.tau[3]-z.a.tau[3])-4)<1e-5);
  assert.equal(s.b.x[313],s.a.x[319]);assert.equal(s.b.x[319],s.a.x[313]);
  assert.equal(s.b.x[4*F+6+N+3],s.a.x[4*F+6+N+3]);
});
test('拒绝非有限值以及异常输入',()=>{
  assert.throws(()=>diff([NaN],[NaN]));
  assert.throws(()=>predict(new Float32Array(379)));
  assert.throws(()=>evaluate(64,'ok'));
  assert.throws(()=>evaluate(3,'__proto__'));
});
