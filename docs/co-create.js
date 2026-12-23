// Shared by all standalone pages. Keep the feedback link independent of the 3D viewer.
(() => {
  const storageKey = 'notes-co-create-position-v1';
  const layer = document.createElement('div');
  layer.id = 'site-co-create';
  layer.innerHTML = `
    <a href="https://github.com/luckyeven/luckyeven.github.io/issues/new"
       target="_blank" rel="noopener noreferrer" draggable="false"
       aria-label="反馈与纠错，在 GitHub 新建 Issue（新标签页）"
       aria-description="可拖动或用方向键移动，按 Home 键恢复默认位置。"
       title="去 GitHub 提建议 · 拖动调整位置，Home 键复位">
      <svg width="24" height="24" viewBox="0 0 26 26" aria-hidden="true">
        <path fill="#78f5e4" d="M16 8c5.4 0 9 2.9 9 7 0 2.1-.9 3.8-2.5 5.1l.3 3.5-4.1-1.9c-.9.2-1.8.3-2.7.3-4.9 0-9-3-9-7s4.1-7 9-7Z"/>
        <path fill="white" stroke="#205ae0" stroke-width="1.2" stroke-linejoin="round" d="M10.9 2.5C5.2 2.5 1 6.1 1 10.6c0 2.3 1 4.3 3 5.9l-.6 4.2 5-2.3c.8.2 1.6.3 2.5.3 5.6 0 10-3.5 10-8.1s-4.4-8.1-10-8.1Z"/>
        <path stroke="#205ae0" stroke-width="2.8" stroke-linecap="round" d="M8 10.7h.1m5.4 0h.1"/>
      </svg>
      <span>反馈</span>
      <svg width="8" height="16" viewBox="0 0 8 16" aria-hidden="true">
        <path stroke="currentColor" stroke-opacity=".68" stroke-width="2.3" stroke-linecap="round" d="M1.5 3h0m5 0h0m-5 5h0m5 0h0m-5 5h0m5 0h0"/>
      </svg>
    </a>`;
  const link = layer.firstElementChild;
  // Feedback is available from each menu without covering the current lesson or canvas.
  const visibilityKey='notes-feedback-float-v1';
  function enabled(){
    try{return localStorage.getItem(visibilityKey)==='show'}catch{return false}
  }
  function show(visible){
    layer.hidden=!visible;
    document.querySelectorAll('site-feedback input').forEach(box=>{box.checked=visible});
    if(visible)layout();
  }
  class Feedback extends HTMLElement {
    connectedCallback(){
      if(this.firstChild)return;
      const a=document.createElement('a');
      a.href=link.href;a.rel=link.rel;a.target=link.target;
      a.textContent='反馈与纠错 · GitHub ↗';
      this.append(a);
      if(this.hasAttribute('compact'))return;
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.checked=!layer.hidden;
      label.append(box,'悬浮显示');
      box.addEventListener('change',()=>{
        try{localStorage.setItem(visibilityKey,box.checked?'show':'hide')}catch{}
        show(box.checked);
      });
      this.append(label);
    }
  }
  layer.hidden=!enabled();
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
