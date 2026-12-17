// Run from the repository root with Node 18+:
// node --test tests/imu-math.mjs
// Optional independent check with Python, NumPy and SciPy:
// node --test tests/imu-math.mjs && python3 tests/imu-scipy.py
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Load the exact browser module even in repositories without "type": "module".
const source=readFileSync(new URL('../docs/imu-math.js',import.meta.url));
const Q=await import('data:text/javascript;base64,'+source.toString('base64'));
const {PI}=Math, I=[1,0,0,0], X=[1,0,0], Y=[0,1,0], Z=[0,0,1];
const scale=(u,s)=>u.map(x=>s*x);
const neg=u=>scale(u,-1);
function near(a,b,eps=2e-12){
  if(Array.isArray(b)){
    assert.equal(a.length,b.length);
    b.forEach((v,i)=>near(a[i],v,eps));
  }else assert.ok(Math.abs(a-b)<=eps,'expected '+b+', received '+a);
}
const same=(a,b,eps=2e-12)=>near(Q.angularDistance(a,b),0,eps);
const matvec=(R,v)=>R.map(row=>row.reduce((s,x,i)=>s+x*v[i],0));
let state=257;
function rand(){
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return state/2147483648-1;
}
const randomQ=()=>Q.normalize([rand(),rand(),rand(),rand()]);

test('原始代数、归一化、ROS 分量顺序',()=>{
  const q=[1,-2,3,4];
  near(Q.conjugate(q),[1,2,-3,-4]);
  near(Q.inverse(q),scale([1,2,-3,-4],1/30));
  near(Q.mul(q,Q.inverse(q)),I);
  near(Q.mul([0,1,0,0],[0,0,1,0]),[0,0,0,1]);
  near(Q.mul([0,0,1,0],[0,1,0,0]),[0,0,0,-1]);
  near(Q.reorder(q,'wxyz','xyzw'),[-2,3,4,1]);
  near(Q.reorder([-2,3,4,1],'xyzw','wxyz'),q);
  near(Q.normalize(scale(q,1e-290)),Q.normalize(q));
  near(Q.normalize(scale(q,1e290)),Q.normalize(q));
  near(Q.normalize(new Float64Array(q)),Q.normalize(q));
});

test('机身到世界，重力投影与复合顺序',()=>{
  const yaw=Q.fromRPY(0,0,PI/2), roll=Q.fromRPY(PI/2,0,0);
  near(Q.rotate(yaw,X),Y);
  near(Q.rotate(Q.inverse(yaw),Y),X);
  near(Q.gravityBody(yaw),neg(Z));
  near(Q.gravityBody(roll),neg(Y));
  near(Q.gravityBody(Q.fromRPY(0,PI/2,0)),X);
  near(Q.rotate(Q.mul(yaw,roll),Y),Z);
  near(Q.rotate(Q.mul(roll,yaw),Y),neg(X));
  near(Q.rotate(neg(yaw),X),Y);
  same(Q.mul(yaw,Q.relative(yaw,roll)),roll);
});

test('轴角、SO(3) 指数和主对数、符号双覆盖',()=>{
  near(Q.toAxisAngle(I).axis,X);
  near(Q.toAxisAngle(neg(I)).angle,0);
  near(Q.logMap(Q.fromAxisAngle(Z,3*PI/2)),[0,0,-PI/2]);
  near(Q.logMap([0,-1,0,0]),[PI,0,0]);
  near(Q.logMap(Q.expMap([1e-12,0,-1e-13])),[1e-12,0,-1e-13],1e-25);
  near(Q.angularDistance(I,Q.fromAxisAngle(X,1e-12)),1e-12,1e-23);
  near(Q.angularDistance(I,Q.fromAxisAngle(Y,PI)),PI);
  for(const axis of [X,Y,Z,[1,2,3]]){
    const q=Q.fromAxisAngle(axis,PI);
    same(Q.fromMatrix(Q.toMatrix(q)),q);
    near(Q.logMap(q),Q.logMap(neg(q)));
  }
});

