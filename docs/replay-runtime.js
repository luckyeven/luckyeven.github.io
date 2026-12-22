// Browser-only, single-thread MuJoCo. No shared memory, model upload or CDN.
import {derive,dt} from './physics-core.js?v=lab2';
import {compileActor} from './replay-engine.js?v=3';

const D=31, rad=Math.PI/180, clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const postProgress=progress=>postMessage({progress});
async function fetchLocal(path){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),90000);
  try{
    const res=await fetch(new URL(path,import.meta.url),{signal:ctrl.signal});
    if(res.ok)return await res.arrayBuffer();
    throw Error('网络请求失败 '+res.status);
  }finally{clearTimeout(timer)}
}
export async function wasm(){
  let loaded=0;
  for(const pack of ['lite','core']){
    try{
      const chunks=await Promise.all(Array.from({length:6},async(_,i)=>{
        const data=await fetchLocal('./vendor/mujoco/'+pack+'-4.2.0-'+i+'.bin');
        postProgress(Math.min(++loaded,6)*.04);
        return data;
      }));
      const payload=new Blob(chunks).stream();
      const stream=pack==='lite'?
        new (await import('./vendor/mujoco/xz-decompress.js')).XzReadableStream(payload):
        payload.pipeThrough(new DecompressionStream('gzip'));
      const data=await new Response(stream).arrayBuffer();
      if(data.byteLength!==6143410)throw Error('引擎文件长度不匹配');
      if(globalThis.crypto?.subtle){
        const hash=await crypto.subtle.digest('SHA-256',data);
        if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==
          '669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a')throw Error('引擎校验失败');
      }
      return data;
    }catch(e){
      if(pack==='core')throw Error('MuJoCo 下载或解压失败，请检查网络和浏览器版本');
    }
  }
}
function quat(r,p,y){
  const a=Math.cos(r/2),b=Math.cos(p/2),c=Math.cos(y/2),d=Math.sin(r/2),e=Math.sin(p/2),f=Math.sin(y/2);
  return [a*b*c+d*e*f,d*b*c-a*e*f,a*e*c+d*b*f,a*b*f-d*e*c];
}
function rpy([w,x,y,z]){
  return [Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y)),
    Math.asin(clamp(2*(w*y-z*x),-1,1)),Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))];
}
function local([w,x,y,z],[a,b,c]){
  const u=2*(y*c-z*b),v=2*(z*a-x*c),t=2*(x*b-y*a);
  return [a-w*u+y*t-z*v,b-w*v+z*u-x*t,c-w*t+x*v-y*u];
}
function mix(a,b,k){
  return a.map((v,i)=>v+(b[i]-v)*k);
}
function unit(q){
  const n=Math.hypot(...q);
  if(!Number.isFinite(n)||n<1e-8)throw Error('根姿态四元数无效');
  return q.map(x=>x/n);
}
function nlerpShort(a,b,k){
  if(a.reduce((s,x,i)=>s+x*b[i],0)<0)b=b.map(x=>-x);
  // Normalized linear interpolation between samples no more than 20 ms apart.
  return unit(mix(a,b,k));
}
function angular([w,x,y,z],[a,b,c,d],fps){
  // Log of conjugate(q_prev) * q_next gives base angular velocity in local axes.
  const v=[w*b-a*x-y*d+z*c,w*c-a*y-z*b+x*d,w*d-a*z-x*c+y*b];
  const h=w*a+x*b+y*c+z*d,n=Math.hypot(...v);
  const f=(h<0?-1:1)*fps*(n<1e-8?2:2*Math.atan2(n,Math.abs(h))/n);
  return v.map(v=>v*f);
}

function reference({frames,fps,rootWxyz},base){
  if(!(fps>=1&&fps<=240&&frames.length>=2&&frames.length/fps<=120&&base.length===3&&base.every(Number.isFinite)))
    throw Error('参考动作的时长或帧率无效');
  const rows=frames.map((f,i)=>{
    if(f.length!==37||!f.every(Number.isFinite))throw Error('参考动作第 '+(i+1)+' 帧格式错误');
    return {q:f.slice(0,D).map(x=>x*rad),pos:base.map((x,j)=>(x+f[D+j])/1000),
      rot:rootWxyz?unit(rootWxyz[i]):quat(...f.slice(34).map(x=>x*rad))};
  });
  const last=frames.length-1;
  for(let i=0;i<=last;i++){
    const a=rows[Math.max(0,i-1)],b=rows[Math.min(last,i+1)],rate=i===0||i===last?fps:fps/2;
    const diff=key=>b[key].map((v,k)=>(v-a[key][k])*rate);
    Object.assign(rows[i],{dq:diff('q'),vel:diff('pos'),omega:angular(a.rot,b.rot,rate)});
  }
  function at(time){
    const f=clamp(time*fps,0,last);
    if(Number.isInteger(f))return rows[f];
    const i=Math.floor(f),a=rows[i],b=rows[i+1],v={rot:nlerpShort(a.rot,b.rot,f-i)};
    for(const k of ['q','dq','pos','vel','omega'])v[k]=mix(a[k],b[k],f-i);
    return v;
  }
  return {rows,at,last,length:last/fps};
}

