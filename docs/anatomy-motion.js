import {forward,boxCorners,sub,cross,dot,point} from './b93-fk.js';
import {createSampler,poseFromFrame} from './b93-model.js?v=6';

const g=9.81;
const feet=['L_FOOT','R_FOOT'];
export function worldState(model,pose){
  const angles=Object.fromEntries(model.joints.map((j,i)=>[j.name,pose.q[i]]));
  return forward(model,angles,pose.rot,pose.move);
}

// Torque required at the selected joint in a suspended, frozen configuration.
// No ground wrenches, transmission, bearing drag or acceleration terms.
export function gravityHold(model,world,joint){
  const parents=new Map(model.joints.map(j=>[j.child,j.parent]));
  const {axis,p}=world.joints[joint.name];
  let moment=0;
  for(const l of model.links){
    let n=l.name;
    while(n && n!==joint.child)n=parents.get(n);
    if(!n)continue;
    const r=sub(world.links[l.name].com,p);
    moment+=dot(axis,cross(r,[0,0,g*l.mass]));
  }
  return moment;
}

// Infer a single admissible static load split, not a force sensor reading.
// The four pads must be flush with z=0. A centre of pressure on each
// heel-to-forefoot segment is chosen at x=COM.x; lateral moment balance
// then determines the two vertical reactions.
export function support(model,world){
  const [x,y]=world.com,centres=[];
  for(const name of feet){
    const patches=[];
    for(const b of model.links.find(l=>l.name===name).boxes){
      const points=boxCorners(world.links[name],b);
      if(points.some(v=>v[2]<-1e-6))return null;
      const flat=points.filter(v=>Math.abs(v[2])<=1e-6);
      if(flat.length===4)patches.push([0,1].map(i=>flat.reduce((s,v)=>s+v[i],0)/4));
    }
    if(patches.length!==2)return null;
    const [a,b]=patches.sort((a,b)=>a[0]-b[0]);
    if(b[0]-a[0]<1e-6||a[0]>x||x>b[0])return null;
    const fraction=(x-a[0])/(b[0]-a[0]);
    centres.push([x,a[1]+fraction*(b[1]-a[1]),0]);
  }
  const [left,right]=centres,span=left[1]-right[1];
  if(span<=1e-6||y<right[1]||y>left[1])return null;
  const share=(y-right[1])/span;
  return centres.map((p,i)=>({p,force:model.mass*g*(i===0?share:1-share)}));
}

// B93 uses a treadmill-style reference. Track a material point on the
// centre of the front pad's lower face rather than the moving lowest corner.
const pads=new WeakMap();
function toes(model,world){
  if(!pads.has(model)){
    const home=forward(model);
    const local={p:[0,0,0],R:[1,0,0,0,1,0,0,0,1]};
    const offsets=feet.map(name=>{
      const frame=home.links[name],link=model.links.find(l=>l.name===name);
      const contacts=link.boxes.map(b=>boxCorners(local,b)
        .filter(c=>Math.abs(point(frame,c)[2])<=1e-6))
        .filter(c=>c.length===4)
        .map(c=>[0,1,2].map(k=>c.reduce((v,p)=>v+p[k],0)/4));
      if(!contacts.length)throw Error('足端接触面缺失');
      return contacts.sort((a,b)=>point(frame,b)[0]-point(frame,a)[0])[0];
    });
    pads.set(model,offsets);
  }
  return feet.map((name,i)=>point(world.links[name],pads.get(model)[i]));
}
export function toePaths(model,clip){
  const t=createSampler(),state=poseFromFrame(),paths=[[],[]];
  for(let i=0;i<=clip.frames.length;i++){
    const world=worldState(model,t(clip,i/clip.frames.length,state));
    toes(model,world).forEach((p,k)=>paths[k].push(p));
  }
  return paths;
}
export {toes};
