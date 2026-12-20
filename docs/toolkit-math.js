// Offline tools. Inputs are data only; no model execution or resource resolution.
import {parseCSV} from './csv.js?v=eng1';

function check(condition,message){
  if(!condition)throw new Error(message);
}
function integer(n,lo,hi,name){
  check(Number.isSafeInteger(n)&&n>=lo&&n<=hi,name+' 应为 '+lo+' 到 '+hi+' 的整数');
}
const numeric=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const number=s=>typeof s==='string'&&numeric.test(s.trim())?Number(s):NaN;

export const lengths=[0,1,2,3,4,5,6,7,8,12,16,20,24,32,48,64];

// Equivalent phase split for equal sample points in BRS and CRC delimiter.
// Charge the slow segment first for a conservative dynamic stuffing bound.
export function frame({mode,idBits,nominal,data,stuff},bytes){
  check(['cc','fd','brs'].includes(mode),'帧格式无效。');
  const fd=mode!=='cc',brs=mode==='brs',extended=idBits===29;
  check(extended||idBits===11,'仅支持 11 或 29 位 ID。');
  integer(bytes,0,fd?64:8,'有效载荷字节数');
  integer(nominal,1,1000,'仲裁速率 kbit/s');
  if(brs)integer(data,nominal,20000,'数据速率 kbit/s');
  check(['min','typical','max'].includes(stuff),'填充假设无效。');
  const dlc=lengths.findIndex(n=>n>=bytes),wireBytes=lengths[dlc];
  const crc=fd?(wireBytes<=16?17:21):15;
  const prefix=fd?(extended?36:17):(extended?39:19)+8*wireBytes+15;
  const tail=fd?5+8*wireBytes:0;
  const crcBits=fd?crc+4+(crc===17?6:7):0;
  const max=Math.floor((prefix+tail-1)/4),slowMax=Math.floor((prefix-1)/4);
  const dynamic=stuff==='max'?max:stuff==='min'?0:Math.round(.1*(prefix+tail));
  const slowExtra=stuff==='max'?slowMax:stuff==='min'?0:Math.round(.1*prefix);
  const arbBits=prefix+slowExtra+13,fastBits=tail+crcBits+dynamic-slowExtra;
  const slowUs=(arbBits+(brs?0:fastBits))*1000/nominal;
  const fastUs=brs?fastBits*1000/data:0;
  return {bytes,dlc,wireBytes,crc,dynamic,bits:arbBits+fastBits,slowUs,fastUs,us:slowUs+fastUs};
}
export function bus(config){
  const {txCount,rxCount,txBytes,rxBytes,hz}=config;
  integer(hz,1,100000,'周期频率 Hz');
  integer(txCount,0,1024,'每周期命令帧');integer(rxCount,0,1024,'每周期反馈帧');
  check(txCount+rxCount>0,'请至少设置一个命令帧或反馈帧。');
  const tx=frame(config,txBytes),rx=frame(config,rxBytes);
  const used=tx.us*txCount+rx.us*rxCount,period=1e6/hz;
  return {tx,rx,period,used,load:used/period,headroom:period-used,ceiling:1e6/used};
}

export const mjcfExample=`<mujoco model="leg">
  <compiler angle="degree"/>
  <worldbody>
    <body name="shin">
      <joint name="knee" axis="0 1 0" range="-16 132"/>
      <geom type="capsule" fromto="0 0 0 0 0 -.4" size=".02"/>
      <body name="foot" pos="0 0 -.4">
        <joint name="ankle" axis="0 1 0" range="-40 15"/>
        <geom type="box" size=".1 .04 .02"/>
      </body>
    </body>
  </worldbody>
</mujoco>`;

function vector(value,length){
  const nums=(value??'').trim().split(/\s+/).map(number);
  return nums.length===length&&nums.every(Number.isFinite)?nums:null;
}
const all=(node,k)=>Array.from(node.children).filter(n=>n.localName===k);
const one=(node,k)=>all(node,k)[0];
const attr=(node,k)=>node?.getAttribute(k)??null;
const kind=(n,urdf)=>urdf?attr(n,'type'):n.localName==='freejoint'?'free':attr(n,'type')??'hinge';

