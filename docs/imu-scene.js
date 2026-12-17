// Orthographic projection with a small depth buffer. All geometry shares R_WB.
// No remote renderer, models, textures or device sensors.
import {toMatrix} from './imu-math.js';
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const delta=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
const chalk=[221,233,248], ice=[160,185,210], graphite=[33,49,71], glass=[14,32,49], cyan=[66,231,223];
const faces=[];
function face(a,b,c,color){
  const n=cross(delta(b,a),delta(c,a));
  if(Math.hypot(...n)>1e-8) faces.push({triangle:[a,b,c],normal:unit(n),color});
}
// Rounded rectangular cross-sections, with chamfered transitions at the seams.
function housing(center,levels,color,orient=([x,y,z])=>[x,y,z]){
  let last;
  const point=p=>orient(p).map((x,i)=>x+center[i]);
  for(const [z,l,w,r] of levels){
    const ring=[];
    for(let i=0;i<4;i++){
      for(let j=0;j<=4;j++){
        const a=(i+j/4)*Math.PI/2;
        ring.push(point([(i===1||i===2?-1:1)*(l-r)+Math.cos(a)*r,
          (i<2?1:-1)*(w-r)+Math.sin(a)*r,z]));
      }
    }
    for(let i=0;i<ring.length;i++){
      const k=(i+1)%ring.length;
      if(!last)face(point([0,0,z]),ring[k],ring[i],color);
      else {
        face(last[i],last[k],ring[k],color);
        face(last[i],ring[k],ring[i],color);
      }
      if(z===levels.at(-1)[0])face(point([0,0,z]),ring[i],ring[k],color);
    }
    last=ring;
  }
}
function box(center,l,w,h,color,r=.025,orient){
  const b=Math.min(l,w,h,r)*.55;
  housing(center,[[-h,l-b,w-b,r*.42],[-h+b,l,w,r],[h-b,l,w,r],[h,l-b,w-b,r*.42]],color,orient);
}
function bearing(center,rad,w,color){
  housing(center,[[-w,rad*.82,rad*.82,rad*.82],[-w*.72,rad,rad,rad],
    [w*.72,rad,rad,rad],[w,rad*.82,rad*.82,rad*.82]],color,([x,y,z])=>[x,z,-y]);
}
// Head, brow, visor and optical strip. The front normal is +X.
box([0,0,.33],.115,.125,.13,graphite,.06);
housing([0,0,0],[[.36,.14,.15,.07],[.44,.205,.215,.08],[.65,.204,.22,.08],[.72,.15,.16,.07]],chalk);
box([.171,0,.55],.059,.211,.098,glass,.046);
box([.231,0,.56],.007,.137,.012,cyan,.005);
box([.2,0,.42],.019,.075,.014,ice,.008);
housing([0,0,0],[[-.69,.141,.204,.06],[-.36,.202,.32,.09],[.16,.254,.403,.09],[.236,.18,.275,.07]],graphite);
box([0,0,.238],.175,.225,.025,ice,.02);
housing([.025,0,0],[[-.455,.155,.208,.055],[-.35,.196,.302,.066],[-.02,.243,.414,.074],
  [.119,.248,.434,.068],[.225,.166,.303,.05]],chalk);
box([.258,0,.01],.024,.116,.052,graphite,.018);
box([.283,0,.016],.004,.072,.012,cyan,.003);
for(let i=0;i<3;i++)box([.02,0,-.495-i*.08],.171-i*.01,.225-i*.009,.027,ice,.019);
for(const side of [-1,1]){
  bearing([0,side*.213,.525],.079,.028,graphite);
  bearing([0,side*.242,.525],.049,.012,ice);
  bearing([0,side*.447,.014],.168,.12,graphite);
  box([0,side*.566,-.208],.116,.111,.232,graphite,.061);
  housing([0,side*.558,0],[[-.165,.162,.119,.055],[.061,.187,.131,.062],[.156,.154,.12,.056],[.199,.108,.08,.04]],ice);
  bearing([0,side*.691,.014],.113,.021,chalk);
  bearing([0,side*.712,.014],.069,.01,graphite);
  bearing([0,side*.722,.014],.044,.009,ice);
  box([0,side*.572,-.347],.146,.122,.133,chalk,.058);
}
const az=-.89, el=.39, right=[-Math.sin(az),Math.cos(az),0],
  eye=[Math.cos(el)*Math.cos(az),Math.cos(el)*Math.sin(az),Math.sin(el)], up=cross(eye,right);
