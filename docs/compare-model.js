// No ONNX runtime at page load. Recompute the two exported Gemm + Tanh layers
// and check against recorded CPU inference on all 64 reference frames.
import packed from './compare-weights.js?v=1';
function unpack(name,count) {
  const raw=atob(packed[name]);
  if(raw.length!==4*count)throw Error('参数长度不符');
  const view=new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
  const out=Float32Array.from({length:count},(_,i)=>view.getFloat32(i*4,true));
  if(!out.every(Number.isFinite))throw Error('参数含非有限值');
  return out;
}
export const N=23,F=76,H=5,L=64;
const ref=unpack('torch',L*N),ort=unpack('ort',L*N),samples=unpack('first',L*F);
const W0=unpack('0.weight',32*380),B0=unpack('0.bias',32),W2=unpack('2.weight',N*32),B2=unpack('2.bias',N);
export const faults={
  ok:['无故障','两端使用相同的观测顺序、更新周期和解码参数。两条曲线应在容差内重合。'],
  swap:['左右膝对调','只交换相对位置的第 3、9 号关节。先核对关节名称到索引的映射，再查网络输出。'],
  history:['历史倒序','部署端把最新帧放在最前面。复位时五帧相同，推进一拍后才能看见差异。'],
  deg:['度当弧度','部署端把相对位置换成度后直接输入。0.1 rad 会变成约 5.73，网络仍按弧度理解。'],
  imu:['IMU 装反','模拟绕机身 x 轴翻转 180° 后未补偿安装角。与基准相比，角速度和重力投影的 y、z 分量符号翻转。'],
  remap:['输出对调','部署端把左膝、右膝的动作通道接反。模型输出本身正确，解码后才出现差异。'],
  scale:['动作缩放','把动作缩放从 0.25 改为 0.50 rad。即使模型输出一致，目标角偏移量也会加倍。'],
  zero:['默认角偏差','仅在目标角解码时，把左膝默认角从 0.40 改为 0.45 rad。观测仍用正确的默认角。'],
  clock:['控制周期','部署端每 40 ms 采样推理一次，期间保持旧目标。先看采样时刻，再看输入历史，低层反馈每拍仍读当前值。']
};
const base=j=>(j===3||j===9) ? .4 : 0;
const swap=j=>j===3?9:j===9?3:j;
export const joint=j=>j===3?'左膝 [3]':j===9?'右膝 [9]':'关节 ['+j+']';
export function column(i) {
  const pos=i%F;
  const field=pos<3?'角速度 '+'xyz'[pos]:pos<6?'重力 '+'xyz'[pos-3]:
    pos===75?'相位':joint((pos-6)%23)+[' 相对角',' 角速度',' 上次动作'][Math.floor((pos-6)/23)];
  return 'x['+i+'] · 槽 '+Math.floor(i/F)+' · '+field;
}
function layer(x,W,b){
  return Float32Array.from(b,(bias,j)=>{
    let s=bias;
    for(let i=0;i<x.length;i++)s+=x[i]*W[j*x.length+i];
    return Math.tanh(s);
  });
}
export function predict(x){
  if(x.length!==380||!x.every(Number.isFinite))throw Error('输入向量异常');
  return layer(layer(x,W0,B0),W2,B2);
}
function raw(t){
  const x=samples.subarray(t*F,(t+1)*F);
  return {imu:x.slice(0,6),q:Array.from(x.slice(6,29),(v,j)=>v+base(j)),
    dq:x.slice(29,52),last:x.slice(52,75),phase:x[75]};
}
const log=Array.from({length:L},(_,i)=>raw(i));
// Python's reference frame before stacking is preserved. The deployment
// branch reconstructs a separate observation from the synthetic sensor fields.
function train(t){
  const slots=Array.from({length:H},(_,s)=>Math.max(0,t-H+s+1));
  const x=new Float32Array(F*H);
  slots.forEach((n,s)=>x.set(samples.subarray(n*F,(n+1)*F),s*F));
  const action=ref.slice(t*N,(t+1)*N);
  const target=action.map((v,j)=>Math.fround(base(j))+.25*v);
  return {slots,x,action,target};
}
function deploy(t,mode){
  const period=mode==='clock'?2:1, end=t-t%period;
  const slots=Array.from({length:H},(_,s)=>Math.max(0,end-period*(mode==='history'?s:H-1-s)));
  const x=new Float32Array(F*H);
  slots.forEach((n,s)=>{
    const r=log[n],offset=F*s;
    for(let k=0;k<6;k++)x[offset+k]=(mode==='imu'&&k%3?-1:1)*r.imu[k];
    for(let j=0;j<N;j++){
      const k=mode==='swap'?swap(j):j;
      x[offset+6+j]=(r.q[k]-base(k))*(mode==='deg'?180/Math.PI:1);
    }
    x.set(r.dq,offset+29);x.set(r.last,offset+52);x[offset+75]=r.phase;
  });
  const action=predict(x),scale=mode==='scale' ? .5 : .25;
  const target=action.map((v,j)=>Math.fround(mode==='zero'&&j===3 ? .45 : base(j))+
    scale*action[mode==='remap'?swap(j):j]);
  return {slots,x,action,target};
}
export function diff(a,b,atol=1e-5,rtol=1e-4){
  if(a.length!==b.length)throw Error('长度不符');
  let first=-1,peak=0,count=0;
  for(let i=0;i<a.length;i++){
    const d=Math.abs(b[i]-a[i]);
    if(!Number.isFinite(d))throw Error('非有限值');
    if(d>atol+rtol*Math.abs(a[i])){if(first<0)first=i;count++}
    peak=Math.max(peak,d);
  }
  return {first,peak,count};
}
export const stages=[
  ['slots','帧序列','帧号'],['x','观测',''],['action','动作',''],['target','目标角','rad'],['tau','力矩','N·m']
];
export function evaluate(t,mode){
  if(!Number.isInteger(t)||t<0||t>=L||!Object.hasOwn(faults,mode))throw RangeError('无效帧或选项');
  const a=train(t),b=deploy(t,mode),r=log[t];
  for(const branch of [a,b])branch.tau=branch.target.map((v,j)=>80*(v-r.q[j])-3*r.dq[j]);
  const errors=stages.map(([key],i)=>i<2?diff(a[key],b[key],0,0):diff(a[key],b[key],i===4 ? .001 : 1e-5));
  return {t,a,b,r,errors,first:errors.findIndex(d=>d.first>=0)};
}
export function verify(){
  let peak=0,reference=0;
  for(let i=0;i<L;i++){
    const {x,action}=train(i),truth=ort.subarray(i*N,(i+1)*N);
    const check=diff(truth,predict(x)),paired=diff(action,truth);
    if(check.count||paired.count)throw Error('参考轨迹核验失败');
    peak=Math.max(peak,check.peak);reference=Math.max(reference,paired.peak);
  }
  return {peak,reference};
}
