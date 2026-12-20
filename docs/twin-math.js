// Fixed-pelvis, independent inertias with four compliant points per foot.
// Internal order agrees with policy-figure.js. Only pack at the actor boundary.
import {q0, names, zeros, clip} from './policy-math.js?v=obs1';
export {q0,names};
export const order29=Object.freeze(names.map((_,j)=>j));
export const order23=Object.freeze([0,3,6,9,13,17, 1,4,7,10,14,18, 2,5,8, 11,15,19,21,12,16,20,22]);
export const axis=['L_HIP_P','R_HIP_P','WAIST_Y','L_HIP_R','R_HIP_R','WAIST_R','L_HIP_Y','R_HIP_Y','WAIST_P',
  'L_KNEE_P','R_KNEE_P','L_SHOULDER_P','R_SHOULDER_P','L_ANKLE_P','R_ANKLE_P','L_SHOULDER_R','R_SHOULDER_R',
  'L_ANKLE_R','R_ANKLE_R','L_SHOULDER_Y','R_SHOULDER_Y','L_ELBOW','R_ELBOW','L_WRIST_P','R_WRIST_P',
  'L_WRIST_Y','R_WRIST_Y','L_WRIST_R','R_WRIST_R'];
export const base=Object.freeze({dof:29,hz:200,policy:50,delay:25,vx:.8,vy:0,yaw:0,
  scale:.25,kp:110,kd:6,mu:.45,cap:25,bias:0,ground:true});
export const controls=[
  ['vx','前进指令',-1.2,1.2,.05,'m/s'], ['vy','横移指令',-.6,.6,.05,'m/s'],
  ['yaw','转向指令',-1.5,1.5,.05,'rad/s'], ['bias','IMU 俯仰偏差',-15,15,1,'°'],
  ['delay','目标延迟',5,60,5,'ms'],['scale','动作缩放',.05,.5,.01,'rad'],
  ['kp','位置增益',30,200,5,'N·m/rad'],['kd','速度增益',1,12,.5,'N·m·s/rad'],
  ['mu','地面摩擦系数',0,1,.05,''],['cap','力矩上限',3,45,1,'N·m']
];
export const presets=[
  ['原地踏步',{}],['静止基准',{vx:0}],['60 ms 延迟',{delay:60}],
  ['装歪 IMU',{vx:0,bias:12}],['限力矩',{cap:4}],['低摩擦横移',{vx:0,vy:.55,mu:.05}],
  ['踝端越界',{scale:.5,vx:1.2,vy:.6,yaw:1.5}]
];
export const inertia=.25,drag=.45, seconds=4;
export const groundZ=-.10-.77*Math.cos(.2)+.003;
const {sin,cos,hypot,PI,tanh}=Math;
const plus=(x,y)=>[x[0]+y[0],x[1]+y[1],x[2]+y[2]];
const mul=(x,t)=>[x[0]*t,x[1]*t,x[2]*t];
const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
const cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];

function config(input){
  const a={...base,...input};
  if(![23,29].includes(a.dof)||![200,400].includes(a.hz)||![25,50,100].includes(a.policy)||
    !Number.isInteger(a.delay*a.hz/1000)||typeof a.ground!=='boolean')throw RangeError('检查轴数、频率或延迟');
  for(const [k,label,l,h] of controls)if(!Number.isFinite(a[k])||a[k]<l||a[k]>h)throw RangeError('请检查'+label);
  return a;
}

// Four corners of each sole, same hip centres, rotation order and link lengths as the renderer.
export function sole(q,dq,i,mu,enabled=true){
  const indexes=[i,3+i,6+i,9+i,13+i,17+i];
  const origin=[],axes=[];
  let o=[0,i?-.1:.1,-.02];
  const basis=[[1,0,0],[0,1,0],[0,0,1]];
  function joint(axis,j){
    axes.push(basis[axis]);origin.push(o);
    const a=(axis+1)%3,b=(axis+2)%3,x=basis[a],y=basis[b],c=cos(q[j]),s=sin(q[j]);
    basis[a]=plus(mul(x,c),mul(y,s));
    basis[b]=plus(mul(y,c),mul(x,-s));
  }
  joint(1,i);joint(0,3+i);joint(2,6+i);
  o=plus(o,mul(basis[2],-.39));joint(1,9+i);
  o=plus(o,mul(basis[2],-.38));joint(1,13+i);joint(0,17+i);
  const torque=[0,0,0,0,0,0],pads=[];
  let normal=0,slip=0,minGap=Infinity;
  for(const x of [.17,-.07])for(const y of [.058,-.058]){
    const p=plus(plus(o,mul(basis[2],-.08)),plus(mul(basis[0],x),mul(basis[1],y)));
    const gap=p[2]-groundZ;
    const J=axes.map((axis,j)=>cross(axis,plus(p,mul(origin[j],-1))));
    let v=[0,0,0];
    for(let j=0;j<6;j++)v=plus(v,mul(J[j],dq[indexes[j]]));
    const N=enabled&&gap<0?Math.max(0,-1200*gap-12*v[2]):0;
    const speed=hypot(v[0],v[1]);
    const factor=speed>0?-mu*N*tanh(speed/.12)/speed:0;
    const F=[v[0]*factor,v[1]*factor,N];
    for(let j=0;j<6;j++)torque[j]+=dot(J[j],F);
    normal+=N;minGap=Math.min(minGap,gap);if(N>0)slip=Math.max(slip,speed);
    pads.push({p,v,F});
  }
  return {indexes,torque,normal,slip,minGap,pads};
}

