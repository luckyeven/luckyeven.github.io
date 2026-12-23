// Left ankle in millimetres relative to the pitch axis. Geometry estimates:
// github.com/asimovinc/cyclotron/blob/8872e0a3364b26b560c81d2fcf94a748124dcf73/source/cyclotron/cyclotron/assets/robots/asimov_1_ankle_kinematics.py
// Independently solve the two constant rod-length constraints in motor coordinates.
const {sin, cos} = Math;
const radius = 40.5 / 2.02;
const motorK = 27.5;
const source = 'https://github.com/asimovinc/cyclotron/blob/8872e0a3364b26b560c81d2fcf94a748124dcf73/source/cyclotron/cyclotron/assets/robots/';

function foot(p, r, [x, y, z]) {
  const h = z * cos(r) - y * sin(r) - 10;
  return [(x - 1.5) * cos(p) + h * sin(p), y * cos(r) + z * sin(r), h * cos(p) - (x - 1.5) * sin(p)];
}
function branch(p, r, side) {
  const pivot = [40.5, 0, side < 0 ? 211.96 : 141.96];
  const joint = foot(p, r, [42, side * 16, 0]);
  const length = Math.hypot(radius - 16, pivot[2] + 10);
  // Iterate near the upright branch only. The teaching controls stay well away
  // from the singularity where the crank tangent becomes normal to the rod.
  let angle = -side * 2.02 * p - 0.80 * r;
  for (let i = 0; i < 8; i++) {
    const c = side * radius * cos(angle), s = side * radius * sin(angle);
    const tip = [pivot[0], c, pivot[2] + s];
    const [x,y,z] = joint.map((v,k) => v - tip[k]);
    const gap = x*x + y*y + z*z - length*length;
    const d = z * c - y * s;
    if (Math.abs(gap) < 1e-8) {
      // Differentiate |joint - tip|² = length² with respect to p, r.
      const dp = (x * joint[2] - z * joint[0]) / d;
      const dr = -side * 16 * ((x * sin(p) + z * cos(p)) * cos(r) + y * sin(r)) / d;
      return {angle, pivot, joint, tip, length, dp, dr};
    }
    angle += gap / (2*d);
  }
  throw new RangeError('姿态超出左踝演示范围');
}

// Reconstruct the direct-gain comparison from the paper's rounded zero-pose
// ratios. Current pose and *tracking error* are independent inputs.
export function ankleResponse(pitch, roll, pitchError, rollError, direct = false) {
  const motors = [-1,1].map(side => branch(pitch, roll, side));
  const gains = direct ? [2 * 2.02**2 * motorK, 2 * .80**2 * motorK] : [motorK, motorK];
  const stiffness = (a,b) => motors.reduce((sum,m,i) => sum + m[a]*gains[i]*m[b], 0);
  const pp = stiffness('dp','dp'), pr = stiffness('dp','dr'), rr = stiffness('dr','dr');
  const pitchTorque = pp * pitchError + pr * rollError;
  const rollTorque = pr * pitchError + rr * rollError;
  const rollParts = motors.map(({dp,dr},i) => dr * gains[i] * (dp * pitchError + dr * rollError));
  return {motors, gains, pp, pr, rr, pitchTorque, rollTorque, rollParts};
}

const fmt = (v, n=2) => (Math.abs(v) < .5 * 10**-n ? 0 : v).toFixed(n).replace('-', '−');
const pos = ([x,y,z]) => [124 + .6*x + .8*y, 219 + .32*x - .24*y - .9165*z].map(v=>v.toFixed(2)).join(',');
const outline = [[-65,-32],[-54,-41],[108,-45],[136,-32],[136,32],[108,45],[-54,41],[-65,32]];
const corners = outline.map(([x,y]) => [x,y,-26]);

function renderLinkage(svg, p, motors) {
  const set = (name, points) => svg.querySelector('.aa-'+name).setAttribute('points', points.map(pos).join(' '));
  const upper = corners.map(pt=>foot(p,0,pt));
  const lower = outline.map(([x,y])=>foot(p,0,[x,y,-44]));
  set('ghost', corners.map(pt=>foot(0,0,pt)));
  set('sole', [...upper.slice(0,5), ...lower.slice(0,5).reverse()]);
  set('deck', upper);
  set('bracket', [upper[0], upper[3], motors[0].joint]);
  set('coupler', [[0,0,0],foot(p,0,[0,0,0]),...motors.map(m=>m.joint)]);
  motors.forEach(({pivot,tip,joint,angle},i)=>{
    set('branch'+i, [pivot,tip,joint]);
    set('arm'+i, [pivot,tip]);
    for (const [k,point] of [pivot,tip,joint].entries()){
      svg.querySelector('.aa-dot'+i+k).setAttribute('transform', 'translate('+pos(point)+')');
    }
    svg.querySelector('.aa-value'+i).textContent=fmt(angle,3)+' rad';
  });
}

