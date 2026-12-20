import {groups,gains,step,reflected,scale} from './pd-math.js';

const DEG=Math.PI/180;
const box=(host,source)=>{
  const n=document.createElement('div');
  n.className='pd-box';n.innerHTML=source;
  host.append(n);
  return selector=>n.querySelector(selector);
};
const compact=(v,d)=>Math.abs(v)>=1000||v!==0&&Math.abs(v)<10**-d?v.toExponential(2):fmt(v,d);
const fmt=(v,d=2)=>Math.abs(v)<.5*10**-d?(0).toFixed(d):v.toFixed(d).replace('-','−');
function transport(label){
  return `<div class="pd-play">
    <button class="pd-btn primary pd-toggle" type="button">播放</button>
    <button class="pd-btn pd-home" type="button">回起点</button>
    <input type="range" class="pd-scrub" aria-label="${label}回放进度" min="0" max="1000" step="1">
    <output class="pd-stamp"></output>
  </div>`;
}
// Playback is separate from physical time. A cursor and the animated object
// always read the same sample, including when scrubbing backwards.
function player($,draw,duration,start){
  const play=$('.pd-toggle'),slider=$('.pd-scrub');
  let next=0,last=0,pos=start,preview=true;
  function seek(x){
    pos=Math.min(1,Math.max(0,x));slider.value=Math.round(pos*1000);
    draw(pos);
    slider.setAttribute('aria-valuetext',$('.pd-stamp').textContent);
    play.textContent=next?'暂停':pos===1?'重播':'播放';
  }
  function pause(){
    if(next)cancelAnimationFrame(next);
    next=0;seek(pos);
  }
  function tick(now){
    const dt=Math.max(0,now-last);last=now;
    if(!play.isConnected||document.hidden){pause();return;}
    seek(pos+dt/duration());
    if(pos>=1){pause();return;}
    next=requestAnimationFrame(tick);
  }
  function run(){
    if(next){pause();return;}
    last=performance.now();next=requestAnimationFrame(tick);seek(preview||pos===1?0:pos);preview=false;
  }
  play.onclick=run;
  slider.oninput=()=>{preview=false;const v=Number(slider.value);pause();seek(v/1000);};
  $('.pd-home').onclick=()=>{pause();seek(0);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&next)pause();});
  if('IntersectionObserver' in window){
    new IntersectionObserver(entries=>{
      if(!entries.at(-1).isIntersecting&&next)pause();
    }).observe(play.closest('.pd-box'));
  }
  return {refresh:()=>seek(pos),replay:()=>{
    pause();
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)seek(start);
    else{seek(0);run();}
  }};
}

const bar=(id,label)=>`<div class="pd-force" data-term="${id}">
  <span>${label}</span><i><b></b></i><output></output></div>`;
function force($,id,x,domain){
  const row=$('[data-term="'+id+'"]'),meter=row.querySelector('b');
  meter.style.left=(50+Math.min(0,x/domain*50))+'%';
  meter.style.width=Math.abs(x)/domain*50+'%';
  row.querySelector('output').textContent=compact(x,2);
}
function knob(label,cls,min,max,step,value){
  return `<label class="pd-knob"><span>${label}</span><output></output>
    <input class="${cls}" type="range" min="${min}" max="${max}" step="${step}"
      value="${value}" aria-label="${label}"></label>`;
}
function read($,selector,unit,d=1){
  const input=$(selector),val=Number(input.value),txt=val.toFixed(d)+unit;
  input.previousElementSibling.textContent=txt;
  input.setAttribute('aria-valuetext',txt);
  return val;
}
const pendulum=`<svg viewBox="0 0 210 190" role="img" aria-label="旋转关节与目标的侧视示意，虚线为目标">
  <defs>
    <linearGradient id="pd-arm" x2="1" y2="0">
      <stop stop-color="#254589"/><stop offset=".46" stop-color="#447af6"/><stop offset="1" stop-color="#2646a8"/>
    </linearGradient>
    <pattern id="pd-dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".85" fill="currentColor" opacity=".18"/></pattern>
  </defs>
  <rect width="210" height="190" fill="url(#pd-dots)" rx="12"/>
  <g fill="none" stroke="currentColor">
    <path d="M75 36V176 M75 170A134 134 0 0 0 170 131" opacity=".38" stroke-dasharray="3 4"/>
    <path d="M51 1L53 34 Q75 64 97 34 L99 1" stroke-width="2" opacity=".5"/>
    <path d="M75 36V174" transform="rotate(-20 75 36)" stroke="var(--pd-warm)" stroke-dasharray="4 3" stroke-width="2.5"/>
    <circle cx="120.84" cy="161.9" r="5" stroke="var(--pd-warm)" stroke-width="2"/>
  </g>
  <g class="pd-shaft" fill="url(#pd-arm)">
    <path d="M56 36 Q75 20 94 36 L90 73 L84 139 Q75 152 66 139 L60 73Z"/>
    <path d="M68 62L72 132" stroke="#9bbdff" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="75" cy="145" r="10" fill="#1c354f"/><circle cx="75" cy="145" r="5" fill="#9dc9ff"/>
    <path d="M75 145V169" stroke="var(--blue)" stroke-width="2"/>
  </g>
  <circle cx="75" cy="36" r="20" fill="#243854" stroke="#8bb5ff" stroke-width="2"/>
  <circle cx="75" cy="36" r="12" fill="none" stroke="#a9c6fe" stroke-width="1.5"/>
  <circle cx="75" cy="36" r="4" fill="#ecf5ff"/>
  <text x="197" y="30" text-anchor="end" font-size="20" font-weight="bold" fill="var(--blue)" class="pd-angle"></text>
  <text x="196" y="51" text-anchor="end" font-size="12" fill="var(--pd-warm)">目标 20°</text>
</svg>`;

