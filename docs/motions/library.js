import {clips,revision} from './catalog.js?v=rise2';

async function fetchPack(name,version){
  const url=new URL('./data/'+name+'.bin?v='+version,import.meta.url);
  for(let i=0;i<2;i++){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),30000);
    try{
      const res=await fetch(url,{signal:controller.signal,cache:i?'reload':'default'});
      if(!res.ok)throw Error('HTTP '+res.status);
      const decoded=res.body.pipeThrough(new DecompressionStream('gzip'));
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
      const task=fetchPack(key,files[key]).then(bundle=>{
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