function linkage() {
  return `<svg viewBox="0 0 302 312" role="img" aria-label="左踝两根定长推杆分别连接电机曲柄和脚板。动画中小腿固定，虚线是脚板零位。">
    <g stroke="var(--edge)" stroke-width="1" fill="none">
      <path d="M16 290H286M16 245H286M16 200H286M16 155H286M16 110H286M16 65H286M16 20H286" stroke-dasharray="2 4"/>
      <path d="M124 16V222" stroke-dasharray="4 4"/>
    </g>
    <polygon class="aa-ghost" stroke="var(--muted)" stroke-dasharray="4 4" fill="none"/>
    <polygon class="aa-sole" fill="var(--aa-rim)" stroke="var(--aa-rim)"/>
    <polygon class="aa-deck" fill="var(--aa-plate)" stroke="var(--aa-rim)"/>
    <polygon class="aa-bracket" fill="var(--aa-rim)" opacity=".72"/>
    <path d="M109 16H136L130 215H117Z" fill="var(--aa-plate)" stroke="var(--aa-rim)"/>
    <path d="M113 19L120 205" stroke="var(--surface)" stroke-width="3"/>
    <path d="M125 24L148 38M125 90L148 102" stroke="var(--aa-rim)" stroke-width="18" stroke-linecap="round"/>
    <polyline class="aa-coupler" stroke="var(--aa-rim)" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="124" cy="219" r="7" fill="var(--aa-plate)" stroke="var(--ink)" stroke-width="2"/>
    <path d="M19 213H82L112 219" stroke="var(--muted)" fill="none"/>
    <text x="19" y="207" fill="var(--muted)" font-size="13">俯仰轴</text>
    ${[1,0].map(i=>`<g fill="${i?'var(--accent)':'var(--blue)'}">
      <path d="${i?'M164 94L193 77H275':'M136 37L95 49H19'}" stroke="currentColor" opacity=".4" fill="none"/>
      <text x="${i?193:19}" y="${i?70:42}" font-weight="700" font-size="14">电机 ${i?'B':'A'}</text>
      <text x="${i?193:19}" y="${i?95:67}" class="aa-value${i}" font-size="13"></text>
      <g stroke="${i?'var(--accent)':'var(--blue)'}" fill="none" stroke-linecap="round">
        <polyline class="aa-branch${i}" stroke-width="3.2"/>
        <polyline class="aa-arm${i}" stroke-width="7"/>
      </g>
      ${[9,4,4].map((r,j)=>`<circle class="aa-dot${i}${j}" r="${r}" stroke="var(--surface)" stroke-width="1.5"/>`).join('')}
    </g>`).join('')}
  </svg>`;
}

function range(key, name, min, max, step, value) {
  return `<label class="aa-control"><span>${name} <b data-aa="${key}"></b></span>
    <input aria-label="${name}，单位弧度" type="range" name="${key}" min="${min}" max="${max}" step="${step}" value="${value}">
  </label>`;
}

