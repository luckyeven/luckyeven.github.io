// Bridges for the small scalar labs. Keep their original measurements and
// assumptions separate from the positions shown on the output-space URDF.
import {bindB93} from './b93-lesson.js';
import {timeline,soleBounds,legPoint,gaitLab} from './b93-exercises.js?v=edit2';
import {forward,sub} from './b93-fk.js';
import {RAD,createSampler,poseFromFrame} from './b93-model.js?v=8';
const knee='left_knee_pitch',hip='left_hip_pitch';
const deg=r=>+(r/RAD).toFixed(1)+'°',mm=r=>+(r*1000).toFixed(1);
export function responsePreview(host){
  const show=bindB93(host,{title:'在左膝回放阶跃响应',camera:'left',joint:knee,
    note:'教学机器人左膝按上图算出的角度运动。误差和饱和时间仍按台架的惯量与力矩上限计算。'});
  let samples=[0];
  const replay=timeline(host,'响应进度',phase=>{
    const k=Math.round((samples.length-1)*phase);
    show({angles:{[knee]:samples[k]},detail:(k*.005).toFixed(3)+' s　原始响应 '+deg(samples[k])+'\n与 1 rad 目标相差 '+deg(1-samples[k])});
  },.1,()=>Math.max(.1,(samples.length-1)*.005));
  return values=>{samples=values;replay.paint();};
}
export function samplingPreview(host,guard){
  const sample=createSampler(),pose=poseFromFrame(),ref=poseFromFrame();
  let m,ms,limit;
  const show=bindB93(host,{title:guard==='delay'?'传输延迟引起的左膝角度误差':guard?'反馈超时期间的左膝角度变化':'比较连续步态与策略采样',joint:knee,camera:'left',
    note:guard==='delay'?'对比同一步态在延迟前后的膝角。上图假设关节匀速转动，回放中的角速度会随步态变化。':guard?'下图回看最近一次反馈的示例姿态。超时判断与参数沿用上图，未连接执行器。':'按策略周期采样教学机器人的行走轨迹。下一次采样前保持上一次的数值，采样越慢，曲线上的台阶越明显。',
    setup(model){m=model;control.paint();}});
  const control=timeline(host,'对照时刻',t=>{
    if(!m||ms===undefined)return;
    const clip=m.motion.walk,i=m.joints.findIndex(j=>j.name===knee);
    const now=t*clip.period,dt=ms/1000;
    const prev=guard?now-dt:Math.floor(now/dt)*dt;
    sample(clip,t,ref);sample(clip,prev/clip.period,pose);
    show({...pose,detail:(guard==='delay'?'延迟 ':guard?(ms>limit?'超时 · ':'在时限内 · '):'采样间隔 ')+ms+' ms\n当前 '+deg(ref.q[i])+'　'+(guard?'反馈':'采样')+deg(pose.q[i])+'　差值 '+deg(ref.q[i]-pose.q[i])});
  },.28,()=>1.12);
  return (value,threshold)=>{ms=value;limit=threshold;control.paint();};
}
export function excitationPreview(host){
  let dynamic=false;
  const show=bindB93(host,{title:'对照两种激励的关节行程',joint:knee,camera:'left',
    note:'对上方速度曲线积分。恒速和变速实验分别从 0 和 0.5 rad 起步。扭矩是教学合成值，模型仅展示运动。'});
  const control=timeline(host,'激励进度',t=>{
    const a=2*Math.PI*t;
    const q=dynamic?.5+Math.sin(a)/Math.PI:2*Math.min(t,1-t);
    const v=dynamic?2*Math.cos(a):(t<.5?2:-2);
    show({angles:{[knee]:q},detail:'时刻 '+t.toFixed(3)+' s　速度 '+v.toFixed(2)+' rad/s\n'+(dynamic?'变速段能激发惯性项。':'恒速段加速度为零，换向点除外。')});
  },.18,()=>1);
  return value=>{dynamic=value;control.paint();};
}
export function capturePreview(host){
  let model,h,v;
  const show=bindB93(host,{title:'用双脚碰撞盒核对前后范围',joint:'left_ankle_pitch',camera:'left',
    note:'教学机器人保持零位。根据给定速度和模型质心高度，用线性倒立摆估算捕获点 ξ。双脚碰撞盒的投影只表示几何范围，无法判定实机是否稳定。',
    setup(m){model=m;draw();}});
  function draw(){
    if(!model||h===undefined)return;
    const fk=forward(model),feet=['L_FOOT','R_FOOT'].map(f=>soleBounds(model,fk,f)[0]);
    const min=Math.min(...feet.map(b=>b[0])),max=Math.max(...feet.map(b=>b[1]));
    const capture=fk.com[0]+v*Math.sqrt(fk.com[2]/9.81);
    show({detail:'质心高度 '+fk.com[2].toFixed(3)+' m，前后范围 '+mm(min)+' 至 '+mm(max)+' mm\n按模型高度估计 ξ = '+mm(capture)+' mm，'+(capture>=min&&capture<=max?'在范围内':'超出范围')+'。按上图高度计算的偏移为 '+mm(v*Math.sqrt(h/9.81))+' mm。'});
  }
  return (height,velocity)=>{h=height;v=velocity;draw();};
}
// Only add a scene to a paper when its teaching variables describe a pose
// or measurable geometric quantity. The paper's robot and results stay intact.
export function paperPreview(box,key){
  const base={title:'教学机器人对照实验',note:'下方用教学机器人的参数重算，论文中的测量结果请查阅原文。'};
  if(['phase','clock'].includes(key)){
    return gaitLab(box,key);
  }
  if(key==='delay'){
    const feed=samplingPreview(box,'delay');
    return values=>feed(values[0],values[1]);
  }
  const specs={
    kinematics:['左膝角度与实际踝位移',knee],tracking:['切换整机航向，辨认前向轴',null],
    smooth:['将扰动集中到左膝',knee],route:['根据指令估计航向变化',null],goal:['观察到站航向偏差',null],
    energy:['按当前模型质量计算运输成本',null],
    timing:['把移动距离换算成脚长','left_ankle_pitch'],slip:['几何尺度与滑移距离','left_ankle_pitch'],
    terrain:['脚缘余量与足底长度','left_ankle_pitch'],
    load:['按教学机器人的质量计算','waist_pitch'],support:['比较足底投影和踏面','left_ankle_pitch'],
    residual:['将动作修正送到髋关节',hip],push:['采用教学机器人零位时的质心高度','waist_roll']
  };
  if(!Object.hasOwn(specs,key))return;
  let data,model;
  const [title,joint]=specs[key],show=bindB93(box,{...base,title,joint,
    setup(m){model=m;draw();}});
  function draw(){
    if(!data||!model)return;
    const [x,y,z]=data,zero=forward(model);
    if(key==='smooth'){
      show({angles:{[knee]:.45+y*z},detail:'假设动作差全部落在左膝，从 0.45 rad 增加 '+deg(y*z)+'。多轴同时变化时，这个范数不能确定各关节的角度。'});
    }else if(key==='route'){
      show({rot:[0,0,z],detail:'按恒定角速度指令回放 1 秒后的朝向，转过 '+deg(z)+'。不模拟直行或侧移。'});
    }else if(key==='goal'){
      show({rot:[0,0,y*RAD],detail:'只显示 '+y+'° 的偏航误差。按当前标记半径，对应弦长 '+mm(2*z*Math.abs(Math.sin(y*RAD/2)))+' mm。'});
    }else if(key==='energy'){
      show({detail:'模型质量 '+model.mass.toFixed(2)+' kg。给定相同正功与距离，按模型质量计算的正机械运输成本为 '+(x/(model.mass*9.81*z)).toFixed(3)+'。不代表实测能耗。'});
    }else if(['timing','slip','terrain'].includes(key)){
      const [lo,hi]=soleBounds(model,zero)[0],length=hi-lo;
      const delta=key==='timing'?(x+y)*z/1000:key==='slip'?Math.abs(x-y)*z:x*y/1000;
      show({detail:'左脚碰撞盒前后投影长 '+mm(length)+' mm。上图距离 '+mm(delta)+' mm，约为脚长的 '+(delta/length*100).toFixed(1)+'%。'});
    }else if(key==='tracking'){
      const a=z*RAD;
      show({rot:[0,0,a],detail:'世界坐标的偏移在机身前向投影为 '+mm(x*Math.cos(a)+y*Math.sin(a))+' mm，左向 '+mm(-x*Math.sin(a)+y*Math.cos(a))+' mm。'});
    }else if(key==='kinematics'){
      const start=legPoint(model,[0,.5]),end=legPoint(model,[0,.5+y]);
      const r=Math.hypot(...start.cols[1]);
      show({angles:end.angles,detail:'从左膝 0.5 rad 起，实际力臂 '+mm(r)+' mm。踝点移动 '+mm(Math.hypot(...sub(end.p,start.p)))+' mm。上方可调力臂的线性估计为 '+mm(Math.abs(x*y))+' mm。'});
    }else if(key==='residual'){
      const j=model.joints.find(j=>j.name===hip);
      show({angles:{[hip]:x+y*z},detail:'合成目标 '+deg(x+y*z)+'，模型范围 '+deg(j.lower)+' 至 '+deg(j.upper)+'。'});
    }else if(key==='support'){
      const [lo,hi]=soleBounds(model,zero)[1],width=100*(hi-lo);
      show({detail:'零位左足碰撞盒的横向投影 '+width.toFixed(1)+' cm。按此宽度替换上图假设，窄侧余量 '+((x-width)/2-Math.abs(z)).toFixed(1)+' cm。'});
    }else if(key==='load'){
      show({detail:'模型质量 '+model.mass.toFixed(2)+' kg。相同外力和高度下，静力矩平衡所需的压力中心偏移量为 '+mm(Math.abs(x*y)/(model.mass*9.81))+' mm。'});
    }else if(key==='push'){
      const h=zero.com[2],omega=Math.sqrt(9.81/h);
      show({detail:'零位质心高度 '+h.toFixed(3)+' m。在同一线性倒立摆假设下，等待 '+z+' ms 后偏移 '+mm(y/omega*Math.exp(omega*z/1000))+' mm。'});
    }
  }
  return values=>{data=values;draw();};
}
