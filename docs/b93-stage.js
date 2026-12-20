import * as T from './vendor/three/core.js';
import {loadGeometry} from './b93-buffers.js?v=3';

async function readGeometry(count) {
  const records=await loadGeometry();
  if(records.length!==count)throw Error('显示模型和关节表的版本不同');
  return records.map(({vertices,indices})=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(vertices,3));
    geo.setIndex(new T.BufferAttribute(indices,1));
    geo.computeVertexNormals();
    return geo;
  });
}
function locate(obj,{xyz,rpy}) {
  obj.position.fromArray(xyz); obj.rotation.set(...rpy,'ZYX');
}
function paint(v) {
  const lamp = ['red','blue'].includes(v.finish), glass=v.finish==='glass';
  const color = new T.Color().setRGB(...v.rgba.slice(0,3),T.SRGBColorSpace);
  if(v.finish==='navy') color.multiplyScalar(1.45);
  return new T.MeshStandardMaterial({color, metalness:glass?.42:.24,roughness:glass?.18:.55,
    emissive:lamp?color:0,emissiveIntensity:lamp?1.8:1});
}
function ground(scene) {
  const c=document.createElement('canvas'); c.width=c.height=256;
  const ctx=c.getContext('2d'), sh=ctx.createRadialGradient(128,128,1,128,128,128);
  sh.addColorStop(0,'rgba(14,38,71,.48)');sh.addColorStop(.5,'rgba(24,50,95,.20)');sh.addColorStop(1,'rgba(5,25,50,0)');
  ctx.fillStyle=sh;ctx.fillRect(0,0,256,256);
  const texture=new T.CanvasTexture(c);
  const shade=new T.Mesh(new T.PlaneGeometry(1.15,1.55),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
  scene.add(shade);
  for(const radius of [.69,.72]){
    const ring=new T.Mesh(new T.RingGeometry(radius,radius+.003,180),new T.MeshBasicMaterial({color:0x51749d,transparent:true,opacity:.29,side:T.DoubleSide}));
    scene.add(ring);
  }
}
export async function mount(container,model,{small=false,onPick,onLost}={}) {
  const gl = new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  const canvas=gl.domElement;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); onLost?.();});
  const meshes=await readGeometry(model.links.reduce((n,l)=>n+l.visuals.length,0));
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(29,1,.05,24);
  camera.up.set(0,0,1);
  const rig=new T.Group(), links=new Map(), joints=[], display=[], boxes=[], dots=[];
  scene.add(rig);
  scene.add(new T.HemisphereLight(0xe7f2ff,0xaabed7,1.65));
  for(const [x,y,z,col,power] of [[3,-3,4,0xffffff,3.25],[2,4,2,0xc7deff,2.1],[-3,-1,2,0xe3f8ff,4.3],[-1,2,0,0x9dbdff,1.2]]){
    const light=new T.DirectionalLight(col,power);
    light.position.set(x,y,z); scene.add(light);
  }
  ground(scene);
  let next=0, current=-1, mode='body';
  for (const l of model.links) {
    const group=new T.Group();
    links.set(l.name,group);
    const owner=model.joints.findIndex(j=>j.child===l.name);
    if (owner<0) rig.add(group);
    for(const v of l.visuals) {
      const m=new T.Mesh(meshes[next++],paint(v));
      locate(m,v);m.scale.fromArray(v.scale);
      m.userData={owner,base:m.material.emissive.clone()};group.add(m); display.push(m);
    }
    for(const b of l.boxes) {
      const box=new T.Mesh(new T.BoxGeometry(...b.size),new T.MeshStandardMaterial({color:0x50759b,roughness:.69,transparent:true,opacity:.82}));
      locate(box,b);box.userData={owner};group.add(box); boxes.push(box);
    }
  }
  const dotGeo=new T.SphereGeometry(.012,16,12);
  model.joints.forEach((j,i)=>{
    const pivot=new T.Group();
    locate(pivot,j);links.get(j.parent).add(pivot);
    const body=links.get(j.child); pivot.add(body);
    joints.push({body,axis:new T.Vector3(...j.axis).normalize()});
    const dot=new T.Mesh(dotGeo,new T.MeshBasicMaterial({color:0x33c9fb,depthTest:false}));
    dot.renderOrder=5; dot.userData={owner:i};pivot.add(dot);dots.push(dot);
  });
  container.prepend(canvas);
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','玄盾 B93 三维模型，拖动可旋转');
  const orbit=new T.OrbitControls(camera,canvas);
  orbit.enablePan=!small; orbit.enableZoom=!small; orbit.minDistance=.5;orbit.maxDistance=9;
  orbit.maxPolarAngle=Math.PI*.92;
  let queued=false;
  function draw(){
    if(queued)return;
    queued=true;
    requestAnimationFrame(()=>{queued=false;gl.render(scene,camera);});
  }
  orbit.addEventListener('change',draw);
  let distance=4;
  function view(name='angle') {
    const angles={angle:.52,front:0,left:Math.PI/2,back:Math.PI};
    const a=angles[name]??angles.angle, h=name==='angle'?.112:.012;
    orbit.target.set(.02,0,.865);
    camera.position.set(Math.cos(a)*distance,Math.sin(a)*distance,h*distance).add(orbit.target);
    orbit.update();draw();
  }
  function resize() {
    const w=container.clientWidth,h=container.clientHeight;
    if(!w || !h)return;
    gl.setPixelRatio(Math.min(devicePixelRatio||1,small?2:1.85));
    gl.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    const d=Math.max(3.94,(small?2.95:2.58)/camera.aspect);
    camera.position.sub(orbit.target).multiplyScalar(d/distance).add(orbit.target);
    distance=d;orbit.update();draw();
  }
  function focus(i=current,m=mode) {
    current=i;mode=m;
    for(const mesh of display){
      const mat=mesh.material, chosen=mesh.userData.owner===i && i>=0;
      mesh.visible=mode!=='collision';
      mat.transparent=mode==='axes'; mat.opacity=mode==='axes'?(chosen?.72:.2):1;
      mat.depthWrite=mode!=='axes';
      mat.emissive.copy(mesh.userData.base);
      if(chosen)mat.emissive.add(new T.Color(0x104f93));
    }
    boxes.forEach(b=>{b.visible=mode==='collision';b.material.color.set(b.userData.owner===i?0xf58435:0x50759b);});
    dots.forEach((d,n)=>{
      d.visible=mode==='axes'||i===n;d.scale.setScalar(n===i?2:1);
      d.material.color.set(n===i?0xff872f:0x1789cc);d.renderOrder=i===n?6:5;
    });
    draw();
  }
  function pose({q,move=[0,0,0],rot=[0,0,0]}) {
    rig.position.set(.03+move[0],move[1],1.055+move[2]);
    rig.rotation.set(...rot,'ZYX');
    joints.forEach(({body,axis},i)=>body.quaternion.setFromAxisAngle(axis,q[i]));
    draw();
  }
  if(onPick){
    let from;
    canvas.addEventListener('pointerdown',e=>{from=[e.clientX,e.clientY];});
    canvas.addEventListener('pointerup',e=>{
      if(!from || Math.hypot(e.clientX-from[0],e.clientY-from[1])>5)return;
      const r=canvas.getBoundingClientRect(), ray=new T.Raycaster();
      ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera);
      const hit=ray.intersectObjects(mode==='collision'?boxes:display,false)[0];
      const pick=mode==='axes'?ray.intersectObjects(dots,false)[0]||hit:hit;
      if(pick && pick.object.userData.owner>=0)onPick(pick.object.userData.owner);
    });
  }
  const observer=new ResizeObserver(resize);
  resize();view();focus();observer.observe(container);
  return {pose,focus,view,canvas,zoom(factor){
    const offset=camera.position.clone().sub(orbit.target);
    camera.position.copy(offset.multiplyScalar(factor)).add(orbit.target); orbit.update();
  }};
}
