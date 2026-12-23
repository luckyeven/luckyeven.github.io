import {mountAnkle} from './asimov-ankle.js';
import {mountTiming} from './asimov-time.js';

const commit='8872e0a3364b26b560c81d2fcf94a748124dcf73';
const tree='https://github.com/asimovinc/cyclotron/blob/'+commit+'/';
const src=tree+'source/cyclotron/cyclotron/';
const loc=src+'tasks/locomotion/';
const paper='https://arxiv.org/pdf/2612.03747';
const notes='read.html?paper=2612.03747';
const guide='read.html?repo=asimovinc%2Fcyclotron';
const tab=(value,label,on=false)=>`<button type="button" data-choice="${value}" aria-pressed="${on}">${label}</button>`;
function choices(parent,initial,update){
  const buttons=[...parent.querySelectorAll('[data-choice]')];
  function select(value){
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===value)));
    update(value);
  }
  buttons.forEach(b=>b.onclick=()=>select(b.dataset.choice));
  select(initial);
}
function pane(section,content){
  const box=document.createElement('div');
  box.className='asi-text';
  box.innerHTML=content;
  section.append(box);
  return box;
}

// IV-A. The paper reports excursion error for both axes, but profile RMSE for roll only.
export const ankleData={
  roll:['横滚摆幅误差',4,[0.0995,0.0200],[0.0773,0.0139]],
  pitch:['俯仰摆幅误差',3,[0.101,0.039],[0.033,0.022]],
  rmse:['横滚曲线 RMSE',3,[0.055,0.015],[0.029,0.009]]
};
function ankleExperiment(section){
  pane(section,`<p>仿真里，抬脚尖是俯仰，翻脚掌是横滚。实机的 A、B 两台电机各拉一条连杆，动一台电机，两个角度都可能变。角度换算决定脚要摆到哪儿，增益决定脚被地面顶偏时，电机会用多大的力矩把它推回去。</p>`);
  const lab=document.createElement('div');
  section.append(lab);mountAnkle(lab);
  const fig=pane(section,`<h4>把两种增益装到同一台机器人上</h4>
  <p>作者固定策略和速度指令，只换电机增益。每个方向、每种设置各取 5 段实机记录，与 Isaac Lab 的 5 个随机种子对照。下图是论文 §IV-A 报告的误差，条越短，实机越接近仿真。</p>
  <div class="asi-box">
    <div class="asi-switch" role="group" aria-label="选择踝关节误差指标">${tab('roll','横滚摆幅')}${tab('pitch','俯仰摆幅')}${tab('rmse','横滚 RMSE')}</div>
    <div class="asi-caption"><b data-label></b><span>单位 rad</span></div>
    <div class="asi-grid">${['前进 +0.8 m/s','后退 −0.5 m/s'].map(dir=>`<div class="asi-group">
      <b>${dir}</b>
      ${['直接复制','传动映射'].map(name=>`<div class="asi-compare"><span>${name}</span><i><em></em></i><strong></strong></div>`).join('')}
      <div class="asi-ratio"></div></div>`).join('')}</div>
    <p class="asi-note" data-readout aria-live="polite"></p>
  </div>
  <details><summary>用 Python 复算零位力矩，为什么和动画末位有差别？</summary>
    <p>下面只保留静态比例项。按论文式 (1) 把横滚传动比取为 0.80，动画按连杆尺寸解得约 0.798。两种算法的交叉力矩因此相差约 0.015 N·m。对照源码时，要分清误差 e 用的是关节坐标，Kₘ 用的是电机坐标。</p>
    <pre><code>import numpy as np

J = np.array([[2.02, -0.80],
              [-2.02, -0.80]])
e = np.array([0.02, 0.0])
for gains in [(27.5, 27.5), (224.42, 35.20)]:
    K_motor = np.diag(gains)
    K_joint = J.T @ K_motor @ J
    print((K_joint @ e).round(3))</code></pre>
    <p>先看每行的第二个数，它是横滚力矩。映射组是 0，照搬组约 −6.116 N·m。真实训练每一步按当前姿态重算 J，还会加上阻尼和前馈，最后做力矩限幅。</p>
    <a href="${src}assets/robots/asimov_1_ankle_actuator.py#L55-L86">对照执行器的 compute 函数 ↗</a>
  </details>
  <details><summary>同一次落脚，摆幅误差很小，整条曲线也一定相似吗？</summary>
    <p>把一个步态周期的所有角度都加 0.03 rad，最大值和最小值会一起平移，峰峰值不变。摆幅误差为零，逐点均方根误差却有 0.03 rad。</p>
    <p>图 4 的处理方法是跳过起步的第一秒，用相同的髋俯仰相位切分步态周期，再将每步拉伸或压缩到 0–100%。比较每步最大值减最小值，得到摆幅差。把每段内的周期平均后，在各相位上取实机与仿真角度差，平方、求平均、再开根号，才得到曲线 RMSE。</p>
    <a href="${paper}">图 4 与 §IV-A ↗</a>　<a href="${notes}#equations">展开交叉刚度的计算</a>
  </details>`);
  choices(fig,'roll',key=>{
    const [name,digits,...pairs]=ankleData[key];
    fig.querySelector('[data-label]').textContent=name;
    fig.querySelectorAll('.asi-group').forEach((group,i)=>{
      const [direct,mapped]=pairs[i];
      group.querySelectorAll('.asi-compare').forEach((row,j)=>{
        row.querySelector('em').style.width=100*pairs[i][j]/0.11+'%';
        row.querySelector('strong').textContent=pairs[i][j].toFixed(digits);
      });
      group.querySelector('.asi-ratio').textContent=`映射后误差约为原来的 ${Math.round(mapped/direct*100)}%`;
    });
    fig.querySelector('[data-readout]').textContent={
      roll:'前进时，直接复制的误差约为传动映射的 5.0 倍。后退时约为 5.6 倍。这两个倍数只描述横滚摆幅。',
      pitch:'俯仰也有改善，前进约 2.6 倍，后退约 1.5 倍。同一个交叉项相对横滚刚度更大，翻脚掌的变化更明显。',
      rmse:'这个指标逐点比较同一步态相位上的角度。峰值大小接近，出现时间错开，RMSE 仍然会变大。'
    }[key];
  });
}

