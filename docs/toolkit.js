import {bus,parseModel,mjcfExample,sampleOnnx,inspectOnnx,policyCheck,maxOnnxBytes,samplePpo,readPpo,ppoStats} from './toolkit-math.js?v=b93';
import {jointLabel} from './b93-names.js';

const fmt=(n,d=2)=>Math.abs(n)>=1e6||n!==0&&Math.abs(n)<10**(-d)?n.toExponential(2):Number(n.toFixed(d)).toString();
function node(tag,label,cls){
  const n=document.createElement(tag);
  if(label!==undefined)n.textContent=label;
  if(cls)n.className='tk-'+cls;
  return n;
}
function group(cls,...items){
  const box=node('div',undefined,cls);box.append(...items);return box;
}
function button(label,fn,main=false){
  const n=node('button',label,main?'main':'button');n.type='button';n.onclick=fn;return n;
}
function field(label,input){
  const l=node('label',undefined,'field');
  l.append(node('span',label),input);input.setAttribute('aria-label',label);
  return l;
}
function numeric(n,min,max,step=1){
  return Object.assign(node('input'),{type:'number',value:n,min,max,step});
}
function select(options){
  const n=node('select');
  for(const [value,label] of options)n.append(Object.assign(node('option',label),{value}));
  return n;
}
function stats(...pairs){
  return group('stats',...pairs.map(([k,v])=>group('stat',node('small',k),node('strong',v))));
}
function report(text,bad=false){
  const r=node('div',text,'report');if(bad)r.classList.add('tk-warn');
  r.setAttribute('role','status');return r;
}
function render(dest,fn){
  try{dest.replaceChildren(...fn());}catch(e){dest.replaceChildren(report(e.message,true));}
}
function grid(headers,rows){
  const tab=node('table'),head=node('thead'),tr=node('tr'),body=node('tbody');
  for(const x of headers)tr.append(Object.assign(node('th',x),{scope:'col'}));
  head.append(tr);
  for(const {cells,warn} of rows){
    const row=node('tr');
    if(warn)row.className='tk-flag';
    for(const cell of cells){
      const td=node('td');td.append(cell);row.append(td);
    }
    body.append(row);
  }
  tab.append(head,body);
  const wrapper=group('scroll',tab);wrapper.tabIndex=0;wrapper.setAttribute('role','region');
  wrapper.setAttribute('aria-label',headers.join('、'));return wrapper;
}
function picker(label,accept,limit,out,ready,invalidate=()=>{}){
  const input=Object.assign(node('input'),{type:'file',accept,hidden:true});
  const open=button(label,()=>input.click());
  let ticket=0;
  input.onchange=async()=>{
    const file=input.files?.[0];
    input.value='';
    if(!file)return;
    const active=++ticket;invalidate();
    try{
      if(!file.size||file.size>limit)throw Error('请选择非空且不超过 '+limit/1048576+' MiB 的文件。');
      out.replaceChildren(report('正在本地读取…'));
      const bytes=new Uint8Array(await file.arrayBuffer());
      if(active===ticket)ready(bytes,file.name);
    }catch(e){if(active===ticket)out.replaceChildren(report(e.message,true));}
  };
  return {control:group('file',input,open),cancel:()=>ticket++};
}
function editor(title,demoA,demoB,accept,out,run,{invalidate=()=>{},fold}={}){
  const box=node('textarea');
  box.rows=7;box.spellcheck=false;box.setAttribute('aria-label',title);
  let ticket=0,original=null;
  const reset=()=>{ticket++;invalidate();};
  const inspect=()=>run(box.value,original===box.value);
  function load(text,builtin=false){
    box.value=text;box.scrollTop=box.scrollLeft=0;
    original=builtin?box.value:null;
    inspect();
  }
  const pick=picker('选本地文件',accept,2*1024*1024,out,bytes=>load(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),reset);
  function cancel(){pick.cancel();reset();}
  async function preset([label,source]){
    cancel();
    if(typeof source==='string'){load(source);return;}
    // A late response must never replace a local file, edits, or a different preset.
    const active=ticket;
    out.replaceChildren(report('正在'+label+'…'));
    try{
      const text=await source();
      if(active===ticket)load(text,true);
    }catch{
      if(active===ticket)out.replaceChildren(report(label+'失败。可重试、选择本地文件或粘贴 XML。',true));
    }
  }
  box.oninput=()=>{cancel();out.replaceChildren(report('内容已修改，请重新检查。'));};
  const launch=button('检查当前内容',()=>{cancel();inspect();},true);
  const a=button(demoA[0],()=>preset(demoA),!!fold),b=button(demoB[0],()=>preset(demoB));
  const hint=node('small','可粘贴或选择 UTF-8 文本，最大 2 MiB。文件仅在本机解析。');
  preset(demoA);
  if(!fold)return group('editor',group('bar',launch,pick.control,a,b),box,hint);
  const details=node('details',undefined,'source');
  details.append(node('summary',fold),group('editor',box,group('bar',launch,hint)));
  return group('editor',group('bar',a,pick.control,b),details);
}

