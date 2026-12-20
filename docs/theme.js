(() => {
  const root=document.documentElement, key='notes-theme-v1';
  let dark=false;
  try { dark=localStorage.getItem(key)==='dark'; } catch {}
  function paint(){
    root.dataset.theme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]').content=dark?'#101b30':'#eaf0ff';
    for(const btn of document.querySelectorAll('.theme-toggle')){
      btn.textContent=dark?'☀':'☾';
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
