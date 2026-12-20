import {comparison} from './b93-transfer.js?v=6';
import {DEG,pose,transmission} from './ankle-math.js?v=ank1';
import {poseFigure} from './policy-figure.js?v=obs1';
import {cards} from './gait.js?v=edit1';
import {selfTest} from './response-labs.js?v=edit1';
import {axis,base,controls,names,presets,q0,response,seconds,simulate,csv} from './twin-math.js?v=eng1';

const tex=String.raw;
const fmt=(x,n=3)=>Number(x.toFixed(n)).toString().replace('-','−');
const xy=(x,y)=>x.toFixed(2)+','+y.toFixed(2);
function svg(tag,attrs={},text){
  const s=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const k in attrs)s.setAttribute(k,attrs[k]);
  if(text!==undefined)s.textContent=text;
  return s;
}
const color=name=>'var(--tw-'+name+')';
const stroke=(x1,y1,x2,y2,name='grid',width=1)=>svg('line',{x1,y1,x2,y2,stroke:color(name),'stroke-width':width});
const label=(x,y,t,anchor='middle')=>svg('text',{x,y,fill:color('muted'),'text-anchor':anchor,'font-size':12},t);
const path=(points,name,dash='none')=>svg('path',{d:'M'+points.join('L'),stroke:color(name),fill:'none','stroke-width':2,'stroke-linejoin':'round','stroke-dasharray':dash});
const graph=(height,title)=>svg('svg',{viewBox:'0 0 430 '+height,role:'img','aria-label':title});

// A bookmark contains only numerical controls and a frame index. Always recompute
// the trajectory from the same initial conditions, and never auto-start playback.
const bookmarkKey='notes-twin-v1';
function readBookmark(){
  try{
    if(new URLSearchParams(location.search).get('resume')!=='1')return;
    const {config,j,k,rate,view,f}=JSON.parse(localStorage.getItem(bookmarkKey));
    const {dof,hz,policy,ground}=config;
    if(![23,29].includes(dof)||![200,400].includes(hz)||![25,50,100].includes(policy)||typeof ground!=='boolean')return;
    const c={dof,hz,policy,ground};
    for(const [key,,lo,hi,step] of controls){
      const v=config[key],ticks=(v-lo)/step;
      if(!Number.isFinite(v)||v<lo||v>hi||Math.abs(ticks-Math.round(ticks))>1e-8)return;
      c[key]=v;
    }
    if(!Number.isInteger(j)||j<0||j>=dof||!Number.isInteger(k)||k<0||k>seconds*hz||
      ![.1,.5,1].includes(rate)||![0,1,2,3].includes(view)||!Number.isInteger(2*f)||f<.5||f>50||!Number.isFinite(f))return;
    return {c,j,k,rate,view,f};
  }catch{}
}

// Both plots share the same cursor. The nominal command and the delayed command are held steps.
function recorder(){
  const plot=graph(228,'上方是目标、延迟后目标和实际角度，下方是限幅后的驱动力矩。横轴为仿真秒数。');
  const X=t=>48+91*t;
  let lines,live=[];
  function prepare({rows,c},j){
    plot.replaceChildren();
    for(let t=0;t<=seconds;t++)plot.append(stroke(X(t),19,X(t),202),label(X(t),222,t));
    const curves=[r=>r.decision.desired[j],r=>r.target[j],r=>r.q[j],r=>r.tau[j]];
    const values=curves.map(f=>rows.map(f));
    const lo=Math.min(...values[0],...values[1],...values[2]),hi=Math.max(...values[0],...values[1],...values[2]);
    const mid=(lo+hi)/2,gap=Math.max((hi-lo)*.56,.015);
    const angle=x=>69-(x-mid)*46/gap,torque=x=>173-x*27/c.cap;
    plot.append(label(4,12,'rad','start'),label(4,139,'N·m','start'),label(427,222,'s'));
    for(const sign of [-1,0,1]){
      const b=mid+sign*gap,a=sign*c.cap;
      plot.append(stroke(48,angle(b),412,angle(b)),label(43,angle(b)+4,fmt(b,3),'end'),
        stroke(48,torque(a),412,torque(a)),label(43,torque(a)+4,fmt(a),'end'));
    }
    const points=[],colors=['purple','teal','blue','coral'];
    for(let n=0;n<4;n++){
      const Y=n===3?torque:angle,d=[];
      rows.forEach((row,k)=>{
        const x=X(row.time),y=Y(values[n][k]);
        if(n<2&&k&&values[n][k]!==values[n][k-1])d.push(xy(x,Y(values[n][k-1])));
        d.push(xy(x,y));
      });
      plot.append(path(d,colors[n],['4 4','8 3','none','none'][n]));
      const dot=svg('circle',{r:3.5,fill:color(colors[n]),stroke:color('card'),'stroke-width':1});
      points.push({dot,Y,value:values[n]});
    }
    live=points;lines=stroke(48,17,48,205,'ink',1.1);
    plot.append(lines,...points.map(p=>p.dot));
  }
  function mark(row){
    const x=X(row.time);
    lines.setAttribute('x1',x);lines.setAttribute('x2',x);
    for(const p of live){p.dot.setAttribute('cx',x);p.dot.setAttribute('cy',p.Y(p.value[row.k]));}
  }
  return {plot,prepare,mark};
}

