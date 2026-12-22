// A declarative policy format. The page accepts data, never executable model code.
import {holdGains} from './physics-core.js?v=lab2';

const D=31, format='b93-mlp-v1';
const sizes=new Map(Object.entries({
  ref_q:D, ref_dq:D, ref_q_next:D, q:D, q_rel:D, dq:D, q_error:D,
  last_action:D, base_ang_vel:3, base_lin_vel:3, projected_gravity:3,
  ref_base_lin_vel:3, ref_base_ang_vel:3, ref_gravity:3, ref_root_delta:3,
  base_height:1, ref_height:1, phase:1, phase_sincos:2,
}));
const activations=new Map(Object.entries({
  linear:x=>x, elu:x=>x<0?Math.expm1(x):x, relu:x=>Math.max(0,x),
  tanh:Math.tanh, sigmoid:x=>1/(1+Math.exp(-x)), silu:x=>x/(1+Math.exp(-x)),
}));

// Identity mapping is a transparent PD baseline, not a learned balancing policy.
export function templatePolicy(joints){
  const gains=joints.map(holdGains);
  return {
    format, name:'参考角 PD 基线', joints:[...joints], observations:['ref_q'],
    history:1, decimation:20, mean:0, std:1, obs_clip:100,
    q0:0, action_scale:1, action_clip:10, residual:false,
    kp:gains.map(p=>p[0]), kd:gains.map(p=>p[1]),
    layers:[{weight:joints.map((_,i)=>joints.map((_,j)=>Number(i===j))),
      bias:joints.map(()=>0),activation:'linear'}],
  };
}

function check(ok,msg){if(!ok)throw Error(msg)}
function range(x,lo,hi){return Number.isFinite(x)&&x>=lo&&x<=hi}
function vector(v,n,lo,hi,key,scalar=true){
  if(scalar&&range(v,lo,hi))return;
  check(Array.isArray(v)&&v.length===n&&v.every(x=>range(x,lo,hi)),key+' 需要 '+n+' 个有效数值'+(scalar?'，或一个统一数值':''));
}

export function validatePolicy(p,joints){
  check(p?.format===format,'请选择 b93-mlp-v1 格式的练习策略 JSON');
  check(Array.isArray(joints)&&joints.length===D&&new Set(joints).size===D&&
    Array.isArray(p.joints)&&p.joints.length===D&&new Set(p.joints).size===D&&p.joints.every(n=>joints.includes(n)),
    '请按训练顺序列出教学机器人的 31 个关节名，不能缺失或重复');
  check(Array.isArray(p.observations)&&p.observations.length&&p.observations.length<=64,'缺少观测顺序 observations 或观测组过多');
  let step=0;
  for(const key of p.observations){
    check(sizes.has(key),'存在不支持的观测组，请核对导出说明');
    step+=sizes.get(key);
  }
  check(Number.isInteger(p.history)&&range(p.history,1,32),'历史帧 history 应为 1～32');
  check(Number.isInteger(p.decimation)&&range(p.decimation,5,100),'控制分频 decimation 应为 5～100 个 1 ms 子步');
  const input=step*p.history;
  check(input<=8192,'输入不能超过 8192 维');
  vector(p.mean,input,-1e8,1e8,'mean');
  vector(p.std,input,1e-10,1e8,'std');
  check(range(p.obs_clip,1e-6,1e8)&&range(p.action_clip,1e-6,1e8),'请填写有效的观测与动作限幅');
  vector(p.action_scale,D,-100,100,'action_scale');
  vector(p.q0,D,-10,10,'q0');
  vector(p.kp,D,0,5000,'kp');
  vector(p.kd,D,0,500,'kd');
  check(typeof p.residual==='boolean','请明确 residual 是否为参考角残差');
  check(Array.isArray(p.layers)&&p.layers.length&&p.layers.length<=16,'策略需要 1～16 层全连接层');
  let cols=input, total=0;
  for(const [i,layer] of p.layers.entries()){
    const tag='第 '+(i+1)+' 层 ';
    check(activations.has(layer?.activation),tag+'激活函数不支持');
    const w=layer.weight;
    check(Array.isArray(w)&&w.length&&w.length<=4096,tag+'输出维度无效');
    total+=(cols+1)*w.length;
    check(total<=3000000,'策略超过 300 万个参数，请使用较小的 Actor');
    vector(layer.bias,w.length,-1e8,1e8,tag+'偏置',false);
    for(const row of w)vector(row,cols,-1e8,1e8,tag+'权重的每一行',false);
    cols=w.length;
  }
  check(cols===D,'策略末层必须输出 31 个关节动作');
  return {input,step,total};
}