function rollout(mj,m,d,actor,{clip,joints,policy:p,base},progress){
  if(m.nq!==38||m.nv!==37||m.nu!==D||m.ngeom!==42||dt!==.001)throw Error('仿真模型与策略接口不匹配');
  for(const [i,name] of joints.entries()){
    if(mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT.value,name)!==i+1||
       mj.mj_name2id(m,mj.mjtObj.mjOBJ_ACTUATOR.value,name)!==i)throw Error('动作库和仿真关节顺序不一致');
  }
  const {fps}=clip,{at,rows,last,length}=reference(clip,base);
  const perm=p.joints.map(j=>joints.indexOf(j)),order=a=>perm.map(j=>a[j]);
  const start=rows[0];
  d.qpos.set([...start.pos,...start.rot,...start.q]);
  d.qvel.set([...start.vel,...start.omega,...start.dq]);
  mj.mj_forward(m,d);
  const limits=m.actuator_ctrlrange,ranges=m.jnt_range;
  let action=new Float32Array(D),saturated=0,steps=0,err=0,rootErr=0;
  const target=new Float64Array(D),frames=[],rootWxyz=[];
  const targets=clip.fps===50&&p.decimation===20?[]:null;
  function record(q){
    const i=frames.length;
    const values=Array.from(q.subarray(7),x=>x/rad),rot=unit(Array.from(q.subarray(3,7)));
    const xyz=base.map((x,j)=>1000*q[j]-x);
    err+=values.reduce((sum,x,j)=>sum+(x-clip.frames[i][j])**2,0);
    rootErr+=base.reduce((sum,_,j)=>sum+(q[j]-rows[i].pos[j])**2,0);
    frames.push([...values,...xyz,...rpy(rot).map(x=>x/rad)]);
    rootWxyz.push(rot);
    if(i%12===0||i===last)progress(.3+.7*i/last);
  }
  record(d.qpos);
  const before=new Float64Array(38);
  while(frames.length<=last){
    const t=steps*dt, q=d.qpos,v=d.qvel;
    if(steps%p.decimation===0){
      const ref=at(t),next=at(t+p.decimation*dt),phase=t/length,rot=q.subarray(3,7);
      const pos=order(q.subarray(7)),ref_q=order(ref.q);
      action=actor.infer({
        q:pos,dq:order(v.subarray(6)),q_rel:pos.map((x,i)=>x-actor.q0[i]),
        q_error:ref_q.map((x,i)=>x-pos[i]),last_action:action,
        ref_q,ref_dq:order(ref.dq),ref_q_next:order(next.q),
        base_ang_vel:v.subarray(3,6),base_lin_vel:local(rot,v.subarray(0,3)),
        projected_gravity:local(rot,[0,0,-1]),base_height:[q[2]],
        ref_base_ang_vel:ref.omega,ref_base_lin_vel:local(ref.rot,ref.vel),
        ref_root_delta:local(rot,ref.pos.map((x,i)=>x-q[i])),
        ref_gravity:local(ref.rot,[0,0,-1]),ref_height:[ref.pos[2]],
        phase:[phase],phase_sincos:[Math.sin(2*Math.PI*phase),Math.cos(2*Math.PI*phase)],
      });
      for(let i=0;i<D;i++){
        const j=perm[i],offset=(p.residual?ref_q[i]:actor.q0[i])+actor.action_scale[i]*action[i];
        target[j]=clamp(offset,ranges[2*j+2],ranges[2*j+3]);
      }
      if(targets)targets.push(Array.from(target));
    }
    const ctrl=d.ctrl;
    for(let i=0;i<D;i++){
      const j=perm[i],cmd=actor.kp[i]*(target[j]-q[j+7])-actor.kd[i]*v[j+6];
      ctrl[j]=clamp(cmd,limits[2*j],limits[2*j+1]);
      if(ctrl[j]!==cmd)saturated++;
    }
    // A 60 Hz movie does not divide 1 kHz exactly. Interpolate the *physics*
    // samples back onto the original time grid, independently of policy rate.
    const fraction=frames.length/(fps*dt)-steps;
    const sample=fraction<=1+1e-8;
    if(sample)before.set(q);
    mj.mj_step(m,d);
    steps++;
    if(!Number.isFinite(d.time+d.qpos[2])||Math.abs(d.time-steps*dt)>1e-6)
      throw Error('仿真在 '+t.toFixed(3)+' s 发散，请检查关节顺序、PD 增益和缩放');
    if(sample){
      const pose=mix(before,d.qpos,clamp(fraction,0,1));
      if(!pose.every(Number.isFinite))throw Error('关节轨迹包含无效数值');
      record(pose);
    }
  }
  return {frames,rootWxyz,targets,rmseDeg:Math.sqrt(err/(frames.length*D)),rootRmseM:Math.sqrt(rootErr/frames.length),
    saturation:saturated/(steps*D)};
}

export function simulate(mj,xml,actor,payload,progress=()=>{}){
  const spec=derive(xml,{mode:'contact',strategy:'hold',mu:.9,push:0,pulse:10});
  const m=mj.MjModel.from_xml_string(spec.xml);
  let d;
  try{
    d=new mj.MjData(m);
    return rollout(mj,m,d,actor,payload,progress);
  }finally{d?.delete();m.delete()}
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=async({data})=>{
    try{
      const actor=data.experiment?null:compileActor(data.policy,data.joints);
      const [{default:init},wasmBinary,xml]=await Promise.all([
        import('./vendor/mujoco/mujoco.js'),wasm(),fetchLocal('./model/xuandun_b93.xml'),
      ]);
      const mj=await init({wasmBinary});
      const model=new TextDecoder().decode(xml);
      if(data.experiment){
        const {experiment}=await import('./replay-experiment.js');
        const result=experiment(data.clip,data.joints,data.experiment,(policy,index)=>
          simulate(mj,model,compileActor(policy,data.joints),{...data,policy},
            value=>postProgress(.3+(.7*index+value-.3)/3)));
        postMessage({result});
      }else postMessage({result:simulate(mj,model,actor,data,postProgress)});
    }catch(e){postMessage({error:e?.message||'MuJoCo 仿真失败，请检查模型和动作配置'})}
  };
}
