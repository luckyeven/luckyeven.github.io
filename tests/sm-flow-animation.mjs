import test from 'node:test';
import assert from 'node:assert/strict';
import {sequence} from '../docs/sm-flow-steps.js';
import {describeStep,diagram,waves} from '../docs/sm-flow.js';

test('every active box has a step-specific value, and only a write changes the count',()=>{
 let previous={m:0,a:0,v:0};
 for(const row of sequence){
  const {hints,cue}=describeStep(row);
  assert.ok(cue);
  assert.deepEqual(Object.keys(hints).sort(),[...row.nodes].sort(),row.title);
  const changed=Object.keys(previous).filter(k=>row.counts[k]!==previous[k]);
  assert.deepEqual(changed,row.write?[row.write]:[]);
  const markup=diagram(row);
  assert.equal((markup.match(/ sf-write"/g)||[]).length,changed.length);
  for(const k of changed)assert.equal(hints[k],previous[k]+' → '+row.counts[k]+' 次');
  previous=row.counts;
 }
});

test('the policy gradient crosses frozen weights without updating them',()=>{
 for(const [index,id] of [[15,'v'],[16,'m'],[17,'m']]){
  const row=sequence[index-1];
  const {frozen,hints}=describeStep(row);
  assert.deepEqual(frozen,[id]);
  assert.equal(hints[id],'梯度穿过');
  assert.match(diagram(row),/class="sf-lock"/);
  assert.deepEqual(row.counts,sequence[13].counts);
 }
 for(const index of [7,21])assert.deepEqual(describeStep(sequence[index-1]).frozen,[]);
});

test('signals fork together and traverse forward and reverse loops in order',()=>{
 for(const [step,expected] of [[6,[0,0]],[11,[0,1,2,3]],[15,[0,1,0]],[16,[0,1,0]],[17,[0,1,2,3]],[23,[0,1,2]]]){
  const row=sequence[step-1];
  assert.deepEqual(waves(row.edges),expected);
  const events=[...diagram(row).matchAll(/<animateMotion [^>]*keyTimes="0;([\d.]+);([\d.]+);1"/g)];
  assert.equal(events.length,expected.length);
  for(const [i,event] of events.entries()){
   const [,start,end]=event.map(Number);
   assert.ok(start>0&&end<1&&end>start);
   if(expected[i]>0)assert.ok(start>Number(events[i-1][2]));
   else assert.equal(start,Number(events[0][1]));
  }
 }
});
