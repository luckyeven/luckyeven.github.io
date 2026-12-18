// An illustrative, orthographically projected linkage in cm. A frame stores
// [origin, local X, local Y, local Z] in camera space. +Z here points at us.
const point=([o,x,y,z],u,v,w)=>o.map((p,i)=>p+x[i]*u+y[i]*v+z[i]*w);
const move=(f,...t)=>[point(f,...t),f[1],f[2],f[3]];
const X=1,Y=2,Z=3;
function turn(f,axis,theta){
  const i=axis%3+1,k=i%3+1,c=Math.cos(theta),s=Math.sin(theta),out=f.slice();
  out[i]=f[i].map((v,n)=>v*c+f[k][n]*s);
  out[k]=f[k].map((v,n)=>v*c-f[i][n]*s);
  return out;
}

// The local torso and hip coordinate frames branch at the pelvis. The
// highlighted chain is calculated twice, once per *complete* joint vector.
function pose(base,q,j){
  const waist=turn(turn(turn(move(base,0,0,8),Z,q[2]),X,q[5]),Y,q[8]);
  const skeleton=[],limbs=[];
  let focus=[waist[0],point(waist,20,0,33)];
  for(let i=0;i<2;i++){
    const side=i===0?1:-1;
    const hip=turn(turn(turn(move(base,0,10*side,-2),Y,q[i]),X,q[3+i]),Z,q[6+i]);
    const knee=turn(move(hip,0,0,-39),Y,q[9+i]);
    const ankle=turn(turn(move(knee,0,0,-38),Y,q[13+i]),X,q[17+i]);
    const shoulder=turn(turn(turn(move(waist,0,24*side,34),Y,q[11+i]),X,q[15+i]),Z,q[19+i]);
    const elbow=turn(move(shoulder,0,0,-28),Y,q[21+i]);
    const wrist=turn(turn(turn(move(elbow,0,0,-25),Y,q[23+i]),Z,q[25+i]),X,q[27+i]);
    const leg=[hip[0],knee[0],ankle[0],point(ankle,17,0,-5)];
    const arm=[shoulder[0],elbow[0],wrist[0],point(wrist,2,0,-12)];
    skeleton.push(leg,arm);
    if([i,3+i,6+i].includes(j))focus=[hip[0],point(hip,j===6+i?5:0,0,-39)];
    if(j===9+i)focus=leg.slice(1,3);
    if([13+i,17+i].includes(j))focus=[ankle[0],point(ankle,17,side*5,-6)];
    if([11+i,15+i,19+i].includes(j))focus=[shoulder[0],point(shoulder,j===19+i?4:0,0,-28)];
    if(j===21+i)focus=arm.slice(1,3);
    if([23+i,25+i,27+i].includes(j))focus=[wrist[0],point(wrist,2.5,side*2,-10)];
    limbs.push({hip,knee,ankle,shoulder,elbow,wrist});
  }
  skeleton.push([limbs[0].hip[0],limbs[1].hip[0]],[limbs[0].shoulder[0],limbs[1].shoulder[0]],
    [base[0],waist[0],point(waist,0,0,60)]);
  return {base,waist,limbs,skeleton,focus};
}

const porcelain=[[133,162,194],[252,254,255]];
const navy=[[19,32,60],[70,94,128]];
const glass=[[10,24,49],[32,60,85]];
const light=[[10,159,195],[119,251,254]];
const octagon=[[1,-.64],[1,.64],[.64,1],[-.64,1],[-1,.64],[-1,-.64],[-.64,-1],[.64,-1]];
const fmt=x=>Number(x.toFixed(2));
const xy=([x,y])=>fmt(x)+','+fmt(y);
const path=a=>'M'+a.map(xy).join('L');

