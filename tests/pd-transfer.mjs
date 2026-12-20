import test from 'node:test';
import assert from 'node:assert/strict';
import {model} from './helpers/b93.mjs';
import {forward,sub,cross,dot} from '../docs/b93-fk.js';
import {mechanicsRobot} from '../docs/mechanics-b93.js';
import {kneeExperiment} from '../docs/pd-transfer.js';

const robot=mechanicsRobot(model);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,[a,b]);
const knee=model.joints.find(j=>j.name==='left_knee_pitch');

test('固定增益 · B93 左膝附载项按点质量和到转轴的垂距计算',()=>{
  const {joints}=forward(model),{p,axis}=joints[knee.name];
  const perp=cross(sub(joints.left_ankle_pitch.p,p),axis);
  const base=kneeExperiment(robot);
  near(base.total,.025+robot.J);
  near(base.hz,1.59369351179);
  near(base.ratio,.31873870236);
  for(const load of [.1,2,4]){
    const e=kneeExperiment(robot,load);
    near(e.total-base.total,load*dot(perp,perp));
    near(e.kp,base.kp);
    near(e.kd,base.kd);
    near(e.ratio/base.ratio,Math.sqrt(base.total/e.total));
    near(e.hz/base.hz,Math.sqrt(base.total/e.total));
    assert.ok(e.peakTime>base.peakTime);
  }
  assert.throws(()=>kneeExperiment(robot,-1),RangeError);
});

test('带载左膝首峰 · 解析超调幅值与三维回放一致，示例角度在 URDF 限位内',()=>{
  const aim=Math.PI/12;
  for(const load of [0,1.5,4]){
    const e=kneeExperiment(robot,load),t=e.peakTime,r=e.ratio;
    const [drive,leg]=e.at(t);
    assert.ok(drive<aim&&leg>aim);
    near(leg,aim*(1+Math.exp(-Math.PI*r/Math.sqrt(1-r*r))));
    assert.ok(leg>e.at(t-.001)[1]&&leg>e.at(t+.001)[1]);
    for(let i=0;i<=2000;i++){
      const q=e.at(i/1000)[1];
      assert.ok(q>=knee.lower&&q<=knee.upper);
    }
  }
});
