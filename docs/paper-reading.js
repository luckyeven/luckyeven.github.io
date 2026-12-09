function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function table(rows, label) {
  const wrap = element('div', undefined, 'study-table');
  const node = element('table');
  node.setAttribute('aria-label', label);
  const header = node.createTHead().insertRow();
  for (const title of rows[0]) {
    const cell = element('th', title);
    cell.scope = 'col';
    header.append(cell);
  }
  const body = node.createTBody();
  for (const values of rows.slice(1)) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = value;
  }
  wrap.append(node);
  return wrap;
}

export function renderChapters(lesson, section) {
  for (const chapter of lesson.method) {
    const area = section(chapter.anchor, chapter.title);
    for (const text of [chapter.text, ...chapter.more]) area.append(element('p', text));
    if (chapter.table) area.append(table(chapter.table, chapter.title));
  }
}

function range(controls, name, min, max, step, initial) {
  const label = element('label', undefined, 'study-range');
  const caption = element('span', name);
  const output = element('output', String(initial));
  const input = element('input');
  input.type = 'range';
  Object.assign(input, { min, max, step, value: initial });
  input.setAttribute('aria-label', name);
  input.addEventListener('input', () => { output.value = input.value; });
  caption.append(output);
  label.append(caption, input);
  controls.append(label);
  return input;
}

function choice(controls, name, options) {
  const label = element('label', undefined, 'study-range');
  const select = element('select');
  select.setAttribute('aria-label', name);
  for (const [text, value] of options) select.add(new Option(text, value));
  label.append(element('span', name), select);
  controls.append(label);
  return select;
}

function gae(controls) {
  const ending = choice(controls, '最后一步', [['摔倒（真实终止）', 'terminal'], ['达到时间上限', 'timeout']]);
  const gamma = range(controls, '折扣 γ', 0, 1, .01, .9);
  const lambda = range(controls, 'GAE 系数 λ', 0, 1, .01, .8);
  return () => {
    const rewards = [.4, .6, 1], values = [.5, .7, .8, .9];
    let tail = 0;
    const rows = [];
    for (let t = rewards.length - 1; t >= 0; t--) {
      const next = t === 2 && ending.value === 'terminal' ? 0 : values[t + 1];
      const delta = rewards[t] + gamma.valueAsNumber * next - values[t];
      tail = delta + gamma.valueAsNumber * lambda.valueAsNumber * tail;
      rows.unshift([t, rewards[t], values[t], delta.toFixed(3), tail.toFixed(5), (tail + values[t]).toFixed(5)]);
    }
    const note = ending.value === 'terminal' ? '摔倒后的未来价值取 0。' : '时间截断保留重置前末状态的价值 0.9。';
    return [table([['步 t','奖励','旧估值','δ','优势 A','目标 A＋V'], ...rows], '三个时间步的 GAE 递推'),
      element('p', note + '两种结束都在最后一行切断回合。试着令 λ=0，逐行比较 δ 和 A。')];
  };
}

function discriminator(controls) {
  const experts = range(controls, '专家抬脚占比（%）', 0, 100, 1, 80);
  const policies = range(controls, '策略抬脚占比（%）', 0, 100, 1, 20);
  return () => {
    const e = experts.valueAsNumber / 100, p = policies.valueAsNumber / 100;
    const values = [['抬脚', e, p], ['拖脚', 1 - e, 1 - p]];
    const rows = values.map(([type, expert, policy]) => {
      const counts = [type, Math.round(100 * expert) + '%', Math.round(100 * policy) + '%'];
      if (expert + policy === 0) return [...counts, '无样本', '—', '—'];
      const d = (expert - policy) / (expert + policy);
      const reward = Math.max(0, 1 - (d - 1) ** 2 / 4);
      return [...counts, d.toFixed(3), reward.toFixed(3), (.42 + .3 * reward).toFixed(3)];
    });
    return [table([['动作','专家','策略','最优 D','风格分','混合奖励'], ...rows], '离散动作频率和最小二乘评分'),
      element('p', e === p ? '两种来源分布相同。凡是出现过的动作，最优分数都是 0。' : '任务奖励固定为 0.6，权重为 0.7；风格权重为 0.3。比较两行中哪类动作更容易从专家库抽到。')];
  };
}

function trajectory(theta, gain, horizon) {
  const steps = [];
  let x = 0, sensitivity = 0, score = 0, grad = 0;
  for (let t = 0; t < horizon; t++) {
    const action = theta * (1 - x);
    sensitivity = (1 - gain * theta) * sensitivity + gain * (1 - x);
    x += gain * action;
    score -= (1 - x) ** 2;
    grad += 2 * (1 - x) * sensitivity;
    steps.push({ x, action, sensitivity });
  }
  return { steps, score, grad };
}

