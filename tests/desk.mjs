import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {notesKey,notes,saveNotes,snapshot,decode,merge} from '../docs/desk-store.js';
import {concepts,prerequisites,lexicon,topicOf} from '../docs/desk-content.js';
import {activityKey,readKey,quizKey,record,storeAnswer} from '../docs/study-path.js';
import {faults,L} from '../docs/compare-model.js';

function memory(){
  const data=new Map();
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
}
const note=(id,time=10,body='对照加倍负载')=>({
  id,time,body,kind:'formula',page:'derive.html',section:'pd',pos:2,
  title:'关节动力学',heading:'单轴 PD',quote:'J\\ddot q'
});
const date='2026-12-22T12:30:00.000Z';

test('备份 · 仅携带已读、练习、阶段、自测和批注，保留原始公式与仓库链接',()=>{
  const s=memory();
  s.setItem('unrelated','不应导出');
  s.setItem(readKey,JSON.stringify({'course:dynamics':date,'repo:org/project':date,invalid:date}));
  record(s,'dynamics',true);record(s,'stage:dynamics',true);storeAnswer(s,'gear',2);
  const n={...note('repo-1'),kind:'passage',page:'read.html?repo=org%2Fproject'};
  saveNotes(s,[n,{...note('pd-1'),extra:'不应导出'}]);
  const raw=JSON.stringify(snapshot(s));
  assert.ok(!raw.includes('不应导出'));
  const pack=decode(raw);
  assert.deepEqual(pack.notes,[n,note('pd-1')]);
  assert.deepEqual(pack.read,{'course:dynamics':date,'repo:org/project':date});
  assert.deepEqual(pack.lessons,['dynamics']);assert.equal(pack.checks.dynamics,true);
  assert.deepEqual(pack.quiz,{gear:2});
  const target=memory();merge(target,pack);assert.deepEqual(snapshot(target),pack);
});

test('旧备份 · 忽略下架课程的练习勾选，保留批注、阅读记录和其他课程进度',()=>{
  const s=memory();
  const old={...snapshot(s),lessons:['faults','acceptance'],read:{'course:faults':date},
    notes:[{...note('old'),page:'read.html?course=faults',section:'mismatch'}]};
  const expected={...old,lessons:['acceptance']};
  assert.deepEqual(decode(JSON.stringify(old)),expected);
  merge(s,old);
  assert.deepEqual(snapshot(s),expected);
  assert.throws(()=>decode(JSON.stringify({...old,lessons:['faults','unknown']})));
});

test('合并 · 已完成项目取并集，本机自测优先，同一条批注取较新版本，重复导入不增量',()=>{
  const s=memory(),other=memory();
  record(s,'dynamics',true);record(other,'bode',true);
  record(s,'stage:dynamics',true);record(other,'stage:math',true);
  storeAnswer(s,'gear',2);storeAnswer(other,'gear',1);storeAnswer(other,'angle',0);
  saveNotes(s,[note('a',3,'本机新'),note('b',1),note('c',3,'本机同一时刻')]);
  saveNotes(other,[note('a',2),note('b',2,'导入新'),note('c',3),note('d')]);
  const pack=snapshot(other);merge(s,pack);
  const merged=snapshot(s);
  assert.deepEqual(merged.quiz,{gear:2,angle:0});
  assert.deepEqual(new Set(merged.lessons),new Set(['dynamics','bode']));
  assert.ok(merged.checks.math&&merged.checks.dynamics);
  assert.deepEqual(Object.fromEntries(merged.notes.map(n=>[n.id,n.body])),
    {a:'本机新',b:'导入新',c:'本机同一时刻',d:'对照加倍负载'});
  merge(s,pack);assert.deepEqual(snapshot(s),merged);
});

