import test from 'node:test';
import assert from 'node:assert/strict';
import {stages,record,nextExercise,stageIndex,stageQuestions,activity,quizScore,quizKey,
  storeAnswer,answersFor,stageQuizHref} from '../docs/study-path.js';

function local(){
  const data=new Map();
  return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
}

test('阶段选择优先于上次阅读，下一项始终属于所选阶段',()=>{
  const gait=stages[5],marked=new Set();
  assert.equal(stageIndex(new URL('https://site/?stage=6#roadmap'),marked,'course:book-math'),5);
  assert.equal(stageIndex(new URL('https://site/#gait-stage'),marked),5);
  assert.equal(stageIndex(new URL('https://site/#roadmap'),marked,'course:balance'),5);
  assert.equal(nextExercise(gait,marked).id,'book-underactuated');
  for(const l of gait.lessons){
    assert.equal(nextExercise(gait,marked),l);
    marked.add(l.id);
  }
  assert.equal(nextExercise(gait,marked),undefined);
  assert.equal(stageIndex(new URL('https://site/?stage=6#roadmap'),marked,'course:balance'),5);
  assert.equal(stageIndex(new URL('https://site/?stage=0#roadmap'),marked,'course:balance'),0);
  assert.equal(stageQuizHref(6),'./?stage=6&quiz=1#roadmap');
});

test('每阶段两题，按本阶段复习，保留单独的答案状态与自评',()=>{
  const ids=new Set(),store=local();
  for(const stage of stages){
    const items=stageQuestions(stage);
    assert.deepEqual(quizScore(stage,answersFor(store)),{correct:0,attempted:0,total:2});
    for(const q of items){
      assert.ok(stage.lessons.some(l=>l.id===q.lesson));
      assert.equal(q.options.length,3);
      assert.ok(q.options[q.correct]&&q.explanation);
      assert.equal(ids.has(q.id),false);ids.add(q.id);
      assert.equal(storeAnswer(store,q.id,(q.correct+1)%3),true);
    }
    assert.deepEqual(quizScore(stage,answersFor(store)),{correct:0,attempted:2,total:2});
    for(const q of items)assert.equal(storeAnswer(store,q.id,q.correct),true);
    assert.deepEqual(quizScore(stage,answersFor(store)),{correct:2,attempted:2,total:2});
    assert.equal(activity(store).stageChecks[stage.id],false);
  }
  assert.equal(ids.size,20);
  assert.equal(activity(store).marked.size,0);
  assert.equal(record(store,'stage:math',true),true);
  assert.equal(record(store,'book-math',true),true);
  assert.equal(Object.keys(answersFor(store)).length,20);
  const s=JSON.parse(store.getItem(quizKey));s.gradient=42;s.bad=1;
  store.setItem(quizKey,JSON.stringify(s));
  assert.equal(answersFor(store).gradient,undefined);
  assert.equal(answersFor(store).bad,undefined);
  assert.throws(()=>storeAnswer(store,'gradient',-1));
  assert.equal(storeAnswer(null,'gradient',0),false);
  assert.deepEqual(answersFor(null),{});
});
