import test from 'node:test';
import assert from 'node:assert/strict';
import {courses,experiments,tools,topics,indexRows,lookup} from '../docs/engineering.js';
import {lessonsB93} from '../docs/b93-path.js';
import {isRead,courseKey} from '../docs/study-state.js';
import {paperDemo} from '../docs/paper-labs.js';

const rows=indexRows([...experiments,...tools,...topics]);
test('教学入口均有站内目标，交互实验无重复',()=>{
  assert.equal(courses.length,13);
  assert.equal(experiments.length,32);
  assert.equal(new Set(courses.map(x=>x.id)).size,courses.length);
  assert.equal(new Set(experiments.map(x=>x.href)).size,experiments.length);
  for(const course of courses.filter(c=>c.anchor==='lab'))assert.ok(experiments.some(x=>x.href===course.href),course.id);
  assert.ok(!courses.some(c=>c.id==='faults'));
  assert.ok(![...lessonsB93,...rows].some(r=>r.href.includes('course=faults')));
  assert.equal(experiments.filter(x=>x.href==='xuandun.html').length,1);
  const standalone=['derive.html#experiment','engineering.html','engineering.html#parallel','physics.html','physics.html?mode=contact','xuandun.html'];
  assert.deepEqual(experiments.map(x=>x.href).filter(x=>!x.startsWith('read.html')).sort(),standalone);
  for(const row of [...courses,...rows].filter(r=>!standalone.includes(r.href)))assert.match(row.href,/^read\.html\?course=[a-z0-9-]+#[a-z0-9-]+$/);
});
test('BeyondMimic 增益课可从实验室、工具箱与实验机控制练习进入',()=>{
  const path='read.html?course=beyondmimic-pd';
  assert.ok(courses.some(c=>c.id==='beyondmimic-pd'&&c.titleZh.includes('BeyondMimic')));
  for(const list of [experiments,tools])assert.ok(list.some(x=>x.href===path+'#lab'));
  assert.ok(lessonsB93.some(c=>c.href===path+'#b93-live'&&c.category==='感知与控制'));
  for(const q of ['BeyondMimic','kp/kd','Kp、Kd','kpkd','Beyond Mimic PD','armature'])assert.ok(lookup(rows,q).some(x=>x.href===path+'#lab'),q);
});
test('检索兼容别名、大小写、多个检索词并保留同一入口的不同用法',()=>{
  for(const [q,path] of [
    ['博德图','bode#bode-lab'],['波特图','bode#bode-lab'],['Bode plot','bode#bode-lab'],
    ['四元素','humanoid-imu#quaternion'],['Quaternion','humanoid-imu#quaternion'],
    ['反射惯量','motor-sizing#inertia'],['PD 延迟','twin#lab'],['ONNX','toolkit#onnx'],
    ['command','policy-io#inputs'],['历史 768','policy-io#tensor'],['并联 部署','parallel-ankle#deploy'],
    ['AdamW 权重衰减','book-math#adamw'],['action_scale','policy-io#output']
  ])assert.ok(lookup(rows,q).some(x=>x.href.endsWith('='+path)),q);
  assert.deepEqual(lookup(rows,'     '),[]);
  assert.equal(lookup(rows,'减速').filter(r=>r.href.endsWith('motor-sizing#lab')).length,1);
});
test('旧论文与并联踝课程共用阅读记录',()=>{
  assert.equal(courseKey('paper','closing-the-loop'),courseKey('course','parallel-ankle'));
  for(const saved of [{'paper:closing-the-loop':true},{'course:parallel-ankle':true}]){
    assert.ok(isRead(saved,'paper','closing-the-loop'));
    assert.ok(isRead(saved,'course','parallel-ankle'));
    assert.ok(!isRead(saved,'course','bode'));
  }
});
test('论文配图只显示已核对过的主题，专用 UKF 实验独立渲染',()=>{
  assert.equal(paperDemo('2402.18380','tracking'),null);
  assert.equal(paperDemo('2612.06297','tracking'),null);
  assert.equal(paperDemo('2407.01512','tracking'),'ik');
  assert.equal(paperDemo('unreviewed','diffusion'),null);
});
