// Only the published SuperMimic inputs are accepted here. Personal checkpoints
// go directly to readB93. No local bytes are sent to either source.
import {release,clips} from './policy-index.js?v=1';
import {readB93,B93_PT_LIMIT} from '../b93-weights.js?v=2';

const sources=[
  'https://raw.githubusercontent.com/luckyeven/supermimic/'+release.revision+'/',
  'https://cdn.jsdelivr.net/gh/luckyeven/supermimic@'+release.revision+'/'
];
const fields={root_pos_w:3,root_quat_w:4,root_lin_vel_w:3,root_ang_vel_w:3,joint_pos:31,joint_vel:31};
const npzLimit=1024*1024;
function check(ok,msg='参考动作的数据格式与 B93 V5 不符。'){
  if(!ok)throw Error(msg);
}
function active(signal){
  if(signal?.aborted)throw signal.reason??new DOMException('已取消加载','AbortError');
}
async function bounded(stream,limit){
  const reader=stream.getReader(),chunks=[];
  let n=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    n+=value.byteLength;
    if(n>limit){
      await reader.cancel();
      throw Error('文件过大，已停止读取。');
    }
    chunks.push(value);
  }
  const out=new Uint8Array(n);
  let p=0;
  for(const chunk of chunks){out.set(chunk,p);p+=chunk.length}
  return out.buffer;
}
async function download(url,signal,limit){
  const ctl=new AbortController(),cancel=()=>ctl.abort();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,limit===npzLimit?12000:45000);
  try{
    const r=await fetch(url,{signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache'});
    if(!r.ok||!r.body||Number(r.headers.get('content-length'))>limit){
      ctl.abort();
      throw Error('无法读取仓库文件。');
    }
    return await bounded(r.body,limit);
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}
async function original(path,sha,limit,signal,file){
  active(signal);
  check(globalThis.crypto?.subtle,'需要在 HTTPS 下校验原始文件，请打开正式站点。');
  async function matches(data){
    const digest=await crypto.subtle.digest('SHA-256',data);
    active(signal);
    return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')===sha;
  }
  const name=path.split('/').pop();
  if(file!=null){
    const n=file instanceof Blob?file.size:file.byteLength;
    check(n>0&&n<=limit,name+' 为空或超出大小限制。');
    // Take a private copy before verification, including for typed-array views.
    const data=file instanceof Blob?await file.arrayBuffer():
      file instanceof ArrayBuffer?file.slice(0):
      file instanceof Uint8Array?new Uint8Array(file).buffer:null;
    check(data&&await matches(data),name+' 的 SHA-256 与发布版本不一致，请选择仓库中的原始文件。');
    return data;
  }
  let mismatch=false;
  // Keep the recovery motions available when raw.githubusercontent is slow.
  // Both the on-site mirror and the two upstreams must match the pinned NPZ.
  const urls=sources.map(base=>base+path);
  if(/^rise-(front|left|right)\.npz$/.test(name))
    urls.unshift(new URL('./v5/'+name+'?v='+sha.slice(0,12),import.meta.url).href);
  for(const url of urls){
    active(signal);
    try{
      const data=await download(url,signal,limit);
      if(await matches(data))return data;
      mismatch=true;
    }catch{active(signal)}
  }
  throw Error(name+(mismatch?' 的 SHA-256 校验失败':' 加载失败')+'，请重试或选择仓库中的原始文件。');
}

// The pinned archives are NumPy ZIP_DEFLATED, with either 32-bit local
// sizes or ZIP64 size fields. Parse only these eight known .npy entries,
// after verifying the complete archive against the release manifest.
const decoder=new TextDecoder();
async function inflate(bytes,size){
  let inflater;
  try{inflater=new DecompressionStream('deflate-raw')}
  catch{throw Error('浏览器不支持动作解压，请升级浏览器后重试。')}
  const stream=new Blob([bytes]).stream().pipeThrough(inflater);
  const raw=await bounded(stream,size);
  const v=new DataView(raw);
  // All pinned arrays use NPY 1.0 with a 118-byte Python literal as header.
  check(raw.byteLength===size&&v.getUint32(0)===0x934e554d&&
    v.getUint32(4)===0x50590100&&v.getUint16(8,true)===118);
  return raw;
}
async function sequence(buffer,count,signal){
  const v=new DataView(buffer),seq={};
  const u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
  const pending=new Set([...Object.keys(fields),'joint_names','fps']);
  let p=0;
  while(pending.size){
    active(signal);
    check(u32(p)===0x04034b50&&u16(p+6)===0&&u16(p+8)===8);
    let compressed=u32(p+18),size=u32(p+22);
    const length=u16(p+26),extra=u16(p+28);
    p+=30;
    const filename=decoder.decode(new Uint8Array(buffer,p,length));
    const key=filename.slice(0,-4);
    check(filename.endsWith('.npy')&&pending.delete(key));
    p+=length;
    if(compressed===0xffffffff||size===0xffffffff){
      check(extra===20&&u16(p)===1&&u16(p+2)===16&&u32(p+8)===0&&u32(p+16)===0);
      size=u32(p+4);compressed=u32(p+12);
    }
    p+=extra;
    const width=fields[key];
    check(p+compressed<=buffer.byteLength&&size>=128&&
      (width?size===128+count*width*4:key==='fps'?size===132||size===136:size===2608));
    const raw=await inflate(new Uint8Array(buffer,p,compressed),size);
    p+=compressed;
    const header=decoder.decode(new Uint8Array(raw,10,118)).trim();
    const dtype=width?'<f4':key==='fps'?'<i'+(size-128):'<U20';
    const shape=width?count+', '+width:key==='fps'?'':'31,';
    // 21 clips store the wxyz matrix in Fortran (column-major) order.
    const columnMajor=header.includes("'fortran_order': True");
    check(header==="{'descr': '"+dtype+"', 'fortran_order': "+(columnMajor?'True':'False')+", 'shape': ("+shape+"), }");
    const data=new DataView(raw,128);
    if(key==='fps'){
      seq.fps=size===132?data.getInt32(0,true):Number(data.getBigInt64(0,true));
      check(seq.fps===release.fps,'参考动作帧率与策略不一致。');
    }else if(key==='joint_names'){
      seq.joint_names=release.joints.map((name,i)=>{
        for(let j=0;j<20;j++)check(data.getUint32(4*(20*i+j),true)===(name.charCodeAt(j)||0),'B93 关节顺序不一致。');
        return name;
      });
    }else{
      // Preserve training units (m, rad, m/s, rad/s) and world-axis velocities.
      const values=new Float32Array(count*width);
      for(let i=0;i<count;i++)for(let j=0;j<width;j++){
        const x=data.getFloat32(4*(columnMajor?j*count+i:i*width+j),true);
        check(Number.isFinite(x),'参考动作含非有限值。');
        values[i*width+j]=x;
      }
      seq[key]=Array.from({length:count},(_,i)=>values.subarray(i*width,(i+1)*width));
      if(key==='root_quat_w')check(seq[key].every(q=>Math.abs(Math.hypot(...q)-1)<=.001),'根姿态四元数无效。');
    }
  }
  active(signal);
  check(u32(p)===0x02014b50);
  return seq;
}

export async function getSequence(clip,signal,file){
  const id=typeof clip==='string'?clip:clip?.id;
  const row=clips.find(c=>c.id===id);
  check(row&&Number.isInteger(row.count)&&row.count>=2&&row.count<=6000,'未找到该 B93 动作。');
  const bytes=await original('data/b93_all_v5/'+id+'.npz',row.npz,npzLimit,signal,file);
  return sequence(bytes,row.count,signal);
}
export async function getAuthor(signal,file){
  const bytes=await original('checkpoints/latest/latest.pt',release.checkpoint,B93_PT_LIMIT,signal,file);
  const model=await readB93(bytes,{published:true});
  active(signal);
  return model;
}
