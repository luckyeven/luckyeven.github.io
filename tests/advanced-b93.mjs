import test from 'node:test';
import assert from 'node:assert/strict';
import {stride,strideAngles,b93Stride,positionError,velocity,twist,timing,encoderSample} from '../docs/advanced-math.js';
import {faultPose,logAxis,trace} from '../docs/diagnose-math.js';
import {axis} from '../docs/twin-math.js';
import {transfer} from '../docs/b93-transfer.js';
import {boundedPose} from '../docs/b93-lesson.js';
import {boxCorners,forward} from '../docs/b93-fk.js';
import {model} from './helpers/b93.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);

test('平面正前向为 +X，左右髋俯仰反向，膝与踝保持相同的局部正方向',()=>{
  for(const row of stride({length:.8,scale:1,lock:0})){
    const q=strideAngles(row);
    for(const [i,side] of ['left','right'].entries()){
      const {robot:{a,k}}=row.legs[i];
      near(q[side+'_hip_pitch'],i?a:-a);
      near(q[side+'_knee_pitch'],k);
      near(-a+k+q[side+'_ankle_pitch'],0);
    }
  }
});

test('实验机支撑踝锁定使用限幅后的实际运动链，换脚帧仍比较同一踝，足部碰撞几何贴地',()=>{
  const feet=model.links.filter(l=>l.name.endsWith('_FOOT'));
  for(const params of [{length:.8,scale:1,lock:0},{length:.6,scale:1.45,lock:0},{length:.8,scale:1,lock:1}]){
    const rows=stride(params),frames=b93Stride(model,rows);
    let prev,limited=0,travel=0;
    for(const {joint,angles,x,z,correction,correctedTravel,travel:calculated} of frames){
      const pose=boundedPose(model,{angles});
      limited+=pose.limited.length;
      const q=Object.fromEntries(model.joints.map(({name},i)=>[name,pose.q[i]]));
      const state=forward(model,q,undefined,[x+correction,0,z]);
      near(Math.min(...feet.flatMap(l=>l.boxes.flatMap(b=>boxCorners(state.links[l.name],b).map(p=>p[2])))),0);
      if(prev){
        near(state.joints[prev.joint].p[0],prev.x);
        travel+=Math.abs(correction-prev.correction);
      }
      near(calculated,travel);
      near(correctedTravel,0);
      prev={joint,x:state.joints[joint].p[0],correction};
    }
    assert.ok(travel>0);
    if(params.lock)near(rows.at(-1).total,0);
    if(params.scale===1.45)assert.ok(limited>0);
  }
});

test('基座位移只积分本帧之前最近半秒的速度误差，扭转角仍以 mrad 计算',()=>{
  const rows=velocity({bias:.08,slip:.3,guard:0,noise:.04});
  near(positionError(rows,0,'hat'),0);
  near(positionError(rows,20,'imu'),.08*.2**2/2);
  near(positionError(rows,400,'imu'),.08*3.75*.5);
  near(positionError(rows,400,'truth'),0);
  assert.ok(positionError(rows,226,'hat')<0);
  near(twist(9),32.58);
});

test('1 kHz 反馈严格取已送达的帧，丢失与启动空窗不会被补成零角',()=>{
  const rows=timing({can:.72,ec:.25,spike:.36,drop:1});
  for(const row of rows)for(const [key,age] of [['A',row.can],['B',row.ec]]){
    const {angle,error}=encoderSample(row,key);
    near(error,.005*age);near(angle+error,.005*row.t);
  }
  near(encoderSample(rows[33],'A').angle,.005*32);
  const first=timing({can:1.1,ec:.25,spike:0,drop:0})[0];
  assert.equal(encoderSample(first,'A'),null);
});

test('故障原设置与对照组复用同一帧，角度与掩码、统计量、电机槽位互不混用',()=>{
  const row=trace('mismatch').rows[10];
  const raw=faultPose('mismatch',row,false),fixed=faultPose('mismatch',row,true);
  near(raw.angles.left_knee_pitch,row[3]);near(fixed.angles.left_knee_pitch,row[4]);
  near(raw.angles.right_knee_pitch,fixed.angles.left_knee_pitch);
  const vibrating=trace('vibration').rows[0];
  near(faultPose('vibration',vibrating,false).angles.left_knee_pitch,.44);
  const start=trace('start').rows[0];
  near(faultPose('start',start,false).angles.left_hip_pitch,.08);
  near(faultPose('start',start,true).angles.left_hip_pitch,0);
  const yaw=trace('yaw').rows;
  near(faultPose('yaw',yaw.at(-1),true).rot[2],0);
  near(faultPose('yaw',yaw[100],false).rot[2],.01/Math.tan(Math.PI/160));
  const amp=trace('amp').rows[9];
  near(faultPose('amp',amp,false).angles.left_knee_pitch,amp[4]);
  near(faultPose('amp',amp,true).angles.left_knee_pitch,amp[3]);
  const ankle=trace('ankle').rows[40];
  for(const fixed of [false,true]){
    const {angles}=faultPose('ankle',ankle,fixed);
    near(angles.left_ankle_pitch,ankle[fixed?2:1]*Math.PI/180);
    near(angles.left_ankle_roll,ankle[fixed?8:7]*Math.PI/180);
  }
  assert.equal(faultPose('bus',trace('bus').rows[1],false),null);
});

test('双日志区分 31 个实验机轴、29 个台架主轴和未知名称，包括右髋与腕的反号',()=>{
  const joints=model.joints.map(({name})=>({name,lower:-1,upper:1}));
  for(const {name} of joints)assert.deepEqual(logAxis(joints,name),{joint:name,sign:1});
  for(const [i,entry] of axis.entries()){
    const q=Array(29).fill(0);q[i]=.2;
    const {pose,index}=transfer(joints,q,i);
    assert.deepEqual(logAxis(joints,entry),{joint:joints[index].name,sign:pose[index]/.2});
  }
  assert.deepEqual(logAxis(joints,'R_HIP_P'),{joint:'right_hip_pitch',sign:-1});
  assert.deepEqual(logAxis(joints,'L_WRIST_Y'),{joint:'left_wrist_roll',sign:-1});
  for(const name of ['knee','__proto__','', 'constructor'])assert.equal(logAxis(joints,name),null);
});
