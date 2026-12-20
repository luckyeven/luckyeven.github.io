// SI throughout. Each model is deliberately small enough to check by hand.
export const g=9.81, rad=Math.PI/180;
const {sin,cos,exp,abs,min,max}=Math;
const clamp=(x,a,b)=>min(b,max(x,a));
function positive(...v){
  if(!v.every(x=>Number.isFinite(x)&&x>0)) throw RangeError('预期正的有限数');
}
function nonnegative(...v){
  if(!v.every(x=>Number.isFinite(x)&&x>=0)) throw RangeError('预期非负有限数');
}

// Motoring quadrant of a lumped DC-equivalent drive. Kt = Ke in these units.
export const driveDefaults={ratio:24,load:42,speed:6,accel:80,eff:.90,
  rotor:7.2e-5,volts:48,resistance:.22,kt:.12,peak:32,continuous:12,duty:.30,gearMax:85};
export function drive(s={}){
  const {ratio:n,load,speed,accel,eff,rotor,volts,resistance:R,kt,peak,continuous,duty,gearMax}= {...driveDefaults,...s};
  positive(n,eff,volts,R,kt,peak,continuous,gearMax);
  nonnegative(load,speed,accel,rotor,duty);
  if(duty>1||eff>1||peak<continuous)throw RangeError('检查占空比、效率与电流上限');
  const inertia=rotor*n*n, omega=n*speed, emf=kt*omega;
  const rotorTorque=rotor*n*accel, current=(load/(eff*n)+rotorTorque)/kt;
  const rms=current*Math.sqrt(duty),requiredVoltage=emf+R*current;
  function envelope(w){
    const available=clamp((volts-kt*n*w)/R,0,peak);
    return min(gearMax,max(0,eff*n*(kt*available-rotorTorque)));
  }
  const limits=[];
  if(current>peak)limits.push('峰值电流');
  if(requiredVoltage>volts)limits.push('可用电压');
  if(rms>continuous)limits.push('等效连续电流');
  if(load>gearMax)limits.push('减速器输出力矩');
  return {inertia,omega,emf,rotorTorque,current,rms,requiredVoltage,envelope,
    available:envelope(speed),speed0:volts/(kt*n),loss:R*rms*rms,limits};
}

export const bars={m1:4,m2:3,l1:.40,l2:.36};
export function limb(q,dq,ddq,payload=0){
  nonnegative(payload);
  if(![q,dq,ddq].every(x=>x.length===2&&x.every(Number.isFinite)))throw RangeError('两轴输入必须有限');
  const {m1,m2,l1,l2}=bars;
  const [a,b]=q,[u,v]=dq;
  const A=m1*l1*l1/3+(m2+payload)*l1*l1;
  const B=(m2/3+payload)*l2*l2, C=(m2/2+payload)*l1*l2;
  const cross=C*cos(b), h=C*sin(b);
  const M=[[A+B+2*cross,B+cross],[B+cross,B]];
  const mv=([x,y])=>M.map(([i,j])=>i*x+j*y);
  const velocity=[-h*v*(2*u+v),h*u*u];
  const g1=g*(m1/2+m2+payload)*l1, g2=g*(m2/2+payload)*l2;
  const gravity=[g1*sin(a)+g2*sin(a+b),g2*sin(a+b)];
  const inertia=mv(ddq), torque=inertia.map((x,i)=>x+velocity[i]+gravity[i]);
  const det=M[0][0]*M[1][1]-M[0][1]**2;
  const energy=mv(dq).reduce((T,x,i)=>T+x*dq[i]/2,0)+g1*(1-cos(a))+g2*(1-cos(a+b));
  return {M,det,velocity,gravity,inertia,torque,energy};
}
export function swing({q1,q2,amplitude,hz,payload},phase){
  const w=2*Math.PI*hz;
  const q=[q1+amplitude*sin(phase),q2-.5*amplitude*sin(2*phase)].map(x=>rad*x);
  const dq=[cos(phase),-cos(2*phase)].map(x=>amplitude*rad*w*x);
  const ddq=[-sin(phase),2*sin(2*phase)].map(x=>amplitude*rad*w*w*x);
  return {q,dq,ddq,...limb(q,dq,ddq,payload)};
}

