// Schematic left ankle. Coordinates are in mm here only, with +X forward and +Z up.
// Only the linkage endpoints come from the kinematic solution. The casing, sole
// and bearings illustrate the motion and are not CAD or collision dimensions.
const {sin,cos,PI}=Math;
const mm=v=>v.map(x=>1000*x);
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const times=(a,k)=>a.map(x=>x*k);
const rx=([x,y,z],a)=>[x,y*cos(a)-z*sin(a),z*cos(a)+y*sin(a)];
const ry=([x,y,z],a)=>[x*cos(a)+z*sin(a),y,z*cos(a)-x*sin(a)];
const foot=(p,r)=>v=>ry(plus([0,0,-17.558],rx(v,r)),p);
const tilt=2*Math.atan2(.0101738,.999948);
const colors=['#d46221','#008278'],dark=['#9b4110','#00655d'],tints=['#ffead9','#dcf6f4'];
const arm0=[Math.atan2(-3.5474,16.626),Math.atan2(-4.1567,-16.484)];
const sole=[[-67,-21],[-56,-33],[-16,-35],[38,-39],[94,-37],[112,-31],[123,-19],
            [123,19],[112,31],[94,37],[38,39],[-16,35],[-56,33],[-67,21]];
const round=x=>Math.round(x*100)/100;
const xy=([x,y])=>round(x)+','+round(y);
const route=pts=>'M'+pts.map(xy).join('L');