export function parseModel(xml){
  check(typeof xml==='string'&&xml.length<=2*1024*1024,'请使用不超过 2 MiB 的 XML。');
  check(!/<!\s*(?:DOCTYPE|ENTITY)\b|<\?xml-stylesheet/i.test(xml),'请先移除 DTD、实体声明和外部样式引用。');
  const tree=new DOMParser().parseFromString(xml,'application/xml');
  check(!tree.getElementsByTagName('parsererror').length,'XML 无法解析，请核对闭合标签、引号和编码。');
  return inspectModel(tree.documentElement);
}

// Inspect declarations only. Does not compile MJCF classes, includes or URDF macros.
export function inspectModel(root){
  const urdf=root.localName==='robot',warnings=[],nodes=[];
  check(urdf||root.localName==='mujoco','根标签应为 robot 或 mujoco。');
  const compiler=one(root,'compiler');
  const degrees=!urdf&&(attr(compiler,'angle')??'degree')==='degree';
  const auto=attr(compiler,'autolimits')!=='false';
  const names=new Set(),links=new Set();
  let mass=0;
  if(urdf){
    for(const n of all(root,'link')){
      const name=attr(n,'name');
      if(!name||links.has(name)){
        warnings.push('连杆命名缺失或重复，请核对 link。');
        mass=NaN;
      }
      links.add(name);
      // Omit the total if even one inertial mass is missing or invalid.
      const inertial=one(n,'inertial');
      const m=inertial?number(attr(one(inertial,'mass'),'value')):NaN;
      mass+=m>=0?m:NaN;
    }
    nodes.push(...all(root,'joint'));
  }else{
    if(one(root,'default'))warnings.push('发现 default 继承。这里只检查显式属性，未展开的轴、类型和限位请对照编译结果。');
    if(root.getElementsByTagName('include').length)warnings.push('包含外部文件引用，未展开 include。');
    if(!['degree','radian'].includes(attr(compiler,'angle')??'degree'))warnings.push('compiler 的角度单位无法识别，请明确指定 degree 或 radian。');
    for(const world of all(root,'worldbody')){
      for(const body of world.getElementsByTagName('body')){
        for(const n of body.children)if(['joint','freejoint'].includes(n.localName))nodes.push(n);
      }
    }
  }
  check(nodes.length<=1000,'本页最多检查 1,000 个关节，请分拆模型。');
  if(!nodes.length)warnings.push('未找到关节。请确认模型已展开，且层级正确。');
  const supported=urdf?['fixed','floating','planar','continuous','prismatic','revolute']:['free','hinge','slide','ball'];
  const joints=nodes.map(n=>{
    const name=attr(n,'name')?.trim()||'',type=kind(n,urdf),notes=[];
    if(!name)notes.push(urdf?'缺少名称':'未命名，无法按名称映射');
    else if(names.has(name))notes.push('名称重复');
    names.add(name);
    if(!supported.includes(type))notes.push('缺少类型或类型未知');
    const parent=urdf?attr(one(n,'parent'),'link'):null,child=urdf?attr(one(n,'child'),'link'):null;
    if(urdf){
      if(!parent||!child||!links.has(parent)||!links.has(child)||parent===child)notes.push('父子连杆未声明、缺失或相同');
      if(one(n,'mimic'))notes.push('mimic 从动关节，需核对映射');
    }
    let axis='—',range='—',bounds=null,velocity=null,effort=null;
    if(['revolute','continuous','prismatic','planar','hinge','slide'].includes(type)){
      const axisNode=urdf?one(n,'axis'):n;
      const raw=attr(axisNode,urdf?'xyz':'axis');
      const val=vector(raw??(urdf?'1 0 0':'0 0 1'),3);
      if(urdf&&axisNode&&!raw)notes.push('axis 缺少 xyz');
      axis=(raw??(urdf?'1 0 0':'0 0 1'))+(raw===null?'（默认参考）':'');
      if(!val)notes.push('轴向须为三个有限数');
      else if(Math.hypot(...val)<1e-12)notes.push('轴长度接近零');
      else if(Math.abs(Math.hypot(...val)-1)>1e-4)notes.push('轴非单位向量，核对归一化');
    }
    if(urdf&&['revolute','prismatic','continuous'].includes(type)){
      const limit=one(n,'limit');
      if(type!=='continuous'){
        const a=number(attr(limit,'lower')),b=number(attr(limit,'upper'));
        if(![a,b].every(Number.isFinite))notes.push('未明确给出有限的上下界');
        else bounds=[a,b];
      }else range='连续转动';
      if(type!=='continuous'||limit){
        velocity=number(attr(limit,'velocity'));
        effort=number(attr(limit,'effort'));
        if(!Number.isFinite(velocity)||velocity<=0)notes.push('velocity 缺失或非正');
        if(!Number.isFinite(effort)||effort<=0)notes.push('effort 缺失或非正');
      }
    }
    if(!urdf){
      const raw=attr(n,'range'),limited=attr(n,'limited')??'auto';
      if(!['true','false','auto'].includes(limited))notes.push('limited 取值未知');
      if(type==='free'){
        if(limited==='true'||raw!==null)notes.push('自由关节不适用角度限位');
      }else if(limited==='false'){
        range='关闭';if(raw!==null)notes.push('range 已写但 limited=false');
      }else if(raw!==null){
        if(!auto&&limited==='auto')notes.push('autolimits=false，需指定 limited');
        bounds=vector(raw,2);
        if(!bounds)notes.push('range 须为两个有限数');
        else if(type==='ball'&&bounds[0]!==0)notes.push('球铰首项应为零');
      }else if(limited==='true')notes.push('启用限位但缺少显式 range');
    }
    if(bounds){
      if(bounds[0]>=bounds[1])notes.push('下界须小于上界');
      const linear=type==='prismatic'||type==='slide';
      const scale=degrees&&!linear?Math.PI/180:1;
      bounds=bounds.map(x=>x*scale);
      range=bounds.map(x=>Number(x.toPrecision(5))).join(' … ')+(linear?' m':' rad');
    }
    return {name,type,parent,child,axis,range,bounds,velocity,effort,notes};
  });
  return {format:urdf?'URDF':'MJCF',name:attr(root,urdf?'name':'model'),joints,warnings,
    linkCount:urdf?links.size:null,mass:links.size&&Number.isFinite(mass)?mass:null};
}

