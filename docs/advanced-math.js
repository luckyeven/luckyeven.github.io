// Deterministic, dimensioned teaching models. Inputs are bounded by the corresponding lab controls.
import {forward,boxCorners} from './b93-fk.js';
const {sin,cos,PI,sqrt,abs,sign,atan2,acos,hypot,log}=Math;
const tau=2*PI;
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const sum=a=>a.reduce((p,q)=>p+q,0);
const dot=(a,b)=>sum(a.map((v,i)=>v*b[i]));
const clip=(x,l,h)=>Math.min(h,Math.max(l,x));

export function velocity({bias,slip,noise,guard}){
  let imu=0,hat=0,P=.04;
  return seq(401,i=>{
    const t=i/100,truth=.35*(1-cos(t*PI)),on=i%100<65;
    const slide=on&&i>=210&&i<245;
    const v=truth-(slide?slip:0)+.015*sin(i*1.48);
    if(i){
      const dv=truth-.35*(1-cos((i-1)*PI/100))+bias*.01;
      imu+=dv;hat+=dv;P+=.000004;
    }
    const innovation=v-hat;
    const used=on&&!(guard&&slide);
    const gain=used?P/(P+noise**2):0;
    hat+=gain*innovation;P*=1-gain;
    return {t,imu,truth,hat,on,slide,innovation,used,gain,P};
  });
}

// Recent displacement relative to the reference trajectory, in a co-moving frame.
export function positionError(rows,i,key){
  let dx=0;
  for(let k=Math.max(1,i-49);k<=i;k++){
    const a=rows[k-1],b=rows[k];
    dx+=(b.t-a.t)*((a[key]-a.truth)+(b[key]-b.truth))/2;
  }
  return dx;
}

// 1-D unscented measurement update. Cubic compliance is illustrative, not an identified gearbox.
export const twist=u=>2*u+.02*u**3; // mrad
export function ukf({prior,sigma,noise,trueTorque}){
  const x=[prior-sqrt(3)*sigma,prior,prior+sqrt(3)*sigma],w=[1/6,2/3,1/6];
  const y=x.map(twist),mean=dot(w,y);
  const S=noise**2+dot(w,y.map(v=>(v-mean)**2));
  const C=dot(w,x.map((v,i)=>(v-prior)*(y[i]-mean)));
  const gain=C/S,obs=twist(trueTorque);
  const H=2+.06*prior**2;
  return {x,y,obs,mean,S,C,gain,post:prior+gain*(obs-mean),sd:sqrt(Math.max(0,sigma**2-gain*C)),
    ekf:prior+sigma**2*H/(H**2*sigma**2+noise**2)*(obs-twist(prior))};
}
export function ukfSeries(p){
  return seq(101,i=>{
    const trueTorque=9*Math.sin(i*PI/100);
    return {t:i/100,trueTorque,...ukf({...p,trueTorque})};
  });
}

// Sagittal plane. Positive x forward, z up. Each thigh and shank has length L.
export function leg(hip,target,L){
  const dx=target[0]-hip[0],dz=target[1]-hip[1],dist=hypot(dx,dz);
  const b=acos(clip(dist/(2*L),0,1));
  const a=atan2(dx,-dz)+b;
  const endpoint=(from,q)=>[from[0]+L*sin(q),from[1]-L*cos(q)];
  const knee=endpoint(hip,a),foot=endpoint(knee,a-2*b);
  return {hip,knee,foot,a,k:2*b,miss:Math.max(0,dist-2*L)};
}
export function stride({length,scale,lock}){
  const delta=.34;
  let total=0,last=null;
  return seq(201,i=>{
    const t=i/100,x=delta*(t-.5),h=.77+.015*cos(t*tau);
    const rh=[x*length,h*length],hh=[x,h];
    const legs=[0,1].map(j=>{
      const step=2*Math.floor((t-j)/2)+j;
      const phase=t-step,on=phase<1,s=Math.max(0,phase-1);
      const xf=step*delta+delta*(1-cos(PI*s)),zf=.1*sin(PI*s)**2;
      const raw=rh[0]+scale*(xf-x);
      const entry=step*delta*length+(scale-length)*delta/2;
      // Blend the correction across swing so touchdown uses the next stance anchor.
      const target=[raw+lock*((on?entry:entry+length*delta*(1-cos(PI*s)))-raw),zf*scale];
      return {on,target,human:leg(hh,[xf,zf],.43),robot:leg(rh,target,.43*length)};
    });
    const id=Math.floor(t)%2;
    const slip=last?abs(legs[last.id].robot.foot[0]-last.x)*1000:0;
    last={id,x:legs[id].robot.foot[0]};
    total+=slip;
    return {t,legs,id,slip,total,miss:legs[id].robot.miss*1000};
  });
}

