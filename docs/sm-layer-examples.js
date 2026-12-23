// Full-width teaching networks for the graph inspector. The synthetic weights
// are deterministic and separate from the L01 checkpoint in sm-layers-data.js.
// Each specification gives layer widths, hidden activation, observed output, seed.
const specs={
 ppo:   [[813,256,128,31],    'tanh',3,31],
 critic:[[813,256,128,1],     'tanh',0,73],
 amp:   [[160,1024,512,1],    'relu',0,97],
 world: [[138,512,512,256,37],'gelu',9,41],
 value: [[817,256,128,1],     'gelu',0,83]
};
const zeros=n=>new Float64Array(n);
let cached;
function synthetic(model){
 if(cached?.model===model)return cached;
 if(!Object.hasOwn(specs,model))throw new RangeError('未知的教学网络');
 const [dims,activation,target,seed]=specs[model];
 // PPO Actor and Critic see the same observations, but use independent parameters.
 let state=0xb93;
 function sample(){
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return state/2147483648-1;
 }
 const input=zeros(dims[0]).map(sample);
 state=seed;
 const blocks=dims.slice(1).map((size,j)=>{
  const scale=Math.sqrt((activation==='relu'?6:3)/dims[j]);
  const w=zeros(size*dims[j]);
  for(let i=0;i<w.length;i++)w[i]=sample()*scale;
  return {w,b:zeros(size).map(()=>sample()*.05),fn:j===dims.length-2?'linear':activation};
 });
 // Keep only the most recently inspected set of matrices.
 cached={model,input,blocks,target};
 return cached;
}

function tiny({x=[.5,-.25],p=[.6,-.4,.1,-.7,.5,-.1,.8,-.6,.05],y=.2,nl=true,width=2}){
 if(![2,16,128,512].includes(width)||x.length!==2||p.length!==9||![...x,...p,y].every(Number.isFinite))
  throw new RangeError('双输入网络需要 9 个参数、2 个观测量和一个目标值');
 // Contiguous halves contain copies of h1 and h2. Divide only the outgoing
 // weights so the output remains identical, even with activation disabled.
 const copies=width/2,w=zeros(2*width),b=zeros(width),v=zeros(width);
 for(let i=0;i<width;i++){
  const unit=i<copies?0:1,k=unit*3;
  w[2*i]=p[k];w[2*i+1]=p[k+1];b[i]=p[k+2];v[i]=p[6+unit]/copies;
 }
 return {input:Float64Array.from(x),target:0,y,blocks:[
  {w,b,fn:nl?'tanh':'linear'},{w:v,b:[p[8]],fn:'linear'}
 ]};
}

function forward(input,{w,b,fn}){
 const size=b.length,linear=zeros(size),value=zeros(size),slope=zeros(size);
 for(let i=0,n=0;i<size;i++){
  let sum=0;
  for(let k=0;k<input.length;k++)sum+=w[n++]*input[k];
  linear[i]=sum+b[i];
 }
 let norm,inv;
 if(fn==='gelu'){
  // LayerNorm with unit gain and zero shift, then the tanh form of GELU.
  const mean=linear.reduce((sum,x)=>sum+x,0)/size;
  const variance=linear.reduce((sum,x)=>sum+(x-mean)**2,0)/size;
  inv=1/Math.sqrt(variance+1e-5);
  norm=linear.map(x=>(x-mean)*inv);
 }
 for(let i=0;i<size;i++){
  const x=linear[i];
  if(fn==='gelu'){
   const u=norm[i],c=Math.sqrt(2/Math.PI),t=Math.tanh(c*(u+.044715*u**3));
   value[i]=.5*u*(1+t);
   slope[i]=.5*(1+t+u*(1-t*t)*c*(1+3*.044715*u*u));
  }else if(fn==='tanh'){
   value[i]=Math.tanh(x);slope[i]=1-value[i]**2;
  }else if(fn==='relu'){
   value[i]=Math.max(0,x);slope[i]=x>0?1:0;
  }else{value[i]=x;slope[i]=1}
 }
 return {w,b,linear,norm,inv,value,slope,grad:zeros(size)};
}

