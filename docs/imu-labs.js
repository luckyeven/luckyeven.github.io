import * as Q from './imu-math.js';
import {bodyView} from './imu-scene.js?v=b936';
import {bindB93,lessonModel,boundedPose,frameLink} from './b93-lesson.js';
const rad=Math.PI/180;
const degrees=x=>x/rad;
const fmt=(x,n=3)=>(Math.abs(x)<.5*10**-n?0:x).toFixed(n);
const vector=(a,n=3)=>'['+a.map(x=>fmt(x,n)).join(', ')+']';
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const negate=q=>q.map(x=>-x);
const X=[1,0,0];
const yaw=angle=>Q.fromRPY(0,0,angle*rad);
function add(parent,name,cls='',text){
  const n=document.createElement(name);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;
  parent.append(n);return n;
}
function button(parent,label,fn,primary=false){
  const b=add(parent,'button',primary?'iq-primary':'',label);
  b.type='button';b.onclick=fn;return b;
}
function card(parent,title){
  const root=add(parent,'div','iq-card');
  add(root,'h3','',title);
  return root;
}
function metric(parent,label){
  const d=add(parent,'div');add(d,'dt','',label);return add(d,'dd');
}
function range(parent,label,min,max,step,value,unit,changed){
  const row=add(parent,'label','iq-range'),title=add(row,'span','',label),out=add(title,'output');
  const input=add(row,'input');
  input.type='range';input.min=min;input.max=max;input.step=step;
  input.setAttribute('aria-label',label);
  function set(v){
    input.value=v;out.value=Number(input.valueAsNumber.toFixed(2))+unit;
    input.setAttribute('aria-valuetext',out.value);
  }
  input.oninput=()=>{set(input.value);changed();};set(value);
  return {set,get:()=>input.valueAsNumber};
}
// Explicit play only. Pause when navigating away or manipulating another control.
function transport(parent,title,duration,read,seek){
  let id=0;
  function stop(){
    if(id)cancelAnimationFrame(id);
    id=0;play.textContent=title;play.setAttribute('aria-pressed','false');
  }
  const play=button(parent,title,()=>{
    if(id){stop();return;}
    const t0=performance.now(),start=read()>=.99999?0:read();
    seek(start);let prev=-100;play.textContent='暂停';play.setAttribute('aria-pressed','true');
    function tick(now){
      const t=Math.min(1,start+Math.max(0,now-t0)/duration);
      if(now-prev>=30||t===1){seek(t);prev=now;}
      if(t<1)id=requestAnimationFrame(tick);else stop();
    }
    id=requestAnimationFrame(tick);
  },true);
  const panel=parent.closest('.iq-card');
  panel.addEventListener('input',stop,true);
  panel.addEventListener('click',e=>{if(e.target!==play)stop();},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{if(!entries[0].isIntersecting)stop();});
    observer.observe(panel);
  }
}
function textField(area,placeholder,label){
  const field=add(area,'input','iq-entry');
  field.placeholder=placeholder;field.type='text';field.setAttribute('aria-label',label);
  field.autocomplete='off';field.spellcheck=false;return field;
}
function parse(text,count){
  const data=text.trim().replaceAll('−','-').replace(/[\[\]()（）]/g,' ').trim().split(/[\s,，;；]+/);
  const values=data.map(Number);
  if(values.length!==count||!values.every(Number.isFinite)||data.some(v=>!v.trim()))
    throw Error('请填入 '+count+' 个有限数值，可用逗号或空格分隔。');
  return values;
}
export function attitudeLab(area){
  const root=card(area,'让机身转一圈，看看哪几个数变了');
  const stage=add(root,'div','iq-stage');
  const model=add(stage,'div','iq-model'),pose=bodyView(model,'玄盾 B93 机身姿态与三根随动坐标轴，金色 g 始终向下');
  add(model,'div','iq-key','X 前方   ·   Y 左侧   ·   Z 上方');
  const side=add(stage,'div','iq-live');
  const metrics=add(side,'dl','iq-readings');
  const wxyz=metric(metrics,'机身姿态  ·  w x y z');
  const xyzw=metric(metrics,'同一姿态  ·  ROS x y z w');
  const grav=metric(metrics,'机体系单位重力  ·  gravity_proj');
  const bars=add(side,'div','iq-bars');
  const stems=['X','Y','Z'].map(key=>{
    const row=add(bars,'div');add(row,'span','',key);
    return add(add(row,'div'),'i');
  });
  const controls=add(root,'div','iq-controls');
  let sign=1, exact=null;
  function change(){sign=1;exact=null;status.textContent='';draw();}
  const roll=range(controls,'横滚 roll',-180,180,.1,0,'°',change);
  const pitch=range(controls,'俯仰 pitch',-90,90,.1,30,'°',change);
  const turn=range(controls,'偏航 yaw',-360,360,.1,0,'°',change);
  const actions=add(root,'div','iq-actions');
  function preset(r,p,y){roll.set(r);pitch.set(p);turn.set(y);change();}
  let baseYaw=0,baseQ;
  transport(actions,'转动一圈',5400,()=>0,t=>{
    if(t===0){baseYaw=turn.get();baseQ=current();}
    const a=baseYaw+360*t;
    turn.set(a>360?a-720:a);
    exact=Q.normalize(Q.mul(yaw(360*t),baseQ));sign=1;draw();
  });
  button(actions,'水平',()=>preset(0,0,0));
  button(actions,'下俯 30°',()=>preset(0,30,0));
  button(actions,'偏航 90°',()=>preset(0,0,90));
  button(actions,'俯仰 90°',()=>preset(25,90,60));
  button(actions,'切换 q / −q',()=>{sign*=-1;draw();});
  const open=add(actions,'a','b93-open','展开玄盾当前姿态 ↗');
  open.hidden=true;
  lessonModel().then(data=>{
    const refresh=()=>{open.href=frameLink(data,boundedPose(data,{rot:Q.toRPY(current())}));};
    refresh();open.hidden=false;
    for(const event of ['focus','pointerdown','click','contextmenu'])open.addEventListener(event,refresh);
  },()=>{open.hidden=true;});
  const note=add(root,'p','iq-note');
  const repr=add(root,'dl','iq-metrics');
  const axis=metric(repr,'最短轴角 · 单位轴 / 角度');
  const log=metric(repr,'旋转向量 · rad');
  const mat=metric(repr,'旋转矩阵 R_WB');mat.className='iq-matrix';
  const rpy=metric(repr,'反解 roll / pitch / yaw');
  const manual=add(root,'details','iq-detail');
  add(manual,'summary','','输入另一组姿态或向量');
  const inputRow=add(manual,'div','iq-actions');
  const mode=add(inputRow,'select');mode.setAttribute('aria-label','姿态输入格式');
  const cases=[
    ['四元数 · wxyz','0.966, 0, 0.259, 0',4,a=>Q.normalize(a)],
    ['四元数 · xyzw','0, 0.259, 0, 0.966',4,a=>Q.normalize(Q.reorder(a,'xyzw','wxyz'))],
    ['轴 x y z 和角度 °','0, 1, 0, 30',4,a=>Q.fromAxisAngle(a.slice(0,3),a[3]*rad)],
    ['旋转向量 · rad','0, 0.523599, 0',3,a=>Q.expMap(a)],
    ['矩阵 · 逐行','0, -1, 0, 1, 0, 0, 0, 0, 1',9,a=>Q.fromMatrix([a.slice(0,3),a.slice(3,6),a.slice(6)])],
    ['向量对齐 · 起点和终点','1, 0, 0, 0, 1, 0',6,a=>Q.fromTwoVectors(a.slice(0,3),a.slice(3))],
  ];
  cases.forEach(([label],i)=>mode.add(new Option(label,i)));
  const raw=textField(inputRow,cases[0][1],'姿态分量');
  const status=add(manual,'p','iq-message');status.setAttribute('role','status');
  mode.onchange=()=>{raw.value='';raw.placeholder=cases[mode.selectedIndex][1];status.textContent='';};
  function apply(){
    try{
      const [,hint,count,convert]=cases[mode.selectedIndex];
      const a=parse(raw.value||hint,count);
      if(mode.selectedIndex<2&&Math.hypot(...a)<1e-12)throw Error('范数太小，无法使用这帧姿态。');
      exact=convert(a);const angles=Q.toRPY(exact);
      [roll,pitch,turn].forEach((control,i)=>control.set(degrees(angles[i])));
      sign=1;draw();
      status.textContent=(mode.selectedIndex<2?'输入范数 '+fmt(Math.hypot(...a),5)+'，已归一化。':'姿态已更新。')+'读数保留输入精度，滑块显示到 0.1°。';
    }catch(e){status.textContent=e.message+' 保留上一姿态。';}
  }
  button(inputRow,'应用姿态',apply,true);
  button(inputRow,'填入当前矩阵',()=>{
    mode.selectedIndex=4;raw.value=Q.toMatrix(current()).flat().join(', ');
    status.textContent='已填入完整精度的矩阵。上方三位小数只供阅读，直接回填会有舍入误差。';
  });
  raw.onkeydown=e=>{if(e.key==='Enter')apply();};
  const row=add(manual,'div','iq-actions');
  const vfield=textField(row,'1, 0, 0','待旋转向量');vfield.value='1, 0, 0';
  let v=X,back=false;
  const direction=button(row,'机身 → 世界',()=>{back=!back;direction.textContent=back?'世界 → 机身':'机身 → 世界';convertVector();});
  button(row,'旋转向量',convertVector);
  const vout=add(manual,'p','iq-note');
  function convertVector(){
    try{v=parse(vfield.value,3);showVector(current());}
    catch(e){vout.textContent=e.message;}
  }
  vfield.onkeydown=e=>{if(e.key==='Enter')convertVector();};
  function showVector(q){
    const q1=back?Q.inverse(q):q;
    vout.textContent=(back?'W → B':'B → W')+'　'+vector(v)+' → '+vector(Q.rotate(q1,v));
  }
  function current(){
    const q=exact||Q.fromRPY(roll.get()*rad,pitch.get()*rad,turn.get()*rad);
    return sign===1?q:negate(q);
  }
  function draw(){
    const q=current(),g=Q.gravityBody(q),a=Q.toAxisAngle(q),e=Q.toRPY(q);
    pose(q);wxyz.textContent=vector(q,4);xyzw.textContent=vector(Q.reorder(q,'wxyz','xyzw'),4);
    grav.textContent=vector(g,4);
    stems.forEach((b,i)=>{b.style.width=50*Math.abs(g[i])+'%';b.style.left=50+50*Math.min(0,g[i])+'%';});
    axis.textContent=(a.angle<1e-10?'轴任选':vector(a.axis))+' / '+fmt(degrees(a.angle),2)+'°';
    log.textContent=vector(Q.logMap(q),4);
    mat.textContent=Q.toMatrix(q).map(r=>r.map(x=>fmt(x).padStart(6)).join('  ')).join('\n');
    rpy.textContent=e.map(v=>fmt(degrees(v),2)+'°').join(' / ');
    note.textContent=Math.abs(Math.cos(e[1]))<1e-10?
      '到达万向锁。这里把横滚固定为 0°，用偏航表示剩余旋转。比较上面的输入和下方反解，它们表示同一个姿态。':
      '同一姿态也可写成 '+vector(negate(q),4)+'。只拖动偏航，金色重力箭头和机体系的三项重力投影都会保持不变。';
    showVector(q);
  }
  draw();
}

