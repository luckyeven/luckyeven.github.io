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
 const q=Array(29).fill(0);q[1]=.14;q[9]=92*RAD;q[25]=.1;
 const {pose,clipped,index}=transfer(joints,q,9);
 assert.equal(index,3);assert.equal(pose[6],-.14);assert.equal(pose[19],-.1);
 assert.equal(clipped,1);assert.equal(pose[3],joints[3].upper);assert.equal(q[9],92*RAD);
 assert.deepEqual(pose.slice(-2),[0,0]);
});
