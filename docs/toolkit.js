import {bus,samplePpo,ppoStats} from './toolkit-math.js?v=teach1';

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
function button(label,fn){
  const n=node('button',label,'button');n.type='button';n.onclick=fn;return n;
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
  for(const {cells} of rows){
    const row=node('tr');
    for(const cell of cells){
      const td=node('td');td.append(cell);row.append(td);
    }
    body.append(row);
  }
  tab.append(head,body);
  const wrapper=group('scroll',tab);wrapper.tabIndex=0;wrapper.setAttribute('role','region');
  wrapper.setAttribute('aria-label',headers.join('、'));return wrapper;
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
        over?'按当前设置，通信已用完整个控制周期。试着减小帧数或降低周期频率。':
        upper.load>=1?'按当前设置仍有空闲，但采用保守估计时余量耗尽。':
        '本组报文能在一个周期内发完。其他节点、错误重发和控制器抖动会占用剩余时间。';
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
      return [stats(['总线占用',fmt(100*a.load)+'%'],['总线时间',fmt(a.used)+' µs'],[over?'超出周期':'剩余时间',fmt(Math.abs(a.headroom))+' µs'],['理论频率上限',fmt(a.ceiling,1)+' Hz']),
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
  const bar=group('bar',button('六轴 · CAN FD',()=>preset('brs',6,8)),button('六轴 · 经典 CAN',()=>preset('cc',6,8)),button('聚合 · 双向各一帧',()=>preset('brs',1,64)));
  return group('panel',bar,fields,out);
}

function onnxLab(){
  const axes=numeric(6,1,512),frames=numeric(4,1,128),batch=numeric(1,1,65536);
  const fields=group('controls',field('受控关节数',axes),field('堆叠帧数',frames),field('批量大小',batch));
  const out=group('out');
  function update(){
    render(out,()=>{
      for(const input of [axes,frames,batch]){
        if(!input.value||!input.validity.valid)throw Error(input.getAttribute('aria-label')+'应为 '+input.min+' 到 '+input.max+' 之间的整数。');
      }
      const n=axes.valueAsNumber,h=frames.valueAsNumber,b=batch.valueAsNumber;
      const width=3*n+9,total=width*h;
      const note=[];
      if(total!==108)note.push('输入宽度从 108 变为 '+total+'，示例网络的输入层只接收 108 个数。');
      if(n!==6)note.push('当前需要 '+n+' 个动作，示例网络每次只输出 6 个。');
      const shape=cols=>'['+b+' × '+cols+']';
      return [
        stats(['每帧观测',width+' 维'],['堆叠观测',total+' 维'],['输入形状',shape(total)],['输出形状',shape(n)]),
        node('div','每帧 3 × '+n+' + 9 = '+width+' 维，连续 '+h+' 帧共 '+width+' × '+h+' = '+total+' 维。'),
        report(note.length?note.join(' '):'输入、输出宽度都与示例网络相符。批量大小只改变同时处理的样本数。',note.length>0)
      ];
    });
  }
  function preset(n,h,b){axes.value=n;frames.value=h;batch.value=b;update();}
  for(const input of [axes,frames,batch])input.oninput=update;
  update();
  return group('panel',group('bar',button('初始设置',()=>preset(6,4,1)),button('历史减半',()=>preset(6,2,1)),
    button('批量推理',()=>preset(6,4,32))),fields,out);
}

function svg(tag,attrs){
  const x=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);
  return x;
}
function trace(points,key,title,samples,target){
  const chart=svg('svg',{viewBox:'0 0 600 82',preserveAspectRatio:'none','aria-hidden':'true'});
  const header=group('chart-head',node('strong',title)),readout=node('span');header.append(readout);
  let lo=Infinity,hi=-Infinity;
  for(const p of samples){lo=Math.min(lo,p[key]);hi=Math.max(hi,p[key]);}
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
function ppoLab(){
  const examples=[samplePpo(true),samplePpo(false)];
  const scale=examples.flat();
  const out=group('out'),threshold=numeric(.015,.001,.05,.001);
  let active=0,position=48;
  function switchTo(i){
    active=i;
    presets.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    update();
  }
  const presets=['KL 突升','平稳更新'].map((name,i)=>button(name,()=>switchTo(i)));
  function update(){
    const points=examples[active],target=threshold.valueAsNumber;
    render(out,()=>{
      if(!threshold.value||!threshold.validity.valid)throw Error('阈值范围为 0.001 到 0.05，步长为 0.001。');
      const {count,first,peak}=ppoStats(points,target);
      const charts=[trace(points,'kl','近似 KL',scale,target),trace(points,'entropy','策略熵',scale),
        trace(points,'loss','价值损失',scale)];
      const slider=Object.assign(node('input'),{type:'range',min:0,max:points.length-1,step:1});
      slider.setAttribute('aria-label','查看同一次更新的三个指标');
      const step=node('strong'),detail=node('span');
      function seek(i){
        position=i;
        slider.value=i;
        const p=points[i];
        step.textContent='第 '+p.step+' / '+points.length+' 次更新';
        slider.setAttribute('aria-valuetext',step.textContent);
        detail.textContent=p.kl>target?'KL 超过阈值':'KL 未超过阈值';
        for(const c of charts)c.update(p);
      }
      slider.oninput=()=>seek(slider.valueAsNumber);
      const jump=group('bar',button('价值损失峰值',()=>seek(points.indexOf(peak))),
        button('第 49 次更新',()=>seek(48)));
      if(first!==undefined)jump.prepend(button('首次 KL 超阈值',()=>seek(points.findIndex(p=>p.step===first))));
      seek(position);
      return [stats(['KL 超阈值',count+' 次'],['首次超阈值',first?'第 '+first+' 次':'无'],
          ['价值损失峰值',fmt(peak.loss,4)],['峰值位置','第 '+peak.step+' 次']),
        jump,group('chart-head',step,detail),slider,
        node('small','横轴为更新次数。虚线标出 KL 阈值。切换示例时，滑块位置和各图的纵轴范围保持一致。'),
        ...charts.map(t=>t.box)];
    });
  }
  threshold.oninput=update;
  switchTo(0);
  return group('panel',group('bar',...presets),field('KL 提醒阈值',threshold),out);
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
  meta.append(link('总线负载','#can'),link('ONNX 维数','#onnx'),link('PPO 更新曲线','#ppo'));
  part('can','CAN / CAN FD 总线占用',
    '以六个关节共用一条总线为例。逐轴收发时，每周期每轴各有一帧命令和一帧反馈。比较经典 CAN、CAN FD 和聚合打包的耗时。CAN FD 命令从 8 字节增至 9 字节时，DLC 编码为 9，对应的数据区长度是 12 字节。',canLab,[
      '每帧用时等于标称段位数除以仲裁速率，再加高速段位数除以数据速率。分别乘每周期帧数并求和，除以周期就是占用率。1 Mbit/s 经典 CAN 标准帧发 8 字节，即使没有动态填充也要 111 µs。双向共 12 帧要 1,332 µs，排不进 1 ms。',
      '经典 CAN 的标准帧和扩展帧头各为 19、39 位，含 DLC。再计有效载荷、15 位 CRC 序列、1 位分隔符、9 位尾部和 3 位帧间歇。ISO CAN FD 帧头分别为 22、41 位。到 16 字节使用 CRC17，更长用 CRC21。另计 4 位填充计数与奇偶校验，以及 6 或 7 个固定填充位。DLC 超过 8 后，容量依次是 12、16、20、24、32、48、64 字节。',
      '开启 BRS 时，按相同采样点比例近似，把 BRS 和 CRC 分隔符合计为一个标称位加一个高速位。标称段等效 30 或 49 位，高速段含 ESI、DLC、数据和带固定填充的 CRC 内容。实际切换发生在位内。关闭 BRS 后全帧使用标称速率。',
      '动态填充段从帧头到经典帧的 CRC 序列末或 FD 数据区末。对 n 位按 ⌊(n−1)/4⌋ 估计保守附加量，优先把前缀允许的填充分给慢段。10% 档按段估算，供典型值试算。未计错误帧、重传和其他流量。占用率低于 100% 仍须验证每个 ID 的最坏响应时间。聚合示例需要双端协议支持。'
    ],[['CiA · CAN FD 与 BRS','https://can-cia.org/can-knowledge/can-fd-the-basic-idea'],['Linux · 帧头、CRC 与填充','https://github.com/torvalds/linux/blob/v6.13/include/linux/can/length.h'],['总线时间轴','read.html?course=realtime#lab'],['运行时与反馈超时','read.html?course=real-runtime']]);
  part('onnx','ONNX 输入与输出维数',
    '示例策略每次接收 4 帧观测，为 6 个关节各输出一个目标角。导出到 ONNX 时，输入形状为 [B × 108]，输出形状为 [B × 6]，其中 B 表示可变的批量大小。试试把历史帧数减半，再切换到批量推理。',onnxLab,[
      '本例每帧按顺序拼接关节角、关节速度和上一帧动作，每个关节对应 3 个数。再加入三轴角速度、三轴重力投影和三个运动指令，共多出 9 个数。帧数决定每个样本的宽度，批量大小决定一次送入多少个样本。',
      '维数相同的输入仍可能含义不同。例如，把关节角和关节速度整段调换，输入形状不变，策略却会把速度当成角度。部署时还要核对字段顺序、单位和归一化方式。'
    ],[['ONNX · 张量形状','https://onnx.ai/onnx/concepts.html'],['PyTorch 对照导出结果','read.html?course=export-policy#code']]);
  part('ppo','PPO 更新曲线',
    '两组示例都包含 75 次模拟更新。先在第 49 次更新处切换示例，比较同一步的三个读数，再调高 KL 阈值，观察超阈值的次数如何变化。',ppoLab,[
      '近似 KL 反映更新前后策略分布的差异。阈值只影响提醒，曲线本身保持不变。策略熵描述动作分布的分散程度。价值损失衡量价值预测与训练目标的偏差，大小受回报尺度影响。',
      '在「KL 突升」示例中，KL 和价值损失在同一时段升高，随后逐渐回落，策略熵则保持在较低水平。单看最后一次更新的 KL 会错过这段变化。判断训练效果还要结合任务表现。'
    ],[['PPO · 更新与 KL','https://spinningup.openai.com/en/latest/algorithms/ppo.html'],['策略训练诊断','read.html?course=training-debug#lab'],['手算一次 PPO','read.html?paper=1707.06347']]);
}