// The planar angle a points forward from -Z. B93 hip pitch is +Y on the
// left and -Y on the right. Both knees and ankles turn mainly about +Y.
export function strideAngles({legs}){
  const angles={};
  for(const [i,side] of ['left','right'].entries()){
    const {a,k}=legs[i].robot;
    angles[side+'_hip_pitch']=i?a:-a;
    angles[side+'_knee_pitch']=k;
    angles[side+'_ankle_pitch']=a-k;
  }
  return angles;
}

// Compare the same support ankle between consecutive frames, even on the
// handover frame. A base translation can lock its X coordinate, not its 3-D pose.
export function b93Stride(model,rows){
  const feet=['L_FOOT','R_FOOT'].map(name=>model.links.find(l=>l.name===name));
  const centre=(rows[0].legs[0].robot.hip[0]+rows.at(-1).legs[0].robot.hip[0])/2;
  let last=null,travel=0,correctedTravel=0,correction=0;
  return rows.map(row=>{
    const angles=strideAngles(row),bounded={};
    for(const {name,lower,upper} of model.joints){
      if(name in angles)bounded[name]=clip(angles[name],lower,upper);
    }
    const x=row.legs[0].robot.hip[0]-centre;
    const {links}=forward(model,bounded,undefined,[x,0,0]);
    const ankle=feet.map(l=>links[l.name].p[0]);
    const floor=Math.min(...feet.flatMap(l=>l.boxes.flatMap(b=>boxCorners(links[l.name],b).map(v=>v[2]))));
    if(last){
      const dx=ankle[last.id]-last.x;
      travel+=abs(dx);
      correction-=dx;
      correctedTravel+=abs(ankle[last.id]+correction-last.corrected);
    }
    last={id:row.id,x:ankle[row.id],corrected:ankle[row.id]+correction};
    return {angles,x,z:-floor,travel,correctedTravel,correction,joint:(row.id?'right':'left')+'_ankle_pitch'};
  });
}

// One FIFO per transport. The parameter is the entire reserved service time for one sample.
export function timing({can,ec,spike,drop}){
  function path(cost){
    let free=0,arrival=0,latest=-1;
    const events=seq(60,i=>{
      const ready=i+.05+(i%20===14?spike:0);
      const start=Math.max(free,ready);
      free=start+cost;
      return {i,ready,start,end:free,lost:!!drop&&i===33};
    });
    return seq(60,i=>{
      const tick=i+.9;
      while(arrival<60&&events[arrival].end<=tick){
        if(!events[arrival].lost)latest=arrival;
        arrival++;
      }
      return {...events[i],tick,latest,age:latest<0?null:tick-latest};
    });
  }
  const a=path(can),b=path(ec);
  return a.map((A,i)=>({t:A.tick,A,B:b[i],can:A.age,ec:b[i].age}));
}

// Illustrative constant-speed encoder, sampled at integral milliseconds.
// At startup there is no angle to render until the first packet arrives.
export function encoderSample(row,channel){
  const ms=channel?row[channel].latest:row.t;
  return ms<0?null:{angle:.005*ms,error:.005*(row.t-ms)};
}

