// A narrow *data* reader for B93 local_session.py torch.save checkpoints.
// No pickle execution, reflection, filesystem, dynamic imports, or remote calls.
// These checks establish schema compatibility, not trust in a file's author.
export const B93_PT_LIMIT=48*1024*1024;
export const B93_TASK='SuperMimic-GenCoord-XuanDun';
// SHA-256(json.dumps(config["source"], sort_keys=True).encode()), b93_all_v5.
export const B93_FINGERPRINT='c926ed91cc100a1396a35c1ad34988d94573326431eb9bf77a6b049e44f7bfea';
function check(ok,msg='检查点结构异常，请选用 B93 训练生成的完整 latest.pt。'){
 if(!ok)throw Error(msg);
}
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 let x=i;
 for(let b=0;b<8;b++)x=(x>>>1)^((x&1)?0xedb88320:0);
 return x>>>0;
});
function crc32(bytes){
 let x=-1;
 for(let i=0;i<bytes.length;i++)x=(x>>>8)^crcTable[(x^bytes[i])&255];
 return (~x)>>>0;
}

// torch.save uses ZIP_STORED. Require non-overlapping records with a single
// root and matching local and central directory headers. Never inflate data.
function unpack(buffer){
 check(buffer instanceof ArrayBuffer&&buffer.byteLength<=B93_PT_LIMIT,'请使用不超过 48 MiB 的 B93 .pt 文件。');
 const data=new Uint8Array(buffer),view=new DataView(buffer),end=data.length-22;
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 const text=(i,n)=>decoder.decode(data.subarray(i,i+n));
 check(end>0&&u32(0)===0x04034b50&&u32(end)===0x06054b50,
       '未识别为 PyTorch ZIP 检查点。请选择完整 latest.pt，不能使用 ONNX、旧式 Pickle 或下载链接。');
 const count=u16(end+10),start=u32(end+16),endDir=start+u32(end+12);
 check(!u32(end+4)&&!u16(end+20)&&count===u16(end+8)&&count>=3&&count<=1024);
 check(endDir===end||endDir===end-76);
 if(endDir!==end){
  // Current torch saves a ZIP64 end record even when all sizes fit in 32 bits.
  const z=endDir;
  check(u32(z)===0x06064b50&&u32(z+4)===44&&!u32(z+8)&&!u32(z+16)&&!u32(z+20));
  check(u32(z+56)===0x07064b50&&!u32(z+60)&&u32(z+72)===1);
  for(const [offset,val] of [[24,count],[32,count],[40,endDir-start],[48,start],[64,z]])
   check(u32(z+offset)===val&&!u32(z+offset+4));
 }
 let p=start,bound=0,root;
 const files=new Map();
 for(let i=0;i<count;i++){
  check(p+46<=endDir&&u32(p)===0x02014b50&&!u16(p+34));
  const flags=u16(p+8),crc=u32(p+16),size=u32(p+24),n=u16(p+28),h=u32(p+42);
  check((flags&~0x808)===0&&u16(p+10)===0&&size===u32(p+20),'不支持加密或压缩的检查点，请直接选择原始 latest.pt。');
  check(n>=3&&n<=250&&p+46+n<=endDir);
  const name=text(p+46,n),slash=name.indexOf('/'),folder=name.slice(0,slash),key=name.slice(slash+1);
  root??=folder;
  check(slash>0&&folder===root&&folder!=='.'&&folder!=='..'&&!/[\\:\x00-\x1f]/.test(folder));
  check(/^(?:data\.pkl|byteorder|version|\.data\/serialization_id|\.format_version|\.storage_alignment|data\/(?:0|[1-9][0-9]{0,3}))$/.test(key)&&!files.has(key),
        '检查点中有未知或重复的文件，请使用训练脚本保存的原始文件。');
  check(h===bound&&h+30+n<=start&&u32(h)===0x04034b50&&u16(h+6)===flags&&!u16(h+8));
  check(u16(h+26)===n&&text(h+30,n)===name);
  const off=h+30+n+u16(h+28);
  bound=off+size;
  check(bound<=start&&size>0);
  if(flags&8){
   check(bound+16<=start&&u32(bound)===0x08074b50&&u32(bound+4)===crc&&u32(bound+8)===size&&u32(bound+12)===size);
   bound+=16;
  }else check(u32(h+14)===crc&&u32(h+18)===size&&u32(h+22)===size);
  const bytes=data.subarray(off,off+size);
  check(crc32(bytes)===crc,'文件内容校验失败，检查点可能损坏或未完整复制。');
  files.set(key,bytes);
  p+=46+n+u16(p+30)+u16(p+32);
 }
 check(p===endDir&&bound===start&&files.has('data.pkl')&&files.get('data.pkl').length<=262144);
 const order=files.get('byteorder'),version=files.get('version');
 check(order?.length===6&&text(order.byteOffset,6)==='little'&&version?.length===2&&text(version.byteOffset,2)==='3\n',
       '需要小端、标准 PyTorch ZIP 格式的训练检查点。');
 return files;
}

