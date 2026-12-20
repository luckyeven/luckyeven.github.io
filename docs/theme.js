(() => {
  const root=document.documentElement, key='notes-theme-v1';
  let dark=false;
  try { dark=localStorage.getItem(key)==='dark'; } catch {}
  function paint(){
    root.dataset.theme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]').content=dark?'#15263f':'#ffffff';
    for(const btn of document.querySelectorAll('.theme-toggle')){
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
      const path=document.createElementNS(icon.namespaceURI,'path');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('width','19');icon.setAttribute('height','19');
      icon.setAttribute('aria-hidden','true');
      path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');
      path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
      path.setAttribute('d',dark
        ?'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5'
        :'M20.5 14.3A9 9 0 0 1 9.7 3.5a8 8 0 0 0 10.8 10.8Z');
      icon.append(path);btn.replaceChildren(icon);
      btn.setAttribute('aria-pressed',String(dark));
      btn.title=dark?'切换浅色模式':'切换深色模式';
      btn.setAttribute('aria-label',btn.title);
    }
  }
  paint();
  document.addEventListener('DOMContentLoaded',()=>{
    paint();
    for(const btn of document.querySelectorAll('.theme-toggle'))btn.addEventListener('click',()=>{
      dark=!dark; paint();
      try {localStorage.setItem(key,root.dataset.theme);} catch {}
    });
  });
})();

if(window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./atlas-cache.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
}
