// The public model uses metres, radians, Z up, X forward. No left/right sign guessing.
export const RAD = Math.PI / 180;
export const rootURL = new URL('./model/', import.meta.url);
export async function get(path) {
  const r = await fetch(new URL(path, rootURL));
  if (!r.ok) throw Error(path + ' HTTP ' + r.status);
  return r;
}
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
  if (doc.querySelector('parsererror') || doc.documentElement.getAttribute('name') !== 'xuandun_b93') throw Error('无效的玄盾模型');
  const links = Array.from(doc.querySelectorAll('link'), l => ({
    name: l.getAttribute('name'), mass: Number(l.querySelector('mass').getAttribute('value')),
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
  if (joints.length!==31 || links.length!==32 || !joints.every(j=>j.lower<=0 && j.upper>=0 && Math.abs(Math.hypot(...j.axis)-1)<1e-5)) throw Error('模型版本不匹配');
  return {links,joints,mass:links.reduce((sum,l)=>sum+l.mass,0)};
}
export async function loadModel() {
  return parse(await (await get('xuandun_b93.urdf')).text());
}
let movement;
export async function loadMovement(joints) {
  if (!movement) movement = await (await get('../motion.json')).json();
  if (joints.some((j,i)=>j.name!==movement.joints[i])) throw Error('动作顺序与模型不同');
  return movement;
}
export function sample(clip, phase) {
  const f = clip.frames, pos = (phase - Math.floor(phase)) * f.length, i = Math.min(f.length-1, Math.floor(pos));
  return f[i].map((v,j)=>v+(f[(i+1)%f.length][j]-v)*(pos-i));
}
export function poseFromFrame(row) {
  return row ? {q:row.slice(0,31).map(d=>d*RAD), move:row.slice(31,34).map(x=>x/1000), rot:row.slice(34).map(d=>d*RAD)} :
    {q:Array(31).fill(0),move:[0,0,0],rot:[0,0,0]};
}
