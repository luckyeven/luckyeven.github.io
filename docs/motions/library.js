import {clips,revision} from './catalog.js?v=brace1';

async function fetchPack(name,version){
  const url=new URL('./data/'+name+'.bin?v='+version,import.meta.url);
  for(let i=0;i<2;i++){
    const controller=new AbortController();
    // Time out a stalled transfer, not a slow connection still receiving frames.
    let timer;
    function progress(){
      clearTimeout(timer);
      timer=setTimeout(()=>controller.abort(),60000);
    }
    progress();
    try{
      const res=await fetch(url,{signal:controller.signal,cache:i?'reload':'default'});
      if(!res.ok)throw Error('HTTP '+res.status);
      const activity=new TransformStream({transform(chunk,sink){
        progress();sink.enqueue(chunk);
      }});
      const decoded=res.body.pipeThrough(activity).pipeThrough(new DecompressionStream('gzip'));
      return await new Response(decoded).json();
    }catch(error){
      if(i)throw error;
    }finally{clearTimeout(timer)}
  }
}

export async function library(){
  const {joints,base,hulls,files,meta}=await fetchPack('index',revision);
  const items=clips.map((c,i)=>{
    if(c.id!==meta[i].id)throw Error('动作目录已更新，请刷新');
    return {...c,...meta[i]};
  });
  const cache=new Map(),sfx={};
  const byId=new Map(items.map(c=>[c.id,c]));
  function load(item){
    const key=item.packet;
    if(!cache.has(key)){
      // The player splices synchronously. Expose a dive only after the
      // matching recoveries are ready, even when a prefetch is in progress.
      const linked=item.group!=='dive'?[]:item.id==='dive-back'?['rise-right','rise-left']:['rise-front'];
      const task=Promise.all([fetchPack(key,files[key]),...linked.map(id=>load(byId.get(id)))]).then(([bundle])=>{
        if(!bundle.clips.some(c=>c.id===item.id))throw Error('动作文件不匹配');
        for(const c of bundle.clips){
          c.flights??=c.flight?[c.flight]:[];
          Object.assign(byId.get(c.id),c);
        }
        Object.assign(sfx,bundle.sfx);
      });
      cache.set(key,task);
      task.catch(()=>cache.delete(key));
    }
    return cache.get(key);
  }
  return {data:{joints,base,hulls,clips:items},load,sfx};
}
