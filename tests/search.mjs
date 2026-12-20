import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bodyRows,catalogIndex,findGroups} from '../docs/search-engine.js';
import {courses,experiments,tools,topics,problems} from '../docs/engineering.js';
import {lessons} from '../docs/study-path.js';
import {model} from './helpers/b93.mjs';
import {lessonsB93} from '../docs/b93-path.js';

const {joints,courses:chapters}=JSON.parse(readFileSync(new URL('../docs/search-index.json',import.meta.url)));
const entries=[...lessonsB93,...experiments.map(e=>({...e,kind:'实验'})),
  ...tools.map(e=>({...e,kind:'工具'})),...problems.map(e=>({...e,kind:'故障'})),
  ...topics.map(e=>({...e,kind:'课程'})),...courses.map(c=>({title:c.titleZh,href:'read.html?course='+c.id,tags:c.keywords,kind:'课程'}))];
const index=catalogIndex(entries,chapters,joints);
const match=q=>findGroups(index,q)[0]?.match;
const hits=g=>[g.match,...g.others].map(r=>r.href);

test('章节搜索索引覆盖路线与每个实际小节，课程聚合保留所有命中目标',()=>{
  assert.deepEqual(Object.keys(chapters),lessons.map(l=>l.id));
  for(const [id,[,sections]] of Object.entries(chapters)){
    const page='read.html?course='+id;
    for(const [anchor,title] of sections){
      const groups=findGroups(index,title).filter(g=>g.href===page);
      assert.equal(groups.length,1,id+' '+title);
      assert.ok(hits(groups[0]).includes(page+'#'+anchor),title+' '+anchor);
    }
  }
  const gain=findGroups(index,'Kp Kd').filter(g=>g.href==='read.html?course=beyondmimic-pd');
  assert.equal(gain.length,1);
  for(const suffix of ['','#lab','#match','#b93-live'])assert.ok(hits(gain[0]).includes(gain[0].href+suffix),suffix);
});

test('符号、公式、别名与旧入口',()=>{
  for(const [q,end] of [
    ['过阻尼','#choice'],['临界阻尼','#match'],['超调','#lab'],['K_p=Jω_n²','#match'],
    ['Kp Kd','#lab'],['Kp/Kd','#lab'],['omega_n','#lab'],['ζ','#lab'],
    ['四元素','humanoid-imu#quaternion'],['波特图','bode#bode-lab'],['Bode plot','bode#bode-lab'],
    ['ONNX','toolkit#onnx'],['并联踝 Jacobian','parallel-ankle#jacobian']
  ])assert.ok(findGroups(index,q).some(g=>hits(g).some(h=>h.endsWith(end))),q);
  assert.equal(match('临界阻尼').href,'read.html?course=beyondmimic-pd#match');
  assert.equal(match('过阻尼').href,'read.html?course=beyondmimic-pd#choice');
  assert.equal(match('超调').href,'read.html?course=beyondmimic-pd#lab');
  assert.deepEqual(findGroups(index,'    '),[]);
  assert.deepEqual(findGroups(index,'！不存在的术语！'),[]);
});

test('关节中英文名称与 B93 一一对应，整机、工程和物理页保留同一关节名',()=>{
  assert.deepEqual(joints,model.joints.map(j=>j.name));
  const initial=catalogIndex(entries);
  assert.deepEqual(initial.filter(r=>r.joint).map(r=>r.joint).sort(),joints.slice().sort());
  assert.equal(findGroups(initial,'左膝')[0].match.joint,'left_knee_pitch');
  for(const row of bodyRows(joints)){
    for(const q of [row.title,row.joint,row.joint.replaceAll('_',' '),row.joint.toUpperCase()]){
      assert.equal(match(q)?.href,'xuandun.html?joint='+row.joint,q);
    }
    const links=row.related.map(([,href])=>href);
    for(const target of ['engineering','physics'])assert.ok(links.includes(target+'.html?joint='+row.joint));
    for(const href of links.slice(2))assert.ok(entries.some(r=>r.href===href));
  }
  assert.equal(match('左膝').joint,'left_knee_pitch');
  assert.equal(match('右肩R').joint,'right_shoulder_roll');
});
