// Each gzip chunk starts on a visual boundary. Repeated positions at hard
// edges are indexed separately from triangle corners. No vertex quantization.
export const chunks=7;
export function decodeChunk(buffer){
  const src=new Uint8Array(buffer), view=new DataView(buffer);
  if(view.getUint32(0)!==0x42393344)throw Error('模型缓存版本不匹配');
  let p=8;
  function unpack(rows,width,Type){
    const data=new Uint8Array(rows*width);
    for(let col=0;col<width;col++)
      for(let row=0;row<rows;row++)data[row*width+col]=src[p++];
    return new Type(data.buffer);
  }
  const elements=Array.from({length:view.getUint32(4,true)},()=>{
    const nv=view.getUint32(p,true),nf=view.getUint32(p+4,true),n=view.getUint32(p+8,true);
    p+=12;
    if(!n||n>nv||nv>65535||!nf||nf>120000)throw Error('网格数量不正确');
    const positions=unpack(n,12,Float32Array),refs=unpack(nv,2,Uint16Array);
    const vertices=new Float32Array(nv*3);
    for(let i=0;i<nv;i++){
      const j=refs[i]*3;
      vertices[i*3]=positions[j];vertices[i*3+1]=positions[j+1];vertices[i*3+2]=positions[j+2];
    }
    const indices=unpack(nf*3,2,Uint16Array);
    for(let i=1;i<indices.length;i++)indices[i]+=indices[i-1];
    return {vertices,indices};
  });
  if(p!==buffer.byteLength)throw Error('显示网格不完整');
  return elements;
}
let pending;
const slices=new Map();
async function fetchChunk(i){
  const url=new URL('./model/preview-'+i+'.bin',import.meta.url);
  if(i===0)url.search='?v=brace1'; // Updated pelvis shell.
  for(let attempt=0;attempt<3;attempt++){
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(120000)});
      if(!response.ok)throw Error('外形载入失败 '+response.status);
      const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
      return decodeChunk(await new Response(stream).arrayBuffer());
    }catch(e){
      if(attempt===2)throw e;
      await new Promise(resolve=>setTimeout(resolve,800*(attempt+1)));
    }
  }
}
async function build(){
  // Bound the number of open transfers on slow or multiplexed connections.
  let next=0;
  const records=[];
  async function worker(){
    while(next<chunks){
      const i=next++;
      if(!slices.has(i)){
        const job=fetchChunk(i);
        slices.set(i,job);
        job.catch(()=>slices.delete(i));
      }
      records[i]=await slices.get(i);
    }
  }
  await Promise.all(Array.from({length:3},worker));
  return records.flat();
}
export function loadGeometry(){
  if(!pending){
    pending=build();
    pending.catch(()=>{pending=undefined;});
  }
  return pending;
}

// Embedded preview is independent of all seven high-detail requests.
export async function decodePreview(value){
  const raw=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return decodeChunk(await new Response(stream).arrayBuffer());
}
