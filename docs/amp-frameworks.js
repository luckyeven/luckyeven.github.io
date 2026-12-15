import {copyButton} from './sim-listings.js?v=inline1';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function codeBlock(sample, caption) {
  const box = element('div', undefined, 'code-window');
  const pre = element('pre');
  pre.append(element('code', sample));
  const bar=element('div', caption, 'code-caption copy-bar');
  bar.append(copyButton(pre));
  box.append(bar, pre);
  return box;
}

const scoreModels = {
  least: {label: '判别器分数 d', symbol: 'd', formula: 'max(0, 1 − (d − 1)² / 4)', value: d => Math.max(0, 1 - (d - 1) ** 2 / 4)},
  wasserstein: {label: '标准化后的分数 u', symbol: 'u', formula: 'u', value: d => d},
  logistic: {label: '判别器 logit ℓ', symbol: 'ℓ', formula: '−ln(max(1 − sigmoid(ℓ), 0.0001))', value: d => Math.min(Math.log1p(Math.exp(d)), -Math.log(0.0001))}
};

function slider(text, min, max, value, step) {
  const label = element('label', undefined, 'amp-slider');
  const name = element('span', text);
  const readout = element('b');
  name.append(readout);
  const input = element('input');
  Object.assign(input, {type: 'range', min, max, step, value});
  input.setAttribute('aria-label', text);
  label.append(name, input);
  return {label, input, readout};
}

