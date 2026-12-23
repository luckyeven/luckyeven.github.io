// Only these published, content-checked resources are served cache-first.
// Editing the manifest creates a new cache. Downloaded reading packs are separate and used only when the network fails.
const assets = {
  "b93-data.js?v=7": "4c8f9710546f2644eb82d846be9cf807479c682c8b04750b774fde33ddf18ac6",
  "model/preview-0.bin?v=brace1": "27793e1ca1165ead66519d62ca4e4f10260d438fb4306bc803900cb8bae47c1c",
  "model/preview-1.bin": "3dd47885480f834225367f393d68212de2602ac09abbfad4372ec64ed144fefb",
  "model/preview-2.bin": "4a0f46d88d6611936c6a124511bc0ea2f1414ec1a9c9a8b66cf928fc58ce1c55",
  "model/preview-3.bin": "a8f2bd797c8b81c21ec8d02e697c25b16b0250dec9691cd6e496020137818665",
  "model/preview-4.bin": "262ffaf2a0e2167fc78e54ffa7ecaf439acf445f21d425bec9dfbd8b2d3aac5b",
  "model/preview-5.bin": "cb2b926388d1abfba8055615fbf6f9d42b1580ebfbab5ce4f216e60072414ca4",
  "model/preview-6.bin": "551fde0ad5b6268c10c8f0df573c008452c4d34a82f3883b4bcc0a107807b571",
  "vendor/mujoco/core-4.2.0-0.bin": "bfc3465979a116ce699c1337c3cc0aab9d2895ac3956345ed63627686653a72d",
  "vendor/mujoco/core-4.2.0-1.bin": "d0b4529f049b446a4dad8768d116bcb643816f56e81c82b9202a728af918af5a",
  "vendor/mujoco/core-4.2.0-2.bin": "c708bb967da8b311cfc7d6c43b682aae5aa088a7a630d4593007b03432c722aa",
  "vendor/mujoco/core-4.2.0-3.bin": "92b93a54135aa4482a5a6556c53e7a4345db642e698fb211536905142505e3c5",
  "vendor/mujoco/core-4.2.0-4.bin": "17971557bc9fbd28008992b97a0782ce05c5510dbd6e10cf783252850cb447bd",
  "vendor/mujoco/core-4.2.0-5.bin": "0072a30dfa4ba97a042918a248ba508bc91041752b468043209803ab89c2e304",
  "vendor/mujoco/mujoco.js": "88af15faefc8ea1d6c985383c91d99a894a55d0766d53e7619ae80343edbae3b",
  "vendor/three/core.js": "462d64d1279264f13f18e9326d87c10df629be83f7bcd2acf18c461aaaa12968",
  "vendor/mujoco/lite-4.2.0-0.bin": "acfe0a9b1951c0496b804f9efdb075ebe54a9569db0249aef7f096cd1f390e98",
  "vendor/mujoco/lite-4.2.0-1.bin": "8c50c5db3aa7cdca5383dbe50265dd32ae91378129e52cea1ca3cb2f7c9f4788",
  "vendor/mujoco/lite-4.2.0-2.bin": "d69ccd97f7fb73abdedafcf999854975ce1e8b7ceb79ebf7ab01c07144dcbd80",
  "vendor/mujoco/lite-4.2.0-3.bin": "ab9a77a25f6318a56246f66810afdc240b17a70b1608edd2c587f4b00ebd89b4",
  "vendor/mujoco/lite-4.2.0-4.bin": "00bf97394bd933cb1ec9c05d54e717d47712ab4f2b929d42486865f3e0de5bb8",
  "vendor/mujoco/lite-4.2.0-5.bin": "90bd8e0e05f774d26a5c4053e01f4b9c292f254c268640b0183e918e73115579",
  "vendor/mujoco/xz-decompress.js": "64f5f69573fecdee6271ccaef56f0267ea3c9b9670137cd2167255f03b8ef71f"
};
const base = self.registration.scope;
const prefix = 'atlas-b93-' + new URL(base).pathname + '-';
async function sha(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('');
}
const bucket = sha(new TextEncoder().encode(JSON.stringify(assets))).then(h=>prefix+h);
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  try {
    const current=await bucket;
    const old=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==current);
    await Promise.all(old.map(k=>caches.delete(k)));
  } catch {}
  await self.clients.claim();
})()));

async function load(request,key,event) {
  let cache;
  try {
    cache=await caches.open(await bucket);
    if(!['reload','no-store','no-cache'].includes(request.cache)){
      const hit=await cache.match(request);
      if(hit)return hit;
    }
  } catch {}
  const response=await fetch(request);
  if(cache&&response.status===200&&!response.redirected&&request.cache!=='no-store'){
    // Stream to the simulator immediately. Keep only a verified copy.
    const copy=response.clone();
    event.waitUntil((async()=>{
      const bytes=await copy.clone().arrayBuffer();
      if(await sha(bytes)===assets[key])await cache.put(request,copy);
    })().catch(()=>{}));
  }
  return response;
}
// The optional pack is published as a unit. Ignore query parameters for
// matching static files only. They remain in the URL for the page to interpret.
async function offlineOrFail(url,error){
  const name='notebook-reading-'+new URL(base).pathname;
  const record=await caches.match(new URL('offline-ready',base).href,{cacheName:name});
  if(!record)throw error;
  const {slot}=await record.json();
  if(!slot?.startsWith(name+'-'))throw error;
  const path=url.split('?')[0].split('#')[0];
  const copy=await caches.match(path===base?base+'index.html':path,{cacheName:slot});
  if(!copy)throw error;
  return copy;
}
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(base)||req.headers.has('range'))return;
  const key=req.url.slice(base.length).split('#',1)[0];
  if(Object.hasOwn(assets,key)){
    event.respondWith(load(req,key,event).catch(e=>offlineOrFail(req.url,e)));
    return;
  }
  // No other project on this github.io origin is within the reading library.
  if(!/^(?:maps\/[a-z0-9-]+\.(?:js|webp)|motions\/(?:verified-index|series)\.js|(?:vendor\/katex\/(?:fonts\/)?|examples\/(?:sim_basics\/|sim_workshop\/)?|lessons\/)?[a-z0-9_.-]+\.(?:js|css|json|woff2|jpg|webp|png|svg|py|md|urdf|webmanifest)|(?:index|read|derive|compare|sm-studio)\.html|)$/i.test(key.split('?')[0]))return;
  event.respondWith(fetch(req).catch(e=>offlineOrFail(req.url,e)));
});
