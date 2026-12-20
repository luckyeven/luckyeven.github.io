import * as T from './vendor/three/core.js';
import {loadGeometry,decodePreview} from './b93-buffers.js?v=5';

function buildGeometry(records,count) {
  if(records.length!==count)throw Error('显示模型和关节表的版本不同');
  return records.map(({vertices,indices})=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(vertices,3));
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
export async function mount(container,model,{small=false,onPick,onLost,lesson=false}={}) {
  const canvas=document.createElement('canvas');
  const flags={alpha:true,antialias:true,powerPreference:'high-performance'};
  // Check capability on this canvas. Some browsers expose the interface
  // but cannot allocate a context, particularly on long lesson pages.
  const context=canvas.getContext('webgl2',flags);
  if(!context)throw Error('当前浏览器不支持 WebGL 2');
  const gl=new T.WebGLRenderer({canvas,context,...flags});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault(); onLost?.();});
  const count=model.links.reduce((n,l)=>n+l.visuals.length,0);
  const preview=model.preview??(await import('./b93-data.js?v=5')).preview;
  const lightweight=buildGeometry(await decodePreview(preview),count);
  let meshes=null;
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
      const m=new T.Mesh(lightweight[next++],paint(v));
      locate(m,v);m.scale.fromArray(v.scale);
      m.userData={owner,base:m.material.emissive.clone()};group.add(m); display.push(m);
    }
    for(const b of l.boxes) {
      const box=new T.Mesh(new T.BoxGeometry(...b.size),new T.MeshStandardMaterial({color:0x50759b,roughness:.69,transparent:true,opacity:.82}));
      locate(box,b);box.userData={owner};group.add(box); boxes.push(box);
    }
  }
  const dotGeo=new T.SphereGeometry(.012,12,8);
  model.joints.forEach((j,i)=>{
    const pivot=new T.Group();
    locate(pivot,j);links.get(j.parent).add(pivot);
    const body=links.get(j.child); pivot.add(body);
    joints.push({body,axis:new T.Vector3(...j.axis).normalize()});
    const dot=new T.Mesh(dotGeo,new T.MeshBasicMaterial({color:0x33c9fb,depthTest:false,transparent:true,depthWrite:false}));
    dot.renderOrder=5; dot.userData={owner:i};pivot.add(dot);dots.push(dot);
  });
  container.prepend(canvas);
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','玄盾 B93 三维模型，拖动可旋转');
  const orbit=new T.OrbitControls(camera,canvas);
  orbit.enablePan=!small; orbit.enableZoom=!small; orbit.minDistance=.5;orbit.maxDistance=9;
  orbit.maxPolarAngle=Math.PI*.92;
  // Controller events coalesce into one draw. Playback is already in RAF:
  // render the current pose in that callback instead of scheduling a second one.
  let queued=0,playing=false;
  function draw(){
    if(queued || playing)return;
    queued=requestAnimationFrame(()=>{queued=0;gl.render(scene,camera);});
  }
  const debug=context.getExtension('WEBGL_debug_renderer_info');
  const software=!!debug && /SwiftShader|llvmpipe|software|WARP/i.test(context.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  let slow=software,previous=0,debt=0,detail=true;
  canvas.dataset.detail='motion';
  let width=0,height=0;
  function resolution(){
    if(!width || !height)return;
    const ratio=Math.min(devicePixelRatio||1,small?2:1.85);
    const pixelBudget=slow?135000:780000;
    const scale=playing ? Math.min(ratio,Math.sqrt(pixelBudget/(width*height))) : ratio;
    if(canvas.width!==Math.floor(width*scale)||canvas.height!==Math.floor(height*scale))
      gl.setDrawingBufferSize(width,height,scale);
  }
  function adapt(){
    const low=!meshes || (playing && slow);
    if(detail===low)return;
    detail=low;
    const chosen=low?lightweight:meshes;
    for(let i=0;i<display.length;i++)display[i].geometry=chosen[i];
    canvas.dataset.detail=low?'motion':'full';
  }
  // The full buffers can arrive much later. Never block the player or
  // reset a user's camera, phase or sliders during this refinement.
  async function refine(){
    try{
      const records=await loadGeometry();
      const high=[];
      for(let i=0;i<count;i+=8){
        if(playing && slow)await new Promise(r=>setTimeout(r,40));
        else await new Promise(r=>requestAnimationFrame(r));
        const batch=records.slice(i,i+8);
        high.push(...buildGeometry(batch,batch.length));
      }
      if(high.length!==count)throw Error('高清网格数与模型不符');
      meshes=high;
      adapt();draw();
    }catch(error){
      console.warn('高清细节暂不可用，继续使用轻量模型',error);
    }
  }
  function setPlaying(on){
    if(playing===on)return;
    playing=on;previous=0;debt=0;
    if(on){
      cancelAnimationFrame(queued);queued=0;
    }
    resolution();adapt();draw();
  }
  function renderFrame(now){
    if(!playing)setPlaying(true);
    if(!slow && previous){
      const dt=now-previous;
      // Ignore isolated long tasks. Switch only on sustained missed frames.
      debt=Math.max(0,debt+(dt>24?1:-1));
      if(debt>=4){slow=true;resolution();}
    }
    previous=now;adapt();gl.render(scene,camera);
  }
  orbit.addEventListener('change',draw);
  let distance=4;
  function view(name='angle',focus,radius=distance) {
    const angles={angle:.52,front:0,left:Math.PI/2,back:Math.PI};
    const a=angles[name]??angles.angle, h=name==='angle'?.112:.012;
    orbit.target.fromArray(focus||[.02,0,.865]);
    camera.position.set(Math.cos(a)*radius,Math.sin(a)*radius,h*radius).add(orbit.target);
    orbit.update();draw();
  }
  function resize() {
    const w=container.clientWidth,h=container.clientHeight;
    if(!w || !h)return;
    width=w;height=h;resolution();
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
  function pose({q,move=[0,0,0],rot=[0,0,0]},time) {
    rig.position.set(.03+move[0],move[1],1.055+move[2]);
    rig.rotation.set(...rot,'ZYX');
    joints.forEach(({body,axis},i)=>body.quaternion.setFromAxisAngle(axis,q[i]));
    if(time===undefined)draw();else renderFrame(time);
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
  if(!lesson)refine();
  return {pose,focus,view,canvas,setPlaying,zoom(factor){
    const offset=camera.position.clone().sub(orbit.target);
    camera.position.copy(offset.multiplyScalar(factor)).add(orbit.target); orbit.update();
  }};
}
