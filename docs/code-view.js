import {lineTools, decoratePrograms} from './study-lines.js?v=atlas1';
import {copyButton, loadLines} from './sim-listings.js?v=inline1';

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function toggle(label, other, element, className) {
  const button = node('button', label);
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.onclick = () => {
    const enabled = element.classList.toggle(className);
    button.setAttribute('aria-pressed', String(enabled));
    button.textContent = enabled ? other : label;
  };
  return button;
}

function lineTargets(lines, path) {
  const pattern = path.endsWith('.py')
    ? /^\s*(?:async\s+)?(?:class|def)\s+(\w+)/
    : /\.(?:urdf|xacro)$/.test(path)
      ? /^\s*<(?:link|joint)\s+name="([^"]+)"/
      : /^[\w*&:<> ]+\s+([\w:]+)\s*\([^;]*$/;
  const targets = [];
  for (let i = 0; i < lines.length; i++) {
    const title = lines[i].match(pattern)?.[1];
    if (title && !['if','for','while','switch','return'].includes(title)) targets.push([i,title]);
  }
  return targets;
}

function fileView(files, heading, initialLine) {
  const figure = node('figure', undefined, 'file-view');
  const bar = node('div', undefined, 'file-bar');
  const name = node('strong', heading);
  const select = node('select');
  select.setAttribute('aria-label', '选择源码文件');
  for (const file of files) select.add(new Option(file.label || file.name, file.path));
  const jump = node('select');
  jump.setAttribute('aria-label', '定位函数或定义');
  const status = node('span', undefined, 'file-status');
  status.setAttribute('role','status');
  const pre = node('pre', undefined, 'rsl-code');
  pre.tabIndex = 0;
  const code = node('code');
  pre.append(code);
  const copy = copyButton(code);
  const linePanel=lineTools(pre,code);
  const wrap = toggle('换行','不换行', pre, 'soft-wrap');
  const expand = toggle('展开','收起', figure, 'expanded');
  const source = node('a');
  const retry = node('button', '重新加载');
  retry.type = 'button';
  const footer = node('figcaption');
  const picker = files.length === 1 ? node('span', files[0].label || files[0].name) : select;
  bar.append(name, picker, copy);
  footer.append(status, retry, jump, wrap, expand, source);
  figure.append(bar, footer);

  let revision = 0;
  function goTo(index) {
    const row = code.children[index];
    if (!row) return;
    linePanel.selectLine(index ? row : null);
    pre.scrollLeft = 0;
    pre.scrollTop = index ? row.offsetTop - 24 : 0;
  }
  jump.onchange = () => goTo(Number(jump.value));
  function show(lines, file, focus) {
    if (!lines.length || !lines.some(line => line.trim())) throw new Error('Empty source');
    const rows = lines.map((line, i) => {
      const span = node('span', line);
      span.dataset.line = i + 1;
      return span;
    });
    code.replaceChildren(...rows.flatMap((row,i)=>i ? ['\n',row] : [row]));
    jump.replaceChildren(new Option('文件开头', 0));
    const targets = lineTargets(lines, file.name);
    for (const [i,title] of targets) jump.add(new Option('L'+(i+1)+' · '+title, i));
    const index = file.line && file.line <= lines.length ? file.line - 1
      : targets.find(([,title]) => title === focus)?.[0] || 0;
    if (index && !targets.some(([i]) => i===index)) {
      jump.add(new Option('L'+(index+1)+' · 引用处', index), 1);
    }
    jump.value = String(index);
    jump.hidden = !targets.length && !index;
    status.textContent = lines.length+' 行';
    copy.disabled = false;
    if (!pre.isConnected) footer.before(pre);
    linePanel.refresh();
    pre.hidden = wrap.hidden = false;
    expand.hidden = lines.length <= 15;
    if (index) requestAnimationFrame(() => { if (select.value === file.path) goTo(index); });
    else goTo(0);
  }
  function setOrigin(file) {
    source.href = file.origin || file.path;
    if (file.origin) {
      source.textContent = '在 GitHub 查看';
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
    } else {
      source.textContent = '保存文件';
      source.download = file.name;
    }
  }
  async function open(path, focus) {
    const file = files.find(item => item.path === path);
    if (!file) return;
    select.value = path;
    const ticket = ++revision;
    setOrigin(file);
    status.textContent = '正在读取 '+file.name;
    copy.textContent = '复制代码';
    copy.disabled = true;
    linePanel.clear();
    code.replaceChildren();
    jump.hidden = retry.hidden = wrap.hidden = expand.hidden = true;
    pre.hidden = true;
    try {
      const lines = await loadLines(path.split('#')[0]);
      if (ticket === revision) show(lines, file, focus);
    } catch {
      if (ticket !== revision) return;
      status.textContent = '暂时无法载入 '+file.name;
      retry.hidden = false;
    }
  }
  select.onchange = () => open(select.value);
  retry.onclick = () => open(select.value);
  function start() {
    if (!revision) open(files[0].path, initialLine);
  }
  if (files[0].origin && 'IntersectionObserver' in window) {
    setOrigin(files[0]);
    copy.disabled = true;
    pre.hidden = jump.hidden = retry.hidden = wrap.hidden = expand.hidden = true;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        observer.disconnect();
        start();
      }
    }, {rootMargin:'600px'});
    observer.observe(figure);
  } else start();
  return {figure, open};
}