const derivation = `<details><summary>从电机角推到关节力矩</summary>
  <p><strong>① 先看角度。</strong>用 p 表示俯仰，r 表示横滚。零位附近，按论文式 (1) 的近似传动比，两台电机的角度变化为</p>
  <div class="aa-math">Δq<sub>A</sub> ≈ 2.02 Δp − 0.80 Δr<br>Δq<sub>B</sub> ≈ −2.02 Δp − 0.80 Δr</div>
  <p>脚尖上下动，两台电机转向相反。脚板左右倾，两台电机同向转。把这两行系数排成矩阵就是零位的雅可比矩阵 J。固件用几何映射把脚板目标换成电机目标，再用逆映射把编码器读数换回脚板角。作者在离线求逆时用牛顿迭代，运行时查表。</p>
  <p><strong>② 再看力矩。</strong>把位置误差定义为目标减实测，写成 e = [e<sub>p</sub>, e<sub>r</sub>]ᵀ。对小误差，电机误差约为 Je。电机各自用比例增益乘误差，得到 τ<sub>m</sub> ≈ K<sub>m</sub>Je。忽略传动损失，脚板虚功等于两电机虚功之和。</p>
  <div class="aa-math">τ<sub>j</sub>ᵀ δq = τ<sub>m</sub>ᵀ J δq<br>τ<sub>j</sub> = Jᵀ τ<sub>m</sub> ≈ Jᵀ K<sub>m</sub> J e</div>
  <p>因此刚度要换算两次。用 K<sub>m</sub> = diag(k<sub>A</sub>, k<sub>B</sub>) 展开，交叉刚度 K<sub>rp</sub> ≈ 2.02 × 0.80 × (k<sub>B</sub> − k<sub>A</sub>)。两台电机都取 27.5 时，零位交叉项抵消。</p>
  <div class="aa-math">τ<sub>r</sub> ≈ K<sub>rp</sub> e<sub>p</sub> + K<sub>rr</sub> e<sub>r</sub></div>
  <p>把横滚误差 e<sub>r</sub> 设为零，第一项仍可能存在。用图中「照搬」的零位数据算一次，−305.03 × 0.02 ≈ −6.10 N·m。这就是俯仰误差带来的横滚力矩。换回相同电机增益后，零位只剩两项主刚度。</p>
  <div class="aa-math">K<sub>pp</sub> ≈ 2 × 2.02² × 27.5 ≈ 224.42<br>K<sub>rr</sub> ≈ 2 × 0.80² × 27.5 = 35.20</div>
  <p>两项之比约为 6.38。若要求另一种比例，反解 K<sub>m</sub> = J⁻ᵀ K<sub>j</sub> J⁻¹ 后一般会出现非零的交叉项。电机 A 就得读电机 B 的误差，两个独立的 PD 回路无法直接做到。</p>
  <p><strong>③ 最后换姿态。</strong>连杆的力臂会变，所以训练时每个物理步都要按当前姿态重算 J。阻尼也按 D<sub>j</sub> = Jᵀ D<sub>m</sub> J 换算，两台电机的阻尼均为 1.25 N·m·s/rad。本例令速度误差为零，只显示位置项。</p>
  <p>动画依照 <a href="${source}asimov_1_ankle_kinematics.py">左踝几何参数</a>，以推杆长度不变为约束求解电机角与 J，按 <a href="${source}asimov_1_ankle_actuator.py">执行器代码</a> 换算刚度。几何尺寸由网格和 URDF 估得，零位横滚传动比约 0.798，故动画给出 35.03，手算用 0.80 得到 35.20。脚板外形仅作示意。</p>
</details>`;


