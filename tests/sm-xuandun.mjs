import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {xml,motion} from '../docs/b93-data.js';
import {basePosition,add} from '../docs/b93-fk.js';
import {axes} from '../docs/b93-play-control.js';
import {cycle} from '../docs/sm-cycle.js';
import {knee,poseAt} from '../docs/sm-flow-robot.js';
import {actorUpdate} from '../docs/sm-flow-lab.js';
import {compareL01} from '../docs/sm-compare-pt.js';
import {getSequence} from '../docs/motions/policy-source.js';
import {release} from '../docs/motions/verified-index.js';

test('both lesson viewers use the published URDF and the 31-axis order of Play',()=>{
 assert.equal(xml,readFileSync(new URL('../docs/model/xuandun_b93.urdf',import.meta.url),'utf8').replaceAll('\r\n','\n'));
 assert.deepEqual(cycle.joints,motion.joints);
 assert.deepEqual(cycle.joints,axes.map(a=>a[0]));
 assert.equal(knee,3);
 assert.equal(cycle.step,482900);
 assert.notEqual(cycle.sha256,release.checkpoint);
 assert.equal(cycle.clip,'L01');
 assert.equal(cycle.frame,0);
});
test('slider and final comparison use all eight recorded MuJoCo integration steps',()=>{
 const {initial,updated}=actorUpdate();
 assert.deepEqual(cycle.play.states[0],cycle.exercise.states[0]);
 for(const [i,a] of cycle.play.action.entries()){
  const delta=cycle.exercise.action[i]-a;
  if(i!==knee)assert.equal(delta,0);
  else assert.ok(Math.abs(delta-(updated[1]-initial[1]))<5e-8);
 }
 assert.ok(Math.abs(cycle.play.action[knee]-.515524)<1e-6);
 assert.equal(cycle.dtMs,2.5);
 for(const trace of [cycle.play,cycle.exercise]){
  assert.equal(trace.states.length,9);
  assert.equal(trace.action.length,31);
  for(const [j,row] of trace.states.entries()){
   const {q,move,rot}=poseAt(trace,j*2.5);
   assert.deepEqual(q,row.slice(7));
   assert.equal(q.length,31);
   assert.ok(rot.every(Number.isFinite));
   assert.ok(add(basePosition,move).every((x,i)=>Math.abs(x-row[i])<1e-10));
  }
 }
 assert.equal(poseAt(cycle.play,10).q[knee],.494720678);
 assert.equal(poseAt(cycle.play,20).q[knee],.490752633);
 assert.equal(poseAt(cycle.exercise,20).q[knee],.490769563);
});
const {B93_V5_PT:pt,B93_V5_DIR:dir}=process.env;
if(dir)test('input snapshot matches the original ten frames of L01.npz',async()=>{
 const file=new File([readFileSync(join(dir,'L01.npz'))],'L01.npz');
 const sequence=await getSequence('L01',undefined,file);
 const {goal,frames}=cycle.inputs;
 assert.deepEqual(frames,[1,6,11,16,21,26,31,36,41,46]);
 for(const [key,rows] of Object.entries(goal))
  for(const [j,t] of frames.entries())assert.deepEqual(rows[j],Array.from(sequence[key][t]));
});
if(pt)test('same checkpoint with another filename gives the recorded Play action without network access',async t=>{
 const network=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected request')});
 const result=await compareL01(new File([readFileSync(pt)],'latest 2.pt'));
 assert.ok(result.course&&!result.recording);
 assert.equal(result.step,482900);
 assert.equal(result.out.length,31);
 assert.ok(result.maxDiff<1e-5);
 await assert.rejects(compareL01(new File(['invalid'],'latest.pt')));
 assert.equal(network.mock.callCount(),0);
});
