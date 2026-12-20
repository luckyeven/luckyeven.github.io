import {createTrail} from './trail.js';
// Deterministic stage effects. Time is a presentation frame, never a servo command.
import * as T from '../vendor/three/core.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Z=V(0,0,1);
const clamp=x=>Math.max(0,Math.min(1,x));
const additive=2; // THREE.AdditiveBlending in the local tree-shaken build.
export function toDisplay(clock,value){
  if(!clock)return value;
  let l=0,r=clock.length-1;
  while(r-l>1){const mid=(l+r)>>1;if(clock[mid]>value)r=mid;else l=mid}
  return l+clamp((value-clock[l])/(clock[r]-clock[l]));
}
export function lookup(table,f){
  if(!table)return f;
  const j=Math.min(table.length-1,Math.max(0,Math.floor(f)));
  return table[j]+clamp(f-j)*((table[j+1]??table[j])-table[j]);
}
function flareTexture(){
  const s=256,c=document.createElement('canvas');c.width=c.height=s;
  const g=c.getContext('2d'),r=g.createRadialGradient(128,128,0,128,128,128);
  for(const [k,v] of [[0,'#fff'],[.04,'#fffad8'],[.11,'#ffd67bed'],[.28,'#ff9e48a6'],[.48,'#ff762c50'],[.73,'#ff5d1319'],[1,'#ff350000']])r.addColorStop(k,v);
  g.fillStyle=r;g.fillRect(0,0,256,256);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  return texture;
}
function plume(root,count){
  // Two triangles per incandescent streak, fading to zero along its path.
  const p=new Float32Array(count*12),cols=new Float32Array(count*16);
  const indices=[];
  for(let i=0;i<count;++i){
    const n=i*4;indices.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);geo.setAttribute('position',new T.BufferAttribute(p,3));geo.setAttribute('color',new T.BufferAttribute(cols,4));
  const material=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,
    side:T.DoubleSide,blending:additive,depthWrite:false,forceSinglePass:true});
  const cloud=new T.Mesh(geo,material);cloud.frustumCulled=false;cloud.renderOrder=9;
  root.add(cloud);
  const along=V(),normal=V(),front=V(),back=V(),r=V(),eye=V(),a=V(),b=V();
  return function update(events,t,camera){
    let n=0;
    for(const e of events){
      const tick=t-e.frame, scrape=e.kind==='skid';
      if(tick<0||tick>=26)continue;
      let seed=17837+e.frame*507+e.link*23;
      const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      const axis=V(...e.direction);
      const u=V().crossVectors(axis,Math.abs(axis.z)>.83?V(0,1,0):Z).normalize(),v=V().crossVectors(axis,u);
      const center=V(...e.point).multiplyScalar(.001);
      eye.subVectors(camera.position,center).normalize();
      for(let i=0;i<(scrape?58:212)&&n<count;i++){
        const hot=i<63, chip=i>=124;
        const angle=rnd()*6.283185, throwZ=rnd()*2-1, spd=(hot?4.1+rnd()*5.2:1.35+rnd()*5.7)*e.power;
        const age=(tick+(hot?.85:.45)-rnd()*(hot?.4:2.6))/60;
        const end=(hot?.135+.133*rnd():.17+.24*rnd());
        const width=(hot?.0031:.00175)*(1+1.8*rnd()),length=(chip?.0016+.003*rnd():.013+.028*rnd());
        const color=rnd(),side=rnd(),start=.015+rnd()*.055;
        if(age<=0||age>=end)continue;
        along.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle))
          .addScaledVector(axis,throwZ*(hot?.9:1.3)+.25).normalize();
        if(scrape){
          along.x=-Math.abs(along.x)-.1;
          along.z=Math.abs(along.z)*.44+.05;
        } else along.z+=chip?.34:.10;
        const advance=s=>start+spd*.128*(1-Math.exp(-s/.128));
        const trail=Math.max(0,age-Math.min(length,age*.76));
        front.copy(center).addScaledVector(along,advance(age));
        back.copy(center).addScaledVector(along,advance(trail));
        front.z-=4.905*age*age;back.z-=4.905*trail*trail;
        if(front.z<0 && back.z<0)continue;
        front.z=Math.max(.002,front.z);
        back.z=Math.max(.002,back.z);
        r.subVectors(front,back);
        normal.crossVectors(r,eye).normalize().multiplyScalar(width*(1-.55*age/end));
        const offset=n*12;
        a.copy(front).sub(normal).toArray(p,offset);
        b.copy(front).add(normal).toArray(p,offset+3);
        normal.multiplyScalar(chip?.44:.065);
        a.copy(back).sub(normal).toArray(p,offset+6);
        b.copy(back).add(normal).toArray(p,offset+9);
        const amp=Math.pow(1-age/end,1.25)*(hot?3.33:1.85);
        const gold=(.17+.57*color)*(1-.83*age/end);
        for(let j=0;j<4;j++){
          const m=amp*(j<2?1:chip?.6:.12);
          const at=n*16+4*j,lum=Math.max(.76,m);
          // A white-hot core, cool steel glints, then cooling embers.
          const steel=i%5===1 && !chip;
          cols[at]=lum*(steel?.64:1);
          cols[at+1]=lum*(steel?.87:gold);
          cols[at+2]=lum*(steel?1:hot?.24*side:.012*side);
          // Fade alpha as well as light output when compositing over the HTML stage.
          cols[at+3]=clamp(m/lum);
        }
        n++;
      }
    }
    cloud.visible=n>0;
    geo.setDrawRange(0,n*6);geo.attributes.position.needsUpdate=true;geo.attributes.color.needsUpdate=true;
  };
}
export function impactStage(scene){
  const group=new T.Group();scene.add(group);group.visible=false;
  const flame=flareTexture();
  const flash=(order)=>{
    const v=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
      transparent:true,depthTest:false,depthWrite:false,blending:additive,map:flame}));
    v.renderOrder=order;group.add(v);return v;
  };
  const glare=flash(11), core=flash(12);
  const light=new T.DirectionalLight(0xffad61,0);scene.add(light);scene.add(light.target);
  const sparks=plume(group,480);
  const trail=createTrail(group);
  const rim=new T.DirectionalLight(0x7decff,0);rim.position.set(0,4,2);scene.add(rim);
  const stroke=new T.DirectionalLight(0xffdfb7,0);scene.add(stroke);
  function frame(clip,display,camera,target,shake,study=false){
    const fx=display==null?null:clip.fx;
    group.visible=!!fx;
    light.intensity=0;rim.intensity=0;stroke.intensity=0;
    if(!fx)return;
    for(const o of [rim,stroke])o.target=light.target;
    light.target.position.copy(target);
    rim.position.copy(target).addScaledVector(camera.position.clone().sub(target),-1).add(V(-1.3,0,1.6));
    rim.intensity=4.8;
    stroke.position.copy(target).add(V(4,-2,3.8));stroke.intensity=1.48;
    glare.visible=core.visible=false;
    let impact=0,burst=null;
    for(const e of fx.hits){
      const a=display-e.frame;
      if(a>=0&&a<10){
        const s=e.power*Math.exp(-a*.36);
        if(s>impact){impact=s;burst=e;}
      }
    }
    if(study){trail(clip,-1,camera);sparks([],-1,camera);return}
    if(burst){
      const a=display-burst.frame,center=V(...burst.point).multiplyScalar(.001);
      light.position.copy(center).addScaledVector(V(...burst.direction),.25).add(V(0,0,.16));
      light.intensity=3.5*impact;
      if(shake){
        camera.position.addScaledVector(V(1,0,0).applyQuaternion(camera.quaternion),Math.cos(a*2.45)*.048*impact*burst.side);
        camera.position.z+=Math.sin(a*1.65+.34)*.05*impact;
        camera.position.addScaledVector(V(0,0,1).applyQuaternion(camera.quaternion),-.14*impact);
      }
      for(const m of [core,glare]){
        m.visible=true;m.position.copy(center);m.quaternion.copy(camera.quaternion);
        m.material.opacity=Math.min(1.5,impact*(m===core?1.6:.97));
      }
      core.scale.set(.68+.04*a,.063,1);
      glare.scale.setScalar(.54+.062*a);
    }
    trail(clip,display,camera);
    sparks(fx.skid ? fx.hits.concat(fx.skid) : fx.hits,display,camera);
  }
  return {frame};
}
