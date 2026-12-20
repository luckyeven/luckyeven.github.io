import {gains,step} from './pd-math.js';
import {bindB93} from './b93-lesson.js';
import {mechanicsRobot} from './mechanics-b93.js';

// This is a separate single-axis experiment. The B93 URDF supplies rigid-link
// inertias, not a measured rotor armature or the controller's gains.
const Jdrive=.025, hz=10, zeta=2, rad=Math.PI/180, target=15*rad, end=2;
export function kneeExperiment(robot,payload=0){
  if(!Number.isFinite(payload)||payload<0)throw RangeError('踝心附载须为非负数');
  const {kp,kd}=gains(Jdrive,hz,zeta);
  const leg=robot.J;
  const total=Jdrive+robot.leg.solve({},[0,0],[0,0],payload).M[1][1];
  const omega=Math.sqrt(kp/total),ratio=kd/(2*Math.sqrt(kp*total));
  const peakTime=ratio<1?Math.PI/(omega*Math.sqrt(1-ratio*ratio)):null;
  return {kp,kd,leg,total,hz:omega/(2*Math.PI),ratio,peakTime,
    at:t=>[Jdrive,total].map(J=>step(J,kp,kd,target,t).q)};
}

function plot(host){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 340 145');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label','左膝角度随时间变化，虚线只算驱动，实线计入膝下负载');
  host.append(svg);
  function add(tag,attrs,text){
    const n=document.createElementNS(svg.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(text)n.textContent=text;
    svg.append(n);return n;
  }
  const x=t=>30+292*t/end,y=q=>119-4*q/rad;
  for(const angle of [0,15,25]){
    const h=y(angle*rad);
    add('line',{x1:30,x2:322,y1:h,y2:h,stroke:'var(--edge)'});
    add('text',{x:23,y:h+4,'text-anchor':'end'},angle+'°');
  }
  for(const t of [0,.5,1,1.5,2])add('text',{x:x(t),y:137,'text-anchor':'middle'},t+' s');
  const cursor=add('line',{y1:15,y2:119,stroke:'currentColor',opacity:.4});
  const traces=['drive','leg'].map(cls=>({
    line:add('path',{class:cls,fill:'none','stroke-width':2}),
    dot:add('circle',{class:cls,r:4})
  }));
  return {
    curves(exp){
      const d=['',''];
      for(let i=0;i<=500;i++){
        const t=end*i/500;
        exp.at(t).forEach((q,j)=>d[j]+=(i?'L':'M')+x(t).toFixed(2)+' '+y(q).toFixed(2));
      }
      traces.forEach(({line},j)=>line.setAttribute('d',d[j]));
    },
    markers(t,angles){
      for(const a of ['x1','x2'])cursor.setAttribute(a,x(t));
      traces.forEach(({dot},j)=>{
        dot.setAttribute('cx',x(t));dot.setAttribute('cy',y(angles[j]));
      });
    }
  };
}