// A planar illustration, not a robot log. Yaw axes are vertical and aligned.
export function yawSample(t,amplitude,baseRate){
  const phase=Math.PI*t;
  const waist=amplitude*Math.sin(phase);
  const relative=amplitude*Math.PI**2/180*Math.cos(phase);
  return {pelvisDeg:baseRate*t*180/Math.PI,waist,relative,torso:baseRate+relative};
}
const fmt=v=>(Math.abs(v)<.0005?0:v).toFixed(3).replace('-','−');
function waistExperiment(section){
  const host=pane(section,`<p>设想双脚和骨盆都不动，只有腰在左右转。真实的 IMU 固定在腰上方，跟着胸腔转。如果仿真从骨盆读取角速度，策略收到的偏航速度始终是零。把下方的仿真读数切到躯干，观察差值。</p>
  <div class="asi-box asi-sensor">
    <div class="asi-grid">
      <div class="asi-graphic">
        <svg viewBox="0 0 320 220" role="img" aria-label="从上往下看，蓝色骨盆与绿色躯干绕腰轴转动，橙点为固定在躯干的 IMU">
          <g stroke="var(--stroke)" fill="none">
            <circle cx="160" cy="110" r="98"/><circle cx="160" cy="110" r="71"/>
            <path d="M160 8V212M16 110H304" stroke-dasharray="4 4"/>
          </g>
          <g data-pelvis transform="translate(160 110)" stroke="var(--blue)" stroke-width="2" fill="none">
            <rect x="-67" y="-26" width="134" height="52" rx="19" fill="var(--blue)" fill-opacity=".13"/>
            <circle cx="-42" cy="0" r="12"/><circle cx="42" cy="0" r="12"/>
            <path d="M0 0V-89m-5 7 5-7 5 7" stroke-width="3" stroke-linecap="round"/>
          </g>
          <g data-torso transform="translate(160 110)" stroke="var(--asi-green)" stroke-width="2">
            <path d="M-93 -13Q-100 -1 -92 14L-37 31H37L92 14Q100 -1 93 -13L44 -34H-44Z" fill="var(--asi-green)" fill-opacity=".14"/>
            <g fill="var(--asi-green)"><rect x="-105" y="-16" width="16" height="32" rx="6"/><rect x="89" y="-16" width="16" height="32" rx="6"/></g>
            <path d="M0 0V-75m-6 7 6-7 6 7" fill="none" stroke-width="3" stroke-linecap="round"/>
            <rect x="-7" y="-33" width="14" height="14" rx="3" fill="var(--asi-warm)" stroke="var(--paper)"/>
            <circle r="5" fill="var(--ink)" stroke="var(--paper)"/>
          </g>
        </svg>
        <div class="asi-key"><span>骨盆</span><span>躯干</span><span>腰上 IMU</span></div>
        <svg viewBox="0 0 320 103" class="asi-trace" role="img" aria-label="两秒内的偏航角速度，蓝虚线为骨盆，绿色曲线为躯干">
          <path d="M20 49H300M20 5V93M160 5V93M300 5V93" stroke="var(--stroke)" stroke-dasharray="3 3"/>
          <g font-size="11" fill="currentColor"><text x="7" y="53">0</text><text x="20" y="100">0 s</text><text x="153" y="100">1 s</text><text x="284" y="100">2 s</text></g>
          <path data-wave fill="none" stroke="var(--asi-green)" stroke-width="2.5"/>
          <path data-line stroke="var(--blue)" stroke-width="2" stroke-dasharray="5 3"/>
          <path data-cursor d="M0 4V87" stroke="var(--ink)" opacity=".6"/>
          <circle data-mark r="4" fill="var(--asi-green)"/>
        </svg>
      </div>
      <div class="asi-knobs">
        <div class="asi-caption"><b>仿真从哪里读？</b><span>俯视 · 教学信号</span></div>
        <div class="asi-switch" role="group" aria-label="仿真角速度来源">${tab('pelvis','骨盆')}${tab('torso','躯干')}</div>
        <label>腰转幅度 <b data-amp></b><input type="range" min="0" max="24" value="18" aria-label="腰转幅度，度"></label>
        <label>骨盆转速 <b data-rate></b><input type="range" min="-0.50" max="0.50" step=".05" value="0" aria-label="骨盆角速度，弧度每秒"></label>
        <label>回放时间 <b data-sec></b><input type="range" min="0" max="2" value="0.25" step=".01" aria-label="回放时间，秒"></label>
        <div class="asi-actions"><button type="button" data-play>播放腰转</button><button type="button" data-turn>停在换向点</button></div>
      </div>
    </div>
    <div class="asi-readings">${['躯干 IMU','仿真读数','实机侧 − 仿真'].map(label=>`<div>${label}<b></b>rad/s</div>`).join('')}</div>
    <p class="asi-note" data-comment></p>
  </div>
  <p>把骨盆朝向记作 ψ，腰相对骨盆的角度记作 q。只绕同一根竖直轴转时，躯干朝向是 ψ + q。两边对时间求导，<b>躯干转速 = 骨盆转速 + 腰关节速度</b>。示例令 q = A sin(πt)，A 换成弧度后，腰速为 πA cos(πt)。所以腰扭到最远时，两个陀螺仪读数反而相同。</p>
  <details><summary>换一个 IMU 安装角，能把差值抵消吗？</summary>
    <p>固定外参只能把同一个角速度向量换到另一个坐标系。腰在转时，躯干比骨盆多了一项相对角速度。三维情况下，要把两项旋转到同一坐标系，再按腰关节的实际转轴相加。只改变水平朝向时，重力投影还可能完全一样，所以只比站立时的重力方向会漏掉这个问题。</p>
    <p><b>对照公开代码。</b>论文 §III-A.3 指定躯干。Cyclotron 8872e0a 的观测函数调用 Isaac Lab 的根节点角速度与重力投影，模型根节点为骨盆。复现实验时需检查实际运行的配置、刚体和外参。图中没有加测量噪声、观测延迟或网络输入缩放。</p>
    <div class="asi-links"><a href="${loc}velocity_env_cfg.py#L78-L80">骨盆根节点</a><a href="${loc}mdp/observations.py#L74-L113">延迟读数</a><a href="https://github.com/isaac-sim/IsaacLab/blob/e3f7d9ff1f5d7f8280de3ece9000b7117f66bcf4/source/isaaclab/isaaclab/envs/mdp/observations.py#L73-L88">Isaac Lab 的取值</a><a href="read.html?course=humanoid-imu">IMU 与坐标变换</a></div>
  </details>`);
  const find=q=>host.querySelector(q);
  const [amp,rate,sec]=host.querySelectorAll('input'),play=find('[data-play]');
  const refs=Object.fromEntries(['amp','rate','sec','pelvis','torso','wave','line','cursor','mark','comment'].map(k=>[k,find('[data-'+k+']')]));
  const outputs=host.querySelectorAll('.asi-readings b');
  let frame=0,sensor,curveKey='';
  function draw(){
    const t=+sec.value,a=+amp.value,b=+rate.value;
    const {pelvisDeg,waist,torso}=yawSample(t,a,b);
    const sim=sensor==='pelvis'?b:torso;
    const pos=20+t*140;
    refs.amp.textContent=`±${a}°`;refs.rate.textContent=b.toFixed(2)+' rad/s';refs.sec.textContent=t.toFixed(2)+' s';
    refs.pelvis.setAttribute('transform',`translate(160 110) rotate(${-pelvisDeg})`);
    refs.torso.setAttribute('transform',`translate(160 110) rotate(${-pelvisDeg-waist})`);
    const y=v=>49-v*22;
    if(curveKey!==[a,b].join()){
      curveKey=[a,b].join();
      refs.wave.setAttribute('d',Array.from({length:101},(_,i)=>(i?'L':'M')+(20+i*2.8)+' '+y(yawSample(i/50,a,b).torso)).join(''));
      refs.line.setAttribute('d','M20 '+y(b)+'H300');
    }
    refs.cursor.setAttribute('transform','translate('+pos+' 0)');
    refs.mark.setAttribute('cx',pos);refs.mark.setAttribute('cy',y(torso));
    [torso,sim,torso-sim].forEach((v,i)=>outputs[i].textContent=fmt(v));
    refs.comment.textContent=sensor==='torso'?'两端读同一个刚体，所以在这个理想模型里，腰部运动不会引入偏差。':!a?'腰关节锁住时，两者一起转。只做这个测试，发现不了观测取错了刚体。':'蓝虚线是骨盆转速，绿线是躯干转速。两条线在当前时刻的高度差，正好等于腰关节速度。';
  }
  function stop(){cancelAnimationFrame(frame);frame=0;play.textContent='播放腰转'}
  choices(host,'pelvis',value=>{sensor=value;draw()});
  for(const el of [amp,rate,sec])el.oninput=()=>{stop();draw()};
  find('[data-turn]').onclick=()=>{stop();sec.value=.5;draw()};
  play.onclick=()=>{
    if(frame){stop();return}
    const start=performance.now(),base=+sec.value>=1.99?0:+sec.value;
    play.textContent='暂停';
    function tick(now){
      if(document.hidden||host.closest('[hidden]')){stop();return}
      sec.value=Math.min(2,base+(now-start)/3200);draw();
      if(+sec.value>=2)stop();else frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()}).observe(find('.asi-box'));
}

