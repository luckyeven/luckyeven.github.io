import {compare,readLog,exampleLogs,gaitFields,jointFields,maxBytes,logAxis} from './diagnose-math.js?v=7';
import {table} from './gait.js?v=edit1';
import {bindB93} from './b93-lesson.js';

const create=(type,text,cls)=>{
  const e=document.createElement(type);
  if(cls)e.className=cls;
  if(text!==undefined)e.textContent=text;
  return e;
};
const box=cls=>create('div',undefined,cls);
const p=text=>create('p',text);
const h=text=>create('h3',text);
const button=(text,fn,cls='')=>{
  const b=create('button',text,cls);
  b.type='button';b.onclick=fn;return b;
};
const show=(v,k=4)=>v===null?'—':(Math.abs(v)>=1e5||v!==0&&Math.abs(v)<1e-6)?v.toExponential(3):String(+v.toFixed(k));
const svg=(tag,attrs,text)=>{
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));
  if(text!==undefined)e.textContent=text;
  return e;
};
function offerCSV(text,filename){
  const a=create('a'),url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
  a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function pathData(rows,j,X,Y,step){
  // Preserve both extrema in each bucket. Break the trace at unmatched or skipped records.
  const stride=Math.ceil(rows.length/450),line=[];
  let k=0,connected=false;
  while(k<rows.length){
    let min=k,max=k,end=k+1;
    while(end<Math.min(k+stride,rows.length)&&!rows[end].gap){
      if(rows[end][j]<rows[min][j])min=end;
      if(rows[end][j]>rows[max][j])max=end;
      end++;
    }
    for(const i of new Set([k,Math.min(min,max),Math.max(min,max),end-1])){
      const x=X(rows[i][0]).toFixed(2),y=Y(rows[i][j]).toFixed(2);
      line.push(!connected||rows[i].gap?'M'+x+','+y+'h.1':step?'H'+x+'V'+y:'L'+x+','+y);
      connected=true;
    }
    k=end;
  }
  return line.join('');
}

// plot rows are [time, signal A, signal B, optional command]; position is always an original sample.
function player(root,label,onFrame){
  const graph=svg('svg',{viewBox:'0 0 600 220',role:'img',class:'dg-plot','aria-label':label});
  const bar=box('dg-bar'),cursor=svg('g',{}),stats=box('dg-stats'),note=box('dg-note');
  const range=create('input',undefined,'dg-scrub');
  range.type='range';range.min=0;range.step=1;range.setAttribute('aria-label',label+' · 定位帧');
  let positions=[],rows=[],columns=[],index=0,info=()=>'',timer=null,X,Y;
  const play=button('播放对照',()=>{
    if(timer!==null){stop();return;}
    if(index>=.9*(rows.length-1))seek(0);
    const from=rows[index][0],end=rows.at(-1)[0];
    const start=performance.now(),duration=8000*(end-from)/(end-rows[0][0]);
    play.textContent='暂停';
    function draw(now){
      const t=Math.min(1,Math.max(0,(now-start)/Math.max(1,duration)));
      const target=from+(end-from)*t;
      let k=index;
      while(k<rows.length-1&&rows[k+1][0]<=target)k++;
      if(k!==index)seek(k);
      if(t===1){seek(rows.length-1);stop();}
      else timer=requestAnimationFrame(draw);
    }
    timer=requestAnimationFrame(draw);
  },'dg-primary');
  const stop=()=>{if(timer!==null)cancelAnimationFrame(timer);timer=null;play.textContent='播放对照';};
  function seek(i){
    index=Math.max(0,Math.min(rows.length-1,i));
    const row=rows[index],x=X(row[0]);
    range.value=String(index);
    cursor.replaceChildren(svg('path',{d:'M'+x+',15V186',class:'dg-guide'}));
    columns.forEach(([title],j)=>{
      positions[j].textContent=show(row[j],6);
      if(j)cursor.append(svg('circle',{cx:x,cy:Y(row[j]),r:j===3?3:4,class:'dg-dot dg-s'+j}));
    });
    note.textContent=info(index);
    onFrame?.(row,index);
    range.setAttribute('aria-valuetext',show(row[0],6)+' '+columns[0][0]);
    back.disabled=index===0;next.disabled=index===rows.length-1;
  }
  const go=i=>{stop();seek(i);};
  const back=button('上一帧',()=>go(index-1)),next=button('下一帧',()=>go(index+1));
  range.oninput=()=>go(range.valueAsNumber);
  bar.append(play,back,next);
  root.append(bar,stats,graph,range,note);
  function reset(data,legend,annotation,start=0,step=false){
    stop();rows=data;columns=legend;info=annotation;
    range.max=String(rows.length-1);
    play.disabled=rows.length===1;
    positions=[];
    stats.replaceChildren(...columns.map(([title,unit],j)=>{
      const item=box('dg-s'+j),val=create('b');
      positions.push(val);item.append(create('span',title),val,create('small',unit));return item;
    }));
    const left=rows[0][0],right=rows.at(-1)[0];
    let min=Infinity,max=-Infinity;
    for(const row of rows)for(let j=1;j<legend.length;j++){
      min=Math.min(min,row[j]);max=Math.max(max,row[j]);
    }
    if(min===max){min-=.1;max+=.1;}
    const width=max-min;
    X=x=>right===left?327:76+(x-left)/(right-left)*504;
    Y=y=>178-(y-min)/width*154;
    graph.replaceChildren();
    const text=(x,y,value,anchor='middle')=>svg('text',{x,y,'text-anchor':anchor},value);
    for(let i=0;i<=4;i++){
      const x=left+(right-left)*i/4,y=min+width*i/4;
      graph.append(svg('path',{d:'M76,'+Y(y)+'H580',class:'dg-grid'}),text(69,Y(y)+5,show(y,4),'end'));
      if(i<4&&(right!==left||i===0))graph.append(text(X(x),207,show(x,4)));
    }
    graph.append(text(590,207,legend[0][1],'end'),text(76,14,legend[1][1],'start'));
    if(min<0&&max>0)graph.append(svg('path',{d:'M76,'+Y(0)+'H580',class:'dg-guide'}));
    for(let j=legend.length-1;j>0;j--)graph.append(svg('path',{class:'dg-line dg-s'+j,d:pathData(rows,j,X,Y,step)}));
    graph.append(cursor);
    seek(start);
  }
  return {reset,go,stop,bar};
}
function choices(host,names,onChange){
  const bar=box('dg-bar');
  const buttons=names.map((name,i)=>button(name,()=>{select(i);onChange(i);}));
  function select(i){
    buttons.forEach((b,k)=>{
      b.classList.toggle('dg-primary',k===i);
      b.setAttribute('aria-pressed',String(k===i));
    });
  }
  bar.append(...buttons);host.append(bar);select(0);
  return bar;
}

function field(parent,text,type,value){
  const label=create('label'),node=create('input');
  node.type=type;node.setAttribute('aria-label',text);
  if(type==='number'){node.step='any';node.value=String(value);}
  else node.accept='.csv,text/csv';
  label.append(create('span',text),node);parent.append(label);return node;
}
function help(root){
  const det=create('details',undefined,'dg-details');
  det.append(create('summary','CSV 模板、单位和计算方法'),
    p('UTF-8 逗号分隔，可用双引号。每份文件最多 12 MiB、60,000 条记录、128 列、64 种工况。列序可换，忽略额外列。每次仅比较一种信号。下载内置样本可以直接改数。'),
    h('行走速度 · 两份文件都用同一速度轴'),
    create('code',gaitFields.join(',')),
    p('cmd_mps 与 v_mps 是同一坐标系、同一轴的指令速度和实测速度分量，单位 m/s，可带符号。contact 是指定脚的接触标志，foot_mps 是该脚相对地面的切向速率大小。请先在同一足端参考点和同一接触判据下计算。'),
    h('单关节 · 两份文件使用同一个 axis'),
    create('code',jointFields.join(',')),
    p('q_des_rad 和 q_rad 是目标角与实测角，单位 rad。预先统一轴名、零位、正方向和角度展开方式，连续轴跨圈跳变会被计入误差。可直接读入虚拟机器人实验中同一轴的两次导出，q_des_rad 是延迟前的目标。'),
    h('两个模板共用的列'),
    p('t_s 为单调递增秒数。phase 是工况名。contact、saturated 分别取 0 或 1，后者表示本帧执行器饱和。delay_ms 为按同一口径记录的非负延迟，不从曲线反推。seq 是每采集一帧加一的非负整数。复位或计数器回绕时先分段。'),
    h('只在可信的配对上算误差'),
    p('用共同的触发事件计算时钟偏移，将 B 的时间戳换算到 A 的时基。时钟有漂移时分段校正，保留实际驱动延迟。初始匹配容差可取较短采样周期的一半以下。'),
    p('沿时间向前，在容差内最近配对，距离相同时取较早一帧，帧不复用。随后排除工况名不相同或命令差值绝对值超过命令容差的帧。首次分叉取剩余帧中 |B 反馈 − A 反馈| 首次严格大于差异阈值的时刻。它只提供排查线索，不能充当实机验收标准。'),
    p('每侧 RMSE 以各自指令为参考。脚滑列取该侧支撑帧切向速率的算术平均，无支撑帧显示横杠。饱和率按帧计。延迟升序后取第 ⌈pN⌉ 个值。每帧等权，采样不均或只对齐少量帧时不应据此推断整段表现。'));
  root.append(det);
}
function summaryTable(area,result){
  const unit=result.joint?'rad':'m/s';
  const rows=[['工况','帧对','来源','跟踪 RMSE '+unit,...(result.joint?[]:['脚滑 m/s']),'饱和率','P95 / P99 ms']];
  for(const record of [{phase:'全部',...result.totals},...result.byPhase]){
    for(const k of ['a','b']){
      const r=record[k];
      rows.push([record.phase,String(record.count),k.toUpperCase(),show(r.rmse),...(result.joint?[]:[show(r.slip)]),
        show(r.sat*100,2)+'%',show(r.p95,2)+' / '+show(r.p99,2)]);
    }
  }
  table(area,rows);
}

function logViewer(root){
  const host=box('dg-region'),info=box('dg-note');
  const names=['B 反馈','A 反馈','B 命令','A 命令'];
  let model,mode=0,pair,mapping;
  choices(host,names,i=>{mode=i;draw();});
  const update=bindB93(host,{
    title:'同一关节的双日志回放',
    note:'名称与教学机器人 URDF 一致时直接读取弧度。虚拟台架导出的轴名按主轴方向映射。其余关节保持零位，配对和误差始终使用原始日志。',
    setup(value){model=value;resolve();draw();}
  });
  root.append(info,host);
  function draw(){
    if(!pair||!mapping)return;
    const {joint,sign}=mapping;
    const sample=mode%2?pair.a:pair.b;
    const value=mode<2?sample.value:sample.cmd;
    update({joint,angles:{[joint]:sign*value},
      detail:names[mode]+' · 序号 '+sample.seq+' · 原值 '+show(value,6)+' rad'+(sign<0?'，映射时反号':'')+
        ' · 反馈差 B − A '+show(pair.delta,6)+' rad'});
  }
  function resolve(){
    const axis=pair?.a.axis;
    mapping=axis&&model?logAxis(model.joints,axis):null;
    host.hidden=!axis||!!model&&!mapping;
    info.textContent=!axis?'步态日志只有速度和接触信息。选择「关节示例」或「虚拟左膝 25 / 60 ms」可对照教学机器人姿态。':
      model&&!mapping?'未识别关节 '+axis+'。请使用教学机器人 URDF 轴名或虚拟台架导出的轴名。':'';
    info.hidden=!info.textContent;
  }
  return next=>{
    const changed=pair?.a.axis!==next.a.axis;
    pair=next;
    if(changed)resolve();
    draw();
  };
}
export function renderCompare(area){
  const root=box('dg-lab'),toolbar=box('dg-bar'),fileGrid=box('dg-form'),controls=box('dg-form');
  area.append(h('对齐两份日志的时间戳'),
    p('默认打开「关节示例」。在该示例和「步态示例」中，B 的时钟比 A 快 12 ms，反馈比 A 多延迟 35 ms。选择「首次分叉」可对比相邻帧，选择「越过缺口」可核对采样序号。取消 B 的时钟校正后，比较配对结果与拒绝数。「虚拟左膝 25 / 60 ms」用 5 ms 的物理步长分别模拟 5 步和 12 步延迟，便于跟踪力矩差异传到角度反馈的过程。'),
    p('也可以在本地选取同一试验的两份 CSV，例如 A 为仿真、B 为实机。文件只在本页内存中解析。'),root);
  const a=field(fileGrid,'A · 基准日志','file'),b=field(fileGrid,'B · 待查日志','file');
  const shift=field(controls,'B 校时加量 / ms','number',-12),tol=field(controls,'配对容差 / ms','number',2);
  const cmd=field(controls,'命令容差','number',.01),threshold=field(controls,'差异阈值','number',.08);
  tol.min=0;cmd.min=0;threshold.min=0;
  const status=box('dg-notice'),hints=box('dg-note'),region=box('dg-region'),stats=box('dg-summary'),plot=box('dg-play'),tables=box('dg-data');
  status.setAttribute('role','status');
  root.append(toolbar,fileGrid,controls,hints,status,region);
  region.append(stats,plot);
  const viewer=logViewer(region);
  region.append(tables);
  let data=null,generation=0,gap;
  const chart=player(plot,'双日志回放',(_,i)=>viewer(data.pairs[i]));
  const first=button('首次分叉',()=>chart.go(data.first)),skip=button('越过缺口',()=>chart.go(gap));
  chart.bar.append(first,button('最大差异',()=>chart.go(data.peak)),skip);
  let logs=[],source='',mode='',exampleCSV;
  function warn(message){
    chart.stop();region.hidden=true;
    status.dataset.state='warn';status.textContent=message;
  }
  function update(){
    if(!logs.length)return;
    try{
      const [A,B]=logs;
      data=compare(A,B,{shiftMs:shift.valueAsNumber,toleranceMs:tol.valueAsNumber,threshold:threshold.valueAsNumber,cmdTolerance:cmd.valueAsNumber});
      const {joint,axis,pairs,rejected,missing,drops,totals}=data;
      const unit=joint?'rad':'m/s',start=data.first<0?0:data.first;
      first.disabled=data.first<0;
      gap=pairs.findIndex((row,i)=>i>0&&row.discontinuity);
      skip.disabled=gap<0;
      const rows=pairs.map(item=>{
        const row=[item.a.t-pairs[0].a.t,item.a.value,item.b.value,item.a.cmd];
        row.gap=item.discontinuity;return row;
      });
      chart.reset(rows,[['配对后经过','s'],['A 反馈',unit],['B 反馈',unit],['A 命令',unit]],i=>{
        const v=pairs[i];
        return v.a.phase+' · A 时刻 '+show(v.a.t,6)+' s · 对齐帧 '+(i+1)+' / '+pairs.length+' · 序号 A '+v.a.seq+' / B '+v.b.seq+
          ' · B 原时刻 '+show(v.b.t,6)+' s · 校时后相差 '+show(v.skewMs,4)+' ms · B 命令 '+show(v.b.cmd)+
          ' · 反馈差 B − A '+show(v.delta)+' '+unit+(i&&v.discontinuity?' · 前一段有缺口':'');
      },start);
      tables.replaceChildren();summaryTable(tables,data);
      stats.replaceChildren(
        create('strong',(data.first<0?'匹配段内未超过阈值':'首次分叉在 '+show(pairs[start].a.t,6)+' s · '+pairs[start].a.phase)+'　两侧反馈差 RMSE '+show(totals.gapRMSE)+' '+unit),
        p('序号缺帧 A / B 为 '+drops.join(' / ')+'。未参与对比的记录 A / B 为 '+missing.join(' / ')+'，其中工况不符 '+rejected.phase+' 对，命令不符 '+rejected.cmd+' 对。虚线为 A，实线为 B，点线为 A 的命令。曲线在未配对或序号缺失处断开。'));
      const coverage=pairs.length/Math.max(A.rows.length,B.rows.length);
      const small=coverage<.9||pairs.length<20;
      status.dataset.state=small?'warn':'ok';
      status.textContent=source+' · '+(joint?'关节 '+axis:'步态')+' · '+pairs.length+' 对 / '+A.rows.length+' 和 '+B.rows.length+' 帧'+
        (small?'。配对少于 20 对或覆盖低于 90%，请先排查缺失和校时。':'。');
      region.hidden=false;
    }catch(error){warn(error.message);}
  }
  function setLogs(files,name){
    logs=files;source=name;
    const unit=files[0].joint?'rad':'m/s';
    hints.textContent='命令容差与差异阈值单位为 '+unit+'。阈值只作回放标记。';
    update();
  }
  function example(which){
    generation++;chart.stop();
    a.value=b.value='';mode=which;
    shift.value=-12;tol.value=2;threshold.value=.08;cmd.value=.01;
    exampleCSV=exampleLogs(which);
    setLogs(exampleCSV.map(readLog),'内置合成数据');
  }
  async function twin(){
    const run=++generation;
    logs=[];hints.textContent='';
    warn('正在生成两次虚拟机器人记录…');
    try{
      const {csv,simulate}=await import('./twin-math.js?v=eng1');
      if(run!==generation)return;
      a.value=b.value='';
      shift.value=0;tol.value=2;threshold.value=.0001;cmd.value=.01;
      mode='twin';
      exampleCSV=[25,60].map(delay=>csv(simulate({delay}),9));
      setLogs(exampleCSV.map(readLog),'虚拟左膝 · 25 / 60 ms');
    }catch(error){if(run===generation)warn(error.message);}
  }
  function saved(side){
    offerCSV(exampleCSV[side],(mode||'example')+'-'+(side?'B':'A')+'.csv');
  }
  async function load(){
    const run=++generation;
    const inputs=[a.files[0],b.files[0]];
    logs=[];hints.textContent='';
    if(mode){shift.value=0;mode='';}
    if(!inputs.every(Boolean)){warn('请同时选择 A、B 两份本地 CSV。');return;}
    warn('正在解析两份日志…');
    const values=[];
    for(const [i,f] of inputs.entries()){
      try{
        if(f.size>maxBytes)throw Error('单份上限 12 MiB');
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
        if(run!==generation)return;
        values.push(readLog(text));
      }catch(error){
        if(run===generation)warn((i?'B':'A')+' · '+error.message);
        return;
      }
    }
    setLogs(values,'本地文件');
  }
  toolbar.append(button('步态示例',()=>example('gait')),button('关节示例',()=>example('joint')),button('虚拟左膝 25 / 60 ms',twin),
    button('保存示例 A',()=>saved(0)),button('保存示例 B',()=>saved(1)));
  a.onchange=b.onchange=load;
  for(const item of [shift,tol,threshold,cmd])item.onchange=update;
  controls.append(button('重新配对',update,'dg-primary'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)chart.stop();});
  help(root);
  example('joint');
}
