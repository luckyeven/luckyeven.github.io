import {groups,gains,step,reflected,scale,tuning,responseMetrics} from './pd-math.js?v=step2';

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
  return {refresh:()=>seek(pos),scrub:x=>{preview=false;pause();seek(x);},replay:()=>{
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




function adjust(name,title,unit){
  return `<div class="pd-axis">
    <label for="pd-edit-${name}">${title}<small>${unit}</small></label>
    <input aria-label="${title}" class="pd-edit-${name}" id="pd-edit-${name}" type="number" inputmode="decimal" step="any" min="0">
    <input aria-label="滑动调整${title}" type="range" class="pd-${name==='kp'||name==='kd'?name+'-range':name}" min="0" step="any">
  </div>`;
}

export function responseLab(host){
  const $=box(host,`
    <div class="pd-toolhead">
      <div class="pd-pair" role="group" aria-label="选择调节量">
        <button type="button" data-pair="design">频率与阻尼</button>
        <button type="button" data-pair="gains">Kp 与 Kd</button>
      </div>
      <select aria-label="G1 关节组">
        ${groups.map((g,i)=>`<option value="${i}">G1 · ${g.name}</option>`).join('')}
        <option value="custom">自填折算惯量</option>
      </select>
      <button class="pd-btn pd-reset" type="button">重置</button>
    </div>
    <div class="pd-tune">
      <div class="pd-adjust" data-for="design">
        ${adjust('f','自然频率 fₙ','Hz')+adjust('z','阻尼比 ζ','')}
      </div>
      <div class="pd-adjust" data-for="gains" hidden>
        ${adjust('kp','Kp','N·m/rad')+adjust('kd','Kd','N·m·s/rad')}
      </div>
      <div class="pd-derived" data-for="design">
        <span>Kp <b class="pd-kp"></b> <small>N·m/rad</small></span>
        <span>Kd <b class="pd-kd"></b> <small>N·m·s/rad</small></span>
      </div>
      <div class="pd-derived" data-for="gains" hidden>
        <span>fₙ <b class="pd-hz"></b> Hz</span>
        <span>ζ <b class="pd-zeta"></b></span>
      </div>
      <div class="pd-jline"><span></span>
        <label hidden>J <input type="number" class="pd-j" aria-label="自填关节侧折算惯量" step="any" min=".000001" max="10" value=".025101925"> kg·m²</label>
        <span>ωₙ <b class="pd-omega"></b> rad/s</span>
      </div>
      <div class="pd-invalid" role="alert"></div>
    </div>
    <div class="pd-presets" role="group" aria-label="阻尼比对照">
      <button type="button" class="pd-btn" data-z="0.35">欠阻尼 0.35</button>
      <button type="button" class="pd-btn" data-z="1">临界 1</button>
      <button type="button" class="pd-btn" data-z="2">过阻尼 2</button>
      <span class="pd-regime"></span>
    </div>
    <div class="pd-display">
      <div class="pd-rotor">${pendulum}</div>
      <div class="pd-plot">
        <svg viewBox="0 0 430 176" role="img" aria-label="角度随时间变化，蓝线为当前关节，绿虚线为同频率的临界阻尼，橙色线为目标角">
          <g class="pd-ticks"></g>
          <path class="pd-line" stroke="var(--blue)" stroke-width="2.9" fill="none"/>
          <path class="pd-baseline" stroke="var(--pd-green)" stroke-width="2.1" stroke-dasharray="6 4" fill="none"/>
          <path class="pd-guide" stroke="currentColor" stroke-dasharray="2 3" opacity=".6"/>
          <circle class="pd-refpin" r="4.5" stroke="var(--surface)" stroke-width="2" fill="var(--pd-green)"/>
          <circle class="pd-pin" r="5.3" stroke="var(--surface)" stroke-width="2" fill="var(--blue)"/>
        </svg>
        <div class="pd-legend"><span>当前</span><span>同频临界</span><span>目标 20°</span></div>
      </div>
    </div>
    ${transport('关节响应')}
    <div class="pd-performance">
      <div>首次到 18° <b class="pd-t90"></b></div>
      <div>临界时 <b class="pd-compare"></b></div>
      <div>超调 <b class="pd-over"></b></div>
    </div>
    <div class="pd-insight"></div>
    <div class="pd-bars">
      <div>${bar('p','P 回正')+bar('d','D 制动')+bar('sum','合力矩')}</div>
      <div class="pd-state"><b></b><span></span><small>力矩单位 N·m，向右为正</small></div>
    </div>
    <div class="pd-warning" role="status"></div>`);
  const shell=$('.pd-toolhead').parentElement;
  shell.classList.add('pd-response');
  const target=20*DEG,defaultJ=groups[0].J;
  const keys=['f','z','kp','kd'],input={},range={};
  for(const name of keys){
    input[name]=$('.pd-edit-'+name);
    range[name]=input[name].nextElementSibling;
  }
  let mode='design',values,span,peakAngle,group;
  const x=u=>35+379*u,y=q=>148-130*q/DEG/peakAngle;
  const sample=(t,baseline=false)=>step(values.J,values.kp,baseline?values.critical:values.kd,target,t);
  const ms=t=>compact(t*1000,1)+' ms';
  function draw(u){
    const t=u*span,{q,p,d,v,tau}=sample(t);
    $('.pd-stamp').textContent=ms(t);
    $('.pd-angle').textContent=fmt(q/DEG,1)+'°';
    $('.pd-shaft').setAttribute('transform','rotate('+(-q/DEG)+' 75 36)');
    $('.pd-guide').setAttribute('d',`M${x(u)} 9V148`);
    for(const [name,angle] of [['.pd-pin',q],['.pd-refpin',sample(t,true).q]]){
      $(name).setAttribute('cx',x(u));$(name).setAttribute('cy',y(angle));
    }
    const initial=values.kp*target,domain=Math.max(initial,Math.abs(d),Math.abs(p),Math.abs(tau));
    force($,'p',p,domain);force($,'d',d,domain);force($,'sum',tau,domain);
    const small=Math.abs(p)<.001*initial&&Math.abs(v)<.001*target*values.omega;
    $('.pd-state b').textContent=small?'已接近静止':!u?'刚收到指令':q>target?'越过了目标':v*tau<0?'正在减速':'正在加速';
    $('.pd-state span').textContent=small?'位置误差和速度都很小。':!u?'初速为零，D 项也为零。':q>target?'P 项反向，指向目标位置。':v*tau<0?'合力矩和速度方向相反。':'合力矩沿运动方向推动关节。';
    const warning=group&&initial>group.effort?
      `起步 ${compact(initial,1)} N·m，超出仿真上限 ±${group.effort} N·m。当前帧${Math.abs(tau)>group.effort?'仍超限':'在限内'}，曲线未限幅。`:'';
    if($('.pd-warning').textContent!==warning)$('.pd-warning').textContent=warning;
  }
  const clock=player($,draw,()=>span*10000,.1);

  const chart=$('.pd-plot svg');
  function seek(e){
    const rect=chart.getBoundingClientRect();
    clock.scrub(((e.clientX-rect.left)/rect.width*430-35)/379);
  }
  chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);seek(e);};
  chart.onpointermove=e=>{if(chart.hasPointerCapture(e.pointerId))seek(e);};
  function graph(){
    const {J,kp,kd,critical,z,f}=values;
    const current=responseMetrics(J,kp,kd),base=responseMetrics(J,kp,critical);
    span=Math.max(Math.min(.4,10/f),4/f,1.6*current.t90);
    peakAngle=current.overshoot>50?40:30;
    const ticks=Array.from({length:peakAngle/10+1},(_,i)=>{
      const n=i*10;
      return `<text x="26" y="${y(n*DEG)+4}" text-anchor="end">${n}°</text>
        <path d="M35 ${y(n*DEG)}H414" stroke="${n===20?'var(--pd-warm)':'var(--edge)'}" stroke-width="${n===20?1.7:1}" stroke-dasharray="${n===20?'6 4':'none'}"/>`;
    });
    $('.pd-ticks').innerHTML=ticks.join('')+[0,.25,.5,.75,1].map(u=>`<text x="${x(u)}" y="168" text-anchor="${u===1?'end':'middle'}">${+(u*span*1000).toFixed(span<.1?1:0)}${u===1?' ms':''}</text>`).join('');
    for(const name of ['.pd-line','.pd-baseline']){
      const ref=name==='.pd-baseline';
      $(name).setAttribute('d',Array.from({length:501},(_,i)=>`${i?'L':'M'}${x(i/500).toFixed(2)} ${y(sample(span*i/500,ref).q).toFixed(2)}`).join(''));
    }
    $('.pd-t90').textContent=ms(current.t90);
    $('.pd-compare').textContent=ms(base.t90);
    const nearCritical=z!==1&&Math.abs(z-1)<.00005;
    $('.pd-over').textContent=z<1&&current.overshoot<.1?'< 0.1%':fmt(current.overshoot,1)+'%';
    $('.pd-regime').textContent=nearCritical?'接近临界':z===0?'无阻尼':z===1?'临界阻尼':z<1?'欠阻尼':'过阻尼';
    const ratio=current.t90/base.t90;
    $('.pd-insight').textContent=nearCritical?'阻尼比非常接近 1，当前曲线与临界曲线几乎重合。点击「临界 1」可按精确的临界阻尼计算。':z===0?'Kd 为零，关节在 0° 到 40° 之间反复摆动。':
      z===1?'两条曲线重合。相同自然频率下，这是从静止出发最快的无超调响应。':
      z<1?'关节先到达 18°，随后越过目标。首次到达目标附近和稳定下来是两个时刻。':
      `从静止到目标角的 90%，耗时约为临界阻尼的 ${fmt(ratio)} 倍。两者均无超调，过阻尼的尾段更慢。`;
    clock.refresh();
  }

  // Controls are a view of full-precision state. Switching the editable pair
  // never reads the formatted value or the browser's rounded range thumb back.
  function reflect(active){
    const {J,f,z,kp,kd,omega,critical}=values;
    const fTop=Math.max(30,Math.ceil(f)),zTop=Math.max(4,Math.ceil(z));
    const kMax=J*(2*Math.PI*30)**2;
    const ranges={f:[Math.min(.5,f),fTop],z:[0,zTop],
      kp:[Math.min(kp,Math.max(J*Math.PI**2,(kd/200)**2/J)),Math.max(kp,kMax)],
      kd:[0,Math.max(kd,4*critical)]};
    for(const key of keys){
      const r=range[key],n=input[key];
      if(n!==active)n.value=String(+values[key].toPrecision(10));
      n.title=String(values[key]);
      n.removeAttribute('aria-invalid');
      if(r!==active){
        [r.min,r.max]=ranges[key];
        r.value=values[key];
      }
      r.setAttribute('aria-valuetext',n.value+(key==='f'?' Hz':''));
    }
    $('.pd-j').removeAttribute('aria-invalid');
    $('.pd-invalid').textContent='';
    $('.pd-jline span').textContent=group?'J = '+J.toFixed(9)+' kg·m²':'';
    $('.pd-omega').textContent=compact(omega,3);
    $('.pd-zeta').title=String(z);
    $('.pd-kp').textContent=compact(kp,5);$('.pd-kd').textContent=compact(kd,5);
    $('.pd-hz').textContent=compact(f,4);$('.pd-zeta').textContent=compact(z,4);
    for(const b of $('.pd-presets').querySelectorAll('[data-z]'))b.setAttribute('aria-pressed',Math.abs(+b.dataset.z-z)<1e-10);
    for(const b of $('.pd-pair').children)b.setAttribute('aria-pressed',b.dataset.pair===mode);
    for(const panel of shell.querySelectorAll('[data-for]'))panel.hidden=panel.dataset.for!==mode;
  }
  function invalid(field,text){
    field.setAttribute('aria-invalid','true');
    $('.pd-invalid').textContent=text+' 图中保留上次有效值。';
  }
  function compute(key='',active=null,reset=false){
    const g=groups[$('select').value],j=$('.pd-j');
    j.parentElement.hidden=!!g;
    const J=g?g.J:j.valueAsNumber;
    if(!Number.isFinite(J)||J<.000001||J>10)return invalid(j,'惯量范围为 0.000001 到 10 kg·m²。');
    // Updating either member only changes that member. The other remains exact.
    let {f,z,kp,kd}=reset?{f:10,z:2}:values;
    if(key){
      let v=active.valueAsNumber;
      if(active===range[key])v=key==='f'?+v.toFixed(1):key==='z'?+v.toFixed(2):+v.toPrecision(5);
      if(!Number.isFinite(v)||v<0||((key==='kp'||key==='f')&&v===0))
        return invalid(active,key==='kp'||key==='f'?'请输入大于零的数值。':'请输入非负数。');
      if(key==='kp')kp=v;
      if(key==='kd')kd=v;
      if(key==='f')f=v;
      if(key==='z')z=v;
    }
    if(mode==='design')({kp,kd}=gains(J,f,z));
    else if(key==='z')kd=2*z*Math.sqrt(J*kp);
    else ({hz:f,zeta:z}=tuning(J,kp,kd));
    if(!(f>=.1&&f<=1000&&z>=0&&z<=100.0000001))
      return invalid(active||j,'演示范围为 0.1 至 1000 Hz，阻尼比 0 至 100。请调整输入。');
    values={J,f,z,kp,kd,omega:2*Math.PI*f,critical:2*J*(2*Math.PI*f)};
    group=g;
    reflect(active);graph();
  }
  for(const key of keys){
    const n=input[key],r=range[key];
    n.oninput=()=>compute(key,n);

    n.onblur=()=>{if(!n.hasAttribute('aria-invalid'))n.value=String(+values[key].toPrecision(10));};
    r.oninput=()=>compute(key,r);
    r.onchange=()=>{if(!$('.pd-invalid').textContent)reflect();};
  }
  $('.pd-j').oninput=()=>compute();
  $('select').oninput=()=>compute();
  for(const b of $('.pd-pair').children)b.onclick=()=>{
    mode=b.dataset.pair;
    if($('.pd-j').hasAttribute('aria-invalid')){
      $('select').value=group?String(groups.indexOf(group)):'custom';
      $('.pd-j').parentElement.hidden=!!group;
      if(!group)$('.pd-j').value=String(values.J);
    }
    reflect();
  };
  for(const b of $('.pd-presets').querySelectorAll('[data-z]'))b.onclick=()=>{
    range.z.value=b.dataset.z;
    compute('z',range.z);clock.replay();
  };
  $('.pd-reset').onclick=()=>{
    mode='design';$('select').value='0';$('.pd-j').value=defaultJ;
    compute('',null,true);clock.replay();
  };
  compute('',null,true);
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