// Same command, two conventions. The two numbers use different physical units.
// Follow the threshold in each implementation, with no conversion to a physical speed.
export function commandGate(vx,vy,wz){
  const linear=Math.hypot(vx,vy);
  const paper=linear+Math.abs(wz),code=Math.hypot(linear,wz);
  return {paper,code,stylePaper:paper>.1,styleCode:code>.1};
}
// Hold the other terms fixed to isolate the gate. These are teaching values,
// not predictions from a checkpoint or rewards logged on the robot.
export function policySample(gate,action,D,value){
  const style=Math.max(0,1-(D-1)**2/4),bonus=gate ? .09*style : 0;
  const reward=.7*.45+bonus;
  const target=reward+.99*.4;
  return {angle:.08*action,style,bonus,reward,target,delta:target-value};
}
const stages=['出动作','看两帧','算奖励','算残差','改权重'];
function trainingPanel(){
  return `<div class="asi-demo">
    <div class="asi-caption"><b>跟着左踝走一拍</b><span>按公开代码的门限计算</span></div>
    <p>先点“播放”，再切到“后退”。看风格分能不能进入总奖励。为了单独看每个量的作用，三个网络的输出用滑块给定，互相独立，数值仅供试算。</p>
    <div class="asi-actions asi-phases" role="group" aria-label="训练步骤">
      ${stages.map((label,i)=>`<button type="button" data-ap-step="${i}">${label}</button>`).join('')}
    </div>
    <div class="asi-flow">
      ${['观测','策略','左踝目标','风格门','判别器','前后两帧','奖励 r','残差 δ','Critic'].map((name,i)=>
        `<div data-ap-node="${i}" style="grid-area:${Math.floor(i/3)*2+1}/${(i%3)*2+1}"><span>${name}</span><b></b></div>`).join('')}
      ${[[0,'→',2,1],[0,'→',4,1],[1,'↓',5,2],[1,'←',4,3],[2,'←',2,3],[2,'↓',1,4],[3,'→',2,5],[3,'←',4,5]].map(([phase,arrow,col,row],k)=>
        `<i aria-hidden="true" data-ap-edge="${phase}" data-way="${arrow}" style="grid-area:${row}/${col};--delay:${k%2*.55}s">${arrow}</i>`).join('')}
    </div>
    <div class="asi-actions asi-run">
      <button type="button" data-ap-play>播放</button><button type="button" data-ap-prev>上一步</button><button type="button" data-ap-next>下一步</button>
    </div>
    <div class="asi-actions asi-probes" aria-label="切换指令" role="group">
      <button type="button" data-demo="still">站立</button><button type="button" data-demo="slow">慢走转弯</button><button type="button" data-demo="back">后退</button>
    </div>
    <div class="asi-reason" aria-live="polite"><b></b><p></p></div>
  </div>`;
}
function bindSample(host){
  const q=s=>host.querySelector(s);
  const play=q('[data-ap-play]'),prev=q('[data-ap-prev]'),next=q('[data-ap-next]');
  const nodes=[...host.querySelectorAll('[data-ap-node]')];
  const controls=[...host.querySelectorAll('[data-ap]')];
  const tabs=[...host.querySelectorAll('[data-ap-step]')];
  let index=0,timer=null,gate;
  function draw(){
    const [a,d,v]=controls.map(el=>+el.value);
    const {angle,style,bonus,reward,target,delta}=policySample(gate,a,d,v);
    const n=x=>x.toFixed(4).replace('-','−');
    const data=['78 维','a₆ '+a.toFixed(2),angle.toFixed(3)+' rad',(gate?'开 ':'关 ')+n(bonus),
      'D '+d.toFixed(2),'46 × 2',n(reward),n(delta),'V '+v.toFixed(2)];
    if(index===4){
      data[1]='PPO 损失';
      data[4]='分数误差';
      data[8]='回报误差';
    }
    const active=[[0,1,2],[2,5,4],[4,3,6],[6,7,8],[1,4,8]][index];
    nodes.forEach((node,k)=>{
      node.classList.toggle('ap-on',active.includes(k));
      node.classList.toggle('ap-off',k===3&&!gate);
      node.querySelector('b').textContent=data[k];
    });
    q('.asi-flow').classList.toggle('ap-write',index===4);
    host.querySelectorAll('[data-ap-edge]').forEach(e=>{
      const blocked=+e.dataset.apEdge===2&&e.dataset.way==='↓'&&!gate;
      e.textContent=blocked?'×':e.dataset.way;
      e.classList.toggle('ap-block',blocked);
      e.classList.toggle('ap-on',!blocked&&+e.dataset.apEdge===index);
    });
    tabs.forEach((el,k)=>el.setAttribute('aria-pressed',String(index===k)));
    const outcome=['目标角 '+angle.toFixed(3)+' rad','风格奖励贡献 '+n(bonus),'单步残差 '+n(delta)];
    controls.forEach((el,k)=>{
      el.previousElementSibling.textContent=(+el.value).toFixed(2);
      el.nextElementSibling.textContent=outcome[k];
    });
    const [title,note]=[
      [`左踝目标 = ${a.toFixed(2)} × 0.08 = ${angle.toFixed(3)} rad`,
       '策略把速度指令和身体状态一起读进来，给出 23 个动作。第 6 个管左踝侧倾。拖动动作滑块，目标角会变。目标先排队，到期后才交给电机控制器。'],
      [`风格分 = max(0, 1 − (D − 1)² / 4) = ${n(style)}`,
       '仿真走一拍，取前后两帧，每帧各有 23 个关节角偏差和 23 个关节速度。判别器读这 92 个数，判断动作过渡像不像参考。把 D 往 1 拖，风格分会变高。'],
      [`奖励 = 0.7 × 0.45 + ${n(bonus)} = ${n(reward)}`,
       '假设任务奖励固定为 0.45。'+(gate?`指令过门限，风格分乘 0.09，多得 ${n(bonus)}。点“站立”看变化。`:'指令没过门限。再高的风格分也加不进来，点“后退”试试。')],
      [`δ = ${n(reward)} + 0.99 × 0.40 − ${v.toFixed(2)} = ${n(delta)}`,
       `假设这一拍没有终止，折扣取 0.99，下一拍估值取 0.40。奖励加上折扣后的下一拍估值是 ${n(target)}，再减去 Critic 现在的估值。${Math.abs(delta)<.00005?'两者持平。':delta>0?'残差为正，这一拍好于预期。':'残差为负，这一拍低于预期。'}`],
      ['采样结束后，三组参数各自收到什么梯度？',
       'PPO 用多拍残差算优势，结合新旧动作概率更新策略。Critic 拟合回报。判别器用参考样本学 +1，用策略样本学 −1。三项损失一起反传，梯度不穿过仿真器。关掉风格门也能训练判别器。']
    ][index];
    q('.asi-reason b').textContent=title;
    q('.asi-reason p').textContent=note;
    prev.disabled=index===0;next.disabled=index===4;
    if(index===4)stop();
    play.textContent=timer?'暂停':index===4?'重播':'播放';
  }
  function stop(){
    clearInterval(timer);timer=null;
    play.textContent=index===4?'重播':'播放';
    q('.asi-flow').classList.add('ap-paused');
  }
  function move(i){
    index=i;
    q('.asi-flow').classList.remove('ap-paused');
    draw();
  }
  function jump(i){stop();move(i)}
  tabs.forEach((el,k)=>el.onclick=()=>jump(k));
  controls.forEach((el,k)=>el.oninput=()=>jump([0,1,3][k]));
  prev.onclick=()=>jump(index-1);
  next.onclick=()=>jump(index+1);
  play.onclick=()=>{
    if(timer)return stop();
    timer=setInterval(()=>move(index+1),5500);
    move(index===4?0:index);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()}).observe(q('.asi-demo'));
  return value=>{
    const first=gate===undefined;
    gate=value;
    jump(first?0:2);
  };
}

