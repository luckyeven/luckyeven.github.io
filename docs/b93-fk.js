// SI coordinates, column vectors. Matrices are stored in row-major order.
// URDF rotations are fixed-axis extrinsic roll, pitch, yaw (Rz Ry Rx).
export const basePosition=[.03,0,1.055];
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
export function mv(m,[x,y,z]){
  return [m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
}
export function mul(a,b){
  const c=[];
  for(let i=0;i<9;i+=3)for(let j=0;j<3;j++)c.push(a[i]*b[j]+a[i+1]*b[3+j]+a[i+2]*b[6+j]);
  return c;
}
export function rpy([r,p,y]){
  const a=Math.cos(r),b=Math.cos(p),c=Math.cos(y),d=Math.sin(r),e=Math.sin(p),f=Math.sin(y);
  return [b*c,d*e*c-a*f,a*e*c+d*f, b*f,d*e*f+a*c,a*e*f-d*c, -e,d*b,a*b];
}
export function rotation(axis,q){
  const length=Math.hypot(...axis);
  if(!Number.isFinite(q)||!(length>0))throw RangeError('关节角或轴向无效');
  const [x,y,z]=axis.map(v=>v/length),c=Math.cos(q),s=Math.sin(q),k=1-c;
  return [c+k*x*x,k*x*y-s*z,k*x*z+s*y, k*x*y+s*z,c+k*y*y,k*y*z-s*x, k*x*z-s*y,k*y*z+s*x,c+k*z*z];
}
const trees=new WeakMap();
function tree(model){
  if(trees.has(model))return trees.get(model);
  const child=new Set(),next=new Map();
  for(const j of model.joints){
    child.add(j.child);
    if(!next.has(j.parent))next.set(j.parent,[]);
    next.get(j.parent).push({...j,frame:rpy(j.rpy)});
  }
  const roots=model.links.filter(l=>!child.has(l.name));
  if(roots.length!==1)throw Error('模型需要一个根连杆');
  const root=roots[0].name,order=[],seen=new Set([root]);
  function visit(name){
    for(const j of next.get(name)||[]){
      if(seen.has(j.child))throw Error('运动链重复');
      seen.add(j.child);order.push(j);visit(j.child);
    }
  }
  visit(root);
  if(seen.size!==model.links.length)throw Error('运动链未连通');
  const plan={root,order};trees.set(model,plan);return plan;
}
// No clipping here. Teaching controls bound the displayed pose separately.
export function forward(model,angles={},rot=[0,0,0],move=[0,0,0]){
  const {root,order}=tree(model), links=Object.create(null),joints=Object.create(null);
  links[root]={p:add(basePosition,move),R:rpy(rot)};
  for(const j of order){
    const parent=links[j.parent],p=add(parent.p,mv(parent.R,j.xyz)),basis=mul(parent.R,j.frame);
    const a=angles[j.name]??0;
    joints[j.name]={p,axis:mv(basis,j.axis)};
    links[j.child]={p,R:a===0?basis:mul(basis,rotation(j.axis,a))};
  }
  const sum=[0,0,0];
  for(const l of model.links){
    const t=links[l.name];
    t.com=add(t.p,mv(t.R,l.com));
    for(let i=0;i<3;i++)sum[i]+=l.mass*t.com[i];
  }
  return {links,joints,com:sum.map(x=>x/model.mass)};
}
export function point(frame,offset){
  return add(frame.p,mv(frame.R,offset));
}
export function boxCorners(frame,box){
  const center=point(frame,box.xyz),R=mul(frame.R,rpy(box.rpy));
  return Array.from({length:8},(_,mask)=>add(center,mv(R,box.size.map((s,i)=>(mask&(1<<i)?1:-1)*s/2))));
}
