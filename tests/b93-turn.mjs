import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {scoreTurn,turnFailure} from '../docs/b93-turn.js';
import {simulateB93} from '../docs/b93-sim.js';
import {readB93} from '../docs/b93-weights.js';
import {getSequence} from '../docs/motions/policy-source.js';
import init from '../docs/vendor/mujoco/mujoco.js';

// Analytic 400 Hz samples, with angle wrapping exactly at the branch cut.
function sequence(degrees=360){
  const radians=d=>d*Math.PI/180;
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  return Array.from({length:293*8},(_,i)=>{
    const t=i/8;
    let pitch=0,h=0;
    for(const [start,end] of [[80,106],[115,141],[150,176],[187,215]]){
      if(t<=start||t>=end)continue;
      h=.2*Math.sin((t-start)*Math.PI/(end-start));
      if(start<187)pitch=2*Math.PI*(t-start)/(end-start);
    }
    const yaw=wrap(radians(degrees*Math.max(0,Math.min(1,(t-187)/28))));
    return {left:h,right:h,other:false,pitch:wrap(pitch),yaw,up:Math.cos(pitch),x:t<215?t*.02:4.3,y:0,z:1+h};
  });
}

test('F07 accepts a full airborne revolution only after three inversions and a controlled landing',()=>{
  const samples=sequence(),r=scoreTurn(samples);
  assert.equal(r.passed,true);
  assert.equal(r.takeoff_frame,187);
  assert.equal(r.contact_frame,215);
  assert.equal(r.air_yaw_deg,360);
  assert.equal(scoreTurn(samples.slice(0,200*8),false).phase,'air');
  assert.equal(scoreTurn(samples.slice(0,216*8),false).twist_pass,true);
  for(const s of samples.slice(80*8,106*8)){s.pitch=0;s.up=1}
  assert.ok(scoreTurn(samples).reasons.includes('wrong_sequence'));
});

test('a single 2.5 ms foot or hand contact ends a turn, even between displayed frames',()=>{
  for(const part of ['left','right','other']){
    const s=sequence();
    const n=200*8+1;
    s[n][part]=part==='other'?true:0;
    const r=scoreTurn(s);
    assert.equal(r.contact_frame,n/8);
    assert.ok(r.air_yaw_deg<180);
    assert.equal(turnFailure(r),'空中未转满一周');
    assert.ok(!r.passed);
    if(part==='other')assert.ok(r.reasons.includes('nonfoot_contact'));
  }
});

test('ground rotation, reversal, overspin and a rebound cannot pass F07',()=>{
  const s=sequence(350);
  for(const row of s.slice(215*8+1))row.yaw=0;
  assert.ok(scoreTurn(s).reasons.includes('short_turn'));
  assert.ok(scoreTurn(sequence(-360)).reasons.includes('reversal'));
  assert.ok(scoreTurn(sequence(390)).reasons.includes('overspin'));
  const bounce=sequence();
  bounce[219*8].left=bounce[219*8].right=.045;
  assert.ok(scoreTurn(bounce).reasons.includes('unstable_finish'));
  const pre=sequence();
  pre[180*8].yaw=.5;
  assert.ok(scoreTurn(pre).reasons.includes('pre_rotation'));
});

test('MuJoCo F07 scoring reads contact data without changing a single simulated pose',
  {skip:!process.env.B93_VERIFIED_PT},async()=>{
    const read=name=>readFileSync(new URL('../docs/'+name,import.meta.url));
    const wasmBinary=gunzipSync(Buffer.concat(Array.from({length:6},(_,i)=>read('vendor/mujoco/core-4.2.0-'+i+'.bin'))));
    const mj=await init({wasmBinary});
    const {weights}=await readB93(Uint8Array.from(readFileSync(process.env.B93_VERIFIED_PT)).buffer);
    const seq=await getSequence('F07',undefined,read('motions/v5/F07.npz'));
    const run=id=>simulateB93(mj,read('model/xuandun_b93.xml').toString(),{weights,seq:{...seq,id}});
    const observed=run('F07'),plain=run();
    assert.deepEqual(observed.frames,plain.frames);
    assert.deepEqual(observed.rootWxyz,plain.rootWxyz);
    assert.equal(plain.turn,undefined);
    assert.equal(observed.turn.passed,false);
    assert.ok(observed.turn.reasons.includes('short_turn'));
    assert.equal(observed.stop,Math.floor(observed.turn.contact_frame)+1);
  });