export function ankleFigure(){
  const make=t=>document.createElementNS('http://www.w3.org/2000/svg',t);
  const svg=make('svg');
  svg.setAttribute('viewBox','0 0 340 350');
  svg.setAttribute('role','img');
  svg.setAttribute('stroke-linejoin','round');
  svg.setAttribute('stroke-linecap','round');
  const pool=[];
  let cursor;
  function put(tag,attrs,txt){
    let slot=pool[cursor];
    if(!slot||slot.tag!==tag){
      const node=make(tag);
      if(slot)svg.replaceChild(node,slot.node);else svg.append(node);
      pool[cursor]={tag,node,prev:{}};
    }
    const current=pool[cursor++];
    for(const k in attrs)if(current.prev[k]!==attrs[k])current.node.setAttribute(k,attrs[k]);
    if(txt!==undefined&&current.node.textContent!==txt)current.node.textContent=txt;
    current.prev=attrs;
  }
  function line(pts,color,width,opacity=1,dash='none'){
    put('path',{d:route(pts),fill:'none',stroke:color,'stroke-width':width,opacity,'stroke-dasharray':dash});
  }
  function face(pts,fill,stroke=fill,width=.6,opacity=1,dash='none'){
    put('path',{d:route(pts)+'Z',fill,stroke,'stroke-width':width,opacity,'stroke-dasharray':dash});
  }
  function disc([x,y],rad,fill,stroke='none',width=0,opacity=1){
    put('circle',{cx:round(x),cy:round(y),r:round(rad),fill,stroke,'stroke-width':width,opacity});
  }
  function label([x,y],value,color,size){
    put('text',{x:round(x),y:round(y),fill:color,'font-size':size,'font-family':'system-ui,sans-serif',
      'text-anchor':'middle','font-weight':650},value);
  }
  // Looking down the motor axis. The two cranks have opposite neutral directions.
  function dial(index,u,tip){
    const color=colors[index],x=index?42:298,y=index?75:135,dir=index?1:-1;
    const polar=(a,r)=>[x+r*cos(a),y-r*sin(a)];
    const a=arm0[index];
    line([[x+dir*26,y],[x+dir*41,y],[tip[0]-dir*20,tip[1]],tip],color,1,.68,'3 3');
    disc([x,y],28,'#fff','#d7e3ef',1.2);
    disc([x,y],23,'#f6f9fc','#dbe4ed',.8);
    for(let k=0;k<12;k++)line([polar(k*PI/6,23),polar(k*PI/6,26)],'#8ba2bc',.9);
    line([[x,y],polar(a,23)],'#8194ad',1.6,1,'2 3');
    line(Array.from({length:23},(_,k)=>polar(a+u*k/22,21)),color,3);
    const end=polar(a+u,16);
    line([[x,y],end],color,5);
    disc(end,3.3,'#fff',color,1.8);
    disc([x,y],4,'#203f61','#fff',1.1);
    const deg=round(u*180/PI);
    label([x,y+44],(index?'B  ':'A  ')+(Math.abs(deg)<.05?'0.0':deg.toFixed(1).replace('-','−'))+'°',dark[index],13.2);
  }
  function draw({p,r,links,yaw=0,elevation=.18,ghost}){
    cursor=0;
    const motors=links.map(({center,tip,anchor,u})=>({c:mm(center),tip:mm(tip),end:mm(anchor),u}));
    const angles=[p,r,...motors.map(m=>m.u)].map(a=>round(a*180/PI)+'°');
    svg.setAttribute('aria-label','左踝俯仰 '+angles[0]+'，横滚 '+angles[1]+'，橙色短杆 A '+angles[2]+'，青色长杆 B '+angles[3]);
    const fk=foot(p,r),a=yaw+.77,C=cos(a),S=sin(a),V=cos(elevation),H=sin(elevation);
    // Camera axes right, down and depth, looking from +X towards the ankle.
    const project=([x,y,z])=>[x*S+y*C,(x*C-y*S)*H-z*V,(x*C-y*S)*V+z*H];
    const rim=(transform,z,k=1)=>sole.map(([x,y])=>transform([x*k,y*k,z]));
    const requested=ghost?rim(foot(...ghost),-23):[];
    const bounds=[...rim(fk,-28),...rim(fk,-10),...requested,[-16,0,246],[48,0,246]].map(project);
    const lo=Math.min(...bounds.map(v=>v[1])),hi=Math.max(...bounds.map(v=>v[1]));
    const scale=Math.min(1.09,318/(hi-lo),144/Math.max(...bounds.map(v=>Math.abs(v[0]))));
    const cx=170-12*S,cy=(350-(hi+lo)*scale)/2;
    const px=v=>{const [x,y]=project(v);return [cx+x*scale,cy+y*scale];};
    const segment=(v,w,c,d,opacity=1,dash)=>line([px(v),px(w)],c,d*scale,opacity,dash);
    function pin(at,size){
      disc(at,size*scale,'#233d5e','#f9fcff',1);
      disc(at,(size-1.8)*scale,'#a5bbcd');
      disc(at,(size-3.2)*scale,'#f9fcff');
      disc(at,1.9*scale,'#335370');
    }
    function bar(start,end,w){
      segment(start,end,'#3f5977',w+2);
      segment(start,end,'#a0b4ca',w);
      segment(start,end,'#eef4fc',w*.53);
    }
    // Closed bevelled plates. Side order is determined by projected depth.
    function slab(xy,lower,upper,topColor,sideColor,edge,opacity=1){
      const A=xy.map(v=>px(lower(v))),B=xy.map(v=>px(upper(v)));
      const front=project(upper(xy[0]))[2]>project(lower(xy[0]))[2];
      face(front?A:B,sideColor,edge,.8,opacity);
      const walls=xy.map((v,i)=>{
        const j=(i+1)%xy.length;
        return {corners:[A[i],A[j],B[j],B[i]],z:project(lower(v))[2]+project(lower(xy[j]))[2]};
      });
      for(const {corners} of walls.sort((a,b)=>a.z-b.z))face(corners,sideColor,edge,.55,opacity);
      face(front?B:A,front?topColor:sideColor,edge,.9,opacity);
    }
    // Ground and axis triad are visual references, not a contact plane.
    for(let i=-4;i<=4;i++){
      segment([-115,i*25,-57],[140,i*25,-57],'#cbdaec',.85,.5);
      segment([i*27,-110,-57],[i*27,110,-57],'#cbdaec',.85,.5);
    }
    const origin=[43,274];
    for(const [name,v] of [['x',[1,0,0]],['y',[0,1,0]],['z',[0,0,1]]]){
      const [x,y]=project(v),end=[origin[0]+22*x,origin[1]+22*y];
      // Hide an end-on axis, and separate the X/Y labels at low elevation.
      if(Math.hypot(x,y)<.13)continue;
      const dy=name==='z'?0:(y>=0?1:-1)*Math.max(0,10-32*Math.abs(y));
      line([origin,end],'#6786aa',1.25);
      disc(end,2,'#6786aa');
      label([origin[0]+32*x,origin[1]+32*y+dy+3],name,'#4c6889',11);
    }
    disc(origin,2.8,'#375273');
    const soleLayer=(z,k)=>v=>fk([v[0]*k,v[1]*k,z]);
    const bottom=()=>slab(sole,soleLayer(-28,.98),soleLayer(-22,1),'#54718c','#253e59','#203550');
    const deck=()=>slab(sole,soleLayer(-21,1),soleLayer(-13,.96),'#dbe6f2','#99afc7','#7892ae');
    const top=v=>fk([v[0],v[1],-13]);
    if(project(top([0,0]))[2]>project(fk([0,0,-28]))[2]){
      bottom();deck();
      face(rim(fk,-13,.87).map(px),'#eff5fc','#a4bacc',.9);
      for(const x of [-48,-38,78,88,98])segment(top([x,-18]),top([x,18]),'#bdcede',2);
      face([[70,0],[50,9],[54,0],[50,-9]].map(top).map(px),'#87a9ce');
      for(const x of [-25,43])for(const y of [-23,23])disc(px(top([x,y])),2.6*scale,'#7892ad','#fff',.7);
    }else{
      deck();bottom();
      face(rim(fk,-28,.88).map(px),'#365878','#617e9b',.9);
      for(const x of [-46,-34,-22,32,44,56,68,80,92]){
        segment(fk([x,-19,-28]),fk([x,19,-28]),'#66829e',2.7);
      }
    }
    // Shank ribs, bearing supports and a stationary motor housing.
    const side=[[-13,12],[-25,128],[-24,232],[-12,240],[14,240],[22,228],[18,146],[8,32],[6,12]];
    slab(side,([x,z])=>[x,16,z],([x,z])=>[x,-16,z],'#c4d6e9','#a6bdd5','#7795b5',.75);
    for(const y of [-16,16]){
      segment([-16,y,142],[-15,y,228],'#eaf2fb',4);
      segment([-4,y,15],[-14,y,130],'#718eaf',3);
      bar([-4,y,40],[0,y,0],12);
    }
    segment([0,-35,0],[0,35,0],'#5079af',1.45,.93,'3 3');
    const pivot=fk([0,0,0]);
    bar([0,0,0],pivot,14);
    bar([0,-21,0],[0,21,0],12);
    pin(px([0,-Math.sign(S||1)*21,0]),9);
    segment(fk([-35,0,0]),fk([38,0,0]),'#607ca6',1.45,.95,'3 3');
    bar(fk([-15,0,0]),fk([15,0,0]),11);
    pin(px(fk([Math.sign(C||1)*15,0,0])),7.2);
    // Roll bearing and anchor supports move with the foot.
    for(const y of [-15,15])bar(fk([22,y,-12]),fk([22,y,8]),7);
    motors.forEach(({c},i)=>{
      const motor=v=>plus(c,ry(v,tilt));
      const profile=Array.from({length:24},(_,j)=>[25*cos(j*PI/12),25*sin(j*PI/12)]);
      slab(profile,([y,z])=>motor([-42,y,z]),([y,z])=>motor([-5,y,z]),'#e6edf6','#8aa3bd','#738caa');
      const ring=d=>profile.map(([y,z])=>px(motor([-4,y*d,z*d])));
      face(ring(.87),'#d7e1ee','#6f88a3',1.7);
      face(ring(.76),'#eaf1f7','#f9fcff',.9);
      for(const j of [3,9,15,21])disc(ring(.87)[j],1.4*scale,'#53718c');
      segment(motor([-12,0,0]),c,'#4c6785',10);
      dial(i,motors[i].u,px(c));
    });
    if(requested.length)face(requested.map(px),'none','#6a54b6',2,.93,'4 4');
    // Draw the two drive paths last so neither disappears into the housing.
    for(const [i,{tip,end}] of motors.entries()){
      const v=t=>plus(times(tip,1-t),times(end,t));
      segment(tip,end,'#fff',8.5,.96);
      segment(tip,end,dark[i],6.1);
      segment(tip,end,colors[i],4.8);
      segment(v(.03),v(.97),tints[i],1.25,.65);
      for(const [a,b] of [[.05,.13],[.88,.95]]){
        segment(v(a),v(b),dark[i],7);
        segment(v(a),v(b),colors[i],5);
      }
    }
    for(const [i,{c,tip,end}] of motors.entries()){
      segment(c,tip,'#fff',12);
      segment(c,tip,dark[i],10);
      segment(c,tip,colors[i],8.2);
      pin(px(c),6);
      for(const point of [tip,end]){
        const [x,y]=px(point);
        disc([x,y],6*scale,'#fff',dark[i],1.4);
        disc([x,y],4.2*scale,colors[i]);
        disc([x-1,y-1],1.6*scale,tints[i]);
      }
    }
    while(pool.length>cursor)svg.removeChild(pool.pop().node);
  }
  return {svg,draw};
}
