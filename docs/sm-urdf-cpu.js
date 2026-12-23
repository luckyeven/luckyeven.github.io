// CPU fallback for the B93 lesson viewer. Both renderers consume the same
// indexed preview, URDF visual transforms, joint order and 29° camera.
import {decodePreview} from './b93-buffers.js?v=7';
import {forward,mul,mv,rpy,sub} from './b93-fk.js';

async function visuals(model){
  const records=await decodePreview(model.preview);
  let n=0;
  const meshes=model.links.flatMap(link=>link.visuals.map(v=>{
    const {vertices,indices}=records[n++];
    const R=rpy(v.rpy),normals=new Float32Array(vertices.length);
    for(let i=0;i<vertices.length;i+=3){
      const [x,y,z]=mv(R,[0,1,2].map(k=>vertices[i+k]*v.scale[k]));
      vertices[i]=x+v.xyz[0];vertices[i+1]=y+v.xyz[1];vertices[i+2]=z+v.xyz[2];
    }
    // Area-weighted normals. The preview already splits hard edges.
    for(let i=0;i<indices.length;i+=3){
      const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
      for(let j=0;j<3;j++){
        const u=(j+1)%3,w=(j+2)%3;
        const t=(vertices[b+u]-vertices[a+u])*(vertices[c+w]-vertices[a+w])-
                (vertices[b+w]-vertices[a+w])*(vertices[c+u]-vertices[a+u]);
        normals[a+j]+=t;normals[b+j]+=t;normals[c+j]+=t;
      }
    }
    for(let i=0;i<normals.length;i+=3){
      const length=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;
      normals[i]/=length;normals[i+1]/=length;normals[i+2]/=length;
    }
    const gain=v.finish==='navy'?1.18:['blue','red'].includes(v.finish)?1.6:1;
    return {name:link.name,vertices,indices,normals,color:v.rgba.map(x=>255*x*gain)};
  }));
  if(n!==records.length)throw Error('玄盾模型的网格与连杆记录不匹配');
  return meshes;
}

// Screen-space barycentrics interpolate reciprocal depth and illumination.
// One reusable vertex scratchpad and depth buffer per mounted viewer.
function triangles({indices,color},p,frame,depth,chosen){
  const {width:w,height:h,data}=frame;
  const red=color[0],green=color[1],blue=color[2];
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*4,b=indices[i+1]*4,c=indices[i+2]*4;
    if(!p[a+2]||!p[b+2]||!p[c+2])continue;
    const x=p[a],y=p[a+1],u=p[b]-x,v=p[b+1]-y,s=p[c]-x,t=p[c+1]-y;
    const area=u*t-v*s;
    if(area>=0)continue;
    const x0=Math.max(0,Math.ceil(x+Math.min(0,u,s))),x1=Math.min(w-1,x+Math.max(0,u,s));
    const y0=Math.max(0,Math.ceil(y+Math.min(0,v,t))),y1=Math.min(h-1,y+Math.max(0,v,t));
    for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
      const B=((k-x)*t-(j-y)*s)/area,C=((j-y)*u-(k-x)*v)/area,A=1-B-C;
      if(A<0||B<0||C<0)continue;
      const at=j*w+k,z=A*p[a+2]+B*p[b+2]+C*p[c+2];
      if(z<=depth[at])continue;
      depth[at]=z;
      const light=A*p[a+3]+B*p[b+3]+C*p[c+3];
      data[4*at]=red*light+(chosen?7:0);
      data[4*at+1]=green*light+(chosen?48:0);
      data[4*at+2]=blue*light*1.1+(chosen?98:0);
      data[4*at+3]=255;
    }
  }
}

