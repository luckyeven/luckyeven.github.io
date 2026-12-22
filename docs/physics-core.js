// Constrained experiments derived from the checked-in B93 MJCF.
// The physics engine receives the original inertials, transforms, joint axes,
// armatures, ranges and motor limits. The renderer uses the matching URDF.
export const dt = .001;
export const duration = 2;
const deg=Math.PI/180;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const val=(x,lo,hi)=>{
  if(!Number.isFinite(x)||x<lo||x>hi)throw Error('实验参数超出范围');
  return x;
};
const field=(tag,key)=>new RegExp('\\b'+key+'="([^"]+)"').exec(tag)?.[1];
export function defaults(j){
  const cap=j.effort;
  const g=/knee/.test(j.name)?[120,12]:/hip|waist/.test(j.name)?[240,25]:
    /ankle|wrist|neck/.test(j.name)?[Math.min(15,cap*2),.35]:[60,4];
  return {mode:'joint',joint:j.name,target:Math.round(clamp((Math.abs(j.lower)>j.upper?-1:1)*20,j.lower/deg*.85,j.upper/deg*.85)),
    kp:g[0],kd:g[1],delay:0,load:0,law:'PD'};
}
export const standing={mode:'contact',strategy:'lock',mu:.05,push:100,pulse:180};
export function mountPoint(name){
  if(name.startsWith('neck'))return ['R09_NECK_PLATFORM','.08 0 .07','头部'];
  if(name.startsWith('waist'))return ['WAIST_P_S','.06 0 .15','胸部'];
  const side=name.startsWith('left')?'L_':'R_';
  if(/hip|knee|ankle/.test(name))return [side+'FOOT','.075 0 -.06','同侧前掌'];
  return [side+'WRIST_Y_S','0 0 -.115','同侧腕端'];
}
export function derive(xml,c){
  if(!xml.includes('model="xuandun_b93"')||!xml.includes('inertiafromgeom="false"'))throw Error('请使用教学机器人配套的 MJCF 文件');
  const bench=c.mode==='joint', active=!bench&&c.strategy==='hold';
  const names=[...xml.matchAll(/<joint [^>]*\/>/g)].map(m=>field(m[0],'name'));
  if(names.length!==31||bench&&!names.includes(c.joint))throw Error('未识别教学机器人的关节定义');
  const keep=n=>bench?n===c.joint:active;
  // Site meshes never enter the solver. Two disjoint bit masks permit the
  // original 41 boxes to contact the ground, but suppress robot self-contact.
  let output=xml.replace(/<asset>[\s\S]*?<\/asset>/,'')
    .replace(/<geom type="mesh"[^>]*\/>/g,'')
    .replace(/<sensor>[\s\S]*?<\/sensor>/,'')
    .replace(/<joint [^>]*\/>/g,t=>keep(field(t,'name'))?t:'')
    .replace(/<motor [^>]*\/>/g,t=>keep(field(t,'joint'))?t:'')
    .replace(/timestep="[^"]+"/,`timestep="${dt}"`);
  if(bench){
    val(c.kp,0,2000);val(c.kd,0,200);val(c.delay,0,100);
    val(c.target,-180,180);val(c.load,0,8);
    if(!['P','PD','G'].includes(c.law))throw Error('未知控制律');
    output=output.replace(/<freejoint [^>]*\/>/g,'').replace(/<geom [^>]*\/>/g,'');
    if(c.load>0){
      const [name,pos]=mountPoint(c.joint);
      // A compact 10 mm radius homogeneous sphere fixed to the distal link.
      const I=.4*c.load*.01**2;
      const body=`<body name="test_load" pos="${pos}"><inertial pos="0 0 0" mass="${c.load}" diaginertia="${I} ${I} ${I}"/></body>`;
      const tag=new RegExp('<body name="'+name+'"[^>]*>');
      if(!tag.test(output))throw Error('附载安装点不存在');
      output=output.replace(tag,t=>t+body);
    }
  }else{
    if(c.mode!=='contact'||!['lock','hold'].includes(c.strategy))throw Error('未知接触模式');
    val(c.mu,.02,1.5);val(c.push,-600,600);val(c.pulse,10,500);
    output=output.replace(/<geom [^>]*\/>/g,t=>t.replace('friction=".9 .01 .001"',`friction="${c.mu} .01 .001"`)
      .replace('/>',t.includes('type="plane"')?'contype="2" conaffinity="1"/>':'contype="1" conaffinity="2"/>'));
  }
  return {xml:output,names};
}
const xyz=(arr,i)=>[arr[3*i],arr[3*i+1],arr[3*i+2]];
const idx=(mj,m,id)=>{
  const i=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,id);
  if(i<0)throw Error('缺少刚体 '+id);
  return i;
};
function jointTest(mj,m,d,c){
  if(m.nq!==1||m.nv!==1||m.nu!==1)throw Error('台架轴数异常');
  const [low,high]=m.jnt_range, [lo,hi]=m.actuator_ctrlrange;
  const target=clamp(c.target*deg,low,high);
  const offset=Math.round(c.delay), samples=[], history=[];
  let saturated=0,peak=0,peakSpeed=0,limit=0,peakTorque=0;
  const loadIndex=c.load?idx(mj,m,'test_load'):0;
  for(let k=0;k<=duration/dt;k++){
    mj.mj_step1(m,d);
    const q=d.qpos[0],v=d.qvel[0];
    if(!Number.isFinite(q+v)||Math.abs(d.time-k*dt)>1e-5)throw Error('积分异常，请降低增益或延迟后重算');
    history.push([q,v,d.qfrc_bias[0]]);
    const [old,rate,bias]=history[Math.max(0,k-offset)];
    const command=c.kp*(target-old)-(c.law==='P'?0:c.kd*rate)+(c.law==='G'?bias:0);
    d.ctrl[0]=clamp(command,lo,hi);
    const pos=k%5===0&&loadIndex?xyz(d.xipos,loadIndex):null;
    mj.mj_step2(m,d);
    if(k<duration/dt&&Math.abs(command-d.ctrl[0])>1e-8)saturated+=dt;
    peak=Math.max(peak,Math.sign(target)*(q-target));
    limit=Math.max(limit,q-high,low-q);
    peakSpeed=Math.max(peakSpeed,Math.abs(v));peakTorque=Math.max(peakTorque,Math.abs(d.actuator_force[0]));
    if(k%5===0)samples.push({t:k*dt,q,v,torque:d.actuator_force[0],command,pos});
  }
  return {samples,saturated,peak,peakSpeed,limit,peakTorque,effort:hi,target,armature:m.dof_armature[0]};
}
// Independent zero-position holds, deliberately without an external support,
// state estimator or learned balancing policy. Each pair is Kp, Kd, SI.
export function holdGains(name){
  if(/ankle/.test(name))return [750,17];
  if(/hip|knee/.test(name))return [720,26];
  if(/waist/.test(name))return [520,24];
  if(/shoulder|elbow/.test(name))return [55,3.8];
  return [6,.18];
}
// Contact point velocity = spatial translation + angular velocity ×
// (contact position - root subtree COM). Only loaded ground points
// contribute to the normal-force weighted mean horizontal speed.
function contactPatch(mj,m,d,buffer,com){
  let normal=0,x=0,y=0,speed=0;
  const contacts=d.contact;
  try{
    for(let i=0;i<contacts.size();i++){
      const contact=contacts.get(i);
      try{
        if(contact.efc_address<0)continue;
        mj.mj_contactForce(m,d,i,buffer);
        const n=buffer.GetView()[0];
        if(n<=0)continue;
        const body=m.geom_bodyid[Math.max(contact.geom1,contact.geom2)];
        const off=6*body,v=d.cvel,p=contact.pos;
        const vx=v[off+3]+v[off+1]*(p[2]-com[2])-v[off+2]*(p[1]-com[1]);
        const vy=v[off+4]+v[off+2]*(p[0]-com[0])-v[off]*(p[2]-com[2]);
        x+=n*p[0];y+=n*p[1];normal+=n;speed+=n*Math.hypot(vx,vy);
      }finally{contact.delete();}
    }
  }finally{contacts.delete();}
  return {slip:normal>0?speed/normal:null,cop:normal>0?[x/normal,y/normal,0]:null,normal};
}
function contactTest(mj,m,d,c,names,buffer){
  const count=c.strategy==='hold'?31:0;
  if(m.nq!==7+count||m.nu!==count||m.ngeom!==42)throw Error('接触模型的轴数或碰撞体有变');
  const chest=idx(mj,m,'WAIST_P_S'),base=idx(mj,m,'BASE_S'),left=idx(mj,m,'L_FOOT'),right=idx(mj,m,'R_FOOT');
  const gains=names.slice(0,count).map((n,i)=>{
    if(mj.mj_name2id(m,mj.mjtObj.mjOBJ_ACTUATOR.value,n)!==i||
      mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT.value,n)!==i+1)throw Error('驱动顺序与关节不符');
    return holdGains(n);
  });
  const samples=[];
  let start,peakTilt=0,peakSlide=0,peakNormal=0,stopped=false,saturated=0;
  for(let k=0;k<=duration/dt;k++){
    mj.mj_step1(m,d);
    const q=d.qpos,v=d.qvel;
    if(!Number.isFinite(q[2])||Math.abs(d.time-k*dt)>1e-5)throw Error('接触积分异常，尝试降低推力');
    const push=(k>=300&&k<300+c.pulse)?c.push:0;
    d.xfrc_applied[6*chest]=push;
    const ctrl=d.ctrl,ranges=m.actuator_ctrlrange;
    let clamped=false;
    for(let i=0;i<count;i++){
      const [kp,kd]=gains[i],cmd=-kp*q[7+i]-kd*v[6+i];
      ctrl[i]=clamp(cmd,ranges[2*i],ranges[2*i+1]);
      if(ctrl[i]!==cmd)clamped=true;
    }
    if(clamped&&k<duration/dt)saturated+=dt;
    const l=xyz(d.xpos,left),r=xyz(d.xpos,right);
    start??=[l,r];
    // The ankle origins also move slightly as the feet rock. This is a
    // displacement at the ankle, not a direct Coulomb slip measurement.
    const dx=.5*(l[0]+r[0]-start[0][0]-start[1][0]);
    const tilt=Math.acos(clamp(d.xmat[9*base+8],-1,1));
    peakTilt=Math.max(peakTilt,tilt);peakSlide=Math.max(peakSlide,Math.abs(dx));
    stopped=tilt>35*deg;
    const row=k%5===0||stopped?{t:k*dt,tilt,dx,push,root:Array.from(q),
      at:xyz(d.xipos,chest),com:xyz(d.subtree_com,base),left:l,right:r}:null;
    mj.mj_step2(m,d);
    const forces=d.qfrc_constraint;
    peakNormal=Math.max(peakNormal,forces[2]);
    if(row)samples.push({...row,...contactPatch(mj,m,d,buffer,row.com),fx:forces[0],fz:forces[2],contacts:d.ncon});
    if(stopped)break;
  }
  return {samples,peakNormal,peakTilt,peakSlide,saturated,stopped};
}
export function solve(mj,xml,c){
  const spec=derive(xml,c);
  const m=mj.MjModel.from_xml_string(spec.xml);
  let d,buffer;
  try{
    d=new mj.MjData(m);
    if(c.mode==='contact')buffer=new mj.DoubleBuffer(6);
    const trace=c.mode==='joint'?jointTest(mj,m,d,c):contactTest(mj,m,d,c,spec.names,buffer);
    return {...trace,config:c,version:mj.mj_versionString(),mass:mj.mj_getTotalmass(m),dofs:m.nv};
  }finally{
    buffer?.delete();d?.delete();m.delete();
  }
}
