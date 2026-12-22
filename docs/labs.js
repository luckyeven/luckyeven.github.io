import {bindB93} from './b93-lesson.js';
import {responsePreview,excitationPreview,samplingPreview,capturePreview} from './b93-practice.js?v=edit1';
import {legLab} from './b93-exercises.js?v=edit1';
const NS='http://www.w3.org/2000/svg';
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function svgEl(tag,attrs={}){const e=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);return e;}
function label(svg,x,y,text,em=false){const e=svgEl('text',{x,y,class:em?'lab-svg-em':'lab-svg-text'});e.textContent=text;svg.append(e);return e;}
function line(svg,x1,y1,x2,y2,color='#d8e3f4',width=1){const l=svgEl('line',{x1,y1,x2,y2,stroke:color,'stroke-width':width});svg.append(l);return l;}
function path(svg,points,color='#426fe0',width=3,dash=false){const p=svgEl('path',{d:points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+','+y.toFixed(2)).join(' '),fill:'none',stroke:color,'stroke-width':width,'stroke-linejoin':'round'});if(dash)p.setAttribute('stroke-dasharray','6 5');svg.append(p);return p;}
function dot(svg,x,y,color='#426fe0',r=6){const d=svgEl('circle',{cx:x,cy:y,r,fill:color});svg.append(d);return d;}
function frame(title,desc){const box=el('div',undefined,'lab'),h=el('div',undefined,'lab-header');h.append(el('h3',title),el('p',desc));const svg=svgEl('svg',{viewBox:'0 0 640 290',role:'img','aria-label':title});const controls=el('div',undefined,'lab-controls'),result=el('div',undefined,'lab-result'),visual=el('div',undefined,'lab-visual');visual.setAttribute('role','region');visual.setAttribute('aria-label','交互图示，可横向滚动');visual.tabIndex=0;visual.append(svg);result.setAttribute('aria-live','polite');box.append(h,visual,controls,result);return{box,svg,controls,result};}
function slider(parent,title,min,max,step,value,fn){const l=el('label',undefined,'lab-control'),row=el('span'),o=el('output'),i=el('input');i.type='range';i.min=min;i.max=max;i.step=step;i.value=value;row.append(el('span',title),o);l.append(row,i);parent.append(l);const refresh=()=>{o.value=Number(i.value).toFixed((String(step).split('.')[1]||'').length);fn?.(Number(i.value));};i.addEventListener('input',refresh);o.value=String(value);return{input:i,output:o,get value(){return Number(i.value);}};}
function buttons(lab,actions){const b=el('div',undefined,'lab-buttons');for(const [text,fn]of actions){const e=el('button',text);e.type='button';e.addEventListener('click',()=>fn(e));b.append(e);}lab.box.insertBefore(b,lab.result);}
function axes(svg,x,y,w,h,xlabel,ylabel){for(let n=0;n<=4;n++)line(svg,x,y+n*h/4,x+w,y+n*h/4);line(svg,x,y,x,y+h,'#a9bce1');line(svg,x,y+h,x+w,y+h,'#a9bce1');label(svg,x+w-12,y+h+27,xlabel);label(svg,x+4,y-14,ylabel);}
export function createLab(type){
  if(type==='ik'){
    const host=el('div'),simple=el('details');
    legLab(host);
    simple.append(el('summary','对照推导 · 两根等长连杆的平面 IK'),ik());
    host.append(simple);
    return host;
  }
  const makers={gae,ppo,tracking,ik,world,pd,diffusion,routing,amp,timing,mapping,watchdog,sysid,imuProjection,imuFusion,capture,kalman,rotoLimits};return (makers[type]||tracking)();}
function gae(){
  const box=el('div',undefined,'lab'),header=el('div',undefined,'lab-header');
  header.append(el('strong','实算三步 GAE · 从末端往回读'),
    el('p','固定 γ = 0.8，三步奖励依次为 1.2、0.1、0.9，当前估值依次为 1、1、0.5。第三步结束任务。切换第二步的边界，观察第一步的优势。'));
  const controls=el('div',undefined,'lab-controls'),field=el('label',undefined,'lab-control');
  const boundary=el('select');
  for(const [value,text] of [['continue','正常继续'],['terminal','跌倒终止'],['timeout','外部超时截断']]){
    const option=el('option',text);option.value=value;boundary.append(option);
  }
  field.append(el('span','第二步结束时'),boundary);controls.append(field);
  const lambda=slider(controls,'衰减参数 λ',0,1,.05,1,draw);
  const result=el('div',undefined,'lab-result');
  result.setAttribute('aria-live','polite');
  box.append(header,controls,result);
  function draw(){
    const end=boundary.value,carry=.8*lambda.value;
    const continued=end==='continue',boot=end==='terminal'?0:.5;
    const d2=.9-.5,d1=.1+.8*boot-1,d0=1.2+.8*1-1;
    const a1=d1+(continued?carry*d2:0),a0=d0+carry*a1;
    const f=x=>x.toFixed(3).replace('-','−');
    const why=continued?'三步在同一回合，第二步保留后继价值并接收第三步的残差。':
      end==='terminal'?'跌倒结束任务，后继价值取零。第三步属于新回合，不能传回残差。':
      '时间上限来自外部，保留重置前末状态的估值 0.5。第三步属于新回合，不能传回残差。';
    result.replaceChildren(el('strong','第一步优势 A₀ = '+f(a0)),el('div',why),
      el('div','③ A₂ = δ₂ = 0.9 − 0.5 = '+f(d2)),
      el('div','② δ₁ = 0.1 + 0.8 × '+boot+' − 1 = '+f(d1)),
      el('div','　 A₁ = δ₁'+(continued?' + '+f(carry)+' × '+f(d2):'')+' = '+f(a1)),
      el('div','① δ₀ = 1.2 + 0.8 × 1 − 1 = '+f(d0)),
      el('div','　 A₀ = δ₀ + '+f(carry)+' × ('+f(a1)+') = '+f(a0)));
  }
  boundary.addEventListener('change',draw);draw();
  return box;
}