// 1D linear inverted pendulum, one instantaneous horizontal impulse, then
// fixed CoP with an optional instantaneous support switch under the capture point.
export function push({mass,height,impulse,toe,land,reach,friction}){
  positive(mass,height,toe);
  nonnegative(land,reach,friction);
  if(!Number.isFinite(impulse))throw RangeError('冲量必须有限');
  const w=Math.sqrt(g/height),v0=impulse/mass,xi0=v0/w;
  const p=clamp(xi0,-toe,toe),step=abs(xi0)>toe;
  function before(t){
    const u=exp(w*t),a=(xi0-p)*u,b=(-xi0-p)/u;
    return {p,x:p+(a+b)/2,v:w*(a-b)/2,xi:p+a};
  }
  const contact=before(land);
  const target=contact.xi, reachable=!step||abs(target)<=reach;
  const needed=max(abs(p),abs(contact.x-p),abs(contact.x-target))/height;
  function at(t){
    nonnegative(t);
    if(!step||t<land)return before(t);
    const d=(contact.x-target)*exp(-w*(t-land));
    return {p:target,x:target+d,v:-w*d,xi:target};
  }
  return {p,w,v0,xi0,target,step,reachable,needed,grip:friction>=needed,at};
}

// Convex polygon in (pelvis shift, relative hand reach). Both contacts are
// fixed; at least 5% of the total weight must remain on each foot.
export const bounds={hip:.14,armMin:-.05,armMax:.55,arm0:.18,body:35};
function cut(poly,A,B,C){
  const out=[],f=([s,a])=>s*A+a*B-C;
  for(let i=0;i<poly.length;i++){
    const u=poly[i],v=poly[(i+1)%poly.length],f0=f(u),f1=f(v);
    if(f0<=0)out.push(u);
    if((f0<=0)!==(f1<=0))out.push(u.map((x,j)=>x+(v[j]-x)*f0/(f0-f1)));
  }
  return out;
}
export function stance({half,load,goal,penalty,hard}){
  positive(half,penalty);
  nonnegative(load);
  if(!Number.isFinite(goal))throw RangeError('目标必须有限');
  const {hip,armMin,armMax,arm0,body}=bounds,total=body+load,rho=load/total,margin=.9*half;
  let poly=[[-hip,armMin],[hip,armMin],[hip,armMax],[-hip,armMax]];
  poly=cut(cut(poly,1,rho,margin),-1,-rho,margin);
  const axis=poly.map(([s,a])=>s+a),low=min(...axis),high=max(...axis);
  let s,a;
  const weight=12;
  if(hard){
    const d=clamp(goal,low,high);
    const lo=max(-hip,d-armMax,(-margin-rho*d)/(1-rho));
    const hi=min(hip,d-armMin,(margin-rho*d)/(1-rho));
    s=clamp((d-arm0)/(1+penalty),lo,hi);
    a=d-s;
  }else{
    // Test the unconstrained minimizer, then exact 1D minima on every edge.
    const cost=([x,y])=>weight*(x+y-goal)**2+penalty*x*x+(y-arm0)**2;
    const best=weight*(goal-arm0)/(weight+penalty+weight*penalty);
    const free=[best,arm0+penalty*best];
    const feasible=([x,y])=>abs(x)<=hip&&y>=armMin&&y<=armMax&&abs(x+rho*y)<=margin;
    const choices=feasible(free)?[free]:[];
    poly.forEach(([x,y],i)=>{
      const [u,v]=poly[(i+1)%poly.length],dx=u-x,dy=v-y;
      const denom=weight*(dx+dy)**2+penalty*dx**2+dy**2;
      const t=denom?clamp(-(weight*(x+y-goal)*(dx+dy)+penalty*x*dx+(y-arm0)*dy)/denom,0,1):0;
      choices.push([x+t*dx,y+t*dy]);
    });
    [s,a]=choices.reduce((u,v)=>cost(u)<=cost(v)?u:v);
  }
  const cop=s+rho*a,right=(1+cop/half)/2;
  return {poly,low,high,rho,s,a,cop,right,hand:s+a,weight,normal:total*g};
}

// Kinetic-energy equivalence with rigid transmission, fixed housing, SI units.
export function reflectInertia(n,motor,load){
  positive(n);
  nonnegative(motor,load);
  const rotorAtJoint=motor*n**2,loadAtMotor=load/n**2;
  const jointTotal=load+rotorAtJoint,motorTotal=motor+loadAtMotor;
  if(![rotorAtJoint,loadAtMotor,jointTotal,motorTotal].every(Number.isFinite))throw RangeError('数字超出范围');
  return {rotorAtJoint,loadAtMotor,jointTotal,motorTotal};
}
