// Shared by all pages. The inline action and optional pin open the same GitHub issue form.
(() => {
  const storageKey = 'notes-co-create-position-v1';
  const visibilityKey = 'notes-feedback-float-v1';
  const layer = document.createElement('div');
  layer.id = 'site-co-create';
  const template = document.createElement('template');
  template.innerHTML = `
    <a class="co-action" href="https://github.com/luckyeven/luckyeven.github.io/issues/new"
       target="_blank" rel="noopener noreferrer" draggable="false"
       aria-label="参与共创，在 GitHub 提建议或纠错（新标签页）"
       title="在 GitHub 提建议或纠错">
      <svg class="co-note" width="22" height="22" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 4H6.7A3.7 3.7 0 0 0 3 7.7v9.6A3.7 3.7 0 0 0 6.7 21h9.6a3.7 3.7 0 0 0 3.7-3.7V12M7 16.8h6"/>
        <path class="co-pen" d="m9 13 .85-3.6 6.9-6.9a2.03 2.03 0 1 1 2.87 2.87l-6.9 6.9L9 13Z"/>
      </svg>
      <span>共创</span>
      <svg class="co-arrow" width="13" height="13" viewBox="0 0 16 16" fill="none"
           stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 12 12 4M4.5 4H12v7.5"/>
      </svg>
    </a>`;
  const action = () => template.content.firstElementChild.cloneNode(true);
  const link = action();
  link.setAttribute('aria-description','可拖动或用方向键移动，按 Home 键恢复默认位置。');
  link.title += ' · 拖动调整位置，Home 键复位';
  layer.append(link);
  function enabled(){
    try{return localStorage.getItem(visibilityKey)==='show'}catch{return false}
  }
  function show(visible){
    layer.hidden=!visible;
    document.documentElement.classList.toggle('co-pinned',visible);
    document.querySelectorAll('site-feedback input').forEach(box=>{box.checked=visible});
    if(visible)layout();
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
  customElements.define('site-feedback',Feedback);
  addEventListener('storage',e=>{if(!e.key||e.key===visibilityKey)show(enabled())});

  // Save fractions of the free travel, so a different screen size keeps the link in reach.
  const clamp = (n, max) => Math.min(Math.max(0, n), max);
  const viewport = window.visualViewport;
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
    try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch {}
  }

  function layout() {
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

    // Default only. Once dragged, the visitor's choice also applies in the labs.
    const narrow = matchMedia('(max-width: 900px)').matches;
    const pad = narrow ? 6 : 16;
    let px = right - w - pad, py = bottom - h - pad;
    if (narrow && document.body.matches('.portal,.reader-page')) py -= 76;
    const stage = document.querySelector('.sf-motions #viewport, .lab-page #stage, .phys-stage');
    if (stage) {
      const rect = stage.getBoundingClientRect();
      if (rect.height > 150 && rect.top >= 0 && rect.top < innerHeight - 150) {
        if (stage.id === 'viewport') {
          px = rect.right - area.left - w - 12;
          py = rect.top - area.top + 12;
        } else if (narrow) {
          px = stage.id === 'stage' ? rect.left - area.left + 10 : rect.right - area.left - w - 10;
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
  viewport?.addEventListener('resize', layout);
  viewport?.addEventListener('scroll', layout);
  window.addEventListener('pageshow', layout);
  layout();
})();
