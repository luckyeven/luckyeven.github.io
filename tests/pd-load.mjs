import test from 'node:test';
import assert from 'node:assert/strict';
import {withLoad,kneeRatio} from '../docs/pd-load.js';
import {responseMetrics} from '../docs/pd-math.js';

test('负载改变有效频率和阻尼比，保留两组控制器的增益',()=>{
  for(const design of [1,2]){
    const base=withLoad(1,design),knee=withLoad(kneeRatio,design),four=withLoad(4,design);
    for(const state of [knee,four]){
      assert.equal(state.kp,base.kp);
      assert.equal(state.kd,base.kd);
      const r=responseMetrics(state.J,state.kp,state.kd);
      assert.ok(Math.abs(state.overshoot*100-r.overshoot)<1e-9);
      assert.ok(Math.abs(state.at(r.t90)-18)<1e-8);
    }
    assert.equal(four.z,design/2);
    assert.ok(Math.abs(four.hz-5)<1e-10);
    assert.ok(Math.abs(knee.hz-4.28672)<1e-5);
    assert.ok(Math.abs(knee.overshoot*100-(design===1?22.52:.53))<.005);
  }
  assert.throws(()=>withLoad(0,2));
});