export function orderLab(area){
  const root=card(area,'同一个增量，分别绕机身轴和世界轴转');
  const pair=add(root,'div','iq-pair');
  const panels=['右乘 · 机身 X 轴','左乘 · 世界 X 轴'].map(name=>{
    const box=add(pair,'div','iq-model');
    add(box,'div','iq-key',name);
    const render=bodyView(box,'玄盾 B93 · '+name);
    return {render,read:add(box,'div','iq-sub')};
  });
  const controls=add(root,'div','iq-controls');
  const initial=range(controls,'初始偏航',-180,180,1,90,'°',draw);
  const amount=range(controls,'新增横滚',-180,180,1,90,'°',draw);
  const time=range(controls,'旋转进度',0,100,.1,100,'%',draw);
  const buttons=add(root,'div','iq-actions');
  transport(buttons,'同步旋转',3100,()=>time.get()/100,t=>{time.set(t*100);draw();});
  button(buttons,'从相同坐标轴开始',()=>{initial.set(0);draw();});
  button(buttons,'两个 90°',()=>{initial.set(90);amount.set(90);time.set(100);draw();});
  const data=add(root,'dl','iq-metrics');
  const diff=metric(data,'两种结果之间的最短转角'),ax=metric(data,'起始机身 X 轴在世界系的方向');
  const note=add(root,'p','iq-note');
  function draw(){
    const q0=yaw(initial.get()),inc=Q.fromAxisAngle(X,amount.get()*rad*time.get()/100);
    const a=Q.mul(q0,inc),b=Q.mul(inc,q0);
    [a,b].forEach((q,i)=>{
      panels[i].render(q);
      panels[i].read.textContent='q = '+vector(q,2);
    });
    diff.textContent=fmt(degrees(Q.angularDistance(a,b)),2)+'°';
    ax.textContent=vector(Q.rotate(q0,X));
    note.textContent='从左图转到右图，按左图机身轴表达的误差向量为 '+vector(Q.logMap(Q.relative(a,b)))+' rad。把初始偏航调到 0°，两根旋转轴重合。';
  }
  draw();
}

