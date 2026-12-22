import {add,sub,dot,cross,mv,mul,rpy,point,boxCorners,forward} from './b93-fk.js';
import {g,rad,push} from './mechanics-math.js?v=eng1';

const {min,max,abs,atan2,hypot,cos,sin,acos,PI}=Math;
const scale=(v,k)=>v.map(x=>k*x);
const clamp=(x,a,b)=>max(a,min(x,b));
const limit=(x,j)=>clamp(x,j.lower,j.upper);
const fmt=(x,n=2)=>Number(x.toFixed(n)).toString().replace('-','−');
const pair=v=>v.map(x=>fmt(x,1)).join(' / ');
const hip='left_hip_pitch',knee='left_knee_pitch',ankle='left_ankle_pitch';
const shoulder='left_shoulder_pitch',elbow='left_elbow_yaw',wrist='left_wrist_yaw';
const zero=[0,0,0];

// The textbook angles are positive towards +X from down. Both left URDF
// axes point towards +Y, so we negate the coordinates AND the torque axes.
// Project Newton-Euler forces at each link COM onto the two active DOFs.
function leftLeg(model,joints){
  const parents=new Map(model.joints.map(j=>[j.child,j.parent]));
  function downstream(child,root){
    for(let p=child;p;p=parents.get(p))if(p===root)return true;
    return false;
  }
  const links=model.links.filter(l=>downstream(l.name,joints[hip].child)).map(l=>{
    const {ixx,ixy,ixz,iyy,iyz,izz}=l.inertia;
    return {...l,distal:downstream(l.name,joints[knee].child),
      I:[ixx,ixy,ixz,ixy,iyy,iyz,ixz,iyz,izz],basis:rpy(l.inertialRPY)};
  });
  function solve(angles,[u,v],ddq,payload){
    const state=forward(model,angles);
    const H=state.joints[hip],K=state.joints[knee],h=scale(H.axis,-1),k=scale(K.axis,-1);
    const M=[[0,0],[0,0]],gravity=[0,0],velocity=[0,0];
    function body(p,mass,distal,I){
      const axes=[h,distal?k:zero],J=[cross(h,sub(p,H.p)),distal?cross(k,sub(p,K.p)):zero];
      const a=add(scale(cross(h,J[0]),u*u),add(scale(cross(h,J[1]),2*u*v),scale(cross(k,J[1]),v*v)));
      const omega=add(scale(h,u),scale(axes[1],v));
      const moment=add(mv(I,scale(cross(h,axes[1]),u*v)),cross(omega,mv(I,omega)));
      for(let i=0;i<2;i++){
        gravity[i]+=mass*g*J[i][2];
        velocity[i]+=mass*dot(J[i],a)+dot(axes[i],moment);
        for(let j=0;j<2;j++)M[i][j]+=mass*dot(J[i],J[j])+dot(axes[i],mv(I,axes[j]));
      }
    }
    for(const l of links){
      const frame=state.links[l.name],R=mul(frame.R,l.basis);
      const Rt=[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]];
      body(frame.com,l.mass,l.distal,mul(mul(R,l.I),Rt));
    }
    if(payload)body(state.joints[ankle].p,payload,true,Array(9).fill(0));
    const inertia=M.map(row=>row[0]*ddq[0]+row[1]*ddq[1]);
    const torque=inertia.map((x,i)=>x+gravity[i]+velocity[i]);
    return {M,gravity,inertia,velocity,torque};
  }
  return {solve,mass:links.filter(l=>l.distal).reduce((m,l)=>m+l.mass,0)};
}

// Project the two zero-pose segment vectors into XZ. The URDF's axes are
// slightly oblique. This planar construction illustrates a posture only.
function planar(joints,base,hinge,end){
  const A=joints[base],B=joints[hinge];
  const segment=([x,,z])=>[hypot(x,z),atan2(x,-z)];
  const [l,a]=segment(sub(B.p,A.p)),[m,b]=segment(sub(end,B.p));
  return function bend(angles,x,z,branch){
    const delta=branch*acos(clamp((x*x+z*z-l*l-m*m)/(2*l*m),-1,1));
    const q=angles[hinge]=limit((b-a-delta)/B.axis[1],B);
    const d=b-a-q*B.axis[1];
    const theta=atan2(x,-z)-atan2(m*sin(d),l+m*cos(d));
    angles[base]=limit((a-theta)/A.axis[1],A);
    return angles[base]*A.axis[1]+q*B.axis[1];
  };
}

// Use only the contact patches with corners on the lowest collision plane.
function sole(frame,boxes){
  const corners=boxes.flatMap(b=>boxCorners(frame,b));
  const z=min(...corners.map(p=>p[2]));
  const xs=corners.filter(p=>p[2]<z+1e-6).map(p=>p[0]);
  return {z,x:(min(...xs)+max(...xs))/2,half:(max(...xs)-min(...xs))/2};
}