export function responseLab(host){
  const $=box(host,`
    <div class="pd-presets" role="group" aria-label="阻尼比对照">
      <button class="pd-btn" data-z="0.35">欠阻尼 0.35</button>
      <button class="pd-btn" data-z="1">临界 1</button>
      <button class="pd-btn" data-z="2">论文取值 2</button>
      <button class="pd-btn pd-reset">恢复 G1 膝</button>
    </div>
    <div class="pd-display">
      <div class="pd-rotor">${pendulum}</div>
      <div class="pd-plot">
        <svg viewBox="0 0 430 176" role="img" aria-label="零初速单轴响应，横轴时间，纵轴角度">
          <g class="pd-ticks"></g>
          <path class="pd-line" stroke="var(--blue)" stroke-width="2.6" fill="none"/>
          <path class="pd-guide" stroke="currentColor" stroke-dasharray="2 3" opacity=".6"/>
          <circle class="pd-pin" r="5.3" stroke="var(--surface)" stroke-width="2" fill="var(--blue)"/>
        </svg>
        <div class="pd-legend"><span>实际角度</span><span>目标角度</span><b></b></div>
      </div>
    </div>
    ${transport('关节响应')}
    <div class="pd-bars">
      <div>${bar('p','P 回正')+bar('d','D 制动')+bar('sum','合力矩')}</div>
      <div class="pd-state"><b></b><span></span><small>力矩单位 N·m，向右为正</small></div>
    </div>
    <div class="pd-controls">
      <label class="pd-model">关节侧惯量 J
        <select aria-label="G1 关节组">
        ${groups.map((g,i)=>`<option value="${i}">G1 · ${g.name}</option>`).join('')}
        <option value="custom">自填折算惯量</option>
        </select>
      </label>
      ${knob('自然频率 fₙ','pd-f',3,25,.5,10)}
      ${knob('阻尼比 ζ','pd-z',.2,3,.05,2)}
    </div>
    <div class="pd-jline"><span></span>
      <label hidden>J <input type="number" class="pd-j" aria-label="自填关节侧折算惯量" step="any" min=".000001" max="10" value=".025101925"> kg·m²</label>
    </div>
    <div class="pd-stats">
      <div><small>ωₙ · rad/s</small><b class="pd-omega"></b></div>
      <div><small>Kp · N·m/rad</small><b class="pd-kp"></b></div>
      <div><small>Kd · N·m·s/rad</small><b class="pd-kd"></b></div>
    </div>
    <div class="pd-warning" role="status"></div>
    <div class="pd-insight"></div>`);
  let J,kp,kd,span;
  const target=20*DEG,x=u=>35+379*u,y=q=>148-4.2*q/DEG;
  const sample=t=>step(J,kp,kd,target,t);
  function draw(u){
    const t=u*span,{q,p,d,v,tau}=sample(t);
    $('.pd-stamp').textContent=Math.round(t*1000)+' ms';
    $('.pd-angle').textContent=fmt(q/DEG,1)+'°';
    $('.pd-shaft').setAttribute('transform','rotate('+(-q/DEG)+' 75 36)');
    $('.pd-guide').setAttribute('d',`M${x(u)} 9V148`);
    $('.pd-pin').setAttribute('cx',x(u));$('.pd-pin').setAttribute('cy',y(q));
    const domain=Math.max(kp*target,Math.abs(d),Math.abs(p),Math.abs(tau));
    force($,'p',p,domain);force($,'d',d,domain);force($,'sum',tau,domain);
    const small=Math.abs(p)+Math.abs(d)<.001*kp*target;
    $('.pd-state b').textContent=small?'已接近静止':!u?'刚收到指令':q>target?'越过了目标':v*tau<0?'正在减速':'正在加速';
    $('.pd-state span').textContent=small?'位置误差和速度都很小。':!u?'速度为零，D 项还没有出力。':q>target?'P 项反向，指向目标位置。':v*tau<0?'合力矩和速度方向相反。':'合力矩沿运动方向推动关节。';
  }
  const clock=player($,draw,()=>span*10000,.1);
  function compute(){
    const g=groups[$('select').value],input=$('.pd-j');
    const hz=read($,'.pd-f',' Hz'),z=read($,'.pd-z','',2);
    input.parentElement.hidden=!!g;
    if(!g&&(!input.value||!input.validity.valid)){
      $('.pd-warning').textContent='请填 0.000001 到 10 之间的惯量。图和结果保留上次有效值。';return;
    }
    J=g?g.J:input.valueAsNumber;
    const data=gains(J,hz,z);
    kp=data.kp;kd=data.kd;
    span=Math.ceil(Math.max(.4,Math.min(2,4/hz*Math.max(1,z/2)))*20)/20;
    $('.pd-jline span').textContent=g?g.model+'　J = '+J.toFixed(9)+' kg·m²':'';
    $('.pd-omega').textContent=fmt(data.omega,3);
    $('.pd-kp').textContent=compact(kp,5);$('.pd-kd').textContent=compact(kd,5);
    for(const b of $('.pd-presets').querySelectorAll('[data-z]'))b.setAttribute('aria-pressed',+b.dataset.z===z);
    const ticks=[0,10,20,30].map(n=>`<text x="26" y="${y(n*DEG)+4}" text-anchor="end">${n}°</text>
      <path d="M35 ${y(n*DEG)}H414" stroke="${n===20?'var(--pd-warm)':'var(--edge)'}" stroke-width="${n===20?1.7:1}" stroke-dasharray="${n===20?'6 4':'none'}"/>`);
    $('.pd-ticks').innerHTML=ticks.join('')+[0,.25,.5,.75,1].map(u=>`<text x="${x(u)}" y="168" text-anchor="${u===1?'end':'middle'}">${Math.round(u*span*1000)}${u===1?' ms':''}</text>`).join('');
    $('.pd-line').setAttribute('d',Array.from({length:501},(_,i)=>`${i?'L':'M'}${x(i/500).toFixed(2)} ${y(sample(span*i/500).q).toFixed(2)}`).join(''));
    $('.pd-legend b').textContent=z===1?'临界阻尼':z<1?'欠阻尼':'过阻尼';
    $('.pd-insight').textContent=z<1?'理论首峰超过目标约 '+fmt(100*Math.exp(-Math.PI*z/Math.sqrt(1-z*z)),1)+'%。拖到峰顶看，速度刚好归零，P 项已反向。':
      z===1?'初速为零时，临界阻尼是相同自然频率下最快的无超调响应。':'过阻尼响应后段由衰减较慢的分量主导。与「临界 1」对照，末段趋近目标的时间更长。';
    $('.pd-warning').textContent=g&&kp*target>g.effort?`起步需要 ${fmt(kp*target,1)} N·m，超过该组仿真上限 ${g.effort} N·m。图中未限幅，真实响应会不同。`:'';
    clock.refresh();
  }
  for(const id of ['.pd-j','.pd-f','.pd-z','select'])$(id).oninput=compute;
  for(const b of $('.pd-presets').querySelectorAll('[data-z]'))b.onclick=()=>{
    $('.pd-z').value=b.dataset.z;compute();clock.replay();
  };
  $('.pd-reset').onclick=()=>{
    $('select').value='0';$('.pd-f').value=10;$('.pd-z').value=2;compute();clock.replay();
  };
  compute();
}

