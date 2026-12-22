// The IMU card and the left/right multiplication comparison share a single
// rigid, zero-joint B93. Draw in the same fixed projection as the XYZ arrows.
import {toMatrix} from './imu-math.js';
import {lessonModel} from './b93-lesson.js';
import {forward,basePosition,point,sub,add,mv,mul,rpy,dot,cross} from './b93-fk.js';
import {decodePreview} from './b93-buffers.js?v=7';

const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
let body;
async function loadBody(){
  const model=await lessonModel(),parts=await decodePreview(model.preview);
  const {links}=forward(model),faces=[];
  let next=0,radius=0;
  for(const link of model.links){
    const frame=links[link.name];
    for(const visual of link.visuals){
      const {vertices,indices}=parts[next++],points=[];
      const center=sub(point(frame,visual.xyz),basePosition);
      const matrix=mul(frame.R,rpy(visual.rpy));
      const color=visual.rgba.slice(0,3).map(x=>x*255);
      for(let i=0;i<vertices.length;i+=3){
        const p=add(center,mv(matrix,visual.scale.map((s,j)=>s*vertices[i+j])));
        points.push(p);radius=Math.max(radius,Math.hypot(...p));
      }
      for(let i=0;i<indices.length;i+=3){
        const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
        const n=cross(sub(b,a),sub(c,a));
        if(Math.hypot(...n)>1e-12)faces.push({a,b,c,normal:unit(n),color});
      }
    }
  }
  if(!radius||next!==parts.length)throw Error('实验机网格与 URDF 不匹配');
  return {faces,scale:.48/radius};
}
const az=-.89, el=.39, right=[-Math.sin(az),Math.cos(az),0],
  eye=[Math.cos(el)*Math.cos(az),Math.cos(el)*Math.sin(az),Math.sin(el)], up=cross(eye,right);
const axes=[right,up,eye], light=unit([.64,-.34,.93]);
function project(m){
  const cols=m.map((_,i)=>m.map(r=>r[i]));
  return axes.map(ax=>cols.map(col=>dot(ax,col)));
}
// Software rasterization keeps intersecting parts correctly occluded when pitched through 90°.
function raster(q,size,rgba,zbuf,{faces,scale}){
  const m=toMatrix(q),rot=project(m),mid=size/2,k=size*scale;
  const lamp=m.map((_,i)=>dot(m.map(r=>r[i]),light));
  const X=v=>mid+k*dot(rot[0],v),Y=v=>mid-k*dot(rot[1],v),Z=v=>dot(rot[2],v);
  rgba.fill(0);zbuf.fill(-Infinity);
  for(const {normal,a,b,c,color} of faces){
    const view=dot(normal,rot[2]);
    if(view<=0)continue;
    const ox=X(a),oy=Y(a),bx=X(b),by=Y(b),cx=X(c),cy=Y(c);
    const area=(bx-ox)*(cy-oy)-(by-oy)*(cx-ox);
    if(Math.abs(area)<1e-9)continue;
    const x0=Math.max(0,Math.ceil(Math.min(ox,bx,cx))), x1=Math.min(size-1,Math.max(ox,bx,cx));
    const y0=Math.max(0,Math.ceil(Math.min(oy,by,cy))), y1=Math.min(size-1,Math.max(oy,by,cy));
    if(x1<x0||y1<y0)continue;
    const oz=Z(a),bz=Z(b),cz=Z(c);
    // Lift the edge lighting on the dark grid to keep limbs and the visor legible.
    const lambert=Math.max(0,dot(normal,lamp)),shade=1.08+1.78*lambert+.46*view;
    const spec=92*(1-view)**3+60*lambert**12;
    const red=color[0]*shade+spec,green=color[1]*shade+spec,blue=color[2]*shade+spec;
    const ux=(cy-oy)/area,uy=(ox-cx)/area,vx=(oy-by)/area,vy=(bx-ox)/area;
    for(let y=y0;y<=y1;y++){
      let u=ux*(x0-ox)+uy*(y-oy),v=vx*(x0-ox)+vy*(y-oy);
      for(let x=x0;x<=x1;x++,u+=ux,v+=vx){
        if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue;
        const p=y*size+x,depth=oz+u*(bz-oz)+v*(cz-oz);
        if(depth<zbuf[p])continue;
        zbuf[p]=depth;
        const j=p*4;
        rgba[j]=red;rgba[j+1]=green;rgba[j+2]=blue;rgba[j+3]=255;
      }
    }
  }
}
export function bodyView(host,label){
  const canvas=document.createElement('canvas');
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',label);
  canvas.className='iq-robot';canvas.width=640;canvas.height=560;
  host.append(canvas);
  const ctx=canvas.getContext('2d');
  if(!ctx)return ()=>{};
  const layer=document.createElement('canvas'),size=520;
  layer.width=layer.height=size;
  const pen=layer.getContext('2d'),pic=pen.createImageData(size,size),zbuf=new Float32Array(size*size);
  function line(x,y,x1,y1,color,w=1){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1);
    ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
  }
  function arrow(x,y,dx,dy,color,tag){
    const len=Math.hypot(dx,dy);
    ctx.save();ctx.translate(x,y);
    if(len>11){
      ctx.rotate(Math.atan2(dy,dx));
      line(0,0,len-9,0,color,2.7);
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(len,0);
      ctx.lineTo(len-11,-4.6);ctx.lineTo(len-11,4.6);ctx.fill();
    }
    ctx.restore();
    const u=x+dx*(1+9/Math.max(1,len)),v=y+dy*(1+9/Math.max(1,len));
    ctx.fillStyle='#122947';ctx.beginPath();ctx.arc(u,v,8,0,2*Math.PI);ctx.fill();
    ctx.fillStyle=color;ctx.fillText(tag,u,v+.5);
  }
  // Draw axes immediately and preserve any edits while the local mesh loads.
  let mesh,latest;
  canvas.dataset.state='loading';
  body??=loadBody();
  body.then(data=>{
    mesh=data;canvas.dataset.state='ready';if(latest)draw(latest);
  },()=>{
    canvas.dataset.state='axes';if(latest)draw(latest);
  });
  function draw(q){
    latest=q;
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,320,280);
    ctx.lineCap='round';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 11px system-ui,sans-serif';
    for(let i=-7;i<=7;i++){
      const foot=(x,y)=>[157+17*(right[0]*x+right[1]*y),252-17*(up[0]*x+up[1]*y)];
      for(const [a,b] of [[foot(i,-8),foot(i,8)],[foot(-8,i),foot(8,i)]]){
        line(...a,...b,i===0?'#56708d92':'#56708d42',.7);
      }
    }
    if(mesh){
      raster(q,size,pic.data,zbuf,mesh);pen.putImageData(pic,0,0);
      ctx.drawImage(layer,27,8,260,260);
    }else{
      ctx.fillStyle='#d9ebff';
      ctx.fillText(canvas.dataset.state==='axes'?'模型暂不可用 · 仅显示坐标轴':'正在载入实验机 B93…',157,13);
    }
    const r=project(toMatrix(q));
    ['X','Y','Z'].forEach((tag,i)=>arrow(157,138,110*r[0][i],-110*r[1][i],['#ff9475','#68e1b3','#82baff'][i],tag));
    ctx.fillStyle='white';ctx.beginPath();ctx.arc(157,138,3.3,0,Math.PI*2);ctx.fill();
    arrow(295,104,0,57,'#ffcf6f','g');
  }
  return draw;
}
