import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {stages,lessons,stageHref,lessonFor,activity,activityKey,record} from '../docs/study-path.js';
import {matches} from '../docs/study-lines.js';
import {formulaSample} from '../docs/study-formula.js';
import {courses} from '../docs/engineering.js';
import {model} from './helpers/b93.mjs';

test('十阶段恰好覆盖所有课程，保留深链接、练习与自查',()=>{
  const bank=['book-notes','deployment-course'].flatMap(name=>
    JSON.parse(readFileSync(new URL('../docs/'+name+'.json',import.meta.url),'utf8')));
  const expected=[...bank,...courses].map(c=>c.id).concat('rsl-rl','ppo-amp');
  assert.equal(stages.length,10);
  assert.deepEqual(lessons.map(c=>c.id).sort(),expected.sort());
  assert.equal(new Set(lessons.map(c=>c.id)).size,lessons.length);
  for(const [i,stage] of stages.entries()){
    assert.ok(stage.lessons.length);
    for(const lesson of stage.lessons){
      assert.equal(lesson.stage,i+1);
      assert.ok(lesson.minutes>0&&lesson.exercise&&lesson.goal);
    }
  }
  assert.equal(stageHref(lessonFor('beyondmimic-pd').stage),'./?stage=4#roadmap');
});

test('旧版勾选只继承到相应阶段，练习、阶段和已读记录相互独立',()=>{
  const legacy='embodied-notes-route-v1',seed='[1,2,6]';
  const store=new Map([[legacy,seed],['read','unchanged']]);
  const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  const initial=activity(storage);
  assert.deepEqual(initial.migrated.map(s=>s.number),[2,3,4,8,9]);
  assert.ok(initial.partial);
  assert.equal(initial.marked.size,0);
  assert.equal(record(storage,'stage:dynamics',false),true);
  assert.equal(record(storage,'dynamics',true),true);
  assert.equal(activity(storage).stageChecks.dynamics,false);
  assert.equal(activity(storage).marked.has('dynamics'),true);
  assert.equal(record(storage,'stage:dynamics',true),true);
  assert.equal(record(storage,'dynamics',false),true);
  assert.equal(activity(storage).stageChecks.dynamics,true);
  assert.equal(activity(storage).marked.size,0);
  assert.deepEqual([...store.keys()],[legacy,'read',activityKey]);
  assert.equal(store.get(legacy),seed);
  assert.equal(store.get('read'),'unchanged');
  assert.equal(record(null,'dynamics',false),false);
  assert.equal(activity({getItem:()=>'{'}).marked.size,0);
});

test('源码按完整且区分大小写的标识符定位',()=>{
  assert.deepEqual(matches('kp * kp + kpd + kp_2 + Kp + 2kp','kp'),[0,5]);
  assert.deepEqual(matches('var._test1[key]', '_test1'),[4]);
  assert.deepEqual(matches('kp * kp','kp *'),[]);
});

test('公式对照使用 B93 运动链，区分课程轴号、关节符号和折算惯量',()=>{
  const pd=formulaSample('pd','Kp',30,model);
  assert.match(pd.info,/P 0\s+D -3.142 N·m/);
  assert.equal(pd.joint,'left_knee_pitch');
  const pose=formulaSample('pose','Δx',30,model);
  assert.match(pose.info,/-267\.1 \/ -28\.1 \/ 75\.5 mm/);
  const hip=formulaSample('dynamics','q₁',15,model);
  assert.equal(hip.joint,'left_hip_pitch');
  assert.ok(Math.abs(hip.angles[hip.joint]+Math.PI/12)<1e-10);
  assert.match(hip.info,/8\.548 \/ -4\.799 N·m/);
  const inertia=formulaSample('inertia','n',18,model);
  assert.ok(Math.abs(inertia.angles[inertia.joint]-Math.PI/9)<1e-10);
  assert.match(inertia.info,/0\.0162 kg·m²/);
});