function ppo(){
  const a=frame('PPO 的裁剪目标','固定同一观测和采样动作。连续动作的 r 是新旧策略概率密度之比，等于 exp(新对数密度 − 旧对数密度)。保持 r = 1.35，先把 A 从 1 调到 −1，再将 r 降到 0.65。');
  const ratio=slider(a.controls,'新旧策略比 r',0,2,.01,1.35,draw);
  const adv=slider(a.controls,'优势估计 A',-1,1,.1,1,draw);
  const eps=slider(a.controls,'裁剪阈值 ε',.05,.5,.01,.2,draw);
  function draw(){
    const r=ratio.value,A=adv.value,e=eps.value,lo=1-e,hi=1+e;
    const clip=v=>Math.max(lo,Math.min(hi,v));
    const X=v=>65+v*250,Y=v=>138-v*45;
    a.svg.replaceChildren();axes(a.svg,65,43,500,190,'比值 r','单样本目标 L（越大越好）');
    for(const v of [lo,hi]){
      line(a.svg,X(v),43,X(v),233,'#c0914f');
      label(a.svg,X(v),33,v.toFixed(2),true).setAttribute('text-anchor','middle');
    }
    for(const v of [0,1,2])label(a.svg,X(v),250,String(v)).setAttribute('text-anchor','middle');
    for(const v of [-2,0,2])label(a.svg,53,Y(v)+5,String(v)).setAttribute('text-anchor','end');
    line(a.svg,65,Y(0),565,Y(0),'#aebfdd');
    const raw=[],clipped=[],obj=[];
    for(let i=0;i<=200;i++){
      const v=i/100;
      raw.push([X(v),Y(v*A)]);clipped.push([X(v),Y(clip(v)*A)]);
      obj.push([X(v),Y(Math.min(v*A,clip(v)*A))]);
    }
    path(a.svg,raw,'#a7b4cd',2,true);path(a.svg,clipped,'#c0914f',2,true);
    path(a.svg,obj,'#426fe0',4);dot(a.svg,X(r),Y(Math.min(r*A,clip(r)*A)));
    label(a.svg,75,277,'灰色虚线为原始项，金色虚线为裁剪项，蓝线取两项较小值。');
    const term=Math.min(r*A,clip(r)*A);
    const explain=A===0?'A 为零，裁剪目标对该样本的策略梯度为零。':
      A>0?'A 为正，两项取小相当于 L = A × min(r, 1 + ε)。只有高于上界时才进入平台。':
      'A 为负，乘以负数会让不等号反向，因此 L = A × max(r, 1 − ε)。只有低于下界时才进入平台。';
    const corner=A!==0&&Math.abs(r-(A>0?hi:lo))<1e-10;
    const slope=(A>0?r>hi:r<lo)?0:A;
    const tangent=corner?'正好位于拐点，左右斜率不同。':'这里 L 对 r 的斜率为 '+slope.toFixed(2)+'。';
    a.result.replaceChildren(el('strong','L = min('+ (r*A).toFixed(3)+', '+(clip(r)*A).toFixed(3)+') = '+term.toFixed(3)),
      el('div','裁剪后比值为 '+clip(r).toFixed(2)+'。'+explain),
      el('div',tangent+'优化器通常最小化 −L 的批次均值，其他样本仍可改变这条样本的比值。'));
  }
  const more=el('a','从三步 TD 残差复算优势','lesson-link');
  more.href='read.html?course=book-rl#simulation';
  if(new URLSearchParams(location.search).get('course')!=='book-rl')a.controls.append(more);
  draw();return a.box;
}
function tracking(){const a=frame('动作跟踪误差与指数奖励','调整误差与奖励敏感度，比较参考姿态、当前姿态和指数奖励。');let error,k;
const compare=bindB93(a.box,{title:'将跟踪误差换成膝角',camera:'left',joint:'left_knee_pitch',note:'以左膝伸直为参考，将 0 至 1 的示例误差线性映射到零位至屈膝 90°。奖励仍用原归一化公式。'});
const draw=()=>{if(!k)return;a.svg.replaceChildren();const e=error.value,c=k.value;axes(a.svg,285,45,290,180,'误差 e','奖励');let pts=[];for(let n=0;n<=100;n++){const x=n/100;pts.push([285+x*290,225-180*Math.exp(-c*x*x)]);}path(a.svg,pts);dot(a.svg,285+e*290,225-180*Math.exp(-c*e*e));const robot=(cx,delta,color,dashed)=>{dot(a.svg,cx,76,color,16);line(a.svg,cx,94,cx,164,color,8);line(a.svg,cx,108,cx-30,144,color,6);line(a.svg,cx,108,cx+30,144,color,6);line(a.svg,cx,164,cx-24+delta,230,color,7);line(a.svg,cx,164,cx+24+delta,230,color,7);};robot(135,0,'#c9d8f3');robot(135,e*55,'#416bd2');label(a.svg,61,270,'浅色：参考   蓝色：当前');const reward=Math.exp(-c*e*e);compare({angles:{left_knee_pitch:e*Math.PI/2},detail:'偏离参考 '+(e*90).toFixed(1)+'°，跟踪奖励 '+reward.toFixed(3)});a.result.textContent=`教学式 r = exp(−k·e²)。e=${e.toFixed(2)}，k=${c.toFixed(1)}，r=${reward.toFixed(4)}。局部斜率 dr/de = ${(-2*c*e*reward).toFixed(3)}。敏感度过大时，大误差样本的奖励和梯度都可能接近零；动画只示意误差大小，不执行完整多体运动学。`;};error=slider(a.controls,'归一化跟踪误差 e',0,1,.01,.25,draw);k=slider(a.controls,'奖励敏感度 k',.5,20,.5,5,draw);draw();return a.box;}
function ik(){const a=frame('逆运动学中的关节角迭代','调节目标，单步或播放阻尼最小二乘迭代。两根连杆各长 0.7 m。');let tx,ty,damp,q=[.3,.8],running=false,timer,playButton;
const kin=()=>{const[t,u]=q;return[.7*Math.cos(t)+.7*Math.cos(t+u),.7*Math.sin(t)+.7*Math.sin(t+u)];};
const draw=()=>{if(!damp)return;a.svg.replaceChildren();for(let n=-1;n<=1;n+=.5){line(a.svg,75,210-n*105,560,210-n*105);line(a.svg,320+n*105,35,320+n*105,270);}const X=v=>320+v*145,Y=v=>210-v*145;const end=kin(),mid=[.7*Math.cos(q[0]),.7*Math.sin(q[0])];line(a.svg,X(0),Y(0),X(mid[0]),Y(mid[1]),'#4c70cf',10);line(a.svg,X(mid[0]),Y(mid[1]),X(end[0]),Y(end[1]),'#7599ed',10);dot(a.svg,X(0),Y(0),'#273f74',9);dot(a.svg,X(mid[0]),Y(mid[1]),'#273f74',8);dot(a.svg,X(end[0]),Y(end[1]),'#416bd2',8);const goal=svgEl('circle',{cx:X(tx.value),cy:Y(ty.value),r:10,fill:'none',stroke:'#d37c45','stroke-width':3});a.svg.append(goal);line(a.svg,X(end[0]),Y(end[1]),X(tx.value),Y(ty.value),'#d37c45',1);label(a.svg,27,30,'蓝：机器人末端   橙：目标');const err=Math.hypot(tx.value-end[0],ty.value-end[1]);a.result.textContent=`末端误差 ${err.toFixed(4)} m；q₁=${q[0].toFixed(3)} rad，q₂=${q[1].toFixed(3)} rad。${Math.hypot(tx.value,ty.value)>1.4?'目标超出最大伸展半径，误差不能收敛到零。':'每步用雅可比把笛卡尔误差映射为关节增量。'}阻尼项改善奇异位置的数值稳定性；本实验未加入关节限位和碰撞约束。`;};
const step=()=>{const[t,u]=q,e=kin(),dx=tx.value-e[0],dy=ty.value-e[1];const J=[[-.7*Math.sin(t)-.7*Math.sin(t+u),-.7*Math.sin(t+u)],[.7*Math.cos(t)+.7*Math.cos(t+u),.7*Math.cos(t+u)]];const aa=J[0][0]**2+J[0][1]**2+damp.value**2,bb=J[0][0]*J[1][0]+J[0][1]*J[1][1],cc=J[1][0]**2+J[1][1]**2+damp.value**2,det=aa*cc-bb*bb;const v=[(cc*dx-bb*dy)/det,(-bb*dx+aa*dy)/det];for(let j=0;j<2;j++)q[j]+=.3*Math.max(-.25,Math.min(.25,J[0][j]*v[0]+J[1][j]*v[1]));draw();};
tx=slider(a.controls,'目标 x（m）',-1.5,1.5,.01,.55,draw);ty=slider(a.controls,'目标 y（m）',-.2,1.4,.01,1.05,draw);damp=slider(a.controls,'阻尼 λ',.01,.6,.01,.12,draw);buttons(a,[['单步迭代',step],['播放',b=>{playButton=b;running=!running;b.textContent=running?'暂停':'播放';clearInterval(timer);if(running)timer=setInterval(()=>{if(!a.box.isConnected){clearInterval(timer);return;}step();},90);}],['重置',()=>{clearInterval(timer);running=false;if(playButton)playButton.textContent='播放';q=[.3,.8];draw();}]]);draw();return a.box;}
function world(){const a=frame('世界模型的多步预测误差','比较参考系统与含偏差模型的输出，观察误差随预测步数的变化。');let horizon,bias,action;
const draw=()=>{if(!action)return;a.svg.replaceChildren();axes(a.svg,65,45,500,180,'预测步数','状态 x');const H=horizon.value,b=bias.value,u=action.value;let x=0,z=0;const truth=[[65,0]],model=[[65,0]];let error=0;for(let t=1;t<=H;t++){x=.92*x+.1*u;z=(.92+b)*z+.1*u;truth.push([65+t/H*500,x]);model.push([65+t/H*500,z]);error+=(x-z)**2;}const scale=175/Math.max(1,...truth.map(v=>v[1]),...model.map(v=>v[1]));path(a.svg,truth.map(([t,v])=>[t,225-scale*v]),'#416bd2');path(a.svg,model.map(([t,v])=>[t,225-scale*v]),'#cf8e4b',3,true);label(a.svg,70,270,'蓝：参考系统   橙：模型预测');const jac=.1*Array.from({length:H},(_,i)=>(.92+b)**i).reduce((s,v)=>s+v,0);a.result.textContent=`真实系统 xₜ₊₁=0.92xₜ+0.1u；模型 x̂ₜ₊₁=(0.92+δ)x̂ₜ+0.1u。末端误差 ${(z-x).toFixed(4)}，累计平方误差 ${error.toFixed(4)}。共同动作 u 对模型末端状态的导数 ∂x̂H/∂u=${jac.toFixed(3)}。可微模型能传递梯度；滚动更长也会放大建模误差，梯度可用不等于梯度准确。`;};horizon=slider(a.controls,'预测长度 H',2,40,1,18,draw);bias=slider(a.controls,'状态转移系数偏差 δ',-.08,.08,.005,.025,draw);action=slider(a.controls,'恒定教学动作 u',.2,1.5,.1,.8,draw);draw();return a.box;}
function sampleSteps(lab,title){
  const detail=el('details',undefined,'sample-steps'),list=el('ol');
  detail.append(el('summary',title),list);lab.box.append(detail);
  return (...rows)=>list.replaceChildren(...rows.map(text=>el('li',text)));
}
function pd(){
  const a=frame('刚度、阻尼和延迟对跟踪误差的影响','单关节惯量 1 kg·m²，从静止位置 0 rad 跟踪 1 rad。半隐式欧拉积分，步长 5 ms，力矩限幅 ±80 N·m。');
  const playback=responsePreview(a.box);
  const explain=sampleSteps(a,'按当前增益复算前两个 5 ms');
  const visual=a.svg.parentElement;
  visual.classList.add('pd-plot');
  visual.setAttribute('aria-label','关节角阶跃响应');
  let kp,kd,delay;
  const draw=()=>{
    if(!delay)return;
    const P=kp.value,D=kd.value,N=Math.round(delay.value/5),qs=[0],dt=.005;
    let q=0,v=0,clipped=0;
    for(let n=0;n<600;n++){
      const old=qs[Math.max(0,n-N)];
      const tau=P*(1-old)-D*v;
      if(Math.abs(tau)>80)clipped++;
      v+=Math.max(-80,Math.min(80,tau))*dt;
      q+=v*dt;
      qs.push(q);
      if(Math.abs(q)>5)break;
    }
    playback(qs);
    const v1=qs[1]/dt, past=N===0?qs[1]:0;
    const next=P*(1-past)-D*v1;
    explain(
      '起始角度与速度均为零。第一个位置误差为 1 rad，请求力矩为 '+P+' N·m，经过限幅得到 '+Math.min(P,80)+' N·m。惯量为 1 kg·m²，所以加速度数值相同。',
      '先更新速度，再更新角度。第一步末速度为 '+Math.min(P,80)+' × 0.005 = '+v1.toFixed(3)+' rad/s，第一步末角度为 '+v1.toFixed(3)+' × 0.005 = '+qs[1].toFixed(6)+' rad。',
      '位置延迟为 '+N+' 步。第二步使用的位置为 '+past.toFixed(6)+' rad，速度取最新值。请求力矩为 '+P+' × (1 − '+past.toFixed(6)+') − '+D+' × '+v1.toFixed(3)+' ≈ '+next.toFixed(4)+' N·m。',
      '再次限幅，按同样顺序积分。第二步末速度为 '+((qs[2]-qs[1])/dt).toFixed(5)+' rad/s，角度为 '+qs[2].toFixed(7)+' rad。恒加速度解析解的位移与这套离散更新之间会有积分误差。'
    );
    const lo=Math.floor(Math.min(...qs)),hi=Math.max(2,Math.ceil(Math.max(...qs)));
    const y=angle=>228-180*(angle-lo)/(hi-lo);
    const compact=visual.clientWidth<510;
    const width=compact?360:640, left=compact?53:65, span=compact?277:500;
    a.svg.setAttribute('viewBox','0 0 '+width+' 290');
    a.svg.replaceChildren();
    axes(a.svg,left,48,span,180,'','关节角 q（rad）');
    label(a.svg,left+span/2-30,249,'时间（s）');
    for(let n=0;n<=4;n++){
      const angle=lo+(hi-lo)*n/4;
      label(a.svg,left-8,y(angle)+5,String(angle)).setAttribute('text-anchor','end');
    }
    for(let t=0;t<=3;t++)label(a.svg,left-3+span*t/3,249,String(t));
    if(lo<0)line(a.svg,left,y(0),left+span,y(0),'#a9bce1',1);
    line(a.svg,left,y(1),left+span,y(1),'#8aa1cc',2);
    path(a.svg,qs.map((angle,n)=>[left+n/600*span,y(angle)]),'#426fe0');
    label(a.svg,compact?18:left,278,'浅蓝线为 1 rad 目标，深蓝线为关节响应');
    const t=((qs.length-1)*dt).toFixed(3);
    const message=Math.abs(q)>5?'角度绝对值超过 5 rad，提前停止积分。':'阻尼比按无延迟、未饱和的线性模型计算。';
    a.result.textContent=`Kp=${P} N·m/rad，Kd=${D} N·m·s/rad，位置反馈延迟 ${delay.value} ms。无延迟阻尼比 ζ=${(D/(2*Math.sqrt(P))).toFixed(2)}。在 ${t} s 时，角度为 ${q.toFixed(3)} rad，共有 ${clipped} 步触发力矩限幅。${message}这里仅延迟位置反馈，速度反馈保持即时。`;
  };
  kp=slider(a.controls,'位置增益 Kp',5,120,1,45,draw);
  kd=slider(a.controls,'速度增益 Kd',0,30,.5,6,draw);
  delay=slider(a.controls,'位置反馈延迟（ms）',0,100,5,20,draw);
  draw();
  if('ResizeObserver' in window)new ResizeObserver(draw).observe(visual);
  return a.box;
}
function diffusion(){const a=frame('去噪生成：从噪声逐步靠近条件目标','用一维高斯分布的解析 score 观察迭代。它解释去噪方向，不复现论文的完整扩散采样器。');let goal,eta,noise,x=2.4,iter=0,history=[2.4];
const draw=()=>{if(!noise)return;a.svg.replaceChildren();axes(a.svg,65,50,500,170,'状态 x','条件密度（相对高度）');const X=v=>315+v*80;const pts=[];for(let n=0;n<=200;n++){const v=-3+n*.03;pts.push([X(v),220-160*Math.exp(-.5*((v-goal.value)/noise.value)**2)]);}path(a.svg,pts);dot(a.svg,X(x),220-160*Math.exp(-.5*((x-goal.value)/noise.value)**2),'#d58349',8);line(a.svg,X(goal.value),45,X(goal.value),220,'#9cb3df');label(a.svg,75,265,`迭代 ${iter} 次；橙点为当前样本`);a.result.textContent=`高斯 score ∂log p(x|μ)/∂x = (μ−x)/σ² = ${((goal.value-x)/noise.value**2).toFixed(3)}；更新 x←clip(x+η·score, −3, 3)，截断仅用于保持图示范围。当前 x=${x.toFixed(3)}，条件中心 μ=${goal.value.toFixed(2)}。步长太大会振荡或发散；实际扩散策略还需要噪声时间表、学习到的噪声/速度预测器，以及完整动作轨迹条件。`;};goal=slider(a.controls,'条件中心 μ',-1.5,1.5,.1,.3,draw);eta=slider(a.controls,'迭代步长 η',.01,.6,.01,.12,draw);noise=slider(a.controls,'条件分布标准差 σ',.4,1.5,.05,.8,draw);buttons(a,[['去噪一步',()=>{x=Math.max(-3,Math.min(3,x+eta.value*(goal.value-x)/noise.value**2));iter++;history.push(x);draw();}],['重置噪声',()=>{x=2.4;iter=0;history=[x];draw();}]]);draw();return a.box;}
function routing(){const a=frame('专家路由中的 token 筛选','共享分支处理所有 token，额外专家只处理预算内的高分 token。调节接触阶段，比较触觉 token 的排序变化。');let capacity,contact;
const draw=()=>{if(!contact)return;a.svg.replaceChildren();const scores=Array.from({length:16},(_,i)=>i<12 ? .2+.5*Math.abs(Math.sin(i*1.6+1)) : .15+contact.value*.8+(i-12)*.015);const budget=Math.ceil(capacity.value*16);const top=new Set(scores.map((s,i)=>[s,i]).sort((a,b)=>b[0]-a[0]).slice(0,budget).map(v=>v[1]));label(a.svg,35,35,'视觉 token（12 个）与触觉 token（4 个）');for(let i=0;i<16;i++){const x=35+i%8*73,y=65+Math.floor(i/8)*87;const r=svgEl('rect',{x,y,width:59,height:65,rx:11,fill:top.has(i)?'#dfe9ff':'#f0f3f8',stroke:top.has(i)?'#6289dd':'#d4dfef','stroke-width':top.has(i)?2:1});a.svg.append(r);label(a.svg,x+9,y+25,(i<12?'V':'T')+(i<12?i+1:i-11),true);label(a.svg,x+9,y+48,scores[i].toFixed(2));}label(a.svg,35,270,'蓝色描边：共享分支 + 额外专家；浅灰：共享分支');const tactile=[...top].filter(i=>i>=12).length;a.result.textContent=`预算 k=ceil(c·S)=ceil(${capacity.value.toFixed(4)}×16)=${budget}。额外专家处理 ${budget} 个 token，其中触觉 token ${tactile} 个；其余 token 仍经过共享分支。这里的分数由教学规则生成，用于说明 Top-k 竞争，不能解释为训练后网络的实际注意力。`;};capacity=slider(a.controls,'路由容量比例 c',.0625,1,.0625,.375,draw);contact=slider(a.controls,'接触阶段的触觉相关性',0,1,.05,.65,draw);draw();return a.box;}

