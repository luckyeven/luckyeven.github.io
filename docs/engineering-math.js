// 与策略回放共用一份控制参数。并联轴按训练配置读取等效限值。
import {axes as playAxes} from './b93-play-control.js?v=674200';

import {add,sub,cross,dot,rotation,mv} from './b93-fk.js';
const times=(v,k)=>v.map(x=>x*k);
const turn=(axis,angle,v)=>mv(rotation(axis,angle),v);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// B93 neutral assembly branch. Geometry in mm, all angles in rad.
// Each motor rotates the neutral crank in the plane normal to its own axis.
export function closure(g,q){
  if(q.length!==2 || !q.every((x,i)=>Number.isFinite(x)&&x>=g.q_min[i]-1e-9&&x<=g.q_max[i]+1e-9))
    throw RangeError('输出角超出几何计算区间');
  const [a,b]=g.output_axes,pivot=g.pivot_mm;
  const second=turn(a,q[0],b);
  const rods=g.motors.map((id,i)=>{
    const arm=turn(a,q[0],turn(b,q[1],sub(g.platform_ball_mm[i],pivot)));
    const tip=add(pivot,arm),motor=g.motor_mm[i],u=g.motor_axes[i],c=g.crank_ball_mm[i];
    const hub=add(motor,times(u,dot(sub(c,motor),u)));
    const v=sub(c,hub),w=sub(tip,hub);
    const ca=dot(w,v),sa=dot(w,cross(u,v));
    const ratio=(dot(v,v)+dot(w,w)-g.rod_mm[i]**2)/(2*Math.hypot(ca,sa));
    if(!(Math.abs(ratio)<1-1e-12))throw RangeError('该姿态无非奇异闭合解');
    const theta=wrap(Math.atan2(sa,ca)+g.branch[i]*Math.acos(ratio));
    const crank=add(hub,turn(u,theta,v));
    const rod=sub(tip,crank),length=Math.hypot(...rod);
    const lever=dot(rod,cross(u,sub(crank,hub)));
    if(Math.abs(lever)<1e-9)throw RangeError('曲柄接近死点');
    const jac=[a,second].map(axis=>dot(rod,cross(axis,arm))/lever);
    const outside=g.shaft_min!=null&&(theta<g.shaft_min[i]||theta>g.shaft_max[i]);
    return {id,hub,crank,motor,tip,length,theta,jac,outside};
  });
  const [[r,s],[t,u]]=rods.map(m=>m.jac);
  const det=r*u-s*t,trace=r*r+s*s+t*t+u*u;
  if(Math.abs(det)<1e-9)throw RangeError('当前映射奇异');
  const condition=(trace+Math.sqrt(Math.max(0,trace**2-4*det**2)))/(2*Math.abs(det));
  return {rods,pivot,condition,residual:Math.max(...rods.map((m,i)=>Math.abs(m.length-g.rod_mm[i])))};
}

export function driveInfo(model,data,profile=playAxes){
  const control=new Map(profile.map(a=>[a[0],a]));
  if(control.size!==profile.length||control.size!==model.joints.length)throw Error('关节控制表有重复或缺项');
  const used=new Set();
  const rows=model.joints.map((j,i)=>{
    const ax=data.axes[j.name],drive=data.drives[ax?.model];
    if(!drive||!ax.motors.every(id=>drive.modules.includes(id)))throw Error('驱动表与模型不一致');
    const group=data.parallel[ax.transmission];
    if(group?!group.joint_names.includes(j.name):ax.transmission!=='direct')throw Error('传动映射不一致');
    ax.motors.forEach(m=>used.add(m));
    const link=model.links.find(l=>l.name===j.child);
    const [,,,trainingEffort,kp,kd]=control.get(j.name)??[];
    if(![drive.s2,drive.peak,trainingEffort,kp,kd].every(x=>Number.isFinite(x)&&x>0)
      ||drive.s2>drive.peak||(!group&&trainingEffort>drive.peak+1e-6))
      throw Error('模组与控制参数不匹配 '+j.name);
    return {...j,...ax,drive,index:i,link,trainingEffort,kp,kd};
  });
  if(used.size!==31||data.revision!=='B93'||Math.abs(data.simulation.mass_kg-model.mass)>1e-5)throw Error('模型与工程记录版本不符');
  return rows;
}

export function driveCsv(rows){
  return ['joint,parent,child,model,motors,transmission,min_rad,max_rad,urdf_effort_Nm,urdf_velocity_rad_s,link_mass_kg,locked_tree_kg_m2,armature_sim_kg_m2,motor_rated_S2_Nm,motor_peak_Nm,training_effort_Nm,training_kp_Nm_per_rad,training_kd_Nm_s_per_rad',
    ...rows.map(j=>[j.name,j.parent,j.child,j.model,j.motors.join('+'),j.transmission,j.lower,j.upper,
      j.effort,j.velocity,j.link.mass,j.locked,j.armature,j.drive.s2,j.drive.peak,j.trainingEffort,j.kp,j.kd].join(','))
  ].join('\r\n');
}