export function gearLab(host){
  const parts=[
    {name:'电机转子',ratio:22.5,J:4.89e-5},
    {name:'第一级输出',ratio:5,J:1.09e-5},
    {name:'第二级输出',ratio:1,J:7.38e-5}
  ];
  const $=box(host,`<div class="pd-dials">${parts.map(({name,J,ratio},i)=>`
    <div><strong>${name}</strong>
      <svg viewBox="-55 -55 110 110" aria-hidden="true">
        <circle r="48" fill="none" stroke="var(--edge)" stroke-width="6"/>
        <circle r="48" stroke="currentColor" stroke-dasharray="1.1 7.278" fill="none" stroke-width="5" opacity=".6"/>
        <circle r="38" fill="var(--tab)" stroke="currentColor"/>
        <g class="pd-spin-${i}">
          <path d="M-4 3L0 -36L4 3Z" fill="currentColor"/>
          <circle r="8" fill="var(--surface)" stroke="currentColor" stroke-width="4"/>
          <circle cy="-29" r="5" fill="currentColor"/>
        </g>
      </svg>
      <output></output><small>${ratio}² × 惯量</small><b>${reflected(J,ratio).toFixed(9)}</b>
    </div>`).join('')}</div>
    ${transport('两级传动')}
    <div class="pd-jline">输出轴转 1 圈用 10 秒演示。表盘按转速比同步，底行是各自折算到关节侧的惯量贡献，单位 kg·m²。</div>`);
  const values=$('.pd-dials').querySelectorAll('output');
  player($,u=>{
    parts.forEach(({ratio},i)=>{
      $('.pd-spin-'+i).setAttribute('transform','rotate('+u*ratio*360+')');
      values[i].textContent=fmt(u*ratio,2)+' 圈';
    });
    $('.pd-stamp').textContent=Math.round(360*u)+'°';
  },()=>10000,.1).refresh();
}