export function mountAnkle(host) {
  host.innerHTML = `<div class="aa-lab">
    <h4>横滚已经到位，为什么还有横滚力矩？</h4>
    <p>左踝在零位，只有俯仰还差 0.02 rad。先看电机 A、B 的横滚分量，再切到「照搬关节增益」。两项还能抵消吗？</p>
    <div class="aa-panel">
      <div class="aa-scene">
        ${linkage()}
        ${range('pose','当前俯仰角',-.30,0,.001,0)}
        <div class="aa-transport">
          <button type="button" data-play>播放到站姿</button>
          <button type="button" data-step aria-label="俯仰角减小 0.05 弧度">−0.05</button>
          <button type="button" data-reset>复位</button>
        </div>
      </div>
      <div class="aa-values">
        <div class="aa-switch" role="group" aria-label="电机刚度的设置方式">
          <button type="button" aria-pressed="true">按传动映射</button>
          <button type="button" aria-pressed="false">照搬关节增益</button>
        </div>
        <div class="aa-km">电机刚度 <b data-aa="gains"></b> <span>N·m/rad</span></div>
        <div class="aa-matrices">
          ${[['J · 传动比','ap','ar','bp','br'],['Kⱼ · 刚度','pp','pr','rp','rr']].map(([label,...keys])=>`<div>${label}
            <div class="aa-matrix">${keys.map(key=>`<span data-aa="${key}"></span>`).join('')}</div>
          </div>`).join('')}
        </div>
        <div class="aa-legend">列按俯仰、横滚排列。J 的两行对应电机 A、B，Kⱼ 的两行对应俯仰、横滚。<strong>橙色为交叉刚度</strong>，单位 N·m/rad。</div>
        <div class="aa-errors">${range('ep','俯仰误差',-.03,.03,.001,.02)}${range('er','横滚误差',-.03,.03,.001,0)}</div>
        <div class="aa-torques">
          <div>俯仰力矩 <b data-aa="pt"></b></div>
          <div>横滚力矩 <b data-aa="rt"></b></div>
        </div>
        <div class="aa-sum">两台电机各贡献了多少横滚力矩？<span>（N·m）</span>
          <div>电机 A <span class="aa-track"><i></i></span> <b data-aa="partA"></b></div>
          <div>电机 B <span class="aa-track"><i></i></span> <b data-aa="partB"></b></div>
        </div>
      </div>
    </div>
    <p>切回「按传动映射」，播放到站姿。电机刚度始终是 27.5，左踝的俯仰刚度却从 224.42 升到 385.80 N·m/rad。脚板转动时推杆的力臂变了，仿真若一直用零位刚度，就会把站姿下的踝关节算得太软。</p>
    <p class="aa-note">播放时，左踝从零位转到模型站姿（−0.30 rad），横滚角保持为零。每一帧都假设目标跟着当前角度移动，保留你设置的误差。图中短条以当帧较大的分量绝对值为满格。力矩为限幅前的静态计算值，未模拟接触或步态。「照搬」按论文零位近似值重建。</p>
    ${derivation}
  </div>`;
  const lab = host.firstElementChild;
  const svg = lab.querySelector('svg');
  const [pose,ep,er] = lab.querySelectorAll('input');
  const [mapped,copy] = lab.querySelectorAll('.aa-switch button');
  const bars = lab.querySelectorAll('.aa-track i');
  const play = lab.querySelector('[data-play]');
  const step = lab.querySelector('[data-step]');
  const values = Object.fromEntries(Array.from(lab.querySelectorAll('[data-aa]'), el=>[el.dataset.aa,el]));
  let direct = false, raf = 0;
  const read = () => {
    const p = pose.valueAsNumber, a = ep.valueAsNumber, b = er.valueAsNumber;
    const {motors,gains,pp,pr,rr,pitchTorque,rollTorque,rollParts} = ankleResponse(p,0,a,b,direct);
    renderLinkage(svg,p,motors);
    const [A,B] = motors;
    const scale = Math.max(.001, ...rollParts.map(Math.abs));
    bars.forEach((bar,i)=>{
      bar.style.width = (50*Math.abs(rollParts[i])/scale)+'%';
      bar.style.left = (50+50*Math.min(0,rollParts[i]/scale))+'%';
    });
    const readings = {
      pose: fmt(p,3)+' rad', ep: fmt(a,3)+' rad', er: fmt(b,3)+' rad',
      gains:'A '+fmt(gains[0])+'　B '+fmt(gains[1]), ap:fmt(A.dp,3), ar:fmt(A.dr,3), bp:fmt(B.dp,3), br:fmt(B.dr,3),
      pp:fmt(pp), pr:fmt(pr), rp:fmt(pr), rr:fmt(rr), pt:fmt(pitchTorque,3)+' N·m', rt:fmt(rollTorque,3)+' N·m',
      partA:fmt(rollParts[0],3), partB:fmt(rollParts[1],3),
    };
    for (const [key,value] of Object.entries(readings)) values[key].textContent=value;
    mapped.setAttribute('aria-pressed',String(!direct));
    copy.setAttribute('aria-pressed',String(direct));
    step.disabled = p <= -.30;
    play.textContent = raf ? '暂停' : p <= -.30 ? '重新播放' : p < 0 ? '继续到站姿' : '播放到站姿';
  };
  const stop = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      read();
    }
  };
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  play.onclick = () => {
    if (raf) {stop();return;}
    const start = pose.valueAsNumber <= -.30 ? 0 : pose.valueAsNumber;
    let then;
    const tick = now => {
      if (document.hidden || !host.getClientRects().length) {stop();return;}
      then ??= now;
      const elapsed = now-then;
      const offset = reduced?.matches ? .05 * Math.floor(elapsed/850) : elapsed/17000;
      pose.value = String(Math.max(-.30, start-offset));
      raf = pose.valueAsNumber <= -.30 ? 0 : requestAnimationFrame(tick);
      read();
    };
    raf = requestAnimationFrame(tick);
    read();
  };
  step.onclick = () => {stop();pose.stepDown(50);read();};
  lab.querySelector('[data-reset]').onclick = () => {
    stop();
    for (const el of [pose,ep,er]) el.value=el.defaultValue;
    direct=false;
    read();
  };
  for (const el of [pose,ep,er]) el.oninput=()=>{stop();read();};
  for (const el of [mapped,copy]) el.onclick=()=>{direct=el===copy;read();};
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stop();});
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry])=>{if (!entry.isIntersecting) stop();}).observe(lab);
  }
  read();
}
