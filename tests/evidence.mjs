import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewFor, reviewIds} from '../docs/evidence.js';

const read=file=>JSON.parse(readFileSync(new URL('../docs/lessons/'+file,import.meta.url),'utf8'));
const papers=read('index.json').papers;

test('核验记录只关联当前论文，逐项注明出处与范围',()=>{
  assert.ok(reviewIds.length>0);
  assert.equal(new Set(reviewIds).size,reviewIds.length);
  for(const id of reviewIds){
    assert.ok(Object.hasOwn(papers,id),id);
    const record=reviewFor(id);
    assert.ok(['partial','checked'].includes(record.level),id);
    assert.ok(record.label.trim()&&record.sources.length,id);
    for(const {title,url,note} of record.sources){
      const link=new URL(url);
      assert.equal(link.protocol,'https:',id);
      assert.ok(title.trim()&&note.trim(),id);
      if(link.hostname==='arxiv.org')assert.ok(link.pathname.includes(id),id);
    }
  }
});

test('全文入口与核验状态分开处理',()=>{
  assert.equal(reviewFor('__proto__'),null);
  for(const id of Object.keys(papers)){
    if(!reviewIds.includes(id))assert.equal(reviewFor(id),null,id);
  }
});

test('重点校订保留实机与仿真、归一化基线以及采集任务条件',()=>{
  function check(id,keywords){
    const evidence=read(papers[id].file).find(article=>article.id===id).evidence;
    for(const text of keywords)assert.ok(evidence.includes(text),id+' '+text);
  }
  check('2511.18509',['仿真','冲量','100 ms','22.1%']);
  check('2508.14098',['Agility-2','归一化','44%']);
  check('2511.02832',['18.5','98','19.5','46']);
  check('2510.01708',['MuJoCo','52.8 个百分点','6.4 个百分点']);
});
