import {bindB93} from './b93-lesson.js';
import {forward,sub} from './b93-fk.js';
import {mechanicsRobot} from './mechanics-b93.js';
import {gains} from './pd-math.js';

const knee='left_knee_pitch',hip='left_hip_pitch',deg=Math.PI/180;
const fixed=x=>Number(x.toFixed(3));
const setups={
  pd:{start:20,min:0,max:65,label:'左膝角度',unit:'°'},
  dynamics:{start:25,min:0,max:70,label:'左膝屈曲角',unit:'°'},
  pose:{start:20,min:0,max:70,label:'左膝角度',unit:'°'},
  inertia:{start:18,min:6,max:60,label:'减速比',unit:' ∶ 1'}
};
// Evaluate a separate, explicitly defined URDF example. This never writes the
// reader's original paper coefficients or experimental controls.
export function formulaSample(mode,term,amount,model,robot=mechanicsRobot(model)){
  let joint=knee,angle=amount,info,note,title;
  const angles={};
  if(mode==='pd'){
    // Low-gain teaching example only. Fixed velocity snapshot, not integration.
    const {kp,kd}=gains(.025,10,2);
    const p=kp*(30-angle)*deg,d=-kd*.5;
    title=term==='Kp'?'位置增益 Kp':term==='Kd'?'速度增益 Kd':'控制力矩 τ';
    info=(term==='Kp'?'Kp = '+fixed(kp)+' N·m/rad\n':term==='Kd'?'Kd = '+fixed(kd)+' N·m·s/rad\n':'')+
      'P '+fixed(p)+'　D '+fixed(d)+' N·m\n合力矩 '+fixed(p+d)+' N·m';
    note='假设目标 30°，反馈速度 0.5 rad/s，目标速度为零。按 0.025 kg·m²、10 Hz、ζ = 2 计算，无重力和限幅。';
  }else if(mode==='pose'){
    const base=forward(model),pose=forward(model,{[knee]:angle*deg});
    const delta=sub(pose.links.L_FOOT.p,base.links.L_FOOT.p);
    title=term==='q'?'关节坐标 q':'足端位移 Δx';
    info='相对零位 · L_FOOT\n'+delta.map(x=>(1000*x).toFixed(1)).join(' / ')+' mm';
    note='仅左膝运动。按 URDF 逐级变换，读出足部连杆原点沿世界 X、Y、Z 的位移。';
  }else if(mode==='dynamics'){
    joint=term==='q₁'?hip:knee;
    angles[hip]=-(joint===hip?amount:15)*deg;
    angles[knee]=(joint===hip?30:amount)*deg;
    const m=robot.leg.solve(angles,[0,0],[0,0],0);
    title=term==='G'?'重力项 G':term==='q₁'?'髋角 q₁':'膝角 q₂';
    info='q₁ / q₂　'+fixed(-angles[hip]/deg)+'° / '+fixed(-angles[knee]/deg)+'°\n髋 / 膝重力项\n'+m.gravity.map(fixed).join(' / ')+' N·m';
    note='固定骨盆，左腿悬空，无附载。重力项沿课程正方向，髋、膝坐标与模型轴角符号相反。';
    return {angles,joint,title,info,note};
  }else if(mode==='inertia'){
    const rotor=.00005;
    angle=360/amount;
    title=term==='n'?'减速比 n':'折算惯量 J';
    info='膝下惯量 '+robot.J.toFixed(4)+' kg·m²\n折算转子 '+(rotor*amount**2).toFixed(4)+' kg·m²';
    note='转子惯量假设为 0.00005 kg·m²。转子转一圈，膝轴转 360°/n。膝下惯量取自 URDF，其他关节锁定。';
  }else throw Error('未定义的公式对照');
  angles[joint]=angle*deg;
  return {angles,joint,title,info,note};
}
export function makePanel(host,mode){
  host.innerHTML='<div class="study-axis-title"><strong>实验机 B93 · 独立算例</strong><button type="button" aria-label="关闭关节对照">×</button></div>'+
   '<div class="study-axis-model"></div><label><span></span><output></output><input type="range"></label>'+
   '<p></p><a class="study-physics">物理实验 →</a>';
  const $=s=>host.querySelector(s);
  const slider=$('input'),label=$('label span'),out=$('output'),physics=$('a.study-physics');
  $('button').onclick=()=>{host.hidden=true;for(const b of document.querySelectorAll('.study-symbols button'))b.setAttribute('aria-pressed','false');};
  let term='',model,robot;
  const display=bindB93($('.study-axis-model'),{
    joint:knee,camera:'left',focus:[-.05,.12,.55],distance:2.55,title:'关节读数',
    setup(m){model=m;robot=mechanicsRobot(m);update();}
  });
  const config=setups[mode];
  Object.assign(slider,{value:config.start,min:config.min,max:config.max,step:'1'});
  function update(){
    const amount=slider.valueAsNumber;
    out.textContent=amount+config.unit;
    slider.setAttribute('aria-valuetext',out.textContent);
    if(!model)return;
    const {angles,joint,title,info,note}=formulaSample(mode,term,amount,model,robot);
    $('.b93-name').textContent=title;
    $('p').textContent=note;
    physics.href='physics.html?joint='+joint;
    display({angles,joint,detail:info});
  }
  slider.oninput=update;
  return {host,select(symbol){
    if(mode==='dynamics'&&symbol!==term)slider.value=symbol==='q₁'?15:30;
    term=symbol;
    label.textContent=term==='q₁'?'左髋前屈角':config.label;
    slider.setAttribute('aria-label','公式对照 · '+label.textContent);
    update();
  }};
}
