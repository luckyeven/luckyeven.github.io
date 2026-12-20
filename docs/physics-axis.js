// One free hinge, all other joints and the pelvis welded at zero. No contacts.
// Coefficients are generated offline from exactly this model by pack-axis.mjs.
import {axes,joints,mass} from './axis-data.js';
import {dt,duration} from './physics-core.js?v=lab1';

const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const valid=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;

// Scalar unilateral limit for this specific MJCF's zero margin, solref
// [.02,1] and solimp [.9,.95,.001,.5,2]. Reject large penetrations below.
function limitAcceleration(a,side,v,p){
  const x=Math.min(1,p/.001);
  const d=.9+.05*(x<.5?2*x*x:1-2*(1-x)**2);
  const time=.02*.95;
  const reference=d*p/(time*time)-2*side*v/time;
  return a+side*d*Math.max(0,reference-side*a);
}

export function quickSolve(c){
  if(c?.mode!=='joint'||!['P','PD','G'].includes(c.law)||
     !valid(c.load,0,8)||!valid(c.target,-180,180)||!valid(c.kp,0,2000)||
     !valid(c.kd,0,200)||!valid(c.delay,0,100))return null;
  const i=joints.findIndex(j=>j.name===c.joint);
  if(i<0)return null;
  // Inertia stays constant and gravity is sinusoidal for a single hinge.
  // Both depend linearly on the attached sphere's mass.
  const [I,A,B,dI,dA,dB,center,u,w,lo,hi,armature]=axes[i];
  const inertia=I+c.load*dI,C=A+c.load*dA,S=B+c.load*dB;
  const effort=joints[i].effort,target=clamp(c.target*(Math.PI/180),lo,hi);
  const lag=Math.round(c.delay),history=new Float64Array((lag+1)*3);
  const samples=[];
  let q=0,v=0,saturated=0,peak=0,peakSpeed=0,peakTorque=0,limit=0;
  for(let k=0;k<=duration/dt;k++){
    const cs=Math.cos(q),sn=Math.sin(q),bias=C*cs+S*sn;
    const now=(k%(lag+1))*3,then=(Math.max(0,k-lag)%(lag+1))*3;
    history[now]=q;history[now+1]=v;history[now+2]=bias;
    const command=c.kp*(target-history[then])-(c.law==='P'?0:c.kd*history[then+1])+(c.law==='G'?history[then+2]:0);
    const torque=clamp(command,-effort,effort);
    if(k<duration/dt&&Math.abs(command-torque)>1e-8)saturated+=dt;
    peak=Math.max(peak,Math.sign(target)*(q-target));
    limit=Math.max(limit,q-hi,lo-q);
    peakSpeed=Math.max(peakSpeed,Math.abs(v));peakTorque=Math.max(peakTorque,Math.abs(torque));
    // Leave unstable, highly sensitive trajectories to the primary solver.
    if(!Number.isFinite(q+v)||limit>.08||peakSpeed>50)return null;
    if(k%5===0){
      const pos=c.load?center.map((x,j)=>x+u[j]*cs+w[j]*sn):null;
      samples.push({t:k*dt,q,v,torque,command,pos});
    }
    let a=(torque-bias)/inertia;
    if(q<lo)a=limitAcceleration(a,1,v,lo-q);
    if(q>hi)a=limitAcceleration(a,-1,v,q-hi);
    // No velocity-dependent passive forces, implicitfast reduces to this step.
    v+=dt*a;
    q+=dt*v;
  }
  return {samples,saturated,peak,peakSpeed,limit,peakTorque,effort,target,armature,
    config:c,version:'B93',mass:mass+c.load,dofs:1,quick:true};
}
