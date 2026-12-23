import {table,cards,listing} from './gait.js?v=edit1';
import {selfTest} from './response-labs.js?v=edit1';
import {velocity,positionError,ukfSeries,twist,stride,b93Stride,timing,encoderSample,identify,training,imagine} from './advanced-math.js?v=6';
import {bindB93} from './b93-lesson.js';

const tex=String.raw;
const blue='var(--ad-b)',green='var(--ad-g)',orange='var(--ad-o)',ink='var(--ad-i)',grid='var(--ad-line)';
const rgb=[blue,orange,green,ink];
const F=(x,d=3)=>x==null?'无样本':Math.abs(x)>1e4?x.toExponential(2):String(+x.toFixed(d)).replace('-','−');
function el(tag,value,cls){
  const n=document.createElement(tag);
  if(value!==undefined)n.textContent=value;
  if(cls)n.className=cls;
  return n;
}
function button(title,fn){
  const b=el('button',title);b.type='button';b.onclick=fn;return b;
}
function svg(parent,tag,attrs,word){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(word!==undefined)n.textContent=word;
  parent.append(n);return n;
}
function painter(n){
  return {
    line(x,y,x2,y2,color=grid,width=1,dash='none'){
      svg(n,'line',{x1:x,y1:y,x2,y2,stroke:color,'stroke-width':width,'stroke-linecap':'round','stroke-dasharray':dash});
    },
    dot(x,y,fill,r=4){svg(n,'circle',{cx:x,cy:y,r,fill});},
    label(x,y,t,fill=ink,anchor='middle',size=14){svg(n,'text',{x,y,fill,'font-size':size,'text-anchor':anchor},t);},
    rect(x,y,width,height,fill,rx=4){svg(n,'rect',{x,y,width,height,fill,rx});}
  };
}
function plot(n){
  const bg=svg(n,'g',{}),cursor=svg(n,'g',{});
  let X,Y,series;
  function build(rows,lines,axis){
    bg.replaceChildren();series=lines;
    const {label,line}=painter(bg);
    const a=rows.flatMap(r=>lines.map(([k])=>r[k])).filter(Number.isFinite);
    const lo=Math.min(0,...a),hi=Math.max(0,...a);
    const range=Math.max(.000001,hi-lo);
    X=i=>76+400*i/(rows.length-1);Y=v=>145-122*(v-lo)/range;
    for(let j=0;j<4;j++){
      const v=lo+j*range/3;
      line(76,Y(v),476,Y(v));
      label(67,Y(v)+4,F(v,range<.01?5:range<1?3:2),ink,'end',13);
    }
    if(lo<0)line(76,Y(0),476,Y(0),ink,1,'3 4');
    lines.forEach(([key],k)=>{
      let d='',on=false;
      rows.forEach((r,i)=>{
        if(r[key]==null){on=false;return;}
        d+=(on?'L':'M')+X(i).toFixed(2)+' '+Y(r[key]).toFixed(2);on=true;
      });
      svg(bg,'path',{d,stroke:rgb[k],fill:'none','stroke-width':k===0?3.6:2.4,
        'stroke-dasharray':k===1?'6 4':'none','stroke-linejoin':'round'});
    });
    label(76,168,F(rows[0].t),ink,'start');
    label(276,168,axis);
    label(476,168,F(rows.at(-1).t),ink,'end');
  }
  function move(r,i){
    cursor.replaceChildren();const {line,dot}=painter(cursor);
    line(X(i),13,X(i),149,ink,1.4,'3 3');
    series.forEach(([k],j)=>{if(r[k]!=null)dot(X(i),Y(r[k]),rgb[j],4);});
  }
  return {build,move};
}

function slider(group,title,min,max,step,change){
  const label=el('label',undefined,'ad-control'),out=el('output'),bar=el('input');
  Object.assign(bar,{type:'range',min,max,step});
  bar.setAttribute('aria-label',title);
  label.append(el('span',title),out,bar);group.append(label);
  bar.oninput=()=>change(bar.valueAsNumber);
  return (x,text=F(x))=>{bar.value=x;out.value=text;};
}

// The plot, frame slider and pose selector all read the same sample.
function posePanel(root,{modes,frame,prepare,...view}){
  const bar=el('div',undefined,'ad-bar');
  bar.append(el('strong','三维对照'));
  root.append(bar);
  let mode=0,model,source,frames,last;
  const choices=modes.map((title,k)=>button(title,()=>select(k)));
  bar.append(...choices);
  const draw=bindB93(root,{...view,setup(value){model=value;display();}});
  function select(k){
    mode=k;
    choices.forEach((b,k)=>{
      b.classList.toggle('ad-go',k===mode);
      b.setAttribute('aria-pressed',String(k===mode));
    });
    display();
  }
  select(0);
  function display(){
    if(!last)return;
    const {rows,i}=last;
    if(prepare&&!model)return;
    if(prepare&&source!==rows){frames=prepare(model,rows);source=rows;}
    const pose=frame(rows[i],mode,frames||rows,i);
    draw({...pose,detail:modes[mode]+' · '+pose.detail});
  }
  return (rows,i)=>{last={rows,i};display();};
}