function canLab(){
  const entries=[
    ['mode','数据帧格式',select([['brs','CAN FD + BRS'],['fd','CAN FD 同速'],['cc','经典 CAN']])],
    ['idBits','标识符',select([[11,'11 位标准'],[29,'29 位扩展']])],
    ['nominal','仲裁速率 · kbit/s',numeric(1000,1,1000)],
    ['data','数据速率 · kbit/s',numeric(5000,1,20000)],
    ['txCount','命令帧 / 周期',numeric(6,0,1024)],
    ['txBytes','每帧命令 · 字节',numeric(8,0,64)],
    ['rxCount','反馈帧 / 周期',numeric(6,0,1024)],
    ['rxBytes','每帧反馈 · 字节',numeric(8,0,64)],
    ['hz','周期频率 · Hz',numeric(1000,1,100000)],
    ['stuff','动态填充',select([['max','保守估计'],['typical','假设 10%'],['min','不计动态填充']])]
  ];
  const inputs=Object.fromEntries(entries.map(([k,,n])=>[k,n]));
  const fields=group('controls',...entries.map(([,label,input])=>field(label,input)));
  const out=group('out');
  function update(){
    inputs.data.disabled=inputs.mode.value!=='brs';
    inputs.rxBytes.max=inputs.txBytes.max=inputs.mode.value==='cc'?8:64;
    const c=Object.fromEntries(entries.map(([k,,n])=>[k,['mode','stuff'].includes(k)?n.value:n.value===''?NaN:Number(n.value)]));
    render(out,()=>{
      const a=bus(c),lower=bus({...c,stuff:'min'}),upper=bus({...c,stuff:'max'});
      const over=a.load>=1;
      const verdict=lower.load>1?'即使忽略动态填充也会超时。请减少每周期帧数、拆分总线或延长周期。':
        over?'本档填充下已没有空闲时间。对照低填充和保守估计，检查最坏报文及排队。':
        upper.load>=1?'本档有余量，但保守估计已无空闲。建议核对实际 ID 和载荷的位流。':
        '本组参数下仍有线时余量。请另计其他节点、错误重发和控制器抖动。';
      const meter=group('meter'),parts=group('parts'),legend=group('legend'),end=Math.max(a.period,a.used);
      for(const [label,time,color] of [['命令',a.tx.us*c.txCount,'tx'],['反馈',a.rx.us*c.rxCount,'rx'],['空闲',Math.max(0,a.headroom),'idle']]){
        const piece=node('span',undefined,color);piece.style.width=time*100/end+'%';parts.append(piece);
        const key=node('span',label+' '+fmt(time)+' µs',color+'-label');legend.append(key);
      }
      const mark=node('i',undefined,'deadline');mark.style.left=a.period*100/end+'%';parts.append(mark);
      meter.append(node('small','单周期占用 · 竖线为 '+fmt(a.period)+' µs 截止点'),parts,legend);
      const data=[['命令',a.tx],['反馈',a.rx]].map(([k,v])=>({cells:[
        k,v.bytes+' → '+v.wireBytes+' B',v.dlc,'CRC'+v.crc,v.dynamic,fmt(v.slowUs),fmt(v.fastUs),fmt(v.us)
      ]}));
      return [stats(['总线占用',fmt(100*a.load)+'%'],['总线时间',fmt(a.used)+' µs'],[over?'超出周期':'剩余时间',fmt(Math.abs(a.headroom))+' µs'],['线时频率上限',fmt(a.ceiling,1)+' Hz']),
        meter,report(verdict+' 不计动态填充到保守估计为 '+fmt(100*lower.load,1)+'% – '+fmt(100*upper.load,1)+'%。',over||upper.load>=1),
        grid(['单帧','有效 → 在线','DLC','校验','动态填充位','标称段 µs','高速段 µs','合计 µs'],data)];
    });
  }
  function preset(mode,n,bytes){
    const values={mode,idBits:11,nominal:1000,data:5000,txCount:n,rxCount:n,txBytes:bytes,rxBytes:bytes,hz:1000,stuff:'max'};
    for(const [key,v] of Object.entries(values))inputs[key].value=v;
    update();
  }
  for(const input of Object.values(inputs))input.oninput=update;
  update();
  const bar=group('bar',button('六轴 · CAN FD',()=>preset('brs',6,8),true),button('六轴 · 经典 CAN',()=>preset('cc',6,8)),button('聚合 · 双向各一帧',()=>preset('brs',1,64)));
  return group('panel',bar,fields,out);
}