function exampleLinks(article) {
  return [...article.querySelectorAll('a[href]')].filter(a =>
    a.origin === location.origin && a.pathname.startsWith('/examples/') && !a.closest('.file-view'));
}

function workshop(article, key) {
  const area = article.querySelector('#workshop');
  if (!area) return;
  const files = ['xuandun.py','bench_leg.urdf','contract.py','isaac_leg.py','training.py','mujoco_leg.py',
    'free_contact.py','humanoid_task.py','robot.example.json'].map(name=>({name, path:'examples/sim_workshop/'+name}));
  for (const name of ['inspect_joints.py','lab_pulse.py','lab_shapes.py','mj_first_step.py']) {
    files.push({name, path:'examples/sim_basics/'+name});
  }
  files.unshift({name:'xuandun_b93.urdf',path:'model/xuandun_b93.urdf'});
  const first = {'isaac-sim':'xuandun_b93.urdf', 'isaac-lab':'training.py', mujoco:'xuandun.py'}[key];
  const choices = [files.find(f=>f.name===first), ...files.filter(f=>f.name!==first)];
  const {figure,open} = fileView(choices,'完整源码', key==='isaac-lab'?'train':undefined);
  figure.id = 'workshop-files';
  area.append(figure);
  for (const anchor of exampleLinks(article)) {
    const path = anchor.pathname.slice(1);
    if (!files.some(f=>f.path===path)) continue;
    anchor.href = '#workshop-files';
    anchor.addEventListener('click', () => open(path));
  }
}

function localFiles(article) {
  const panels = new Map();
  for (const anchor of exampleLinks(article)) {
    const path = anchor.pathname.slice(1);
    if (!path.endsWith('.py')) continue;
    if (!panels.has(path)) panels.set(path, []);
    panels.get(path).push(anchor);
  }
  for (const [path,anchors] of panels) {
    const name = path.split('/').pop();
    const target = anchors.find(a=>a.hasAttribute('download')) || anchors[0];
    const mount = target;
    const tag = article.querySelector('#practice-lab') && new URLSearchParams(location.search).get('paper');
    const focus = {'1707.06347':'ppo','2104.02180':'amp','2610.28480':'supermimic'}[tag];
    const source = path + target.search;
    const {figure} = fileView([{path:source,name}],'完整脚本',focus);
    figure.id = 'source-'+name.replace('.py','');
    if (target.hasAttribute('download')) mount.replaceWith(figure);
    else mount.after(figure);
    for (const anchor of anchors) {
      if (!article.contains(anchor)) continue;
      anchor.href = '#'+figure.id;
      anchor.removeAttribute('download');
      if (anchor.textContent.includes('下载')) anchor.textContent='查看 '+name;
    }
  }
}

function upstreamFiles(article) {
  const map = article.querySelector('#code .code-map');
  const framework = article.querySelector('#frameworks');
  const scope = map || framework || article;
  const files = new Map();
  let lastSection;
  for (const a of scope.querySelectorAll('a[href]')) {
    if (a.closest('.file-view')) continue;
    const match = a.href.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([0-9a-f]{40}|v?\d+\.\d+\.\d+)\/([^?#]+)(#L(\d+)(?:-L\d+)?)?$/);
    if (!match) continue;
    const [,repo,version,relative,range='',line] = match;
    const name = relative.split('/').pop();
    if (!map && /\.(md|lock)$/i.test(name)) continue;
    const path = 'https://raw.githubusercontent.com/'+repo+'/'+version+'/'+relative+range;
    files.set(path, {path, name, label:name+range.replace('#',' · '), line:Number(line), origin:a.href});
    lastSection = a.closest('section');
  }
  if (!files.size) return;
  const {figure} = fileView([...files.values()],'仓库源码');
  figure.id = 'upstream';
  if (map) map.before(figure);
  else (framework || lastSection || article).append(figure);
}
export function prepareCode(article, key) {
  workshop(article, key);
  localFiles(article);
  upstreamFiles(article);
  article.querySelector('#frameworks')?.addEventListener('frameworkchange', () => {
    article.querySelector('#upstream')?.remove();
    upstreamFiles(article);
  });
  for (const pre of article.querySelectorAll('pre')) {
    if (pre.closest('.file-view,.gait-source,.sim-listing')) continue;
    const block = pre.closest('.code-window');
    if (block?.querySelector('.code-caption button')) continue;
    const header = block?.querySelector('.code-caption') || node('div',undefined,'sim-listing-bar');
    if (!block) {
      const panel = node('div',undefined,'gait-source');
      pre.before(panel);
      panel.append(header, pre);
      pre.classList.add('sim-code');
      header.append(node('span',pre.getAttribute('aria-label') || '示例'));
    }
    header.classList.add('copy-bar');
    header.append(copyButton(pre));
  }
  decoratePrograms(article);
}