function lab(area,spec){
  const root=el('div',undefined,'ad-lab'),nav=el('div',undefined,'ad-bar');
  if(spec.model===training||spec.model===imagine)root.classList.add('ad-network');
  const controls=el('div',undefined,'ad-group'),metrics=el('div',undefined,'ad-results');
  const message=el('div',undefined,'ad-explain');
  let rows,i=0,raf=null,last,p={};
  const play=button('播放',toggle);
  play.className='ad-go';
  nav.append(play,button('单步',()=>{stop();set((i+(spec.reverse?-1:1)+rows.length)%rows.length);}),
    button('复位',()=>reload({})));
  for(const [name,preset] of spec.presets)nav.append(button(name,()=>reload(preset)));
  root.append(el('strong',spec.title),nav);
  const panels=el('div',undefined,'ad-panels');
  const left=el('div',undefined,'ad-view'),right=el('div',undefined,'ad-view');
  const scene=svg(left,'svg',{viewBox:'0 0 500 198',role:'img','aria-label':spec.title});
  const chart=svg(right,'svg',{viewBox:'0 0 500 179',role:'img','aria-label':spec.y});
  const trace=plot(chart),labels=el('div',undefined,'ad-legend');
  spec.lines.forEach(([,name],j)=>{const item=el('span',name);item.style.color=rgb[j];labels.append(item);});
  right.prepend(el('strong',spec.y));right.append(labels);
  panels.append(left,right);
  root.append(panels);
  const pose=spec.preview&&posePanel(root,spec.preview);
  const timeline=slider(root,spec.x,0,1000,1,value=>{stop();set(Math.round(value*(rows.length-1)/1000));});
  root.append(metrics,message,controls,el('small','教学数据 · 调参后重新计算整段，曲线竖线标出当前帧。'));
  area.append(root);
  const knobs=spec.inputs.map(([key,title,min,max,step])=>slider(controls,title,min,max,step,x=>{
    const fraction=i/(rows.length-1);stop();p[key]=x;update(fraction);
  }));
  function stop(){
    if(raf!=null)cancelAnimationFrame(raf);
    raf=null;play.textContent='播放';
  }
  function toggle(){
    if(raf!=null){stop();return;}
    if(spec.reverse?i===0:i===rows.length-1)set(spec.reverse?rows.length-1:0);
    play.textContent='暂停';last=performance.now();
    function loop(now){
      const step=9000/(rows.length-1),count=Math.floor((now-last)/step);
      if(count>0){
        last+=count*step;
        set(i+(spec.reverse?-count:count));
        if(spec.reverse?i===0:i===rows.length-1){stop();return;}
      }
      raf=requestAnimationFrame(loop);
    }
    raf=requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  function set(next){
    i=Math.min(rows.length-1,Math.max(0,next));
    const r=rows[i];
    timeline(i*1000/(rows.length-1),spec.time?spec.time(r):F(r.t));
    trace.move(r,i);scene.replaceChildren();spec.paint(painter(scene),r,p,rows);
    pose?.(rows,i);
    const [a,b,c,d,note]=spec.data(r,p,rows);
    metrics.replaceChildren(...[a,b,c,d].map(([k,v])=>{
      const cell=el('div');cell.append(el('small',k),el('b',v));return cell;
    }));
    message.textContent=note;
  }
  function update(fraction){
    rows=spec.model(p);
    spec.inputs.forEach(([k],n)=>knobs[n](p[k]));
    trace.build(rows,spec.lines,spec.x);set(Math.round(fraction*(rows.length-1)));
  }
  function reload(preset){
    stop();
    p=Object.fromEntries(spec.inputs.map(([k,,,,,v])=>[k,v]));
    Object.assign(p,preset);update(spec.start);
  }
  reload({});
}

const estimate={
  title:'支撑脚滑动对速度估计的影响',model:velocity,start:.565,
  x:'时间 / s',y:'基座前向速度 · m/s',
  inputs:[['bias','加速度偏置 / m·s⁻²',-.18,.18,.01,.08],['noise','假设的测量标准差 / m·s⁻¹',.01,.25,.01,.04],
    ['slip','足端前滑速度 / m·s⁻¹',0,.5,.01,.3],['guard','已知打滑时跳过更新 · 0 关 1 开',0,1,1,0]],
  presets:[['无滑移',{slip:0}],['跳过打滑帧',{guard:1}]],
  lines:[['truth','真实速度'],['imu','仅积分'],['hat','滤波后']],
  preview:{
    title:'速度误差累积形成的位置偏差',camera:'left',
    note:'把真实轨迹放在原点，用梯形法积分最近 0.5 s 的速度误差。正值表示估计位置超前。实验只给出前向速度，关节保持零位。',
    modes:['滤波后','仅积分','真实轨迹'],
    frame(r,mode,rows,i){
      const key=['hat','imu','truth'][mode],x=positionError(rows,i,key);
      return {move:[x,0,0],detail:'速度差 '+F(r[key]-r.truth)+' m/s，前向位置差 '+F(x*1000,1)+' mm'};
    }
  },
  paint({label,line,rect,dot},r){
    label(20,22,'标尺跟踪三种速度',ink,'start');
    const x=v=>197+181*v;
    line(x(0),35,x(0),161,grid,1.5);
    [[r.truth,'真实'],[r.imu,'积分'],[r.hat,'融合']].forEach(([v,name],j)=>{
      const y=56+j*42;label(34,y+5,name,rgb[j]);
      rect(Math.min(x(v),x(0)),y-6,Math.abs(x(v)-x(0)),12,rgb[j]);dot(x(v),y,rgb[j],7);
    });
    label(250,185,r.slide?'足端前滑':r.on?'稳定支撑':'摆动阶段',r.slide?orange:green);
  },
  data:r=>[['积分速度',F(r.imu)],['KF 速度',F(r.hat)],['增益 K',F(r.gain)],['误差 / m·s⁻¹',F(r.hat-r.truth)],
    !r.on?'摆动脚不提供静止约束，协方差随预测增长。':!r.used?'已用理想滑移标签拒绝观测。此时仍会积累偏置。':r.slide?'足向前滑，静止假设使估计的基座速度偏小。':'接触更新把速度拉向由腿部运动学推得的观测。']
};
const fusion={
  title:'用三个 σ 点估计扭矩',model:ukfSeries,start:.5,
  x:'测量轨迹进度',y:'单关节扭矩 · N·m',
  inputs:[['prior','先验均值 / N·m',0,9,.1,4],['sigma','先验标准差 / N·m',.2,4,.1,2],
    ['noise','测量标准差 / mrad',.2,12,.2,2]],
  presets:[['宽先验',{sigma:3.8}],['低置信观测',{noise:12}]],
  lines:[['trueTorque','参考真值'],['ekf','EKF'],['post','UKF']],
  preview:{
    title:'把力矩估计换回扭转角',joint:'left_shoulder_pitch',camera:'left',focus:[0,.15,1.09],distance:1.85,
    note:'假设折算到输出侧的电机角固定为零，左肩俯仰角取 h(τ) ÷ 1000 rad。切换两种后验均值与观测对照。柔度曲线只用于这道算例。',
    modes:['UKF 后验','EKF 后验','观测角'],
    frame(r,mode){
      const q=[twist(r.post),twist(r.ekf),r.obs][mode];
      return {angles:{left_shoulder_pitch:q/1000},detail:F(q)+' mrad，偏离观测 '+F(q-r.obs)+' mrad'};
    }
  },
  paint({label,line,dot},r){
    const X=x=>130+x*20,Y=y=>155-y*1.3;
    line(14,155,480,155);line(130,14,130,183);
    label(20,20,'扭转角 / mrad',ink,'start');label(480,186,'力矩 / N·m',ink,'end');
    const f=x=>Y(2*x+.02*x**3);
    for(let i=-56;i<163;i++)line(X(i/10),f(i/10),X((i+1)/10),f((i+1)/10),blue,2);
    line(15,Y(r.obs),480,Y(r.obs),orange,1.5,'4 3');
    line(20,Y(r.mean),480,Y(r.mean),green,1.5);
    r.x.forEach((u,j)=>dot(X(u),Y(r.y[j]),blue,j===1?7:4));
    dot(X(r.post),Y(r.obs),orange,5);
    label(476,25,'蓝点为 σ 点',blue,'end');
  },
  data:r=>[['预测角 / mrad',F(r.mean)],['观测角 / mrad',F(r.obs)],['增益 / N·m·mrad⁻¹',F(r.gain)],['后验 / N·m',F(r.post)],
    '三点预测角为 '+r.y.map(v=>F(v,2)).join('、')+' mrad。绿线是加权均值，橙线是观测。后验标准差 '+F(r.sd)+' N·m。']
};
export function ukfLab(area,preview=true){
  area.append(el('p','用电流给出力矩先验，假设还有两侧编码器经减速比折算后的扭转角观测。这里设非线性柔度 h(τ) = 2τ + 0.02τ³，输入为 N·m，输出为 mrad。每帧沿用同一先验，独立比较一次更新。观测取无噪参考值，滑块调节滤波器假定的噪声。这是演示 UKF 的单轴算例，原文的多传感器模型另含动力学和接触。'));
  lab(area,preview?fusion:{...fusion,preview:null});
  area.append(el('p','在均值 μ 两侧各取距离 √3σ 的点。三点权重依次为 1/6、2/3、1/6。将三点送进 h 后再取加权平均，得预测角。角度方差加测量噪声方差得到 S。力矩与角度的互协方差除以 S，得到增益 K。后验均值等于 μ 加上 K 乘角度残差。非线性强、先验偏差大时两种近似都可能不准。'));
}

const mapping={
  title:'同一步动作，换一副腿长',model:stride,start:.32,x:'时间 / s',y:'累计支撑滑移与当前目标超距 · mm',
  inputs:[['length','机器人腿长比',.6,1.1,.01,.8],['scale','相对脚点缩放',.5,1.45,.01,1],
    ['lock','支撑锚点权重',0,1,.05,0]],
  presets:[['匹配比例',{scale:.8}],['接触锁定',{lock:1}],['目标过远',{length:.6,scale:1.45}]],
  lines:[['total','累计滑移'],['miss','支撑超距']],
  preview:{
    title:'教学机器人的支撑踝位移与基座补偿',joint:'left_ankle_pitch',
    note:'两侧髋、膝、踝取平面逆解，右髋俯仰反号。教学机器人保持原尺寸，按限位后的关节角复算支撑踝轴心的前后移动量。第二种方式平移基座抵消这段移动。最低足部碰撞点贴地，未约束足底姿态或接触力。',
    modes:['沿用髋轨迹','锁定支撑踝前后位置'],prepare:b93Stride,
    frame(r,mode,frames,i){
      const {angles,joint,x,z,travel,correctedTravel,correction}=frames[i];
      const offset=mode?correction-frames.at(-1).correction/2:0;
      return {angles,joint,move:[x+offset,0,z],detail:(r.id?'右':'左')+'脚支撑 · 平面脚点累计滑移 '+F(r.total,1)+
        ' mm，教学机器人支撑踝累计移动 '+F((mode?correctedTravel:travel)*1000,1)+' mm'+
        (mode?'，基座前向补偿量 '+F(correction*1000,1)+' mm':'')};
    }
  },
  paint({label,line,dot,rect},r){
    for(const [name,cx,robot] of [['人体',126,false],['机器人',374,true]]){
      const x0=r.legs[0][robot?'robot':'human'].hip[0];
      const xy=([x,y])=>[cx+148*(x-x0),170-y*148];
      label(cx,17,name);line(cx-107,171,cx+107,171,grid,2);
      for(let x=-4;x<8;x++){
        const xx=xy([x*.16,0])[0];if(Math.abs(xx-cx)<106)line(xx,174,xx-6,181);
      }
      for(const leg of r.legs){
        const body=leg[robot?'robot':'human'],h=xy(body.hip),k=xy(body.knee),f=xy(body.foot);
        const color=leg.on?blue:green,width=robot?10:7;
        line(...h,...k,color,width);line(...k,...f,color,width);
        dot(...k,ink,5);dot(...f,color,4);line(...f,f[0]+13,f[1],color,5);
        if(robot){const target=xy(leg.target);dot(...target,orange,3);}
        dot(...h,ink,7);
      }
      rect(cx-13,xy([0,r.legs[0][robot?'robot':'human'].hip[1]])[1]-17,26,16,ink);
    }
  },
  data:r=>[['支撑脚',r.id===0?'左':'右'],['人膝角',F(r.legs[r.id].human.k*180/Math.PI,1)+'°'],
    ['机器人膝角',F(r.legs[r.id].robot.k*180/Math.PI,1)+'°'],['滑移累计',F(r.total,1)+' mm'],
    '蓝色为支撑，绿色为摆动。视图跟随髋部，地面刻线固定在世界系。橙点为目标。'+(r.miss>1e-6?'腿已伸直，目标仍超出 '+F(r.miss,1)+' mm。':'当前支撑点几何可达。')]
};


const transport={
  model:timing,title:'相同采样周期下的反馈到达时刻',x:'读取时刻 / ms',start:33/59,y:'读到的最新反馈年龄 · ms',
  inputs:[['can','CAN-FD 服务时间 / ms',.1,1.25,.05,.72],['ec','EtherCAT 服务时间 / ms',.1,1.25,.05,.25],
    ['spike','周期性额外阻塞 / ms',0,2,.05,.36],['drop','丢弃第 33 号样本 · 0 否 1 是',0,1,1,1]],
  presets:[['无干扰',{drop:0,spike:0}],['排队拥塞',{can:1.1,drop:0}],['交换耗时',{can:.25,ec:.72}]],
  lines:[['can','CAN-FD'],['ec','EtherCAT']],
  preview:{
    title:'反馈滞后一拍时的膝角误差',joint:'left_knee_pitch',camera:'left',focus:[-.08,.1,.42],distance:1.92,
    note:'给两条链路同一个测试信号。左膝从零位以 5 rad/s 匀速屈曲，每 1 ms 增加 5 mrad。按实际送达的样本号显示角度，反馈年龄乘角速度就是落后的角度。',
    modes:['CAN-FD 反馈','EtherCAT 反馈','读取时刻参考角'],
    frame(r,mode){
      const sample=encoderSample(r,['A','B',null][mode]);
      const {angle,error}=sample||encoderSample(r,null);
      return {angles:{left_knee_pitch:angle},detail:sample?F(angle,4)+' rad，落后 '+F(error*1000,1)+' mrad':'尚无反馈，暂显示读取时刻的参考角'};
    }
  },
  paint({line,rect,label},r,p,rows){
    const x=t=>115+66*(t-r.t+3),cut=x(r.t);
    for(let i=r.A.i-2;i<=r.A.i+2;i++){
      const q=x(i);
      line(q,23,q,172);label(q,190,i+' ms');
    }
    for(const [key,k,name] of [['A',0,'CAN-FD'],['B',1,'EtherCAT']]){
      const y=48+71*k;
      label(9,y+10,name,rgb[k],'start');
      for(const sample of rows){
        const f=sample[key],l=Math.max(105,x(f.start)),h=Math.min(488,x(f.end));
        if(h<=l)continue;
        rect(l,y,h-l,18,f.lost?orange:rgb[k?2:0],2);
        if(h-l>20)label((l+h)/2,y-5,'#'+f.i,ink,'middle',12);
        if(f.lost)line(l,y+22,h,y-3,ink,2);
      }
      label(9,y+30,'读到 '+(r[key].latest<0?'—':'#'+r[key].latest),ink,'start',13);
    }
    line(cut,21,cut,163,ink,2,'4 3');label(cut,16,'控制读取');
  },
  data:(r,p,rows)=>[['CAN 年龄',F(r.can)],['EC 年龄',F(r.ec)],
    ['CAN 未赶上',rows.filter(x=>x.A.latest!==x.A.i).length+' / 60'],['EC 未赶上',rows.filter(x=>x.B.latest!==x.B.i).length+' / 60'],
    '横条代表一次端到端服务，编号从 0 开始。划掉的包消耗时间但不交付。最新反馈缺失时曲线留空。'+(p.can>1||p.ec>1?'服务时间超过周期，队列持续增长。':'短时阻塞也可能让读取错过一拍。')]
};
const fitting={
  model:identify,title:'先校准转矩常数，再从动态电流里拆出摩擦与惯量',x:'时间 / s',y:'关节侧力矩 · N·m',start:.23,
  inputs:[['kt','真实 Kt / N·m·A⁻¹',.08,.32,.01,.2],['friction','库仑摩擦 / N·m',.05,.8,.05,.3],
    ['noise','干扰幅度 / N·m',0,.3,.01,.05],['gap','总齿隙 / mrad',0,80,1,35]],
  presets:[['理想测量',{noise:0,gap:0}],['放大噪声',{noise:.25}],['明显回差',{gap:80}]],
  lines:[['u','电流折算'],['fit','拟合'],['truth','真值']],
  preview:{
    title:'换向后输出轴的空行程',joint:'left_shoulder_pitch',camera:'left',focus:[0,.15,1.09],distance:1.85,
    note:'将回差实验的单轴角度映射到左肩俯仰。切到输入端，比较同一帧的手臂方向。齿隙来自滑块，力矩回归独立计算。',
    modes:['回差输出','折算输入'],
    frame(r,mode){
      const q=mode?r.theta:r.follower;
      return {angles:{left_shoulder_pitch:q},detail:F(q,4)+' rad，输入减输出 '+F((r.theta-r.follower)*1000,2)+' mrad'};
    }
  },
  paint({line,label,dot},r,p,rows){
    const x=t=>44+410*t/2,y=q=>101-200*q;
    label(20,21,'回差对照 · rad',ink,'start');
    label(471,21,'蓝色为输入，橙色为输出',ink,'end');
    line(44,101,454,101);line(44,36,44,170);
    for(const q of [-.25,0,.25])label(40,y(q)+4,F(q),ink,'end',12);
    for(const [key,color] of [['theta',blue],['follower',orange]]){
      for(let i=1;i<rows.length;i+=2){
        const s=rows[i-1],u=rows[i+1];
        line(x(s.t),y(s[key]),x(u.t),y(u[key]),color,2);
      }
      dot(x(r.t),y(r[key]),color,5);
    }
    label(249,188,'t = '+F(r.t)+' s　差值 '+F((r.theta-r.follower)*1000,2)+' mrad');
  },
  data:r=>[['拟合 Kt',F(r.K,4)],['库仑项 / N·m',F(r.coeff[0])],['黏性项 / N·m·s·rad⁻¹',F(r.coeff[1])],['惯量 / kg·m²',F(r.coeff[2],4)],
    '留出段 RMSE '+F(r.rmse,4)+' N·m。当前电流 '+F(r.amp)+' A。'+(Math.abs(r.v)<=.1?'近零速样本不参与回归。':'')+'角度回差独立演示，不进入力矩回归。']
};
const learn={
  model:training,title:'一次 PPO 更新中各样本的贡献',x:'参数插值进度',start:.6,y:'同一批六个样本上的指标',
  inputs:[['shift','均值最终偏移',-.7,.7,.01,.32],['std','最终标准差',.15,1,.01,.36],
    ['clipSize','裁剪半宽 ε',.05,.4,.01,.2],['valueError','价值预测最终增量',-1,1,.05,.25]],
  presets:[['策略不动',{shift:0,std:.5}],['大步偏移',{shift:.63,std:.29}],['方差缩小',{shift:0,std:.15}]],
  lines:[['kl','KL'],['entropy','微分熵'],['loss','价值 MSE'],['surrogate','策略目标']],
  paint({line,rect,label,dot},r,p){
    const z=v=>153+125*Math.log(Math.max(.2,Math.min(4,v)));
    const l=z(1-p.clipSize),h=z(1+p.clipSize);
    rect(l,23,h-l,146,'var(--ad-soft)');
    line(z(1),22,z(1),170,ink,1,'3 3');
    label(12,15,'优势',ink,'start');label(z(1),15,'概率比 1');label(487,15,'比值 / 当前分支',ink,'end');
    r.r.forEach((v,i)=>{
      const y=34+i*24,block=(v>1+p.clipSize+1e-12&&r.A[i]>0)||(v<1-p.clipSize-1e-12&&r.A[i]<0);
      label(11,y+4,F(r.A[i],2),ink,'start');
      line(76,y,335,y,grid);
      dot(Math.max(76,z(v)),y,block?orange:blue,5);
      label(487,y+4,(v<.001?'<0.001':F(v,3))+(block?' · 裁剪':' · 原值'),block?orange:ink,'end');
    });
    label(250,189,'对数刻度 · 点超出显示范围时停在边界');
  },
  data:r=>[['KL 旧→新',F(r.kl)],['微分熵',F(r.entropy)],['比值越界',r.out+' / 6'],['裁剪分支',r.blocked+' / 6'],
    '底色标出概率比区间。标为「裁剪」的样本在该处对概率比的梯度为零。价值 MSE 为 '+F(r.loss)+'，策略目标为 '+F(r.surrogate)+'。']
};
const roll={
  model:imagine,title:'预测轨迹上的梯度回传',x:'展开步 k',start:1,reverse:true,
  y:'同一控制律下的状态误差',
  inputs:[['horizon','展开步数 H',2,24,1,10],['k','反馈系数 K',-.25,2,.05,1.1],['a','模型保留系数 a',.7,1.12,.01,.98]],
  presets:[['模型吻合',{a:.92}],['长时偏差',{horizon:20,k:.4,a:1.05}],['误差放大',{k:-.2,a:1.06}]],
  lines:[['truth','参考系统'],['x','预测模型']],
  preview:{
    title:'把一步预测误差放回关节角',joint:'left_knee_pitch',camera:'left',focus:[-.12,.1,.42],distance:2.16,
    note:'举例令左膝目标角为零，初始偏差为 0.1 rad，于是 q = 0.1x rad。反向播放只回看各步姿态。线性递推未建模教学机器人动力学和止挡，图中误差与梯度仍按原式计算。',
    modes:['预测模型','参考系统'],
    frame(r,mode){
      const q=.1*(mode?r.truth:r.x);
      return {angles:{left_knee_pitch:q},detail:'第 '+r.t+' 步，左膝 '+F(q,5)+' rad，预测减参考 '+F((r.x-r.truth)*100,3)+' mrad'};
    }
  },
  paint({label,line,rect},r,p,rows){
    const i=Math.max(0,Math.min(rows.length-3,r.t-1));
    label(250,22,'状态向前预测，伴随量向后传递');
    for(let j=0;j<3;j++){
      const q=rows[i+j],x=85+165*j;
      rect(x-62,54,124,78,q.t===r.t?'var(--ad-soft)':'var(--ad-bg)',9);
      label(x,75,'k = '+q.t,ink);
      label(x,98,'x  '+F(q.x),blue);
      label(x,121,'λ  '+(q.t>=r.t?F(q.adj):'待算'),orange);
      if(j!==2){
        line(x+64,83,x+101,83,blue,2);label(x+97,88,'›',blue);
        line(x+64,114,x+101,114,orange,2);label(x+69,119,'‹',orange);
      }
    }
    label(250,167,'此步对 dL/dK 的贡献　'+F(r.part,5),orange);
  },
  data:(r,p,rows)=>[['当前伴随 λ',F(r.adj,4)],['已累加梯度',F(r.grad,4)],['总损失',F(rows[0].loss,4)],['末步绝对偏差',F(Math.abs(rows.at(-1).x-rows.at(-1).truth),4)],
    '点播放，从末帧倒推到第 0 步。'+(r.t?'此时梯度只含已回传的部分。':'已回传全部转移，检查总梯度 '+F(r.grad,5)+'。')+' 横坐标仍从左向右递增。']
};


const ref=(id)=>'https://arxiv.org/abs/'+id;
const courses={
  estimation({chapter,p,eq,grid,experiment,refs,quiz}){
    experiment('连续 35 个采样点打滑时的速度估计',estimate,
      '基座沿世界坐标系前向先加速再减速，周期 2 s，采样频率 100 Hz。IMU 读数已转换到世界坐标系，并扣除重力。第 2.26 秒的橙线显示累计偏差。选择「跳过打滑帧」，比较蓝线和绿线的差异，再调低测量标准差，检查估计误差。');
    p('无偏置时积分曲线与真值重合。默认偏置 +0.08 m/s² 持续 4 s，末端速度多出 0.32 m/s。前滑区间是 [2.10, 2.45) s。接触判据给出每秒前 0.65 s 为支撑。合成观测另加 0.015 sin(1.48k) m/s 的确定性扰动，滑块设置的是算法信任程度。');
    chapter('theory','利用足底静止约束估计基座速度');
    p('记 R 为机身到世界的旋转，r 为机身原点指向接触点的机身系向量，J 为它对腿关节的雅可比。对世界系足点位置求导，得到第一式。足点固定时左侧取零，移项得到第二式。');
    eq(tex`p_f=p+Rr(q),\qquad v_f=v+R\left(\omega\times r+J\dot q\right)`,
       tex`z_v=-R(\omega\times r+J\dot q)=v-v_f`);
    p('若脚以 0.30 m/s 向前滑，静止公式给出的速度就比真实基座速度小 0.30 m/s。把力传感器读到接触直接等同于无滑移，会把这个系统误差注入估计。');
    p('沿前向轴取标量状态 v。用加速度传播并加上过程噪声方差 Q。测量与预测分别带方差 Rᵥ 和 P⁻，假设误差独立。令校正量是残差的 K 倍，对融合方差求极小值就得到增益。');
    eq(tex`\hat v^-=\hat v+a\Delta t,\qquad P^-=P+Q,\qquad
      \min_K (1-K)^2P^-+K^2R_v`,
       tex`K=\frac{P^-}{P^-+R_v},\quad \hat v^+=\hat v^-+K(z_v-\hat v^-),\quad P^+=(1-K)P^-`);
    p('例中初始方差 0.04，每步 Q = 0.000004，单位均为 (m/s)²。无可用接触时令 K = 0。常值偏置没有作为独立状态估计，曲线会在摆动段反复偏离。若姿态估计和速度观测共用陀螺仪，还要考虑噪声相关性。');
    grid([['方法','信息传播方式','机器人应用'],
      ['KF','线性方程传播均值、协方差','上面的单轴速度实验'],
      ['EKF','在当前估计处取一阶雅可比','把足端几何和姿态写进非线性观测'],
      ['UKF','传播一组带权 σ 点，再计算矩','传感器特性有明显曲率'],
      ['InEKF','在李群上构造不变误差再线性化','把姿态、速度、位置和世界接触锚点放在一起']]);
    p('三维惯导传播可写成 Ṙ = R[ω−bɡ]×，v̇ = R(f−bₐ)+g。这里 f 是比力。把 R、v、p 和接触点组成扩展状态 X，可选右不变误差 η = X̂ X⁻¹。估计和真值一起右乘相同变换，η 保持不变。Hartley 等人的接触辅助滤波利用这类结构。只靠惯性与相对接触，在没有全球定位或外部航向参考时，不能恢复绝对世界位置与全局偏航。');
    const u=chapter('ukf','力矩估计中的非线性观测');
    ukfLab(u,false);
    eq(tex`\bar y=\sum_i w_i h(x_i),\quad
       S=\sum_iw_i(h(x_i)-\bar y)^2+\sigma_z^2,\quad
       K=\frac{\sum_iw_i(x_i-\mu)(h(x_i)-\bar y)}{S}`,
       tex`\hat\tau^+=\mu+K(z-\bar y),\qquad P^+=\sigma^2-KSK^\top`);
    p('例如 μ = 4、σ = 2 N·m，h(μ) = 9.28 mrad，三点加权却得到 10.24 mrad。差值来自三次项的 0.02 × 3μσ²。EKF 用局部切线，σ 点法在这个例子中保留了这一项。');
    chapter('practice','用步态日志检验滤波器');
    p('保留原始时间戳、左右触地标记、足点世界速度、创新和协方差。先标出脚跟着地、脚尖滚动、推离三个区间，再决定使用哪个接触点。实验的拒绝开关知道真实滑移时间，部署时要靠独立接触证据、创新统计和冗余传感器判断。');
    refs(['Hartley 等 · 接触辅助 InEKF',ref('1805.10410')],['Wan 与 van der Merwe · σ 点推导','https://groups.seas.harvard.edu/courses/cs281/papers/unscented.pdf'],
      ['无力矩传感器的 UKF 融合','read.html?paper=2402.18380'],['IMU 外参与坐标旋转','read.html?course=humanoid-imu#quaternion']);
    quiz(['测量方差减小，其他条件相同，K 怎么变？',['变大','变小','不变'],0,'K 的分母减小。观测有系统误差时反而可能更差。'],
      ['足点向前滑动 0.2 m/s，仍按足点静止估算基座速度。求估计值减真值的差。',['+0.2 m/s','−0.2 m/s','没有误差'],1,'静止公式遗漏了足点世界速度。']);
  },
  retarget({chapter,p,eq,grid,experiment,refs,quiz}){
    experiment('腿长缩短 20% 后的支撑脚滑移',mapping,
      '左图是合成的人体步态，右图是平面双连杆机器人。髋部轨迹按腿长比缩放，足端相对髋部的轨迹可单独缩放。将时间轴拖到末帧，比较「匹配比例」与「接触锁定」下的足端位移。');
    p('一个支撑段里髋前进 0.34 m。默认根轨迹缩放 0.8，脚点相对髋部的缩放仍为 1，世界系脚点就后退 0.34 × 0.2 = 0.068 m。两段累计 136 mm。计算时用上一帧的支撑脚量到当前帧，换脚不产生虚假的跨脚距离。');
    p('点「接触锁定」，再把时间拖到最后，平面脚点的累计滑移降到零。教学机器人的腿段长度和关节轴线与平面模型不同，照搬角度后，支撑踝仍会前后移动。再点「锁定支撑踝前后位置」，每一步都用基座平移抵消这个位移。这里只检查踝轴心的前向坐标，足底仍可能滚动或侧滑。');
    chapter('theory','从人体动作到关节空间');
    p('SMPL-X 用体型、姿态和表情等参数描述人体。重定向先通过人体模型得到目标骨架的世界位姿。保留每个关节的父子关系，分清局部旋转和全局旋转，还要记录根平移、帧率与坐标轴。');
    eq(tex`{}^WR_i={}^WR_{\mathrm{parent}}\,{}^{\mathrm{parent}}R_i,\qquad
      {}^Wp_i={}^Wp_{\mathrm{parent}}+{}^WR_{\mathrm{parent}}\,{}^{\mathrm{parent}}p_i`);
    p('假设坐标系方向已经统一，根参考为 P，脚点为 f。对相对向量乘 s，根轨迹乘 ρ。支撑时人体脚点速度为零，目标脚点的速度只剩两个倍率的差。');
    eq(tex`f^\star=\rho P+s(f-P),\qquad \dot f^\star=(\rho-s)\dot P+s\dot f`);
    p('图中横向使用这个关系，竖向分别缩放髋高与摆脚高度，让地面保持在零。锁定时用触地一刻的位置替换支撑期目标，摆动期平滑插值到下一次触地位置。滑块连续混合这两条轨迹。');
    p('实验用解析逆解。两段等长 L，髋到脚距离 d。余弦定理给出膝屈曲角 κ。腿伸直时 κ = 0。若 d 超过 2L，程序沿原方向伸直并显示剩余距离。');
    eq(tex`d^2=2L^2(1+\cos\kappa),\quad
       \kappa=2\arccos\left(\min\{1,d/(2L)\}\right)`,
       tex`\theta_{\rm thigh}=\operatorname{atan2}(\Delta x,-\Delta z)+\kappa/2`);
    p('全身 IK 需要同时照顾手、脚、躯干和根。令 eⱼ 为目标减当前，姿态项可用旋转对数表示。局部线性化后解带权最小二乘，姿态残差和雅可比必须在同一参考系。');
    eq(tex`\min_{\Delta q}\sum_j\|W_j(J_j\Delta q-e_j)\|^2+
       \lambda^2\|\Delta q\|^2\quad\text{受关节与步长边界约束}`);
    p('带权跟踪仍可能牺牲足点。必须固定时，检查约束相容性，将支撑任务写成等式，或显式记录松弛量。浮动基座有四元数时，用切空间增量积分。');
    chapter('practice','GMR 源码中的重定向流程');
    grid([['检查处','操作','要保存的证据'],
      ['人体输入','确认 SMPL-X 姿态展开方式、单位和根坐标','静止 T 姿、单腿抬起、原地转身'],
      ['scale_human_data','对照 human_root_name 和 human_scale_table','缩放前后髋、踝、腕中心的间距'],
      ['update_targets','验证位置、旋转偏移与地面处理','球头、鞋底与地面的高度差'],
      ['retarget','分别核对 ik_match_table1、2 是否启用和实际任务权重','对照两阶段末端误差与关节速度'],
      ['接触复核','按支撑段算切向距离，检查自碰、止挡和速度尖峰','保留修正前后两条时间序列']]);
    p('GMR 的两个任务集合可按配置顺序求解。后一次求解可能改变前一次结果，不能直接推出严格的优先级。动画没有载入 SMPL-X 资产或执行 GMR，接触锁定也是本页单独加入的对照。');
    refs(['SMPL-X · 官方模型','https://smpl-x.is.tue.mpg.de/'],['GMR · 映射和求解源码','https://github.com/YanjieZe/GMR/blob/25f56db79ac411258b377b6d4ccba0c8ff3372ac/general_motion_retargeting/motion_retarget.py'],
      ['并联机构工作区','read.html?course=parallel-ankle#workspace'],['全身控制','read.html?course=wbc#lab']);
    quiz(['ρ = 0.8，s = 1，支撑期根前移 0.5 m，目标脚点漂多少？',['前移 0.1 m','后退 0.1 m','静止'],1,'世界系位移是 (ρ−s) × 0.5 m。'],
      ['大腿和小腿各长 0.3 m，目标距髋 0.65 m，求最小位置误差。',['0','0.025 m','0.05 m'],2,'伸直时最大距离是 0.60 m。']);
  },
  realtime({chapter,p,eq,grid,experiment,refs,quiz}){
    experiment('1 kHz 控制循环中的反馈滞后',transport,
      '两条独立链路均在整数毫秒采样，采样后 0.05 ms 可发送，控制器在采样后 0.90 ms 读取。两条链路经历相同的阻塞和丢包。选择「交换耗时」，比较各自读到的反馈时间戳。');
    p('两条链路都用先入先出队列演示端到端时序。每 20 帧第 14 号相位遇到额外阻塞，编号从 0 起。服务时间是手填的合成总耗时，不是具体硬件测速。模型不模拟逐位仲裁、错误重发、帧内转发或分布式时钟。');
    chapter('theory','从采样到读取的四个时刻');
    p('第 k 帧的传感器采样时间记为 s，准备完成记为 r，上一个服务结束为 e。只有数据准备好且队列腾空才能开始。服务耗时为 C，控制读取时刻为 t。');
    eq(tex`b_k=\max(r_k,e_{k-1}),\quad e_k=b_k+C_k,\quad W_k=b_k-r_k`,
       tex`j=\max\{k:e_k\le t,\ k\text{ 已成功交付}\},\quad A(t)=t-s_j`);
    p('默认 0 号帧在 0.77 ms 完成，0.90 ms 读取时年龄为 0.90 ms。若它延后到 0.95 ms 才完成，第一个控制周期就没有历史样本。图里按“本周期样本未赶上”统计，原因可能是阻塞、排队，也可能是丢失。总数覆盖整段 60 个周期。');
    grid([['实际网络','应单独核对','日志建议'],
      ['CAN-FD','仲裁优先级、BRS、数据段速率、DLC 与填充、重发和接收队列','总线号、ID、序号、硬件与主机接收时间、错误帧'],
      ['EtherCAT','过程映像、主站调度、从站同步、工作计数器与分布式时钟偏差','周期起点、收发时间、WKC、同步误差、驱动状态'],
      ['主机任务','唤醒抖动、锁竞争、推理耗时、跨线程快照一致性','计划时刻、实际启动、完成、命令有效期与反馈年龄']]);
    p('CAN-FD 的标识符仲裁仍在仲裁速率下完成，开启 BRS 后数据阶段可用另一速率。EtherCAT 用一帧经过多个从站读写过程数据。WKC 与预期相符只能说明对应访问计数符合预期，无法替代应用层的新鲜度检查。');
    chapter('practice','对齐 50 Hz 策略和低层时钟');
    p('示例 50 Hz 每 20 ms 产生一次新目标。若 1 kHz 控制器保持目标，它仍可每 1 ms 读反馈重算控制量。200 Hz 物理仿真下对应 4 次物理更新。控制指令的保持时间、反馈年龄和执行器纯延迟应分别记录。');
    eq(tex`J_k=t^{\mathrm{wake}}_k-(t_0+kT),\qquad
       L_{\rm cmd}=t_{\rm apply}-t_{\rm sample}`);
    p('用单调时钟的绝对截止时刻减少相对睡眠积累的漂移。跨设备时间要先做时钟同步与偏差标定。没有驱动端生效时间时，只报告测到的链路区间。按工况列出中位数、P95、P99、最大值、连续缺帧长度和样本总数。');
    refs(['Linux · SocketCAN','https://www.kernel.org/doc/html/latest/networking/can.html'],['ETG · EtherCAT 原理','https://www.ethercat.org/en/technology.html'],
      ['Linux · 绝对时间睡眠','https://man7.org/linux/man-pages/man2/clock_nanosleep.2.html'],['CAN-FD 负载计算','read.html?course=toolkit#can'],['运行时与看门狗','read.html?course=real-runtime']);
    quiz(['进入当拍控制时，上一拍采样的反馈年龄是多少？',['0.9 ms','1.9 ms','1 ms'],1,'两次采样相隔 1 ms，再加本拍读取前的 0.9 ms。'],
      ['单通道处理一帧需 1.1 ms，每毫秒到达一帧。若不丢帧、不合并，判断队列的变化。',['只多等 0.1 ms','等待时间不断积累','时间同步后队列消失'],1,'平均服务能力低于到达率。']);
  },


  identification({chapter,p,eq,grid,experiment,refs,quiz}){
    experiment('从电流辨识惯量和摩擦',fitting,
      '实验用前一秒的数据辨识参数，用后一秒的数据检验预测。比较「理想测量」与含噪测量的结果。角度图显示换向回差，力矩图对照电流换算值与模型预测值。所有数据均为合成数据。');
    chapter('theory','力矩常数的独立标定');
    p('若用未标定电流同时拟合 Kt、惯量和摩擦，常会出现所有参数一起乘同一倍数仍成立的问题。先给电机轴一个独立已知的参考力矩 y，记录相同电流口径下的 i。对两者拟合直线。');
    eq(tex`y_j=K_t i_j+c+\epsilon_j,\quad
     \hat K_t=\frac{\sum(i_j-\bar i)(y_j-\bar y)}{\sum(i_j-\bar i)^2},\quad
     \hat c=\bar y-\hat K_t\bar i`);
    p('这里用 ±2、±5、±8 A 六点，对称电流让均值为零。参考力矩传感器有 +0.03 N·m 读数偏置，截距吸收了它。动态段只用斜率。实际标定要区分相电流、q 轴电流、峰值与有效值，还要确认电流传感器自身的零偏。');
    p('在输出轴写单轴平衡式，n = 6，忽略传动损失之外的附加负载，合并摩擦与反射惯量。重力与未知外载在本合成实验中取零。');
    eq(tex`u=n\hat K_t i,\quad
       u=F_c\operatorname{sgn}(\dot q)+B\dot q+J_{\rm eq}\ddot q+\epsilon`,
       tex`\phi_k=[\operatorname{sgn}(\dot q_k),\dot q_k,\ddot q_k],\quad
       \hat\theta=\arg\min_{\theta}\|\Phi\theta-u\|^2`);
    p('数据使用 q = 0.27 sin(2πt) rad，解析速度、加速度和 120 Hz 采样。剔除 |速度| ≤ 0.1 rad/s 的点。默认模型真值为 0.3 N·m、0.12 N·m·s/rad 和 0.046 kg·m²。前一秒求解，第二秒留作验证。两段激励相同，只考察同一工况下的误差。');
    p('回差图把输入折算到输出侧，假设空行程总宽为 δ。只要上一输出仍落在当前间隙内，输出就不动。超过边缘后由相应齿面带动。');
    eq(tex`y_k=\operatorname{clip}(y_{k-1},q_k-\delta/2,q_k+\delta/2)`);
    p('这个静态记忆模型没有描述弹性、冲击或摩擦。真实日志若只有单侧编码器和电流，观测到的换向滞后可能同时来自延迟、摩擦和变形。');
    chapter('practice','根据残差选择模型参数');
    grid([['现象','先排查','可尝试的独立验证'],
      ['库仑项和黏性项相互抵消','只用了一个速度幅值，回归列近似共线','比较正负多个速度，检查奇异值'],
      ['速度过零时有力矩尖峰','编码器差分噪声、时间戳错位、静摩擦','对照独立速度源和两侧角差'],
      ['换载荷后惯量变化异常','负载重力矩、转子惯量重复折算','核对输出轴和电机轴，换频率留出验证']]);
    p('实际数据建议直接对设计矩阵做 QR 或 SVD 最小二乘，查看秩和条件数。网页仅对固定激励的三列小系统解正规方程。若拟合残差随温度或运动方向系统变化，再评估分温区或不对称摩擦模型。');
    refs(['Modern Robotics · 传动与摩擦','https://modernrobotics.northwestern.edu/nu-gm-book-resource/8-9-actuation-gearing-and-friction/'],
      ['电机与关节参数辨识','read.html?course=actuator-sysid'],['BAM 换向回放','read.html?course=microduck-bam#replay'],['减速器选型','read.html?course=motor-sizing#lab']);
    quiz(['只有正反向等速数据，且速率恒定，能独立估计 F꜀ 和 B 吗？',['不能','能'],0,'这两列互为常数倍。'],
      ['总空行程 40 mrad。求换向时从一侧啮合到另一侧啮合的相对转角。',['20 mrad','40 mrad','80 mrad'],1,'左右各 20 mrad，合计 40 mrad。']);
  },
  'training-debug'({chapter,p,eq,grid,experiment,refs,quiz}){
    experiment('PPO 的裁剪条件与优势符号',learn,
      '固定旧策略和六条样本。时间轴控制新策略参数在旧值与设定值之间插值，不执行优化器更新。切换「大步偏移」和「方差缩小」，对照各行的概率比和优势符号，判断裁剪在哪些样本上生效。');
    chapter('theory','从采样奖励计算优势');
    p('用六步奖励 [0, −0.25, 0.05, 0.10, 0.25, 0.55] 与价值估计 [0.6, 0.5, 0.7, 0.5, 0.3, 0.2, 0]，取 γ = 0.99、λ = 0.95。最后一步真正终止，不自举。最后的优势就是 0.55 − 0.2 = 0.35。');
    eq(tex`\delta_t=r_t+\gamma(1-d_t)V_{t+1}-V_t,\qquad
       \hat A_t=\delta_t+\gamma\lambda(1-b_t)\hat A_{t+1}`);
    p('d 表示真正终止，b 表示递推边界。时间限制截断若可自举，应取复位前的最后观测估值，同时阻止递推串到新回合。本实验使用未标准化优势。');
    p('旧策略是均值 0、标准差 0.5 的一维高斯，固定动作 −0.9、−0.4、−0.15、0.2、0.45、0.85。用新旧策略在同一状态动作上的密度比，得到每个样本的代理目标。');
    eq(tex`r_i(\theta)=\exp(\log\pi_\theta(a_i|s_i)-\log\pi_{\rm old}(a_i|s_i))`,
      tex`L_i=\min\{r_i\hat A_i,\operatorname{clip}(r_i,1-\epsilon,1+\epsilon)\hat A_i\}`);
    p('优势为正且概率比超过上界，增加该动作概率不再增加目标。优势为负且概率比低于下界也一样。反方向越界时，仍然选原始分支。图中裁剪分支只统计严格截平的样本。共享参数还会收到其他样本或熵项的梯度。');
    eq(tex`D_{\rm KL}(\pi_0\|\pi_1)=\log\frac{\sigma_1}{\sigma_0}
       +\frac{\sigma_0^2+(\mu_0-\mu_1)^2}{2\sigma_1^2}-\frac12,\quad
       \mathcal H=\tfrac12\log(2\pi e\sigma_1^2)`);
    p('这里计算的是未压缩高斯的解析 KL 与微分熵。微分熵可以为负。独立多轴联合 KL 是各轴之和，比较日志必须先确认求和或平均的口径。价值目标固定为旧 V 加优势，每一步预测都加上同一个插值增量 ΔV，图中价值 MSE 因而是 mean((ΔV−Â)²)。');
    chapter('practice','训练回报骤降的排查顺序');
    grid([['同时出现的变化','可验证假设','下一次对照'],
      ['KL 跳升，越界比例也升','网络更新过大或旧策略统计错位','固定同一批数据，更新前先查 r 是否接近 1，再减小更新幅度'],
      ['熵骤降，低速转向消失','探索缩小或命令采样漏掉转向','按命令分桶查覆盖率、动作标准差、站立奖励门限'],
      ['价值损失升高，回报尺度改变','奖励归一化或截断处理变化','检查末帧估值、超时掩码和回报方差'],
      ['指标正常但部署跌倒','训练目标和执行环错位','离线比较每列观测、动作、解码和时间戳']]);
    refs(['PPO 原文',ref('1707.06347')],['GAE 原文',ref('1506.02438')],['比较两组更新曲线','read.html?course=toolkit#ppo'],['手算 PPO','read.html?paper=1707.06347']);
    quiz(['优势 −1，概率比 1.4，ε = 0.2。目标取哪个值？',['−1.2','−1.4','0'],1,'负优势下取两个负数中更小的 −1.4。'],
      ['均值平移但标准差固定，高斯熵怎么变？',['升高','不变','降低'],1,'未压缩高斯的熵只取决于标准差。']);
  },
  'world-model'({chapter,p,eq,grid,experiment,refs,quiz}){
    experiment('模型偏差对 20 步反向传播的影响',roll,
      '初始误差 x₀ = 1。比较「模型吻合」和「长时偏差」两种情况。向左的箭头表示从末帧回传的伴随量。两条轨迹使用相同的反馈系数，各自根据预测状态计算动作。');
    chapter('theory','Dreamer 在潜空间中预测轨迹');
    p('有观测时，循环状态空间模型 RSSM 让确定性记忆 h 汇总过去的状态和动作。先验 p 预测随机状态 z，后验 q 还会吸收当前观测 o。到了想象阶段，没有下一张真实图像，使用先验向前展开。');
    eq(tex`h_t=f(h_{t-1},z_{t-1},a_{t-1}),\qquad
       p(z_t|h_t),\qquad q(z_t|h_t,o_t)`);
    p('以 Dreamer 初代为例，表示学习利用观测、奖励预测和后验与先验的接近程度。策略在潜空间里产生动作，用预测回报与价值估计学习。不同版本的潜变量分布和策略梯度估计有差异。');
    grid([['方法','训练信号','源码核查重点'],
      ['PlaNet','从像素学习潜在动力学，在线做规划','候选动作序列在潜空间中的展开'],
      ['Dreamer 初代','通过潜空间想象学习行为和价值','想象起点、奖励头、价值自举和梯度路径'],
      ['SuperMimic','利用刚体仿真的状态转移学习共享动力学，短时展开后优化跟踪策略','策略中的参考动作输入、展开截断位置和原仿真器上的评估结果']]);
    p('下面只保留可微转移和反馈策略，剥掉神经网络与采样。参考系统的保留系数固定 0.92，模型用 a。误差与控制量均已无量纲化。');
    eq(tex`u_k=-Kx_k,\quad x_{k+1}=a x_k+0.25u_k=\rho x_k,\qquad
       L=\tfrac12\sum_{k=1}^H x_k^2`);
    p('λₖ 是剩余目标对当前状态的导数。末端只剩最后一个平方项。向前一帧回传时，加上当前损失的导数，再把未来导数乘闭环斜率 ρ。注意第 0 步没有直接损失项。');
    eq(tex`\lambda_H=x_H,\quad \lambda_k=\mathbf1_{k>0}x_k+\rho\lambda_{k+1},\qquad
       \frac{dL}{dK}=\sum_{k=0}^{H-1}(-0.25x_k)\lambda_{k+1}`);
    p('H = 2 时，L = (ρ² + ρ⁴)/2，所以 dL/dK = −0.25(ρ + 2ρ³)。把模型 a 调为 1、K 调为 1，ρ = 0.75，拖到第 0 步可核对 −0.3984375。');
    chapter('practice','分别验证梯度和预测精度');
    p('先用中心差分核对同一个模型的反传，再用留出的参考轨迹比较多步误差。小的单步误差可能在接触切换处积累。把站立、摆动、触地和饱和分开，检查相同动作开环回放，再用同一策略做闭环对照。');
    eq(tex`g_{\rm fd}=\frac{L(K+\epsilon)-L(K-\epsilon)}{2\epsilon},\quad
       \Delta x_H=(a-0.25K)^H-(0.92-0.25K)^H`);
    p('本例短时梯度可直接算出，不能据此推断真实机器人接触可导。模型对自己的梯度完全正确，也可能在训练分布外偏离参考系统。');
    refs(['PlaNet 与 RSSM',ref('1811.04551')],['Dreamer',ref('1912.01603')],['SuperMimic',ref('2610.28480')],['站内 SuperMimic 精读','read.html?paper=2610.28480']);
    quiz(['想象时没有下一帧观测，使用哪个分布？',['先验','含真实观测的后验'],0,'后验需要当前观测。'],
      ['梯度与有限差分吻合，能证明模型逼真吗？',['能','不能'],1,'两种导数都在同一个模型上计算。']);
  }
};

export function renderAdvanced(key,{section,link,el:node,meta}){
  let area;
  function chapter(id,title){
    area=section(id,title);area.classList.add('ad-chapter');return area;
  }
  const p=(...lines)=>area.append(...lines.map(t=>node('p',t)));
  const eq=(...lines)=>lines.forEach(t=>{
    const div=node('div',t,'math-display');div.dataset.tex=t;area.append(div);
  });
  meta.append(link('交互实验','#lab'),link('公式推导','#theory'),link('工程复核','#practice'),link('课后自测','#quiz'));
  if(key==='estimation')meta.append(link('力矩融合','#ukf'));
  courses[key]({chapter,p,eq,grid:rows=>table(area,rows),
    experiment:(title,spec,lead)=>{chapter('lab',title);p(lead);lab(area,spec);},
    refs:(...pairs)=>{listing(area,'Python · '+snippets[key][0],snippets[key][1]);cards(area,link,pairs);},
    quiz:(...questions)=>selfTest(chapter('quiz','课后自测'),questions)
  });
}


// Each example recomputes one quantity independently of the renderer.
const snippets={
  estimation:['UKF · 手算默认参数下 9 N·m 的观测更新',`from math import sqrt
mu, sd, noise = 4., 2., 2.
points = [mu-sqrt(3)*sd, mu, mu+sqrt(3)*sd]
weights = [1/6, 2/3, 1/6]
h = lambda u: 2*u + .02*u**3
m = sum(w*h(u) for w,u in zip(weights, points))
S = noise**2 + sum(w*(h(u)-m)**2 for w,u in zip(weights, points))
C = sum(w*(u-mu)*(h(u)-m) for w,u in zip(weights, points))
print(mu + (C/S)*(h(9)-m))  # 10.10967 N·m`],
  retarget:['两连杆 · 核对首帧支撑脚的膝角和滑移',`from math import acos, degrees, hypot
rho, scale = .8, 1.
distance = hypot(.17*scale, .785*rho)
L = .43*rho
knee = 2*acos(min(1, distance/(2*L)))
print(degrees(knee), "deg")
print(2*abs((rho-scale)*.34)*1000, "mm")  # 两段均可达，无锁定`],
  realtime:['读取控制帧 · 找到截至该时刻的最后一个有效样本',`end = 0.
latest = None
arrivals = []
for i in range(60):
    ready = i + .05 + (.36 if i % 20 == 14 else 0.)
    end = max(end, ready) + .72
    if i != 33:
        arrivals.append((end, i))
    while arrivals and arrivals[0][0] <= i+.9:
        _, latest = arrivals.pop(0)
    if latest != i:
        age = None if latest is None else i+.9-latest
        print(i, latest, age)`],
  identification:['NumPy · 复算无噪声下的三列回归',`import numpy as np
t = np.arange(120)/120
v = .27*2*np.pi*np.cos(2*np.pi*t)
a = -.27*(2*np.pi)**2*np.sin(2*np.pi*t)
M = np.column_stack((np.sign(v), v, a))[np.abs(v) > .1]
current = (M @ [.30,.12,.046]) / (6*.2)
theta, _, rank, s = np.linalg.lstsq(M, 6*.2*current, rcond=None)
assert rank == 3
print(theta, "condition", s[0]/s[-1])`],
  'training-debug':['GAE · 从最后一条奖励向前递推',`rewards = [0, -.25, .05, .1, .25, .55]
values = [.6, .5, .7, .5, .3, .2, 0]
a = 0.
for i in reversed(range(len(rewards))):
    delta = rewards[i] + .99*values[i+1] - values[i]
    a = delta + .99*.95*a
    print(i, round(a, 6))`],
  'world-model':['中心差分 · 与动画中第 0 步的梯度比较',`def loss(k, a=.98, horizon=10):
    x, total = 1., 0.
    for _ in range(horizon):
        x = a*x - .25*k*x
        total += .5*x*x
    return total

k, eps = 1.1, 1.e-6
print((loss(k+eps) - loss(k-eps))/(2*eps))`]
};
