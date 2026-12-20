import {solve} from './physics-core.js?v=lab1';

// Only stalled transfers time out. A slow download can run longer than 50 s.
const lengths=[292937,292937,292937,292937,292937,292938];
const received=lengths.map(()=>0);
const sum=list=>list.reduce((a,b)=>a+b,0);
let previous=-1;
function progress(i,bytes,retry=false){
  if(i==null)return;
  received[i]=bytes;
  const percent=Math.min(100,Math.floor(100*sum(received)/sum(lengths)));
  if(retry||previous!==percent){
    previous=percent;
    postMessage({progress:percent,retry});
  }
}
async function request(url,i){
  for(let attempt=0;attempt<3;attempt++){
    const controller=new AbortController();
    let timer;
    function renew(){
      clearTimeout(timer);
      timer=setTimeout(()=>controller.abort(),90000);
    }
    try{
      progress(i,0,attempt>0);
      renew();
      const res=await fetch(new URL(url,import.meta.url),{signal:controller.signal,cache:attempt?'reload':'default'});
      if(!res.ok)throw Error('HTTP '+res.status);
      const reader=res.body.getReader(),parts=[];
      let bytes=0;
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        renew();
        parts.push(value);bytes+=value.byteLength;
        progress(i,bytes);
      }
      if(i!=null&&bytes!==lengths[i])throw Error('分片长度校验失败');
      return await new Blob(parts).arrayBuffer();
    }catch(e){
      controller.abort();
      if(attempt===2)throw e;
    }finally{clearTimeout(timer);}
  }
}
async function binary(){
  const chunks=[];
  let next=0;
  async function read(){
    while(next<lengths.length){
      const i=next++;
      chunks[i]=await request('./vendor/mujoco/core-4.2.0-'+i+'.bin',i);
    }
  }
  await Promise.all([read(),read(),read()]);
  const stream=new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip'));
  const wasmBinary=await new Response(stream).arrayBuffer();
  if(wasmBinary.byteLength!==6143410)throw Error('引擎长度校验失败');
  if(globalThis.crypto?.subtle){
    const hash=await crypto.subtle.digest('SHA-256',wasmBinary);
    if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!=='669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a')
      throw Error('引擎摘要校验失败');
  }
  return wasmBinary;
}
let mj,xml;
try{
  const [{default:init},wasmBinary,source]=await Promise.all([
    import('./vendor/mujoco/mujoco.js'),binary(),request('./model/xuandun_b93.xml')
  ]);
  mj=await init({wasmBinary});xml=new TextDecoder().decode(source);
  postMessage({ready:mj.mj_versionString()});
}catch(e){postMessage({error:e.message||String(e)});}
let old;
self.onmessage=({data:{id,main,comparison}})=>{
  try{
    const cached=c=>old?.find(t=>JSON.stringify(t.config)===JSON.stringify(c))??solve(mj,xml,c);
    const run=cached(main);
    const reference=cached(comparison);
    old=[run,reference];
    postMessage({id,run,reference});
  }catch(e){postMessage({id,error:e.message||String(e)});}
};
