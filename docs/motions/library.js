import {clips,revision} from './catalog.js?v=b9302';

// The catalog is enough to draw the selector. These optional packet versions
// (index.bin → files) let the first clip race the much larger hull index.
// After a pack rebuild the index alone is authoritative until hints are refreshed.
const hints=revision==='7075a3d92b7a'?{
  "show-spin": "4b3f9cdc4324",
  "show-shoulder": "aff5bed4048a",
  "show-charge": "722f7332cc5e",
  "flow-combo": "973e9dee58d2",
  "boxing-straight": "792d7299ee7c",
  "boxing-weave": "fe576c668014",
  "boxing-arc": "a656681020d4",
  "boxing-double": "4c931f4d3302",
  "boxing-counter": "dce3ddc8c96a",
  "boxing-rally": "7a3c5447ab2e",
  "show-body": "f012f2bf45e1",
  "kick-switch": "441066d1477e",
  "patrol-stop": "78c0c9966532",
  "patrol-low": "cd41bd6d65e8",
  "patrol-guide": "dbaa5a433f32",
  "dive-front": "bf78808af514",
  "dive-turn": "667061bec81e",
  "dive-back": "4fb745e87795",
  "rise-front": "f624d0920158",
  "rise-right": "a0c10a39f30d",
  "rise-left": "d017c575748a",
  "D01": "faa4088ad2c0",
  "D02": "41048f7de70c",
  "D03": "fc5115a88200",
  "D04": "2e13151f2bd1",
  "D05": "d3440c0f1286",
  "D06": "22c4d2d53aba",
  "L01": "69cef43cb014",
  "L02": "a991452255dd",
  "L03": "5f17283d90f0",
  "L04": "a837a28356a3",
  "L05": "bb851fb16789",
  "L06": "7a36f1264a77",
  "L07": "06c0e3e02f56",
  "L08": "2be4b74a0623",
  "L09": "6563ae70b77d",
  "L10": "73dcae731b6a",
  "L11": "7ac361ef2333",
  "L12": "8ef3f489d42e",
  "T01": "b6fe6827396e",
  "T02": "59028d171309",
  "T03": "94b1e1cc3537",
  "T04": "d23fc5ba15b1",
  "T05": "e13edae3d32f",
  "T06": "b9d89cbd5013",
  "T07": "91180b620369",
  "T08": "5148d6d3595b",
  "G01": "33841a4353be",
  "G02": "095c90a2b569",
  "G03": "9919318dff05",
  "G04": "a893fe1b25b5",
  "G05": "5b341d065536",
  "P01": "11b2df244c5f",
  "P02": "9d46d5323375",
  "P03": "24ee629cf355",
  "P04": "32ace69d643e",
  "P05": "72f4674818c2",
  "W01": "9ddae9c7bdea",
  "W02": "7f28c89d33a5",
  "W03": "1378d4f15334",
  "W04": "4ad0be63d899"
}:null;

// Blocked storage or an exhausted quota must never prevent playback.
async function openCache(){
  try{return await caches.open('motion-packets-'+new URL('./data/',import.meta.url).pathname)}
  catch{return null}
}
const storage=openCache();
async function store(cache,url,bytes){
  if(!cache)return;
  await cache.put(url,new Response(bytes));
  // Keep only a small, bounded set of successfully decoded packs on this device.
  const keys=await cache.keys();
  for(const old of keys.slice(0,-16))await cache.delete(old);
}

async function fetchPack(name,version,signal){
  const url=new URL('./data/'+name+'.bin?v='+version,import.meta.url);
  // The index is preloaded by the HTML document and follows HTTP caching.
  const cache=name==='index'?null:await storage;
  for(let i=0;i<2;i++){
    const controller=new AbortController();
    const stop=()=>controller.abort();
    signal?.throwIfAborted();
    signal?.addEventListener('abort',stop,{once:true});
    // Time out a stalled transfer, not a slow connection still receiving frames.
    let timer;
    function progress(){
      clearTimeout(timer);
      timer=setTimeout(stop,30000);
    }
    progress();
    try{
      const hit=!i&&await cache?.match(url).catch(()=>null);
      const res=hit||await fetch(url,{signal:controller.signal,cache:i?'reload':'default'});
      if(!res.ok)throw Error('HTTP '+res.status);
      const activity=new TransformStream({transform(chunk,sink){
        progress();sink.enqueue(chunk);
      }});
      const bytes=await new Response(res.body.pipeThrough(activity)).arrayBuffer();
      signal?.throwIfAborted();
      // Versions are the first 12 hex digits of the compressed file's SHA-256.
      if(globalThis.crypto?.subtle){
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes),0,6);
        const tag=Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
        if(tag!==version)throw Error('动作数据已更新，请刷新');
      }
      const decoded=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const bundle=await new Response(decoded).json();
      if(cache&&!hit&&globalThis.crypto?.subtle)store(cache,url,bytes).catch(()=>{});
      return bundle;
    }catch(error){
      signal?.throwIfAborted();
      if(i)throw error;
    }finally{
      clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
    }
  }
}

export function openLibrary(){
  const items=clips.map(c=>({...c})),data={clips:items},sfx={};
  const byId=new Map(items.map(c=>[c.id,c]));
  const jobs=new Map();
  let files;
  const ready=fetchPack('index',revision).then(index=>{
    const {joints,base,hulls,meta}=index;
    if(meta.length!==items.length||items.some((c,i)=>c.id!==meta[i].id))
      throw Error('动作目录已更新，请刷新');
    items.forEach((c,i)=>Object.assign(c,meta[i]));
    files=index.files;
    Object.assign(data,{joints,base,hulls});
  });
  function packet(key,version){
    const current=jobs.get(key);
    if(current?.version===version)return current.task;
    current?.controller.abort();
    const controller=new AbortController();
    const task=fetchPack(key,version,controller.signal);
    jobs.set(key,{controller,version,task});
    task.catch(()=>{if(jobs.get(key)?.task===task)jobs.delete(key)});
    return task;
  }
  async function load(item,{foreground=false}={}){
    // The player splices synchronously. Don't expose the dive frames until
    // the matching recoveries have arrived, even during a speculative load.
    const linked=item.group!=='dive'?[]:item.id==='dive-back'?['rise-right','rise-left']:['rise-front'];
    const batch=[item,...linked.map(id=>byId.get(id))];
    if(foreground){
      // A rapid sequence of taps must not queue a dozen abandoned downloads.
      for(const [key,job] of jobs)if(!batch.some(c=>(c.packet??c.id)===key)){
        job.controller.abort();
        jobs.delete(key);
      }
    }
    if(!files&&!hints)await ready;
    const needed=batch.filter(c=>!c.frames);
    const requests=needed.map(async c=>{
      const key=c.packet??c.id,version=(files??hints)[key];
      const [,bundle]=await Promise.all([ready,packet(key,version)]);
      if(c.packet!==key||files[key]!==version)throw Error('动作目录已更新，请刷新');
      if(!bundle.clips.some(row=>row.id===c.id))throw Error('动作文件不匹配');
      return bundle;
    });
    const bundles=await Promise.all(requests);
    for(const bundle of bundles){
      for(const c of bundle.clips){
        c.flights??=c.flight?[c.flight]:[];
        Object.assign(byId.get(c.id),c);
      }
      Object.assign(sfx,bundle.sfx);
    }
  }
  return {data,load,sfx,ready};
}

// Existing pages can still wait for the full joint table and metadata.
export async function library(){
  const {data,load,sfx,ready}=openLibrary();
  await ready;
  return {data,load,sfx};
}
