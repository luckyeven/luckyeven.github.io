import {jointLabel} from './b93-names.js';
import {lessonsB93} from './b93-path.js?v=edit1';

const topics={
  neck:['头颈','humanoid-imu','estimation','robot-model'],
  waist:['腰部','wbc','balance','estimation'],
  shoulder:['肩部','identification','wbc','robot-model'],
  elbow:['肘部','robot-model','retarget','wbc'],
  wrist:['腕部','wbc','robot-model','retarget'],
  hip:['髋部','book-modern-robotics','dynamics','retarget'],
  knee:['膝部','beyondmimic-pd','motor-sizing','bode'],
  ankle:['踝足','parallel-ankle','balance','train-gait']
};
const lessons=new Map(lessonsB93.map(row=>[row.key,row]));

// Access by joint name, never by display order or mirrored joint index.
export function regionGuide(jointName){
  const label=jointLabel(jointName);
  const name=label&&label!==jointName?jointName:'left_knee_pitch';
  const part=name.replace(/^(left|right)_/,'').split('_')[0];
  const [region,...keys]=topics[part];
  const query='?joint='+encodeURIComponent(name);
  return {
    name,region,label:jointLabel(name),lessons:keys.map(key=>lessons.get(key)),
    viewer:'xuandun.html'+query,physics:'physics.html'+query,
    engineering:'engineering.html'+query
  };
}