test('ZYX 两个万向锁姿态可复原，固定 roll=0',()=>{
  for(const p of [-PI/2,PI/2]){
    const q=Q.fromRPY(.35,p,-.6),rpy=Q.toRPY(q);
    near(rpy,[0,p,-.6-Math.sign(p)*.35]);
    same(Q.fromRPY(...rpy),q);
  }
});

test('球面插值短弧、正负号对齐、接近重合和等角速度',()=>{
  const a=Q.fromRPY(0,0,170*PI/180), b=Q.fromRPY(0,0,-170*PI/180);
  near(Q.align(neg(a),a),a);
  for(const interp of [Q.nlerp,Q.slerp]){
    same(interp(a,neg(a),.5),a);
    same(interp(a,b,.5),Q.fromRPY(0,0,PI));
    same(interp(a,b,0),a);
    same(interp(a,b,1),b);
    same(interp(I,Q.fromRPY(1e-9,0,0),.5),Q.fromRPY(.5e-9,0,0));
  }
  for(let k=0;k<=10;k++){
    near(Q.angularDistance(a,Q.slerp(a,b,k/10)),k/10*20*PI/180);
  }
});

test('机身右乘与世界左乘，500 Hz 和 200 Hz 积分同一秒',()=>{
  const q=Q.fromRPY(.35,-.7,.23), w=[.4,.5,-.7], wWorld=Q.rotate(q,w);
  const exact=Q.mul(q,Q.expMap(w));
  for(const fs of [200,500]){
    let u=q,v=q;
    for(let i=0;i<fs;i++){
      u=Q.integrate(u,w,1/fs);
      v=Q.integrate(v,wWorld,1/fs,'world');
    }
    same(u,exact);same(v,exact);near(Math.hypot(...u),1);
  }
  near(Q.integrate(q,w,0),q);
});

test('向量对齐包含同向、反向和近反向',()=>{
  for(const v of [X,Y,Z,[1,2,3]]){
    const u=scale(v,1/Math.hypot(...v));
    near(Q.rotate(Q.fromTwoVectors(v,neg(v)),u),neg(u));
    near(Q.rotate(Q.fromTwoVectors(v,v),u),u);
  }
  const target=[-1,1e-9,0];
  near(Q.rotate(Q.fromTwoVectors(X,target),X),target);
});

test('512 个可复现随机姿态往返',()=>{
  for(let i=0;i<512;i++){
    const a=randomQ(),b=randomQ(), v=[rand(),rand(),rand()];
    same(Q.fromMatrix(Q.toMatrix(a)),a);
    same(Q.fromRPY(...Q.toRPY(a)),a);
    same(Q.expMap(Q.logMap(a)),a);
    same(Q.mul(a,Q.relative(a,b)),b);
    near(Q.rotate(a,v),matvec(Q.toMatrix(a),v));
    near(Q.rotate(a,Q.gravityBody(a)),neg(Z));
    near(Q.rotate(Q.mul(a,b),v),Q.rotate(a,Q.rotate(b,v)));
    near(Q.angularDistance(a,b),Q.angularDistance(neg(b),a));
    near(Q.angularDistance(a,Q.slerp(a,b,.37)),.37*Q.angularDistance(a,b));
  }
});

test('拒绝无效数据、非旋转矩阵、非法帧和时间',()=>{
  const zero=[0,0,0,0];
  for(const f of [
    ()=>Q.normalize(zero),()=>Q.inverse(zero),()=>Q.rotate(I,[1,2]),
    ()=>Q.reorder(I,'xyzw','xzyw'),()=>Q.fromAxisAngle([0,0,0],.2),
    ()=>Q.fromTwoVectors([0,0,0],Y),()=>Q.expMap([NaN,0,0]),
    ()=>Q.fromRPY(0,Infinity,0),()=>Q.fromMatrix([X,Y,neg(Z)]),
    ()=>Q.fromMatrix([X,X,Z]),()=>Q.fromMatrix([X,Y,[0,0,2]]),
    ()=>Q.integrate(I,X,-.01),()=>Q.integrate(I,Y,.01,'unknown'),
    ()=>Q.slerp(I,I,2),()=>Q.nlerp(I,I,NaN)
  ])assert.throws(f);
});
