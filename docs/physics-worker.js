import {solve} from './physics-core.js?v=lab2';

// Only stalled transfers time out. A slow download can run longer than 50 s.
const gzipSizes=[292937,292937,292937,292937,292937,292938];
let lengths=Array(6).fill(217052);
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
async function binary(lite=true){
  const decoder=lite?import('./vendor/mujoco/xz-decompress.js').catch(()=>null):null;
  const chunks=[];
  let next=0;
  async function read(){
    while(next<lengths.length){
      const i=next++;
      chunks[i]=await request('./vendor/mujoco/'+(lite?'lite':'core')+'-4.2.0-'+i+'.bin',i);
    }
  }
  await Promise.all([read(),read(),read()]);
  try {
    const data=new Blob(chunks);
    if(lite&&globalThis.crypto?.subtle){
      const hash=await crypto.subtle.digest('SHA-256',await data.arrayBuffer());
      if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!=='bdd8f2fd83eb1e8daed4cc9cdf45bdbb4a44ad42bb45c3f514250dca3b1d4c51')
        throw Error('压缩包摘要校验失败');
    }
    const payload=data.stream();
    const stream=lite?new (await decoder).XzReadableStream(payload):payload.pipeThrough(new DecompressionStream('gzip'));
    const wasmBinary=await new Response(stream).arrayBuffer();
    if(wasmBinary.byteLength!==6143410)throw Error('引擎长度校验失败');
    if(globalThis.crypto?.subtle){
      const hash=await crypto.subtle.digest('SHA-256',wasmBinary);
      if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!=='669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a')
        throw Error('引擎摘要校验失败');
    }
    return wasmBinary;
  }catch(e){
    if(!lite)throw e;
    // Decode failure, e.g. on a browser without the decoder's WASM features.
    lengths=gzipSizes;received.fill(0);previous=-1;
    return binary(false);
  }
}
let mj,xml;
try{
  const [{default:init},wasmBinary]=await Promise.all([
    import('./vendor/mujoco/mujoco.js'),binary()
  ]);
  mj=await init({wasmBinary});
  xml=__LAB_SOLVER_XML__; // stripped at build time by scripts/pack-lab.cjs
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
