// Orthographic projection of a stack of network layers. Each visible channel
// group has one sample neuron. A line selects its two representative neurons.
const rgba=(rgb,a)=>'rgba('+rgb+','+a+')';
const themes={forward:['42,144,255','77,223,255'],back:['245,121,49','255,185,79'],update:['15,183,134','92,250,189']};
const bound=(n,a,b)=>Math.min(b,Math.max(a,n));
const mix=(a,b,t)=>a+(b-a)*t;
export function layerView(canvas,signal,{mini=false,onPick,onTurn}={}){
 const ctx=canvas.getContext('2d');
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 let width=0,height=0,yaw=.64,tilt=.49,zoom=1,frame=0;
 let layers=[],nodes=[],links=[],selection={j:0},kind='forward',travel=null;
 let running=false,origin=0,speed=650,endCallback;
 const rgb=()=>themes[kind],reverse=()=>kind==='back';
 const limit=()=>layers.length-1;
 function glow(x,y,r,color,opacity){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,rgba(color,opacity));g.addColorStop(.42,rgba(color,opacity*.31));g.addColorStop(1,rgba(color,0));
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
 }
 function dot(x,y,r,color){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
 }
 function geometry(){
  if(!width||!layers.length)return;
  const step=width/layers.length;
  const offset=bound(((selection.j+.5)*step-width/2)*zoom,-width*(zoom-1)/2,width*(zoom-1)/2);
  const mid=height/2;
  nodes=layers.map((layer,j)=>{
   const n=layer.nodes.length;
   const cols=n<=10?1:n===24||n===18?3:2,rows=Math.ceil(n/cols);
   const dx=Math.min(mini?16:25,step*.205)*Math.sin(yaw)/.6;
   const skew=Math.min(mini?11:14,step*.126)*Math.cos(yaw)/.8*tilt/.49;
   const x0=(j+.5)*step-width/2;
   const x=width/2+x0*zoom*(1-.26*(Math.cos(.64)-Math.cos(yaw))**2)-offset;
   const y=mid+x0/width*(tilt-.49)*height*.3*zoom;
   const h=(height-(mini?43:66))*Math.min(1,(.39+.61*Math.sqrt(layer.dim/Math.max(...layers.map(l=>l.dim))))*(n>=31?1.55:1));
   const top=Math.max(1e-12,...layer.nodes);
   const points=layer.nodes.map((v,i)=>{
    const k=i%cols-(cols-1)/2;
    return {x:x+dx*k*zoom,y:y+(rows===1?0:(Math.floor(i/cols)/(rows-1)-.5)*h-skew*k)*zoom,
      t:Math.sqrt(v/top),target:layer.target===i};
   });
   return {points,x,y,cols,dx:dx*zoom,skew:skew*zoom,h:h*zoom,unchanged:kind==='update'&&layer.nodes.every(v=>v===0)};
  });
  links=[];
  for(let j=1;j<layers.length;j++){
   const all=[],table=layers[j].edges;
   nodes[j-1].points.forEach((a,i)=>nodes[j].points.forEach((b,k)=>{
    const v=table?.[i]?.[k]??550,key=(i*131+k*67+53*j)%101/101;
    if(!v)return;
    all.push({a,b,i,k,j,t:v/1000,key,score:v*(.58+key)});
   }));
   all.sort((p,q)=>q.score-p.score);
   const keep=all.slice(0,width>440&&!mini?76:39);
   for(const list of ['a','b']){
    const used=new Set(keep.map(l=>l[list]));
    for(const l of all)if(!used.has(l[list])){keep.push(l);used.add(l[list])}
   }
   links.push(keep);
  }
 }
 function point({a,b},p){
  const r=1-p,d=(b.x-a.x)*.49;
  return [a.x*r**3+3*(a.x+d)*r*r*p+3*(b.x-d)*r*p*p+b.x*p**3,mix(a.y,b.y,3*p*p-2*p**3)];
 }
 function stroke({a,b},color,size){
  const d=(b.x-a.x)*.49;
  ctx.strokeStyle=color;ctx.lineWidth=size;
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.bezierCurveTo(a.x+d,a.y,b.x-d,b.y,b.x,b.y);ctx.stroke();
 }
 function paint(){
  if(!ctx||!nodes.length||!width||signal.aborted)return;
  const small=width<450||mini,[hue,light]=rgb();
  const f=selection,focus=travel===null?f.j:reverse()?limit()-travel:travel;
  ctx.clearRect(0,0,width,height);
  glow(width*.46,height*.52,width*.63,'24,79,170',.17);
  for(let x=7;x<width;x+=17)for(let y=5;y<height;y+=17)dot(x,y,.64,'rgba(149,196,254,.11)');
  ctx.globalCompositeOperation='lighter';
  let highlighted=null;
  links.forEach((group,j)=>{
   const t=travel===null?null:travel-(reverse()?limit()-1-j:j),live=t!==null&&t>=0&&t<=1;
   group.forEach((wire,ix)=>{
    const {i,k,key,t:weight}=wire;
    const chosen=travel===null&&f.k!=null;
    const near=chosen&&((f.j===j+1&&f.k===k)||(f.j===j&&f.k===i));
    const exact=chosen&&f.i===i&&f.k===k&&f.j===j+1;
    if(exact)highlighted=wire;
    const emphasis=kind==='update'?.16:chosen?(near?1.55:.28):t===null?1:live?1.35:t>1?.74:.21;
    const vivid=ix<12||near;
    stroke(wire,rgba(vivid?light:hue,Math.min(.58,((vivid?.07:.014)+weight*(vivid?.26:.14))*emphasis)),vivid?(small?.82:1.1):.67);
    if(live&&ix<18&&kind!=='update'){
     const p=bound(t*1.2-key*.2,0,1),[x,y]=point(wire,reverse()?1-p:p);
     glow(x,y,small?4:7,light,.55);dot(x,y,small?.98:1.3,'#effeff');
    }
   });
  });
  ctx.globalCompositeOperation='source-over';
  nodes.forEach(({points,x,y,dx,skew,cols,h,unchanged},j)=>{
   if(unchanged)ctx.globalAlpha=.28;
   const amp=Math.max(0,1-Math.abs(j-focus));
   const lit=travel===null?1:Math.max(.18,(reverse()?j>=focus:j<=focus)?1:amp);
   const span=Math.abs(dx)*(cols-1)/2+(small?6.5:11)*zoom;
   const depth=small?3:5,pad=(small?9:13)*zoom;
   const halfH=Math.max(points.length===1?17:0,h/2)+pad;
   const shear=cols===1?-.19:-bound(skew/(Math.abs(dx)+1),-1,1)*Math.sign(dx);
   glow(x,y,span*2.9,hue,.06+.1*amp);
   ctx.save();ctx.translate(x,y);ctx.transform(1,shear,0,1,0,0);
   for(const off of [depth,0]){
    ctx.beginPath();
    const rect=[-span+off,-halfH+off*.38,span*2,2*halfH];
    if(ctx.roundRect)ctx.roundRect(...rect,5);else ctx.rect(...rect);
    const g=ctx.createLinearGradient(-span,0,span,0);
    g.addColorStop(0,rgba(hue,off?.012:.13));g.addColorStop(.63,rgba('8,28,57',off?.045:.48));g.addColorStop(1,rgba(hue,off?.015:.08));
    ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=rgba(hue,(off?.12:.37)+amp*(off?.14:.46));ctx.lineWidth=off?.62:.94;ctx.stroke();
   }
   ctx.restore();
   ctx.globalCompositeOperation='lighter';
   points.forEach(({x:u,y:v,t,target},k)=>{
    const active=f.k!=null&&travel===null&&((f.j===j&&f.k===k)||(f.j===j+1&&f.i===k));
    const r=((small?1.16:1.6)+(small?1.44:2)*t)*(points.length<4?1.32:1)*Math.sqrt(zoom);
    const strength=lit*(.12+.81*t),c=target?'255,176,71':light;
    if(active||target){
     ctx.beginPath();ctx.arc(u,v,r+(active?4.4:3.1),0,Math.PI*2);
     ctx.strokeStyle=active?'#fff':rgba(c,.97);ctx.lineWidth=active?1.75:1.25;ctx.stroke();
    }
    if(t>.08)glow(u,v,r*3.75,c,strength*.55);
    dot(u,v,r,rgba(c,strength));dot(u-.25,v-.32,r*.55,rgba('231,252,255',strength*.84));
   });
   ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  });
  if(!highlighted&&travel===null&&f.i!=null){
   highlighted={a:nodes[f.j-1].points[f.i],b:nodes[f.j].points[f.k]};
  }
  if(highlighted){
   stroke(highlighted,rgba(light,.35),5);stroke(highlighted,'#fff',1.45);
  }
 }
 function resize(){
  if(signal.aborted||!ctx)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  width=w;height=h;
  const ratio=Math.max(1.6,Math.min(2.5,devicePixelRatio||1));
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  geometry();paint();
 }
 const observer=window.ResizeObserver?new ResizeObserver(resize):null;
 if(observer)observer.observe(canvas);
 else window.addEventListener('resize',resize,{signal});
 function halt(clear=true){
  cancelAnimationFrame(frame);running=false;
  if(clear){travel=null;endCallback=null}
 }
 function tick(now){
  if(signal.aborted||!running)return;
  travel=bound((now-origin)/speed,0,limit());
  const j=reverse()?limit()-Math.floor(travel):Math.floor(travel);
  if(j!==selection.j){
   selection={j};if(zoom>1)geometry();onTurn?.(j);
  }
  paint();
  if(travel<limit())frame=requestAnimationFrame(tick);
  else{const done=endCallback;halt();paint();done?.()}
 }
 function play(done,ms=650){
  if(signal.aborted)return;
  if(!ctx||media.matches){const j=reverse()?0:limit();selection={j};onTurn?.(j);geometry();paint();done?.();return}
  cancelAnimationFrame(frame);running=true;speed=ms;endCallback=done;
  origin=performance.now()-(travel||0)*speed;frame=requestAnimationFrame(tick);
 }
 function pick(x,y){
  let hit,dist=15;
  nodes.forEach(({points},j)=>points.forEach((p,k)=>{
   const d=Math.hypot(x-p.x,y-p.y);
   if(d<dist){hit={j,k};dist=d}
  }));
  if(!hit){
   dist=12;
   for(const group of links)for(const wire of group){
    if(x<wire.a.x-4||x>wire.b.x+4)continue;
    for(let n=1;n<36;n++){
     const [u,v]=point(wire,n/36),d=Math.hypot(x-u,y-v);
     if(d<dist){hit={j:wire.j,k:wire.k,i:wire.i};dist=d}
    }
   }
  }
  if(hit)onPick?.(hit);
 }
 let drag;
 if(!mini){
  canvas.addEventListener('pointerdown',e=>{
   if(e.button||!e.isPrimary)return;
   drag={x:e.clientX,y:e.clientY,yaw,tilt};canvas.setPointerCapture(e.pointerId);
  },{signal});
  canvas.addEventListener('pointermove',e=>{
   if(!drag||!e.isPrimary)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(Math.hypot(dx,dy)<5&&!drag.moved)return;
   drag.moved=true;
   yaw=bound(drag.yaw+dx*.009,-1.25,1.25);tilt=bound(drag.tilt+dy*.006,-.72,.8);
   geometry();paint();
  },{signal});
  canvas.addEventListener('pointerup',e=>{
   if(drag&&!drag.moved){
    const r=canvas.getBoundingClientRect();pick(e.clientX-r.left,e.clientY-r.top);
   }
   drag=null;
  },{signal});
  canvas.addEventListener('pointercancel',()=>{drag=null},{signal});
 }
 signal.addEventListener('abort',()=>{halt();observer?.disconnect()},{once:true});
 return {
  set(data,phase,focus){halt();layers=data;kind=phase;selection=focus;resize()},
  focus(f){halt();selection=f;geometry();paint()},
  zoom(amount){if(!amount){zoom=1;yaw=.64;tilt=.49}else zoom=bound(zoom+amount,1,1.9);geometry();paint();return zoom},
  play,get running(){return running},pause(){halt(false)},stop(){halt();paint()},resize
 };
}
