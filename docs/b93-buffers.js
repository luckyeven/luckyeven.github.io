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
export function loadGeometry(){
  if(!pending){
    let done=0;
    const load=async i=>{
      const url=new URL('./model/preview-'+i+'.bin',import.meta.url);
      const response=await fetch(url);
      if(!response.ok)throw Error('外形载入失败 '+response.status);
      const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
      const records=decodeChunk(await new Response(stream).arrayBuffer());
      const hint=document.querySelector('#hint');
      if(hint)hint.textContent='三维模型 '+(++done)+' / '+chunks;
      return records;
    };
    pending=Promise.all(Array.from({length:chunks},(_,i)=>load(i))).then(groups=>groups.flat());
    pending.catch(()=>{pending=undefined;});
  }
  return pending;
}
