// SI units in Play, degrees and millimetres in the existing B93 viewer.
import {clips,release} from './verified-index.js?v=492900';
export {release as playRelease};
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
  // Only smooth the tracking camera. No pose correction, contact locking or reset on deviation.
  const look=target.map((_,i)=>{
    const window=target.slice(Math.max(0,i-4),i+5);
    return [0,1,2].map(j=>window.reduce((s,r)=>s+r[j],0)/window.length);
  });
  return {frames,rootWxyz,look};
}
export async function getPlayback(c,signal,step=release.step){
  const url=new URL('./'+step+'/'+c.id+'.bin?v='+c.checksum.slice(0,12),import.meta.url);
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
export function openPolicyLibrary(){
  const mesh=openLibrary(),jobs=new Map();
  const data={joints:release.joints,base,clips:clips.map(c=>{
    const period=(c.count-1)/release.fps;
    const events=[{frame:0,label:'Windows Play · '+release.step}];
    if(c.stop!=null)events.push({frame:c.stop,label:c.reason+'超限 · 第 '+c.stop+' 帧'});
    return {...c,fps:release.fps,seconds:period,period,group:c.series,events,flights:[],
      angle:['fight','walk','run','locomotion'].includes(c.series)?-65:-32,travel:true,height:1.89,reach:.94};
  })};
  // Reuse the robot hull index for shadows, without fetching any studio animation.
  const ready=mesh.ready.then(()=>{
    data.hulls=mesh.data.hulls;
    for(const c of data.clips)c.glyph=mesh.data.clips.find(m=>m.id===c.id)?.glyph;
  });
  async function load(c,{foreground=false}={}){
    if(foreground)for(const [key,old] of jobs)if(key!==c.id){old.ctrl.abort();jobs.delete(key)}
    if(c.frames)return;
    if(jobs.has(c.id))return jobs.get(c.id).task;
    const ctrl=new AbortController();
    const task=getPlayback(c,ctrl.signal).then(r=>{
      if(!ctrl.signal.aborted)Object.assign(c,r);
    }).finally(()=>{if(jobs.get(c.id)?.ctrl===ctrl)jobs.delete(c.id)});
    jobs.set(c.id,{ctrl,task});
    return task;
  }
  return {data,ready,load};
}