function trainingExperiment(section){
  const host=pane(section,`<p>参考动作由 Kimodo 生成，再用 GMR 适配机器人的骨架。约 49 秒的片段包含前进、站立、切换和缓转，作者还加入了左右镜像。参考里没有专门的后退示范。假如指令是向后走，机器人继续向前，哪怕步态很自然，速度跟踪这一项也会丢分。</p>
  <h4>慢走带一点转向时，风格奖励还在吗？</h4>
  <p>任务奖励 r<sub>G</sub> 鼓励跟上速度、保持直立，并惩罚脚滑等行为。公开代码把判别分数换成风格奖励 r<sub>S</sub> = max(0, 1 − (D − 1)² / 4)。静止时希望机器人站好，因此还要用指令决定这一项是否生效。</p>
  <div class="asi-box asi-gate">
    ${trainingPanel()}
    <div class="asi-settings">
    <div class="asi-caption"><b>同一条指令，两种门限</b><span>横向速度固定为 0</span></div>
    <div class="asi-grid">
      <div class="asi-knobs">
        <label>前后速度指令 <b></b><input aria-label="前后速度指令，米每秒" type="range" min="-.2" max=".2" step=".01" value=".06"></label>
        <label>偏航角速度指令 <b></b><input aria-label="偏航指令，弧度每秒" type="range" min="-.2" max=".2" step=".01" value=".06"></label>
        <div class="asi-actions"><button type="button" data-still>站立</button><button type="button" data-slow>慢走转弯</button><button type="button" data-back>后退</button></div>
      </div>
      <div class="asi-gate-values" aria-live="polite">
        ${['论文 §III-C.2','源码 8872e0a'].map((name,i)=>`<div><b>${name}</b><strong></strong><span>${i?'√(vₓ² + vᵧ² + ω<sub>z</sub>²)':'√(vₓ² + vᵧ²) + |ω<sub>z</sub>|'}</span></div>`).join('')}
      </div>
    </div>
    <div class="asi-knobs asi-assume">
      <label>左踝动作 a₆<b></b><input type="range" min="-1" max="1" step=".05" value=".5" data-ap="action"><span></span></label>
      <label>判别器分数 D<b></b><input type="range" min="-1" max="1" step=".05" value="0" data-ap="score"><span></span></label>
      <label>当前估值 V<b></b><input type="range" min="0" max="1" step=".05" value=".75" data-ap="critic"><span></span></label>
    </div>
    <p class="asi-note" data-explain></p>
    </div>
  </div>
  <p>两种写法都用严格大于 0.1 作条件。这是对指令数值的经验判断，线速度和角速度的单位不同。公开版的站立偏差惩罚仍按论文写法判断。出现分歧时，可能既没有风格奖励，也没有站立偏差惩罚，速度任务仍在起作用。</p>
  <details><summary>三个网络各读哪些数？</summary>
  <div class="asi-path">
    <div><b>策略看什么</b><strong>78 → 23</strong><p>角速度、重力投影、速度指令各 3 维。相对默认姿势的关节角、关节速度、上一次动作各 23 维。25 个关节里，颈部两个保持默认姿态。</p></div>
    <div><b>价值网络看什么</b><strong>预期回报 V</strong><p>训练时还能读仿真里的机身线速度、脚高、腾空时间和接触信息。策略只知道要走多快，不能直接读取这份真实线速度。</p></div>
    <div><b>判别器看什么</b><strong>46 × 2 → 1</strong><p>公开版把相邻两帧的 23 个关节角偏差和 23 个速度拼起来，经过两层各 256 个单元得到分数 D。它判断动作过渡像不像参考。</p></div>
  </div>
  <p>论文的策略网络和价值网络各有三层隐藏层，宽度为 512、256、128。动作先缩放成目标角。以公开版左踝横滚为例，网络输出 0.5，默认角为 0，缩放系数为 0.08，目标就是 0.04 rad。这个数进入上一节的延迟队列，到期后才和当前关节角比较。</p>
  </details>
  <details><summary>奖励里的 0.09 从哪里来？哪些参数经过反向传播？</summary>
    <p>采样时先把风格奖励乘 0.3，再把任务奖励权重设为 0.7。留给风格项的混合权重是 1 − 0.7。合起来就是 0.3 × 0.3 = 0.09。令 g 表示门限结果，打开为 1，关闭为 0。下面是等价写法。</p>
    <pre><code>style = (1 - (D - 1)**2 / 4).clamp_min(0)
reward = 0.7 * task + 0.09 * g * style</code></pre>
    <p>若 D = 0，风格奖励为 0.75，打开时总奖励多 0.0675。采样时打分关闭了梯度。PPO 根据采样奖励和价值估计计算优势，再调整这次动作的概率。价值网络拟合回报，判别器则用参考和策略样本分别拟合 +1、−1，并加梯度惩罚。</p>
    <p>公开版在训练小批次上合并损失，一次反传再用 Adam 更新。策略梯度来自新旧动作概率的比较，仿真器和采样时的判别分数都不在这条反传路径上。部署时只需要策略网络。</p>
    <div class="asi-links"><a href="${src}algorithms/amp_ppo.py#L139-L145">奖励混合</a><a href="${src}algorithms/amp_ppo.py#L249-L278">损失与反传</a><a href="${src}algorithms/discriminator.py#L87-L97">判别器打分</a><a href="${guide}#code">训练与回放命令</a></div>
  </details>
  <div class="asi-links"><a href="${src}algorithms/amp_ppo.py#L336-L349">风格门限 ↗</a><a href="${loc}mdp/rewards.py#L42-L47">站立判据 ↗</a><a href="${loc}velocity_env_cfg.py#L203-L238">动作缩放与观测 ↗</a></div>`);
  const sample=bindSample(host);
  const commands={still:[0,0],slow:[.06,.06],back:[-.2,0]};
  const [v,w]=host.querySelectorAll('input');
  const values=host.querySelectorAll('label b');
  function update(){
    const {paper,code,stylePaper,styleCode}=commandGate(+v.value,0,+w.value);
    sample(styleCode);
    host.querySelectorAll('[data-demo]').forEach(el=>{
      const match=commands[el.dataset.demo];
      el.setAttribute('aria-pressed',String(+v.value===match[0]&&+w.value===match[1]));
    });
    values[0].textContent=(+v.value).toFixed(2)+' m/s';
    values[1].textContent=(+w.value).toFixed(2)+' rad/s';
    host.querySelectorAll('.asi-gate-values strong').forEach((el,i)=>{
      const on=i?styleCode:stylePaper;
      el.textContent=(i?code:paper).toFixed(4)+(on?' · 开':' · 关');
      el.dataset.on=String(on);
    });
    host.querySelector('[data-explain]').textContent=stylePaper!==styleCode?
      '平移和转向单看都很小。按论文相加超过 0.1，按公开代码合成的数值却没有超过 0.1。只有论文写法保留了风格奖励。':
      stylePaper?'两种写法都超过 0.1。假如判别器给出满分，这一步的风格项贡献 0.09。':'两种写法都没有超过 0.1。风格项关闭，站立偏差惩罚生效。';
  }
  v.oninput=w.oninput=update;
  for(const [name,[x,z]] of Object.entries(commands)){
    const switchCommand=()=>{v.value=x;w.value=z;update()};
    host.querySelector('[data-'+name+']').onclick=switchCommand;
    host.querySelector('[data-demo='+name+']').onclick=switchCommand;
  }
  update();
}