function svgNode(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function rewardChart(model, styleValue, domain) {
  const svg = svgNode('svg', {viewBox: '0 0 470 165', 'aria-hidden': 'true', class: 'amp-chart'});
  const vals = Array.from({length: 193}, (_, i) => domain[0] + (domain[1] - domain[0]) * i / 192);
  const lo = Math.min(0, ...vals.map(styleValue)), hi = Math.max(...vals.map(styleValue));
  const x = d => 50 + (d - domain[0]) / (domain[1] - domain[0]) * 390;
  const y = v => 135 - (v - lo) / (hi - lo) * 114;
  function label(x, y, text, anchor) {
    const t = svgNode('text', {x, y, 'text-anchor': anchor || 'end'});
    t.textContent = text;
    svg.append(t);
  }
  for (const v of new Set([lo, 0, hi])) {
    svg.append(svgNode('line', {x1: 50, x2: 440, y1: y(v), y2: y(v), class: 'amp-grid'}));
    label(43, y(v) + 4, Number(v.toFixed(3)));
  }
  for (const d of [domain[0], 0, 1, domain[1]]) label(x(d), 155, String(d), 'middle');
  svg.append(svgNode('polyline', {points: vals.map(d => x(d)+','+y(styleValue(d))).join(' '), class: 'amp-curve'}));
  const dot = svgNode('circle', {r: 5.5, class: 'amp-dot'});
  svg.append(dot);
  return {svg, mark(d) {dot.setAttribute('cx', x(d)); dot.setAttribute('cy', y(styleValue(d)));}};
}

function rewardLab(c) {
  const box = element('div', undefined, 'amp-lab');
  const model = scoreModels[c.style];
  const domain = c.style === 'logistic' ? [-4, 11] : [-3, 4];
  const dt = 1 / c.hz;
  const styleValue = d => model.value(d) * c.styleScale * (c.dtScale ? dt : 1);
  const weight = [c.styleScale !== 1 ? c.styleScale : null, c.dtScale ? dt : null, model.formula].filter(v => v !== null).join(' × ');
  const chart = rewardChart(model, styleValue, domain);
  const score = slider(model.label, ...domain, 0, .05);
  const task = slider('单步任务奖励', -1, 2, .6, .05);
  const controls = element('div', undefined, 'amp-controls');
  controls.append(score.label, task.label);
  const result = element('output', undefined, 'amp-number');
  const update = () => {
    const d = Number(score.input.value), r = Number(task.input.value);
    score.readout.textContent = d.toFixed(2);
    task.readout.textContent = r.toFixed(2);
    const style = styleValue(d);
    result.textContent = '风格项 ' + style.toFixed(4) + '　·　混合奖励 ' + (c.taskWeight * r + c.styleWeight * style).toFixed(4);
    chart.mark(d);
  };
  controls.addEventListener('input', update);
  box.append(element('h3', '改变分数，PPO 实际收到多少奖励？'), element('p', '横轴是'+model.label+'，纵轴是混合前的风格项。拖动任务奖励时，观察曲线上的点与混合奖励各自怎样变化。'),
    element('p', '风格项 = '+weight+'；混合奖励 = '+c.taskWeight+' × 任务奖励 + '+c.styleWeight+' × 风格项', 'amp-formula'),
    chart.svg, controls, result);
  update();
  return box;
}

function windowLab(c) {
  const box = element('div', undefined, 'amp-lab');
  const label = element('label', '假设动作文件的帧率 ');
  const select = element('select');
  for (const fps of [30, 50, 60, 120]) select.add(new Option(fps+' Hz', fps));
  select.value = c.fps;
  label.append(select);
  const lines = element('div', undefined, 'amp-timelines');
  const result = element('output', undefined, 'amp-number');
  const ms = value => Number(value.toFixed(1))+' ms';
  function update() {
    const fileHz = Number(select.value);
    const policySpan = (c.windows - 1) * 1000 / c.hz;
    const rawSpan = (c.windows - 1) * 1000 / fileHz;
    const span = Math.max(rawSpan, policySpan);
    lines.replaceChildren();
    for (const [title, end] of [['策略控制步', policySpan], ['动作文件逐帧', rawSpan]]) {
      const row = element('div', undefined, 'amp-timeline');
      const track = element('div', undefined, 'amp-track');
      for (let i = 0; i < c.windows; i++) {
        const tick = element('i');
        tick.style.left = 100 * i / (c.windows - 1) * end / span + '%';
        track.append(tick);
      }
      row.append(element('span', title), track, element('span', ms(end)));
      lines.append(row);
    }
    result.textContent = '以同一时刻为起点，'+c.windows+' 帧有 '+(c.windows - 1)+' 段间隔。'+(fileHz === c.hz ? '两条时间轴对齐。' : '若按控制周期重采样，专家窗口首尾也应相距 '+ms(policySpan)+'，每个采样时刻之间相隔 '+ms(1000/c.hz)+'。');
  }
  select.addEventListener('change', update);
  box.append(element('h3','同样的帧数，覆盖多久的动作？'),element('p','当前任务取 '+c.windows+' 帧，控制频率 '+c.hz+' Hz。两行圆点按相同比例绘制，分别表示控制步采样与直接取文件相邻帧。'),label,lines,result);
  update();
  return box;
}

export function renderAmpFrameworks({section, link}, cases) {
  const article = section('frameworks', '按框架读源码');
  const picker = element('div', undefined, 'amp-picker');
  const select = element('select');
  select.id = 'amp-framework';
  const label = element('label', '训练框架');
  label.htmlFor = select.id;
  for (const [id, c] of Object.entries(cases)) select.add(new Option(c.label, id));
  picker.append(label, select);
  const jump = element('a', '试算奖励与帧间隔');
  jump.setAttribute('href', '#simulation');
  picker.append(jump);
  const content = element('div', undefined, 'amp-content');
  article.append(picker, content);
  const lab = section('simulation', '奖励与时间窗口实验');
  const labCase = element('a');
  labCase.setAttribute('href', '#frameworks');
  const labs = element('div');
  lab.append(labCase, labs);
  function render(id) {
    const c = cases[id];
    select.value = id;
    content.replaceChildren(element('p', c.meta, 'amp-meta'), element('h3', c.title, 'amp-case-title'), element('p', c.intro),
      element('h4', '从哪个任务开始'), element('p', c.entry),
      codeBlock(c.command,'运行入口 · Shell'), link(...c.entryLink));
    for (const step of c.steps) {
      const block = element('div', undefined, 'amp-step');
      block.append(element('h4', step.title), ...step.body.map(p => element('p', p)), codeBlock(step.code, '核心逻辑 · 伪代码'));
      const refs = element('div', undefined, 'related-cards');
      for (const ref of step.links) refs.append(link(...ref));
      block.append(refs);
      content.append(block);
    }
    content.append(element('h4', '动手核对'), element('p', c.check, 'callout source-note'));
    labs.replaceChildren(rewardLab(c), windowLab(c));
    labCase.textContent = c.label+' · 切换框架';
    article.dispatchEvent(new Event('frameworkchange'));
  }
  function sync() {
    const id = new URL(location.href).searchParams.get('framework');
    const selected = Object.hasOwn(cases, id) ? id : 'tienkung';
    if (!content.childElementCount || select.value !== selected) render(selected);
  }
  select.addEventListener('change', () => {
    const url = new URL(location.href);
    url.searchParams.set('framework', select.value);
    url.hash = 'frameworks';
    history.pushState(null, '', url);
    render(select.value);
  });
  window.addEventListener('popstate', sync);
  sync();
}