// ONNX IR 8, opset 13. Slice(obs, starts=[0], ends=[23], axes=[1]).
// Serialized with ONNX Python helper and checked by onnx.checker, no external data.
const sample64='CAg6nAEKJwoDb2JzCgVzdGFydAoDZW5kCgRheGlzEgdhY3Rpb25zIgVTbGljZRIHaW9fZGVtbyoOCAEQBzoBAEIFc3RhcnQqDAgBEAc6ARdCA2VuZCoNCAEQBzoBAUIEYXhpc1obCgNvYnMSFAoSCAESDgoHEgViYXRjaAoDCPwCYh4KB2FjdGlvbnMSEwoRCAESDQoHEgViYXRjaAoCCBdCBAoAEA0=';
export const sampleOnnx=()=>Uint8Array.from(atob(sample64),ch=>ch.charCodeAt(0));
export const maxOnnxBytes=128*1024*1024;
const types='undefined float32 uint8 int8 uint16 int16 int32 int64 string bool float16 float64 uint32 uint64 complex64 complex128 bfloat16 float8e4m3fn float8e4m3fnuz float8e5m2 float8e5m2fnuz uint4 int4 float4e2m1 float8e8m0 uint2 int2 float6e2m3 float6e3m2'.split(' ');
const decoder=new TextDecoder('utf-8',{fatal:true});
function text(bytes){
  check(bytes instanceof Uint8Array&&bytes.length<=4096,'ONNX 字段名缺失或长度超过 4 KiB。');
  return decoder.decode(bytes);
}

