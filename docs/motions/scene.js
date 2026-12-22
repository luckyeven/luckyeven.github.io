import {impactStage} from './impact.js';
import * as T from '../vendor/three/core.js';
import {decodePreview,loadGeometry} from '../b93-buffers.js?v=7';
import {RAD} from '../b93-model.js?v=7';
const coord=(a,v)=>{a.position.fromArray(v.xyz);a.rotation.set(...v.rpy,'ZYX')};
function texture(size,draw){
  const c=document.createElement('canvas');c.width=c.height=size;
  draw(c.getContext('2d'),size);
  return new T.CanvasTexture(c);
}
function plane(scene,map,size,z){
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
  const o=new T.Mesh(new T.PlaneGeometry(size,size),mat);
  o.position.z=z;scene.add(o);return o;
}
function ground(scene){
  const grid=texture(2048,(c,n)=>{
    c.translate(n/2,n/2);
    for(let i=-24;i<=24;i++){
      c.strokeStyle=i%4?'#829bc449':'#839cc666';c.lineWidth=i%4?1.5:2;
      c.beginPath();c.moveTo(i*n/48,-n/2);c.lineTo(i*n/48,n/2);c.moveTo(-n/2,i*n/48);c.lineTo(n/2,i*n/48);c.stroke();
    }
    const g=c.createRadialGradient(0,0,0,0,0,n*.48);g.addColorStop(0,'#fff');g.addColorStop(.48,'#fffb');g.addColorStop(1,'#fff0');
    c.globalCompositeOperation='destination-in';c.fillStyle=g;c.fillRect(-n/2,-n/2,n,n);
  });
  const reference=plane(scene,grid,16,-.005);
  reference.position.x=1.25;
  // A world-fixed runway gives the accelerating strides a visual reference.
  const lane=plane(scene,texture(2048,(ctx,n)=>{
    ctx.translate(n/2,n/2);ctx.scale(n/12,n/12);
    for(const sign of [-1,1]){
      ctx.save();ctx.scale(1,sign);
      ctx.fillStyle='#82c2ed63';ctx.fillRect(-5.2,.82,10.4,.008);
      for(let k=-20;k<=20;k++){
        ctx.fillStyle=k%4?'#84accc55':'#c7def59a';
        ctx.fillRect(k*.25,.835,k%4?.009:.016,k%4?.05:.145);
        if(k%4==0){
          ctx.fillStyle='#fec07d9c';
          ctx.beginPath();ctx.moveTo(k-.1,.98);ctx.lineTo(k-.03,.98);
          ctx.lineTo(k-.03,.91);ctx.closePath();ctx.fill();
        }
      }
      ctx.restore();
    }
  }),12,-.004);
  lane.visible=false;
  const rings=texture(1024,(c,n)=>{
    c.translate(n/2,n/2);c.beginPath();c.arc(0,0,441,0,Math.PI*2);
    c.fillStyle='#ffffff48';c.fill();c.lineWidth=2;c.strokeStyle='#6c86b37d';c.stroke();
    c.beginPath();c.arc(0,0,405,0,Math.PI*2);c.strokeStyle='#637cb537';c.stroke();
    for(let i=0;i<120;i++){
      c.rotate(Math.PI/60);c.lineWidth=i%10?1.5:4;c.strokeStyle=i%10?'#627b9b65':'#375784bd';
      c.beginPath();c.moveTo(0,438);c.lineTo(0,i%10?429:414);c.stroke();
    }
    c.beginPath();c.moveTo(418,0);c.lineTo(394,10);c.lineTo(394,-10);c.closePath();c.fillStyle='#3155df';c.fill();
  });
  lane.position.x=.85;
  const disc=plane(scene,rings,1.78,-.004);
  const blur=texture(256,(c,n)=>{
    const g=c.createRadialGradient(128,128,0,128,128,128);
    for(const [r,k] of [[0,1],[.2,.82],[.45,.38],[.75,.086],[1,0]])g.addColorStop(r,'rgba(21,37,63,'+k+')');
    c.fillStyle=g;c.fillRect(0,0,n,n);
  });
  return {disc,blur,lane};
}
const paint={
  navy:[0x304965,.34,.48],graphite:[0x273546,.42,.53],gunmetal:[0x374355,.68,.41],
  alloy:[0xb3c8d9,.6,.28],glass:[0x101a29,.28,.17],blue:[0x226bff,.22,.22],red:[0xf3384a,.22,.22]
};
const copper={
  ...paint,navy:[0x963f2a,.42,.44],graphite:[0x462e2a,.46,.51],
  gunmetal:[0x484044,.63,.39],alloy:[0xdac6af,.6,.3],glass:[0x190e14,.37,.18]
};
// A time-indexed camera path keeps scrubbing, replay and offline encoding in
// sync. Use both robots' convex hulls, including the changing height of a fall.
const sampleStep=4;
function sampledPath(clip,place){
  const {clock}=clip.fx, samples=[];
  const last=clock.length-1;
  for(let f=0;;f=Math.min(f+sampleStep,last)){
    const boxes=[];
    place(clock[f],f,boxes);
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
    for(const box of boxes)for(let k=0;k<3;k++){
      lo[k]=Math.min(lo[k],box[k]);
      hi[k]=Math.max(hi[k],box[k+3]);
    }
    samples.push({boxes,mid:lo.map((v,k)=>(v+hi[k])/2),width:hi[0]-lo[0]});
    if(f===last)break;
  }
  return samples;
}
function cameraTrack(samples,preset,aspect,fov){
  // A centred filter anticipates foot travel without a lag on abrupt hits.
  const end=samples.length-1;
  function mean(i,r,read){
    let sum=0;
    for(let j=-r;j<=r;j++)sum+=(r+1-Math.abs(j))*read(samples[Math.min(end,Math.max(0,i+j))]);
    return sum/((r+1)**2);
  }
  const locked=samples.every(s=>Math.abs(s.mid[0]-samples[0].mid[0])<.95 && s.width<3.4);
  const average=[0,1,2].map(k=>samples.reduce((v,s)=>v+s.mid[k],0)/samples.length);
  const el=preset==='study'?.17:preset==='auto'?.117:.026;
  const projection=1/Math.tan(fov*RAD/2);
  for(const [i,s] of samples.entries()){
    s.target=locked?average.slice():[0,1,2].map(k=>mean(i,k===2?7:5,p=>p.mid[k]));
    const approach=Math.min(1,Math.max(0,(mean(i,6,p=>p.width)-3)/5));
    const auto=-76+approach*(aspect<1?33:13);
    s.az=({front:0,side:-90,back:180,study:113,auto})[preset]*RAD;
    const a=Math.cos(s.az),b=Math.sin(s.az),c=Math.cos(el),d=Math.sin(el);
    const eye=[a*c,b*c,d],right=[-b,a,0],up=[-a*d,-b*d,c];
    const scale=projection/(preset==='auto'?.85:.89);
    // A long diagonal run leaves the nearer robot oversized. Bias the
    // optical centre toward that end of the runway, in the image plane.
    if(preset==='auto'){
      const shift=approach*.5*a*aspect*mean(i,6,p=>p.width)/scale;
      for(let k=0;k<3;k++)s.target[k]+=right[k]*shift;
    }
    // Support of each link box along all four frustum side normals,
    // including perspective depth. Leave room for the impact recoil.
    s.need=3.8;
    for(const sign of [-1,1])for(const axis of [right,up]){
      const normal=eye.map((v,k)=>v+axis[k]*sign*scale/(axis===right?aspect:1));
      for(const box of s.boxes){
        let extent=0;
        for(let k=0;k<3;k++)extent+=normal[k]*(box[k+(normal[k]>0?3:0)]-s.target[k]);
        s.need=Math.max(s.need,extent);
      }
    }
  }
  // A brief peak hold stretches the zoom over the run-up and landing,
  // avoiding a zoom on each punch. The second pass cannot trim a peak.
  for(const [i,s] of samples.entries()){
    s.limit=Math.max(...samples.slice(Math.max(i-3,0),i+4).map(p=>p.need));
  }
  const fixed=Math.max(...samples.map(s=>s.limit));
  return samples.map((s,i)=>[...s.target,s.az,el,locked?fixed:mean(i,3,p=>p.limit)]);
}
export async function mount(canvas,model,motion){
  if(!model.joints.every((j,i)=>j.name===motion.joints[i]))throw Error('轴表与动画不匹配');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.025,90);
  camera.up.set(0,0,1);
  const {disc,blur,lane}=ground(scene);
  scene.add(new T.HemisphereLight(0xf3f8ff,0x9daeca,1.84));
  for(const [x,y,z,c,p] of [[4,-4,7,0xfff4e8,3.75],[-4,3,4,0xc6e6ff,5.45],[2,5,1,0xd5eaff,1.6],[0,-3,1,0xc5daff,.9]]){
    const l=new T.DirectionalLight(c,p);l.position.set(x,y,z);scene.add(l);
  }
  // Decode one B93, sharing GPU buffers but never joint transforms or contacts.
  const geometry=chunks=>chunks.map(({vertices,indices})=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(vertices,3));g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();
    return g;
  });
  const geo=geometry(await decodePreview(model.preview));
  const ids=new Map(model.links.map((l,i)=>[l.name,i]));
  const axes=model.joints.map(j=>new T.Vector3(...j.axis).normalize());
  function actor(name,palette){
    const rig=new T.Group(),contact=new T.Group();
    rig.name=name;contact.name=name+'-shadows';scene.add(rig,contact);
    const links=model.links.map(()=>new T.Group());
    rig.add(links[0]);
    let ptr=0;
    const paints={},surfaces=[];
    model.links.forEach((link,id)=>{
      links[id].name=link.name;
      for(const v of link.visuals){
        const [color,metalness,roughness]=palette[v.finish];
        const led=v.finish==='red'||v.finish==='blue';
        const mat=paints[v.finish]??=new T.MeshStandardMaterial({color,metalness,roughness,emissive:led?color:0,emissiveIntensity:led?1.6:0});
        const m=new T.Mesh(geo[ptr++],mat);coord(m,v);m.scale.fromArray(v.scale);links[id].add(m);
        surfaces.push(m);
      }
    });
    if(ptr!==geo.length)throw Error('网格清单不完整');
    model.joints.forEach((j,i)=>{
      const pivot=new T.Group();coord(pivot,j);links[ids.get(j.parent)].add(pivot);pivot.add(links[i+1]);
    });
    const soft=plane(contact,blur,1,-.003);
    const shadows=links.map(()=>plane(contact,blur,1,-.001));
    return {rig,links,contact,soft,shadows,surfaces};
  }
  const striker=actor('xuandun-attacker',paint),guard=actor('xuandun-defender',copper);
  guard.rig.visible=guard.contact.visible=false;
  const orbit=new T.OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.maxPolarAngle=Math.PI*.496;orbit.minPolarAngle=.09;
  orbit.minDistance=1.3;orbit.maxDistance=48;orbit.zoomSpeed=.8;
  let preset='auto',clip,frame=0,needsDraw=true,resize=true,delta=new T.Vector3(),custom=false;
  orbit.addEventListener('change',()=>{needsDraw=true});
  orbit.addEventListener('start',()=>{custom=true;canvas.dispatchEvent(new Event('orbit'))});
  const hull=motion.hulls.map(v=>new Float64Array(v).map(x=>x*.001));
  const low=new Float64Array(model.links.length);
  function groundPose({rig,links,shadows,soft},airborne,boxes){
    rig.updateMatrixWorld(true);
    const start=boxes?.length;
    let z=Infinity;
    for(let i=0;i<links.length;i++){
      const e=links[i].matrixWorld.elements,p=hull[i];
      let min=Infinity;
      if(boxes){
        if(!p.length)continue;
        const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
        for(let j=0;j<p.length;j+=3)for(let k=0;k<3;k++){
          const v=e[k]*p[j]+e[k+4]*p[j+1]+e[k+8]*p[j+2]+e[k+12];
          bounds[k]=Math.min(bounds[k],v);bounds[k+3]=Math.max(bounds[k+3],v);
        }
        boxes.push(bounds);min=bounds[2];
      }else{
        for(let j=0;j<p.length;j+=3)min=Math.min(min,e[2]*p[j]+e[6]*p[j+1]+e[10]*p[j+2]+e[14]);
      }
      low[i]=min;z=Math.min(z,min);
    }
    const gap=airborne?Math.max(0,z):0;
    // The reviewed V4 references already include the support pad contact height.
    if(!clip.rootWxyz)rig.position.z+=gap-z;
    if(boxes){
      for(let i=start;i<boxes.length;i++){
        boxes[i][2]+=gap-z;boxes[i][5]+=gap-z;
      }
      return;
    }
    for(let i=0;i<links.length;i++){
      const height=low[i]-z+gap,m=shadows[i],e=links[i].matrixWorld.elements;
      m.visible=height<.5;
      if(!m.visible)continue;
      const p=hull[i];let d=0,x=0,y=0;
      for(let j=0;j<p.length;j+=3){
        const dz=e[2]*p[j]+e[6]*p[j+1]+e[10]*p[j+2]+e[14]-low[i];
        const w=1/(1+dz*dz*360);
        x+=(e[0]*p[j]+e[4]*p[j+1]+e[8]*p[j+2])*w;
        y+=(e[1]*p[j]+e[5]*p[j+1]+e[9]*p[j+2])*w;d+=w;
      }
      const foot=i===6||i===12;
      m.position.x=x/d+e[12]-.22*height;m.position.y=y/d+e[13]+.16*height;
      m.rotation.z=Math.atan2(e[1],e[0]);m.scale.set((foot?.5:.46)+height,(foot?.32:.45)+height,1);
      m.material.opacity=(foot?.65:.31)*Math.exp(-height*9);
    }
    soft.position.set(rig.position.x-.16,rig.position.y+.12,-.003);
    soft.scale.set(1.7,1.15,1);soft.material.opacity=.18;
  }
  const paths=new WeakMap();
  function pairCamera(reset){
    const {samples,tracks}=paths.get(clip.fx.defender);
    const key=preset+'-'+camera.aspect;
    if(!tracks.has(key)){
      if(tracks.size>=8)tracks.clear();
      tracks.set(key,cameraTrack(samples,preset,camera.aspect,camera.fov));
    }
    const path=tracks.get(key),i=Math.min(path.length-2,Math.floor(display/sampleStep));
    const at=i*sampleStep;
    const u=(display-at)/Math.min(sampleStep,clip.fx.clock.length-1-at);
    const [x,y,z,az,el,radius]=path[i].map((v,k)=>v+(path[i+1][k]-v)*u);
    if(reset||!custom){
      delta.set(Math.cos(az)*Math.cos(el),Math.sin(az)*Math.cos(el),Math.sin(el)).multiplyScalar(radius);
    }else delta.subVectors(camera.position,orbit.target);
    orbit.target.set(x,y,z);camera.position.copy(orbit.target).add(delta);orbit.update();
  }
  function cameraPose(reset=false){
    if(guard.rig.visible)return pairCamera(reset);
    const i=Math.floor(frame),c=clip.look[i],d=clip.look[Math.min(i+1,clip.look.length-1)];
    const target=new T.Vector3(...c.map((v,k)=>(v+(frame-i)*(d[k]-v))/1000));
    const groundMove=!clip.loop&&!clip.travel;
    let radius=clip.travel
      ?Math.max(clip.height*2.02+.66+(display!=null?.12:0),(clip.reach*3.9+(display!=null?.84:.24))/camera.aspect)
      :Math.max(groundMove?4.62:3.94,(groundMove?4.58:3.02)/camera.aspect);
    if(display!=null){
       target.z+=clip.group==='boxing'?.102:.038;
       target.x+=.095;
       if(clip.group==='show'){
         const room=Math.min(1,camera.aspect*.8);
         target.x+=room*(clip.id==='show-spin'?.28-.13*target.x:.40-.215*target.x);
       }
    }
    if(preset==='study'&&clip.group==='show'){
      target.x+=clip.id==='show-spin'?.07:.025;
      if(clip.id==='show-shoulder'){
        // Follow the actual collar height. The other pane shows both feet.
        target.z=1.17;
        radius=Math.max(2.68,3/camera.aspect);
      }
    }
    if(reset||!custom){
      let auto=display!=null&&clip.id==='boxing-arc'?57:clip.angle;
      if(display!=null&&clip.id==='show-spin'&&canShake){
        // Reveal the arc across the image at contact. Manual and fixed views
        // never move around the subject.
        const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
        auto-=10+12*(1-smooth((frame-62)/50))+5*smooth((frame-139)/53);
      }
      if(display!=null&&clip.id==='show-shoulder'&&canShake){
        const t=Math.min(1,Math.max(0,(frame-30)/61));
        auto-=32*t*t*(3-2*t);
      }
      const az=({front:0,side:-90,back:180,study:clip.id==='show-spin'?-118:79,auto})[preset]*RAD;
      const el=preset==='study'?.13:(preset==='auto'?(groundMove?.247:.095):.025);
      delta.set(Math.cos(az)*Math.cos(el),Math.sin(az)*Math.cos(el),Math.sin(el)).multiplyScalar(radius);
    }else delta.subVectors(camera.position,orbit.target);
    orbit.target.copy(target);camera.position.copy(target).add(delta);orbit.update();
  }
  const stage=impactStage(scene),defaultCamera=new T.Vector3();
  const canShake=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let display=null;
  const tmp=new Float64Array(37);
  function cubic(rows,i,t,j){
    const m=rows[Math.max(0,i-1)][j],p=rows[i][j];
    const r=rows[Math.min(rows.length-1,i+1)][j],s=rows[Math.min(rows.length-1,i+2)][j];
    return p+.5*t*((r-m)+t*(2*m-5*p+4*r-s+t*(3*(p-r)+s-m)));
  }
  function applyPose(actor,source,f,flight,boxes){
    const {rig,links}=actor;
    const i=Math.floor(f),a=source[i],b=source[Math.min(i+1,source.length-1)];
    // Interpolate the solved contact arc for each leg before FK. Integer
    // poses remain identical. Never translate a foot mesh separately.
    const locks=actor===guard?clip.fx?.guardLocks:display!=null?clip.fx?.locks:clip.rawLocks||clip.fx?.locks;
    let u=f-i;
    const arc=locks?.[2]?.[i];
    if(arc){
      const at=u*(arc.length-1),k=Math.floor(at);
      u=arc[k]+(at-k)*(arc[k+1]-arc[k]);
    }
    const quats=clip.rootWxyz;
    if(quats){
      // Same support-phase interpolation as the local motion review.
      for(let j=0;j<34;j++)tmp[j]=cubic(source,i,u,j);
    }else for(let j=0;j<37;j++)tmp[j]=a[j]+(b[j]-a[j])*u;
    if(locks&&u>0){
      for(let side=0;side<2;side++){
        const row=locks[side][i];
        if(row)for(let j=0;j<6;j++)tmp[6*side+j]+=u*(1-u)*(row[j]+(2*u-1)*row[j+6]);
      }
    }
    for(let j=0;j<31;j++)links[j+1].quaternion.setFromAxisAngle(axes[j],tmp[j]*RAD);
    rig.position.set(...motion.base.map((v,k)=>(v+tmp[31+k])/1000));
    if(quats)rig.quaternion.set(cubic(quats,i,u,1),cubic(quats,i,u,2),cubic(quats,i,u,3),cubic(quats,i,u,0)).normalize();
    else rig.rotation.set(tmp[34]*RAD,tmp[35]*RAD,tmp[36]*RAD,'ZYX');
    groundPose(actor,flight?.some(([a,b])=>f>a&&f<b),boxes);
  }
  function pose(c,f,effectFrame=null){
    display=effectFrame;
    clip=c;frame=Math.max(0,Math.min(c.frames.length-1,f));
    const source=effectFrame!=null&&c.perform?c.perform:c.frames;
    const defender=effectFrame!=null&&c.fx?.defender;
    guard.rig.visible=guard.contact.visible=!!defender;
    if(defender){
      if(!paths.has(defender)){
        if(defender.length!==c.fx.clock.length)throw Error('防守动作与播放帧数不一致');
        const samples=sampledPath(c,(at,beat,boxes)=>{
          applyPose(striker,source,at,c.flights,boxes);
          applyPose(guard,defender,beat,c.fx.defenderFlights,boxes);
        });
        paths.set(defender,{samples,tracks:new Map()});
      }
      applyPose(guard,defender,display,c.fx.defenderFlights);
    }
    applyPose(striker,source,frame,c.flights);
    lane.visible=!!defender||['show','locomotion','dance'].includes(c.group);
    disc.visible=!defender&&!lane.visible&&(c.loop||c.travel===true);
    disc.material.opacity=display==null?1:.24;
    needsDraw=true;
  }
  let recording=null;
  function capture(width,height){
    recording=width?{width,height}:null;
    orbit.enabled=!recording;
    resize=true;
  }
  function draw(){
    if(!clip||!needsDraw&&!resize)return;
    if(resize){
      const w=recording?.width||canvas.clientWidth,h=recording?.height||canvas.clientHeight;
      if(w<1||h<1)return;
      camera.aspect=w/h;camera.updateProjectionMatrix();
      const dpr=recording?1:Math.min(devicePixelRatio,Math.sqrt(2150000/(w*h)),2);
      renderer.setDrawingBufferSize(w,h,dpr);resize=false;
    }
    cameraPose();
    defaultCamera.copy(camera.position);
    stage.frame(clip,display,camera,orbit.target,canShake&&!custom&&preset==='auto',preset==='study');
    renderer.render(scene,camera);
    camera.position.copy(defaultCamera);
    needsDraw=false;
  }
  new ResizeObserver(()=>{resize=true}).observe(canvas);
  function view(name){preset=name;custom=false;needsDraw=true;draw()}
  let detail;
  async function quality(high){
    if(high&&!detail){
      const source=await loadGeometry();
      if(source.length!==geo.length)throw Error('高清模型与关节不匹配');
      detail??=geometry(source);
    }
    const shapes=high?detail:geo;
    for(const actor of [striker,guard])actor.surfaces.forEach((m,i)=>{m.geometry=shapes[i]});
    needsDraw=true;
  }
  return {pose,view,draw,capture,renderer,canvas,model,scene,quality};
}
