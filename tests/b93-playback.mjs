import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {clips,release} from '../docs/motions/policy-index.js';
import {previews} from '../docs/motions/policy-thumbs.js';
import {decodePlay,referenceFrames} from '../docs/motions/policy-data.js';
import {getSequence} from '../docs/motions/policy-source.js';

const data=process.env.B93_V5_DIR;
const play=c=>readFileSync(new URL('../docs/motions/'+release.step+'/'+c.id+'.bin',import.meta.url));
test('V5 author cache contains all 23,247 simulated frames, with finite poses and matched previews',async()=>{
 assert.equal(new Set(clips.map(c=>c.id)).size,64);
 assert.equal(new Set(clips.map(c=>c.series)).size,12);
 assert.equal(clips.reduce((n,c)=>n+c.count,0),23247);
 assert.equal(release.fps,50);
 for(const c of clips){
  const bytes=play(c);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),c.checksum);
  const {frames,look,rootWxyz}=await decodePlay(c,bytes);
  assert.equal(frames.length,c.count);
  assert.equal(look.length,c.count);
  assert.equal(rootWxyz.length,c.count);
  assert.ok(frames.every(f=>f.length===37&&f.every(Number.isFinite)));
  assert.ok(rootWxyz.every(q=>Math.abs(Math.hypot(...q)-1)<1e-6));
  assert.equal(Buffer.from(previews[c.id][1],'base64').length,21*38);
 }
 const bytes=play(clips[0]);bytes[27]^=1;
 await assert.rejects(decodePlay(clips[0],bytes));
});
test('Check all displayed error metrics and first deviation markers against the original V5 motions',{skip:!data},async()=>{
 for(const c of clips){
  const seq=await getSequence(c,undefined,readFileSync(join(data,c.id+'.npz')));
  const target=referenceFrames(seq),{frames,rootWxyz}=await decodePlay(c,play(c));
  let error=0,dist=0,stop=null;
  for(const [i,f] of frames.entries()){
   for(let j=0;j<31;j++)error+=(f[j]-target[i][j])**2;
   for(let j=31;j<34;j++)dist+=((f[j]-target[i][j])/1000)**2;
   const vertical=q=>1-2*(q[1]**2+q[2]**2);
   if(stop===null&&(Math.abs(f[33]-target[i][33])>250||Math.abs(vertical(rootWxyz[i])-vertical(seq.root_quat_w[i]))>.8))stop=i;
  }
  assert.equal(stop,c.stop,c.id);
  assert.ok(Math.abs(Math.sqrt(error/(frames.length*31))-c.jointRMSE)<.00006,c.id);
  assert.ok(Math.abs(Math.sqrt(dist/frames.length)-c.rootRMSE)<.000006,c.id);
 }
});
