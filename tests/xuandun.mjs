import {chunks,decodeChunk} from '../docs/b93-buffers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {sample,poseFromFrame,RAD} from '../docs/b93-model.js';
import {jointLabel} from '../docs/b93-names.js';
import {transfer} from '../docs/b93-transfer.js';
const file=p=>readFileSync(new URL('../docs/'+p,import.meta.url));
const xml=file('model/xuandun_b93.urdf').toString('utf8');
const joints=[...xml.matchAll(/<joint name="([^"]+)"[\s\S]*?<limit lower="([^"]+)" upper="([^"]+)"/g)].map(([,name,lo,hi])=>({name,lower:+lo,upper:+hi}));
const motion=JSON.parse(file('motion.json'));
test('B93 web buffers have matching STL triangle counts and valid indices',()=>{
 const paths=[...xml.matchAll(/<mesh filename="([^"]+)"/g)].map(m=>m[1]);
 const data=Array.from({length:chunks},(_,i)=>{
   const bytes=gunzipSync(file('model/preview-'+i+'.bin'));
   return decodeChunk(Uint8Array.from(bytes).buffer);
 }).flat();
 assert.equal(paths.length,89);
 assert.equal(data.length,paths.length);
 for(const [i,path] of paths.entries()){
   assert.match(path,/^meshes\/[A-Za-z0-9_]+\.stl$/);
   const stl=file('model/'+path),{indices,vertices}=data[i];
   const nf=stl.readUInt32LE(80);
   assert.equal(indices.length,nf*3);assert.equal(stl.length,84+50*nf);
   for(let f=0;f<nf;f++){
     for(let j=0;j<9;j++){
       const a=vertices[indices[3*f+Math.floor(j/3)]*3+j%3];
       assert.ok(a===stl.readFloatLE(96+50*f+j*4));
     }
   }
 }
});
test('B93 sampled actions are finite on both sides of the animation loop and within declared scalar ranges',()=>{
 assert.equal(joints.length,31);
 assert.deepEqual(joints.map(j=>j.name),motion.joints);
 assert.equal(new Set(motion.joints.map(jointLabel)).size,31);
 for(const clip of [motion.walk,motion.run]){
   for(let i=-2;i<=201;i++){
     const row=sample(clip,i/200),{q}=poseFromFrame(row);
     assert.equal(row.length,37);assert.ok(row.every(Number.isFinite));
     assert.ok(joints.every((j,k)=>q[k]>=j.lower-1e-6&&q[k]<=j.upper+1e-6));
   }
   assert.deepEqual(sample(clip,1),sample(clip,0));
 }
});
test('B93 preview follows the educational coordinates, keeps neck neutral and does not change the source trace',()=>{
 const q=Array(29).fill(0);q[1]=.14;q[9]=140*RAD;q[25]=.1;
 const {pose,clipped,index}=transfer(joints,q,9);
 assert.equal(index,3);assert.equal(pose[6],-.14);assert.equal(pose[19],-.1);
 assert.equal(clipped,1);assert.equal(pose[3],joints[3].upper);assert.equal(q[9],140*RAD);
 assert.deepEqual(pose.slice(-2),[0,0]);
});

import {motion as embedded,xml as bundledXML,preview} from '../docs/b93-data.js';
import {createSampler} from '../docs/b93-model.js';

test('startup bundle matches both source gaits, the URDF and every preview link',()=>{
  assert.deepEqual(embedded,motion);
  assert.equal(bundledXML,xml.replaceAll('\r\n','\n'));
  const bytes=Buffer.from(preview,'base64');
  assert.deepEqual(bytes,file('model/motion.bin'));
  const light=decodeChunk(Uint8Array.from(gunzipSync(bytes)).buffer);
  const full=Array.from({length:chunks},(_,i)=>decodeChunk(
    Uint8Array.from(gunzipSync(file('model/preview-'+i+'.bin'))).buffer
  )).flat();
  assert.equal(light.length,full.length);
  function bounds({vertices}){
    const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
    for(let n=0;n<vertices.length;n++){
      const i=n%3;
      b[i]=Math.min(b[i],vertices[n]);b[i+3]=Math.max(b[i+3],vertices[n]);
    }
    return b;
  }
  light.forEach((g,i)=>{
    assert.deepEqual(bounds(g),bounds(full[i]));
    assert.ok(g.indices.every(n=>n*3<g.vertices.length));
  });
});

test('walk and run keep the original frames and join without velocity steps',()=>{
  const evaluate=createSampler(), state=poseFromFrame(), h=1e-7;
  for(const clip of [embedded.walk,embedded.run]){
    const n=clip.frames.length;
    for(let k=0;k<n;k++){
      const p=k/n, row=sample(clip,p), left=sample(clip,p-h), right=sample(clip,p+h);
      assert.strictEqual(evaluate(clip,p,state),state);
      for(let i=0;i<37;i++){
        assert.ok(Math.abs(row[i]-clip.frames[k][i])<1e-10);
        assert.ok(Math.abs((right[i]+left[i]-2*row[i])/h)<.015);
        if(i<31)assert.ok(Math.abs(row[i]*RAD-state.q[i])<1e-12);
      }
    }
  }
});

test('V4 simulation limits cover the original 50 Hz four-point recovery tracks',()=>{
  const limits={left_hip_pitch:[-134,30],right_hip_pitch:[-30,134],
    left_knee_pitch:[0,135],right_knee_pitch:[0,135],left_ankle_pitch:[-46,15],
    right_ankle_pitch:[-46,15],waist_pitch:[-8,24]};
  for(const [name,expected] of Object.entries(limits)){
    const joint=joints.find(j=>j.name===name);
    assert.deepEqual([joint.lower,joint.upper].map(v=>Math.round(v/RAD)),expected,name);
  }
  const unpack=id=>JSON.parse(gunzipSync(file('motions/data/'+id+'.bin')));
  const index=unpack('index');
  assert.deepEqual(index.joints,motion.joints);
  for(const id of ['rise-front','rise-left','rise-right']){
    const {clips:[clip]}=unpack(id),offset=id==='rise-front'?0:148;
    assert.equal(clip.fps,50);
    assert.equal(clip.frames.length,386+offset);
    assert.equal(clip.look.length,clip.frames.length);
    assert.equal(clip.events.find(e=>e.label==='四点停稳').frame,154+offset);
    assert.equal(clip.events.find(e=>e.label==='双手撑地移重心').frame,201+offset);
    for(const row of clip.frames.slice(154+offset,202+offset)){
      assert.deepEqual(row,clip.frames[154+offset]);
    }
    for(const side of ['left','right']){
      const k=index.joints.indexOf(side+'_knee_pitch');
      assert.equal(Math.max(...clip.frames.map(row=>row[k])),134);
    }
    for(const row of clip.frames){
      assert.equal(row.length,37);
      assert.ok(row.every(Number.isFinite));
      joints.forEach(({name,lower,upper},i)=>assert.ok(row[i]*RAD>=lower-1e-6&&row[i]*RAD<=upper+1e-6,name));
    }
  }
});