// GLOBAL names become inert tokens. REDUCE only reads the two fixed, declarative
// patterns below. No symbol is looked up on a JS object or resolved by name.
const ordered=Symbol(),tensor=Symbol(),f32=Symbol(),i64=Symbol(),storage=Symbol();
const globals=new Map([
 ['collections OrderedDict',ordered],['torch._utils _rebuild_tensor_v2',tensor],
 ['torch FloatStorage',f32],['torch LongStorage',i64],
]);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const tuple=x=>Array.isArray(x)&&Object.isFrozen(x);
function metadata(files){
 const bytes=files.get('data.pkl'),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const stack=[],marks=[],memo=new Map(),records=new Set();
 let p=0,ops=0,tensors=0;
 function take(n){
  check(p+n<=bytes.length);p+=n;return p-n;
 }
 const byte=()=>bytes[take(1)],uint=()=>v.getUint32(take(4),true);
 function line(){
  const a=p;
  while(byte()!==10)check(p-a<80);
  return decoder.decode(bytes.subarray(a,p-1));
 }
 function items(){
  const i=marks.pop();check(integer(i)&&i<=stack.length);return stack.splice(i);
 }
 function pop(){
  check(stack.length>(marks.at(-1)??0));return stack.pop();
 }
 function assign(items){
  const m=stack.at(-1);check(m instanceof Map&&items.length%2===0);
  for(let i=0;i<items.length;i+=2){
   const k=items[i];
   check((typeof k==='string'||integer(k))&&!m.has(k)&&m.size<2048);
   m.set(k,items[i+1]);
  }
 }
 function reduce(){
  const args=pop(),kind=pop();check(tuple(args));
  if(kind===ordered&&args.length===0)return new Map();
  check(kind===tensor&&args.length===6&&++tensors<=1024,'包含不支持的张量构造方式。');
  const [s,offset,shape,stride,grad,hooks]=args;
  check(s?.kind===storage&&integer(offset)&&tuple(shape)&&tuple(stride)&&shape.length===stride.length&&shape.length<=8);
  check(typeof grad==='boolean'&&hooks instanceof Map&&!hooks.size);
  let hi=offset;
  for(let j=0;j<shape.length;j++){
   check(integer(shape[j])&&shape[j]>0&&integer(stride[j]));
   hi+=(shape[j]-1)*stride[j];
  }
  check(Number.isSafeInteger(hi)&&hi<s.n,'张量维度或存储范围不正确。');
  return {kind:tensor,s,offset,shape,stride};
 }
 check(byte()===128&&byte()===2,'只支持 B93 训练脚本默认的 torch.save 协议 2。');
 while(p<bytes.length){
  check(++ops<=65536&&stack.length<=2048&&marks.length<=64);
  const op=byte();
  switch(op){
   case 46: // STOP
    check(stack.length===1&&!marks.length&&p===bytes.length&&stack[0] instanceof Map);
    for(const key of files.keys())if(key.startsWith('data/'))check(records.has(key));
    return stack[0];
   case 40: marks.push(stack.length);break;
   case 125: stack.push(new Map());break;
   case 93: stack.push([]);break;
   case 41: stack.push(Object.freeze([]));break;
   case 78: stack.push(null);break;
   case 136: case 137: stack.push(op===136);break;
   case 75: stack.push(byte());break;
   case 77: stack.push(v.getUint16(take(2),true));break;
   case 74: stack.push(v.getInt32(take(4),true));break;
   case 71: {
    const x=v.getFloat64(take(8));check(Number.isFinite(x));stack.push(x);break;
   }
   case 88: {
    const n=uint();check(n<=1024);const a=take(n);
    stack.push(decoder.decode(bytes.subarray(a,a+n)));break;
   }
   case 99: {
    const kind=globals.get(line()+' '+line());
    check(kind,'检测到非标准对象，已拒绝读取。仅支持 B93 训练脚本保存的张量字典。');
    stack.push(kind);break;
   }
   case 113: case 114: {
    const i=op===113?byte():uint();
    check(stack.length>0&&i<16384&&!memo.has(i));memo.set(i,stack.at(-1));break;
   }
   case 104: case 106: {
    const i=op===104?byte():uint();check(memo.has(i));stack.push(memo.get(i));break;
   }
   case 116: stack.push(Object.freeze(items()));break;
   case 133: case 134: case 135: {
    const n=op-132;check(stack.length-n>=(marks.at(-1)??0));
    stack.push(Object.freeze(stack.splice(-n)));break;
   }
   case 81: { // Typed storage descriptor, never a path supplied by the archive.
    const descriptor=pop();check(tuple(descriptor)&&descriptor.length===5);
    const [type,dtype,id,location,n]=descriptor;
    check(type==='storage'&&(dtype===f32||dtype===i64)&&typeof id==='string'&&/^(?:0|[1-9]\d{0,3})$/.test(id));
    check(typeof location==='string'&&/^(?:cpu|cuda:\d{1,3})$/.test(location));
    const key='data/'+id,raw=files.get(key);
    check(integer(n)&&n>0&&n*(dtype===f32?4:8)===raw?.length,'张量字节数不对应，请确认保存文件完整。');
    records.add(key);stack.push({kind:storage,dtype,n,raw,key});break;
   }
   case 82: stack.push(reduce());break;
   case 98: { // state_dict's version metadata is inert.
    const state=pop();check(stack.at(-1) instanceof Map&&state instanceof Map&&state.size===1&&state.get('_metadata') instanceof Map);break;
   }
   case 117: assign(items());break;
   case 115: {const value=pop(),key=pop();assign([key,value]);break}
   case 97: case 101: {
    const xs=op===97?[pop()]:items(),a=stack.at(-1);
    check(Array.isArray(a)&&!tuple(a)&&a.length+xs.length<=2048);
    a.push(...xs);break;
   }
   default: throw Error('不支持的检查点记录。请使用本项目保存的原始 latest.pt。');
  }
 }
 throw Error('检查点元数据不完整。');
}