function amp(){
  const lab=frame('AMP 判别器分数与风格奖励','按 AMP 原论文式（7）给一段状态转移打分。任务奖励固定为 0.6。把 D 从 0 调到 2，再调到 3，比较风格奖励。');
  const style=s=>Math.max(0,1-.25*(s-1)**2);
  const score=slider(lab.controls,'判别器分数 D',-2,4,.05,0,draw);
  const weight=slider(lab.controls,'风格权重',0,1,.05,.5,draw);
  function draw(){
    lab.svg.replaceChildren();
    axes(lab.svg,65,45,500,180,'D','奖励');
    const x=s=>65+(s+2)*500/6,y=r=>225-r*180;
    const total=s=>.6*(1-weight.value)+weight.value*style(s);
    for(const s of [-2,-1,0,1,2,3,4]){
      label(lab.svg,x(s),245,String(s)).setAttribute('text-anchor','middle');
      if(s===-1||s===1||s===3)line(lab.svg,x(s),45,x(s),225,'#b9c7df');
    }
    for(const v of [0,.5,1])label(lab.svg,53,y(v)+5,String(v)).setAttribute('text-anchor','end');
    const samples=Array.from({length:151},(_,i)=>-2+i*.04);
    path(lab.svg,samples.map(s=>[x(s),y(style(s))]),'#426fe0',3);
    path(lab.svg,samples.map(s=>[x(s),y(total(s))]),'#c27d41',3);
    const d=score.value,w=weight.value;
    dot(lab.svg,x(d),y(style(d)));
    dot(lab.svg,x(d),y(total(d)),'#c27d41');
    label(lab.svg,70,274,'蓝色为风格奖励，橙色为混合奖励。');
    lab.result.replaceChildren(el('strong','混合奖励 '+total(d).toFixed(4)),
      el('div','风格项 = max(0, 1 − ('+d.toFixed(2)+' − 1)² / 4) ≈ '+style(d).toFixed(4)),
      el('div','混合项 ≈ '+(1-w).toFixed(2)+' × 0.6 + '+w.toFixed(2)+' × '+style(d).toFixed(4)),
      el('div','D 是回归分数。D = 1 时风格奖励最高，D ≤ −1 或 D ≥ 3 时归零。这里的权重之和固定为 1。'));
  }
  draw();return lab.box;
}
function timing() {
  const lab=frame('物理步与策略周期','拖动步长和 decimation，观察每次策略更新覆盖的物理子步。');
  const preview=samplingPreview(lab.box,false);
  let dt,decimation;
  function draw(){
    if(!decimation)return;
    lab.svg.replaceChildren();
    const count=3*decimation.value;
    const gap=540/count;
    label(lab.svg,45,55,'蓝色：更新策略目标   灰色：推进一次物理步');
    for(let i=0;i<=count;i++){
      const x=45+i*gap;
      line(lab.svg,x,100,x,165,i%decimation.value===0?'#426fe0':'#c7d5e9',i%decimation.value===0?4:1);
      if(i%decimation.value===0)label(lab.svg,x,200,(i*dt.value).toFixed(1)+' ms');
    }
    const period=dt.value*decimation.value;preview(period);
    lab.result.textContent='物理频率 '+(1000/dt.value).toFixed(1)+' Hz。策略周期 '+period.toFixed(1)+' ms，策略频率 '+(1000/period).toFixed(1)+' Hz。';
  }
  dt=slider(lab.controls,'物理步长（ms）',1,10,.5,5,draw);
  decimation=slider(lab.controls,'Decimation',1,10,1,4,draw);
  draw();
  return lab.box;
}

