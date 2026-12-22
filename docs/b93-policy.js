// Browser port of luckyeven/supermimic scripts/b93_play_policy.py at d7666ed.
// The motion encoder and decoder are evaluated as data, never executable code.
const networks=[
  ['encoders.motion.',[710,512,256,128,32]],
  ['decoder.',[135,512,256,128,31]]
];
const f32=Math.fround;

export function validateActor(weights){
  function requireTensor(name,n){
    const t=weights?.[name];
    if(!(t instanceof Float32Array)||t.length!==n)
      throw Error('权重缺少 '+name+' 或维数不符，期望 '+n+' 个 float32 数值');
    const std=name.endsWith('._std');
    for(let i=0;i<n;i++){
      if(!Number.isFinite(t[i]))throw Error('权重 '+name+' 含 NaN 或无穷值');
      if(std&&t[i]<0)throw Error('归一化标准差不能为负');
    }
  }
  for(const [prefix,n] of [['goal_normalizers.motion',710],['obs_normalizer',103]]){
    requireTensor(prefix+'._mean',n);
    requireTensor(prefix+'._std',n);
  }
  for(const [prefix,sizes] of networks){
    for(let i=0;i<4;i++){
      const n=sizes[i+1],key=prefix+3*i;
      requireTensor(key+'.weight',n*sizes[i]);
      requireTensor(key+'.bias',n);
      if(i<3){
        requireTensor(prefix+(3*i+1)+'.weight',n);
        requireTensor(prefix+(3*i+1)+'.bias',n);
      }
    }
  }
  return true;
}

// GELU(x)=x·Phi(x). Integrate the Gaussian via its convergent expansion,
// rather than using GELU's optional tanh approximation.
function gelu(x){
  if(!Number.isFinite(x))throw Error('策略中间值越界，请核对权重和归一化数据');
  if(x>=8)return x;
  if(x<=-8)return 0;
  const xx=x*x;
  let term=x,sum=x;
  for(let n=3;n<=221;n+=2){
    term*=xx/n;sum+=term;
    if(Math.abs(term)<=1e-15*Math.abs(sum))break;
  }
  return x*(.5+sum*.3989422804014327*Math.exp(-.5*xx));
}
function network(w,[prefix,sizes]){
  const layers=[0,3,6,9].map((i,j)=>({
    n:sizes[j],y:new Float32Array(sizes[j+1]),
    w:w[prefix+i+'.weight'],b:w[prefix+i+'.bias'],
    gain:w[prefix+(i+1)+'.weight'],shift:w[prefix+(i+1)+'.bias']
  }));
  return input=>{
    let x=input;
    for(let j=0;j<4;j++){
      const {w,b,n,y,gain,shift}=layers[j];
      let p=0,mean=0;
      for(let i=0;i<y.length;i++){
        let s0=0,s1=0,s2=0,s3=0,k=0;
        for(;k+3<n;k+=4,p+=4){
          s0+=w[p]*x[k];s1+=w[p+1]*x[k+1];
          s2+=w[p+2]*x[k+2];s3+=w[p+3]*x[k+3];
        }
        for(;k<n;k++,p++)s0+=w[p]*x[k];
        y[i]=s0+s1+s2+s3+b[i];mean+=y[i];
      }
      if(j<3){
        mean/=y.length;
        let variance=0;
        for(let i=0;i<y.length;i++)variance+=(y[i]-mean)**2;
        const inv=1/Math.sqrt(variance/y.length+1e-5);
        for(let i=0;i<y.length;i++)y[i]=gelu((y[i]-mean)*inv*gain[i]+shift[i]);
      }
      x=y;
    }
    return x;
  };
}
export function matrix(q,k=0){
  const w=q[k],x=q[k+1],y=q[k+2],z=q[k+3];
  return [w*w+x*x-y*y-z*z,2*(x*y-w*z),2*(x*z+w*y),
    2*(x*y+w*z),w*w-x*x+y*y-z*z,2*(y*z-w*x),
    2*(x*z-w*y),2*(y*z+w*x),w*w-x*x-y*y+z*z];
}
// R maps body to world. Multiply its transpose by a column vector.
export function local(R,a,b,c){
  return [a*R[0]+b*R[3]+c*R[6],a*R[1]+b*R[4]+c*R[7],a*R[2]+b*R[5]+c*R[8]];
}
function normalizer(w,key){
  const mean=w[key+'._mean'],den=w[key+'._std'].map(v=>v+f32(.01));
  return x=>{
    for(let i=0;i<x.length;i++)x[i]=f32(x[i]-mean[i])/den[i];
    return x;
  };
}
export function compileB93(weights){
  validateActor(weights);
  const encode=network(weights,networks[0]),decode=network(weights,networks[1]);
  const normGoal=normalizer(weights,'goal_normalizers.motion');
  const normState=normalizer(weights,'obs_normalizer');
  const goal=new Float32Array(710),state=new Float32Array(103),input=new Float32Array(135);
  return function infer(q,v,seq,t,prev){
    const R=matrix(q,3);
    state[0]=q[2];state[1]=-R[6];state[2]=-R[7];state[3]=-R[8];
    state.set(local(R,v[0],v[1],v[2]),4);
    for(let i=0;i<3;i++)state[7+i]=v[3+i];
    for(let i=0;i<31;i++){
      state[10+i]=q[7+i];state[41+i]=v[6+i];state[72+i]=prev[i];
    }
    // Ten future samples. Concatenation order matches NumPy's C-order ravel:
    // all joint rows, then all positions, then the first 2 columns of each R.
    for(let j=0;j<10;j++){
      const i=Math.min(t+1+j*5,seq.joint_pos.length-1),pos=seq.root_pos_w[i];
      goal.set(seq.joint_pos[i],62*j);goal.set(seq.joint_vel[i],62*j+31);
      goal.set(local(R,pos[0]-q[0],pos[1]-q[1],pos[2]-q[2]),620+j*3);
      const A=matrix(seq.root_quat_w[i]);
      for(let r=0;r<3;r++)for(let c=0;c<2;c++)
        goal[650+j*6+2*r+c]=R[r]*A[c]+R[r+3]*A[c+3]+R[r+6]*A[c+6];
    }
    const z=encode(normGoal(goal));
    for(let i=0;i<32;i++)input[i]=Math.tanh(z[i]);
    input.set(normState(state),32);
    const out=decode(input);
    if(!out.every(Number.isFinite))throw Error('策略动作出现非有限值，已停止仿真');
    return out.slice();
  };
}

export function runB93({weights,seq,signal,onProgress}){
  return new Promise((resolve,reject)=>{
    signal?.throwIfAborted?.();
    if(!globalThis.Worker||!globalThis.WebAssembly)throw Error('当前环境不支持网页仿真');
    const worker=new Worker(new URL('./b93-sim.js?v=1',import.meta.url),{type:'module'});
    function finish(cb,value){
      signal?.removeEventListener('abort',cancel);
      worker.terminate();cb(value);
    }
    const cancel=()=>finish(reject,new DOMException('已取消仿真','AbortError'));
    if(signal?.aborted)return cancel();
    signal?.addEventListener('abort',cancel,{once:true});
    worker.onerror=()=>finish(reject,Error('B93 仿真模块加载失败，请刷新后重试'));
    worker.onmessageerror=()=>finish(reject,Error('无法读取 B93 仿真结果'));
    worker.onmessage=({data})=>{
      if(data.result)finish(resolve,data.result);
      else if(data.error)finish(reject,Error(data.error));
      else onProgress?.(data.progress);
    };
    try{worker.postMessage({seq,weights})}catch(e){finish(reject,e)}
  });
}