export function mechanicsRobot(model){
  const home=forward(model);
  const links=Object.fromEntries(model.links.map(l=>[l.name,l]));
  const joints=Object.fromEntries(model.joints.map(j=>[j.name,{...j,...home.joints[j.name]}]));
  const leg=leftLeg(model,joints),J=leg.solve({},[0,0],[0,0],0).M[1][1];
  const foot=joints.left_ankle_roll.child;
  const sole0=sole(home.links[foot],links[foot].boxes);
  const reference={mass:model.mass,height:home.com[2]-sole0.z,toe:sole0.half};
  // Slight crouch for the illustrative poses, leaving room for a step.
  const hipToAnkle=.915,maxStep=.34;
  const legs=['left','right'].map(side=>{
    const a=side+'_hip_pitch',b=side+'_knee_pitch',c=side+'_ankle_pitch';
    const bend=planar(joints,a,b,joints[c].p);
    return (angles,x,lift)=>{
      const tilt=bend(angles,x+joints[c].p[0]-sole0.x,-hipToAnkle+lift,-1);
      angles[c]=limit(-tilt/joints[c].axis[1],joints[c]);
    };
  });
  function stand(s,left,right,lift=0){
    const angles={};
    legs[0](angles,left-s,lift);
    legs[1](angles,right-s,0);
    return {angles,move:[s,0,hipToAnkle+joints[ankle].p[2]-joints[hip].p[2]]};
  }
  const hand=links[joints[wrist].child];
  const grip=hand.boxes.reduce((a,b)=>a.xyz[2]<b.xyz[2]?a:b).xyz;
  const arm=planar(joints,shoulder,elbow,point(home.links[hand.name],grip));
  return {
    reference,J,leg,
    'motor-sizing'(s,m){
      const k=joints[knee],turn=2*PI/s.ratio;
      const over=[s.load>k.effort?'力矩':'',s.speed>k.velocity?'速度':''].filter(Boolean);
      return {angles:{[knee]:turn},joint:knee,
        detail:'转子一圈，膝轴理论转 '+fmt(turn/rad,1)+'°。请求 '+fmt(s.load)+' N·m、'+fmt(s.speed)+' rad/s，模型上限 '+fmt(k.effort)+' N·m、'+fmt(k.velocity)+' rad/s，'+
          (over.length?over.join('和')+'超限':'两项均在范围内')+'。转子折算惯量为膝下负载的 '+fmt(100*m.inertia/J,1)+'%。'};
    },
    dynamics(s,m){
      const names=[hip,knee],angles={},over=[];
      let clipped=false;
      names.forEach((name,i)=>{
        angles[name]=-m.q[i];
        if(abs(limit(angles[name],joints[name])-angles[name])>1e-9)clipped=true;
      });
      if(clipped)return {angles,joint:knee,detail:'该相位超出教学机器人的角度范围。超限关节停在限位，暂停力矩对照。可点「恢复初值」回到可达轨迹。'};
      const actual=leg.solve(angles,m.dq,m.ddq,s.payload);
      names.forEach((name,i)=>{
        const j=joints[name],label=i?'膝':'髋';
        if(abs(m.dq[i])>j.velocity)over.push(label+'速');
        if(abs(actual.torque[i])>j.effort)over.push(label+'力矩');
      });
      return {angles,joint:knee,detail:'髋 / 膝力矩（N·m）　均匀杆 '+pair(m.torque)+'，教学机器人 '+pair(actual.torque)+'，其中重力项 '+pair(actual.gravity)+'。'+
        (over.length?over.join('、')+'超出模型上限。':'本帧速度和力矩均在模型范围内。')};
    },
    balance(s,r){
      const t=min(1,s.time/s.land),step=r.step?clamp(r.target,-maxStep,maxStep):0;
      const x=clamp(r.at(s.time).x,-maxStep,maxStep);
      const pose=stand(x,step*t*t*(3-2*t),0,step ? .06*sin(PI*t)**2 : 0);
      const compare=push({...s,...reference});
      return {...pose,joint:step&&t>=1?'left_ankle_pitch':'right_ankle_pitch',
        detail:'教学机器人零位 '+fmt(reference.mass)+' kg，质心高 '+fmt(100*reference.height,1)+' cm，支撑半长 '+fmt(reference.toe*100,2)+' cm。同一冲量下，捕获点从 '+fmt(compare.xi0*100,1)+' cm 到当前 '+fmt(compare.at(s.time).xi*100,1)+' cm。'+
          (compare.step?'理想落脚点 '+fmt(compare.target*100,1)+' cm。':'捕获点在脚内。')};
    },
    wbc(s,r){
      const pose=stand(r.s,s.half,-s.half);
      arm(pose.angles,r.a+joints[hip].p[0]-joints[shoulder].p[0],-.20,1);
      const world=forward(model,pose.angles,zero,pose.move);
      const x0=joints[hip].p[0],handX=point(world.links[hand.name],grip)[0]-x0;
      const cop=(model.mass*(world.com[0]-x0)+s.load*handX)/(model.mass+s.load);
      return {...pose,joint:shoulder,
        detail:'左手前后位置　教学解 '+fmt(100*r.hand,1)+' cm，教学机器人 '+fmt(100*handX,1)+' cm。用机身质量 '+fmt(model.mass)+' kg 和手部负载重算，静态压力中心 '+fmt(100*cop,1)+' cm，'+
          (abs(cop)>.9*s.half?'未满足':'满足')+'双脚各留 5% 的约束。'};
    }
  };
}
