// The public model uses metres, radians, Z up, X forward. No left/right sign guessing.
export const RAD = Math.PI / 180;
const vector = (node, key, fallback = '0 0 0') => {
  const v = (node?.getAttribute(key) || fallback).trim().split(/\s+/).map(Number);
  if (!v.every(Number.isFinite)) throw Error(key);
  return v;
};
function placement(node) {
  const origin = node.querySelector('origin');
  return {xyz: vector(origin,'xyz'), rpy: vector(origin,'rpy')};
}
export function parse(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror') || doc.documentElement.getAttribute('name') !== 'xuandun_b93') throw Error('无法读取教学机器人的 URDF');
  const links = Array.from(doc.querySelectorAll('link'), l => ({
    name: l.getAttribute('name'), mass: Number(l.querySelector('mass').getAttribute('value')),
    com:vector(l.querySelector('inertial origin'),'xyz'),
    inertialRPY:vector(l.querySelector('inertial origin'),'rpy'),
    inertia:Object.fromEntries(['ixx','ixy','ixz','iyy','iyz','izz'].map(k=>[k,Number(l.querySelector('inertia').getAttribute(k))])),
    visuals: Array.from(l.querySelectorAll('visual'), v => {
      const mesh = v.querySelector('mesh');
      return {...placement(v), path: mesh.getAttribute('filename'), scale:vector(mesh,'scale','1 1 1'),
        rgba:vector(v.querySelector('color'),'rgba'), finish:v.getAttribute('name').split('_').at(-1)};
    }),
    boxes: Array.from(l.querySelectorAll('collision'), c => ({...placement(c), size:vector(c.querySelector('box'),'size')}))
  }));
  const joints = Array.from(doc.querySelectorAll('joint'), j => {
    const limit = j.querySelector('limit');
    const limits = Object.fromEntries(['lower','upper','effort','velocity'].map(k => [k,Number(limit.getAttribute(k))]));
    return {...placement(j), name:j.getAttribute('name'), parent:j.querySelector('parent').getAttribute('link'),
      child:j.querySelector('child').getAttribute('link'), axis: vector(j.querySelector('axis'),'xyz'), ...limits};
  });
  if (joints.length!==31 || links.length!==32 || !joints.every(j=>j.lower<=0 && j.upper>=0 && Math.abs(Math.hypot(...j.axis)-1)<1e-5)) throw Error('模型的关节数、连杆数、限位或转轴定义不匹配');
  return {links,joints,mass:links.reduce((sum,l)=>sum+l.mass,0)};
}
// Joint descriptions, clips and startup geometry are versioned together.
function playbackData(){
  return import('./b93-data.js?v=7').catch(async()=>{
    // A failed dynamic import is cached by URL for the page lifetime.
    await new Promise(resolve=>setTimeout(resolve,450));
    return import('./b93-data.js?v=7&retry=1');
  });
}
function checkOrder(joints,motion){
  if(joints.length!==motion.joints.length || joints.some((j,i)=>j.name!==motion.joints[i]))
    throw Error('动作中的关节与模型关节表不匹配');
}
// Compatibility for tabs still using the previous page script during deployment.
export async function loadMovement(joints){
  const {motion}=await playbackData();
  checkOrder(joints,motion);
  return motion;
}
export async function loadModel(){
  const {xml,motion,preview}=await playbackData();
  const model=parse(xml);
  checkOrder(model.joints,motion);
  return {...model,motion,preview};
}
// Periodic Catmull-Rom, as in the source B93 action. The input rows contain
// 31 angles (deg), 3 base offsets (mm) and 3 root Euler angles (deg).
export function sample(clip,phase,out=new Float64Array(37)) {
  const f=clip.frames, n=f.length, pos=(phase-Math.floor(phase))*n;
  const i=Math.min(n-1,Math.floor(pos)),a=pos-i;
  const p=f[(i+n-1)%n],q=f[i],r=f[(i+1)%n],s=f[(i+2)%n];
  for(let j=0;j<37;j++){
    const x=p[j],y=q[j],z=r[j],w=s[j];
    out[j]=y+.5*a*(z-x+a*(2*x-5*y+4*z-w+a*(3*(y-z)+w-x)));
  }
  return out;
}
export function poseFromFrame(row) {
  const state={q:Array(31).fill(0),move:[0,0,0],rot:[0,0,0]};
  return row?applyRow(row,state):state;
}
function applyRow(row,state){
  for(let i=0;i<31;i++)state.q[i]=row[i]*RAD;
  for(let i=0;i<3;i++){
    state.move[i]=row[i+31]*.001;
    state.rot[i]=row[i+34]*RAD;
  }
  return state;
}
// One sampler per viewer. The scratch row is never exposed to other players.
export function createSampler(){
  const row=new Float64Array(37);
  return (clip,phase,state)=>applyRow(sample(clip,phase,row),state);
}
