import {reflectInertia,drive,driveDefaults,bars,swing,push,stance,g} from './mechanics-math.js?v=eng1';
import {bindB93,lessonModel} from './b93-lesson.js';
import {mechanicsRobot} from './mechanics-b93.js?v=b936';

const {abs,min,max,sin,cos,PI}=Math;
const fmt=(x,n=2)=>Number(x.toFixed(n)).toString().replace('-','−');
const vec=(v,n)=>'['+v.map(x=>fmt(x,n)).join(', ')+']';
const ink='#234263',blue='#215dbe',jade='#00766c',amber='#b45216',red='#b63749',grid='#d7e3ee',steel='#7392ac';
function element(tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
const div=c=>element('div',null,c);
function chart(panel,title,caption){
  const block=div('mx-figure');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('role','img');svg.setAttribute('viewBox','0 0 390 300');
  svg.setAttribute('aria-label',title+'。'+caption);
  block.append(element('strong',title),svg,element('small',caption));panel.append(block);
  return svg;
}
function pen(svg){
  const parts=[];
  function mark(tag,attrs,text){
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
    if(text!==undefined)n.textContent=text;
    parts.push(n);
  }
  const text=(x,y,value,fill=ink,anchor='middle',size=14)=>mark('text',{x,y,fill,'text-anchor':anchor,'font-size':size},value);
  const line=(x1,y1,x2,y2,stroke=steel,width=1,dash='none')=>mark('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash});
  const shape=(points,stroke,width,fill='none',closed=false)=>mark(closed?'polygon':'polyline',
    {points:points.map(p=>p.join(',')).join(' '),fill,stroke,'stroke-width':width});
  const dot=(cx,cy,r,fill,stroke='#fff',width=1.8)=>mark('circle',{cx,cy,r,fill,stroke,'stroke-width':width});
  const arrow=(x,y,u,v,c,w=2)=>{
    const len=Math.hypot(u-x,v-y);
    if(len<1)return;
    const k=min(len*.6,10)/len,dx=k*(u-x),dy=k*(v-y);
    line(x,y,u,v,c,w);
    shape([[u-dx-.46*dy,v-dy+.46*dx],[u,v],[u-dx+.46*dy,v-dy-.46*dx]],c,w);
  };
  const flush=()=>svg.replaceChildren(...parts);
  return {text,line,dot,shape,arrow,flush};
}
const points=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
function axes(canvas,x0,x1,y0,y1,xlabel,ylabel,nx=4){
  const X=x=>57+310*(x-x0)/(x1-x0),Y=y=>248-215*(y-y0)/(y1-y0);
  const {line,text}=canvas;
  for(let i=0;i<=4;i++){
    const y=y0+(y1-y0)*i/4;
    line(57,Y(y),367,Y(y),abs(y)<1e-8?steel:grid);
    text(47,Y(y)+4,fmt(y,y1-y0<.05?4:2),ink,'end',13);
  }
  for(let i=0;i<=nx;i++){
    const x=x0+(x1-x0)*i/nx;
    line(X(x),33,X(x),248,grid);text(X(x),267,fmt(x),ink,'middle',13);
  }
  text(10,18,ylabel,ink,'start');text(366,292,xlabel,ink,'end');
  return {X,Y,at:([x,y])=>[X(x),Y(y)]};
}
function lab(area,key,definition){
  const {defaults,presets,plot,render,controls,playLabel,animate,extra=[],duration=7200,trace}=definition;
  const s={...defaults},frame=div('mx-lab'),nav=div('mx-actions'),pair=div('mx-pair'),stats=div('mx-stats');
  const fields=div('mx-fields'),extraFields=div('mx-fields'),note=div('mx-note'),details=element('details');
  const plates=plot.map(t=>chart(pair,...t)),sliders=[];
  let token=0,start;
  const tools=div('b93-tools');
  const button=(name,click,parent=nav)=>{const n=element('button',name);n.type='button';n.onclick=click;parent.append(n);return n;};
  function toggle(){
    if(token){stop();return;}
    start=performance.now();play.textContent=replay.textContent='停止';token=requestAnimationFrame(step);
  }
  const play=button(playLabel,toggle),replay=button(playLabel,toggle,tools);
  play.className='mx-primary';
  function stop(){cancelAnimationFrame(token);token=0;play.textContent=replay.textContent=playLabel;}
  function step(time){
    const t=max(0,min(1,(time-start)/duration));
    animate(s,t);draw();
    if(t>=1)stop();else token=requestAnimationFrame(step);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  function set(data){stop();Object.assign(s,defaults,data);draw();}
  // Comparisons change only the named input. Presets restore a complete scene.
  for(const [name,data] of definition.compare||[])button(name,()=>{stop();Object.assign(s,data);draw();});
  for(const [name,data] of presets)button(name,()=>set(data));
  button('恢复初值',()=>set({}));
  function addControls(node,config,duplicate=false){
    for(const [key,name,low,high,step,unit='',factor=1] of config){
      const label=element('label',null,duplicate?'b93-range':'mx-field'),input=element('input'),out=element('output');
      Object.assign(input,{type:'range',min:low,max:high,step});
      input.setAttribute('aria-label',duplicate?'教学机器人回放 · '+name:name);
      input.oninput=()=>{stop();s[key]=input.valueAsNumber/factor;draw();};
      if(duplicate)label.append(element('span',name),input,out);
      else label.append(element('span',name),out,input);
      node.append(label);
      sliders.push(()=>{const value=s[key]*factor;input.value=value;out.value=fmt(value,3)+unit;});
    }
  }
  addControls(fields,controls);
  frame.append(nav,pair,stats,fields);
  const steps=element('details'),list=element('ol');
  steps.append(element('summary',definition.traceTitle),list);
  const showTrace=()=>{if(steps.open)list.replaceChildren(...trace(s,current).map(t=>element('li',t)));};
  steps.addEventListener('toggle',showTrace);
  frame.append(steps);
  if(extra.length){details.open=true;addControls(extraFields,extra);details.append(element('summary','展开电机、驱动与减速器参数'),extraFields);frame.append(details);}
  frame.append(note);area.append(frame);
  addControls(tools,[controls[0]],true);
  let robot,current;
  const update=bindB93(area,{...definition.viewer,setup(model){
    robot=mechanicsRobot(model);
    if(key==='balance'){
      const apply=button('带入教学机器人零位（取整）',()=>{
        stop();
        const {mass,height,toe}=robot.reference;
        Object.assign(s,{mass:Math.round(mass),height:Math.round(height*100)/100,toe:Math.round(toe*100)/100});
        draw();
      },tools);
      replay.after(apply);
    }
    draw();
  }});
  area.append(tools);
  function draw(){
    sliders.forEach(f=>f());
    const result=render(s,...plates);
    current=result.model;
    showTrace();
    stats.replaceChildren(...result.metrics.map(([name,value])=>{
      const cell=div();cell.append(element('small',name),element('b',value));return cell;
    }));
    note.textContent=result.note;note.dataset.level=result.warn?'warn':'ok';
    if(robot)update(robot[key](s,result.model));
  }
  draw();
}

const motor={
  traceTitle:'按当前工况复算电流、电压和瞬时功率',
  trace(s,m){
    const input=s.load/(s.eff*s.ratio), power=s.load*s.speed;
    const gear=power*(1/s.eff-1), copper=s.resistance*m.current**2;
    return [
      '负载折到输入轴，τᵢₙ = '+s.load+' / ('+s.eff+' × '+s.ratio+') ≈ '+fmt(input,4)+' N·m。另需 '+fmt(m.rotorTorque,5)+' N·m 加速转子。',
      '两项相加再除以力矩常数 '+s.kt+' N·m/A，所需电流约 '+fmt(m.current,3)+' A。',
      '反电动势 '+fmt(m.emf)+' V 加上电阻压降 '+fmt(s.resistance*m.current)+' V，所需电压约 '+fmt(m.requiredVoltage)+' V。',
      '按需求值算，电输入 VI ≈ '+fmt(m.requiredVoltage*m.current)+' W。逐项核对，有负载功率 '+fmt(power)+' W、传动损耗 '+fmt(gear)+' W、转子动能变化率 '+fmt(m.rotorTorque*m.omega)+' W 和瞬时铜损 '+fmt(copper)+' W。按通电占比折算，平均铜损才是 '+fmt(m.loss)+' W。',
      m.limits.length?'有约束未通过。这组理论需求不能用作连续重复工况的实际输出。':'四项初筛通过。以上各项分别取整，合计时可能有末位差。'
    ];
  },
  viewer:{title:'转子旋转一圈对应的左膝转角',joint:'left_knee_pitch',camera:'left',
    note:'拖动减速比，观察转子转一圈时膝关节的行程。模型只给出关节仿真限值，电机、减速器和工况沿用教学参数。'},
  defaults:driveDefaults,
  playLabel:'扫描减速比',animate:(s,t)=>s.ratio=Math.round(3+87*t),
  presets:[['小速比',{ratio:6}],['大速比',{ratio:51}],['电压不足',{ratio:72}],['持续发热',{duty:.95}]],
  controls:[
    ['ratio','减速比 n',3,90,1,' ∶ 1'],['load','负载力矩',1,140,1,' N·m'],['speed','输出速度',0,20,.1,' rad/s'],
    ['accel','输出加速度',0,300,5,' rad/s²'],['duty','通电占比',1,100,1,' %',100],['eff','正向效率',50,100,1,' %',100]],
  extra:[
    ['rotor','转子惯量',10,2000,1,' g·cm²',1e7],['kt','力矩常数',.03,.3,.005,' N·m/A'],['volts','有效电压上限',12,72,1,' V'],
    ['resistance','等效电阻',.02,.8,.01,' Ω'],['peak','峰值电流',25,80,1,' A'],['continuous','连续电流',1,24,1,' A'],
    ['gearMax','减速器力矩上限',10,200,1,' N·m']],
  plot:[['输出端峰值包络','青色区域包含加速转子后的可用余量，圆点为请求。热校核见下方。'],
        ['可选速比与反射惯量','底部绿段通过四项初筛，蓝点为当前速比。曲线只计转子反射惯量。']],
  render(s,left,right){
    const m=drive(s),a=pen(left),b=pen(right);
    const xmax=Math.ceil(max(8,s.speed*1.15,min(40,m.speed0*1.05))/4)*4;
    const ymax=Math.ceil(max(s.load*1.1,m.envelope(0)*1.1)/4)*4;
    const {X,Y}=axes(a,0,xmax,0,ymax,'输出速度 / rad·s⁻¹','力矩 / N·m');
    const knee=(s.volts-s.resistance*s.peak)/(s.kt*s.ratio);
    const end=(s.volts-s.resistance*m.rotorTorque/s.kt)/(s.kt*s.ratio);
    const gear=end-s.gearMax*s.resistance/(s.eff*(s.kt*s.ratio)**2);
    const path=[0,knee,gear,end,xmax].filter(x=>x>=0&&x<=xmax).sort((x,y)=>x-y).map(x=>[X(x),Y(m.envelope(x))]);
    a.shape([[X(0),Y(0)],...path,[X(xmax),Y(0)]],'none',0,'#d4f2eb',true);
    a.shape(path,jade,3);
    a.line(X(s.speed),Y(0),X(s.speed),Y(s.load),ink,1,'4 4');
    a.dot(X(s.speed),Y(s.load),6,m.available>=s.load?blue:red);
    a.flush();
    const options=Array.from({length:88},(_,i)=>drive({...s,ratio:i+3}));
    const scan=axes(b,0,90,0,Math.ceil(options[87].inertia*100)/100,'减速比 n','折算惯量 / kg·m²',5);
    let ok=0;
    options.forEach((p,i)=>{
      if(!p.limits.length){
        ok++;b.line(scan.X(i+3),242,scan.X(i+3),250,jade,3);
      }
    });
    b.shape(options.map((m,i)=>scan.at([i+3,m.inertia])),blue,2.5);
    b.dot(scan.X(s.ratio),scan.Y(m.inertia),6,blue);b.flush();
    return {model:m,metrics:[['需求电流',fmt(m.current)+' A'],['有效电流',fmt(m.rms)+' A'],['需求电压',fmt(m.requiredVoltage)+' V'],
      ['可用峰值',fmt(m.available)+' N·m'],['反射惯量',fmt(m.inertia,5)+' kg·m²'],['平均铜耗',fmt(m.loss)+' W']],
      warn:m.limits.length,note:(m.limits.length?'超出上限 · '+m.limits.join('、'):'当前通过四项初筛')+'。转子 '+fmt(m.omega)+' rad/s，反电动势 '+fmt(m.emf)+' V。3 到 90 的整数速比中有 '+ok+' 个通过，尚未检查转子机械极限、实际温升与回驱。'};
  }
};

const dynamics={
  traceTitle:'逐项复算这一帧的髋、膝力矩',
  trace(s,m){
    const w=2*PI*s.hz,A=s.amplitude*PI/180;
    return [
      '摆幅 '+s.amplitude+'° 换成 '+fmt(A,4)+' rad。相位每秒走过 2πf ≈ '+fmt(w,4)+' rad，角速度的系数 Aω ≈ '+fmt(A*w,4)+' rad/s，角加速度的系数 Aω² ≈ '+fmt(A*w*w,4)+' rad/s²。',
      '把当前相位 '+fmt(s.phase,1)+'° 代入轨迹，髋、膝两轴的角速度依次为 '+vec(m.dq,4)+' rad/s，角加速度为 '+vec(m.ddq,4)+' rad/s²。',
      ...['髋','膝'].map((name,i)=>name+'轴取 M 第 '+(i+1)+' 行与角加速度做内积，得 '+fmt(m.inertia[i],3)+' N·m。加上速度项（'+fmt(m.velocity[i],3)+'）和重力项（'+fmt(m.gravity[i],3)+'），合计 '+fmt(m.torque[i],3)+' N·m。')
    ];
  },
  viewer:{title:'同一条轨迹，换成教学机器人左腿',joint:'left_knee_pitch',camera:'left',
    note:'固定髋，锁定另四轴，负载置于踝轴。左髋、膝的 URDF 角度均取图中角度的相反数。力矩按图中正方向报告，未计摩擦、转子和接触。'},
  defaults:{q1:25,q2:-50,amplitude:20,hz:.75,payload:2,phase:0},
  playLabel:'慢放一周期',animate:(s,t)=>s.phase=t*360,
  compare:[['相位 90°',{phase:90}],['0.75 Hz',{hz:.75}],['1.5 Hz',{hz:1.5}],['去掉负载',{payload:0}]],
  presets:[['水平静止',{q1:90,q2:0,amplitude:0,payload:0}],['教学机器人髋限位',{q1:134,q2:0,amplitude:0,payload:0}],['竖直下垂',{q1:0,q2:0,amplitude:0}]],
  controls:[['phase','轨迹相位',0,360,1,'°'],['hz','摆动频率',.1,2,.05,' Hz'],['amplitude','摆幅 A',0,25,1,'°'],
    ['q1','髋中心角',-55,135,1,'°'],['q2','膝中心角',-135,45,1,'°'],['payload','末端负载',0,8,.1,' kg']],
  plot:[['双连杆 · 给定位姿轨迹','虚线是下垂零位。青色轨迹为末端路径，橙色箭头表示末端配重的重力。'],
    ['同一周期内的逆动力学','蓝线为髋力矩，橙线为膝力矩。竖线指向左图姿态，峰值按 180 段取样。']],
  render(s,left,right){
    const a=pen(left),b=pen(right),m=swing(s,s.phase*PI/180);
    const profile=points(180,t=>swing(s,t*2*PI));
    const hip=[195,128],scale=191;
    function state({q:[x,y]}){
      const knee=[hip[0]+scale*bars.l1*sin(x),hip[1]+scale*bars.l1*cos(x)];
      const foot=[knee[0]+scale*bars.l2*sin(x+y),knee[1]+scale*bars.l2*cos(x+y)];
      return [knee,foot];
    }
    const [knee,foot]=state(m);
    a.line(...hip,195,280,steel,1.4,'5 4');
    a.shape(profile.map(x=>state(x)[1]),jade,2.4);
    const arc=(o,t0,da,r,c)=>a.shape(points(24,t=>[o[0]+r*sin(t0+t*da),o[1]+r*cos(t0+t*da)]),c,2);
    arc(hip,0,m.q[0],32,blue);
    a.line(...knee,knee[0]+32*sin(m.q[0]),knee[1]+32*cos(m.q[0]),steel,1,'4 3');
    arc(knee,m.q[0],m.q[1],23,amber);
    a.shape([hip,knee,foot],ink,12);
    a.line(...hip,...knee,blue,8);a.line(...knee,...foot,amber,8);
    for(const [i,point]of[hip,knee,foot].entries())a.dot(...point,i===2?5+s.payload*.6:8,i===0?blue:i===1?amber:jade);
    if(s.payload){
      const y=foot[1]-18;
      a.arrow(foot[0]+13,y,foot[0]+13,y+14+3*s.payload,amber,2.5);
    }
    a.text(14,19,'髋 '+fmt(m.q[0]*180/PI,1)+'°',blue,'start');
    a.text(14,41,'膝 '+fmt(m.q[1]*180/PI,1)+'°',amber,'start');a.flush();
    const peak=max(...profile.flatMap(d=>d.torque.map(abs))),limit=max(2,Math.ceil(peak/2)*2);
    const c=axes(b,0,360,-limit,limit,'相位 / °','关节力矩 / N·m');
    b.line(c.X(s.phase),33,c.X(s.phase),248,ink,1.2,'4 3');
    [blue,amber].forEach((color,i)=>{
      b.shape(profile.map((d,j)=>c.at([2*j,d.torque[i]])),color,2.6);
      b.dot(c.X(s.phase),c.Y(m.torque[i]),5,color);
    });
    b.flush();
    return {model:m,metrics:[['髋 / 膝 · N·m',vec(m.torque)],['惯性项 · N·m',vec(m.inertia)],['速度项 · N·m',vec(m.velocity)],
      ['重力项 · N·m',vec(m.gravity)],['角速度 · rad/s',vec(m.dq)],['角加速度 · rad/s²',vec(m.ddq)]],
      note:'当前 M 的两行是 '+vec(m.M[0],4)+' 和 '+vec(m.M[1],4)+' kg·m²。全周期取样得到的髋、膝力矩绝对值峰值依次约为 '+vec([0,1].map(i=>max(...profile.map(d=>abs(d.torque[i])))))+' N·m。动画时间经过拉伸。'};
  }
};

const balance={
  traceTitle:'按当前冲量复算落脚点和最迟落脚时间',
  trace(s,r){
    const start=abs(r.xi0),cm=x=>fmt(100*x,2)+' cm';
    const steps=[
      '冲量除以质量，初速为 '+fmt(r.v0,4)+' m/s。ω = √(g/h) ≈ '+fmt(r.w,4)+' s⁻¹。初始质心在原点，初速除以 ω 得初始捕获点 '+cm(r.xi0)+'。',
      '把压力中心限制在原支撑区内，取 p = '+cm(r.p)+'。'+(r.step?'捕获点超出边缘 '+cm(start-s.toe)+'。':'捕获点仍在支撑区内，理想模型无需换脚。')
    ];
    if(r.step){
      steps.push('保持 p 不动，经过 '+fmt(s.land*1000,0)+' ms，偏离边缘的距离增至原来的 '+fmt(Math.exp(r.w*s.land),3)+' 倍。新支撑中心目标为 '+cm(r.target)+'。');
      steps.push(s.reach<start?'即使立刻换脚，新支撑中心所需距离也超过设定步长。':
        '仅考虑步长，最迟落脚时间约为 '+fmt(1000*Math.log((s.reach-s.toe)/(start-s.toe))/r.w,1)+' ms。到达该上限时，支撑中心恰好位于最大步长处。');
    }
    steps.push('沿这条理想轨迹，所需摩擦系数至少为 '+fmt(r.needed,4)+'，当前设定为 '+fmt(s.friction)+'。');
    return steps;
  },
  viewer:{title:'教学机器人零位参数下的落脚点',joint:'right_ankle_pitch',camera:'left',
    note:'三维按上图质心位移移动骨盆，迈步时抬左脚，前后位移最多展示 34 cm。下方按钮只改质量、高度和半长。捕获点按同一倒立摆公式另算，未求解接触。'},
  defaults:{mass:60,height:.8,impulse:30,toe:.10,land:.28,reach:.35,friction:.4,time:0},
  playLabel:'回放推后 1 秒',animate:(s,t)=>s.time=t,
  presets:[['脚内恢复',{impulse:15}],['及时迈步',{time:.28}],['出脚太晚',{land:.4,reach:.25,time:.4}],['低摩擦',{friction:.07}]],
  controls:[['time','推后时刻',0,1000,1,' ms',1000],['impulse','水平冲量',-40,40,1,' N·s'],['mass','总质量',40,90,1,' kg'],
    ['height','质心高度',65,110,1,' cm',100],['toe','原支撑半长',6,15,1,' cm',100],['land','落地延迟',80,450,10,' ms',1000],
    ['reach','最大落脚距离',10,65,1,' cm',100],['friction','摩擦系数 μ',.01,.9,.01]],
  plot:[['侧视 · 支撑点与摩擦锥','蓝点表示质心，橙色菱形为捕获点。浅青三角形表示接触力允许方向，箭头为所需合力方向。'],
    ['推后 1 秒内的位置','蓝为质心，橙为捕获点，绿虚线为压力中心，落地后与捕获点重合。虚竖线是落脚时刻。超限时仍展示理想轨迹。']],
  render(s,left,right){
    const a=pen(left),b=pen(right),r=push(s),m=r.at(s.time);
    const transitioned=r.step&&s.time>=s.land;
    const lim=max(.36,abs(r.target)+.10);
    const Z=251,k=min(172,163/lim),X=v=>195+k*v,H=Z-s.height*k;
    const foot=(x,w,color,width)=>a.line(X(x-w),Z+3,X(x+w),Z+3,color,width);
    a.line(14,Z+5,376,Z+5,steel,1.5);
    foot(0,s.toe,transitioned?steel:ink,8);
    if(r.step)foot(r.target,.04,!r.reachable?red:transitioned?ink:steel,6);
    const extent=min(66,(184-abs(k*m.p))/s.friction);
    a.shape([[X(m.p),Z],[X(m.p)-s.friction*extent,Z-extent],[X(m.p)+s.friction*extent,Z-extent]],jade,1,'#d8f3ed',true);
    a.line(X(m.x),H,X(m.x),Z,blue,1,'3 4');
    a.line(X(m.p),Z,X(m.x),H,ink,2.5);
    const ratio=(m.x-m.p)/s.height;
    a.arrow(X(m.p),Z,X(m.p)+ratio*70,Z-70,abs(ratio)>s.friction?red:jade,3);
    a.dot(X(m.x),H,10,blue);a.dot(X(m.p),Z,5,jade);
    const cx=X(m.xi);a.line(cx,Z-31,cx,Z,amber,1.3,'3 3');
    a.shape([[cx-6,Z-22],[cx,Z-28],[cx+6,Z-22],[cx,Z-16]],amber,1,amber,true);
    a.text(15,22,!r.step?'原支撑恢复':transitioned?'新支撑承担全重':'等待换脚',ink,'start');
    a.text(374,22,fmt(s.time*1000,0)+' ms',ink,'end');
    a.text(195,284,'原支撑中心 0 m',ink);a.flush();
    const t=axes(b,0,1,-Math.ceil(lim*5)/5,Math.ceil(lim*5)/5,'时刻 / s','位置 / m');
    if(r.step)b.line(t.X(s.land),33,t.X(s.land),248,ink,1,'5 4');
    const series=points(120,z=>[z,r.at(z)]);
    for(const [name,c]of [['x',blue],['xi',amber]]){
      b.shape(series.map(([z,v])=>t.at([z,v[name]])),c,2.7);
    }
    b.line(t.X(0),t.Y(r.p),t.X(s.land),t.Y(r.p),jade,2.5,'5 4');
    if(r.step)b.line(t.X(s.land),t.Y(r.p),t.X(s.land),t.Y(r.target),jade,2.5);
    b.line(t.X(s.land),t.Y(r.target),t.X(1),t.Y(r.target),jade,2.5,'5 4');
    for(const [name,c]of [['x',blue],['xi',amber],['p',jade]])b.dot(t.X(s.time),t.Y(m[name]),name==='p'?3:5,c);
    b.flush();
    return {model:r,metrics:[['质心位置',fmt(m.x*100,1)+' cm'],['质心速度',fmt(m.v,3)+' m/s'],['当前捕获点',fmt(m.xi*100,1)+' cm'],
      ['CoP / ZMP',fmt(m.p*100,1)+' cm'],['水平接触力',fmt(s.mass*g*ratio,1)+' N'],['所需最低 μ',fmt(r.needed,3)]],
      warn:!r.grip||!r.reachable,note:(r.step?'计划 '+fmt(s.land*1000,0)+' ms 后把支撑中心放在 '+fmt(r.target*100,2)+' cm。'+
        (r.reachable?'落脚距离通过。':'超出设定步长。'):'初始捕获点在脚内，可保持原支撑。')+
        (r.grip?'摩擦检查通过。':'摩擦不足。')+(!r.grip||!r.reachable?'此时图中运动只表示理想需求，实际系统无法按此方案恢复。':'仅检查这条理想路径，忽略摆腿时间分配和落地冲击。')};
  }
};

const wholeBody={
  traceTitle:'从骨盆位移复算手部位置和双脚载荷',
  trace(s,r){
    const cm=x=>fmt(100*x,3)+' cm';
    return [
      '手部世界坐标等于骨盆位移 '+cm(r.s)+' 加相对伸距 '+cm(r.a)+'，合计 '+cm(r.hand)+'。目标为 '+cm(s.goal)+'。',
      '手持负载占总质量的 '+fmt(100*r.rho,2)+'%。加权求压力中心 p = s + ρa，得到 '+cm(r.cop)+'，允许范围为 ±'+cm(.9*s.half)+'。',
      '前脚承担总重的 (1 + p/b)/2 ≈ '+fmt(100*r.right,2)+'%，后脚承担 '+fmt(100*(1-r.right),2)+'%。两脚合力应等于总重 '+fmt(r.normal)+' N。'
    ];
  },
  viewer:{title:'伸手时的压力中心与支撑余量',joint:'left_shoulder_pitch',camera:'angle',
    note:'按上图骨盆和双脚目标摆姿，左肩、肘按平面近似求角并限幅。用左手末端碰撞盒中心放置负载。只复核前后方向的静力矩，未校验侧向平衡和自碰。'},
  defaults:{half:.15,load:8,goal:.44,penalty:3,hard:1},
  playLabel:'伸手再收回',animate:(s,t)=>s.goal=.18+.50*(1-cos(2*PI*t))/2,
  presets:[['加权折中',{hard:0}],['重物远伸',{load:15,goal:.6}],['双脚站宽',{half:.22,load:15,goal:.6}]],
  controls:[['goal','手部目标',0,75,1,' cm',100],['load','手部负载',0,20,.5,' kg'],['half','双脚半间距',10,22,1,' cm',100],
    ['penalty','骨盆偏移权重',.5,15,.5],['hard','严格优先级开关',0,1,1]],
  plot:[['双支撑 · 矢状面','两脚接触点固定。绿色箭头代表法向力，橙色方框表示手部目标，蓝点表示手部实际位置。'],
    ['可行域 · 两个自由度','青色多边形内满足约束。橙线满足手部目标。蓝点是解，灰线从蓝点投影到坐标轴。']],
  render(s,left,right){
    const r=stance(s),a=pen(left),b=pen(right);
    const k=161,X=x=>147+k*x,Z=z=>250-k*z;
    const hip=[X(r.s),Z(.72)],shoulder=[X(r.s),Z(1.22)],wrist=[X(r.hand),Z(1.02)];
    // Equal-length segments, exact two-circle intersection, fixed branch.
    function bend([x,y],[u,v],length,sign){
      const ratio=sign*Math.sqrt((length*k)**2/((u-x)**2+(v-y)**2)-.25);
      return [(x+u)/2-ratio*(v-y),(y+v)/2+ratio*(u-x)];
    }
    a.line(10,256,380,256,steel);
    a.line(X(0),30,X(0),250,steel,1,'3 5');a.line(X(r.cop),130,X(r.cop),250,jade,1.5,'3 4');
    for(const sign of [-1,1]){
      const x=X(sign*s.half),foot=[x,250],knee=bend(hip,foot,.45,-1),c=sign<0?steel:ink;
      a.shape([hip,knee,foot],c,8);a.dot(...knee,6,c);
      a.line(x-9,251,x+9,251,c,7);
      const force=sign<0?1-r.right:r.right;
      a.arrow(x,250,x,250-force*85,jade,3.5);a.text(x+(sign*12),278,fmt(force*100,1)+'%',jade);
    }
    a.line(...hip,...shoulder,ink,18);a.dot(...hip,9,steel);a.dot(hip[0],Z(1.38),15,ink);
    const elbow=bend(shoulder,wrist,.3,1);
    a.shape([shoulder,elbow,wrist],blue,8);
    const x=X(s.goal),z=wrist[1];
    if(s.load>0)a.arrow(wrist[0],z,wrist[0],z+s.load*3,red,2);
    a.shape([[x-10,z-10],[x+10,z-10],[x+10,z+10],[x-10,z+10]],amber,2,'none',true);
    for(const joint of [shoulder,elbow,wrist])a.dot(...joint,6,blue);
    a.dot(X(r.cop),250,5,jade);
    a.text(378,24,s.hard?'先保手部任务':'加权折中',ink,'end');a.flush();

    const xy=axes(b,-16,16,-10,60,'骨盆位移 s / cm','相对伸距 a / cm');
    const uv=([x,y])=>xy.at([100*x,100*y]);
    b.shape(r.poly.map(uv),jade,2,'#d8f3ed',true);
    const lo=max(-.16,s.goal-.60),hi=min(.16,s.goal+.10);
    b.line(...uv([lo,s.goal-lo]),...uv([hi,s.goal-hi]),amber,2.7);
    const [u,v]=uv([r.s,r.a]);b.line(u,248,u,v,ink,1.3,'3 4');b.line(57,v,u,v,ink,1.3,'3 4');b.dot(u,v,6,blue);b.flush();
    const normalR=r.normal*r.right;
    return {model:r,metrics:[['手部实际位置',fmt(r.hand*100)+' cm'],['目标减实际',fmt((s.goal-r.hand)*100)+' cm'],
      ['骨盆位移 s',fmt(r.s*100)+' cm'],['相对伸距 a',fmt(r.a*100)+' cm'],['压力中心',fmt(r.cop*100)+' cm'],
      ['两脚法向力 / N',vec([r.normal-normalR,normalR],1)]],
      warn:s.goal>r.high+1e-8,note:(s.hard?'1 · 先尽量到达目标，再选姿态。':'0 · 手部误差与姿态代价共同优化。')+
        '当前最远可到 '+fmt(r.high*100)+' cm。'+(s.goal>r.high+1e-8?'要求超出可行域，不能精确到达。':'目标在可行域内。')+
        '每只脚至少保留 5% 总重。播放时逐帧解静态问题，未计算惯性力。'};
  }
};
export function mechanicsLab(area,key){
  lab(area,key,{'motor-sizing':motor,dynamics,balance,wbc:wholeBody}[key]);
}

export function inertiaLab(area){
  const panel=div('mx-lab'),actions=div('mx-actions'),inputs=div('mx-fields'),results=div('mx-stats');
  const note=div('mx-note');
  note.setAttribute('role','status');
  const fields=[
    ['减速比 n',24,0.01,1e4],
    ['转子惯量 / g·cm²',720,0,1e9],
    ['负载惯量 / kg·m²',.05,0,1e6]
  ].map(([name,value,min,max])=>{
    const label=element('label',name,'mx-field'),input=element('input');
    Object.assign(input,{type:'number',value,min,max,step:'any'});
    input.dataset.studyNumber='';
    input.setAttribute('aria-label',name);
    input.oninput=compute;label.append(input);inputs.append(label);return input;
  });
  const numbers=['转子折到关节端','负载折到电机端','关节端总惯量','电机端总惯量'].map(title=>{
    const cell=element('div',title),n=element('b');
    cell.append(n);results.append(cell);return n;
  });
  const fromKnee=element('button','带入教学机器人左膝负载惯量');
  fromKnee.type='button';
  fromKnee.onclick=async()=>{
    fromKnee.disabled=true;
    try{
      const {J}=mechanicsRobot(await lessonModel());
      fields[2].value=Number(J.toPrecision(8));
      fields[2].dispatchEvent(new Event('input',{bubbles:true}));
    }catch{
      note.dataset.level='warn';note.textContent='未能读取教学机器人模型，可重试或手动输入。';
    }finally{fromKnee.disabled=false;}
  };
  actions.append(fromKnee);
  for(const ratio of [6,24,51]){
    const pick=element('button',ratio+' ∶ 1');
    pick.type='button';pick.onclick=()=>{fields[0].value=ratio;fields[0].dispatchEvent(new Event('input',{bubbles:true}));};actions.append(pick);
  }
  function compute(){
    const invalid=fields.find(input=>!Number.isFinite(input.valueAsNumber)||!input.validity.valid);
    if(invalid){
      numbers.forEach(n=>n.textContent='—');
      note.textContent=invalid.getAttribute('aria-label')+' 可填范围为 '+invalid.min+' 到 '+invalid.max+'。';
      note.dataset.level='warn';return;
    }
    const [ratio,motor,load]=fields.map(input=>input.valueAsNumber);
    const m=reflectInertia(ratio,motor*1e-7,load);
    const pretty=x=>Number(x.toPrecision(6)).toString();
    [m.rotorAtJoint,m.loadAtMotor,m.jointTotal,m.motorTotal].forEach((x,i)=>numbers[i].textContent=pretty(x));
    note.dataset.level='ok';
    note.textContent='转子惯量换成 SI 单位为 '+pretty(motor*1e-7)+' kg·m²。以关节转速 1 rad/s 验算，关节侧总动能为 '+pretty(.5*m.jointTotal)+' J。电机侧转速为 '+ratio+' rad/s，用电机端总惯量乘转速平方再除以 2，得到 '+pretty(.5*m.motorTotal*ratio**2)+' J。';
  }
  panel.append(actions,inputs,element('small','下列四项均以 kg·m² 表示。前两项只含折到另一侧的惯量，后两项加上了本侧的惯量。'),results,note);
  compute();area.append(panel);
}