function mapping() {
  const lab=frame('动作输出到目标角','对比训练运行时和导出运行时。固定默认角 0.1 rad，改变动作、缩放和输出误差。');
  const preview=bindB93(lab.box,{title:'比较左髋的目标角',joint:'left_hip_pitch',camera:'left',
    note:'取左髋俯仰为例，显示部署目标角。这里只映射一个输出，未把 23 或 29 维策略当成教学机器人的 31 维控制器。'});
  let action,scale,error;
  function draw(){
    if(!error)return;
    const reference=.1+scale.value*action.value;
    const deployed=.1+scale.value*(action.value+error.value);
    preview({angles:{left_hip_pitch:deployed},detail:'训练 '+(reference*180/Math.PI).toFixed(2)+'°　导出 '+(deployed*180/Math.PI).toFixed(2)+'°'});
    lab.svg.replaceChildren();
    line(lab.svg,45,146,595,146,'#9bacc9',2);
    const x=angle=>320+angle*310;
    for(const angle of [-.75,-.5,-.25,0,.25,.5,.75]){
      line(lab.svg,x(angle),138,x(angle),154);
      label(lab.svg,x(angle)-12,178,angle.toFixed(2));
    }
    dot(lab.svg,x(reference),126,'#426fe0');
    dot(lab.svg,x(deployed),103,'#bd7744');
    label(lab.svg,45,63,'蓝色：参考目标角   橙色：部署目标角');
    lab.result.textContent='参考 '+reference.toFixed(3)+' rad，部署 '+deployed.toFixed(3)+' rad，差值 '+(deployed-reference).toFixed(3)+' rad。';
  }
  action=slider(lab.controls,'参考动作',-1,1,.05,.8,draw);
  scale=slider(lab.controls,'动作缩放（rad）',.05,.6,.05,.25,draw);
  error=slider(lab.controls,'部署输出偏差',-.2,.2,.01,0,draw);
  draw();
  return lab.box;
}