// Matrix layout matches an unbatched PyTorch Linear [out_features, in_features].
// Keep buffers local to a single rollout; no recurrence leaks across switches.
export function compileActor(p,joints){
  const {input,step}=validatePolicy(p,joints);
  const expand=(v,n)=>Array.isArray(v)?v:Array(n).fill(v);
  const mean=expand(p.mean,input),dev=expand(p.std,input);
  const layers=p.layers.map(l=>({
    w:l.weight.map(row=>Float32Array.from(row)), b:Float32Array.from(l.bias),
    fn:activations.get(l.activation), out:new Float32Array(l.bias.length),
  }));
  const history=new Float32Array(input),x=new Float32Array(input);
  let fresh=true;
  const config=Object.fromEntries(['q0','action_scale','kp','kd'].map(k=>[k,expand(p[k],D)]));
  function infer(obs){
    history.copyWithin(0,step);
    let j=input-step;
    for(const key of p.observations){
      history.set(obs[key],j);
      j+=sizes.get(key);
    }
    if(fresh){
      for(let k=0;k<input-step;k+=step)history.copyWithin(k,input-step);
      fresh=false;
    }
    for(let k=0;k<input;k++)x[k]=Math.max(-p.obs_clip,Math.min(p.obs_clip,(history[k]-mean[k])/dev[k]));
    let v=x;
    for(const {w,b,fn,out} of layers){
      for(let i=0;i<out.length;i++){
        const row=w[i];let z=b[i];
        for(let k=0;k<row.length;k++)z+=row[k]*v[k];
        out[i]=fn(z);
        check(Number.isFinite(out[i]),'推理出现非有限值，请检查归一化和权重');
      }
      v=out;
    }
    return v.map(y=>Math.max(-p.action_clip,Math.min(p.action_clip,y)));
  }
  return {...config,infer};
}

// One isolated worker per run. Aborting a switch also frees its model and WASM heap.
export function runPolicy({clip,joints,base,policy,experiment,signal,onProgress}){
  return new Promise((resolve,reject)=>{
    signal?.throwIfAborted?.();
    check(globalThis.Worker&&globalThis.WebAssembly,'此浏览器缺少 Web Worker 或 WebAssembly 支持');
    const {fps,frames,rootWxyz}=clip;
    const worker=new Worker(new URL('./replay-runtime.js?v=3',import.meta.url),{type:'module'});
    function finish(callback,value){
      signal?.removeEventListener('abort',abort);
      worker.terminate();
      callback(value);
    }
    const abort=()=>finish(reject,new DOMException('已取消仿真','AbortError'));
    if(signal?.aborted)return abort();
    signal?.addEventListener('abort',abort,{once:true});
    worker.onerror=()=>finish(reject,Error('仿真模块加载失败，请刷新页面后重试'));
    worker.onmessageerror=()=>finish(reject,Error('仿真结果传输失败'));
    worker.onmessage=({data})=>{
      if(data.error)finish(reject,Error(data.error));
      else if(data.result)finish(resolve,data.result);
      else onProgress?.(data.progress);
    };
    try{worker.postMessage({clip:{fps,frames,rootWxyz},joints,base,policy,experiment})}
    catch(e){finish(reject,e)}
  });
}
