// 与 examples/imu_quaternion.py 共用的合成工况。播放进度只选择样本，积分始终用 5 ms。
import {angularDistance, fromRPY, gravityBody, integrate, inverse, mul,
  normalize, reorder, rotate} from './imu-math.js';

const hz=200, halfPi=Math.PI/2, bias=[.01,-.02,.005];
const mount=fromRPY(0,0,halfPi);
const initial=normalize(mul(reorder([0,0,1,0],'xyzw','wxyz'),inverse(mount)));
const raw=[bias[0],bias[1]-halfPi,bias[2]];
const body=rotate(mount,raw.map((x,i)=>x-bias[i]));
const modes=['机身系右乘','误把机身增量左乘','漏减零偏'];

function trace(mode){
  let q=initial;
  const omega=mode===2?rotate(mount,raw):body;
  return Array.from({length:hz+1},(_,i)=>{
    if(i)q=integrate(q,omega,1/hz,mode===1?'world':'body');
    // 已知轨迹由初始偏航和恒速机身横滚直接给出，独立于离散积分。
    const target=fromRPY(halfPi*i/hz,0,halfPi);
    return {q,g:gravityBody(q),ref:gravityBody(target),
      error:angularDistance(q,target)*180/Math.PI};
  });
}

const num=(x,n=3)=>(Math.abs(x)<.5*10**(-n)?0:x).toFixed(n);
const vec=v=>'['+v.map(x=>num(x)).join(', ')+']';
function node(tag,text,cls){
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(label,fn){
  const b=node('button',label);b.type='button';b.onclick=fn;return b;
}

function draw(canvas,points,index,mode){
  const w=canvas.clientWidth;
  if(!w)return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const wide=w>=510, h=wide?174:310, scale=Math.min(3,window.devicePixelRatio||1);
  const width=Math.round(scale*w), height=Math.round(scale*h);
  if(canvas.width!==width||canvas.height!==height){
    canvas.width=width;canvas.height=height;canvas.style.height=h+'px';
  }
  ctx.setTransform(width/w,0,0,height/h,0,0);
  ctx.clearRect(0,0,w,h);
  const ink='#274360',grid='#d8e3ef',accent=mode?'#bc501b':'#076bba',ref='#7892ab';
  function text(label,x,y,align='left',color=ink){
    ctx.fillStyle=color;ctx.font='12px system-ui, sans-serif';ctx.textAlign=align;
    ctx.fillText(label,x,y);
  }
  function line(x,y,a,b,color=grid,weight=1){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);
    ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.stroke();
  }
  const p=points[index], pane=wide?(w-22)/2:w;
  const x0=23,x1=pane-15,center=(x0+x1)/2,span=(x1-x0)/2;
  text('机身系单位重力',2,17);
  text('参考',pane-42,17,'right',ref);text('估计',pane-4,17,'right',accent);
  for(const x of [x0,center,x1])line(x,28,x,124);
  for(let k=0;k<3;k++){
    const y=45+k*31;
    text('XYZ'[k],3,y+4);
    line(x0,y,x1,y,grid);
    line(center,y-4,center+span*p.ref[k],y-4,ref,4);
    line(center,y+4,center+span*p.g[k],y+4,accent,6);
  }
  text('−1',x0,141,'center');text('0',center,141,'center');text('+1',x1,141,'center');

  const left=wide?pane+22:0, top=wide?0:154;
  const max=[1,120,1.5][mode], l=left+39,r=w-12,
    X=i=>l+(r-l)*i/hz,Y=e=>top+122-90*e/max;
  text('姿态误差 / °',left+2,top+17);
  text(num(p.error,3)+'°',r+5,top+17,'right',accent);
  for(const e of [0,max/2,max]){
    line(l,Y(e),r,Y(e));text(String(e),l-5,Y(e)+4,'right');
  }
  for(const k of [0,100,200]){
    line(X(k),Y(max),X(k),Y(0));
    text(k===200?'1 s':String(k/hz),X(k),top+141,'center');
  }
  function plot(end,color,width){
    ctx.beginPath();ctx.moveTo(l,Y(points[0].error));
    for(let i=1;i<=end;i++)ctx.lineTo(X(i),Y(points[i].error));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  plot(hz,'#b6c9db',2);plot(index,accent,2.5);
  line(X(index),Y(max),X(index),Y(0),accent);
  ctx.beginPath();ctx.arc(X(index),Y(p.error),4,0,2*Math.PI);ctx.fillStyle=accent;ctx.fill();
}

export function streamLab(parent){
  const card=node('div',undefined,'iq-card');
  card.append(node('h3','同一秒陀螺仪数据，换个乘法顺序会怎样？'),
    node('p','机身初始偏航 90°，IMU 安装角绕 Z 轴再转 90°。机身随后绕自身 X 轴以 90°/s 横滚 1 秒。目标姿态由这段已知运动直接计算。'));
  const actions=node('div',undefined,'iq-actions'),canvas=node('canvas',undefined,'iq-chart');
  canvas.setAttribute('role','img');
  const diagnostics=node('dl',undefined,'iq-metrics');
  function metric(label){
    const item=node('div'),out=node('dd');
    item.append(node('dt',label),out);diagnostics.append(item);return out;
  }
  const clock=metric('已积分步数 / 策略周期数'),error=metric('相对目标的最短转角'),
    q=metric('估计 q_WB · wxyz'),g=metric('估计 g_B · 单位向量');
  const controls=node('div',undefined,'iq-controls'),wrap=node('label',undefined,'iq-range');
  const caption=node('span','回放时刻'),time=node('output'),slider=node('input');
  slider.type='range';slider.min=0;slider.max=hz;slider.step=1;
  slider.setAttribute('aria-label','IMU 回放时刻');time.setAttribute('aria-live','off');
  caption.append(time);wrap.append(caption,slider);controls.append(wrap);
  const transport=node('div',undefined,'iq-actions'),note=node('p',undefined,'iq-note');
  let mode=0,index=0,points=trace(0),frame=null;
  const modeButtons=modes.map((label,i)=>button(label,()=>{
    pause();mode=i;points=trace(mode);render();
  }));
  actions.append(...modeButtons);
  const play=button('慢放 ×0.25',()=>{
    if(frame!==null){pause();return;}
    if(index===hz)index=0;
    const start=performance.now(),first=index;
    play.textContent='暂停';
    function tick(now){
      const n=Math.min(hz,first+Math.floor(Math.max(0,now-start)*hz/4000));
      if(index!==n){index=n;render();}
      if(index===hz||!card.isConnected||document.hidden){pause();return;}
      frame=requestAnimationFrame(tick);
    }
    render();frame=requestAnimationFrame(tick);
  });
  play.className='iq-primary';
  function pause(){
    if(frame!==null)cancelAnimationFrame(frame);
    frame=null;play.textContent=index===hz?'重播 ×0.25':'慢放 ×0.25';
  }
  function seek(n){index=n;pause();render();}
  const step=button('+5 ms · IMU',()=>seek(index+1));
  const policy=button('+20 ms · 策略',()=>seek(index+4));
  transport.append(play,step,policy,button('回到起点',()=>seek(0)),button('查看终点',()=>seek(hz)));
  slider.oninput=()=>seek(slider.valueAsNumber);
  const details=node('details');
  details.append(node('summary','核对安装角、零偏和原始读数'),
    node('p','q_BS = '+vec(mount)+'。初始 ROS 姿态 xyzw = [0, 0, 1, 0]，重排后按 q_WB = q_WS ⊗ q_BS⁻¹ 求得 '+vec(initial)+'。'),
    node('p','以下角速度单位均为 rad/s。传感器读数 '+vec(raw)+'，减去传感器零偏 '+vec(bias)+'，再用 q_BS 将结果转到机身系，得到 '+vec(body)+'。这段已知运动没有加入随机噪声。'));
  card.append(actions,canvas,controls,transport,diagnostics,note,details);
  parent.append(card);
  function render(){
    const p=points[index],seconds=num(index/hz)+' s';
    slider.value=index;slider.setAttribute('aria-valuetext',seconds);time.value=seconds;
    step.disabled=index===hz;policy.disabled=index+4>hz;
    modeButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
    clock.textContent=index+' 步 / '+num(index/4,2)+' 拍';
    error.textContent=num(p.error,3)+'°';q.textContent=vec(p.q);g.textContent=vec(p.g);
    canvas.setAttribute('aria-label',seconds+'，参考重力 '+vec(p.ref)+'，估计重力 '+vec(p.g)+'，姿态误差 '+error.textContent);
    note.textContent=[
      '每个 5 ms 采样间隔右乘一次机身增量。策略每 20 ms 取一次观测，期间保留了 4 次积分。到终点时，重力应指向机身 −Y。',
      '初始偏航让机身 X 轴指向世界 +Y。这里把机身角速度直接当成世界角速度左乘，结果绕世界 X 轴转动。到终点时，两个姿态相差 120°。',
      '本次保留了传感器零偏，单位化只能修正四元数的长度。拖到终点，再切回机身系右乘，对比姿态误差。'
    ][mode];
    draw(canvas,points,index,mode);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  new ResizeObserver(()=>draw(canvas,points,index,mode)).observe(canvas);
  render();
}