// Bounded wire reader. Each nested message is a zero-copy view. Never visit tensor data or operator bodies.
export function inspectOnnx(bytes){
  check(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=maxOnnxBytes,'请选择非空且不超过 128 MiB 的 ONNX 文件。');
  let budget=600000;
  function* fields(data){
    check(data instanceof Uint8Array,'ONNX 字段编码类型不匹配。');
    let i=0;
    function varint(){
      let n=0,m=1;
      for(let j=0;j<10;j++,m*=128){
        const c=data[i++];
        check(c!==undefined&&(j<9||c<=1),'ONNX 整数字段被截断或溢出。');
        n+=(c&127)*m;
        if(c<128)return n;
      }
      throw Error('ONNX 整数过长。');
    }
    while(i<data.length){
      check(--budget>0,'模型字段数量超出本页检查范围。');
      const key=varint(),wire=key%8,field=Math.floor(key/8);
      check(field>0&&field<=0x1fffffff,'请选取有效的 ONNX protobuf。');
      if(wire===0)yield [field,varint()];
      else{
        check([1,2,5].includes(wire),'不支持该 protobuf 线型。');
        const size=wire===2?varint():wire===1?8:4;
        check(size<=data.length-i,'ONNX 长度越界或文件被截断。');
        const begin=i;i+=size;
        if(wire===2)yield [field,data.subarray(begin,i)];
      }
    }
  }
  function dimension(raw){
    let dim=null;
    for(const [key,value] of fields(raw)){
      if(key===1){integer(value,0,Number.MAX_SAFE_INTEGER,'张量维度');dim=value;}
      if(key===2)dim=text(value)||null;
    }
    return dim;
  }
  function port(raw){
    let name='',dtype='其他类型',shape=null;
    for(const [key,value] of fields(raw)){
      if(key===1)name=text(value);
      if(key!==2)continue;
      for(const [tag,info] of fields(value)){
        if(tag!==1)continue;
        dtype='未知张量类型';
        for(const [part,v] of fields(info)){
          if(part===1){
            integer(v,0,0x7fffffff,'张量类型');
            dtype=types[v]??'type '+v;
          }
          if(part===2){
            shape=[];
            for(const [k,dim] of fields(v))if(k===1){
              check(shape.length<64,'张量的维度数超过 64。');
              shape.push(dimension(dim));
            }
          }
        }
      }
    }
    check(name.length,'ONNX 输入或输出缺少名称。');
    return {name,dtype,shape};
  }
  const inputs=[],outputs=[],initializers=new Set(),opsets=[];
  let ir,graph;
  for(const [key,value] of fields(bytes)){
    if(key===1){integer(value,1,Number.MAX_SAFE_INTEGER,'IR 版本');ir=value;}
    if(key===7){check(!graph,'文件中有多个主图。');graph=value;}
    if(key===8){
      check(opsets.length<128,'模型使用的算子域过多。');
      let domain='',version;
      for(const [k,v] of fields(value)){
        if(k===1)domain=text(v);
        if(k===2){integer(v,1,Number.MAX_SAFE_INTEGER,'opset 版本');version=v;}
      }
      opsets.push([domain||'ai.onnx',version??'?']);
    }
  }
  check(ir&&graph,'找不到 IR 版本或主图。请使用 ONNX 二进制模型。');
  function remember(raw){
    for(const [k,v] of fields(raw))if(k===8){
      check(initializers.size<50000,'初始化器数超出本页检查范围。');
      initializers.add(text(v));
    }
  }
  for(const [key,value] of fields(graph)){
    if(key===5)remember(value);
    if(key===15)for(const [k,v] of fields(value))if(k===1)remember(v);
    if(key===11||key===12){
      check(inputs.length+outputs.length<512,'输入输出合计超过 512 项。');
      (key===11?inputs:outputs).push(port(value));
    }
  }
  check(outputs.length,'主图没有声明输出。');
  for(const ports of [inputs,outputs])check(new Set(ports.map(x=>x.name)).size===ports.length,'模型端口存在重名。');
  for(const p of inputs)p.initialized=initializers.has(p.name);
  return {ir,opsets,inputs,outputs};
}
export function policyCheck(model,inputWidth,outputWidth){
  integer(inputWidth,1,10000000,'期望观测维数');integer(outputWidth,1,10000000,'期望动作维数');
  const ins=model.inputs.filter(p=>!p.initialized),out=model.outputs;
  const notes=[];
  if(ins.length!==1||out.length!==1)return ['主图不满足单观测、单动作接口假设。请分别核对多路输入、隐状态和输出端口。'];
  for(const [port,width] of [[ins[0],inputWidth],[out[0],outputWidth]]){
    const {dtype,shape,name}=port;
    if(dtype!=='float32')notes.push(name+' 并非 float32。');
    if(shape?.length!==2)notes.push(name+' 未声明二维形状。');
    else{
      if(typeof shape[0]==='number'&&shape[0]!==1)notes.push(name+' 的固定批次不为 1。');
      if(typeof shape[1]!=='number')notes.push(name+' 的特征轴为动态或未知，需运行验证。');
      else if(shape[1]!==width)notes.push(name+' 末维为 '+shape[1]+'，期望 '+width+'。');
    }
  }
  return notes;
}

