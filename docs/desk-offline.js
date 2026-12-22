// Store published static files only. Never cache a navigation URL, user data or third-party responses.
const base=new URL('./',import.meta.url);
const name='notebook-reading-'+base.pathname;
const marker=new URL('offline-ready',base).href;
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),i=>i.toString(16).padStart(2,'0')).join('');
async function current(){
 const r=await caches.match(marker,{cacheName:name});
 return r?.json();
}
let busy=false;
async function install(progress){
 const response=await fetch(new URL('offline-list.json',base),{cache:'no-store'});
 if(!response.ok||response.redirected)throw Error('读取离线清单失败');
 const list=await response.json();
 if(!Array.isArray(list.files)||!list.files.length)throw Error('清单格式错误');
 const slot=name+'-'+crypto.randomUUID(),cache=await caches.open(slot);
 let count=0,failed,queue=list.files.slice();
 async function worker(){
   while(!failed&&queue.length){
     const [file,hash]=queue.shift();
     try{
       const url=new URL(file,base);
       if(!url.href.startsWith(base.href)||url.hash||url.search||url.href!==base.href+file)throw Error();
       const r=await fetch(url,{cache:'no-cache',redirect:'error',credentials:'omit'});
       if(!r.ok||await digest(await r.clone().arrayBuffer())!==hash)throw Error();
       await cache.put(url,r);progress(++count,list.files.length);
     }catch{failed=file}
   }
 }
 try{
   await Promise.all(Array.from({length:5},()=>worker()));
   if(failed)throw Error(failed);
   const prior=await current();
   const index=await caches.open(name);
   const saved={slot,date:Date.now(),bytes:list.bytes,count};
   await index.put(marker,new Response(JSON.stringify(saved)));
   if(prior?.slot?.startsWith(name+'-'))await caches.delete(prior.slot).catch(()=>{});
   return saved;
 }catch(e){await caches.delete(slot);throw e}
}
export async function offlineControls(box,{el,button}){
 box.append(el('h3','离线阅读包'),el('p','按需保存本站课程、论文笔记、公式、源码示例、带载与逐帧实验。3D 模型、物理引擎、外部原文和实时数据仍可能需要联网。'));
 if(!('caches' in window&&isSecureContext&&'serviceWorker' in navigator)){
   box.append(el('small','此浏览器未提供离线存储。请在支持离线阅读的浏览器中打开 HTTPS 站点。'));return;
 }
 const status=el('p');status.setAttribute('role','status');
 const report=async()=>{
   const c=await current();
   remove.hidden=!c;save.textContent=c?'更新离线包':'保存到本机';
   status.textContent=c?'已保存 · '+(c.bytes/1048576).toFixed(1)+' MB · '+new Date(c.date).toLocaleDateString('zh-CN'):'尚未保存。预计占用约 6 MB。';
 };
 const save=button('保存到本机',async()=>{
   if(busy)return;
   save.disabled=remove.disabled=busy=true;
   status.textContent='正在准备离线阅读包…';
   try{
     await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('离线组件')),15000))]);
     await install((n,total)=>{status.textContent='正在校验并保存 '+n+' / '+total+'，请保持此页打开。'});
     await report();
   }catch(e){
     status.textContent='未能完成下载，原有离线包保持不变。请稍后重试。'+e.message;
   }finally{save.disabled=remove.disabled=busy=false}
 },'desk-action');
 const remove=button('移除离线包',async()=>{
   if(busy||!confirm('仅移除离线阅读包，保留全部批注和进度？'))return;
   try{
     const c=await current();await caches.delete(name);
     if(c?.slot?.startsWith(name+'-'))await caches.delete(c.slot);
     await report();
   }catch{status.textContent='无法移除离线包，请检查存储权限。'}
 });
 const row=el('div',undefined,'desk-chips');row.append(save,remove);
 box.append(row,status,el('small','在线优先读取新内容。更新发布后可手动更新离线包。清理浏览器数据会清除离线包和本机记录。'));
 if(busy){status.textContent='正在下载，请保持本页打开。';remove.hidden=true;save.disabled=true;
   const monitor=setInterval(()=>{if(!box.isConnected||!busy){clearInterval(monitor);if(box.isConnected){save.disabled=false;report().catch(()=>{})}}},750);
 }else try{await report()}catch{status.textContent='浏览器不允许访问缓存。';remove.hidden=true;save.disabled=true}
}
