import {gains,groups,step} from './pd-math.js?v=step2';

// The two designs use exactly the same joint-side armature and Kp.
// Only the effective plant inertia changes after gains have been set.
const Ja=groups[0].J;
export const kneeRatio=1+.1115/Ja; // BeyondMimic supplement, S4, left knee
const angle=20*Math.PI/180;
export function withLoad(ratio,design){
  if(!Number.isFinite(ratio)||ratio<1||ratio>8)throw RangeError('总惯量倍数超出示例范围');
  const {kp,kd}=gains(Ja,10,design);
  const J=Ja*ratio,z=kd/(2*Math.sqrt(kp*J)),hz=Math.sqrt(kp/J)/(2*Math.PI);
  const overshoot=z>=1?0:Math.exp(-Math.PI*z/Math.sqrt(1-z*z));
  return {kp,kd,J,z,hz,overshoot,at:t=>step(J,kp,kd,angle,t).q*180/Math.PI};
}

export function loadLab(host){
  const section=document.createElement('div');
  section.className='pd-box pd-load';
  section.innerHTML=`<div class="load-label"><strong>固定两组增益，逐渐加重小腿</strong><output></output></div>
    <div class="load-picks" role="group" aria-label="总惯量与驱动折算惯量之比">
      <button class="pd-btn" type="button">仅驱动</button>
      <button class="pd-btn" type="button">4 倍惯量</button>
      <button class="pd-btn" type="button">G1 左膝</button>
    </div>
    <label class="load-slider">总惯量倍数<input type="range" min="1" max="8" step="any" aria-label="总惯量倍数"></label>
    <svg class="load-curves" viewBox="0 0 360 168" role="img" aria-label="两套固定增益的带载阶跃曲线，目标角 20 度">
      <path d="M30 16H348M30 100H348M30 142H348" stroke="var(--edge)" fill="none"/>
      <path d="M30 58H348" stroke="var(--pd-warm)" stroke-dasharray="3 3" fill="none"/>
      <g fill="currentColor" font-size="10" text-anchor="end">
        <text x="25" y="20">30°</text><text x="25" y="62">20°</text>
        <text x="25" y="104">10°</text><text x="25" y="146">0°</text>
        <text x="30" y="161">0</text><text x="114" y="161">100</text>
        <text x="194" y="161">200</text><text x="272" y="161">300</text><text x="348" y="161">400 ms</text>
      </g>
      <path class="load-one" stroke="var(--blue)" fill="none" stroke-width="2.1" stroke-dasharray="6 3"/>
      <path class="load-two" stroke="var(--pd-green)" fill="none" stroke-width="2.2"/>
    </svg>
    <div class="load-answers"></div><p class="load-text"></p>`;
  host.append(section);
  const $=sel=>section.querySelector(sel);
  const presets=[1,4,kneeRatio],buttons=section.querySelectorAll('button');
  const input=$('input');
  function draw(ratio){
    input.value=ratio;
    input.setAttribute('aria-valuetext',ratio.toFixed(2)+' 倍');
    $('output').textContent=ratio.toFixed(2)+' × Jₐ';
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(Math.abs(ratio-presets[i])<.00001)));
    const runs=[withLoad(ratio,1),withLoad(ratio,2)];
    const cards=$('.load-answers');cards.replaceChildren();
    for(const [i,r] of runs.entries()){
      const line=$(i?'.load-two':'.load-one');
      line.setAttribute('d',Array.from({length:401},(_,k)=>
        (k?'L':'M')+(30+318*k/400).toFixed(2)+' '+(142-4.2*r.at(k/1000)).toFixed(2)).join(''));
      const card=document.createElement('div');
      const excess=r.overshoot*100;
      const amount=excess>0&&excess<.01?'小于 0.01':excess.toFixed(2);
      card.innerHTML=`<span>设计 ζ = ${i+1}</span><strong>带载 ζ = ${r.z.toFixed(3)}</strong><span>超调 ${amount}%</span>`;
      cards.append(card);
    }
    const [,r]=runs;
    const result=ratio===4?'第二组正好达到临界阻尼。':ratio>4?
      '第二组也会越过目标。它的首峰约为 '+(20*(1+r.overshoot)).toFixed(2)+'°。':
      '第二组仍处在过阻尼区，起步后更早减速。';
    $('.load-text').textContent=`两组的总惯量都是 ${r.J.toFixed(5)} kg·m²，有效自然频率都是 ${r.hz.toFixed(2)} Hz。${result}`;
  }
  buttons.forEach((b,i)=>b.onclick=()=>draw(presets[i]));
  input.oninput=()=>draw(input.valueAsNumber);
  draw(kneeRatio);
}
