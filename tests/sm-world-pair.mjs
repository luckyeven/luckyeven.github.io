import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {worldTrace as t} from '../docs/sm-world-trace.js';
import {worldFrame} from '../docs/sm-world-pair.js';
import {cycle} from '../docs/sm-cycle.js';
import {axes} from '../docs/b93-play-control.js';
import {add,basePosition} from '../docs/b93-fk.js';

test('CPU Play and the autoregressive world model share an initial state and seven actions',()=>{
 assert.equal(t.step,cycle.step);
 assert.equal(t.checkpoint,cycle.sha256);
 assert.equal(t.clip,'L01');
 assert.equal(t.start,80);
 assert.equal(t.dt,.02);
 for(const rows of [t.recorded,t.prediction,t.updated]){
  assert.deepEqual(rows[0],t.recorded[0]);
  assert.equal(rows.length,8);
  for(const row of rows){
   assert.equal(row.length,38);
   assert.ok(row.every(Number.isFinite));
   assert.ok(Math.abs(Math.hypot(...row.slice(3,7))-1)<2e-7);
  }
 }
 for(let i=0;i<=7;i++){
  const raw=worldFrame(i),after=worldFrame(i,true);
  assert.deepEqual(raw.real,after.real);
  assert.deepEqual(raw.real.q,t.recorded[i].slice(7));
  assert.deepEqual(raw.pred.q,t.prediction[i].slice(7));
  assert.deepEqual(after.pred.q,t.updated[i].slice(7));
  assert.ok(add(raw.real.move,basePosition).every((x,j)=>Math.abs(x-t.recorded[i][j])<1e-10));
  assert.equal(raw.errors.length,31);
  assert.equal(raw.errors[raw.joint],Math.max(...raw.errors));
  assert.equal(worldFrame(i,false,3).joint,3);
 }
 const final=worldFrame(7);
 assert.equal(axes[final.joint][0],'left_knee_pitch');
 assert.ok(Math.abs(final.real.q[3]-.67107391)<1e-7);
 assert.ok(Math.abs(final.pred.q[3]-.65329272)<1e-7);
 assert.throws(()=>worldFrame(8),RangeError);
});

test('each recorded transition carries activation and gradient bins and only final biases change',()=>{
 for(const steps of [t.forward,t.backward,t.recomputed]){
  assert.equal(steps.length,7);
  for(const layer of steps){
   assert.deepEqual(layer.map(v=>v.length),[14,18,18,14,12]);
   for(const group of layer){
    assert.ok(group.every(x=>Number.isFinite(x)&&x>=0));
    assert.ok(group.some(x=>x>0));
   }
  }
 }
 assert.deepEqual(t.forward[0].slice(0,4),t.recomputed[0].slice(0,4));
 assert.notDeepEqual(t.forward[0][4],t.recomputed[0][4]);
 assert.ok(t.update.slice(0,-1).flat().every(x=>x===0));
 assert.ok(t.update[4].every(x=>Math.abs(x-t.lr)<5e-7));
 assert.ok(Math.abs(t.bias[1]-t.bias[0]-t.lr)<2e-8);
 assert.ok(Math.abs(t.gradientNorm-.076069)<1e-5);
 assert.ok(t.newLoss>0 && t.newLoss<t.loss);
});
if(process.env.B93_VERIFY_CPU&&process.env.B93_PROJECT_DIR)
 test('recompute the seven-step comparison from the public checkpoint on CPU',()=>{
  const script=fileURLToPath(new URL('../scripts/pack-sm-world-pair.py',import.meta.url));
  execFileSync(process.env.PYTHON||'python3',['-B',script,resolve(process.env.B93_PROJECT_DIR),'--check'],{timeout:120000});
 });