function trace({input,blocks,target,y},delta){
 const value=input.slice();value[0]+=delta;
 const rows=[{value,grad:zeros(value.length)}];
 for(const block of blocks)rows.push(forward(rows.at(-1).value,block));
 const out=rows.at(-1);
 // Tiny differentiates half the squared error. The other models differentiate
 // one scalar model output, independently of any optimiser or loss function.
 out.grad[target]=y===undefined?1:out.value[target]-y;
 for(let j=rows.length-1;j>0;j--){
  const row=rows[j],{grad,slope,w,norm,inv}=row,prev=rows[j-1].grad;
  const dz=grad.map((v,i)=>v*slope[i]);
  if(norm){
   // The LayerNorm Jacobian mixes all features of this sample.
   const mean=dz.reduce((sum,x)=>sum+x,0)/dz.length;
   const cross=dz.reduce((sum,x,i)=>sum+x*norm[i],0)/dz.length;
   for(let i=0;i<dz.length;i++)dz[i]=inv*(dz[i]-mean-norm[i]*cross);
  }
  row.dlinear=dz;
  for(let i=0,n=0;i<dz.length;i++)
   for(let k=0;k<prev.length;k++)prev[k]+=dz[i]*w[n++];
 }
 return rows;
}

// Selection stays fixed while the input changes. The first input always
// represents the perturbed component. All outputs have their own point.
function choose(rows){
 return rows.map(({grad},j)=>{
  const size=grad.length;
  const count=j===rows.length-1?size:Math.min(size,!j?20:size>=512?24:size>=256?20:16);
  return Array.from({length:count},(_,k)=>{
   const first=Math.floor(k*size/count),last=Math.floor((k+1)*size/count)-1;
   let index=first;
   if(j||k)for(let i=first+1;i<=last;i++)if(Math.abs(grad[i])>Math.abs(grad[index]))index=i;
   return {first,last,index};
  });
 });
}

function summary(values,rep){
 let mean=0,pv=0,peak=0;
 const nodes=rep.map(({first,last})=>{
  let s=0;
  for(let i=first;i<=last;i++){
   const v=Math.abs(values[i]);s+=v;
   if(v>pv){pv=v;peak=i}
  }
  mean+=s;return s/(last-first+1);
 });
 return {nodes,m:mean/values.length,peak,pv};
}

// Mean absolute forward and reverse contributions over all connections in
// each visible pair of groups, with the same display scale as the Actor.
function links(row,previous,from,to){
 const f=[],b=[];
 let mf=0,mb=0;
 for(const src of from){
  const ff=[],bb=[];
  for(const dst of to){
   let sf=0,sb=0;
   for(let i=dst.first;i<=dst.last;i++){
    let n=i*previous.length+src.first;
    const d=row.dlinear[i];
    for(let k=src.first;k<=src.last;k++){
     const w=row.w[n++];
     sf+=Math.abs(w*previous[k]);sb+=Math.abs(w*d);
    }
   }
   const count=(src.last-src.first+1)*(dst.last-dst.first+1);
   sf/=count;sb/=count;
   ff.push(sf);bb.push(sb);mf=Math.max(mf,sf);mb=Math.max(mb,sb);
  }
  f.push(ff);b.push(bb);
 }
 const scale=(matrix,max)=>matrix.map(r=>r.map(x=>max?Math.round(1000*x/max):0));
 return [scale(f,mf),scale(b,mb)];
}

export function exampleLayers(model,delta=0,example={}){
 if(!Number.isFinite(delta))throw new RangeError('输入偏移必须为有限数值');
 const net=model==='tiny'?tiny(example):synthetic(model);
 const rows=trace(net,delta);
 net.groups??=choose(delta&&model!=='tiny'?trace(net,0):rows);
 const modes=[[],[]];
 rows.forEach((row,j)=>{
  const rep=net.groups[j].map(r=>{
   const i=r.index,point={...r,value:row.value[i],grad:row.grad[i]};
   if(j){
    point.linear=row.linear[i];point.bias=row.b[i];point.dlinear=row.dlinear[i];
    if(row.norm)point.norm=row.norm[i];
   }
   return point;
  });
  const layer={dim:row.value.length,rep};
  let edges;
  if(j){
   const from=net.groups[j-1],previous=rows[j-1].value;
   layer.weights=from.map(src=>rep.map(dst=>row.w[dst.index*previous.length+src.index]));
   layer.dWeights=from.map(src=>rep.map(dst=>previous[src.index]*dst.dlinear));
   edges=links(row,previous,from,rep);
  }
  if(j===rows.length-1)layer.target=net.target;
  for(let b=0;b<2;b++){
   const state={...layer,...summary(b?row.grad:row.value,rep)};
   if(j)state.edges=edges[b];
   modes[b].push(state);
  }
 });
 return modes;
}