const axes=[right,up,eye], light=unit([.64,-.34,.93]);
function project(m){
  const cols=m.map((_,i)=>m.map(r=>r[i]));
  return axes.map(ax=>cols.map(col=>dot(ax,col)));
}
// Software rasterization keeps intersecting parts correctly occluded when pitched through 90°.
export function raster(q,size,rgba,zbuf){
  const m=toMatrix(q),rot=project(m),mid=size/2,k=size*.348;
  const lamp=m.map((_,i)=>dot(m.map(r=>r[i]),light));
  const pixel=v=>[mid+k*dot(rot[0],v),mid-k*dot(rot[1],v),dot(rot[2],v)];
  rgba.fill(0);zbuf.fill(-Infinity);
  for(const {normal,triangle,color} of faces){
    const view=dot(normal,rot[2]);
    if(view<=0)continue;
    const lambert=Math.max(0,dot(normal,lamp));
    const shade=color===cyan?1:.59+.32*lambert+.13*view;
    const spec=color===cyan?0:12*Math.pow(1-view,2)+23*Math.pow(lambert,12);
    const [r,g,b]=color.map(x=>x*shade+spec);
    const [[ox,oy,oz],[bx,by,bz],[cx,cy,cz]]=triangle.map(pixel);
    const area=(bx-ox)*(cy-oy)-(by-oy)*(cx-ox);
    if(Math.abs(area)<1e-9)continue;
    const x0=Math.max(0,Math.ceil(Math.min(ox,bx,cx))), x1=Math.min(size-1,Math.max(ox,bx,cx));
    const y0=Math.max(0,Math.ceil(Math.min(oy,by,cy))), y1=Math.min(size-1,Math.max(oy,by,cy));
    const ux=(cy-oy)/area,uy=(ox-cx)/area,vx=(oy-by)/area,vy=(bx-ox)/area;
    for(let y=y0;y<=y1;y++){
      let u=ux*(x0-ox)+uy*(y-oy),v=vx*(x0-ox)+vy*(y-oy);
      for(let x=x0;x<=x1;x++,u+=ux,v+=vx){
        if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue;
        const p=y*size+x,depth=oz+u*(bz-oz)+v*(cz-oz);
        if(depth<zbuf[p])continue;
        zbuf[p]=depth;
        const j=p*4;
        rgba[j]=r;rgba[j+1]=g;rgba[j+2]=b;rgba[j+3]=255;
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
  return q=>{
    raster(q,size,pic.data,zbuf);pen.putImageData(pic,0,0);
    ctx.setTransform(2,0,0,2,0,0);
    ctx.clearRect(0,0,320,280);
    ctx.lineCap='round';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 11px system-ui,sans-serif';
    for(let i=-7;i<=7;i++){
      const foot=(x,y)=>[157+17*(right[0]*x+right[1]*y),226-17*(up[0]*x+up[1]*y)];
      for(const [a,b] of [[foot(i,-8),foot(i,8)],[foot(-8,i),foot(8,i)]]){
        line(...a,...b,i===0?'#56708d92':'#56708d42',.7);
      }
    }
    ctx.fillStyle='#07172670';ctx.beginPath();ctx.ellipse(157,226,69,13,0,0,2*Math.PI);ctx.fill();
    ctx.drawImage(layer,27,8,260,260);
    const r=project(toMatrix(q));
    ['X','Y','Z'].forEach((tag,i)=>arrow(157,138,110*r[0][i],-110*r[1][i],['#ff9475','#68e1b3','#82baff'][i],tag));
    ctx.fillStyle='white';ctx.beginPath();ctx.arc(157,138,3.3,0,Math.PI*2);ctx.fill();
    arrow(295,104,0,57,'#ffcf6f','g');
  };
}
