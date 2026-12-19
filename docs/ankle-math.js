// Left ankle only, SI. Origin at pitch axis, x forward, y left, z up.
// Site data and their provenance: Sendell, docs/SOURCES.md (cbdb4b3);
// interpretation and derivation in Zakka & Liao, https://kzakka.com/closing-the-loop/.
// All linkage lengths below are computed at qpos0; no external meshes or model files.
export const DEG=Math.PI/180;
export const faces=[
  [.2618,-.2618,.13708],[.2618,.2618,.13708],[-.2618,-.14967,.22846],[-.2618,.14967,.22846],
  [0,1,.2618],[0,-1,.2618]
];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const scale=(a,k)=>a.map(v=>v*k);
const norm=a=>Math.hypot(...a);
const finite=a=>{if(!a.every(Number.isFinite))throw new RangeError('需要有限数值');};
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
function rx(t,[x,y,z]){
  const c=Math.cos(t),s=Math.sin(t);return [x,y*c-z*s,y*s+z*c];
}
function ry(t,[x,y,z]){
  const c=Math.cos(t),s=Math.sin(t);return [x*c+z*s,y,z*c-x*s];
}
const tilt=2*Math.atan2(.0101738,.999948),axis=ry(tilt,[1,0,0]),down=[0,0,-.017558];
export const rods=[
  [[.039941,.000047508,.150100],[0,.016626,-.0035474],.015,-.820305,1.48353,-1],
  [[.045763,.000067975,.214996],[0,-.016484,-.0041567],-.015,-1.48353,.820305,1]
].map(([center,tip,y,min,max,branch])=>{
  const arm=ry(tilt,tip),base=[.022,y,.0079999],swing=cross(axis,arm);
  const length=norm(sub(add(center,arm),add(down,base)));
  return {center,arm,base,swing,length,min,max,branch};
});
export const margins=(p,r)=>faces.map(([a,b,c])=>(c-a*p-b*r)/Math.hypot(a,b));
const inside=([p,r])=>Math.min(...margins(p,r))>=-1e-10;
const vertices=[];
for(const [i,[a,b,c]] of faces.entries())for(const [x,y,z] of faces.slice(0,i)){
  const d=a*y-x*b;if(Math.abs(d)<1e-12)continue;
  const pt=[(c*y-z*b)/d,(a*z-x*c)/d];if(inside(pt))vertices.push(pt);
}
export const polygon=vertices.sort(([x,y],[u,v])=>Math.atan2(y,x)-Math.atan2(v,u));
// Euclidean projection in radians. This enforces only the six stop inequalities.
export function project(p,r){
  finite([p,r]);const q=[p,r];if(inside(q))return q;
  let best,dist=Infinity;
  polygon.forEach((a,i)=>{
    const e=sub(polygon[(i+1)%polygon.length],a);
    const f=clamp(dot(e,sub(q,a))/dot(e,e),0,1);
    const b=add(a,scale(e,f)),d=norm(sub(q,b));
    if(d<dist){dist=d;best=b;}
  });
  return best;
}
function link(g,p,r){
  const {center,base,arm,swing,length,branch,min,max}=g;
  const a=ry(p,add(down,rx(r,base))),d=sub(center,a);
  const alpha=2*dot(d,arm),beta=2*dot(d,swing);
  const R=Math.hypot(alpha,beta),gamma=length**2-dot(d,d)-dot(arm,arm);
  if(R<1e-14||Math.abs(gamma)>R+1e-14)return null;
  const mid=Math.atan2(beta,alpha),arc=Math.acos(clamp(gamma/R,-1,1));
  const u=wrap(mid+branch*arc),other=wrap(mid-branch*arc);
  const w=add(scale(arm,Math.cos(u)),scale(swing,Math.sin(u)));
  const tip=add(center,w),b=sub(tip,a),lever=dot(b,cross(axis,w));
  const dp=cross([0,1,0],a),dr=ry(p,cross([1,0,0],rx(r,base)));
  const row=Math.abs(lever)<1e-10?null:[dot(b,dp)/lever,dot(b,dr)/lever];
  return {center,tip,anchor:a,u,other,length,residual:norm(b)-length,
    reset:norm(sub(add(center,arm),a))-length,row,lever,within:u>=min&&u<=max};
}
export const det=([[a,b],[c,d]])=>a*d-b*c;
export const tr=([[a,b],[c,d]])=>[[a,c],[b,d]];
export const mv=(M,v)=>M.map(row=>dot(row,v));
function metric(M,k){const [a,b]=tr(M);return [[k*dot(a,a),k*dot(a,b)],[k*dot(b,a),k*dot(b,b)]];}
export function solve(M,v){
  const [[a,b],[c,d]]=M,[x,y]=v,t=det(M);finite([a,b,c,d,x,y]);
  if(Math.abs(t)<1e-10)throw RangeError('矩阵不可逆');
  return [(d*x-b*y)/t,(a*y-c*x)/t];
}
export function pose(p,r){
  finite([p,r]);
  const links=rods.map(g=>link(g,p,r)),stop=inside([p,r]);
  const result={p,r,stop,reachable:links.every(Boolean),motor:false,valid:false,links};
  if(!result.reachable)return result;
  result.motor=links.every(l=>l.within);
  result.u=links.map(l=>l.u);
  if(links.some(l=>!l.row))return result;
  const G=links.map(l=>l.row),[[a,b],[c,d]]=G;
  const sMax=.5*(Math.hypot(a+d,b-c)+Math.hypot(a-d,b+c));
  const sMin=sMax?Math.abs(det(G))/sMax:0;
  return {...result,G,sMax,sMin,condition:sMin?sMax/sMin:Infinity,
    valid:stop&&result.motor&&sMin>1e-7&&sMax<1e5};
}
// Local FK. Stay on the physical assembly, with a backtracking line search.
export function forward(u,seed=[0,0]){
  if(u.length!==2||seed.length!==2)throw RangeError('需两个角度');
  finite([...u,...seed]);
  if(u.some((v,i)=>v<rods[i].min||v>rods[i].max))throw RangeError('电机超限');
  let q=seed.slice();
  for(let k=0;k<24;k++){
    const a=pose(...q);if(!a.G||a.condition>1e6)break;
    const err=sub(u,a.u),n=norm(err);
    if(n<1e-10&&a.valid)return {q,iterations:k,error:n};
    const delta=solve(a.G,err);let step=Math.min(1,.25/norm(delta));
    let found=false;
    for(let b=0;b<14&&step>0;b++,step*=.5){
      const next=add(q,scale(delta,step)),tmp=pose(...next);
      if(tmp.G&&norm(sub(u,tmp.u))<n){q=next;found=true;break;}
    }
    if(!found)break;
  }
  throw RangeError('正解未得到可行位姿');
}
export function transmission(a,torque,speed,cap=25){
  if(!a.valid)throw RangeError('当前姿态未通过校验');
  if(!(cap>0)||!Number.isFinite(cap)||torque.length!==2||speed.length!==2)throw RangeError('检查两轴输入与力矩上限');
  finite([...torque,...speed]);
  const G=a.G,T=tr(G),motor=solve(T,torque),rate=mv(G,speed);
  const fraction=Math.min(1,cap/Math.max(...motor.map(Math.abs)));
  const limited=scale(motor,fraction),actual=mv(T,limited);
  const box=[[1,1],[-1,1],[-1,-1],[1,-1]].map(v=>mv(T,scale(v,cap)));
  return {motor,rate,limited,actual,fraction,box,km:metric(G,14.25),inertia:metric(G,.00360972),
    pMotor:dot(limited,rate),pAnkle:dot(actual,speed)};
}
