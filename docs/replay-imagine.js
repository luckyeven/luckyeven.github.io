// Tiny differentiable dynamics lab. All angles below use radians. A logged
// transition uses the actual clamped PD target, not a pose from the goal file.
import {templatePolicy} from './replay-engine.js?v=3';
const rad=Math.PI/180;
const bound=(x,a,b)=>Math.max(a,Math.min(b,x));
const width=8;
function fit(q,u,limit){
 // Regularized least squares, per axis. Columns are last displacement and target error.
 let a=.0001,b=0,c=.0001,h=0,k=0;
 for(let t=1;t<limit-1;t++){
  const x=q[t]-q[t-1],z=u[t]-q[t],y=q[t+1]-q[t];
  a+=x*x;b+=x*z;c+=z*z;h+=x*y;k+=z*y;
 }
 const det=a*c-b*b;
 return [(h*c-k*b)/det,(a*k-b*h)/det];
}
export function unroll({q,r,delta,lo,hi,alpha,beta},start,w,horizon=width){
 // q' = q + v', v' = alpha*v + beta*(target-q).
 let x=q[start],v=x-q[start-1],loss=0;
 const tape=[];
 for(let t=start;t<start+horizon;t++){
  const e=r[t]-x, d=delta[t], u=r[t]+w[0]*e+w[1]*d;
  const target=bound(u,lo,hi);
  v=alpha*v+beta*(target-x);x+=v;
  const residual=x-r[t+1];
  loss+=.5*residual*residual;
  tape.push([e,d,residual,u===target]);
 }
 let gx=0,gv=0,g0=0,g1=0;
 for(let t=tape.length-1;t>=0;t--){
  const [e,d,residual,free]=tape[t];
  gx+=residual;gv+=gx;
  const gu=free?beta*gv:0;
  g0+=gu*e;g1+=gu*d;
  gx-=beta*gv+gu*w[0];gv*=alpha;
 }
 return {loss,gradient:[g0,g1]};
}
export function imagine(clip,log,joints,epochs=20){
 if(clip.fps!==50||!log.targets||log.frames.length!==clip.frames.length||log.targets.length!==log.frames.length-1)
  throw Error('请先用 50 Hz 动作采集逐控制步的 PD 日志。');
 const n=clip.frames.length,split=Math.floor(n*.8),names=joints.map(j=>j.name);
 if(n-split<width+2||![20,80].includes(epochs))throw Error('需要更长的片段或有效轮数。');
 const policy=templatePolicy(names),W=names.map(()=>Array(62).fill(0));
 let one=0,num=0,before=0,after=0,steps=0;
 for(const [j,{lower:lo,upper:hi}] of joints.entries()){
  const q=log.frames.map(row=>row[j]*rad),u=log.targets.map(row=>row[j]),r=clip.frames.map(row=>row[j]*rad);
  const delta=r.map((x,i)=>(r[Math.min(i+1,n-1)]-r[Math.max(0,i-1)])/(i===0||i===n-1?1:2));
  const [alpha,beta]=fit(q,u,split);
  const model={q,r,delta,lo,hi,alpha,beta},w=[0,0];
  // Do not let a training transition or velocity stencil see the held-out suffix.
  for(let ep=0;ep<epochs;ep++){
   let a=0,b=0,count=0;
   for(let start=1;start+width<split;start+=width){
    const {gradient:[g0,g1]}=unroll(model,start,w);
    a+=g0;b+=g1;count+=width;
   }
   const step=.018/Math.sqrt(1+ep/12);
   for(let i=0;i<2;i++){
    const g=(i?b:a)/count+1e-5*w[i];
    w[i]=bound(w[i]-step*g/(Math.abs(g)+.00005),i?-.75:-.25,i?1.5:.35);
   }
  }
  for(let t=split+1;t<n-1;t++){
   const predicted=q[t]+alpha*(q[t]-q[t-1])+beta*(u[t]-q[t]);
   one+=(predicted-q[t+1])**2;num++;
  }
  for(let t=split+1;t+width<n;t+=width){
   before+=2*unroll(model,t,[0,0]).loss;after+=2*unroll(model,t,w).loss;steps+=width;
  }
  W[j][j]=w[0];W[j][j+31]=w[1]*.02;
 }
 Object.assign(policy,{name:'8 步想象 · '+epochs+' 轮',observations:['q_error','ref_dq'],residual:true});
 policy.layers[0].weight=W;
 return {policy,oneStep:Math.sqrt(one/num)/rad,initial:Math.sqrt(before/steps)/rad,final:Math.sqrt(after/steps)/rad};
}