export function renderTwin({section,link,el,meta}){
  const chapter=(id,title)=>{const s=section(id,title);s.classList.add('tw-chapter');return s;};
  const p=(s,...lines)=>s.append(...lines.map(t=>el('p',t)));
  const eq=(s,...lines)=>lines.forEach(t=>{const n=el('div',t,'math-display');n.dataset.tex=t;s.append(n);});
  const box=cls=>el('div',undefined,'tw-'+cls);
  function button(text,fn,cls){
    const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;
  }
  function select(name,choices,initial,change){
    const node=el('select');node.setAttribute('aria-label',name);
    for(const [value,title] of choices)node.add(new Option(title,String(value)));
    node.value=initial;node.onchange=()=>change(+node.value);
    return node;
  }
  function range(name,min,max,step,unit,change){
    const root=el('label',undefined,'tw-range'),input=el('input'),out=el('span');
    Object.assign(input,{type:'range',min,max,step});input.setAttribute('aria-label',name);
    root.append(el('span',name),out,input);
    function set(v){input.value=v;out.textContent=fmt(v,4)+(unit?' '+unit:'');}
    input.oninput=()=>{set(input.valueAsNumber);change(input.valueAsNumber);};
    return {root,set,input,out};
  }
  function stats(labels,kind='stats'){
    const root=box(kind);
    const entries=labels.map(l=>{const cell=box('stat'),value=el('b');cell.append(el('small',l),value);root.append(cell);return value;});
    return {root,set:v=>entries.forEach((e,i)=>e.textContent=v[i]),entries};
  }
  meta.append(link('机器人实验','#lab'),link('逐列读观测','#trace'),link('离散频响','#model'),link('故障练习','#experiments'));
  const lab=chapter('lab','策略动作、足底接触与关节反馈');
  p(lab,'先点「播放」，再把时间拖到起点，单步看左膝。四秒钟内的机器人、足底载荷与曲线由同一次积分生成。这里把骨盆固定在台架上，速度指令只驱动踏步动作。不能从这组读数推断整机能站稳或能走多快。');
  const saved=readBookmark();
  let {j=9,k=240,rate=.5,view=0,f=5}=saved||{};
  let run,timer=0,lastDraw=0;
  const root=box('shell'),bar=box('bar'),scene=box('scene'),left=box('base'),right=box('base'),cases=box('bar');
  const figure=poseFigure(),chart=recorder(),stamp=el('b'),clock=el('span',undefined,'tw-muted');
  const step=button('+1 子步',()=>seek(k+1)),policy=button('下一拍',()=>seek(run.rows[k].tick+run.R));
  const play=button('播放',toggle,'tw-main');
  bar.append(play,button('回到 0',()=>seek(0)),step,policy,
    select('播放速度',[[.1,'0.1×'],[.5,'0.5×'],[1,'1×']],rate,v=>{stop();rate=v;}),stamp);
  const timeline=range('回放时间',0,seconds*200,1,'',v=>seek(v));
  timeline.root.classList.add('tw-time');
  const dof=select('轴数',[[29,'29 轴'],[23,'23 轴']],29,v=>adjust({dof:v}));
  const choose=select('查看关节',[],j,v=>{j=v;redraw();});
  const selectors=box('bar');
  const turnView=button('转动视角',()=>{view=(view+1)%4;draw();});
  selectors.append(dof,choose,turnView);
  const feet=box('feet');
  const feetRead=['左脚','右脚'].map(name=>{
    const unit=box('foot'),dots=box('pads'),title=el('b'),note=el('small'),pads=[];
    for(let i=0;i<4;i++){const dot=el('i');dots.append(dot);pads.push(dot);}
    dots.setAttribute('aria-hidden','true');unit.append(dots,title,note);feet.append(unit);
    return (f,ground)=>{
      title.textContent=name+' '+fmt(f.normal,1)+' N';
      note.textContent=!ground?'悬空试验':f.normal>0?'滑速 '+fmt(f.slip,2)+' m/s':'无载';
      f.pads.forEach(({F},i)=>{pads[i].style.opacity=F[2]>0?Math.min(1,.32+F[2]/25):.1;});
    };
  });
  left.append(selectors,figure.svg,feet);
  const sendPose=comparison(figure.svg,turnView);
  const angleRead=stats(['策略目标','送入 PD','实际角度','驱动力矩'],'legend');
  const metrics=stats(['目标误差 RMS','力矩饱和率','最大切向速率']);
  const flags=el('span',undefined,'tw-flag'),trace=el('small');
  right.append(angleRead.root,chart.plot,flags,trace);
  scene.append(left,right);
  for(const [n,change] of presets)cases.append(button(n,()=>{
    const pick=n==='装歪 IMU'||n==='踝端越界'?13:n==='低摩擦横移'?3:9;
    j=pick;k=n==='踝端越界'?37:Math.round(1.2*base.hz);reload({...base,...change,dof:run.c.dof});
  }));
  const settings=box('settings'),switches=box('bar');
  const ph=select('策略频率',[25,50,100].map(v=>[v,'策略 '+v+' Hz']),50,v=>adjust({policy:v}));
  const hz=select('物理频率',[200,400].map(v=>[v,'物理 '+v+' Hz']),200,v=>adjust({hz:v}));
  const floor=select('软地面',[[1,'软地面开启'],[0,'关闭地面力']],1,v=>adjust({ground:!!v}));
  switches.append(ph,hz,floor);
  const sliders=controls.map(([key,...args])=>{
    const s=range(...args,v=>{adjust({[key]:v});});
    settings.append(s.root);return [key,s];
  });
  const log=box('bar');
  log.append(button('导出选中轴 CSV',()=>{
    stop();
    const url=URL.createObjectURL(new Blob([csv(run,j)],{type:'text/csv;charset=utf-8'}));
    const a=el('a');a.href=url;a.download='twin_'+axis[j]+'_'+run.c.delay+'ms.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }),link('对比两份日志','read.html?course=acceptance#simulation'),link('看输入和动作','#trace'));
  const linkage=box('linkage'),jointStatus=el('b'),jointReport=el('small');
  linkage.append(jointStatus,jointReport,link('核对推杆几何','read.html?course=parallel-ankle#mechanism'));
  root.append(cases,bar,scene,timeline.root,clock,linkage,el('b','整段统计 · 当前关节与双足','tw-caption'),metrics.root,
    el('b','改参数后从相同初值重算，保留当前时刻','tw-caption'),switches,settings,log);
  lab.append(root);
  p(lab,'橙点标记选中轴，青色虚线指向延迟后送入 PD 的姿态。每只脚有四块测力垫，上排是前掌，颜色越深法向力越大。地面网格只作参照，实际接触由四个角点的高度和速度判定。',
    '角度用 rad，驱动力矩用 N·m。曲线的竖线标出当前子步。整段统计按四秒内的物理区间计算，RMS 比较延迟前的策略目标与反馈。切向速率取双脚所有受压垫中最快的一块。预设会重置增益、频率和命令，保留轴数。除「踝端越界」跳到 185 ms 外，其余预设跳到 1.2 s。');

  p(lab,'另做一次独立的并联踝试算。假设这条左踝的轴向、零位与并联课的 G1 几何一致，用送入 PD 的目标算 A/B 角，再用当前姿态的传动雅可比把实际驱动力矩映射到两台电机。仅检查模型几何与每台 ±25 N·m 的静态上限。此处的上限独立于台架关节的限幅。试算不干预积分，也不表示所选 23 或 29 轴机器人实际采用这一机构。');
  const traceChapter=chapter('trace','策略采样时刻的观测与动作');
  const bus=box('shell'),header=el('b'),obs=stats(['前进 m/s','横移 m/s','转向 rad/s','机身投影 gₓ'],'inputs');
  const mixer=box('mixer'),highlight=el('b'),detail=el('small'),picker=box('picker');
  const terms=['步态特征','惯导修正','位置反馈','速度反馈','上次动作'].map(title=>{
    const row=box('term'),key=el('span',title),bar=box('track'),fill=el('i'),number=el('b');
    bar.append(fill);row.append(key,bar,number);mixer.append(row);
    return v=>{fill.style.width=Math.min(50,Math.abs(v)*20)+'%';fill.style.left=v<0?'auto':'50%';
      fill.style.right=v<0?'50%':'auto';fill.style.backgroundColor=color(v<0?'coral':'blue');number.textContent=fmt(v,4);};
  });
  picker.setAttribute('aria-label','选择动作分量');
  const seekHere=range('同一时间轴',0,seconds*200,1,'',v=>seek(v));
  bus.append(header,seekHere.root,obs.root,detail,mixer,highlight,el('small','点下方动作切换跟踪轴。蓝为正值，橙为负值。'),picker,link('回到机器人','#lab'));
  traceChapter.append(bus);
  p(traceChapter,'29 轴沿用策略课的关节次序，23 轴按左腿 6、右腿 6、腰 3、左臂 4、右臂 4 重排，腕关节固定。动作格和 q 编号从 0 开始。切换轴数时按名字保留关节，若当前选的是腕则回到左膝。',
    '本实验使用手工指定权重的单层 tanh 策略，输入为一帧陀螺仪、单位重力、速度指令、步态正余弦、相对关节角、关节速度和上次动作。共 11 + 3N 维。策略课的多帧 MLP 有另一套输入布局，两者不能互换权重。');
  eq(traceChapter,tex`X=[\omega_{3},\,g_{3},\,c_{3},\,\sin\phi,\,\cos\phi,\,q-q_0,\,\dot q,\,a_{\rm prev}]`,
    tex`a_j=\tanh(d_j+i_j-0.24(q_j-q_{0,j})-0.018\dot q_j+0.10a_{{\rm prev},j})`,
    tex`r_j=q_{0,j}+s a_j`);
  p(traceChapter,'d 是由速度指令和相位构造的步态特征，i 是重力投影及角速度的线性修正。角度用 rad、角速度用 rad/s，反馈系数带相应倒数单位。命令以 m/s 和 rad/s 的数值输入，节律固定每秒一轮。上图每条半边对应贡献 2.5。',
    '例如左膝，取指令各自除以 1 m/s、1 m/s、2 rad/s 后的向量长度，上限截为 1，记作 m。它的 d = m(1.45 max(0,cos φ) − 0.48)，i = 0。默认参数在 0 s 有 m = 0.8，d = 0.776，所以动作约 0.6504，策略目标 0.5626 rad。目标到 25 ms 才进入 PD。这之前地面弹力已经能改变关节读数。',
    'IMU 装在腰上方。姿态按偏航、横滚、俯仰顺序旋转，再绕传感器局部 y 轴加入安装误差。初始姿态下装歪 12°，重力的 x 分量就从 0 变成 0.208。这个偏差通过 i 直接影响踝俯仰。');
  cards(traceChapter,link,[['换成多帧 MLP','read.html?course=policy-io#tensor'],['验证外参','read.html?course=humanoid-imu#quaternion']]);


  const model=chapter('model','目标延迟对 PD 跟踪的影响');
  const responseCard=box('shell'),read=stats(['位置增益','速度增益','目标延迟','物理步长'],'inputs');
  const probe=range('正弦探针',.5,50,.5,'Hz',v=>{f=v;plotFrequency();});
  const bode=graph(258,'0.5 至 50 Hz，蓝色是位置跟踪幅值，绿色是连续相位，竖线对应探针频率。');
  const frequencyStats=stats(['幅值 dB','连续相位 °','其中纯延迟 °']),freqNote=el('small');
  responseCard.append(read.root,bode,probe.root,frequencyStats.root,freqNote,link('回到上方调整延迟','#lab'));
  model.append(responseCard);
  p(model,'上图把同组参数下的一台关节单独取出。忽略接触和饱和，直接按物理频率输入小正弦目标，计算离散闭环位置跟踪。这里没有外层策略反馈，也没有把慢速策略信号的保持效应混入电机频响。蓝线读增益，绿线读连续相位。');
  model.append(el('h3','从控制时钟写出离散方程'));
  eq(model,tex`R=f_{\rm phys}/f_{\rm policy},\qquad h=1/f_{\rm phys},\qquad D=T/h`,
    tex`u_k=r_{k-D},\qquad\tau_k=\operatorname{clip}\big(K_p(u_k-q_k)-K_d v_k,\,-L,L\big)`,
    tex`v_{k+1}=v_k+\tfrac hI(\tau_k+\tau_{{\rm floor},k}-b v_k),\qquad q_{k+1}=q_k+h v_{k+1}`);
  p(model,'R 个物理步重算一次策略，中间保持 r。延迟队列初值全部为 q₀。每个物理步用最新的 q 和 v 重算力矩，再先更新速度、后更新位置。所有轴的等效惯量 I = 0.25 kg·m²，黏性阻尼 b = 0.45 N·m·s/rad，L 是驱动力矩上限。');
  model.append(el('h3','把地面力送回关节'));
  p(model,'每腿从髋到膝长 0.39 m，膝到踝长 0.38 m，髋比固定骨盆低 0.02 m。脚底位于踝局部 z = −0.08 m，角点的 x 取 0.17 或 −0.07 m，y 取 ±0.058 m。初始髋、膝、踝俯仰角为 −0.2、0.4、−0.2 rad，四角均预压 3 mm，每垫初始法向力 3.6 N。');
  eq(model,tex`J_{\ell,j}=n_j\times(p_\ell-o_j),\qquad v_\ell=J_\ell\dot q,\qquad \tau_{\rm floor}=\sum_\ell J_\ell^\top F_\ell`,
    tex`N=\begin{cases}\max(0,-1200\delta-12v_z),&\delta<0\\0,&\delta\ge0\end{cases}`,
    tex`F_t=-\mu N\tanh(\|v_t\|/0.12)\,\frac{v_t}{\|v_t\|}`);
  p(model,'n 和 o 是这条支链上关节的世界系轴向和轴心。δ 是垫片相对平面的有符号间隙，单位 m。法向刚度 1200 N/m，阻尼 12 N·s/m。切向速度为零时摩擦取零，非零时方向与滑动相反，过渡速率为 0.12 m/s。两脚载荷之和无需等于体重，台架约束承担支承。');
  model.append(el('h3','用正弦响应复核延迟'));
  eq(model,tex`v_k=(q_k-q_{k-1})/h,\qquad z=e^{\mathrm i 2\pi f h}`,
    tex`\frac{Q}{R_{\rm ref}}=\frac{K_p z^{-D}}{K_p+I(z+z^{-1}-2)/h^2+(K_d+b)(1-z^{-1})/h}`);
  p(model,'取消地面载荷和力矩截断，将 v 的差分表达代回离散方程。把下一拍写成 zQ，上一拍写成 Q/z，整理即得到上式。纯目标延迟只在分子中，幅值保持不变，相位额外减少 360 f T 度。把延迟放进测量反馈或力矩通路会得到不同的分母。',
    '这组位置跟踪曲线不能直接读取开环稳定裕度。简化台架也没有连杆重量、完整质量矩阵、齿隙、转子电气动力学、足部碰撞网格、关节止挡和保护逻辑。软垫压入较大时要检查模型假设，不应把读数当成真实行程。');
  cards(model,link,[['比较伯德图','read.html?course=bode#bode-lab'],['刚体动力学','read.html?course=dynamics#lab'],['足底与平衡','read.html?course=balance#lab'],
    ['Modern Robotics · 雅可比与力','https://modernrobotics.northwestern.edu/nu-gm-book-resource/5-2-statics-of-open-chains/'],
    ['本页数值实现','https://github.com/luckyeven/luckyeven.github.io/blob/main/docs/twin-math.js']]);

  const tasks=chapter('experiments','四组对照实验');
  for(const [title,desc] of [
    ['只改延迟，找第一处差异','选「原地踏步」，导出左膝 CSV。再选「60 ms 延迟」，再导出同一轴。对齐两个文件，25 ms 时第一份目标已送达，第二份还在用零位队列。两份记录在该时刻的位置仍然相同，差异在下一个物理步显现。验收课中把 B 校时设为 0 ms，命令容差 0.01 rad，差异阈值 0.0001 rad，就能定位到 30 ms。5 Hz 探针的相位差为 −63°。'],
    ['让驱动饱和','选「限力矩」，在 25 ms 看左膝请求和实际驱动力矩。橙色曲线被截到 4 N·m。保留命令，逐次提高上限，对比饱和率和 RMS。再看频响图，它没有表示大信号截断。'],
    ['限幅后仍要检查机构','点「踝端越界」，观察 185 ms。驱动目标的左踝俯仰约 8.19°、横滚约 −15.07°。杆长方程仍然有解，但已越过机械止挡。将动作缩放调回 0.25 rad，检查同一时刻的判定。'],
    ['区分观测错误和接触变化','选「装歪 IMU」，把时间拖到 0，观察左踝的惯导修正。只把偏差改回 0°，对比该项。接着选「低摩擦横移」，固定其余参数，将 μ 从 0.05 提到 0.45，比较双足最大切向速率。']]){
    tasks.append(el('h3',title));p(tasks,desc);
  }
  p(tasks,'导出的 CSV 包含完整四秒和初值，共 4 × 物理频率 + 1 行。q_des_rad 是当时最新的策略目标，q_applied_rad 是延迟后送入 PD 的目标。q_rad 与 dq_rad_s 是积分前状态，tau_Nm 是该时刻的驱动力矩。delay_ms 来自实验设置。只比较同名关节。');
  cards(tasks,link,[['操作台','#lab'],['两份日志逐帧对照','read.html?course=acceptance#simulation'],['传动与电机限幅','read.html?course=parallel-ankle#torque']]);
  const check=chapter('check','时序与反馈自测');
  selfTest(check,[
    ['物理步频 200 Hz，策略更新频率 50 Hz，延迟 25 ms。选择首次使用 0 ms 目标的物理步。',['第 4 次，15 ms','第 5 次，20 ms','第 6 次，25 ms'],2,'从 0 ms 开始计第一次。前五次使用队列初值，25 ms 时才读到 0 ms 的目标。'],
    ['只增加目标延迟，无接触线性位置传递函数的幅值如何变化？',['不变','一定下降','一定变大'],0,'延迟乘子在单位圆上的模为 1。整体闭环里的策略与地面作用需要另行分析。'],
    ['双脚读数之和小于体重，能证明机器人腾空吗？',['能','不能'],1,'这里固定骨盆且没有自重，必须直接看角点和地面载荷。']
  ]);

  function plotFrequency(){
    const {c}=run,step=1000/c.hz,log=x=>Math.log10(x/.5);
    const points=Array.from({length:161},(_,i)=>{const hz=.5*100**(i/160);return {hz,...response(c,hz)};});
    const X=t=>48+182*log(t);
    const hi=Math.max(10,10*Math.ceil(Math.max(...points.map(p=>p.db))/10));
    const lo=Math.min(-50,10*Math.floor(Math.min(...points.map(p=>p.db))/10));
    const floor=Math.floor(Math.min(...points.map(p=>p.phase))/180)*180;
    const Y=db=>19+86*(hi-db)/(hi-lo),Z=phase=>133+99*phase/floor;
    bode.replaceChildren(label(6,12,'dB','start'),label(6,127,'度','start'),label(428,252,'Hz','end'));
    for(const t of [.5,1,2,5,10,20,50])bode.append(stroke(X(t),19,X(t),232),label(X(t),247,t,t===50?'end':'middle'));
    for(const db of [hi,0,lo])bode.append(stroke(48,Y(db),412,Y(db)),label(43,Y(db)+4,fmt(db),'end'));
    for(const p of [0,floor/2,floor])bode.append(stroke(48,Z(p),412,Z(p)),label(43,Z(p)+4,fmt(p),'end'));
    const probeValue=response(c,f);
    bode.append(path(points.map(p=>xy(X(p.hz),Y(p.db))),'blue'),path(points.map(p=>xy(X(p.hz),Z(p.phase))),'teal'),
      stroke(X(f),19,X(f),232,'ink'),...[Y(probeValue.db),Z(probeValue.phase)].map(y=>svg('circle',{cx:X(f),cy:y,r:4,fill:color('coral')})));
    read.set([c.kp,c.kd,c.delay+' ms',step+' ms']);
    frequencyStats.set([fmt(probeValue.db,2),fmt(probeValue.phase,2),fmt(-.36*f*c.delay,2)]);
    freqNote.textContent=f>=c.policy/2?'探针达到或超过策略奈奎斯特频率，只可解释为物理步直接注入。':'探针位于策略奈奎斯特频率以内。这里按物理步注入，未模拟策略保持。';
    probe.set(f);
  }
  function stop(){
    cancelAnimationFrame(timer);timer=0;play.textContent='播放';
  }
  function toggle(){
    if(timer){stop();return;}
    if(k===run.rows.length-1)k=0;
    const start=performance.now(),first=k;
    function animate(now){
      const next=Math.min(run.rows.length-1,first+Math.max(0,Math.floor((now-start)*run.c.hz*rate/1000)));
      if(now-lastDraw>=30||next===run.rows.length-1){k=next;draw();lastDraw=now;}
      if(next>=run.rows.length-1)stop();else timer=requestAnimationFrame(animate);
    }
    lastDraw=0;play.textContent='暂停';timer=requestAnimationFrame(animate);
  }
  function seek(index){stop();k=Math.min(run.rows.length-1,Math.max(0,index));draw();}
  function adjust(patch){
    const c={...run.c,...patch};
    k=Math.round(run.rows[k].time*c.hz);
    reload(c);
  }
  let actionCells=[];
  function reload(params){
    stop();run=simulate(params);
    const {c,order}=run;
    if(!order.includes(j))j=9;
    dof.value=c.dof;ph.value=c.policy;hz.value=c.hz;floor.value=Number(c.ground);
    for(const [key,s] of sliders)s.set(c[key]);
    choose.replaceChildren(...order.map(n=>new Option(names[n],String(n))));
    actionCells=order.map((n,i)=>{
      const b=button(String(i),()=>{j=n;redraw();});
      b.title=names[n];b.setAttribute('aria-label','跟踪'+names[n]);
      return b;
    });
    picker.replaceChildren(...actionCells);
    for(const s of [timeline,seekHere])s.input.max=run.rows.length-1;
    plotFrequency();redraw();
  }
  function redraw(){
    choose.value=j;
    const rows=run.rows.slice(0,-1);
    chart.prepare(run,j);
    const rms=Math.sqrt(rows.reduce((s,r)=>s+(r.decision.desired[j]-r.q[j])**2,0)/rows.length);
    const sat=rows.reduce((s,r)=>s+r.sat[j],0)/rows.length;
    const slip=Math.max(...rows.flatMap(r=>r.feet.map(f=>f.slip)));
    metrics.set([fmt(rms,4)+' rad',fmt(sat*100,1)+'%',run.c.ground?fmt(slip)+' m/s':'关闭']);
    draw();
  }
  function draw(){
    const {order,c,R,D,rows}=run,r=rows[k],n=order.length,i=order.indexOf(j),d=r.decision;
    sendPose(r.q,j);
    figure.draw({q:r.q,target:r.target,j,view:view*PI2/4});
    const tag=figure.svg.querySelector('text');if(tag)tag.textContent='q['+i+']';
    figure.svg.setAttribute('aria-label','固定骨盆台架，橙点为'+names[j]+'，青线为延迟后目标。');
    chart.mark(r);
    const current=pose(r.q[13],r.q[17]),target=pose(r.target[13],r.target[17]);
    const verdict=a=>!a.reachable?'杆长无解':!a.stop?'机械止挡越界':!a.motor?'电机角越界':'传动接近奇异';
    const load=current.valid?transmission(current,[r.tau[13],r.tau[17]],[r.dq[13],r.dq[17]]):null;
    const status=!target.valid?'目标'+verdict(target):!current.valid?'反馈'+verdict(current):load.fraction<1?'电机力矩越界':'已过几何和静态力矩检查';
    linkage.dataset.state=target.valid&&current.valid&&load.fraction>=1?'ok':'warn';
    jointStatus.textContent='并联左踝试算 · '+status;
    const pair=(a,unit)=>a.map(v=>fmt(v/unit,2)).join(' / ');
    jointReport.textContent='目标俯仰 / 横滚 '+pair([target.p,target.r],DEG)+'° · '+
      (target.reachable?'A / B 角解 '+pair(target.u,DEG)+'°':'无角解')+
      (load?' · A / B 力矩需求 '+pair(load.motor,1)+' N·m':' · 当前姿态无效，跳过力矩映射');
    feetRead.forEach((set,x)=>set(r.feet[x],c.ground));
    stamp.textContent=fmt(1000*r.time,1)+' ms';
    step.disabled=policy.disabled=k===rows.length-1;
    for(const s of [timeline,seekHere]){s.set(k);s.out.textContent=fmt(r.time,4)+' / '+seconds+' s';}
    clock.textContent='第 '+Math.floor(k/R)+' 拍 · 子步 '+(k%R+1)+' / '+R+' · 目标排队 '+D+' 步 · '+
      (k<D?'使用队列初值':'PD 读取 '+fmt(rows[rows[k-D].tick].time*1000,1)+' ms 的策略目标');
    angleRead.set([d.desired[j],r.target[j],r.q[j],r.tau[j]].map(x=>fmt(x)));
    const request=c.kp*(r.target[j]-r.q[j])-c.kd*r.dq[j];
    flags.dataset.state=r.sat[j]?'warn':'ok';
    flags.textContent=(r.sat[j]?'已限幅':'未限幅')+' · 请求 '+fmt(request,2)+' N·m';
    trace.textContent='地面折算 '+fmt(r.contact[j],2)+' N·m · 角速度 '+fmt(r.dq[j],2)+' rad/s';
    header.textContent=fmt(rows[r.tick].time*1000,1)+' ms 策略输入 · '+d.X.length+' 维 → '+n+' 轴';
    obs.set([d.X[6],d.X[7],d.X[8],d.X[3]].map(x=>fmt(x)));
    detail.textContent=names[j]+' · 相对角 X['+(11+i)+'] = '+fmt(d.X[11+i],4)+' rad，速度 X['+(11+n+i)+'] = '+fmt(d.X[11+n+i],4)+' rad/s，上次动作 X['+(11+2*n+i)+'] = '+fmt(d.X[11+2*n+i],4);
    const sums=[d.drive[j],d.imu[j],-.24*d.X[11+i],-.018*d.X[11+n+i],.1*d.X[11+2*n+i]];
    terms.forEach((set,x)=>set(sums[x]));
    highlight.textContent='a['+i+'] = tanh('+fmt(sums.reduce((a,b)=>a+b),5)+') = '+fmt(d.a[j],5)+'　目标 '+fmt(q0[j])+' + '+fmt(c.scale)+' × ('+fmt(d.a[j],5)+') ≈ '+fmt(d.desired[j],5)+' rad';
    actionCells.forEach((b,p)=>{
      const value=d.a[order[p]];
      b.setAttribute('aria-pressed',String(i===p));
      b.style.backgroundColor='color-mix(in srgb,'+color(value<0?'coral':'blue')+' '+Math.round(35*Math.abs(value))+'%, '+color('card')+')';
    });
  }
  const PI2=2*Math.PI;
  reload(saved?.c||base);
  function bookmark(){
    stop();
    try{localStorage.setItem(bookmarkKey,JSON.stringify({config:run.c,j,k,rate,view,f}));}catch{}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)bookmark();});
  globalThis.addEventListener?.('pagehide',bookmark);
}
