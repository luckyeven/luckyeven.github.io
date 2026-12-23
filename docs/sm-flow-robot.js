// The left leg uses two rigid links and the angle in the lesson. The rest of
// the pose illustrates weight transfer, not the output of a physics solver.
// Units in model space: cm, rad. +x forward, +y left, +z up.
const {sin,cos,PI}=Math, tau=2*PI;
function stride(ms){
 const t=ms/20, knee=.50+t*.02, thigh=.52-.023*t;
 // Keep the leading foot planted throughout the contact phase.
 const ankle=[26,10,9];
 const above=([x,y,z],a)=>[x-41*sin(a),y,z+41*cos(a)];
 const kneeL=above(ankle,thigh-knee);
 const [x,,z]=above(kneeL,thigh);
 // Inverse kinematics of the trailing leg with the toe fixed at x = −15.
 const hipR=[x,-10,z], heel=.16+.10*t;
 const ankleR=[-15-17*cos(heel)+9*sin(heel),-10,17*sin(heel)+9*cos(heel)];
 const dx=ankleR[0]-x, dz=z-ankleR[2];
 const reach=Math.atan2(dx,dz)+Math.acos(Math.min(1,Math.hypot(dx,dz)/82));
 const below=([x,y,z],a)=>[x+41*sin(a),y,z-41*cos(a)];
 const kneeR=below(hipR,reach);

 function arm(side){
  const shoulder=[x+3-side*3,side*20,z+46], angle=side*(.61-.043*t)+.21;
  const elbow=[shoulder[0]-29*sin(angle),side*23,shoulder[2]-29*cos(angle)];
  const fore=angle-(side>0?.28:.85);
  const wrist=[elbow[0]-24*sin(fore),side*23,elbow[2]-24*cos(fore)];
  return [shoulder,elbow,wrist];
 }
 return {knee,heel,hip:[x,0,z],left:[[x,10,z],kneeL,ankle],right:[hipR,kneeR,ankleR],near:arm(1),far:arm(-1)};
}