test('异常输入 · 拒绝错误版本、未知课程、选项越界、坏日期、重复 ID、站外跳转和超长内容',()=>{
  const s=memory();saveNotes(s,[note('kept')]);const base=snapshot(s);
  const invalid=[{format:'other'},{read:{'course:bode':'not-a-date'}},{checks:{math:1}},
    {lessons:['unknown']},{quiz:{gear:3}},{notes:[note('a'),note('a')]},
    ...[{page:'https://example.org/'},{page:'read.html?course=bode#joint'},{id:'two words'},
        {section:'../'},{kind:'unknown'},{pos:-1},{time:0},{body:'字'.repeat(2401)}]
      .map(fields=>({notes:[{...note('a'),...fields}]}))];
  for(const d of invalid)assert.throws(()=>merge(s,{...base,...d}));
  assert.throws(()=>decode('{'));assert.throws(()=>decode(JSON.stringify({...base,padding:'字'.repeat(1400000)})));
  assert.deepEqual(snapshot(s),base);
  s.setItem(notesKey,'invalid');assert.deepEqual(notes(s),[]);
});

test('写入失败 · 恢复合并前的数据及原来缺失的键',()=>{
  const s=memory();saveNotes(s,[note('keep')]);s.setItem(activityKey,'{"lessons":["dynamics"]}');
  const before=new Map(s.data),write=s.setItem;
  s.setItem=(k,v)=>{if(k===quizKey)throw Error('quota');write(k,v)};
  assert.throws(()=>merge(s,{...snapshot(memory()),notes:[note('other')]}),/quota/);
  assert.deepEqual(s.data,before);
});

const source=name=>readFileSync(new URL('../docs/'+name,import.meta.url),'utf8');
test('推导 · 前置关系没有环，每个主题都能找到唯一的原文和对应公式',()=>{
  const html=source('derive.html');
  assert.deepEqual(Object.keys(prerequisites).sort(),Object.keys(concepts).sort());
  function visit(id,parents=[]){
    assert.ok(Object.hasOwn(concepts,id),id);
    assert.ok(!parents.includes(id),[...parents,id].join(' → '));
    for(const p of prerequisites[id])visit(p,[...parents,id]);
  }
  for(const id of Object.keys(concepts)){
    visit(id);
    const sections=html.split('<section id="'+id+'">');
    assert.equal(sections.length,2,id);
    assert.match(sections[1].split('</section>')[0],/class="eq"/,id);
  }
});

test('中英术语与工程应用 · 链接指向已收录章节或有效的对照实验',()=>{
  const {courses}=JSON.parse(source('search-index.json'));
  assert.equal(new Set(lexicon.map(([zh])=>zh)).size,lexicon.length);
  for(const row of [...lexicon,...Object.values(concepts)]){
    assert.equal(row.length,4);assert.ok(row.every(v=>v.trim()));
    const href=row[3];if(Object.hasOwn(concepts,href))continue;
    const url=new URL(href,'https://example.org/');
    assert.equal(url.origin,'https://example.org');
    const id=url.hash.slice(1);
    if(url.pathname==='/read.html'){
      const course=url.searchParams.get('course');
      assert.ok(courses[course]?.[1].some(([key])=>key===id),href);
    }else if(url.pathname==='/derive.html'){
      assert.ok(source('derive.html').includes('<section id="'+id+'">'),href);
    }else{
      assert.equal(url.pathname,'/compare.html');assert.ok(source('compare.html'));
      assert.ok(Object.hasOwn(faults,url.searchParams.get('fault')),href);
      const t=Number(url.searchParams.get('frame'));
      assert.ok(Number.isInteger(t)&&t>=0&&t<L,href);
    }
  }
});

test('公式识别 · 推导原章节优先，策略梯度不触发关节动力学前置知识',()=>{
  const topic=(tex,course,id)=>topicOf({dataset:{tex},closest:q=>q==='section[id]'?{id}:!!id},course);
  assert.equal(topic('K_p=J\\omega_n^2','book-feedback'),'pd');
  assert.equal(topic('M_p(\\zeta)','book-feedback'),'response');
  assert.equal(topic('N^2 J_m','motor-sizing'),'gear');
  assert.equal(topic('s^2 + K_p','', 'roots'),'roots');
  assert.equal(topic('\\nabla J(\\theta)','book-rl'),'');
});