function watchdog() {
  const lab=frame('距上帧反馈的时间与超时','把上一帧反馈的时间戳往前移，看它何时超过超时阈值。');
  const preview=samplingPreview(lab.box,true);
  let age,limit;
  function draw(){
    if(!limit)return;
    lab.svg.replaceChildren();
    const x=ms=>62+ms*5.2;
    const passed=age.value<=limit.value;preview(age.value,limit.value);
    line(lab.svg,x(0),145,x(100),145,'#9bacc9',2);
    line(lab.svg,x(limit.value),95,x(limit.value),200,'#bd7744',3);
    dot(lab.svg,x(age.value),145,passed?'#426fe0':'#b94746',9);
    label(lab.svg,62,70,'蓝点：距上帧反馈的时间   橙线：超时阈值');
    label(lab.svg,62,229,'0 ms');
    label(lab.svg,535,229,'100 ms');
    lab.result.textContent='距上帧反馈的时间 '+age.value+' ms，阈值 '+limit.value+' ms。'+(passed?'反馈在规定时限内。':'超时，运行时应进入配置的故障处理。');
  }
  age=slider(lab.controls,'距上帧反馈的时间（ms）',0,100,1,13,draw);
  limit=slider(lab.controls,'超时阈值（ms）',1,100,1,20,draw);
  draw();
  return lab.box;
}