export function interpLab(area){
  const root=card(area,'两帧之间，究竟转了多少度？');
  const cases=[
    ['跨越 ±180°',170,-170,false],
    ['大角度插值',0,150,false],
    ['同姿态反号',40,40,true],
  ];
  const modes=add(root,'div','iq-actions');
  let selected=0;
  const buttons=cases.map(([label],i)=>button(modes,label,()=>{selected=i;time.set(i===1?25:50);draw();}));
  const canv=add(root,'canvas','iq-chart iq-compass');
  canv.setAttribute('role','img');
  const controls=add(root,'div','iq-controls');
  const time=range(controls,'插值进度 t',0,100,.1,50,'%',draw);
  const actions=add(root,'div','iq-actions');
  transport(actions,'播放插值',4500,()=>time.get()/100,t=>{time.set(t*100);draw();});
  button(actions,'起点',()=>{time.set(0);draw();});
  button(actions,'中点',()=>{time.set(50);draw();});
  button(actions,'终点',()=>{time.set(100);draw();});
  const stats=add(root,'dl','iq-metrics');
  const dotValue=metric(stats,'端点点积 · 对齐前 / 后');
  const span=metric(stats,'端点姿态距离');
  const detail=add(root,'p','iq-note');
  const turn=bindB93(root,{title:'跟着 SLERP 看机身朝向',camera:'front',
    note:'整机跟随左侧圆盘。切到「跨越 ±180°」并播放，观察机身经过背对你的方向。再试「同姿态反号」，四元数的符号变了，机身仍保持静止。'});
  function draw(){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
    const [,f,s,flip]=cases[selected],a=yaw(f),b=flip?negate(yaw(s)):yaw(s);
    const t=time.get()/100;
    const interp=Q.slerp(a,b,t),nl=Q.nlerp(a,b,t);
    const ds=degrees(Q.angularDistance(a,b));
    const heading=q=>degrees(Q.toRPY(q)[2]);
    const raw=a.map((v,i)=>(1-t)*v+t*b[i]), rawNorm=Math.hypot(...raw);
    // In the sign-flip example the third dial demonstrates the zero of raw LERP.
    const azimuths=[heading(interp),heading(nl),flip?(rawNorm<1e-10?null:heading(raw)):f+(s-f)*t];
    turn({quat:Q.reorder(interp,'wxyz','xyzw'),
      detail:'偏航 '+fmt(azimuths[0],1)+'° · 已转 '+fmt(ds*t,1)+'° / '+fmt(ds,1)+'°'});
    const names=['SLERP','NLERP',flip?'直接混合 q':'直接混合 yaw'];
    dotValue.textContent=fmt(dot(a,b),4)+' / '+fmt(dot(a,Q.align(b,a)),4);
    span.textContent=fmt(ds,2)+'°';
    const caption=names.map((n,i)=>n+' '+(azimuths[i]===null?'无定义':fmt(azimuths[i],1)+'°')).join('，');
    canv.setAttribute('aria-label',caption);
    detail.textContent=[
      '起点 +170°，终点 −170°。最短路向正方向转 20°，中点在 ±180°。直接对两个 yaw 数字插值会反向走 340°，经过 0°。',
      '起点 0°，终点 150°。当前 SLERP 已走 '+fmt(degrees(Q.angularDistance(a,interp)),2)+'°，NLERP 已走 '+fmt(degrees(Q.angularDistance(a,nl)),2)+'°。试试 25% 和 75%，两者的速度并不一样。',
      '两帧同为 40°，第二帧把四个分量全部反号。直接混合的范数是 '+fmt(rawNorm)+'，到中点为零，无法归一化。先按点积选同一半球就能保持静止。'
    ][selected];
    const w=canv.clientWidth,ctx=canv.getContext('2d');if(!w||!ctx)return;
    const panel=w/3, r=Math.min(72,panel*.358),h=2*r+75, dpi=Math.min(3,window.devicePixelRatio||1);
    const ww=Math.round(w*dpi),hh=Math.round(h*dpi);
    if(canv.width!==ww||canv.height!==hh){canv.width=ww;canv.height=hh;canv.style.height=h+'px';}
    ctx.setTransform(ww/w,0,0,hh/h,0,0);ctx.clearRect(0,0,w,h);ctx.textAlign='center';
    ctx.lineCap='round';ctx.textBaseline='middle';
    azimuths.forEach((ang,i)=>{
      const c=['#235fcc','#087962','#a64b22'][i],x=panel*(i+.5),y=r+36;
      ctx.save();ctx.translate(x,y);
      ctx.fillStyle='#2c4261';ctx.font='600 '+(w<420?11:14)+'px system-ui';
      ctx.fillText(names[i],0,15-y,panel-3);
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fill();
      for(let k=0;k<36;k++){
        ctx.rotate(Math.PI/18);ctx.lineWidth=k%9?1:1.8;ctx.strokeStyle=k%9?'#cfdbed':'#8599ba';
        ctx.beginPath();ctx.moveTo(r-1,0);ctx.lineTo(r-(k%9?3:7),0);ctx.stroke();
      }
      const arc=i===2&&!flip?(s-f)*t:ang===null?0:((ang-f+540)%360)-180;
      ctx.strokeStyle=c;ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(0,0,r-2,-f*rad,-(f+arc)*rad,arc>0);ctx.stroke();
      if(ang!==null){
        ctx.save();ctx.rotate(-ang*rad);ctx.beginPath();ctx.moveTo(r*.78,0);
        ctx.lineTo(-r*.34,-r*.2);ctx.lineTo(-r*.19,0);ctx.lineTo(-r*.34,r*.2);
        ctx.closePath();ctx.fillStyle=c;ctx.fill();ctx.restore();
      }else{ctx.fillStyle=c;ctx.fillText('∅',0,0);}
      ctx.fillStyle=c;ctx.font='bold '+(w<400?13:16)+'px system-ui';
      ctx.fillText(ang===null?'无定义':fmt(ang,1)+'°',0,r+21);ctx.restore();
    });
  }
  new ResizeObserver(draw).observe(canv);draw();
}

