import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bodyRows,catalogIndex,findGroups} from '../docs/search-engine.js';
import {courses,experiments,tools,topics} from '../docs/engineering.js';
import {lessons} from '../docs/study-path.js';
import {model} from './helpers/b93.mjs';
import {lessonsB93} from '../docs/b93-path.js';
import {clips} from '../docs/motions/catalog.js';
import {clips as v5} from '../docs/motions/verified-index.js';

const {joints,courses:chapters}=JSON.parse(readFileSync(new URL('../docs/search-index.json',import.meta.url)));
const entries=[...lessonsB93,...experiments.map(e=>({...e,kind:'实验'})),
  ...tools.map(e=>({...e,kind:'工具'})),
  ...topics.map(e=>({...e,kind:'课程'})),...courses.map(c=>({title:c.titleZh,href:'read.html?course='+c.id,tags:c.keywords,kind:'课程'}))];
const index=catalogIndex(entries,chapters,joints);
test('搜索索引排除已删除的文件工具，保留教学练习',()=>{
  assert.ok(!Object.hasOwn(chapters,'faults'));
  assert.ok(!index.some(r=>r.href?.includes('course=faults')||r.kind==='故障'));
  assert.ok(!index.some(r=>/course=(toolkit#model|acceptance#(simulation|b93-live))/.test(r.href)));
  assert.ok(!chapters.acceptance[1].some(([id])=>id==='simulation'));
  assert.ok(!chapters.toolkit[1].some(([id])=>id==='model'));
  assert.ok(findGroups(index,'总线占用').some(g=>g.match.href.includes('course=toolkit')));
});
const match=q=>findGroups(index,q)[0]?.match;
const hits=g=>[g.match,...g.others].map(r=>r.href);

test('模型名称、整机 3D 和原实验名都直接命中关节实验',()=>{
  for(const q of ['整机 3D','玄盾','xuandun','三维关节实验','整机关节实验']){
    assert.equal(match(q)?.href,'xuandun.html',q);
  }
});

test('动作室按片段名直达，格斗系列合并到一个入口，章节索引未到时也可搜',()=>{
  const fight=clips.filter(c=>c.series==='fight');
  assert.equal(fight.length,12);
  for(const data of [catalogIndex(entries),index]){
    for(const word of ['动作室','格斗','双机对练']){
      assert.equal(findGroups(data,word)[0].match.href,'motions.html');
    }
    const results=findGroups(data,'格斗').filter(g=>g.href==='motions.html');
    assert.equal(results.length,1);
    assert.deepEqual(hits(results[0]),['motions.html',...fight.map(c=>'motions.html?clip='+c.id)]);
    for(const {title,id} of v5){
      assert.equal(findGroups(data,title)[0]?.match.href,'motions.html?clip='+id,title);
      if(/^[A-Z]\d{2}$/.test(id)){
        assert.equal(findGroups(data,id.toLowerCase())[0]?.match.href,'motions.html?clip='+id,id);
      }
    }
  }
  for(const [term,id] of [['蛮牛冲撞','show-shoulder'],['连续冲撞','show-charge'],['勾拳','show-body'],['回旋踢','show-spin']]){
    assert.equal(match(term).href,'motions.html?clip='+id);
  }
});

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

test('从搜索进入 SuperMimic 地图、课程与策略比较',()=>{
  assert.equal(match('动作跟踪实验').href,'replay.html?clip=L01&mode=lab');
  assert.equal(match('小策略实验').href,'replay.html?clip=L01&mode=lab');
  assert.equal(match('SuperMimic 学习地图').href,'./#home');
  assert.equal(match('B93 策略对比').href,'replay.html');
  for(const term of ['选择框架','SuperMimic 策略对比','训练框架','权重对比'])assert.equal(match(term).href,'replay.html',term);
  assert.equal(match('控制延迟与跟踪误差').href,'./#delay-lab');
  assert.equal(match('机器人基础课程').href,'./#roadmap');
  assert.ok(findGroups(index,'指纹不符').some(g=>g.match.href==='replay.html'));
  assert.ok(findGroups(index,'续训').some(g=>g.match.href==='./#sm-7'));
  for(const [title,id] of [['回报、价值与 GAE','rl'],['PPO 的两张网络','actor'],['策略梯度与裁剪','ppo'],['AMP 判别器','amp'],['世界模型的输入输出','5']]){
    assert.equal(match(title).href,'./#sm-'+id);
  }
  assert.equal(match('想象轨迹与 BPTT').href,'./#sm-6');
});