function solve(M,r){
  const f=M.map((row,i)=>[...row,r[i]]);
  for(let k=0;k<f.length;k++){
    let p=k;
    for(let j=k+1;j<f.length;j++)if(abs(f[j][k])>abs(f[p][k]))p=j;
    [f[p],f[k]]=[f[k],f[p]];
    const a=f[k][k];if(abs(a)<1e-10)throw RangeError('激励矩阵缺秩');
    f[k]=f[k].map(x=>x/a);
    for(let j=0;j<f.length;j++)if(j!==k)f[j]=f[j].map((x,i)=>x-f[j][k]*f[k][i]);
  }
  return f.map(row=>row.at(-1));
}
export function identify({kt,friction,noise,gap}){
  const n=6;
  const current=[-8,-5,-2,2,5,8];
  const load=current.map((v,i)=>kt*v+.03+noise/n*sin(i*4));
  const K=dot(current,load)/dot(current,current);
  const offset=sum(load)/load.length;
  let follower=0;
  const data=seq(241,i=>{
    const t=i/120;
    const theta=.27*sin(t*tau),v=.27*tau*cos(t*tau),acc=-tau*tau*theta;
    const drive=[sign(v),v,acc];
    const truth=dot(drive,[friction,.12,.046]);
    const amp=(truth+noise*sin(i*2.3))/(n*kt);
    const u=n*K*amp;
    follower=clip(follower,theta-gap/2000,theta+gap/2000);
    return {t,theta,follower,v,amp,drive,u,truth};
  });
  const used=data.filter(x=>abs(x.v)>.1&&x.t<1);
  const cols=seq(3,k=>used.map(x=>x.drive[k]));
  const coeff=solve(cols.map(a=>cols.map(b=>dot(a,b))),cols.map(c=>dot(c,used.map(x=>x.u))));
  for(const row of data)row.fit=dot(row.drive,coeff);
  const validation=data.filter(x=>x.t>=1&&abs(x.v)>.1);
  const rmse=sqrt(sum(validation.map(x=>(x.u-x.fit)**2))/validation.length);
  return data.map(x=>({...x,coeff,rmse,K,offset}));
}

export function advantages(reward,values,gamma=.99,lambda=.95){
  let a=0;
  const out=[];
  for(let i=reward.length-1;i>=0;i--){
    a=reward[i]+gamma*values[i+1]-values[i]+gamma*lambda*a;
    out.unshift(a);
  }
  return out;
}
export function training({shift,std,clipSize,valueError}){
  const actions=[-.9,-.4,-.15,.2,.45,.85];
  const values=[.6,.5,.7,.5,.3,.2,0];
  const A=advantages([0,-.25,.05,.1,.25,.55],values);
  return seq(101,i=>{
    const t=i/100,mu=t*shift,s=.5*(1-t)+std*t;
    const kl=log(s/.5)+(.25+mu**2)/(2*s*s)-.5;
    const entropy=.5*log(2*PI*Math.E*s*s);
    const r=actions.map(a=>.5/s*Math.exp(.5*((a/.5)**2-((a-mu)/s)**2)));
    const raw=r.map((a,j)=>a*A[j]),limited=r.map((a,j)=>clip(a,1-clipSize,1+clipSize)*A[j]);
    const loss=sum(A.map(a=>(t*valueError-a)**2))/A.length;
    return {t,mu,s,kl,entropy,A,r,loss,out:r.filter(a=>abs(a-1)>clipSize+1e-12).length,
      blocked:raw.filter((a,j)=>a>limited[j]+1e-12).length,
      surrogate:sum(raw.map((a,j)=>Math.min(a,limited[j])))/r.length};
  });
}

// Scalar residual x'=a*x+0.25*u; u=-k*x. Differentiate 1/2 sum_{i=1}^H x_i^2.
export function imagine({horizon,k,a}){
  const rho=a-.25*k;
  const rows=seq(horizon+1,t=>({t,x:rho**t,truth:(.92-.25*k)**t}));
  let adj=0,grad=0,loss=0;
  for(let i=horizon;i>=0;i--){
    const r=rows[i];
    r.part=i===horizon?0:-.25*r.x*adj;
    if(i)loss+=r.x*r.x/2;
    grad+=r.part;
    adj=(i?r.x:0)+rho*adj;
    Object.assign(r,{adj,grad,loss});
  }
  return rows;
}