// The same pair of recorded poses feeds the algebra, error and time interpolation.
export function pairLab(area){
  const root=card(area,'拿两帧姿态自己算');
  add(root,'p','','输入两帧同一坐标约定的四元数，比较乘法顺序和相对转动。默认示例是先偏航 90°，再绕机身 X 轴横滚 90°。');
  const modes=add(root,'div','iq-actions');
  const order=add(modes,'select');order.setAttribute('aria-label','两帧的分量顺序');
  order.add(new Option('内部 w x y z','wxyz'));order.add(new Option('ROS x y z w','xyzw'));
  const rows=add(root,'div','iq-inputs');
  function field(label){
    const wrap=add(rows,'label','iq-range');add(wrap,'span','',label);
    return textField(wrap,'',label);
  }
  const first=field('起始姿态 a'),second=field('目标姿态 b'),dt=field('帧间隔 / ms');
  const actions=add(root,'div','iq-actions');
  const controls=add(root,'div','iq-controls');
  const time=range(controls,'两帧之间的进度',0,100,1,50,'%',draw);
  const summary=add(root,'p','iq-note');summary.setAttribute('role','status');
  const out=add(root,'dl','iq-metrics');
  const fields=['归一化 a','归一化 b','a 的共轭 · 原始输入','a 的逆 · 原始输入','a ⊗ b · 单位化后','b ⊗ a · 单位化后',
    '相对旋转 · a⁻¹ ⊗ b','相对旋转 · b ⊗ a⁻¹','机身误差向量 · rad','世界误差向量 · rad',
    '机身等效角速度 · rad/s','世界等效角速度 · rad/s','SLERP · 最短弧','NLERP · 同半球'];
  const values=fields.map(label=>metric(out,label));
  const warn=add(root,'p','iq-message');warn.setAttribute('role','alert');
  function draw(){
    try{
      const data=[first,second].map(el=>Q.reorder(parse(el.value,4),order.value,'wxyz'));
      const norms=data.map(q=>Math.hypot(...q)),ms=Number(dt.value);
      if(norms.some(x=>x<1e-12||!Number.isFinite(x)))throw Error('四元数范数无效或太小。');
      if(!Number.isFinite(ms)||ms<=0)throw Error('帧间隔应为正，单位毫秒。');
      const [a,b]=data.map(Q.normalize), u=time.get()/100;
      const local=Q.relative(a,b),world=Q.mul(b,Q.inverse(a));
      const lb=Q.logMap(local),lw=Q.logMap(world),rate=v=>v.map(x=>x*1000/ms);
      const results=[a,b,Q.conjugate(data[0]),Q.inverse(data[0]),Q.mul(a,b),Q.mul(b,a),
        local,world,lb,lw,rate(lb),rate(lw),Q.slerp(a,b,u),Q.nlerp(a,b,u)];
      if(!results.flat().every(Number.isFinite))throw Error('数值超出可计算范围。');
      values.forEach((v,i)=>{v.textContent=vector(results[i],4);});
      summary.textContent='输入范数 '+norms.map(n=>fmt(n,4)).join(' / ')+'，单位化后点积 '+fmt(dot(a,b),4)+'，最短转角 '+fmt(degrees(Q.angularDistance(a,b)),3)+'°。所有四元数结果都按 wxyz 显示。';
      warn.textContent='';out.hidden=false;summary.hidden=false;
    }catch(e){out.hidden=true;summary.hidden=true;warn.textContent=e.message;}
  }
  function preset(a,b,ms){
    [first,second].forEach((entry,i)=>{entry.value=Q.reorder(i?b:a,'wxyz',order.value).map(x=>+x.toFixed(12)).join(', ');});
    dt.value=ms;time.set(50);draw();
  }
  const basic=()=>preset(yaw(90),[.5,.5,.5,.5],1000);
  button(actions,'计算',draw,true);
  button(actions,'交换 a 和 b',()=>{[first.value,second.value]=[second.value,first.value];draw();});
  button(actions,'切换 b 的符号',()=>{
    try{second.value=negate(parse(second.value,4)).join(', ');}catch{}
    draw();
  });
  button(actions,'非单位输入',()=>preset([2,0,0,0],yaw(30),500));
  button(actions,'重置',basic);
  for(const n of [first,second,dt])n.oninput=draw;
  let prior=order.value;
  order.onchange=()=>{
    for(const f of [first,second]){
      try{f.value=Q.reorder(parse(f.value,4),prior,order.value).join(', ');}catch{}
    }
    prior=order.value;draw();
  };
  basic();
}