export function poseFigure(){
  const make=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const svg=make('svg'),pool=[];
  svg.setAttribute('viewBox','0 0 260 285');
  svg.setAttribute('role','img');
  svg.setAttribute('stroke-linejoin','round');
  svg.setAttribute('stroke-linecap','round');

  // Keep the same SVG nodes while stepping through observations.
  let cursor;
  function put(name,attrs,label){
    let e=pool[cursor];
    if(!e||e.tag!==name){
      const node=make(name);
      if(e)svg.replaceChild(node,e.node);
      else svg.append(node);
      pool[cursor]=e={tag:name,node,previous:{}};
    }
    cursor++;
    const {node,previous}=e;
    for(const key in attrs)if(previous[key]!==attrs[key])node.setAttribute(key,attrs[key]);
    e.previous=attrs;
    if(label!==undefined&&label!==node.textContent)node.textContent=label;
  }
  function line(points,color,width,dash='',opacity=1){
    put('path',{d:path(points),fill:'none',stroke:color,'stroke-width':width,'stroke-dasharray':dash||'none',opacity});
  }
  function dot([x,y],r,fill,stroke='none',width=0){
    put('circle',{cx:fmt(x),cy:fmt(y),r,fill,stroke,'stroke-width':width});
  }
  function draw({q,target=q,j=9,roll=0,pitch=0,view=0}){
    cursor=0;
    svg.setAttribute('aria-label','关节 '+j+' 的实测姿态和目标姿态。橙色圆点为当前选中的关节，青色虚线为目标位置。');
    const a=.72+view,s=Math.sin(a),c=Math.cos(a),h=Math.sin(.21),v=Math.cos(.21);
    const camera=[[0,0,0],[-s,c*h,c*v],[c,s*h,s*v],[0,-v,h]];
    const root=f=>turn(turn(f,Y,pitch),X,roll);
    // Fit both sets of landmarks at the extremes of the angle sliders.
    let zoom=1.45;
    for(const angles of [q,target]){
      const p=pose(root(camera),angles,j);
      for(const [x,y] of p.skeleton.flat()){
        zoom=Math.min(zoom,108/Math.max(1,Math.abs(x)),(y<0?104:124)/Math.max(1,Math.abs(y)));
      }
    }
    const world=camera.map((p,i)=>i?p.map(x=>x*zoom):[130,131,0]);
    const base=root(world),now=pose(base,q,j),goal=pose(base,target,j);
    put('rect',{x:0,y:0,width:260,height:285,rx:13,fill:'#f8fbff',stroke:'none','stroke-width':0});
    for(let i=-5;i<=5;i++){
      line([point(world,-72,i*15,-87),point(world,72,i*15,-87)],'#e3edf7',.75);
      line([point(world,i*15,-72,-87),point(world,i*15,72,-87)],'#e3edf7',.75);
    }
    const shadow=(x,y,rx,ry,opacity)=>put('ellipse',{cx:fmt(x),cy:fmt(y),rx,ry,fill:'#45658d',opacity});
    shadow(130,131+87*zoom*v,70,15,.055);
    for(const {ankle} of now.limbs){
      const [x,y,z]=point(ankle,5,0,-6);
      const floorY=131+((y-131)*h+z*v)*h+87*zoom*v;
      shadow(x,floorY,20,4,.13);
    }
    for(const chain of goal.skeleton)line(chain,'#16a6a1',2.1,'4 4',.48);

    // Draw convex shells back-to-front. Cull rear faces by signed projected
    // area, then shade using the 3-D face normal in camera coordinates.
    const parts=[];
    function panel(poly,[low,high]){
      const [origin,b,c]=poly;
      const [x,y,z]=b.map((t,i)=>t-origin[i]),[u,v,w]=c.map((t,i)=>t-origin[i]);
      const nx=z*v-y*w,ny=x*w-z*u,nz=y*u-x*v;
      if(nz<=0)return;
      const k=Math.max(0,(-.43*nx-.68*ny+.59*nz)/Math.hypot(nx,ny,nz));
      const fill='rgb('+low.map((base,i)=>Math.round(base+(high[i]-base)*k)).join(',')+')';
      put('path',{d:path(poly)+'Z',fill,stroke:fill,'stroke-width':.54,'stroke-dasharray':'none',opacity:1});
    }
    function shell(frame,z0,z1,d,w,d1=d,w1=w,palette=porcelain){
      const ring=(z,a,b)=>octagon.map(([x,y])=>point(frame,x*a,y*b,z));
      const lo=ring(z0,d,w),hi=ring(z1,d1,w1);
      parts.push([point(frame,0,0,(z0+z1)/2)[2],()=>{
        panel(lo.slice().reverse(),palette);
        panel(hi,palette);
        for(let i=0;i<8;i++){
          const k=(i+1)%8;
          panel([lo[i],lo[k],hi[k],hi[i]],palette);
        }
      }]);
    }
    function joint(frame,r){
      const [x,y,z]=frame[0];
      r*=zoom/1.39;
      parts.push([z,()=>{
        dot([x,y],r,'#20324f','#172b48',.8);
        dot([x-r*.12,y-r*.14],r*.73,'#425f80');
        dot([x,y],r*.5,'#172c4b');
        dot([x,y],r*.21,'#97bad6');
      }]);
    }
    shell(base,-4,6,9,13,10,15);
    shell(base,5,8,9,12,9,12,navy);
    shell(now.waist,-1,12,8,10,8.5,11,navy);
    shell(now.waist,4,8,9,11,9.5,11.5);
    shell(now.waist,11,21,8,10.5,10.5,15);
    shell(now.waist,21,23,10,14,10,15,navy);
    shell(now.waist,23,36,11,15,12,19);
    shell(now.waist,36,40,12,19,8,12);
    shell(move(now.waist,11.5,0,0),30,33,1,6,1,6,navy);
    shell(move(now.waist,12.6,0,0),31,32,.2,3.5,.2,3.5,light);
    shell(now.waist,40,46,5,5,5,5,navy);
    const head=move(now.waist,1,0,45);
    shell(head,0,4,6.5,7,9,10);
    shell(head,4,12,9,10,9,10);
    shell(head,12,16,9,10,6.5,7.5);
    shell(move(head,5,0,0),4.7,11.5,4.8,9,5,9.5,glass);
    shell(move(head,10,0,0),7.5,8.8,.3,5.4,.3,5.4,light);
    for(const {hip,knee,ankle,shoulder,elbow,wrist} of now.limbs){
      line([hip[0],knee[0],ankle[0]],'#293e5b',8*zoom);
      line([shoulder[0],elbow[0],wrist[0]],'#293e5b',6*zoom);
      joint(hip,10);
      shell(hip,-33,-6,5.5,5.4,7,6.8,navy);
      shell(hip,-29,-8,6.4,6.1,8,7.9);
      shell(hip,-10,-8,8.2,8,8.2,8,navy);
      joint(knee,9.7);
      shell(knee,-33,-6,4.1,4.3,5.7,5.3,navy);
      shell(knee,-28,-8,4.7,4.8,6.7,6.4);
      joint(ankle,6.6);
      const foot=move(ankle,5,0,0);
      shell(foot,-8,-5,12,5.8,12,5.8,navy);
      shell(foot,-5,-1,12,5.8,9,5.1);
      joint(shoulder,10.5);
      shell(shoulder,-10,-5,6.2,6.2,6.8,6.8);
      shell(shoulder,-24,-5,4.3,4.4,4.8,4.8,navy);
      shell(shoulder,-20,-9,4.9,5.2,5.6,5.65);
      joint(elbow,7.1);
      shell(elbow,-22,-4,3.6,3.6,4.8,4.8,navy);
      shell(elbow,-19,-5,4.1,4.1,5.4,5.2);
      joint(wrist,5);
      shell(wrist,-11,-3,3,3.2,4,3.7,navy);
      shell(move(wrist,3,0,0),-9,-4,1.7,3,2.1,3.5);
    }
    parts.sort((a,b)=>a[0]-b[0]).forEach(([,paint])=>paint());

    const [jointPos,tip]=now.focus,[,aim]=goal.focus;
    const [x,y]=jointPos;
    line(now.focus,'#feffff',2.2);
    dot(tip,3,'#253c5e','white',1.2);
    line(goal.focus,'#ffffff',4);
    line(goal.focus,'#008e88',2.5,'4 4');
    dot(aim,4,'#ecfffc','#008e88',2);
    dot(jointPos,8,'#fff2df','#ed721b',2.2);
    dot(jointPos,4.5,'#ed721b');
    const dir=tip[0]>195?-1:tip[0]<65?1:x>130?1:-1;
    const tx=dir>0?229:31,dy=tip[1]<y-3?19:-19;
    const ty=Math.max(20,Math.min(265,y+dy));
    line([[x+dir*8,y],[tx-dir*30,ty],[tx-dir*21,ty]],'#e77724',1.5);
    put('rect',{x:tx-22,y:fmt(ty-11),width:44,height:22,rx:8,fill:'#fff3e5',stroke:'#f2a360','stroke-width':1});
    put('text',{x:tx,y:fmt(ty+4),fill:'#a44308','font-size':12,'font-family':'monospace','font-weight':'bold','text-anchor':'middle'},'q['+j+']');
    while(pool.length>cursor)svg.removeChild(pool.pop().node);
  }
  return {svg,draw};
}
