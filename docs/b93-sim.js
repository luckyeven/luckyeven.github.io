// B93 CPU Play. Called in an isolated module worker or synchronously by the tests.
import {wasm} from './replay-runtime.js?v=2';
import {turnSampler,scoreTurn,turnFailure} from './b93-turn.js?v=674200';
import {compileB93,local,matrix} from './b93-policy.js?v=674200';
import {axes,robotHash,solverIterations,lsIterations} from './b93-play-control.js?v=674200';

const deg=180/Math.PI,base=[30,0,1055],dt=.02,substeps=8;
function rpy([w,x,y,z]){
  return [Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y)),
    Math.asin(Math.max(-1,Math.min(1,2*(w*y-z*x)))),
    Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))].map(x=>x*deg);
}
function validateSequence(seq){
  const n=seq?.joint_pos?.length;
  if(!Number.isInteger(n)||n<2||n>6000||(seq.fps!=null&&seq.fps!==50))
    throw Error('请选择采样率为 50 Hz 的参考动作');
  if(seq.joint_names&&(seq.joint_names.length!==31||axes.some(([name],i)=>seq.joint_names[i]!==name)))
    throw Error('动作中的关节顺序与教学机器人不一致');
  const fields={joint_pos:31,joint_vel:31,root_pos_w:3,root_quat_w:4,root_lin_vel_w:3,root_ang_vel_w:3};
  for(const [name,width] of Object.entries(fields)){
    const rows=seq[name];
    if(rows?.length!==n)throw Error('动作 '+name+' 帧数不一致');
    for(const row of rows){
      if(row?.length!==width||!row.every(Number.isFinite))throw Error('动作 '+name+' 数据无效');
      if(name==='root_quat_w'&&Math.abs(Math.hypot(...row)-1)>.001)throw Error('根姿态四元数无效');
    }
  }
}
function configure(mj,m){
  if(m.nu!==31||m.nq!==38||m.nv!==37||m.ngeom!==42||m.opt.timestep*substeps!==dt)
    throw Error('模型的关节数量、碰撞体数量或仿真步长不匹配');
  m.opt.iterations=solverIterations;
  m.opt.ls_iterations=lsIterations;
  for(const [i,[name,,,effort,kp,kd]] of axes.entries()){
    if(mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT.value,name)!==i+1||
       mj.mj_name2id(m,mj.mjtObj.mjOBJ_ACTUATOR.value,name)!==i||
       m.actuator_trnid[2*i]!==i+1||m.actuator_gear[6*i]!==1)
      throw Error('关节和电机的对应顺序不匹配');
    // Implicit position actuators. Targets are radians, limits are Nm.
    m.actuator_ctrllimited[i]=0;
    m.actuator_forcelimited[i]=1;
    m.actuator_forcerange.set([-effort,effort],i*2);
    m.actuator_gainprm[10*i]=kp;
    m.actuator_biastype[i]=mj.mjtBias.mjBIAS_AFFINE.value;
    m.actuator_biasprm.set([0,-kp,-kd],i*10);
  }
  for(const name of ['L_FOOT_c0','L_FOOT_c1','R_FOOT_c0','R_FOOT_c1']){
    const i=mj.mj_name2id(m,mj.mjtObj.mjOBJ_GEOM.value,name);
    if(i<0)throw Error('教学机器人模型缺少足底碰撞体');
    m.geom_priority[i]=1;
  }
}
function rollout(mj,m,d,infer,seq,progress){
  const frames=[],rootWxyz=[],n=seq.joint_pos.length;
  const observe=seq.id==='F07'?turnSampler(mj,m):null,samples=[];
  let turn;
  let prev=new Float32Array(31),err=0,rootErr=0,saturated=0,firstAction,stop=null,reason='';
  function record(t){
    const q=d.qpos,rot=Array.from(q.subarray(3,7)),joints=Array.from(q.subarray(7),v=>v*deg);
    const ref=seq.root_pos_w[t],r=seq.root_quat_w[t];
    if(stop===null){
      const height=Math.abs(q[2]-ref[2])>.25;
      const tilt=Math.abs(2*(q[4]**2+q[5]**2-r[1]**2-r[2]**2))>.8;
      if(height||tilt){
        stop=t;
        reason=height&&tilt?'高度、倾斜':height?'高度':'倾斜';
      }
    }
    for(let i=0;i<31;i++)err+=(q[7+i]-seq.joint_pos[t][i])**2;
    for(let i=0;i<3;i++)rootErr+=(q[i]-ref[i])**2;
    frames.push([...joints,...base.map((b,i)=>q[i]*1000-b),...rpy(rot)]);
    rootWxyz.push(rot);
    if(t%12===0||t===n-1)progress(.3+.7*t/(n-1));
  }
  mj.mj_resetData(m,d);
  d.qpos.set([...seq.root_pos_w[0],...seq.root_quat_w[0],...seq.joint_pos[0]]);
  const angular=local(matrix(seq.root_quat_w[0]),...seq.root_ang_vel_w[0]);
  d.qvel.set([...seq.root_lin_vel_w[0],...angular,...seq.joint_vel[0]]);
  d.ctrl.set(d.qpos.subarray(7));
  mj.mj_forward(m,d);
  record(0);
  for(let t=0;t<n-1;t++){
    const act=infer(d.qpos,d.qvel,seq,t,prev),ctrl=d.ctrl;
    if(!t)firstAction=Array.from(act);
    for(let i=0;i<31;i++)ctrl[i]=axes[i][1]+axes[i][2]*act[i];
    for(let k=0;k<substeps;k++){
      mj.mj_step(m,d);
      if(observe)samples.push(observe(d));
      const force=d.actuator_force;
      for(let i=0;i<31;i++)if(Math.abs(force[i])>=axes[i][3]-1e-8)saturated++;
    }
    if(!Number.isFinite(d.time)||Math.abs(d.time-dt*(t+1))>1e-6||
       !d.qpos.every(Number.isFinite)||!d.qvel.every(Number.isFinite))
      throw Error('第 '+(t+1)+' 帧出现无效状态或仿真重置，请检查策略');
    prev=act;
    record(t+1);
    if(observe&&(stop===null||t+2===n)){
      turn=scoreTurn(samples,t+2===n);
      if(stop===null&&((turn.phase==='landed'&&!turn.twist_pass)||(turn.phase==='finished'&&!turn.passed))){
        stop=t+1;
        reason=turnFailure(turn);
      }
    }
  }
  return {frames,rootWxyz,firstAction,stop,reason,...(turn?{turn}:{}),rmseDeg:deg*Math.sqrt(err/(31*n)),
    rootRmseM:Math.sqrt(rootErr/n),saturation:saturated/((n-1)*substeps*31)};
}
export function simulateB93(mj,xml,{weights,seq},progress=()=>{}){
  validateSequence(seq);
  const infer=compileB93(weights);
  // Inertias are explicit. Keep the original floor, collision pairs, sensors
  // and solver. Only the non-colliding decorative meshes require STL files.
  const model=xml.replace(/<asset>[\s\S]*?<\/asset>/,'').replace(/<geom type="mesh"[^>]*\/>/g,s=>{
    if(!s.includes('contype="0"')||!s.includes('conaffinity="0"'))throw Error('模型使用了网格碰撞');
    return '';
  });
  const m=mj.MjModel.from_xml_string(model);
  let d;
  try{
    configure(mj,m);
    d=new mj.MjData(m);
    return rollout(mj,m,d,infer,seq,progress);
  }finally{d?.delete();m.delete()}
}
async function modelXML(){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000);
  try{
    const res=await fetch(new URL('./model/xuandun_b93.xml',import.meta.url),{signal:ctrl.signal});
    if(!res.ok)throw Error('教学机器人模型加载失败');
    const bytes=await res.arrayBuffer();
    if(globalThis.crypto?.subtle){
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==robotHash)
        throw Error('模型与训练所用的文件不一致，请刷新后重试');
    }
    return new TextDecoder().decode(bytes);
  }finally{clearTimeout(timer)}
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=async({data})=>{
    try{
      const [{default:init},wasmBinary,xml]=await Promise.all([
        import('./vendor/mujoco/mujoco.js'),wasm(),modelXML(),
      ]);
      const mj=await init({wasmBinary});
      postMessage({result:simulateB93(mj,xml,data,progress=>postMessage({progress}))});
    }catch(e){postMessage({error:e?.message||'仿真失败，请核对动作和权重'})}
  };
}