function sysid() {
  const lab=frame('恒速与加速数据的参数辨识能力','蓝线是按已知参数生成的净力矩，橙色虚线是当前模型预测。固定黏性系数 b = 0.05 N·m·s/rad。切换激励，比较残差。');
  const modes=el('label',undefined,'lab-control');
  modes.append(el('span','测试激励'));
  const excitation=el('select');
  for(const [text,value] of [['双向恒速','steady'],['往返加减速','dynamic']]) {
    const option=el('option',text);
    option.value=value;
    excitation.append(option);
  }
  modes.append(excitation);
  lab.controls.append(modes);
  const preview=excitationPreview(lab.box);
  const explain=sampleSteps(lab,'从两帧力矩拆出惯量与摩擦');
  let inertia,friction;
  function draw(){
    if(!friction)return;
    const dynamic=excitation.value==='dynamic';preview(dynamic);
    const measured=[],predicted=[],samples=[];
    let squaredError=0;
    let count=0;
    for(let i=0;i<=120;i++){
      const t=i/120;
      const phase=2*Math.PI*t;
      const velocity=dynamic?2*Math.cos(phase):(t<.5?2:-2);
      if(Math.abs(velocity)<.05)continue;
      const acceleration=dynamic?-4*Math.PI*Math.sin(phase):0;
      const actual=.03*acceleration+.05*velocity+.4*Math.sign(velocity);
      const estimate=inertia.value*acceleration+.05*velocity+friction.value*Math.sign(velocity);
      if((dynamic&&(i===20||i===100))||(!dynamic&&(i===0||i===90)))samples.push({actual,acceleration,estimate});
      measured.push([55+530*t,138-70*actual]);
      predicted.push([55+530*t,138-70*estimate]);
      squaredError+=(estimate-actual)**2;
      count++;
    }
    lab.svg.replaceChildren();
    axes(lab.svg,55,42,530,190,'t / s','净扭矩（N·m）');
    for(const t of [0,.25,.5,.75,1])label(lab.svg,55+530*t,258,String(t)).setAttribute('text-anchor','middle');
    line(lab.svg,55,138,585,138,'#a9bce1');
    label(lab.svg,29,143,'0');
    path(lab.svg,measured,'#426fe0',4);
    path(lab.svg,predicted,'#be7541',2,true);
    const [left,right]=samples;
    if(dynamic){
      const da=right.acceleration-left.acceleration,diff=right.actual-left.actual;
      explain(
        '设 t 的单位为秒。角速度为 2 cos(2πt)，对时间求导得角加速度 −4π sin(2πt)。取第 1/6 秒和第 5/6 秒，两次速度都为 +1 rad/s，加速度分别约为 −10.883 和 +10.883 rad/s²。',
        '同速同向时，模型中的黏性和库仑摩擦相同。后一次力矩减去前一次，就只剩 J 乘加速度差。蓝线两点为 '+left.actual.toFixed(4)+' 和 '+right.actual.toFixed(4)+' N·m。',
        'J = 力矩差 / 加速度差 ≈ '+diff.toFixed(4)+' / '+da.toFixed(4)+' = '+(diff/da).toFixed(3)+' kg·m²。两点取平均可消掉惯性项，剩下 0.450 N·m。再减去 0.05 × 1，得库仑摩擦 0.400 N·m。',
        '橙线当前预测为 '+left.estimate.toFixed(4)+' 和 '+right.estimate.toFixed(4)+' N·m。两点的差值主要检验惯量，均值检验同向摩擦。这个结论要求位置相关的重力、外载和偏置已扣除。'
      );
    }else{
      explain(
        '取两个稳速段，速度分别为 +2、−2 rad/s，角加速度都为 0。净力矩中的 Jα 恒为 0，任意惯量都会给出相同预测。',
        '蓝线正向为 '+left.actual.toFixed(2)+' N·m，反向为 '+right.actual.toFixed(2)+' N·m。正向减反向再除以 2，消去恒定偏置，得到 2b + Fc = 0.50 N·m。',
        '已知 b = 0.05，得 Fc = 0.50 − 2 × 0.05 = 0.40 N·m。若 b 也未知，一种速率的正反向数据不能分开 b 与 Fc，还需要另一档速率。',
        '当前模型正向预测为 '+left.estimate.toFixed(3)+' N·m。把库仑摩擦调到 0.40，再改变惯量，看误差是否变化。'
      );
    }
    lab.result.textContent='扭矩 RMSE '+Math.sqrt(squaredError/count).toFixed(3)+' N·m。'+(dynamic?'加速度非零，改变惯量会改变预测曲线。':'只显示两个方向的恒速段，换向不纳入计算。改变惯量不会影响该段预测。');
  }
  inertia=slider(lab.controls,'模型惯量（kg·m²）',.01,.07,.005,.05,draw);
  friction=slider(lab.controls,'模型库仑摩擦（N·m）',.1,.7,.05,.25,draw);
  excitation.addEventListener('change',draw);
  draw();
  return lab.box;
}

