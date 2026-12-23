// Each lane has its own origin. The animation compares durations, not packet timestamps.
const TICK = 5, PERIOD = 20, END = 80;
const code = 'https://github.com/asimovinc/cyclotron/blob/8872e0a3364b26b560c81d2fcf94a748124dcf73/source/cyclotron/cyclotron/';
const letter = index => index < 0 ? '旧目标' : String.fromCharCode(65 + index);
const percent = ms => (100 * ms / END) + '%';

export function timingFrame(ms, onsetMs, steps) {
  const policy = Math.floor(ms / PERIOD);
  const lag = steps * TICK;
  const pd = Math.floor((ms - lag) / PERIOD);
  return {
    policy: letter(policy), pd: letter(pd), lag,
    due: policy * PERIOD + lag, started: ms >= onsetMs,
    offset: lag - onsetMs, nearest: Math.round(onsetMs / TICK),
    covered: onsetMs <= 25, defaultStep: steps <= 5,
  };
}

function targets(lag) {
  const block = (start, width, label) =>
    `<span style="left:${percent(start)};width:${percent(width)}" class="${width === TICK ? 'at-short' : ''}" data-slot="${label}">${width < PERIOD && label === '旧目标' ? '旧' : label}</span>`;
  let html = lag ? block(0, lag, '旧目标') : '';
  for (let start = lag, i = 0; start < END; start += PERIOD, ++i) {
    html += block(start, Math.min(PERIOD, END - start), letter(i));
  }
  return html;
}

