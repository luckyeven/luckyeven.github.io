// Orthographic projection of a stack of network layers. Each visible channel
// group has one sample neuron. A line selects its two representative neurons.
// Neural colour tokens in neural-colors.css are six-digit hex values.
const hex=n=>Math.round(n).toString(16).padStart(2,'0');
const rgba=(color,a)=>color+hex(255*a);
function blend(a,b,amount){
 let result='#';
 for(const i of [1,3,5])result+=hex(mix(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),amount));
 return result;
}
const bound=(n,a,b)=>Math.min(b,Math.max(a,n));
const mix=(a,b,t)=>a+(b-a)*t;
export function layerView(canvas,signal,{mini=false,onPick,onTurn}={}){
 const ctx=canvas.getContext('2d');
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 let width=0,height=0,yaw=.64,tilt=.49,zoom=1,frame=0;
 let layers=[],nodes=[],links=[],selection={j:0},kind='forward',travel=null;
 let running=false,origin=0,speed=650,endCallback;
 const reverse=()=>kind==='back';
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
 // The two palettes use different emphasis. On ice, line weight and a
 // saturated centre indicate transmission. On graphite only the active
 // span glows. Read the CSS tokens on theme changes, never per animation tick.
 let colors;
 function palette(){
  const style=getComputedStyle(document.documentElement);
  const get=name=>style.getPropertyValue('--nn-'+name).trim();
  colors={forward:get('front'),back:get('back'),update:get('write'),
   bg:get('plane'),neutral:get('neutral'),pin:get('pin'),light:get('light'),
   ink:get('ink'),dark:document.documentElement.dataset.theme==='dark'};
 }
 palette();
 const themeObserver=new MutationObserver(()=>{palette();paint()});
 themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 signal.addEventListener('abort',()=>themeObserver.disconnect(),{once:true});
 function paint(){
  if(!ctx||!nodes.length||!width||signal.aborted)return;
  const small=width<450||mini,{dark,bg,neutral,light,ink,pin}=colors,accent=colors[kind];
  const f=selection,focus=travel===null?f.j:reverse()?limit()-travel:travel;
  const writing=kind==='update',chosen=travel===null&&f.k!=null;
  ctx.clearRect(0,0,width,height);
  if(dark){
   ctx.strokeStyle=rgba(neutral,.12);ctx.lineWidth=.6;ctx.beginPath();
   for(const {x} of nodes){ctx.moveTo(x,7);ctx.lineTo(x,height-7)}
   ctx.moveTo(5,height/2);ctx.lineTo(width-5,height/2);ctx.stroke();
   ctx.fillStyle=rgba(neutral,.53);
   for(let y=height/2%14;y<height;y+=14)for(const x of [8,width-8])ctx.fillRect(x-2,y,4,1);
  }else{
   const pitch=small?15:19;
   for(let x=width/2%pitch;x<width;x+=pitch)
    for(let y=height/2%pitch;y<height;y+=pitch)dot(x,y,.68,rgba(neutral,.19));
  }
  // Paint the transparent panes before the traces so that even faint
  // connections are visible behind the nodes.
  const planes=nodes.map(({points,x,y,dx,skew,cols,h,unchanged},j)=>{
   // The optimizer writes all affected layers together. The world model
   // example updates just the output biases, never the hidden layers.
   const amp=writing?+!unchanged:Math.max(0,1-Math.abs(j-focus));
   const span=Math.abs(dx)*(cols-1)/2+(small?6.5:11)*zoom;
   const depth=small?2.8:4.4,pad=(small?8:11)*zoom;
   const half=Math.max(points.length===1?17:0,h/2)+pad;
   const shear=cols===1?-.19:-bound(skew/(Math.abs(dx)+1),-1,1)*Math.sign(dx);
   const shade=unchanged?0:writing?1:dark?(travel===null?.47:.20)+amp*.53:.65+.35*amp;
   const edge=blend(neutral,accent,shade);
   if(writing&&!unchanged&&travel!==null){
    const pulse=Math.sin(Math.PI*travel/limit());
    glow(x,y,span*3.7,accent,pulse*(dark?.37:.24));
   }
   if(!dark&&!unchanged)glow(x,y,span*2.9,edge,.056+.12*amp);
   ctx.save();ctx.translate(x,y);ctx.transform(1,shear,0,1,0,0);
   if(unchanged)ctx.globalAlpha=.45;
   for(const off of [depth,0]){
    ctx.beginPath();
    const rect=[-span+off,-half+off*.49,span*2,2*half];
    if(ctx.roundRect)ctx.roundRect(...rect,dark?3:6);else ctx.rect(...rect);
    if(!off){
     const g=ctx.createLinearGradient(-span,0,span,0);
     g.addColorStop(0,rgba(edge,.16+.06*amp));g.addColorStop(.54,rgba(bg,.48));g.addColorStop(1,rgba(edge,.13+.04*amp));
     ctx.fillStyle=g;ctx.fill();
    }
    ctx.strokeStyle=rgba(edge,off?.25:.40+.49*amp);ctx.lineWidth=off?.8:.9+.36*amp;ctx.stroke();
   }
   ctx.restore();
   return {amp,shade,edge};
  });
  links.forEach((group,j)=>{
   const t=travel===null?null:travel-(reverse()?limit()-1-j:j),live=t!==null&&t>=0&&t<=1;
   group.forEach((wire,ix)=>{
    const {i,k,key,t:weight}=wire;
    const near=chosen&&((f.j===j+1&&f.k===k)||(f.j===j&&f.k===i));
    const vivid=ix<9||near;
    const moving=live&&!writing;
    const gray=writing||dark&&!near&&!live&&travel!==null;
    let opacity=gray?(writing?.04:.085)+.14*weight:(vivid?.12:.035)+weight*(moving?.28:.19);
    if(chosen)opacity=near?.68:.065;
    if(moving&&ix<4)opacity=ix===0?.94:.56;
    stroke(wire,rgba(gray?neutral:accent,opacity),moving&&ix===0?1.65:near?1.3:vivid?.95:.68);
    if(moving&&ix<(mini?5:9)){
     const p=ix?bound(t*1.23-key*.23,0,1):t;
     const [x,y]=point(wire,reverse()?1-p:p);
     const r=ix===0?(small?3:4.2):small?1.7:2.4;
     glow(x,y,r*3.3,accent,.42);
     dot(x,y,r+.9,dark?bg:light);dot(x,y,r,accent);dot(x,y,r*.51,light);
    }
   });
  });
  if(chosen&&f.i!=null){
   const wire={a:nodes[f.j-1].points[f.i],b:nodes[f.j].points[f.k]};
   stroke(wire,rgba(bg,.9),5);stroke(wire,accent,2.15);
  }
  nodes.forEach(({points,unchanged},j)=>{
   const {amp,shade,edge}=planes[j];
   points.forEach(({x:u,y:v,t,target},k)=>{
    const active=chosen&&((f.j===j&&f.k===k)||(f.j===j+1&&f.i===k));
    const r=((small?1.10:1.46)+(small?1.66:2.21)*t)*(points.length<4?1.32:1)*Math.sqrt(zoom);
    if(dark){
     if(!unchanged&&t>.03)glow(u,v,r*3.2,accent,.46*t*shade);
     dot(u,v,r,rgba(edge,unchanged?.28:.33+.65*t));
     if(t>.1)dot(u,v,r*.57,rgba(light,.78*t*shade));
    }else{
     dot(u,v,r+.62,light);dot(u,v,r,edge);
     dot(u,v,r-.65,blend(light,edge,unchanged?.10:t**1.65*shade));
     if(t>.55)dot(u-.32*r,v-.32*r,.22*r,rgba(light,.87));
     if(amp>.2&&!unchanged)glow(u,v,r*2.9,edge,t*amp*.17);
    }
    // The derivative target remains fixed even when inspecting another unit.
    if(target){
     const side=(small?7.45:10.6)*Math.sqrt(zoom);
     ctx.save();ctx.translate(u,v);ctx.rotate(Math.PI/4);
     ctx.strokeStyle=bg;ctx.lineWidth=3.7;ctx.strokeRect(-side/2,-side/2,side,side);
     ctx.strokeStyle=writing?accent:pin;ctx.lineWidth=1.8;ctx.strokeRect(-side/2,-side/2,side,side);
     ctx.restore();
    }
    if(active){
     ctx.beginPath();ctx.arc(u,v,r+(target?6.1:3.5),0,Math.PI*2);
     ctx.strokeStyle=bg;ctx.lineWidth=3.5;ctx.stroke();ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.stroke();
    }
   });
  });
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