export function samplePpo(spike=true){
  const rows=['step,approx_kl,entropy,value_loss'];
  for(let i=1;i<=75;i++){
    const pulse=spike?Math.exp(-Math.pow((i-49)/3,2)):0;
    const kl=.008+.0018*Math.cos(i*.71)+pulse*.023;
    const entropy=2.4-.012*i+.07*Math.sin(i*.29)-(spike&&i>48 ? .56 : 0);
    const loss=.8*Math.exp(-i/22)+.25+.04*Math.cos(i*.44)+pulse*1.42;
    rows.push([i,...[kl,entropy,loss].map(v=>v.toFixed(5))].join(','));
  }
  return rows.join('\n');
}
export function readPpo(csv){
  check(typeof csv==='string'&&csv.length<=2*1024*1024,'请截取不超过 2 MiB 的 PPO CSV。');
  const [headers,...records]=parseCSV(csv,20001);
  check(headers&&records.length>=2&&records.length<=20000,'请提供表头和 2 至 20,000 行训练样本。');
  const names=headers.map(x=>x.trim().toLowerCase());
  check(!names.includes('')&&new Set(names).size===names.length,'列名不能为空或重复。');
  const aliases=[['step','iteration','update','time/total_timesteps','time/iterations'],['kl','approx_kl','train/approx_kl'],['entropy','train/entropy','train/entropy_loss'],['value_loss','train/value_loss']];
  const ids=aliases.map(group=>{
    const index=names.findIndex(x=>group.includes(x));
    check(index>=0,'缺少列 '+group[0]+'。');
    check(names.filter(x=>group.includes(x)).length===1,'请只保留一列 '+group[0]+'，同义列会混淆。');
    return index;
  });
  const flip=names[ids[2]]==='train/entropy_loss';
  let step=-Infinity;
  const points=records.map((row,i)=>{
    check(row.length===names.length,'第 '+(i+1)+' 条记录的列数与表头不符。');
    const [s,kl,entropy,loss]=ids.map(k=>{
      const value=number(row[k]);
      check(Number.isFinite(value)&&Math.abs(value)<=1e100,'第 '+(i+1)+' 条记录的 '+names[k]+' 为空、非有限或过大。');
      return value;
    });
    check(Number.isSafeInteger(s)&&s>=0&&s>step,'第 '+(i+1)+' 条记录的步数必须为非负且严格递增的整数。');
    step=s;
    return {step,kl,entropy:flip?-entropy:entropy,loss};
  });
  return {points,flip};
}

export function ppoStats(points,target){
  check(Number.isFinite(target)&&target>0&&target<=1e6,'KL 提醒阈值须大于 0 且不超过 1,000,000。');
  const over=points.filter(x=>x.kl>target);
  const peak=points.reduce((a,x)=>x.loss>a.loss?x:a);
  const k=Math.min(10,Math.floor(points.length/2));
  const mean=(xs,key)=>xs.reduce((s,x)=>s+x[key],0)/xs.length;
  const trends=['kl','entropy','loss'].map(key=>{
    const begin=mean(points.slice(0,k),key),end=mean(points.slice(-k),key);
    return {begin,end,delta:end-begin};
  });
  return {count:over.length,first:over[0]?.step,peak,k,trends};
}
