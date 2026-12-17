// Hamilton 四元数 [w,x,y,z]，右手系，角度用 rad。q_WB 把 B 系列向量转到 W 系。
// mul / inverse / conjugate / reorder 保留原始代数含义。姿态运算使用单位四元数。
function check(v,n){
  if(!(Array.isArray(v)||ArrayBuffer.isView(v))||v.length!==n)
    throw new TypeError('需要长度为 '+n+' 的数组');
  for(let i=0;i<n;i++)if(!Number.isFinite(v[i]))
    throw new TypeError('各分量必须是有限数值');
  return v;
}
function unit(v,n){
  check(v,n);
  // 先缩放，避免极大、极小输入在平方求和时溢出或下溢。
  const scale=Math.max(...Array.from(v,Math.abs));
  if(scale===0)throw new RangeError('零向量或零四元数无法归一化');
  const a=Array.from(v,x=>x/scale), r=Math.hypot(...a);
  return a.map(x=>x/r);
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const negate=q=>q.map(x=>-x);
export const normalize=q=>unit(q,4);

export function reorder(q,from,to){
  const allowed=s=>s==='wxyz'||s==='xyzw';
  if(!allowed(from)||!allowed(to))throw new TypeError('分量顺序仅支持 wxyz 或 xyzw');
  check(q,4);
  return Array.from(to,c=>q[from.indexOf(c)]);
}

export function conjugate(q){
  const [w,x,y,z]=check(q,4);
  return [w,-x,-y,-z];
}

export function inverse(q){
  const c=conjugate(q);
  const scale=Math.max(...c.map(Math.abs));
  if(scale===0)throw new RangeError('零四元数不可逆');
  const scaled=c.map(x=>x/scale);
  const norm2=dot(scaled,scaled);
  return check(scaled.map(x=>x/norm2/scale),4);
}

export function mul(a,b){
  const [w,x,y,z]=check(a,4), [s,i,j,k]=check(b,4);
  return check([w*s-x*i-y*j-z*k, w*i+x*s+y*k-z*j,
    w*j-x*k+y*s+z*i, w*k+x*j-y*i+z*s],4);
}

export function rotate(q,v){
  const u=normalize(q);
  return mul(mul(u,[0,...check(v,3)]),conjugate(u)).slice(1);
}

// 同一旋转有两个符号。连续信号按相邻点对齐，独立求最短旋转取 w≥0。
export function align(q,ref){
  const a=normalize(q);
  return dot(a,normalize(ref))<0 ? negate(a) : a;
}
function principal(q){
  const a=normalize(q);
  // w 恰为 0 时两条半圈等长，令首个非零分量为正以固定分支。
  return a.find(x=>x!==0)<0 ? negate(a) : a;
}

export function fromAxisAngle(axis,angle){
  if(!Number.isFinite(angle))throw new TypeError('旋转角必须是有限数值');
  const u=unit(axis,3), h=angle/2;
  return normalize([Math.cos(h), ...u.map(x=>x*Math.sin(h))]);
}

export function toAxisAngle(q){
  const [w,...v]=principal(q), s=Math.hypot(...v);
  if(s===0)return {axis:[1,0,0],angle:0}; // 恒等旋转的轴可任选。
  return {axis:v.map(x=>x/s),angle:2*Math.atan2(s,w)};
}

// SO(3) 指数映射和主对数。旋转向量的长度是完整转角。
export function expMap(rotvec){
  const a=Math.hypot(...check(rotvec,3));
  if(!Number.isFinite(a))throw new RangeError('旋转向量长度超出范围');
  const scale=a<1e-6 ? .5-a*a/48 : Math.sin(a/2)/a;
  return normalize([Math.cos(a/2),...Array.from(rotvec,x=>x*scale)]);
}
export function logMap(q){
  const {axis,angle}=toAxisAngle(q);
  return axis.map(x=>x*angle);
}

export function fromRPY(roll,pitch,yaw){
  check([roll,pitch,yaw],3);
  const [cr,cp,cy]=[roll,pitch,yaw].map(t=>Math.cos(t/2));
  const [sr,sp,sy]=[roll,pitch,yaw].map(t=>Math.sin(t/2));
  // R = Rz(yaw) Ry(pitch) Rx(roll)。
  return normalize([cr*cp*cy+sr*sp*sy, sr*cp*cy-cr*sp*sy,
    cr*sp*cy+sr*cp*sy, cr*cp*sy-sr*sp*cy]);
}

export function toMatrix(q){
  const [w,x,y,z]=normalize(q);
  return [
    [1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y)],
    [2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x)],
    [2*(x*z-w*y), 2*(y*z+w*x), 1-2*(x*x+y*y)]
  ];
}