// Table III. Each row is a pair of mean / seed SD, not a confidence interval.
export const drData=[
  ['线速度 RMSE','m/s',3,.170,.004,.187,.010,true],
  ['偏航速度 RMSE','rad/s',3,.296,.093,.403,.238,false],
  ['机身横滚波动','rad',4,.0165,.0007,.0213,.0018,true],
  ['机身俯仰波动','rad',4,.0081,.0014,.0089,.0022,false],
  ['腿部峰值力矩','N·m',1,52.8,2.2,54.8,1.4,false]
];
const drRanges=[
 ['动作延迟 / ms','0 到 25','0 到 40'],
 ['躯干质心 x / cm','0 到 5','−2.5 到 7.5'],
 ['躯干质心 y / cm','0','±3'],
 ['躯干质心 z / cm','3 到 7','0 到 10'],
 ['躯干增减质量 / kg','无','−1 到 3'],
 ['足底摩擦系数','0.8 到 1.2','0.3 到 1.6'],
 ['足底恢复系数','0','0 到 0.2'],
 ['PD 增益','±20%','±25%'],
 ['关节零偏 / rad','±0.02','±0.05']
];
function resultExperiment(section){
  const host=pane(section,`<p>域随机化（DR）是在训练时有意改变摩擦、时延等条件，让同一策略遇到多种情况。该改多大？作者先按硬件测量确定一组范围，又训练了范围更宽的一组。两组都用了随机化。</p>
  <details><summary>表 II · 两组训练具体差在哪 9 项？</summary>
    <table class="asi-table"><thead><tr><th scope="col">参数</th><th scope="col">按实测设定</th><th scope="col">宽范围</th></tr></thead>
    <tbody>${drRanges.map(([n,a,b])=>`<tr><th scope="row">${n}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>
    <p>质心偏移已从原文的米换成厘米。表 I 中的观测噪声、起始姿态和间歇推扰等训练设置保持一致。零偏是持续的角度偏差，不能用逐帧白噪声替代。</p>
  </details>
  <h4>先看 MuJoCo 里的六个策略</h4>
  <p>论文每组在 Isaac Lab 里用 16,384 个环境训练 3 次，种子为 42、43、44。公开环境配置默认 4,096。评估时统一换到 MuJoCo，固定 13 ms 执行延迟和 200 Hz PD，依次测试前进、后退、侧移、转向，每条指令持续 6 秒，另换 5 个噪声种子。</p>
  <div class="asi-box">
    <div class="asi-caption"><b>表 III · 同一指标下的两组结果</b><span>跨训练种子的均值 ± 标准差</span></div>
    <div class="asi-switch" role="group" aria-label="选择域随机化评估指标">${['线速度','偏航','横滚','俯仰','力矩'].map((n,i)=>tab(i,n)).join('')}</div>
    <p data-units></p>
    <div class="asi-bars">${['按实测设定','宽范围'].map(n=>`<div><div class="asi-caption"><b>${n}</b><strong></strong></div><i><em></em></i></div>`).join('')}</div>
    <p class="asi-note" data-result aria-live="polite"></p>
  </div>
  <p>横滚、俯仰波动是每段姿态相对本段均值的标准差。姿态和力矩只统计平移指令。宽范围组同时改了 9 项，无法由这组结果断言哪一项导致了性能下降。只想判断延迟范围的影响，就需要固定其余 8 项重新训练。</p>
  <h4>实机上测的是另一件事</h4>
  <div class="asi-grid asi-evidence">
    <div><b>图 6 · 实机响应与仿真相差多少？</b>
    <p>从站立开始，向前、后、左、右分别给 0.4 m/s 的指令，各 8 秒。实机靠骨盆上的深度相机估算运动。两端速度都转到机器人航向坐标系，以 0.7 Hz 低通滤波再比较。</p>
    <p>这组记录的纵向差为 <strong>0.106 m/s</strong>，横向差为 <strong>0.054 m/s</strong>。这里算的是实机与仿真的 RMSE。表 III 算的是仿真速度与指令的 RMSE。例如，两端都比指令慢 0.1 m/s，彼此的速度差仍然可以是零。</p></div>
    <div><b>图 7 · 同一份权重能用到哪里？</b>
    <p>作者报告同一策略用于 3 台独立装配的同型机。瓷砖、木质平台、地毯、橡胶垫上都能前行。侧向和正面扰动各测 5 次，10 次均恢复了平衡。</p>
    <p>这些记录没有覆盖崎岖地形或跑步，也没有在硬件上逐项消融时延。上肢遥操作使用另训的策略，训练时把手臂动作作为扰动，不再由行走策略输出。</p></div>
  </div>
  <details><summary>手上只有一组实机日志，先从哪里查？</summary>
    <ol><li>选一段直行接转弯的数据。把实机同一帧的原始传感器读数送进训练和部署两套预处理，逐列比较策略输入。检查腰转时差值是否恰好跟着腰速变化。</li>
    <li>若输入一致，再比较原始动作、缩放后的目标角、延迟队列读出的目标角。把两侧的单位、轴顺序、零位和时钟写在同一张表里。</li>
    <li>若目标相同而触地时横滚异常，分别对比当前姿态下的传动雅可比、等效刚度和限幅。若所有关节都晚一段时间，再核对时间戳和目标队列。</li>
    <li>报告指标时写清比较的两条曲线、滤波方式、有效片段和统计层级。只保留 RMSE 一个数，往往看不出到底哪一端有问题。</li></ol>
  </details>
  <div class="asi-links"><a href="${paper}">论文 §IV–VI ↗</a><a href="${loc}velocity_env_cfg.py#L328-L409">随机化代码 ↗</a><a href="${guide}">读 Cyclotron 训练源码</a><a href="read.html?course=acceptance">跟着日志算 RMSE</a></div>`);
  choices(host,'0',key=>{
    const [label,unit,digits,a,sa,b,sb,separated]=drData[+key];
    host.querySelector('[data-units]').textContent=label+'（'+unit+'）';
    host.querySelectorAll('.asi-bars > div').forEach((row,i)=>{
      const [mean,sd]=i?[b,sb]:[a,sa];
      row.querySelector('strong').textContent=mean.toFixed(digits)+' ± '+sd.toFixed(digits);
      row.querySelector('em').style.width=90*mean/Math.max(a,b)+'%';
    });
    host.querySelector('[data-result]').textContent=`宽范围组的均值比按实测设定组高 ${((b/a-1)*100).toFixed(1)}%（以 ${a.toFixed(digits)} 为分母）。`+(separated?'按实测设定组的 3 个种子结果都低于宽范围组的任一个。':'两组的种子结果没有完全分开。仅凭 3 次训练的均值，不能断定换个种子仍会有这样的差距。');
  });
}

export function mountGuide(root){
  const section=name=>root.querySelector('#asimov-'+name);
  ankleExperiment(section('ankle'));
  waistExperiment(section('imu'));
  mountTiming(section('time').appendChild(document.createElement('div')));
  trainingExperiment(section('policy'));
  resultExperiment(section('results'));
  const nav=root.querySelector('.asi-nav');
  const links=Array.from(nav.children);
  const parts=links.map(link=>root.querySelector(link.hash));
  let frame=0,previous=-1;
  function update(){
    frame=0;
    if(root.closest('[hidden]'))return;
    let i=0;
    const threshold=nav.getBoundingClientRect().bottom+44;
    for(let j=1;j<parts.length;j++)if(parts[j].getBoundingClientRect().top<=threshold)i=j;
    if(i!==previous)links.forEach((link,j)=>j===i?link.setAttribute('aria-current','location'):link.removeAttribute('aria-current'));
    previous=i;
  }
  function schedule(){if(!frame&&!root.closest('[hidden]'))frame=requestAnimationFrame(update)}
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  if('ResizeObserver' in window)new ResizeObserver(schedule).observe(root);
  update();
}
