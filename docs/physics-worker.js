import init from './vendor/mujoco/mujoco.js';
import {solve} from './physics-core.js?v=lab1';

async function request(url){
  for(let n=0;n<3;n++){
    try{
      const r=await fetch(new URL(url,import.meta.url),{signal:AbortSignal.timeout(50000),cache:n?'reload':'default'});
      if(!r.ok)throw Error('HTTP '+r.status);
      return await r.arrayBuffer();
    }catch(e){if(n===2)throw e;}
  }
}
async function engine(){
  const chunks=[];
  let count=0,finished=0;
  async function read(){
    while(count<6){
      const i=count++;
      chunks[i]=await request('./vendor/mujoco/core-4.2.0-'+i+'.bin');
      postMessage({progress:++finished});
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
  return init({wasmBinary});
}
let mj,xml;
try{
  const [instance,source]=await Promise.all([engine(),request('./model/xuandun_b93.xml')]);
  mj=instance;xml=new TextDecoder().decode(source);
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