const b93File='./model/xuandun_b93.urdf';
async function readB93(){
  const response=await fetch(b93File,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('无法载入实验机模型');
  return response.text();
}
function jointRow(x,builtin,urdf){
  const label=builtin?Object.assign(node('a',jointLabel(x.name)),{
    href:'./xuandun.html?joint='+encodeURIComponent(x.name),title:'在三维模型中查看'+jointLabel(x.name)
  }):node('strong',x.name||'未命名');
  const info=group('joint',group('bar',label,node('small',x.type||'未指定类型')));
  if(builtin)info.append(node('span',x.name));
  if(urdf)info.append(node('small',(x.parent||'父连杆未指定')+' → '+(x.child||'子连杆未指定')));
  if(x.notes.length)info.append(node('strong',x.notes.join('。'),'issue'));

  const position=group('joint');
  if(x.bounds&&x.type!=='prismatic'&&x.type!=='slide'){
    const degrees=x.bounds.map(v=>fmt(v*180/Math.PI,2)+'°');
    position.append(node('strong',degrees.join(' … ')),node('span',x.range));
  }else position.append(node('strong',x.range));
  if(x.axis!=='—'){
    const axis=builtin?x.axis.trim().split(/\s+/).map(n=>fmt(Number(n),4)).join(' '):x.axis;
    position.append(Object.assign(node('small','轴 '+axis),{title:x.axis}));
  }
  const cells=[info,position];
  if(urdf){
    const linear=x.type==='prismatic';
    const value=(v,unit)=>Number.isFinite(v)?fmt(v,3)+' '+unit:'—';
    cells.push(group('joint',node('span',value(x.velocity,linear?'m/s':'rad/s')),
      node('span',value(x.effort,linear?'N':'N·m'))));
  }
  return {cells,warn:x.notes.length>0};
}
function modelLab(){
  const out=group('out');
  const run=(source,builtin)=>render(out,()=>{
    const {joints,warnings,format,name,linkCount,mass}=parseModel(source);
    const urdf=format==='URDF';
    if(builtin&&(!urdf||name!=='xuandun_b93'||joints.length!==31))throw Error('实验机 B93 模型文件不完整，请重新载入。');
    const title=group('model-title',node('strong',(builtin?'实验机 B93':name||'未命名模型')+' · '+format));
    if(builtin)title.append(group('bar',
      Object.assign(node('a','三维查看'),{href:'./xuandun.html'}),
      Object.assign(node('a','下载 URDF'),{href:b93File,download:''}),
      Object.assign(node('a','下载含网格 ZIP'),{href:'./model/xuandun_b93.zip',download:''})));

    const trouble=joints.filter(x=>x.notes.length),rows=group('rows');
    const only=Object.assign(node('input'),{type:'checkbox',disabled:!trouble.length});
    const filter=field('只看待核对项（'+trouble.length+'）',only);filter.classList.add('tk-filter');
    const search=Object.assign(node('input'),{type:'search',placeholder:builtin?'搜索左膝、ankle 或连杆名':urdf?'搜索关节或连杆':'搜索关节'});
    search.setAttribute('aria-label',urdf?'搜索关节或连杆':'搜索关节');
    const count=node('small');count.setAttribute('role','status');
    const headers=urdf?['关节及父子连杆','位置区间及局部轴','速度及力矩 / 力']:['关节及类型','位置区间及局部轴'];
    function list(){
      const q=search.value.trim().toLowerCase();
      const shown=(only.checked?trouble:joints).filter(x=>[x.name,x.parent,x.child,builtin?jointLabel(x.name):'']
        .some(value=>value?.toLowerCase().includes(q)));
      count.textContent=shown.length+' / '+joints.length;
      if(!shown.length){rows.replaceChildren(node('small','没有符合条件的关节。'));return;}
      rows.replaceChildren(grid(headers,shown.map(x=>jointRow(x,builtin,urdf))));
    }
    only.onchange=search.oninput=list;list();
    const summary=stats(['声明关节',joints.length],['显式区间',joints.filter(x=>x.bounds).length],
      urdf?['连杆',linkCount]:['待核对关节',trouble.length],
      urdf?['质量合计',mass===null?'未完整声明':fmt(mass,3)+' kg']:['模型提示',warnings.length]);
    const message=warnings.slice();
    if(trouble.length)message.push('已标出 '+trouble.length+' 个待核对关节。');
    else if(!warnings.length)message.push('关节声明检查未发现明显矛盾。');
    if(name==='xuandun_b93')message.push('实验机的限位、速度和力矩是仿真参数，实机需另行标定。');
    return [title,summary,report(message.join(' '),warnings.length>0||trouble.length>0),
      group('joint-filter',search,filter,count),rows];
  });
  const area=editor('URDF 或 MJCF 文本',['载入实验机 B93',readB93],['MJCF 示例',mjcfExample],
    '.urdf,.xml,.mjcf',out,run,{fold:'编辑或粘贴 XML'});
  return group('panel',area,out);
}

function onnxLab(){
  const out=group('out'),obs=numeric(380,1,10000000),act=numeric(23,1,10000000);
  let model,source;
  function show(){
    if(!model)return;
    render(out,()=>{
      const notes=policyCheck(model,obs.valueAsNumber,act.valueAsNumber);
      const rows=[];
      for(const [kind,set] of [['输入',model.inputs],['输出',model.outputs]]){
        for(const port of set)rows.push({cells:[port.initialized?'输入 · 有初值':kind,port.name,port.dtype,
          port.shape===null?'未声明 / 非张量':port.shape.length?'['+port.shape.map(n=>n??'?').join(' × ')+']':'标量 []']});
      }
      return [node('strong',source),stats(['IR',model.ir],['opset',model.opsets.map(x=>x.join(' · ')).join(' / ')||'未声明'],
        ['输入声明',model.inputs.length],['输出声明',model.outputs.length]),
        grid(['端口','名称','元素类型','形状'],rows),report(notes.length?notes.join(' '):'端口符合所选的二维 float32 宽度假设。动态批次仍需实跑，元数据无法验证观测的排列和实际数值。',notes.length>0)];
    });
  }
  function read(bytes,name){
    model=null;
    model=inspectOnnx(bytes);source=name;show();
  }
  const pick=picker('选择 .onnx 文件','.onnx',maxOnnxBytes,out,(bytes,name)=>read(bytes,'本地文件 · '+name),()=>{model=null;});
  function preset(i,o){obs.value=i;act.value=o;show();}
  function sample(){pick.cancel();read(sampleOnnx(),'内置示例 · Slice 取前 23 列');}
  obs.oninput=show;act.oninput=show;sample();
  return group('panel',group('bar',pick.control,button('载入内置示例',sample),button('预期 380 → 23',()=>preset(380,23)),button('预期 768 → 29',()=>preset(768,29))),
    group('pair',field('观测末维',obs),field('动作末维',act)),node('small','支持 ONNX 二进制文件，最大 128 MiB。调整预期维数不会改变所选模型。'),out);
}

function svg(tag,attrs){
  const x=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);
  return x;
}
function trace(points,key,title,target){
  const chart=svg('svg',{viewBox:'0 0 600 82',preserveAspectRatio:'none','aria-hidden':'true'});
  const header=group('chart-head',node('strong',title)),readout=node('span');header.append(readout);
  let lo=Infinity,hi=-Infinity;
  for(const p of points){lo=Math.min(lo,p[key]);hi=Math.max(hi,p[key]);}
  if(target!==undefined){lo=Math.min(lo,target,0);hi=Math.max(hi,target);}
  const scale=hi-lo||1;
  const x=p=>4+592*(p.step-points[0].step)/(points.at(-1).step-points[0].step);
  const y=v=>hi===lo?41:74-66*(v-lo)/scale;
  for(const level of [8,41,74])chart.append(svg('line',{x1:0,x2:600,y1:level,y2:level,stroke:'var(--tk-border)'}));
  if(target!==undefined)chart.append(svg('line',{x1:0,x2:600,y1:y(target),y2:y(target),stroke:'var(--tk-alert)','stroke-dasharray':'5 4','stroke-width':1.8}));
  const path=points.map(p=>x(p).toFixed(2)+','+y(p[key]).toFixed(2)).join(' ');
  chart.append(svg('polyline',{points:path,fill:'none',stroke:'var(--tk-'+key+')','stroke-width':2,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke'}));
  const cursor=svg('line',{y1:0,y2:82,stroke:'var(--tk-ink)','stroke-width':1.4});
  const dot=svg('ellipse',{rx:4,ry:3.6,fill:'var(--tk-ink)'});
  chart.append(cursor,dot);
  const axis=group('axis',node('small',fmt(hi,4)),node('small',fmt(lo,4)));
  const box=group('chart',header,group('plot',axis,chart));
  return {box,update:p=>{
    cursor.setAttribute('x1',x(p));cursor.setAttribute('x2',x(p));
    dot.setAttribute('cx',x(p));dot.setAttribute('cy',y(p[key]));
    readout.textContent=fmt(p[key],5);
  }};
}
function ppoDisplay({points,flip},target){
  const {count,first,peak,k,trends}=ppoStats(points,target);
  const names=['KL','策略熵','价值损失'],fields=['kl','entropy','loss'];
  const traces=fields.map((key,i)=>trace(points,key,names[i],i===0?target:undefined));
  const slider=Object.assign(node('input'),{type:'range',min:0,max:points.length-1,step:1});
  slider.setAttribute('aria-label','同步查看训练记录');
  const step=node('strong'),detail=node('span');
  const seek=i=>{
    slider.value=i;
    const p=points[i];step.textContent='步数 '+p.step;
    detail.textContent='第 '+(i+1)+' / '+points.length+' 条'+(p.kl>target?' · KL 超阈值':'');
    for(const t of traces)t.update(p);
  };
  slider.oninput=()=>seek(slider.valueAsNumber);
  const jump=group('bar',button('价值损失峰值',()=>seek(points.indexOf(peak))),button('最后一条',()=>seek(points.length-1)));
  if(first!==undefined)jump.prepend(button('首次 KL 超阈值',()=>seek(points.findIndex(p=>p.step===first)),true));
  seek(first===undefined?points.length-1:points.findIndex(p=>p.step===first));
  const summary=stats(['记录数',points.length],['KL 超阈值',count+' 条'],['首次超阈值',first??'—'],['价值损失峰值',fmt(peak.loss,4)]);
  const text=(flip?'已按 SB3 的符号约定对 train/entropy_loss 取反。':'')+
    (count?'先在 KL 超阈值的时段核对学习率、更新轮数和动作分布。':'没有记录超过所选 KL 阈值。')+
    (trends[1].delta<0?'末段平均熵下降，结合回报和动作标准差判断探索是否过早收缩。':'')+
    (trends[2].delta>0?'末段价值损失更高，请核对回报尺度、终止与截断处理。':'');
  return [summary,report(text,count>0),jump,group('chart-head',step,detail),slider,
    node('small','横轴为步数 '+points[0].step+' – '+points.at(-1).step+'，三图纵轴独立。虚线是 KL 提醒阈值，滑块按记录移动。'),
    ...traces.map(t=>t.box),
    grid(['指标','前 '+k+' 条均值','末 '+k+' 条均值','均值变化'],trends.map(({begin,end,delta},i)=>({cells:[names[i],fmt(begin,5),fmt(end,5),fmt(delta,5)]})))];
}
function ppoLab(){
  const out=group('out'),threshold=numeric(.015,.000001,1e6,'any');
  let parsed=null;
  function run(s){parsed=null;render(out,()=>{parsed=readPpo(s);return ppoDisplay(parsed,threshold.valueAsNumber);});}
  const entry=editor('训练指标 CSV',['KL 突升',samplePpo()],['平稳更新',samplePpo(false)],'.csv,text/csv',out,run,{invalidate:()=>{parsed=null;}});
  threshold.onchange=()=>{if(parsed)render(out,()=>ppoDisplay(parsed,threshold.valueAsNumber));};
  return group('panel',field('KL 提醒阈值',threshold),entry,out);
}
export function renderToolkit({section,link,el,meta}){
  const part=(id,title,intro,lab,body,references)=>{
    const area=section(id,title);
    area.classList.add('tk-section');
    area.append(el('p',intro),lab(),...body.map(text=>el('p',text)));
    const refs=el('div',undefined,'related-cards');
    for(const [label,url] of references)refs.append(link(label,url));
    area.append(refs);
  };
  meta.append(link('总线负载','#can'),link('检查机器人模型','#model'),link('读取策略接口','#onnx'),link('训练曲线','#ppo'));
  part('can','六轴总线的 1 ms 通信预算',
    '每条腿有六个电机，逐轴收发时，每周期每轴各有一帧命令和一帧反馈。比较经典 CAN、CAN FD 和聚合打包的耗时。CAN FD 命令从 8 字节增至 9 字节时，DLC 编码为 9，对应的数据区长度是 12 字节。',canLab,[
      '每帧用时等于标称段位数除以仲裁速率，再加高速段位数除以数据速率。分别乘每周期帧数并求和，除以周期就是占用率。1 Mbit/s 经典 CAN 标准帧发 8 字节，即使没有动态填充也要 111 µs。双向共 12 帧要 1,332 µs，排不进 1 ms。',
      '经典 CAN 的标准帧和扩展帧头各为 19、39 位，含 DLC。再计有效载荷、15 位 CRC 序列、1 位分隔符、9 位尾部和 3 位帧间歇。ISO CAN FD 帧头分别为 22、41 位。到 16 字节使用 CRC17，更长用 CRC21。另计 4 位填充计数与奇偶校验，以及 6 或 7 个固定填充位。DLC 超过 8 后，容量依次是 12、16、20、24、32、48、64 字节。',
      '开启 BRS 时，按相同采样点比例近似，把 BRS 和 CRC 分隔符合计为一个标称位加一个高速位。标称段等效 30 或 49 位，高速段含 ESI、DLC、数据和带固定填充的 CRC 内容。实际切换发生在位内。关闭 BRS 后全帧使用标称速率。',
      '动态填充段从帧头到经典帧的 CRC 序列末或 FD 数据区末。对 n 位按 ⌊(n−1)/4⌋ 估计保守附加量，优先把前缀允许的填充分给慢段。10% 档按段估算，供典型值试算。未计错误帧、重传和其他流量。占用率低于 100% 仍须验证每个 ID 的最坏响应时间。聚合示例需要双端协议支持。'
    ],[['CiA · CAN FD 与 BRS','https://can-cia.org/can-knowledge/can-fd-the-basic-idea'],['Linux · 帧头、CRC 与填充','https://github.com/torvalds/linux/blob/v6.13/include/linux/can/length.h'],['总线时间轴','read.html?course=realtime#lab'],['运行时与反馈超时','read.html?course=real-runtime']]);
  part('model','检查实验机 B93 的 31 个关节',
    '搜索「膝」对照左右膝的局部轴，点关节名在三维模型中查看。也可以载入自己的 URDF 或 MJCF，编辑 XML 后点「检查当前内容」。',modelLab,[
      '检查关节重名、局部轴、位置上下界和 URDF 的父子连杆引用。表中标出的非单位向量、非正速度和力矩等项目需要工程复核，有些解析器会补默认值。URDF 的 continuous 没有硬位置区间。MJCF 的 limited、autolimits 和 compiler angle 会影响范围含义。若 compiler 未指定角度单位，MJCF 按度读取。横移关节仍以米显示。',
      '这里只读取显式 XML，不访问网格或其他路径，不展开 Xacro、include、类继承或复制结构。默认轴只供未继承时参考。表的顺序来自文件声明，不代表策略、仿真或总线顺序。声明数包括固定、从动或自由关节，不能直接作为动作维数。连杆树、惯量、碰撞、传动和闭环还要在对应解析器中编译验证。'
    ],[['URDF · 关节解析源码','https://github.com/ros/urdfdom/blob/master/urdf_parser/src/joint.cpp'],['MuJoCo · 关节定义','https://mujoco.readthedocs.io/en/stable/XMLreference.html#body-joint'],['检查并联工作空间','read.html?course=parallel-ankle#mechanism']]);
  part('onnx','核对 ONNX 主图的输入与动作维数',
    '内置算例是一个合法的 Slice 小模型，从每行 380 个数中截取前 23 个。点「预期 768 → 29」，观察两处不匹配。换成本地模型后，再按自己训练时的定义填写预期维数。',onnxLab,[
      'batch 等名称表示符号维度，问号表示未声明具体大小。输入中与初始化器同名的条目另行标记，单观测检查不把它们计作必填输入。这里按批次 1、单个二维 float32 观测和单个二维动作进行初筛。多输入模型或带记忆的策略需按真实端口逐项核对。',
      '仅在页面内读取 protobuf 的版本和主图端口，跳过算子内容与权重，不加载外部数据，不执行推理。没有声明形状时不会推测。离线部署前还应检查 ONNX 合法性、算子支持和外部权重完整性，再对相同有限输入逐帧比较动作及解码后的目标角。'
    ],[['ONNX · protobuf 定义','https://github.com/onnx/onnx/blob/main/onnx/onnx.proto'],['ONNX · 模型检查器','https://onnx.ai/onnx/api/checker.html'],['PyTorch 对照导出结果','read.html?course=export-policy#code']]);
  part('ppo','PPO 日志中的 KL、策略熵与价值损失',
    '在合成日志中分别定位「首次 KL 超阈值」和「价值损失峰值」，比较两者对应的训练步。调整阈值或拖动滑块，对照策略与价值网络的变化。',ppoLab,[
      'CSV 需要四列 step、approx_kl、entropy、value_loss。步数须严格递增，不能把多次从零开始的训练直接拼起来。也支持 iteration、update 或 time/total_timesteps，以及 kl、train/approx_kl、train/entropy、train/value_loss。SB3 的 train/entropy_loss 按负熵还原，同义列请只留一个。第一个样本若为空，请先确认记录周期并处理缺测。',
      '动作分布的近似 KL 用来观察新旧策略差异。阈值由你设定，0.015 只是示例。超过阈值时对照更新次数、学习率和每批样本的概率比。训练日志可能只保存均值，无法还原一个批次里的极端值。连续分布的微分熵可以为负。价值损失随回报归一化和实现变化，不能跨任务直接比较。首末段取不重叠的各至多十条记录，曲线中间的尖峰仍要单独检查。'
    ],[['PPO · 更新与 KL','https://spinningup.openai.com/en/latest/algorithms/ppo.html'],['SB3 · 训练日志字段与符号','https://github.com/DLR-RM/stable-baselines3/blob/master/stable_baselines3/ppo/ppo.py'],['策略训练诊断','read.html?course=training-debug#lab'],['手算一次 PPO','read.html?paper=1707.06347']]);
}