// R = Rz(yaw) Rx(roll) Ry(pitch + pitch mounting error). Express gravity and gyro in the IMU.
export function sensor(q,dq,bias){
  const r=q[5],p=q[8]+bias*PI/180;
  const a=dq[5],c=dq[2]*cos(r);
  return {omega:[a*cos(p)-c*sin(p),dq[8]+dq[2]*sin(r),a*sin(p)+c*cos(p)],
    g:[cos(r)*sin(p),-sin(r),-cos(r)*cos(p)]};
}

// CPG features followed by a hand-weighted single-layer tanh actor, no training data.
function infer(q,dq,last,c,t,order){
  const {omega,g}=sensor(q,dq,c.bias);
  const phi=2*PI*t,cmd=[c.vx,c.vy,c.yaw];
  const X=[...omega,...g,...cmd,sin(phi),cos(phi),...order.map(j=>q[j]-q0[j]),...order.map(j=>dq[j]),...order.map(j=>last[j])];
  const [wx,wy,,gx,gy,,vx,vy,yaw,sine,cosine]=X;
  const m=Math.min(1,hypot(vx,vy,yaw*.5)),drive=zeros(),imu=zeros(),a=zeros(),n=order.length;
  drive[2]=.48*yaw+.25*vx*sine;drive[5]=.28*vy+.16*m*sine;drive[8]=.12*vx;
  imu[5]=.7*gy-.06*wx;imu[8]=-.8*gx-.08*wy;
  for(let i=0;i<2;i++){
    const sign=i?-1:1;
    const swing=m*Math.max(0,sign*cosine),stride=sign*vx*sine;
    drive[i]=-1.06*stride-.65*swing;
    drive[3+i]=sign*(.26*m+.95*vy*sine);drive[6+i]=.5*sign*yaw*sine;
    drive[9+i]=1.45*swing-.48*m;
    drive[13+i]=.85*stride-.53*swing+.31*m;drive[17+i]=-.72*drive[3+i];
    drive[11+i]=1.28*stride;drive[15+i]=sign*(.24*m+.26*vy);drive[19+i]=.3*yaw;
    drive[21+i]=-.45*m-.22*stride;drive[23+i]=.25*stride;drive[25+i]=.15*sign*yaw;drive[27+i]=.19*vy;
    imu[i]=-.5*gx;imu[3+i]=.58*gy;imu[13+i]=-.98*gx-.05*wy;imu[17+i]=.8*gy;
  }
  order.forEach((j,i)=>{a[j]=tanh(drive[j]+imu[j]-.24*X[11+i]-.018*X[11+n+i]+.10*X[11+2*n+i]);});
  return {X,a,drive,imu,desired:q0.map((v,j)=>v+c.scale*a[j])};
}

// Row k is a state sample at k/hz. Its torques advance that state exactly one interval.
export function simulate(input={}){
  const c=config(input);
  const order=c.dof===29?order29:order23,h=1/c.hz,D=c.hz*c.delay/1000,R=c.hz/c.policy;
  const rows=[];let q=q0.slice(),dq=zeros(),decision;
  for(let k=0;k<=seconds*c.hz;k++){
    const time=k*h,tick=k-k%R;
    if(k===tick)decision=infer(q,dq,decision?.a||zeros(),c,time,order);
    const target=k<D?q0:rows[k-D].decision.desired;
    const feet=[sole(q,dq,0,c.mu,c.ground),sole(q,dq,1,c.mu,c.ground)];
    const contact=zeros(),tau=zeros(),sat=zeros(),newQ=q.slice(),newDq=dq.slice();
    for(const foot of feet)foot.indexes.forEach((j,i)=>{contact[j]=foot.torque[i];});
    for(const j of order){
      const request=c.kp*(target[j]-q[j])-c.kd*dq[j];
      tau[j]=clip(request,c.cap);sat[j]=Number(Math.abs(request)>c.cap);
      newDq[j]=dq[j]+(tau[j]+contact[j]-drag*dq[j])*h/inertia;
      newQ[j]=q[j]+newDq[j]*h;
      if(!Number.isFinite(newQ[j]))throw RangeError('积分出现无效角度');
    }
    rows.push({time,k,tick,q,dq,decision,target,feet,tau,sat,contact});
    q=newQ;dq=newDq;
  }
  return {rows,c,order,D,R};
}

// Position loop in free space, no clipping, delay on reference only. z = exp(i*angle).
export function response(c,f){
  if(!(f>0&&f<c.hz/2))throw RangeError('探针频率需在物理采样率的一半以内');
  const step=1/c.hz,angle=2*PI*f*step;
  const x=c.kp-4*inertia*sin(angle/2)**2/step**2+(c.kd+drag)*(1-cos(angle))/step;
  const y=(c.kd+drag)*sin(angle)/step;
  return {db:20*Math.log10(c.kp/hypot(x,y)),phase:-Math.atan2(y,x)*180/PI-.36*f*c.delay};
}

export function csv(run,j){
  if(!run.order.includes(j))throw RangeError('轴不在当前模型中');
  const {c,rows}=run,phase=c.vx||c.vy||c.yaw?'cycle':'idle';
  return ['t_s,phase,q_des_rad,q_rad,saturated,delay_ms,seq,q_applied_rad,dq_rad_s,tau_Nm,axis',
    ...rows.map(r=>[r.time.toFixed(4),phase,r.decision.desired[j],r.q[j],r.sat[j],c.delay,
      r.k,r.target[j],r.dq[j],r.tau[j],axis[j]].join(','))].join('\n')+'\n';
}
