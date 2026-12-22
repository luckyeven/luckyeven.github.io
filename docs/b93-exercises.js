import {bindB93} from './b93-lesson.js';
import {jointLabel} from './b93-names.js';
import {forward,sub,cross,boxCorners} from './b93-fk.js';
import {createSampler,poseFromFrame,RAD} from './b93-model.js?v=8';
const node=(name,text,cls)=>{
  const n=document.createElement(name);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
};
const deg=x=>+(x/RAD).toFixed(1)+'°',mm=x=>+(x*1000).toFixed(1);
const vector=v=>v.map(x=>+x.toFixed(3)).join(' / ');
function button(text,action){
  const b=node('button',text);b.type='button';b.onclick=action;return b;
}
function tools(parent){
  const bar=node('div',undefined,'b93-tools');parent.append(bar);return bar;
}
function range(parent,title,min,max,step,value,unit,change){
  const label=node('label',title,'b93-range'),slider=node('input'),out=node('output');
  Object.assign(slider,{type:'range',min,max,step,value});
  slider.setAttribute('aria-label',title);
  function set(v){slider.value=v;out.textContent=slider.value+unit;}
  slider.oninput=()=>{set(slider.value);change();};set(value);
  label.append(slider,out);parent.append(label);
  return {input:slider,set,get value(){return slider.valueAsNumber;}};
}
export function timeline(host,title,fn,initial=.2,period=()=>2){
  const bar=tools(host);
  let timer=0,start=0,phase=initial;
  const play=button('播放',()=>timer?stop():begin());
  const marker=range(bar,title,0,1000,1,initial*1000,'',()=>{
    stop();phase=marker.value/1000;paint();
  });
  bar.prepend(play);
  const out=bar.querySelector('output');
  function stop(){cancelAnimationFrame(timer);timer=0;play.textContent='播放';}
  function paint(){
    marker.input.value=phase*1000;
    const display=Math.round(phase*100)+'%';
    if(out.textContent!==display)out.textContent=display;
    fn(phase);
  }
  function frame(t){
    if(document.hidden||!host.isConnected||host.closest('details:not([open])')){stop();return;}
    if(start)phase=(phase+Math.max(0,t-start)/(1000*period()))%1;
    start=t;paint();timer=requestAnimationFrame(frame);
  }
  function begin(){play.textContent='暂停';start=0;timer=requestAnimationFrame(frame);}
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop();}).observe(host);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  paint();
  return {bar,paint,stop};
}

export function contractLab(host){
  const bar=tools(host),select=node('select'),info=node('div',undefined,'b93-readouts');
  const text=node('p','选择一个关节，再向正方向转动。左右髋俯仰轴的局部方向不同。给两侧相同的正角度，对比足端位移。','b93-explain');
  host.insertBefore(text,bar);select.setAttribute('aria-label','教学机器人的关节');
  bar.append(select,button('回到零位',()=>{slider.set(0);draw();}));
  let model,zero;
  const slider=range(bar,'目标角',0,90,.1,30,'°',draw);
  host.append(info);
  const show=bindB93(host,{title:'沿运动链读关节表',camera:'left',joint:'left_knee_pitch',
    note:'序号从 0 开始，按 URDF 声明顺序排列。末端位移取连杆原点相对零位的世界坐标差，单位为毫米。电机编号与策略列号需另外核对。',
    setup(m){
      model=m;zero=forward(m);
      select.replaceChildren(...m.joints.map((j,i)=>new Option(String(i).padStart(2,'0')+' · '+jointLabel(j.name),j.name)));
      select.value='left_knee_pitch';reset();
    }});
  function reset(){
    const j=model.joints.find(j=>j.name===select.value);
    slider.input.min=+(j.lower/RAD).toFixed(4);slider.input.max=+(j.upper/RAD).toFixed(4);
    slider.set(j.name==='left_knee_pitch'?30:0);draw();
  }
  select.onchange=reset;
  function draw(){
    if(!model)return;
    const j=model.joints.find(x=>x.name===select.value),angles={[j.name]:slider.value*RAD};
    const chain=forward(model,angles);
    let tip=j.child;
    while(true){
      const kids=model.joints.filter(x=>x.parent===tip);
      if(kids.length!==1)break;
      tip=kids[0].child;
    }
    const delta=sub(chain.links[tip].p,zero.links[tip].p);
    const data=[['局部轴 xyz',vector(j.axis)],['单轴范围',deg(j.lower)+' 至 '+deg(j.upper)],
      ['速度上限',+j.velocity.toFixed(2)+' rad/s'],['力矩上限',+j.effort.toFixed(2)+' N·m']];
    info.replaceChildren(...data.map(([k,v])=>{const div=node('div');div.append(node('small',k),node('b',v));return div;}));
    show({angles,joint:j.name,detail:j.name+'\n'+j.parent+' → '+j.child+'\n'+tip+' 位移 xyz　'+delta.map(mm).join(' / ')+' mm'});
  }
}