export function toRPY(q){
  const m=toMatrix(q);
  const cp=Math.hypot(m[0][0],m[1][0]);
  const pitch=Math.atan2(-m[2][0],cp); // [-π/2, π/2]
  // 万向锁时 yaw、roll 不能独立确定。这里固定 roll=0。
  if(cp<1e-10)return [0,pitch,Math.atan2(-m[0][1],m[1][1])];
  return [Math.atan2(m[2][1],m[2][2]),pitch,Math.atan2(m[1][0],m[0][0])];
}

export function fromMatrix(m){
  if(!Array.isArray(m)||m.length!==3)throw new TypeError('需要 3×3 旋转矩阵');
  for(const row of m)check(row,3);
  // 以行向量校验正交和右手性，拒绝反射、缩放和剪切。
  const tolerance=1e-6;
  for(let i=0;i<3;i++)for(let j=0;j<=i;j++){
    if(!(Math.abs(dot(m[i],m[j])-Number(i===j))<=tolerance))
      throw new RangeError('矩阵须为正交矩阵');
  }
  if(!(Math.abs(dot(cross(m[0],m[1]),m[2])-1)<=tolerance))
    throw new RangeError('旋转矩阵的行列式须为 +1');
  // 分支选取最大分量，避免在接近半圈时除以很小的 w。
  const [[a,b,c],[d,e,f],[g,h,i]]=m;
  if(a+e+i>0)return principal([1+a+e+i,h-f,c-g,d-b]);
  if(a>=e&&a>=i)return principal([h-f,1+a-e-i,b+d,c+g]);
  if(e>=i)return principal([c-g,b+d,1-a+e-i,f+h]);
  return principal([d-b,c+g,f+h,1-a-e+i]);
}

export function relative(a,b){
  return normalize(mul(conjugate(normalize(a)),normalize(b)));
}
export function angularDistance(a,b){
  return toAxisAngle(relative(a,b)).angle;
}

function endpoints(a,b,t){
  if(!Number.isFinite(t)||t<0||t>1)throw new RangeError('插值系数必须位于 [0,1]');
  const start=normalize(a);
  return [start,align(b,start)];
}
export function nlerp(a,b,t){
  const [u,v]=endpoints(a,b,t);
  return normalize(u.map((x,i)=>(1-t)*x+t*v[i]));
}
export function slerp(a,b,t){
  const [u,v]=endpoints(a,b,t);
  const c=Math.min(1,Math.max(0,dot(u,v)));
  if(c>1-1e-10)return nlerp(u,v,t);
  const angle=Math.acos(c), s=Math.sin(angle);
  const p=Math.sin((1-t)*angle)/s, r=Math.sin(t*angle)/s;
  return normalize(u.map((x,i)=>p*x+r*v[i]));
}

// 角速度单位 rad/s，dt 为秒。假设本采样间隔内角速度在指定坐标系中恒定。
export function integrate(q,omega,dt,frame='body'){
  if(!Number.isFinite(dt)||dt<0)throw new RangeError('时间步长应为非负有限数值');
  if(frame!=='body'&&frame!=='world')throw new RangeError('角速度坐标系应为 body 或 world');
  const u=normalize(q);
  const delta=expMap(Array.from(check(omega,3),x=>x*dt));
  return normalize(frame==='body'?mul(u,delta):mul(delta,u));
}
export function gravityBody(q){
  return rotate(conjugate(q),[0,0,-1]); // 世界系单位重力在机身系的分量。
}

export function fromTwoVectors(u,v){
  const a=unit(u,3), b=unit(v,3), c=cross(a,b);
  const s=Math.hypot(...c), d=dot(a,b);
  if(s>1e-14)return fromAxisAngle(c,Math.atan2(s,d));
  if(d>=0)return [1,0,0,0];
  // 反向时转轴不唯一，选取与起点夹角最大的坐标轴构造正交轴。
  const abs=a.map(Math.abs), basis=[0,0,0];
  basis[abs.indexOf(Math.min(...abs))]=1;
  return principal([0,...unit(cross(a,basis),3)]);
}