function motionChart(model, env) {
  const ns = 'http://www.w3.org/2000/svg';
  function svgElement(tag, attrs) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  const figure = element('figure', undefined, 'study-trajectory');
  const chart = svgElement('svg', {viewBox: '0 0 360 132', role: 'img', 'aria-label': '模型与环境在每一步的闭环位置，水平点线表示目标位置 1'});
  const values = [...model, ...env].map(step => step.x);
  const low = Math.min(0, ...values), high = Math.max(1, ...values);
  const y = value => 108 - (value - low) / (high - low) * 92;
  const x = i => 30 + i * 312 / model.length;
  for (const v of [0, 1]) {
    chart.append(svgElement('line', {x1:24, x2:346, y1:y(v), y2:y(v), stroke:'#b6c4d7', 'stroke-dasharray':'2 3'}));
    const label = svgElement('text', {x:8, y:y(v)+4});
    label.textContent = String(v);
    chart.append(label);
  }
  for (const [steps, color, dash] of [[env, '#a75b34', ''], [model, '#285bb5', '5 4']]) {
    const points = [0, ...steps.map(s => s.x)].map((v, i) => x(i) + ',' + y(v));
    chart.append(svgElement('polyline', {points:points.join(' '), fill:'none', stroke:color, 'stroke-width':2.8, 'stroke-dasharray':dash}));
  }
  figure.append(chart, element('figcaption', '位置随时间变化。蓝色虚线为模型，棕色实线为环境。'));
  return figure;
}

function imagination(controls) {
  const theta = range(controls, '策略参数 θ', .1, .9, .05, .5);
  const gain = range(controls, '模型响应 b', -.75, .75, .05, .5);
  const horizon = range(controls, '想象步数 H', 1, 6, 1, 2);
  const fmt = n => Math.abs(n) > 10000 ? n.toExponential(3) : n.toFixed(5);
  return () => {
    const params = theta.valueAsNumber, b = gain.valueAsNumber, h = horizon.valueAsNumber;
    const model = trajectory(params, b, h), env = trajectory(params, .5, h), epsilon = .00001;
    const fd = (trajectory(params + epsilon, b, h).score - trajectory(params - epsilon, b, h).score) / (2 * epsilon);
    const next = trajectory(params + .02 * model.grad, .5, h);
    const rows = model.steps.map((s, t) => [t + 1, fmt(s.action), fmt(s.x), fmt(env.steps[t].x), fmt(s.sensitivity)]);
    return [motionChart(model.steps, env.steps), table([['步','模型中动作','模型位置','环境位置','∂x/∂θ'], ...rows], '同一初态分别在模型与环境中闭环展开'),
      element('p', '模型回报 ' + fmt(model.score) + '，解析梯度 ' + fmt(model.grad) + '，中心差分 ' + fmt(fd) + '。'),
      element('p', '沿模型梯度更新 θ ← θ＋0.02·dJ/dθ，环境回报变化为 ' + fmt(next.score - env.score) + '。环境响应始终为 +0.5。')];
  };
}

const labs = {
  ppo: ['三步轨迹里的优势', gae],
  amp: ['判别器怎样给两种步态打分', discriminator],
  supermimic: ['在模型和环境里各走一遍', imagination],
};

export function renderLab(area, tag) {
  const [title, setup] = labs[tag];
  const lab = element('div', undefined, 'study-lab');
  const controls = element('div', undefined, 'study-controls');
  const result = element('div', undefined, 'study-result');
  result.setAttribute('aria-live', 'polite');
  const calculate = setup(controls);
  const redraw = () => result.replaceChildren(...calculate());
  controls.addEventListener('input', redraw);
  controls.addEventListener('change', redraw);
  redraw();
  lab.append(element('h3', title), controls, result);
  area.append(lab);
}

export function renderPractice(study, { section, link }) {
  const lab = section('practice-lab', study.exerciseTitle);
  const download = link('下载 Python 实验', 'examples/paper_lab.py');
  download.download = 'paper_lab.py';
  lab.append(element('p', study.task), download,
    element('pre', 'python paper_lab.py ' + study.tag, 'rsl-code'),
    element('p', study.expected), element('p', study.change));
  const quiz = section('self-check', '合上论文，自己回答');
  for (const [question, answer] of study.quiz) {
    const box = element('details', undefined, 'study-question');
    box.append(element('summary', question), element('p', answer));
    quiz.append(box);
  }
  const navigation = section('related-study', '接着读');
  const links = element('div', undefined, 'related-cards');
  for (const [text, url] of study.links) links.append(link(text, url));
  navigation.append(links);
}
