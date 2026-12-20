// Keep the original B93 identifiers in URLs, logs and model lookups.
const labels=new Map([
  ['waist_yaw','腰部偏航'],['waist_roll','腰部横滚'],['waist_pitch','腰部俯仰'],
  ['neck_yaw','颈部偏航'],['neck_pitch','颈部俯仰']
]);
const limb={
  hip_pitch:'髋俯仰',hip_roll:'髋横滚',hip_yaw:'髋偏航',knee_pitch:'膝俯仰',
  ankle_pitch:'踝俯仰',ankle_roll:'踝横滚',shoulder_pitch:'肩俯仰',
  shoulder_roll:'肩横滚',shoulder_yaw:'肩偏航',elbow_yaw:'肘偏航',
  wrist_roll:'腕横滚',wrist_pitch:'腕俯仰',wrist_yaw:'腕偏航'
};
for(const [part,label] of Object.entries(limb)){
  labels.set('left_'+part,'左'+label);
  labels.set('right_'+part,'右'+label);
}
// Display lookup only. Joint vector order comes from the model.
export const jointNames=Object.freeze([...labels.keys()]);
export function jointLabel(name){
  return labels.get(name)??name??'';
}
