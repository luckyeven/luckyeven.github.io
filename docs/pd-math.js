// BeyondMimic, G1 simulation presets. Commit 9db9158, robots/g1.py.
// Entries sharing an actuator label also share the nominal effort cap here.
// J is the joint-side armature (kg m²), already reflected through the reducer.
export const groups=[
  {name:'膝、髋横滚', model:'7520_22', J:.025101925, effort:139},
  {name:'髋俯仰、髋偏航、腰偏航', model:'7520_14', J:.010177520, effort:88},
  {name:'踝与腰的俯仰、横滚', model:'5020 × 2', J:2*.003609725, effort:50},
  {name:'肩、肘、腕横滚', model:'5020', J:.003609725, effort:25},
  {name:'腕俯仰、腕偏航', model:'4010', J:.00425, effort:5}
];
function positive(...args){
  if(!args.every(x=>Number.isFinite(x)&&x>0))throw RangeError('惯量、频率、刚度与力矩上限必须是有限正数');
}
function nonnegative(...args){
  if(!args.every(x=>Number.isFinite(x)&&x>=0))throw RangeError('阻尼和时间必须是非负有限数');
}
export function gains(J,hz=10,zeta=2){
  positive(J,hz);nonnegative(zeta);
  const omega=2*Math.PI*hz;
  return {omega,kp:J*omega**2,kd:2*zeta*J*omega};
}
export function scale(effort,kp){
  positive(effort,kp);
  return .25*effort/kp;
}
export function reflected(rotor,ratio){
  positive(rotor,ratio);
  return rotor*ratio**2;
}
// Constant target from rest. Exact continuous solution avoids an integration
// step masquerading as overshoot. No gravity, friction, delay or saturation.
export function step(J,kp,kd,target,t){
  positive(J,kp);nonnegative(kd,t);
  if(!Number.isFinite(target))throw RangeError('角度无效');
  const w2=kp/J, a=kd/(2*J), delta=a*a-w2;
  // Normalized error and its negative derivative.
  let e,dq;
  if(Math.abs(delta)<1e-10*w2){
    const f=Math.exp(-a*t);
    e=f*(1+a*t);dq=f*w2*t;
  }else if(delta<0){
    const b=Math.sqrt(-delta), s=Math.sin(b*t)/b, f=Math.exp(-a*t);
    e=f*(Math.cos(b*t)+a*s);dq=f*w2*s;
  }else{
    const b=Math.sqrt(delta),slow=-w2/(a+b),fast=-a-b;
    const u=Math.exp(slow*t),v=Math.exp(fast*t);
    e=(slow*v-fast*u)/(2*b);
    dq=w2*(u-v)/(2*b);
  }
  const q=target*(1-e),v=target*dq,p=kp*target*e,d=-kd*v;
  return {q,v,p,d,tau:p+d};
}

// Recover closed-loop natural frequency and damping at a fixed reflected inertia.
export function tuning(J,kp,kd){
  positive(J,kp);nonnegative(kd);
  const omega=Math.sqrt(kp/J),critical=2*J*omega;
  const ratio=kd/critical;
  return {omega,hz:omega/(2*Math.PI),critical,zeta:Math.abs(ratio-1)<1e-14?1:ratio};
}

// Search only the first increasing branch. Normalized time x = ωₙ t avoids
// depending on the animation duration or sampling frequency.
export function responseMetrics(J,kp,kd){
  const {omega,zeta}=tuning(J,kp,kd);
  const beta=zeta<1?Math.sqrt((1-zeta)*(1+zeta)):0;
  const overshoot=beta?100*Math.exp(-Math.PI*zeta/beta):0;
  let lo=0,hi=beta?Math.min(4,Math.PI/beta):6*(1+zeta);
  for(let n=0;n<52;n++){
    const mid=(lo+hi)/2;
    if(step(1,1,2*zeta,1,mid).q<.9)lo=mid;
    else hi=mid;
  }
  return {overshoot,t90:hi/omega};
}