export function mountTiming(host) {
  const root = document.createElement('div');
  root.className = 'asi-clock';
  root.innerHTML = `
    <div class="at-budget">
      <div>
        <div class="at-caption"><strong>全电机收发</strong><span>200 Hz · 每轮 5 ms</span></div>
        <div class="at-bus" aria-hidden="true"><div></div></div>
        <div class="at-caption"><b>P99 ≈ 4.6 ms</b><span>余量约 0.4 ms</span></div>
      </div>
      <p>控制板给所有电机发指令，再收齐反馈，约 99% 的轮次用时不超过 4.6 ms。收到反馈时，关节角可能还没变。论文另从固件收到指令开始计时，直到关节位置首次变化，中位数约 <b>13 ms</b>。两个统计量的起止点不同，不能相加。</p>
    </div>
    <p class="at-lead">策略每 20 ms 给出一组目标角，依次记作 A、B、C、D、E。仿真每 5 ms 算一次 PD 力矩。先看第 20 ms，策略已经给出 B，PD 正在用哪一组？</p>
    <div class="at-bench">
      <div class="at-player">
        <div class="at-top"><strong>目标角传递过程</strong><b data-at="elapsed"></b></div>
        <div class="at-scale" aria-hidden="true"><span>0</span><span>20</span><span>40</span><span>60</span><span>80 ms</span></div>
        <div class="at-rows" role="img">
          <div class="at-caption">策略输出 · 50 Hz<b data-at="out"></b></div>
          <div class="at-track at-policy">${targets(0)}</div>
          <div class="at-caption">仿真 PD 读取 · 200 Hz<b data-at="in"></b></div>
          <div class="at-track at-pd"></div>
          <div class="at-caption"><span data-at="origin"></span><b data-at="onset"></b></div>
          <div class="at-track at-onset"><i></i><em></em></div>
        </div>
        <input type="range" data-at="scrub" min="0" max="80" value="20" step="1" aria-label="回放时间，单位毫秒">
        <div class="at-playback">
          <button type="button" data-at="play">播放</button>
          <button type="button" data-at="step">步进 5 ms</button>
          <button type="button" data-at="rewind">回到开头</button>
        </div>
        <p class="at-reading" data-at="reading"></p>
      </div>
      <div class="at-panel">
        <label class="at-field">收包到关节起动 <b data-at="ms"></b>
          <input type="range" min="0" max="60" value="13" step="1" data-at="delay">
        </label>
        <label class="at-field">仿真目标延迟 <b data-at="n"></b>
          <input type="range" min="0" max="12" value="3" step="1" data-at="steps">
        </label>
        <div class="at-presets">
          <button type="button" data-at="reset">论文 13 ms</button>
          <button type="button" data-at="long">假设 35 ms</button>
        </div>
        <p data-at="compare" role="status"></p>
        <p class="at-foot">橙点标出固件收包后关节开始运动的时刻。蓝、绿两行从仿真写入 A 计时。绿格从 PD 读到目标开始，关节何时动还取决于力矩、惯量和摩擦。</p>
      </div>
    </div>
    <details class="at-notes">
      <summary>13 ms 怎么测？如何和训练代码对上？</summary>
      <p><b>阶跃法。</b>作者把机器人悬空，给单个腿部关节施加 0.1 rad 阶跃。收包时刻用固件时钟记录，位置反馈每 5 ms 一帧，在相邻帧间插值估计起动时刻。5 次阶跃的中位数约 13 ms，单次分辨率约 ±2.5 ms。图中 13 ms 是该中位数，其他位置仅供试算。</p>
      <p><b>正弦复核。</b>同一条 1 Hz、振幅 0.2 rad 的指令，在实机和 MuJoCo 上用相同的 PD 增益回放。12 个腿部关节的额外滞后中位数为 14.3 ms，四分位区间为 11.8–15.7 ms。一个周期对应 360°，在这个频率上，14.3 ms 相当于多滞后 360° × 14.3 / 1000 ≈ 5.15°。这里比较两条响应的相位，阶跃法看首次起动。</p>
      <p><b>仿真离散化。</b>设 n 是物理步编号，k 是延迟步数。仿真每 4 步更新一次目标，PD 用第 n − k 步写入的目标和第 n 步的当前反馈算误差。图里的“旧目标”表示发出 A 之前已在运行的指令。实机 PD 在电机驱动器内运行，200 Hz 指控制板收发频率。</p>
      <p>拖动第一个滑块，页面会就近取整到 5 ms 的倍数。第二个滑块可以单独改 k。论文训练在 0–25 ms 范围随机化动作延迟，源码对应 0–5 个物理步。滑块扩展到 60 ms 用于试算。表 I 里角速度和重力投影的观测延迟用 20 ms 的策略步计数，不能与动作延迟共用一个步长。</p>
      <p class="at-sources"><a href="https://arxiv.org/pdf/2612.03747">论文 §III-B.2、§III-C.3 和表 I</a>
        <a href="${code}tasks/locomotion/velocity_env_cfg.py#L595-L604">仿真步长</a>
        <a href="${code}assets/robots/asimov_1.py#L24-L25">延迟范围</a>
        <a href="${code}assets/robots/asimov_1_ankle_actuator.py#L55-L72">目标队列</a></p>
    </details>`;
  host.replaceChildren(root);
  const el = Object.fromEntries(Array.from(root.querySelectorAll('[data-at]'), item => [item.dataset.at, item]));
  const rows = root.querySelector('.at-rows');
  const pdLane = root.querySelector('.at-pd');
  let frame = 0, elapsed = 20, lastLag = -1, lastMs = -1, preview = true;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  function show(ms) {
    elapsed = ms;
    rows.style.setProperty('--at-pos', percent(ms));
    const t = Math.floor(ms);
    if (t === lastMs) return;
    lastMs = t;
    const onset = +el.delay.value, k = +el.steps.value;
    const state = timingFrame(t, onset, k);
    if (state.lag !== lastLag) {
      pdLane.innerHTML = targets(state.lag);
      lastLag = state.lag;
    }
    el.scrub.value = t;
    el.elapsed.textContent = t + ' ms';
    el.out.textContent = state.policy;
    el.in.textContent = state.pd;
    el.origin.textContent = onset === 13 ? '实机起动 · 13 ms' : '假设起动 · ' + onset + ' ms';
    el.onset.textContent = state.started ? '已起动' : '等待起动';
    rows.classList.toggle('at-started', state.started);
    rows.querySelectorAll('[data-slot]').forEach(slot => {
      slot.classList.toggle('at-current', slot.dataset.slot === (slot.parentNode === pdLane ? state.pd : state.policy));
    });
    const reading = state.policy === state.pd
      ? `仿真 PD 已读到 ${state.policy}。这组目标在 ${state.due} ms 开始生效，连续使用 4 个物理步。`
      : `策略已输出 ${state.policy}，仿真 PD 还在用${state.pd === '旧目标' ? state.pd : ' ' + state.pd}。到 ${state.due} ms 才会读到 ${state.policy}。`;
    el.reading.textContent = reading;
    rows.setAttribute('aria-label', `${t} 毫秒。${reading} 阶跃起动时刻 ${onset} 毫秒，${el.onset.textContent}。`);
  }

  function configure() {
    const onset = +el.delay.value, k = +el.steps.value;
    const {lag, offset, covered, defaultStep} = timingFrame(elapsed, onset, k);
    rows.style.setProperty('--at-onset', percent(onset));
    el.ms.textContent = onset + ' ms';
    el.delay.setAttribute('aria-valuetext', onset + ' 毫秒');
    el.steps.setAttribute('aria-valuetext', k + ' 个物理步，' + lag + ' 毫秒');
    el.n.textContent = `${k} 步 · ${lag} ms`;
    const delta = offset ? `比 ${onset} ms ${offset > 0 ? '长' : '短'} ${Math.abs(offset)} ms` : '两段时长相等';
    const range = !covered ? '起动时间超出训练范围 0–25 ms。' :
      !defaultStep ? '所选延迟超出源码的 0–5 步。' : '均落在论文的 0–25 ms 训练范围内。';
    el.compare.textContent = `${k} × 5 = ${lag} ms，${delta}。${range}`;
    lastMs = -1;
    show(elapsed);
  }

  function pause() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    el.play.textContent = elapsed >= END ? '重播' : '播放';
  }
  function play() {
    if (frame) return pause();
    if (elapsed >= END || preview) show(0);
    preview = false;
    el.play.textContent = '暂停';
    const base = performance.now() - elapsed * 100;
    function advance(now) {
      if (document.hidden || !root.isConnected || root.closest('[hidden]')) return pause();
      const next = Math.min(END, Math.max(0, (now - base) / 100));
      show(reduced?.matches ? Math.floor(next / TICK) * TICK : next);
      if (next >= END) pause();
      else frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
  }
  function seek(ms) {
    preview = false;
    show(ms);
    pause();
  }
  function setOnset(ms) {
    pause();
    el.delay.value = ms;
    el.steps.value = timingFrame(elapsed, ms, 0).nearest;
    configure();
  }
  el.play.addEventListener('click', play);
  el.rewind.addEventListener('click', () => seek(0));
  el.step.addEventListener('click', () => seek(elapsed >= END ? 0 : Math.min(END, Math.floor(elapsed) + TICK)));
  el.scrub.addEventListener('input', () => seek(+el.scrub.value));
  el.delay.addEventListener('input', () => setOnset(+el.delay.value));
  el.steps.addEventListener('input', () => { pause(); configure(); });
  el.reset.addEventListener('click', () => { seek(20); setOnset(13); preview = true; });
  el.long.addEventListener('click', () => { seek(20); setOnset(35); preview = true; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  if (typeof IntersectionObserver !== 'undefined') {
    const visibility = new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) pause();
    });
    visibility.observe(root.querySelector('.at-player'));
  }
  configure();
}