// Orthographic three-quarter view. The shell contours, joint housings and
// panel highlights are drawn in each link's projected coordinate frame.
function paint(ctx,w,h,ms,dark){
 const pose=stride(ms),size=Math.min(h/189,w/148), yaw=.31, pitch=.11;
 const origin=w*.465,ground=h*.904;
 const navy=dark?'#e4efff':'#102e59',blue=dark?'#77b7ff':'#115af5';
 const project=([x,y,z])=>[x*cos(yaw)-y*sin(yaw),(x*sin(yaw)+y*cos(yaw))*sin(pitch)-z*cos(pitch)];
 const pixel=p=>{const [x,y]=project(p);return [origin+x*size,ground+y*size]};
 const oval=(x,y,rx,ry,fill,alpha=1)=>{
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,tau);ctx.fillStyle=fill;ctx.globalAlpha=alpha;ctx.fill();ctx.globalAlpha=1;
 };
 const linear=(x,y,X,Y,colors)=>{
  const g=ctx.createLinearGradient(x,y,X,Y);
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));return g;
 };
 const soft=(x,y,r,c)=>{
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,c);g.addColorStop(1,c.slice(0,7)+'00');return g;
 };
 const stroke=(path,ink,width)=>{
  ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke(new Path2D(path));
 };
 const fill=(path,color,edge=null)=>{
  const shape=new Path2D(path);ctx.fillStyle=color;ctx.fill(shape);
  if(edge){ctx.lineWidth=.4;ctx.strokeStyle=edge;ctx.stroke(shape)}
 };
 const frame=(x,y,a,fn)=>{
  ctx.save();ctx.translate(x,y);ctx.rotate(a);fn();ctx.restore();
 };
 const pearl=['#8596ad','#c2d1df','#f1f7ff','#fff','#edf4fd','#c6d5e8','#91a4bc'];
 const carbon=['#0e1625','#2f3d53','#5d6f86','#34445a','#151f32','#29364b'];
 const shell=r=>linear(-r,0,r,0,pearl),mechanism=r=>linear(-r,0,r,0,carbon);
 const edge='#6e8096', wire='#15243c',chrome='#b4c6dc';
 ctx.lineJoin=ctx.lineCap='round';
 ctx.fillStyle=linear(0,0,0,h,dark?['#101e34','#173353','#224263']:['#b9d5f7','#d4e8ff','#bfd8f2']);
 ctx.fillRect(0,0,w,h);
 ctx.fillStyle=soft(w*.43,.45*h,h*.65,dark?'#387dc174':'#edf7ffe0');
 ctx.fillRect(0,0,w,h);
 // Studio floor and perspective lines.
 const horizon=h*.693;
 ctx.fillStyle=linear(0,horizon,0,h,dark?['#34628b00','#365d85','#203c5e']:['#cadff200','#c2d9f0','#dfedfc']);
 ctx.fillRect(0,horizon,w,h-horizon);
 ctx.beginPath();
 for(let i=-18;i<=18;i++){
  const x=w*.49+i*size*29;
  ctx.moveTo(w*.49+(x-w*.49)*.17,horizon);ctx.lineTo(x,h);
 }
 for(let i=1;i<=9;i++){
  const y=horizon+(h-horizon)*(i/10)**2;
  ctx.moveTo(0,y);ctx.lineTo(w,y);
 }
 ctx.strokeStyle=linear(0,horizon,0,h,['#ffffff00',dark?'#d6edff1e':'#ffffff94']);ctx.lineWidth=.8;ctx.stroke();
 ctx.save();ctx.translate(origin,ground);ctx.scale(size,size);
 const shade=(x,y,r,d,opacity)=>{
  ctx.save();ctx.translate(x,y);ctx.scale(1,d/r);
  oval(0,0,r,r,soft(0,0,r,'#173259'),opacity);ctx.restore();
 };
 shade(4,0,66,9,.29);
 for(const [, ,a] of [pose.left,pose.right]){
  const [fx,fy]=project([a[0]+4,a[1],0]);
  shade(fx,fy,24,3.5,.45);shade(fx,fy,16,1.35,.56);
 }
 function joint([x,y],radius,white=false){
  frame(x,y,0,()=>{
   ctx.scale(radius,radius);
   oval(0,0,1.1,1.03,linear(0,-1,0,1,carbon));
   oval(-.12,0,.96,.995,wire);
   oval(-.12,0,.88,.94,linear(-.66,-.9,.45,.8,white?pearl:carbon));
   oval(-.12,0,.64,.67,linear(0,-.8,0,.8,['#151e2a','#586a82','#8593a4']));
   oval(-.12,0,.51,.54,linear(0,-.6,0,.6,['#657489','#263751','#0c182c']));
   for(const a of [0,PI*.5,PI,PI*1.5])oval(-.12+.745*cos(a),.79*sin(a),.057,.056,white?edge:chrome);
  });
 }
 function link(a,b,draw){
  const [x,y]=project(a),[X,Y]=project(b);
  frame(x,y,Math.atan2(y-Y,x-X)+PI/2,()=>draw(Math.hypot(X-x,Y-y)));
 }
 function leg([hip,knee,ankle],front){
  const top=project(hip),mid=project(knee),end=project(ankle);
  frame(...end,front?0:pose.heel,()=>{
   // Rubber sole, two-part toe guard and ankle cuff.
   fill('M-7 1L6 1 9 5 16 6Q18 7 17 9L-6 9Q-8 8 -7 1',wire);
   fill('M-7 1L3 -2 9 3 15 4Q18 4 17 7L6 7 3 6 -7 6Z',linear(-4,0,9,6,pearl),edge);
   fill('M3 -2L10 3 7 4 2 3Z',mechanism(6));
   stroke('M-6 6L2 6 6 7 16 7',chrome,.6);
   joint([0,0],4.2);
  });
  link(knee,ankle,l=>{
   fill(`M-4 0L5 0 3.2 ${l} -3.3 ${l}Z`,mechanism(5));
   const end=l-5;
   fill(`M-5 4L3 4Q7 6 5 15L3.5 ${end} 0 ${end+2} -3 ${end}Q-4 25 -6 22Q-9 11 -5 4Z`,shell(7),edge);
   fill(`M-5.3 5L-3 7 -3 20 -2 ${end} -4 24 -6 18Z`,'#657c9988');
   stroke(`M-4 6L1 9 4 7M1 9L.1 ${end-2}`,'#acbdd0',.42);
   stroke('M-5 9L-4 18',wire,.74);
   stroke('M-.8 10L-1 23','#ffffff',.64);
   if(front)stroke(`M4.9 8L3.1 ${end-2}`,blue,.85);
  });
  link(hip,knee,l=>{
   fill(`M-6 0H6L4 ${l}H-4Z`,mechanism(7));
   fill(`M-6 3Q2 1 7 3Q10 11 7 21L4 ${l-6} 1 ${l-3} -5 ${l-7} -8 13Z`,shell(9),edge);
   fill(`M-6 6L-3 11 -3 ${l-9} -6 ${l-11} -7 13Z`,'#7a91ae8a');
   stroke(`M-5 7L2 12 7 9M2 12L1 ${l-6}`,'#a0b4cb',.42);
   stroke('M-5 13L-4 23','#485d78',.66);
   stroke('M3 14L2.5 26','#ffffff',.86);
   for(let j=0;j<3;j++)stroke(`M-3 ${15+j*1.4}l2 .3`,edge,.58);
  });
  joint(top,8.2,true);joint(mid,5.8);
 }
 function arm([shoulder,elbow,wrist]){
  link(elbow,wrist,l=>{
   const end=l-2;
   fill(`M-3 -2H3L2.6 ${l+4}H-2Z`,mechanism(3));
   fill(`M-4 3L3 3Q6 6 4 12L3 ${end}H-3L-5 9Z`,shell(5),edge);
   stroke('M-3 6L-2 13M1 5L1 17','#92a8be',.44);
   fill(`M-3 ${l+2}H3L4 ${l+6} 1 ${l+9}H-3Z`,mechanism(4));
   for(let i=0;i<4;i++)stroke(`M${i*1.4-2.8} ${l+7}l-.4 ${4+(i%3)} 1 1.6`,wire,1.06);
   stroke(`M2 ${l+4}l2 3 -.5 2`,wire,1.2);
  });
  link(shoulder,elbow,l=>{
   fill(`M-4 0H4L3 ${l+1}H-3Z`,mechanism(4));
   fill(`M-5 5H5Q6 9 5 15L3 ${l-4} -4 ${l-5} -6 9Z`,shell(6),edge);
   stroke('M-4 9L-3 17M2 10L1 21','#99aac1',.5);
  });
  joint(project(elbow),3.9);joint(project(shoulder),7.2,true);
 }
 function torso(){
  const [x,,z]=pose.hip;
  frame(...project([x,0,z]),.087,()=>{
   fill('M-10 4L-11 -7 -6 -15 -8 -34H6L5 -16 10 -4 9 6Z',mechanism(11));
   for(let i=0;i<4;i++)stroke(`M-7 ${-21+i*3}l9 1 4 -1`,edge,.84);
   fill('M-6 -47L-5 -62H4L6 -47Z',mechanism(6));
   fill('M-12 -43L-18 -47 -17 -51 -5 -54 5 -53 15 -48 17 -38 13 -29 6 -24 -9 -26Z',shell(17),edge);
   fill('M-14 -40L-9 -34 4 -30 13 -35 16 -40 14 -29 6 -24 -9 -26Z',linear(-10,-39,9,-23,['#9daec6','#c2d4e7','#72859b']));
   stroke('M-7 -51L6 -46 14 -47M6 -46L9 -39 16 -38M-8 -32L5 -28 12 -31',edge,.48);
   stroke('M8 -43L13 -44','#174897',1.5);stroke('M8 -43L13 -44','#51bcff',.67);
   fill('M-13 -7L-6 -10 6 -8 12 -5 10 4 4 8 -11 6Z',shell(13),edge);
   stroke('M-6 -7L5 -4 10 -5',chrome,.87);
   // Helmet and inclined wrap-around visor.
   frame(.8,-64,.05,()=>{
    fill('M-9 0Q-10 -9 -3 -10Q8 -12 11 -6L10 4 6 9 -5 7 -9 3Z',shell(11),edge);
    fill('M-6 -4Q1 -3 8 -6L11 -5 11 0Q9 6 6 7L.5 5 -3 0Z',linear(0,-6,2,7,['#192536','#39516c','#0e1a2b','#070f1c']));
    stroke('M-1 -2Q5 -2 10 -4','#477298',.6);
    stroke('M4 -1L9 -2','#62d6ff',.88);
    stroke('M-7 -6L-2 -5 4 -7',chrome,.45);
    joint([-5,1],3.4,true);
    stroke('M-4 4L-1 7 4 8',edge,.64);
   });
  });
 }
 arm(pose.far);leg(pose.right,false);torso();leg(pose.left,true);arm(pose.near);
 ctx.restore();

 // The magnifier scales the change only; the two rigid links use the actual
 // angle. The label is kept in CSS pixels for legibility at small widths.
 const [kx,ky]=pixel(pose.left[1]),small=w<345||w<h*1.13;
 const card=(x,y,W,H)=>{
  ctx.beginPath();
  if(ctx.roundRect)ctx.roundRect(x,y,W,H,9);else ctx.rect(x,y,W,H);
  ctx.shadowBlur=9;ctx.shadowOffsetY=3;ctx.shadowColor='#1d41791c';
  ctx.fillStyle=dark?'#101e36ef':'#ffffffef';ctx.fill();
  ctx.shadowColor='transparent';ctx.lineWidth=.8;ctx.strokeStyle=dark?'#4b6e97':'#b9d0f1';ctx.stroke();
 };
 const label=(x,y,s,px,color=navy,weight=600)=>{
  ctx.font=weight+' '+px+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(s,x,y);
 };
 const width=small?83:101;
 const x=Math.min(w-width-(small?6:16),kx+size*34);
 const y=ky-Math.min(.15*h,Math.max(30,(w/h-.94)*h*.20));
 const elbow=Math.max(kx+9,x+width*.23);
 stroke(`M${kx} ${ky}L${elbow} ${ky-6}V${y+18}`,blue,1.55);
 oval(kx,ky,11,11,blue,.16);oval(kx,ky,6,6,blue);oval(kx,ky,4.1,4.1,'#fff');oval(kx,ky,2.35,2.35,blue);
 card(x,y-12,width,30);
 label(x+width/2,y+3,'左膝 '+pose.knee.toFixed(3)+' rad',small?11:13);
 const box=small?72:92,bx=small?8:15,by=small?9:15;
 card(bx,by,box,box*.95);
 const cx=bx+.5*box,cy=by+.62*box,r=box*.32;
 label(cx,by+box*.17,'角差 × 40',small?11:12);
 const start=-PI/2-.4,angle=start+.04*ms;
 ctx.lineWidth=3;ctx.strokeStyle=dark?'#435e85':'#c7d9ed';
 ctx.beginPath();ctx.arc(cx,cy,r,start,start+.8);ctx.stroke();
 if(ms>0){ctx.strokeStyle=blue;ctx.beginPath();ctx.arc(cx,cy,r,start,angle);ctx.stroke()}
 stroke(`M${cx} ${cy}L${cx+r*cos(start)} ${cy+r*sin(start)}`,edge,1.7);
 stroke(`M${cx} ${cy}L${cx+r*cos(angle)} ${cy+r*sin(angle)}`,blue,2.4);
 oval(cx,cy,3,3,blue);
 label(cx,by+box*.8,'+'+(ms*.001).toFixed(3)+' rad',small?10.5:12,blue);
}

export function mountRobot(container,signal){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.style.cssText='display:block;width:100%;height:100%;border-radius:inherit';
 canvas.setAttribute('role','img');
 container.replaceChildren(canvas);
 let time=0;
 function render(){
  if(signal.aborted)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!ctx||!w||!h)return;
  const ratio=Math.min(3,Math.max(1.5,window.devicePixelRatio||1));
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  paint(ctx,w,h,time,document.documentElement.dataset.theme==='dark');
 }
 const observer=window.ResizeObserver?new window.ResizeObserver(render):null;
 observer?.observe(canvas);
 if(!observer)window.addEventListener('resize',render);
 const theme=new window.MutationObserver(render);
 theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 signal.addEventListener('abort',()=>{observer?.disconnect();theme.disconnect();window.removeEventListener('resize',render)},{once:true});
 function update(ms){
  time=Math.max(0,Math.min(20,Number(ms)||0));
  canvas.setAttribute('aria-label','左膝屈曲角 '+(.5+time*.001).toFixed(3)+' rad，角差示意放大 40 倍');
  render();
 }
 update(0);
 return update;
}
