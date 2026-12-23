import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ankleData,commandGate,drData,yawSample} from '../docs/asimov.js';
const read=file=>JSON.parse(readFileSync(new URL('../docs/'+file+'.json',import.meta.url)));
test('one paper, a pinned Cyclotron walkthrough, and local offline assets',()=>{
  const pid='2612.03747',repo='asimovinc/cyclotron',index=read('lessons/index');
  const papers=read('papers').filter(x=>x.id===pid);
  assert.equal(papers.length,1);
  assert.equal(papers[0].repo,repo);
  assert.equal(read('repos').filter(x=>x.repo===repo).length,1);
  const lesson=read('lessons/'+index.repos[repo].file.slice(0,-5))[0];
  assert.equal(lesson.repo,repo);assert.equal(lesson.titleZh,index.repos[repo].titleZh);
  assert.ok(lesson.code.sample.includes('Asimov1-Velocity-AMP-ParallelAnkle-v0'));
  assert.equal(lesson.files.length,8);
  for(const file of lesson.files)assert.ok(file.url.startsWith('https://github.com/'+repo+'/blob/'+lesson.sha+'/'+file.path+'#L'));
  const offline=new Map(read('offline-list').files);
  for(const name of ['asimov','asimov-ankle','asimov-time']){
    for(const ext of ['css','js'])assert.ok(offline.has(name+'.'+ext));
  }
  assert.ok(offline.has('lessons/cyclotron.json'));
});
test('waist yaw rate matches the angle derivative, even with a moving pelvis',()=>{
  for(const t of [0,.25,.5,1,1.4,2]){
    const dt=1e-5;
    const yaw=t=>{const x=yawSample(t,18,-.2);return (x.waist+x.pelvisDeg)*Math.PI/180};
    assert.ok(Math.abs((yaw(t+dt)-yaw(t-dt))/(2*dt)-yawSample(t,18,-.2).torso)<1e-8);
  }
  assert.ok(Math.abs(yawSample(.5,18,0).torso)<1e-12);
  assert.equal(yawSample(.2,0,.5).torso,.5);
});
test('standing, backward, strict boundary and disagreement of the two AMP gates',()=>{
  for(const [input,p,c] of [[[0,0,0],false,false],[[-.2,0,0],true,true],[[0,.1,0],false,false],
    [[.06,0,.06],true,false],[[0,-.06,-.06],true,false],[[.08,.06,0],false,false]]){
    const {stylePaper,styleCode}=commandGate(...input);
    assert.deepEqual([stylePaper,styleCode],[p,c]);
  }
});
test('IV-A excursion ratios differ from profile RMSE and Table III compares training seeds',()=>{
  assert.deepEqual(ankleData.roll.slice(2).map(([a,b])=>(a/b).toFixed(1)),['5.0','5.6']);
  assert.deepEqual(ankleData.rmse.slice(2),[[.055,.015],[.029,.009]]);
  assert.equal(drData.length,5);
  assert.deepEqual(drData.filter(r=>r.at(-1)).map(r=>Math.round(100*(r[5]/r[3]-1))),[10,29]);
});