export function actionLab(host){
  const $=box(host,`<div class="pd-controls">
    ${knob('策略动作 a','pd-a',-2,2,.05,1)}
    ${knob('偏离默认位','pd-delta',-20,20,1,0)}
    ${knob('关节速度','pd-speed',-10,10,.1,0)}
    </div>
    <div class="pd-bars">
      <div>${bar('p','P 项')+bar('d','D 项')+bar('sum','合力矩')}</div>
      <div class="pd-state"><b></b><span></span><small>力矩单位 N·m，未限幅</small></div>
    </div>
    <button class="pd-btn pd-rest">回到默认位，速度清零</button>
    <div class="pd-insight"></div>`);
  const {J,effort}=groups[0],{kp,kd}=gains(J),alpha=scale(effort,kp);
  function update(){
    const a=read($,'.pd-a','',2),offset=read($,'.pd-delta','°',0)*DEG,speed=read($,'.pd-speed',' rad/s');
    const p=kp*(alpha*a-offset),d=-kd*speed,torque=p+d;
    const max=Math.max(effort,Math.abs(torque));
    force($,'p',p,max);force($,'d',d,max);force($,'sum',torque,max);
    $('.pd-state b').textContent='目标 '+fmt(.669+alpha*a,4)+' rad';
    $('.pd-state span').textContent='当前 '+fmt(.669+offset,4)+' rad，差值 '+fmt(alpha*a-offset,4)+' rad';
    $('.pd-insight').textContent='当前合力矩为仿真上限的 '+fmt(100*torque/effort,1)+'%。'+
      (Math.abs(torque)>effort?'请求已超出 ±139 N·m，执行器无法照此输出。':offset===0&&speed===0?'位置误差仅由动作决定，合力矩占上限的比例为 a × 25%。':'当前位置或速度偏离初始条件，合力矩还包含位置反馈和速度反馈。');
  }
  $('.pd-rest').onclick=()=>{$('.pd-delta').value=0;$('.pd-speed').value=0;update();};
  for(const n of $('.pd-controls').querySelectorAll('input'))n.oninput=update;
  update();
}