const hip='left_hip_pitch',knee='left_knee_pitch';
const tip='L_FOOT';
export function legPoint(model,q){
  const angles={[hip]:q[0],[knee]:q[1]},fk=forward(model,angles);
  const p=fk.links[tip].p;
  const cols=[hip,knee].map(name=>cross(fk.joints[name].axis,sub(p,fk.joints[name].p)));
  return {p,cols,angles};
}
// Damped least squares in world X / Z. The actual pitched knee axis is
// oblique, so Y is reported rather than silently forced to zero.
export function solveLeg(model,target,lambda=.012){
  const limits=[hip,knee].map(name=>model.joints.find(j=>j.name===name));
  let q=[-.3,.6],step=0;
  for(;step<45;step++){
    const {p,cols}=legPoint(model,q),ex=target[0]-p[0],ez=target[1]-p[2];
    if(Math.hypot(ex,ez)<.0001)break;
    const [[a,,c],[b,,d]]=cols;
    const xx=a*a+b*b+lambda*lambda,xz=a*c+b*d,zz=c*c+d*d+lambda*lambda;
    const det=xx*zz-xz*xz;
    const u=(zz*ex-xz*ez)/det,v=(xx*ez-xz*ex)/det;
    const dq=[a*u+c*v,b*u+d*v],gain=Math.min(1,.2/Math.max(1e-12,Math.hypot(...dq)));
    q=q.map((x,i)=>Math.max(limits[i].lower,Math.min(limits[i].upper,x+gain*dq[i])));
  }
  const f=legPoint(model,q);
  return {...f,step,q,residual:Math.hypot(target[0]-f.p[0],target[1]-f.p[2])};
}
export function legLab(host){
  const bar=tools(host);
  const x=range(bar,'左踝向前',-390,490,5,140,' mm',draw);
  const z=range(bar,'左踝抬高',0,400,5,120,' mm',draw);
  const damping=range(bar,'阻尼 λ',.005,.12,.005,.02,' m',draw);
  let model,zero;
  const show=bindB93(host,{title:'根据髋、膝转轴计算左踝位置',joint:knee,camera:'left',
    note:'固定骨盆，只调左髋和左膝俯仰。按 URDF 转轴与限位迭代 X、Z，侧向 Y 可漂移。未求足底水平、平衡或自碰撞。',
    setup(m){model=m;zero=forward(model).links[tip].p;draw();}});
  function draw(){
    if(!model)return;
    const target=[zero[0]+x.value/1000,zero[2]+z.value/1000];
    const {angles,q,p,residual,step}=solveLeg(model,target,damping.value);
    show({angles,detail:'髋 '+deg(q[0])+'　膝 '+deg(q[1])+'\n实际位移 xyz　'+sub(p,zero).map(mm).join(' / ')+' mm\n'+step+' 次更新，平面残差 '+mm(residual)+' mm'+(residual>.001?'，未达到 1 mm 目标。':'。')});
  }
}
export function soleBounds(model,fk,foot=tip){
  const points=model.links.find(l=>l.name===foot).boxes.flatMap(b=>boxCorners(fk.links[foot],b));
  return [0,1,2].map(i=>[Math.min(...points.map(p=>p[i])),Math.max(...points.map(p=>p[i]))]);
}
export function fromAngles(model,q){
  return Object.fromEntries(model.joints.map(({name},i)=>[name,q[i]]));
}
export function gaitLab(host,kind='phase'){
  const bar=tools(host),select=node('select');
  select.setAttribute('aria-label','教学机器人的示范步态');
  select.add(new Option('行走','walk'));select.add(new Option('慢跑','run'));
  bar.append(select);bar.append(node('span','原地运动学回放','b93-explain'));
  const state=poseFromFrame(),previous=poseFromFrame(),sample=createSampler();
  let model,clip,period,duty;
  const temporal=['amp','rsl','delay','timing'].includes(kind);
  const interval=temporal?range(bar,'相邻帧间隔',5,100,5,20,' ms',()=>control.paint()):null;
  const show=bindB93(host,{title:temporal?'比较相邻两帧的姿态':'观察一个步态周期内的脚底高度',joint:knee,
    note:temporal?'读取同一段动作的两帧，用角度差除以时间差估计关节速度。示范轨迹不代表策略输出或实机日志。':
    '回放教学机器人的预设轨迹，读取足底碰撞盒最低点相对地面的高度。即便这个点接近地面，也无法据此判断脚底受力。',
    setup(m){model=m;choose();}});
  const control=timeline(host,'步态相位',draw,.18,()=>period||clip?.period||1.12);
  function choose(){if(model){clip=model.motion[select.value];control.paint();}}
  select.onchange=choose;
  function draw(t){
    if(!clip)return;
    const q=sample(clip,t,state).q;
    const i=model.joints.findIndex(j=>j.name===knee);
    let detail='周期 '+(period||clip.period)+' s　右膝 '+deg(q[model.joints.findIndex(j=>j.name==='right_knee_pitch')])+'\n';
    if(temporal){
      const dt=interval.value/1000;
      const before=sample(clip,t-dt/clip.period,previous).q[i];
      detail+='左膝 '+deg(before)+' → '+deg(q[i])+'\n差分角速度 '+((q[i]-before)/dt).toFixed(2)+' rad/s';
    }else{
      const fk=forward(model,fromAngles(model,q),state.rot,state.move);
      const feet=['L_FOOT','R_FOOT'].map(name=>mm(soleBounds(model,fk,name)[2][0]));
      detail+='脚底最低点　左 '+feet[0]+' / 右 '+feet[1]+' mm\n全身质心高度 '+mm(fk.com[2])+' mm';
    }
    if(duty!==undefined){
      detail+='\n上图的理想时序中，左脚处于'+(t<duty?'支撑':'摆动')+'段。回放只同步周期，不修改轨迹形状。';
    }
    show({...state,detail});
  }
  return values=>{
    period=values[1];
    duty=values[kind==='clock'?2:0];
    control.paint();
  };
}