function vectorArrow(svg, x, y, dx, dy, color, name, offset=0) {
  const length=Math.hypot(dx,dy);
  if(length<.01)return;
  line(svg,x,y,x+dx,y+dy,color,2.6);
  const ux=dx/length, uy=dy/length;
  path(svg,[[x+dx-9*ux-4*uy,y+dy-9*uy+4*ux],[x+dx,y+dy],
    [x+dx-9*ux+4*uy,y+dy-9*uy-4*ux]],color,2.6);
  const caption=label(svg,x+dx+8,y+dy+offset,name);
  caption.style.fill=color;
}

function imuProjection() {
  const lab=frame('重力、比力与安装角','左边是机体系里的重力方向，右边是 IMU 坐标系里的原始比力。两幅图都以本地 +x、+z 为坐标轴。');
  const preview=bindB93(lab.box,{title:'区分机身俯仰和传感器安装角',camera:'left',note:'整机绕基座 y 轴转动。传感器安装误差只改变传感器系读数，不会改变机身姿态。'});
  let pitch,mount,accel;
  const rad=deg=>deg*Math.PI/180;
  const triple=(x,z)=>'['+[x,0,z].map(v=>(Math.abs(v)<.0005?0:v).toFixed(3)).join(', ')+']';
  function draw(){
    if(!accel)return;
    const body=rad(pitch.value);
    const sensor=rad(pitch.value+mount.value);
    const gravityX=Math.sin(body),gravityZ=-Math.cos(body);
    preview({rot:[0,body,0],detail:'机身 '+pitch.value+'°　传感器 '+(pitch.value+mount.value)+'°'});
    const forceX=accel.value*Math.cos(sensor)-9.81*Math.sin(sensor);
    const forceZ=accel.value*Math.sin(sensor)+9.81*Math.cos(sensor);
    lab.svg.replaceChildren();
    for(const [x,title] of [[160,'机体系 B · 单位重力投影'],[465,'传感器系 S · 原始比力']]){
      label(lab.svg,x-100,35,title,true);
      line(lab.svg,x-100,142,x+103,142);
      line(lab.svg,x,50,x,239);
      label(lab.svg,x+106,145,'+x');
      label(lab.svg,x+7,60,'+z');
      dot(lab.svg,x,142,'#8092af',3);
    }
    vectorArrow(lab.svg,160,142,76*gravityX,-76*gravityZ,'#3561c3','ĝ',7);
    vectorArrow(lab.svg,465,142,7*forceX,-7*forceZ,'#af571f','f',4);
    label(lab.svg,40,268,'绕 +y 为机头下俯。平移加速度沿世界 +x，忽略 IMU 力臂。');
    lab.result.textContent='策略重力投影 '+triple(gravityX,gravityZ)+'。传感器比力 '+triple(forceX,forceZ)+' m/s²。';
  }
  pitch=slider(lab.controls,'机身俯仰（正值机头下俯，°）',-60,60,1,0,draw);
  mount=slider(lab.controls,'IMU 相对机身俯仰（°）',-90,90,1,0,draw);
  accel=slider(lab.controls,'世界前向加速度（m/s²）',-4,4,.1,0,draw);
  buttons(lab,[
    ['水平静止',()=>preset(0,0,0)],
    ['下俯 30°',()=>preset(30,0,0)],
    ['水平向前加速',()=>preset(0,0,3)],
  ]);
  function preset(p,m,a){
    for(const [control,value] of [[pitch,p],[mount,m],[accel,a]]){
      control.input.value=value;
      control.output.value=String(value);
    }
    draw();
  }
  draw();
  return lab.box;
}

function imuFusion() {
  const lab=frame('零偏漂移与互补滤波','机身始终水平。第 2 到 4 秒有恒定前向加速度。比较陀螺积分、加速度计推算和互补滤波。');
  const preview=bindB93(lab.box,{title:'第 4 秒的融合姿态',camera:'left',note:'真实机身保持水平。模型显示滤波器估计的俯仰角，偏转来自估计误差。'});
  let bias,accel,timeConstant;
  function draw(){
    if(!timeConstant)return;
    const dt=.02, alpha=Math.exp(-dt/timeConstant.value);
    const gyro=[],tilt=[],fused=[];
    let estimate=0, pulseEstimate=0;
    const falsePitch=-Math.atan2(accel.value,9.81)*180/Math.PI;
    const max=Math.max(5,Math.abs(falsePitch),Math.abs(bias.value)*10);
    const y=value=>139-value/max*88;
    for(let i=0;i<=500;i++){
      const t=i*dt, aPitch=t>=2&&t<4?falsePitch:0;
      if(i>0)estimate=alpha*(estimate+bias.value*dt)+(1-alpha)*aPitch;
      if(i===200)pulseEstimate=estimate;
      const x=55+t*53;
      gyro.push([x,y(bias.value*t)]);
      tilt.push([x,y(aPitch)]);
      fused.push([x,y(estimate)]);
    }
    lab.svg.replaceChildren();
    preview({rot:[0,pulseEstimate*Math.PI/180,0]});
    axes(lab.svg,55,45,530,182,'时间 s','俯仰 °');
    line(lab.svg,55,y(0),585,y(0),'#8a9abd');
    for(const value of [-max,0,max])label(lab.svg,9,y(value)+4,value.toFixed(1));
    for(const t of [0,2,4,6,8,10])label(lab.svg,51+t*53,247,String(t));
    path(lab.svg,gyro,'#a34a47',2);
    path(lab.svg,tilt,'#af571f',2,true);
    path(lab.svg,fused,'#3561c3',3);
    label(lab.svg,55,270,'红：陀螺积分   橙：加速度计推算   蓝：互补滤波');
    lab.result.textContent='10 秒陀螺积分 '+(bias.value*10).toFixed(2)+'°。加速段的加速度计假俯仰 '+falsePitch.toFixed(2)+'°，互补滤波在 4 秒时为 '+pulseEstimate.toFixed(2)+'°。';
  }
  bias=slider(lab.controls,'陀螺零偏（°/s）',-2,2,.05,.35,draw);
  accel=slider(lab.controls,'前向加速度（m/s²）',0,4,.1,2,draw);
  timeConstant=slider(lab.controls,'滤波时间常数（s）',.1,5,.1,1,draw);
  draw();
  return lab.box;
}