export function mountTransfer(parent){
  const box=document.createElement('div');
  box.className='pd-box pd-knee';
  parent.append(box);
  box.innerHTML='<p>先给假设的驱动设定 10 Hz、阻尼比 2，关节侧折算惯量取 0.025 kg·m²。把它接上玄盾小腿，保持同一对增益，给出从 0° 到 15° 的位置阶跃。试试「看首峰」，再增加踝心附载。</p>'+
    '<div class="knee-model"></div>'+
    '<div class="knee-controls">'+
      '<button type="button" class="pd-btn primary">播放</button>'+
      '<button type="button" class="pd-btn">重放</button>'+
      '<button type="button" class="pd-btn">看首峰</button>'+
      '<label>慢放 ¼× <input aria-label="左膝回放时间轴" type="range" min="0" max="2" step=".001" value="0"><span></span></label>'+
    '</div>'+
    '<div class="knee-controls"><label>踝心附载 <input aria-label="踝心附载" type="range" min="0" max="4" step=".1" value="0"><output>0.0 kg</output></label></div>'+
    '<p class="knee-numbers">转到左膝模型时，从玄盾 URDF 计算膝下惯量。</p>';
  const [play,replay,peak]=box.querySelectorAll('button');
  const [time,load]=box.querySelectorAll('input');
  const clock=box.querySelector('span'),mass=box.querySelector('output'),numbers=box.querySelector('.knee-numbers');
  let robot,exp,t=0,raf=null;
  const host=box.querySelector('.knee-model');
  const draw=bindB93(host,{
    joint:'left_knee_pitch',focus:[-.06,.14,.42],distance:2.13,camera:'left',
    title:'左膝带载响应 · 目标 15°',
    setup(model){robot=mechanicsRobot(model);rebuild();}
  });
  const chart=document.createElement('div');
  chart.className='knee-plot';
  chart.innerHTML='<div class="knee-key"><span>仅驱动 <b></b></span><span>带小腿 <b></b></span></div>';
  host.querySelector('.b93-current').after(chart);
  const legend=chart.querySelectorAll('b'),graph=plot(chart);
  function frame(now){
    t=now;
    const angles=exp.at(t);
    graph.markers(t,angles);
    angles.forEach((q,j)=>legend[j].textContent=(q/rad).toFixed(1)+'°');
    time.value=t.toFixed(3);clock.textContent=t.toFixed(3)+' s';
    draw({angles:{left_knee_pitch:angles[1]},detail:exp.caption});
  }
  function rebuild(){
    mass.value=Number(load.value).toFixed(1)+' kg';
    if(!robot)return;
    exp=kneeExperiment(robot,Number(load.value));
    exp.caption='带载自然频率 '+exp.hz.toFixed(2)+' Hz　阻尼比 '+exp.ratio.toFixed(2);
    if(exp.peakTime!==null&&exp.peakTime<=end){
      const peakAngle=exp.at(exp.peakTime)[1];
      exp.caption+='\n'+exp.peakTime.toFixed(3)+' s 首峰 '+(peakAngle/rad).toFixed(1)+'°，超过目标 '+((peakAngle-target)/rad).toFixed(1)+'°';
    }
    numbers.textContent='Kp = '+exp.kp.toFixed(2)+' N·m/rad，Kd = '+exp.kd.toFixed(2)+' N·m·s/rad。'+
      '总惯量 '+exp.total.toFixed(4)+' kg·m²，含驱动 0.025、膝下 '+exp.leg.toFixed(4)+'、附载 '+(exp.total-exp.leg-Jdrive).toFixed(4)+'。';
    graph.curves(exp);
    for(const node of [play,replay,time])node.disabled=false;
    peak.disabled=exp.peakTime===null||exp.peakTime>end;
    frame(t);
  }
  function pause(){
    if(raf!==null)cancelAnimationFrame(raf);
    raf=null;play.textContent='播放';
  }
  function run(from){
    pause();frame(from);
    const start=performance.now();
    play.textContent='暂停';
    function tick(now){
      if(!box.isConnected||document.hidden){pause();return;}
      frame(Math.min(end,from+Math.max(0,now-start)/4000));
      if(t>=end)pause();else raf=requestAnimationFrame(tick);
    }
    raf=requestAnimationFrame(tick);
  }
  play.onclick=()=>raf===null?run(t>=end?0:t):pause();
  replay.onclick=()=>run(0);
  peak.onclick=()=>{pause();frame(exp.peakTime);};
  time.oninput=()=>{pause();frame(Number(time.value));};
  load.oninput=()=>{pause();rebuild();};
  for(const node of [play,replay,peak,time])node.disabled=true;
  clock.textContent='0.000 s';

  const explain=(s,tex)=>{
    const n=document.createElement(tex?'div':'p');
    if(tex){n.dataset.tex=s;n.className='math-display';}
    n.textContent=s;parent.append(n);
  };
  explain('膝下惯量从哪里来？固定骨盆，其他轴锁在零位。小腿、踝和脚的各连杆随膝轴一起转。每个连杆既绕质心转动，又带着质心绕膝轴走圆弧，所以要把质心惯量沿膝轴方向的分量与平行轴项相加。');
  explain('J_{\\rm leg}=\\sum_i\\left(I_{i,\\parallel}+m_i r_i^2\\right)',true);
  explain('这里 rᵢ 是质心到膝轴的垂距。踝心附载按点质量计算，忽略自身转动惯量，所以只增加 m r²。驱动、膝下和附载的惯量相加得到总惯量 J。');
  explain('现在反过来算。把刚度除以总惯量再开平方，就得到了自然角频率，除以 2π 换成 Hz。把固定的 Kd 除以带载后的临界阻尼系数，就得到新的阻尼比。');
  explain('f_n=\\frac{1}{2\\pi}\\sqrt{\\frac{K_p}{J}},\\qquad\\zeta=\\frac{K_d}{2\\sqrt{K_pJ}}',true);
  explain('同一对增益下，总惯量变成四倍，自然频率和阻尼比都会减半。小腿更难加速，也更难刹住，所以带载曲线可能越过目标角。');
  explain('这里假设驱动惯量未计入连杆参数、重力完全补偿、悬腿无接触，忽略摩擦、饱和、延迟和其他轴的运动。玄盾 URDF 提供连杆参数，驱动折算惯量仍待辨识。动画用于比较连续模型，不能据此直接下发实机增益。');
}
