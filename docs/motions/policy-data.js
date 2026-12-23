// SI units in Play, degrees and millimetres in the existing B93 viewer.
import {clips,release} from './verified-index.js?v=674200';
export const iterationLabel=release.step+' 步';
import {openLibrary} from './library.js?v=b9401';
export const base=[30,0,1055];
const degrees=180/Math.PI;
export function poseRow(pos,[w,x,y,z],joints){
  return [...Array.from(joints,v=>v*degrees),...base.map((v,k)=>1000*pos[k]-v),
    Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y))*degrees,
    Math.asin(Math.max(-1,Math.min(1,2*(w*y-z*x))))*degrees,
    Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))*degrees];
}
export function referenceFrames(seq){
  return seq.joint_pos.map((row,i)=>poseRow(seq.root_pos_w[i],seq.root_quat_w[i],row));
}
export function warningText(c){
  return /^(高度|倾斜|高度、倾斜)$/.test(c.reason) ? c.reason+'超限' : c.reason;
}
export async function decodePlay(c,packed){
  if(globalThis.crypto?.subtle){
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',packed));
    if(Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')!==c.checksum)throw Error('策略回放校验失败，请刷新重试');
  }
  const n=c.count,raw=new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(raw.length!==n*152)throw Error('策略回放帧数不匹配');
  const bytes=new Uint8Array(raw.length);
  for(let j=0;j<152;j++)for(let i=0;i<n;i++)bytes[152*i+j]=raw[n*j+i];
  const q=new Float32Array(bytes.buffer),frames=[],rootWxyz=[],target=[];
  if(!q.every(Number.isFinite))throw Error('策略回放包含无效帧');
  for(let i=0;i<n;i++){
    const p=q.subarray(i*38,i*38+38),quat=Array.from(p.subarray(3,7));
    rootWxyz.push(quat);frames.push(poseRow(p,quat,p.subarray(7)));
    target.push([1000*p[0],1000*p[1],500*p[2]+390]);
  }
  return {frames,rootWxyz,look:cameraTrack(target)};
}
// Only smooth the camera. Never adjust the simulated root or lock feet.
function cameraTrack(target){
  const look=target.map((_,i)=>{
    const window=target.slice(Math.max(0,i-4),i+5);
    return [0,1,2].map(j=>window.reduce((s,r)=>s+r[j],0)/window.length);
  });
  return look;
}
export async function getPlayback(c,signal){
  const url=new URL('./'+release.step+'/'+c.id+'.bin?v='+c.checksum.slice(0,12),import.meta.url);
  for(let i=0;i<2;i++){
    signal?.throwIfAborted();
    const job=new AbortController(),timer=setTimeout(()=>job.abort(),18000);
    const cancel=()=>job.abort();
    signal?.addEventListener('abort',cancel,{once:true});
    try{
      const r=await fetch(url,{signal:job.signal,cache:i?'reload':'default'});
      if(!r.ok)throw Error('策略回放暂时无法载入');
      return await decodePlay(c,await r.arrayBuffer());
    }catch(e){if(i||signal?.aborted)throw e}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
  }
}
export function openPolicyLibrary(studio=false){
  const mesh=openLibrary(),jobs=new Map();
  // Keep the authored split-screen sequences and recovery transitions.
  // The additional training clips have only the checked NPZ as their source.
  const authored=new Map(mesh.data.clips.map(c=>[c.id,c]));
  const data={joints:release.joints,base,clips:clips.map(c=>{
    if(studio&&authored.has(c.id))return authored.get(c.id);
    const period=(c.count-1)/release.fps;
    const events=[{frame:0,label:studio?'参考动作':iterationLabel}];
    const flights=studio?(c.referenceFlights??[]):[];
    for(const [i,[start,end]] of flights.entries()){
      const jump=flights.length===1?'':i===3?'末跳 · ':'第 '+(i+1)+' 翻 · ';
      events.push({frame:start,label:jump+'起跳'},{frame:end,label:jump+'落地'});
    }
    if(!studio&&c.stop!=null)events.push({frame:c.stop,label:warningText(c)+' · 第 '+c.stop+' 帧'});
    return {...c,fps:release.fps,seconds:period,period,group:c.series,events,
      stop:studio?null:c.stop,flights,
      angle:['fight','walk','run','locomotion','flip'].includes(c.series)?-65:-32,travel:true,height:1.89,reach:.94};
  })};
  // Reuse the robot hull index for shadows, without fetching any studio animation.
  const ready=mesh.ready.then(()=>{
    data.hulls=mesh.data.hulls;
    for(const c of data.clips)c.glyph=authored.get(c.id)?.glyph;
  });
  async function reference(c,signal){
    const {getSequence}=await import('./policy-source.js?v=674200');
    const seq=await getSequence(c,signal);
    return {frames:referenceFrames(seq),rootWxyz:seq.root_quat_w,
      look:cameraTrack(seq.root_pos_w.map(([x,y,z])=>[1000*x,1000*y,500*z+390]))};
  }
  async function load(c,{foreground=false}={}){
    if(foreground)for(const [key,old] of jobs)if(key!==c.id){old.ctrl.abort();jobs.delete(key)}
    if(studio&&authored.has(c.id))return mesh.load(c,{foreground});
    if(c.frames)return;
    if(jobs.has(c.id))return jobs.get(c.id).task;
    const ctrl=new AbortController();
    const task=(studio?reference:getPlayback)(c,ctrl.signal).then(r=>{
      if(!ctrl.signal.aborted)Object.assign(c,r);
    }).finally(()=>{if(jobs.get(c.id)?.ctrl===ctrl)jobs.delete(c.id)});
    jobs.set(c.id,{ctrl,task});
    return task;
  }
  return {data,ready,load,sfx:mesh.sfx};
}
