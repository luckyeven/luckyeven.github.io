const workshop = 'examples/sim_workshop/';
const basics = 'examples/sim_basics/';
const fileCache = new Map();

export function loadLines(path) {
  if (!fileCache.has(path)) {
    const request = fetch(path, {signal: AbortSignal.timeout(14000),referrerPolicy:'no-referrer'})
      .then(response => {
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error('source unavailable');
        return response.text();
      })
      .then(text => text.trimEnd().split(/\r?\n/));
    fileCache.set(path, request);
    request.catch(() => fileCache.delete(path));
  }
  return fileCache.get(path);
}

function excerpt(lines, start, end, after) {
  const find = (prefix, from) => lines.findIndex((line, i) => i >= from && line.trimStart().startsWith(prefix));
  const anchor = after ? find(after, 0) : -1;
  if (after && anchor < 0) throw new Error('source anchor missing');
  const first = start ? find(start, anchor + 1) : 0;
  const last = end ? find(end, first) : lines.length - 1;
  if (first < 0 || last < first) throw new Error('source range missing');
  const rows = lines.slice(first, last + 1);
  const indent = Math.min(...rows.filter(line => line.trim()).map(line => line.search(/\S/)));
  return {text: rows.map(line => line.slice(indent)).join('\n'), first: first + 1, last: last + 1};
}

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

export function copyButton(code) {
  const button = node('button', '复制代码');
  button.type = 'button';
  let timer;
  button.addEventListener('click', async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = '已复制';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = '已选中，可复制';
    }
    timer = setTimeout(() => { button.textContent = '复制代码'; }, 2000);
  });
  return button;
}

export function tutorialListings(link) {
  const pending = [];
  function add(section, title, file, start, end, intro, note, options = {}) {
    const path = (options.standalone ? basics : workshop) + file;
    const figure = node('figure', undefined, 'sim-listing');
    const titleNode = node('h3', title);
    const bar = node('div', undefined, 'sim-listing-bar');
    const fileLink = link(file, path);
    const code = node('code');
    const pre = node('pre', undefined, 'rsl-code sim-code');
    pre.append(code);
    const context = !start && !end ? '完整示例' : '源码节选';
    bar.append(node('span', context), fileLink);
    figure.setAttribute('aria-label', title);
    figure.append(bar, pre);
    section.append(titleNode, node('p', intro), figure);
    if (note) section.append(node('p', note, 'sim-check'));
    pending.push(loadLines(path).then(lines => {
      const block = excerpt(lines, start, end, options.after);
      code.textContent = block.text;
      const lineLink = link('L' + block.first + '–' + block.last,
        'https://github.com/luckyeven/luckyeven.github.io/blob/main/docs/' + path + '#L' + block.first + '-L' + block.last);
      lineLink.setAttribute('aria-label', file + ' 第 ' + block.first + ' 至 ' + block.last + ' 行');
      bar.append(lineLink, copyButton(code));
    }).catch(() => {
      pre.replaceWith(node('p', '片段暂未载入，可以打开上方源文件。'));
    }));
  }
  return {add, ready: () => Promise.all(pending)};
}