function capture() {
  const lab=frame('质心速度与理想支撑点','蓝线为示意支撑范围。改变质心高度和速度，查看发散分量是否落在范围内。');
  const preview=capturePreview(lab.box);
  let height,velocity;
  function draw(){
    if(!velocity)return;
    const xi=velocity.value/Math.sqrt(9.81/height.value);preview(height.value,velocity.value);
    const position=v=>320+530*v;
    lab.svg.replaceChildren();
    line(lab.svg,55,154,585,154,'#a6b2c8',2);
    line(lab.svg,position(-.1),154,position(.1),154,'#426fe0',12);
    dot(lab.svg,position(xi),154,'#b75737',8);
    label(lab.svg,63,60,'质心横坐标固定为 0，示意支撑区间 ±0.10 m');
    label(lab.svg,position(xi)-26,125,'ξ '+xi.toFixed(3));
    label(lab.svg,68,202,'−0.5 m');
    label(lab.svg,306,202,'0');
    label(lab.svg,535,202,'+0.5 m');
    lab.result.textContent='发散分量 ξ = '+xi.toFixed(3)+' m。'+(Math.abs(xi)<=.1?'位于示意支撑范围内。':'超出示意支撑范围，可比较换步后的支撑位置。');
  }
  height=slider(lab.controls,'质心高度（m）',.4,1.2,.05,.8,draw);
  velocity=slider(lab.controls,'质心速度（m/s）',-1,1,.05,.4,draw);
  draw();
  return lab.box;
}

function kalman() {
  const lab=frame('测量越不可信，估计越接近预测','固定预测值 1.0、测量值 1.3。分别调整预测方差和测量方差，比较滤波结果。');
  const preview=bindB93(lab.box,{title:'把标量估计用在左膝',camera:'left',joint:'left_knee_pitch',note:'将上面的标量视作弧度。预测 1.0 rad，测量 1.3 rad，模型显示更新后的角度。'});
  let predictedVariance,measurementVariance;
  function draw(){
    if(!measurementVariance)return;
    const gain=predictedVariance.value/(predictedVariance.value+measurementVariance.value);
    const estimate=1+.3*gain;preview({angles:{left_knee_pitch:estimate},detail:'卡尔曼增益 '+gain.toFixed(3)});
    const x=value=>70+(value-.9)*1200;
    lab.svg.replaceChildren();
    line(lab.svg,70,146,550,146,'#a6b2c8',2);
    dot(lab.svg,x(1),146,'#426fe0',7);
    dot(lab.svg,x(1.3),146,'#b75737',7);
    dot(lab.svg,x(estimate),111,'#1d785b',8);
    line(lab.svg,x(estimate),119,x(estimate),146,'#1d785b',2);
    label(lab.svg,x(1)-34,179,'预测 1.0');
    label(lab.svg,x(1.3)-34,179,'测量 1.3');
    label(lab.svg,x(estimate)-45,85,'更新 '+estimate.toFixed(3));
    lab.result.textContent='增益 K = '+gain.toFixed(3)+'，更新估计 '+estimate.toFixed(3)+'，更新方差 '+((1-gain)*predictedVariance.value).toFixed(4)+'。';
  }
  predictedVariance=slider(lab.controls,'预测方差',.005,.15,.005,.04,draw);
  measurementVariance=slider(lab.controls,'测量噪声方差',.005,.15,.005,.01,draw);
  draw();
  return lab.box;
}

function rotoLimits() {
  const lab=frame('踝关节的单轴限位与组合限位','每轴范围为 ±0.50 rad，另加 |pitch + roll| ≤ 0.40、|pitch − roll| ≤ 0.40。');
  const preview=bindB93(lab.box,{title:'对照教学机器人踝关节的独立限位',joint:'left_ankle_pitch',camera:'angle',focus:[.06,.13,.17],distance:1.38,note:'上图菱形是教学联动约束。下图只按教学机器人 URDF 的输出轴显示，不推断真实闭链可达域。'});
  let pitch,roll;
  function draw(){
    if(!roll)return;
    const x=v=>310+175*v,y=v=>140-175*v;
    const p=pitch.value,r=roll.value;preview({angles:{left_ankle_pitch:p,left_ankle_roll:r}});
    const allowed=Math.abs(p+r)<=.4000001&&Math.abs(p-r)<=.4000001;
    lab.svg.replaceChildren();
    lab.svg.append(svgEl('rect',{x:x(-.5),y:y(.5),width:175,height:175,fill:'#edf1f8',stroke:'#91a5ca'}));
    const points=[[-.4,0],[0,.4],[.4,0],[0,-.4]].map(([a,b])=>[x(a),y(b)].join(',')).join(' ');
    lab.svg.append(svgEl('polygon',{points,fill:'#cfecdf',stroke:'#29765c','stroke-width':2}));
    line(lab.svg,x(-.53),y(0),x(.53),y(0),'#94a4bf');
    line(lab.svg,x(0),y(-.53),x(0),y(.53),'#94a4bf');
    label(lab.svg,x(.55),y(0)+5,'pitch');
    label(lab.svg,x(0)+8,y(.55),'roll');
    dot(lab.svg,x(p),y(r),allowed?'#1d785b':'#b04732',7);
    label(lab.svg,174,260,'灰色：单轴范围    绿色：加入联动约束后的区域');
    const format=v=>(Math.abs(v)<.005?0:v).toFixed(2);
    lab.result.textContent='pitch + roll = '+format(p+r)+'，pitch − roll = '+format(p-r)+'。'+(allowed?'满足示例中的联合约束。':'单轴均合规，但超出联合可行域。');
  }
  pitch=slider(lab.controls,'踝 pitch（rad）',-.5,.5,.01,.3,draw);
  roll=slider(lab.controls,'踝 roll（rad）',-.5,.5,.01,.3,draw);
  draw();
  return lab.box;
}
