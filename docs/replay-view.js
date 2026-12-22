// Both halves share mesh buffers and camera settings, but never pose or state.
import {poseFromFrame} from './b93-model.js?v=7';
import {forward} from './b93-fk.js?v=7';
import {decodePreview} from './b93-buffers.js?v=7';

function skeleton(canvas,model){
 const ctx=canvas.getContext('2d');
 return (rows,yaw,w,h)=>{
  const dpr=Math.min(2,devicePixelRatio);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  rows.forEach((row,i)=>{
   if(!row)return;
   const {q,rot,move}=poseFromFrame(row);
   const {links}=forward(model,Object.fromEntries(model.joints.map((j,k)=>[j.name,q[k]])),rot,move);
   const x=w*(.25+i*.5),k=Math.min(w*.28,h*.35);
   const project=([a,b,c])=>[x+k*((a-move[0])*Math.cos(yaw)+(b-move[1])*Math.sin(yaw)),h*.86-k*c];
   ctx.save();ctx.beginPath();ctx.rect(w*i/2,0,w/2,h);ctx.clip();
   ctx.strokeStyle=i?'#dc7544':'#3d83d7';ctx.lineWidth=6;ctx.lineCap='round';
   for(const j of model.joints){
    ctx.beginPath();ctx.moveTo(...project(links[j.parent].p));ctx.lineTo(...project(links[j.child].p));ctx.stroke();
    ctx.fillStyle='#91bcec';ctx.beginPath();ctx.arc(...project(links[j.child].p),3,0,Math.PI*2);ctx.fill();
   }
   ctx.restore();
  });
 };
}

export function viewer(model,refresh){
 const canvas=document.querySelector('#view'),fallback=document.querySelector('#fallback'),host=canvas.parentElement;
 let yaw=.6,previous=null,render=skeleton(fallback,model);
 fallback.hidden=false;
 host.addEventListener('pointerdown',e=>{
  if(e.target.tagName!=='CANVAS')return;
  host.setPointerCapture(e.pointerId);previous=e.clientX;
 });
 host.addEventListener('pointermove',e=>{
  if(previous===null)return;
  yaw-=(e.clientX-previous)*.013;previous=e.clientX;refresh();
 });
 host.addEventListener('lostpointercapture',()=>previous=null);
 function simple(){fallback.hidden=false;canvas.hidden=true;render=skeleton(fallback,model);refresh()}
 canvas.addEventListener('webglcontextlost',simple);
 Promise.all([import('./vendor/three/core.js'),decodePreview(model.preview)]).then(([T,chunks])=>{
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));renderer.setScissorTest(true);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.025,90);
  camera.up.set(0,0,1);
  scene.add(new T.HemisphereLight(0xf3f8ff,0x9daeca,1.9));
  for(const [x,y,z,c,p] of [[4,-4,7,0xfff4e8,3.75],[-4,3,4,0xc6e6ff,5.45],[2,5,1,0xd5eaff,1.6],[0,-3,1,0xc5daff,.9]]){
   const l=new T.DirectionalLight(c,p);l.position.set(x,y,z);scene.add(l);
  }
  const geometry=chunks.map(({vertices,indices})=>{
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(vertices,3));
   g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();return g;
  });
  const rig=new T.Group(),links={},paints=[{},{}],parts=[];
  const colors={navy:0x304965,graphite:0x273546,gunmetal:0x374355,alloy:0xb3c8d9,glass:0x101a29,blue:0x226bff,red:0xf3384a};
  const copper={...colors,navy:0xb34c26,graphite:0x512c23,alloy:0xe0bc95};
  const coord=(o,v)=>{o.position.fromArray(v.xyz);o.rotation.set(...v.rpy,'ZYX')};
  scene.add(rig);
  for(const l of model.links){
   const obj=links[l.name]=new T.Group();
   for(const v of l.visuals){
    const f=v.finish;
    const mats=paints.map((store,i)=>store[f]??=new T.MeshStandardMaterial({color:(i?copper:colors)[f],metalness:f==='alloy'?.6:.35,roughness:.4}));
    const m=new T.Mesh(geometry[parts.length],mats[0]);coord(m,v);m.scale.fromArray(v.scale);obj.add(m);
    parts.push({m,mats});
   }
  }
  rig.add(links[model.links[0].name]);
  const joints=model.joints.map(j=>{
   const pivot=new T.Group();coord(pivot,j);links[j.parent].add(pivot);pivot.add(links[j.child]);
   return {obj:links[j.child],axis:new T.Vector3(...j.axis).normalize()};
  });
  const tile=document.createElement('canvas');tile.width=tile.height=384;
  const ctx=tile.getContext('2d');
  function plane(texture,size,z){
   const o=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
   o.position.z=z;scene.add(o);return o;
  }
  function fade(end,alpha){
   const g=ctx.createRadialGradient(192,192,0,192,192,192);g.addColorStop(0,alpha);g.addColorStop(1,end);
   ctx.fillStyle=g;ctx.fillRect(0,0,384,384);
  }
  fade('#15243900','#10253b66');
  const shadow=plane(new T.CanvasTexture(tile),1.3,.001);
  const floor=document.createElement('canvas');floor.width=floor.height=768;
  const grid=floor.getContext('2d');
  grid.strokeStyle='#6081ae66';grid.lineWidth=1.7;
  for(let i=0;i<769;i+=32){grid.moveTo(i,0);grid.lineTo(i,768);grid.moveTo(0,i);grid.lineTo(768,i)}grid.stroke();
  grid.globalCompositeOperation='destination-in';
  const grad=grid.createRadialGradient(384,384,10,384,384,380);grad.addColorStop(0,'white');grad.addColorStop(1,'#ffffff00');
  grid.fillStyle=grad;grid.fillRect(0,0,768,768);
  const ground=plane(new T.CanvasTexture(floor),6,-.004);
  let W,H;
  render=(rows,yaw,w,h)=>{
   if(w!==W||h!==H){W=w;H=h;renderer.setSize(w,h,false)}
   camera.aspect=w/(2*h);camera.updateProjectionMatrix();
   const dist=Math.max(4.65,3.04/camera.aspect);
   rows.forEach((row,i)=>{
    renderer.setViewport(w*i/2,0,w/2,h);renderer.setScissor(w*i/2,0,w/2,h);renderer.clear();
    if(!row)return;
    const {q,rot,move:[a,b,c]}=poseFromFrame(row),x=a+.03;
    rig.position.set(x,b,c+1.055);rig.rotation.set(...rot,'ZYX');
    for(const {m,mats} of parts)m.material=mats[i];
    joints.forEach(({obj,axis},j)=>obj.quaternion.setFromAxisAngle(axis,q[j]));
    shadow.position.set(x,b,.001);ground.position.set(Math.round(x),Math.round(b),-.004);
    const z=.95+Math.max(0,c-.05)*.8;
    camera.position.set(x+dist*Math.sin(yaw),b-dist*Math.cos(yaw),z+dist*.205);camera.lookAt(x,b,z);renderer.render(scene,camera);
   });
  };
  fallback.hidden=true;refresh();
 }).catch(simple);
 return rows=>render(rows,yaw,host.clientWidth,host.clientHeight);
}
