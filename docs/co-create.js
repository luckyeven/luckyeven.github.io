// Shared by the project map, menus and the draggable shortcut.
(() => {
  const storageKey = 'notes-co-create-position-v1';
  const visibilityKey = 'notes-feedback-float-v1';
  const layer = document.createElement('div');
  layer.id = 'site-co-create';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let serial = 0;

  // Each copy needs its own SVG paint servers, including those inside closed dialogs.
  function action(){
    const id = 'co-link-' + ++serial;
    const template = document.createElement('template');
    template.innerHTML = `
    <a class="co-action" href="https://github.com/luckyeven/luckyeven.github.io/issues/new"
       target="_blank" rel="noopener noreferrer" draggable="false"
       aria-label="参与共创，在 GitHub 提建议或纠错（新标签页）"
       title="在 GitHub 提建议或纠错">
      <svg class="co-links" width="38" height="32" viewBox="0 0 48 40" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="${id}-blue" x2=".25" y2="1">
            <stop stop-color="#63d9ff"/><stop offset=".48" stop-color="#2586fd"/><stop offset="1" stop-color="#38b7ff"/>
          </linearGradient>
          <linearGradient id="${id}-mint" x2=".25" y2="1">
            <stop stop-color="#71ffcb"/><stop offset=".48" stop-color="#17d9a3"/><stop offset="1" stop-color="#0ebfa3"/>
          </linearGradient>
        </defs>
        <g class="co-head" stroke-width="6.3" stroke-linecap="round">
          <rect x="3" y="13" width="24" height="14" rx="7" stroke="url(#${id}-blue)"/>
          <path d="M4 16.7Q6 11.6 11 11.6H19" stroke="#c7faff" stroke-width="1.5" opacity=".75"/>
          <rect x="21" y="13" width="24" height="14" rx="7" stroke="url(#${id}-mint)"/>
          <path d="M21 17.5Q22.4 11.6 28 11.6H38Q42 11.6 44 15" stroke="#d1fff1" stroke-width="1.5" opacity=".8"/>
          <path d="M27 20a7 7 0 0 1-7 7h-6" stroke="#30a7ff"/>
          <path d="M27.7 22.2Q26 28.6 19 28.6H11" stroke="#86e1ff" stroke-width="1.4" opacity=".65"/>
          <g class="co-eyes">
            <path d="M12 18.7v2.6m24-2.6v2.6" stroke="#063f55" stroke-width="4.6"/>
            <path d="M11.4 18.4h.1m23.9 0h.1" stroke="white" stroke-width="1.6"/>
          </g>
        </g>
      </svg>
      <span>共创</span>
    </a>`;
    const a = template.content.firstElementChild;
    a.addEventListener('pointerenter',()=>greet(a));
    a.addEventListener('focus',()=>{if(a.matches(':focus-visible'))greet(a)});
    return a;
  }

  // The rings briefly face the reader. Only the pupils blink, so the link stays recognisable.
  function greet(a){
    if(reduced.matches || document.hidden || !a.offsetWidth || a.matches('.dragging'))return;
    const head=a.querySelector('.co-head'),eyes=a.querySelector('.co-eyes');
    if(!head.animate || head.getAnimations().length)return;
    const motion={duration:1320};
    head.animate([
      {transform:'rotate(-34deg)',easing:'ease-in-out'},
      {transform:'rotate(-3deg)',offset:.26,easing:'ease-out'},
      {transform:'translateY(-1px) rotate(-3deg)',offset:.42,easing:'ease-in-out'},
      {transform:'translateY(3px) rotate(2deg) scaleY(.86)',offset:.6,easing:'ease-in-out'},
      {transform:'translateY(-1px) rotate(-4deg)',offset:.77,easing:'ease-in-out'},
      {transform:'rotate(-34deg)'}
    ],motion);
    eyes.animate([
      {opacity:0,transform:'scaleY(1)',offset:.12},
      {opacity:1,offset:.27},
      {transform:'scaleY(1)',offset:.42},
      {transform:'scaleY(.12)',offset:.49},
      {transform:'scaleY(.12)',offset:.52},
      {transform:'scaleY(1)',offset:.6},
      {opacity:1,offset:.78},
      {opacity:0,offset:.92}
    ],motion);
  }
  const link = action();
  link.setAttribute('aria-description','可拖动或用方向键移动，按 Home 键恢复默认位置。');
  link.title += ' · 拖动调整位置，Home 键复位';
  layer.append(link);
  function enabled(){
    try{return localStorage.getItem(visibilityKey)!=='hide'}catch{return true}
  }
  function show(visible){
    layer.hidden=!visible;
    document.documentElement.classList.toggle('co-pinned',visible);
    document.querySelectorAll('site-feedback input').forEach(box=>{box.checked=visible});
    layout();
  }
  class Feedback extends HTMLElement {
    connectedCallback(){
      if(this.firstChild)return;
      const a=action();
      this.append(a);
      if(this.hasAttribute('compact'))return;
      a.querySelector('span').textContent='参与共创';
      const note=document.createElement('small');
      note.textContent='GitHub 纠错与建议';
      a.append(note);
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.checked=!layer.hidden;
      box.setAttribute('role','switch');
      box.setAttribute('aria-label','悬浮显示共创按钮');
      label.append('悬浮',box);
      box.addEventListener('change',()=>{
        try{localStorage.setItem(visibilityKey,box.checked?'show':'hide')}catch{}
        show(box.checked);
      });
      this.append(label);
    }
  }
  layer.hidden=!enabled();
  document.documentElement.classList.toggle('co-pinned',!layer.hidden);
  document.body.append(layer);
  setTimeout(()=>greet(link),1300);
  setInterval(()=>greet(link),14000);
  customElements.define('site-feedback',Feedback);
  addEventListener('storage',e=>{if(!e.key||e.key===visibilityKey)show(enabled())});

  // Save fractions of the free travel, so a different screen size keeps the link in reach.
  const clamp = (n, max) => Math.min(Math.max(0, n), max);
  const viewport = window.visualViewport;
  const machine = document.querySelector('.lab-page #machine');
  let saved, drag, bounds, x, y, suppressClick = false;
  try {
    const p = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) saved = p;
  } catch {}

  function move(left, top) {
    x = bounds.left + clamp(left - bounds.left, bounds.width);
    y = bounds.top + clamp(top - bounds.top, bounds.height);
    link.style.transform = `translate3d(${x}px,${y}px,0)`;
  }

  function remember() {
    saved = [(x - bounds.left) / (bounds.width || 1), (y - bounds.top) / (bounds.height || 1)];
    document.documentElement.classList.remove('co-docked');
    try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch {}
  }

  function layout() {
    const narrow = matchMedia('(max-width: 900px)').matches;
    const dock = machine && narrow && !saved && !layer.hidden && !machine.matches('.focused,:fullscreen')
      && document.querySelector('.sf-jumps');
    document.documentElement.classList.toggle('co-docked',!!dock);
    if(layer.hidden)return;
    const area = layer.getBoundingClientRect();
    const w = link.offsetWidth, h = link.offsetHeight;
    const left = Math.max(0, (viewport?.offsetLeft || 0) - area.left + 6);
    const top = Math.max(0, (viewport?.offsetTop || 0) - area.top + 6);
    const right = Math.min(area.width, left + (viewport?.width || innerWidth) - 12);
    const bottom = Math.min(area.height, top + (viewport?.height || innerHeight) - 12);
    bounds = {left, top, width:Math.max(0, right-left-w), height:Math.max(0, bottom-top-h)};
    if (drag) return move(x, y);
    if (saved) return move(left + saved[0]*bounds.width, top + saved[1]*bounds.height);

    // Follow the sticky section bar without covering the model or the slider tracks.
    if (dock) {
      const bar=dock.getBoundingClientRect();
      return move(bar.right-area.left+8, bar.top-area.top+(bar.height-h)/2);
    }
    const pad = narrow ? 6 : 16;
    let px = right - w - pad, py = bottom - h - pad;
    if (narrow && document.body.matches('.portal,.reader-page')) py -= 76;
    const stage = document.querySelector('.sf-motions #viewport, .lab-page .stage-box, .phys-stage');
    if (stage) {
      const rect = stage.getBoundingClientRect();
      if (machine && rect.bottom > 180 && rect.top < innerHeight - 150) {
        px = rect.left - area.left + (narrow ? 10 : 18);
        py = Math.min(py, rect.bottom - area.top - h - (narrow ? 66 : 78));
      } else if (rect.height > 150 && rect.top >= 0 && rect.top < innerHeight - 150) {
        if (stage.id === 'viewport') {
          px = rect.right - area.left - w - 12;
          py = rect.top - area.top + 12;
        } else if (narrow) {
          px = rect.right - area.left - w - 10;
          py = rect.top - area.top + (rect.height-h)/2;
        }
      }
    }
    move(px, py);
  }

  function track(e) {
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!suppressClick && Math.hypot(dx, dy) < 6) return;
    suppressClick = true;
    link.classList.add('dragging');
    move(drag.x + dx, drag.y + dy);
  }
  link.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    suppressClick = false;
    drag = {id:e.pointerId, startX:e.clientX, startY:e.clientY, x, y};
    link.setPointerCapture(e.pointerId);
  });
  link.addEventListener('pointermove', track);
  function finish(e) {
    if (e.pointerId !== drag?.id) return;
    if (e.type === 'pointerup') track(e);
    drag = null;
    link.classList.remove('dragging');
    if (suppressClick) remember();
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) link.addEventListener(type, finish);
  link.addEventListener('click', e => {
    if (suppressClick && e.detail) e.preventDefault();
  });
  link.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || drag) return;
    const step = e.shiftKey ? 32 : 8;
    const delta = {ArrowUp:[0,-step], ArrowDown:[0,step], ArrowLeft:[-step,0], ArrowRight:[step,0]}[e.key];
    if (!delta && e.key !== 'Home' && e.key !== ' ') return;
    e.stopPropagation();
    e.preventDefault();
    if (delta) {
      move(x + delta[0], y + delta[1]);
      remember();
    } else if (e.key === 'Home') {
      saved = null;
      try { localStorage.removeItem(storageKey); } catch {}
      layout();
    } else if (!e.repeat) link.click();
  });

  // A fullscreen subtree is drawn above the rest of the document.
  document.addEventListener('fullscreenchange', () => {
    const root = document.fullscreenElement;
    (root && root !== document.documentElement ? root : document.body).append(layer);
    layout();
  });
  const observer = new ResizeObserver(layout);
  observer.observe(layer);
  observer.observe(link);
  if(machine){
    observer.observe(machine);
    document.addEventListener('DOMContentLoaded',layout,{once:true});
    let queued=false;
    window.addEventListener('scroll',()=>{
      if(queued || drag || saved || layer.hidden)return;
      queued=true;
      requestAnimationFrame(()=>{queued=false;layout()});
    },{passive:true});
  }
  viewport?.addEventListener('resize', layout);
  viewport?.addEventListener('scroll', layout);
  window.addEventListener('pageshow', layout);
  layout();
})();
