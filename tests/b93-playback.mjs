import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {clips,release} from '../docs/motions/verified-index.js';
import {previews} from '../docs/motions/verified-thumbs.js';
import {base,decodePlay,getPlayback,referenceFrames} from '../docs/motions/policy-data.js';
import {getSequence} from '../docs/motions/policy-source.js';

const data=process.env.B93_V5_DIR;
const play=(c,step=release.step)=>readFileSync(new URL('../docs/motions/'+step+'/'+c.id+'.bin',import.meta.url));
const upright=q=>1-2*(q[1]**2+q[2]**2);
const rises=['rise-front','rise-left','rise-right'];
test('V5 replay cache contains all 24,700 simulated frames, with finite poses and matched previews',async()=>{
 assert.equal(new Set(clips.map(c=>c.id)).size,71);
 assert.equal(new Set(clips.map(c=>c.series)).size,13);
 assert.equal(clips.reduce((n,c)=>n+c.count,0),24700);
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
test('the only default recording comes from the validated checkpoint',async t=>{
 assert.equal(release.step,674200);
 assert.equal(release.checkpoint,'584d63a17f75fcaba5e5f2b51b5f13dbc63ac3ba6868cb4497ba578e1ff69ee8');
 assert.deepEqual(Object.keys(previews).sort(),clips.map(c=>c.id).sort());
 const urls=[];
 t.mock.method(globalThis,'fetch',async url=>{
  urls.push(String(url));
  return new Response(readFileSync(new URL(url)));
 });
 for(const id of rises){
  const c=clips.find(c=>c.id===id);
  await getPlayback(c);
  assert.deepEqual(urls.splice(0),[new URL('../docs/motions/674200/'+id+'.bin?v='+c.checksum.slice(0,12),import.meta.url).href]);
 }
});
async function checkMetrics(c,step,bytes){
  const seq=await getSequence(c,undefined,bytes);
  const target=referenceFrames(seq),{frames,rootWxyz}=await decodePlay(c,play(c,step));
  assert.deepEqual(frames[0],target[0],c.id+' initial pose');
  let error=0,dist=0,stop=null,reason='';
  for(const [i,f] of frames.entries()){
   for(let j=0;j<31;j++)error+=(f[j]-target[i][j])**2;
   for(let j=31;j<34;j++)dist+=((f[j]-target[i][j])/1000)**2;
   const high=Math.abs(f[33]-target[i][33])>250;
   const tilt=Math.abs(upright(rootWxyz[i])-upright(seq.root_quat_w[i]))>.8;
   if(stop===null&&(high||tilt)){
    stop=i;reason=high&&tilt?'高度、倾斜':high?'高度':'倾斜';
   }
  }
  if(c.id==='F07'){
    assert.equal(c.turn.passed,false);
    assert.ok(c.turn.reasons.includes('short_turn'));
    assert.ok(c.turn.air_yaw_deg>3 && c.turn.air_yaw_deg<4);
    assert.equal(Math.ceil(c.turn.contact_frame),212);
    if(stop==null||stop>212){stop=212;reason='空中未转满一周'}
  }
  assert.equal(stop,c.stop,c.id);
  assert.equal(reason,c.reason,c.id);
  assert.ok(Math.abs(Math.sqrt(error/(frames.length*31))-c.jointRMSE)<.00006,c.id);
  assert.ok(Math.abs(Math.sqrt(dist/frames.length)-c.rootRMSE)<.000006,c.id);
  return {frames,rootWxyz};
}
test('Check all displayed error metrics and first deviation markers against the original V5 motions',{skip:!data},async()=>{
 for(const c of clips)await checkMetrics(c,release.step,readFileSync(join(data,c.id+'.npz')));
});
for(const id of rises)test('Verified CPU Play ends upright and settled for half a second: '+id,async()=>{
 const c=clips.find(c=>c.id===id);
 const bytes=readFileSync(new URL('../docs/motions/v5/'+id+'.npz',import.meta.url));
 const {frames,rootWxyz}=await checkMetrics(c,release.step,bytes);
 assert.equal(c.stop,null);
 const start=frames.length-1-release.fps/2;
 // A replay regression check: floor-level start, standing root and under
 // 30 mm of translation in the closing half-second. No contact data in qpos.
 assert.ok(base[2]+frames[0][33]<500);
 for(let i=start;i<frames.length;i++){
  const f=frames[i];
  assert.ok(base[2]+f[33]>1000,'standing height at frame '+i);
  assert.ok(upright(rootWxyz[i])>Math.cos(5*Math.PI/180),'upright at frame '+i);
  assert.ok(Math.hypot(...[31,32,33].map(k=>f[k]-frames[start][k]))<30,'settled at frame '+i);
 }
});