const normalizers=[['obs_normalizer',103],['goal_normalizers.motion',710],['goal_normalizers.velocity',3]];
const expected=new Map();
for(const [prefix,n] of normalizers){
 for(const k of ['_mean','_var','_std'])expected.set(prefix+'.'+k,[1,n]);
 expected.set(prefix+'.count',[]);
}
for(const [prefix,input,out] of [['encoders.motion',710,32],['encoders.velocity',3,32],['decoder',135,31]]){
 const dims=[input,512,256,128,out];
 for(let i=0;i<4;i++){
  const width=dims[i+1];
  expected.set(prefix+'.'+(3*i)+'.weight',[width,dims[i]]);
  expected.set(prefix+'.'+(3*i)+'.bias',[width]);
  if(i!==3)for(const k of ['weight','bias'])expected.set(prefix+'.'+(3*i+1)+'.'+k,[width]);
 }
}
function actorData(ck){
 const task=ck.get('task_id'),step=ck.get('step'),fingerprint=ck.get('fingerprint'),actor=ck.get('actor');
 check(task===B93_TASK,'任务不匹配。需要玄盾 B93 的 '+B93_TASK+' 检查点。');
 check(fingerprint===B93_FINGERPRINT,'训练来源指纹不符。请核对 B93 V5 动作版本、模型、关节和控制配置。');
 check(integer(step),'训练步数无效。');
 check(actor instanceof Map,'检查点缺少 Actor 策略网络。');
 const tensors=new Map(),seen=new Set(),weights=Object.create(null);
 for(const [name,dims] of expected){
  const t=actor.get(name);
  check(t?.kind===tensor,'策略缺少张量 '+name+'。');
  const {s,shape,stride,offset}=t;
  check(shape.length===dims.length&&shape.every((x,i)=>x===dims[i]),name+' 维度不匹配，应为 ['+dims.join(', ')+']。');
  const count=!dims.length,n=dims.reduce((a,b)=>a*b,1);
  check(s.dtype===(count?i64:f32),name+' 的数值类型不符。');
  check(offset===0&&s.n===n&&!seen.has(s.key)&&stride.every((x,i)=>x===(i===0&&dims.length===2?dims[1]:1)),name+' 不是独立的连续张量。');
  seen.add(s.key);
  const data=new DataView(s.raw.buffer,s.raw.byteOffset,s.raw.byteLength);
  if(count){check(data.getBigInt64(0,true)>=0n,'归一化计数无效。');continue}
  const a=new Float32Array(n);
  for(let j=0;j<n;j++){
   const x=data.getFloat32(4*j,true);
   if(!Number.isFinite(x))throw Error(name+' 包含 NaN 或无穷大，无法运行。');
   a[j]=x;
  }
  tensors.set(name,a);
  if(!name.includes('.velocity.')&&!name.endsWith('._var'))weights[name]=a;
 }
 check(actor.size===expected.size,'Actor 包含其他层，请核对训练网络结构。');
 for(const [name] of normalizers){
  const variance=tensors.get(name+'._var'),std=tensors.get(name+'._std');
  check(std.every((x,i)=>x>=0&&variance[i]>=0&&Math.abs(x-Math.sqrt(variance[i]))<=1e-6*Math.max(1,x)),
        name+' 的标准差与方差不匹配，请重新导出。');
 }
 return {weights,step,task,fingerprint};
}

export async function readB93(buffer){
 try{return actorData(metadata(unpack(buffer)))}
 catch(e){
  if(e instanceof RangeError||e instanceof TypeError)throw Error('文件截断、编码错误或超出读取范围，请重新选择完整的 B93 latest.pt。');
  throw e;
 }
}