export async function mountCPU(container,model){
  const meshes=await visuals(model);
  const p=new Float32Array(4*Math.max(...meshes.map(m=>m.vertices.length/3)));
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('浏览器无法显示玄盾模型');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','玄盾 B93 三维模型，拖动可旋转');
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none';
  container.prepend(canvas);
  let azimuth,elevation,center,distance,basis,focal,frame,depth,width,height;
  let state=forward(model),selected=-1,queued=0,disposed=false;
  function project(i){
    if(!basis||!model.joints[i])return null;
    const pos=state.joints[model.joints[i].name].p;
    const [u,v,z]=mv(basis,sub(pos,center)),d=distance-z;
    const x=width/2+u*focal/d,y=height/2+v*focal/d;
    return {x,y,visible:d>=.05&&d<=24&&x>=0&&x<=width&&y>=0&&y<=height};
  }
  function render(){
    queued=0;
    width=container.clientWidth;height=container.clientHeight;
    if(!width||!height||disposed)return;
    const scale=Math.min(2,Math.sqrt(550000/(width*height)));
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    if(!frame||frame.width!==w||frame.height!==h){
      canvas.width=w;canvas.height=h;
      frame=ctx.createImageData(w,h);depth=new Float32Array(w*h);
    }else{depth.fill(0);frame.data.fill(0);}
    const c=Math.cos(azimuth),s=Math.sin(azimuth),u=Math.cos(elevation),v=Math.sin(elevation);
    basis=[-s,c,0,c*v,s*v,-u,c*u,s*u,v];
    focal=height/(2*Math.tan(29*Math.PI/360));
    const f=focal*h/height;
    for(const mesh of meshes){
      const link=state.links[mesh.name],R=mul(basis,link.R),T=mv(basis,sub(link.p,center));
      const {vertices:V,normals:N}=mesh;
      for(let i=0,j=0;i<V.length;i+=3,j+=4){
        const x=V[i],y=V[i+1],z=V[i+2],d=distance-T[2]-R[6]*x-R[7]*y-R[8]*z;
        if(d<.05||d>24){p[j+2]=0;continue;}
        p[j]=w/2+(T[0]+R[0]*x+R[1]*y+R[2]*z)*f/d;
        p[j+1]=h/2+(T[1]+R[3]*x+R[4]*y+R[5]*z)*f/d;
        p[j+2]=1/d;
        const nx=R[0]*N[i]+R[1]*N[i+1]+R[2]*N[i+2];
        const ny=R[3]*N[i]+R[4]*N[i+1]+R[5]*N[i+2];
        const nz=R[6]*N[i]+R[7]*N[i+1]+R[8]*N[i+2];
        const shine=Math.max(0,.21*nx-.95*ny+.23*nz);
        p[j+3]=.68+.57*Math.max(0,-.52*nx-.77*ny+.36*nz)+.33*shine+1.8*shine**12;
      }
      triangles(mesh,p,frame,depth,mesh.name===model.joints[selected]?.child);
    }
    ctx.putImageData(frame,0,0);
    const joint=project(selected);
    if(joint?.visible){
      ctx.fillStyle='#ff872f';ctx.beginPath();
      ctx.arc(joint.x*w/width,joint.y*h/height,.024*f/distance,0,2*Math.PI);ctx.fill();
    }
    canvas.dispatchEvent(new Event('b93-draw'));
  }
  function draw(){if(!disposed&&!queued)queued=requestAnimationFrame(render);}
  function view(name='angle',target=[.02,0,.865],radius=3.95){
    azimuth=({angle:.52,front:0,left:Math.PI/2,back:Math.PI})[name]??.52;
    elevation=Math.atan(name==='angle'?.112:.012);
    distance=radius/Math.cos(elevation);center=target;draw();
  }
  function pose({q,rot,move}){
    const angles=Object.fromEntries(model.joints.map((j,i)=>[j.name,q[i]]));
    state=forward(model,angles,rot,move);draw();
  }
  const events=new AbortController(),opts={signal:events.signal};
  const observer=window.ResizeObserver?new ResizeObserver(draw):null;
  if(observer)observer.observe(container);else window.addEventListener('resize',draw,opts);
  let lastX,lastY;
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);
  },opts);
  canvas.addEventListener('pointermove',e=>{
    if(!e.isPrimary||!canvas.hasPointerCapture(e.pointerId))return;
    azimuth-=(e.clientX-lastX)*.013;
    elevation=Math.max(-1.3,Math.min(1.5,elevation+(e.clientY-lastY)*.013));
    lastX=e.clientX;lastY=e.clientY;draw();
  },opts);
  view();
  return {canvas,pose,project,view,focus(i){selected=i;draw();},dispose(){
    disposed=true;cancelAnimationFrame(queued);observer?.disconnect();events.abort();canvas.remove();
  }};
}
