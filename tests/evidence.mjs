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

test('第三轮 326 篇的原文定位、公式和内联符号保持可读',async()=>{
  const katex=(await import('../docs/vendor/katex/katex.min.js')).default;
  const ids=reviewIds.filter(id=>reviewFor(id).batch==='r3');
  assert.equal(ids.length,326);
  const loaded=new Map();
  for(const id of ids){
    const {file,titleZh}=papers[id];
    if(!loaded.has(file))loaded.set(file,read(file));
    const lesson=loaded.get(file).find(p=>p.id===id);
    assert.equal(lesson.titleZh,titleZh,id);
    const {level,label,sources}=reviewFor(id);
    assert.equal(level,'partial',id);
    assert.ok(label.trim()&&sources.length===1,id);
    assert.ok(sources[0].url.includes(id),id);
    assert.ok((lesson.evidence||lesson.intro).trim().length>40,id);
    for(const eq of lesson.equations||[]){
      assert.ok(eq.steps.length>=2,id);
      for(const tex of [eq.tex,...eq.symbols.map(([symbol])=>symbol)]){
        assert.doesNotThrow(()=>katex.renderToString(tex,{throwOnError:true,strict:'ignore'}),id+' '+tex);
      }
    }
  }
});

test('专项推导和对照试验不被通用示例遮盖',async()=>{
  const gait=JSON.parse(readFileSync(new URL('../docs/gait-papers.json',import.meta.url),'utf8'));
  const paper=id=>read(papers[id].file).find(p=>p.id===id);
  const {paperDemo}=await import('../docs/paper-labs.js');
  const trail=paper('2611.40277');
  assert.ok(trail.equations[0].tex.includes('\\log'));
  assert.notEqual(paperDemo(trail.id,trail.demo),'amp');
  for(const id of ['2410.11799','2511.14625','2611.08857','2611.40277','2512.13304',
      '2510.14947','2411.14386','2405.11803','2510.12346','2410.08212','2403.05868','2409.16611']){
    assert.ok(!gait[id].useTopicEquation&&paper(id).equations.length,id);
  }
  assert.ok(paper('2508.21043').equations[0].example.includes('0.751'));
  assert.ok(paper('2511.11218').evidence.includes('11.1'));
  assert.ok(reviewFor('2511.11218').sources[0].url.endsWith('v4'));
  for(const id of ['2410.07849','2512.09431'])assert.ok(paper(id).equations[0].tex.includes('x_{k+1}-x_{k+1}'));
});
