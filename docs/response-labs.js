import {tau,db,response,margins,analyze,synthetic,frequencies,wrapPhase} from './response-math.js?v=eng1';
import {table} from './gait.js?v=edit1';
import {bindB93} from './b93-lesson.js';
const num=(v,d=2)=>Number(v.toFixed(d)).toString();
const colors=['#245ec0','#078270','#b65d1c','#7556bf'];
function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function btn(title,fn){
  const b=el('button',title);b.type='button';b.onclick=fn;return b;
}
function svg(tag,attrs,label){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));
  if(label!==undefined)n.textContent=label;
  return n;
}
const sample=(lo,hi,count,log=false)=>Array.from({length:count+1},(_,i)=>log?lo*(hi/lo)**(i/count):lo+(hi-lo)*i/count);
function grid(lo,hi,n=4){
  return sample(lo,hi,n).map(v=>+v.toPrecision(4));
}
let chartID=0;
function plot(host,{name,xs,ys,lines,log=false,mark,guide,choose,points=false,unit='Hz',height=173}){
  const w=Math.max(288,host.clientWidth||640),l=Math.max(w<370?46:53,11+Math.max(...ys.map(v=>num(v,3).length))*7),r=w-14,b=height-25,t=23;
  const x0=xs[0],x1=xs.at(-1),y0=ys[0],y1=ys.at(-1);
  const X=v=>l+(r-l)*(log?Math.log(v/x0)/Math.log(x1/x0):(v-x0)/(x1-x0));
  const Y=v=>b-(v-y0)*(b-t)/(y1-y0);
  const s=svg('svg',{viewBox:'0 0 '+w+' '+height,role:'img','aria-label':name+'，横轴 '+unit});
  const label=(x,y,v,anchor='middle')=>s.append(svg('text',{x,y,'text-anchor':anchor},v));
  const rule=(x1,y1,x2,y2,stroke='#dce6f3',dash='none')=>s.append(svg('line',{x1,y1,x2,y2,stroke,'stroke-dasharray':dash}));
  label(3,13,name,'start');label(r,13,unit,'end');
  for(const v of ys){
    rule(l,Y(v),r,Y(v),v===0?'#9caeca':'#dce6f3');label(l-7,Y(v)+4,num(v,3),'end');
  }
  let last=-Infinity;
  for(const [i,v] of xs.entries()){
    const x=X(v);rule(x,t,x,b);
    if(x-last>37&&(r-x>32||i===xs.length-1)){
      label(x,b+18,num(v,4),i===xs.length-1?'end':'middle');last=x;
    }
  }
  if(guide!==undefined&&guide>=y0&&guide<=y1)rule(l,Y(guide),r,Y(guide),colors[2],'4 4');
  const clip='response-clip-'+(++chartID);
  const mask=svg('clipPath',{id:clip});
  mask.append(svg('rect',{x:l-1,y:t-2,width:r-l+2,height:b-t+4}));s.append(mask);
  const group=svg('g',{'clip-path':'url(#'+clip+')'});
  lines.forEach(([line,color,dash,mode])=>{
    let open=false;const d=line.map(([x,y])=>{if(!Number.isFinite(y)){open=false;return '';}const key=open?'L':'M';open=true;return key+X(x).toFixed(2)+' '+Y(y).toFixed(2);}).join(' ');
    if(mode!=='dots')group.append(svg('path',{d,stroke:colors[color],fill:'none','stroke-width':2.1,'stroke-linejoin':'round','stroke-dasharray':dash?'5 4':'none'}));
    if(points&&mode!=='line')for(const [x,y] of line)if(Number.isFinite(y))group.append(svg('circle',{cx:X(x),cy:Y(y),r:mode==='dots'?2.7:3.7,fill:colors[color]}));
  });
  s.append(group);
  let moveMark;
  if(mark){
    const [x,y,c=0]=mark;
    const cursor=svg('line',{y1:t,y2:b,stroke:'#567397','stroke-dasharray':'3 3'});
    const dot=y===undefined?null:svg('circle',{r:4.7,fill:colors[c],stroke:'white','stroke-width':1.5});
    s.append(cursor);if(dot)s.append(dot);
    moveMark=(u,v)=>{
      const px=X(u);
      cursor.setAttribute('x1',px);cursor.setAttribute('x2',px);
      if(dot){dot.setAttribute('cx',px);dot.setAttribute('cy',Y(v));}
    };
    moveMark(x,y);
  }
  if(choose){
    s.classList.add('response-pick');
    s.onclick=ev=>{
      const rect=s.getBoundingClientRect();
      const u=Math.min(1,Math.max(0,((ev.clientX-rect.left)*w/rect.width-l)/(r-l)));
      choose(log?x0*(x1/x0)**u:x0+(x1-x0)*u);
    };
  }
  host.append(s);
  return moveMark;
}

function playback(actions,title,duration,animate){
  let id=0;
  function stop(){
    cancelAnimationFrame(id);id=0;run.textContent=title;
  }
  const run=btn(title,()=>{
    if(id){stop();return;}
    run.textContent='暂停';
    const t0=performance.now();
    let last=-100;
    function frame(t){
      const pct=Math.min(1,Math.max(0,(t-t0)/duration));
      if(t-last>44||pct===1){last=t;animate(pct);}
      if(pct===1)stop();else id=requestAnimationFrame(frame);
    }
    id=requestAnimationFrame(frame);
  });
  actions.append(run);
  const box=actions.parentElement;
  box.addEventListener('input',stop);
  box.addEventListener('click',ev=>{if(ev.target!==run)stop();},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
}

function base(area,title){
  const box=el('div',undefined,'response-lab');
  const actions=el('div',undefined,'response-actions'),legend=el('div',undefined,'response-legend');
  const panel=el('div',undefined,'response-plot'),stats=el('dl',undefined,'response-stats');
  const controls=el('div',undefined,'study-controls');
  const note=el('div',undefined,'response-note');
  box.append(el('h3',title),actions,legend,panel,stats,controls,note);area.append(box);
  function paint(info,labels,message){
    stats.replaceChildren(...info.map(([k,v])=>{
      const cell=el('div');cell.append(el('dt',k),el('dd',v));return cell;
    }));
    legend.replaceChildren(...labels.map(([title,color])=>{
      const l=el('span',title);l.style.setProperty('--signal',colors[color]);return l;
    }));
    note.textContent=message;
    panel.replaceChildren();
  }
  function range(label,min,max,step,value,callback,unit=''){
    const wrap=el('label',undefined,'study-range'),caption=el('span',label);
    const out=el('output'),input=el('input');
    input.type='range';Object.assign(input,{min,max,step,value});
    input.setAttribute('aria-label',label);
    function set(v){
      input.value=v;out.value=num(input.valueAsNumber,4)+unit;
      input.setAttribute('aria-valuetext',out.value);
    }
    set(value);input.oninput=()=>{set(input.value);callback()};
    caption.append(out);wrap.append(caption,input);controls.append(wrap);
    return {get:()=>input.valueAsNumber,set,wrap,out,input};
  }
  function watch(draw){
    let width=0;
    const observer=new ResizeObserver(()=>{
      if(panel.clientWidth&&width!==panel.clientWidth){width=panel.clientWidth;draw();}
    });
    observer.observe(panel);draw();
  }
  return {actions,panel,box,paint,range,watch,note};
}

// Use the two knees to compare the command and the output at the same instant.
function kneePair(host,title,note){
  const update=bindB93(host,{title,note,camera:'angle',joint:'left_knee_pitch',focus:[-.06,0,.46],distance:2.16});
  return (target,feedback,time)=>update({
    angles:{right_knee_pitch:target,left_knee_pitch:feedback},
    detail:time+' · 右膝目标 '+num(target,4)+' rad · 左膝反馈 '+num(feedback,4)+' rad'
  });
}

export function bodeLab(area){
  const {actions,panel,range,paint,watch,box}=base(area,'一次只看一个频率');
  const f=range('输入频率',.1,100,.1,10,draw,' Hz');
  const c=range('一阶截止频率',2,30,1,10,draw,' Hz');
  const d=range('纯延迟',0,60,.5,5,draw,' ms');
  const z=range('二阶阻尼比',.1,1.5,.05,.3,draw);
  let readWave;
  const cursor=range('波形游标',0,2,.001,.25,()=>readWave(),' 周期');
  let second=false;
  const model=el('select');model.setAttribute('aria-label','系统模型');
  model.add(new Option('一阶低通','one'));model.add(new Option('二阶关节','two'));
  model.onchange=()=>{second=model.value==='two';draw();};
  const setF=v=>{f.set(v);draw();};
  actions.append(model,...[1,10,50].map(v=>btn(v+' Hz',()=>setF(v))),btn('复位',()=>{
    second=false;model.value='one';f.set(10);c.set(10);d.set(5);z.set(.3);cursor.set(.25);draw();
  }));
  playback(actions,'自动扫频',9000,t=>setF(.1*1000**t));
  const waveActions=el('div',undefined,'response-actions');
  box.append(waveActions);
  function seek(v){cursor.set(v);readWave();}
  playback(waveActions,'播放两个周期',6000,t=>seek(2*t));
  waveActions.append(btn('输入峰值',()=>seek(.25)));
  const knees=kneePair(box,'左右膝的相位差',
    '右膝跟随橙色输入，左膝跟随蓝色输出。两膝都围绕 0.30 rad 摆动，图中 1 个单位对应 0.10 rad。播放时每周期用 3 秒，频率响应来自所选数学模型，未经教学机器人实测。');
  function draw(){
    z.wrap.hidden=!second;
    const caption=second?'固有频率':'一阶截止频率';
    c.wrap.firstChild.firstChild.nodeValue=caption;c.input.setAttribute('aria-label',caption);
    const hz=f.get(),evalH=v=>response(v,c.get(),d.get(),second?z.get():null);
    const h=evalH(hz),intervals=sample(.1,100,360,true),ht=intervals.map(evalH);
    const t=sample(0,2,260),bound=Math.max(1.1,Math.ceil(1.05*h.gain*10)/10);
    const input=v=>Math.sin(v*tau),output=v=>h.gain*Math.sin(v*tau+h.phase*tau/360);
    const u=cursor.get();
    paint([['输出 / 输入',num(h.gain,4)+' 倍'],['幅值',num(h.mag)+' dB'],['展开相位',num(h.phase,1)+'°']],
      [['输入',2],['稳态输出',0],['相位',1]],
      '点击下方两条频率曲线选点。此时一个周期为 '+num(1000/hz,2)+' ms，纯延迟贡献 '+num(-.36*hz*d.get(),1)+'°。按已知模型的展开相位折算，相位延迟（波形峰值仅能读出模周期） '+num(-1000*h.phase/(360*hz),2)+' ms。');
    const mark=plot(panel,{name:'正弦响应 · 输入幅值 1',xs:[0,.5,1,1.5,2],unit:'周期',ys:[-bound,0,bound],lines:[
      [t.map(v=>[v,input(v)]),2,true],[t.map(v=>[v,output(v)]),0]],height:140,mark:[u,output(u)],choose:seek});
    // The frequency curves stay fixed while the time cursor traverses the waveform.
    readWave=()=>{
      const v=cursor.get(),y=output(v);
      mark(v,y);
      knees(.3+.1*input(v),.3+.1*y,num(1000*v/hz,2)+' ms · 相位 '+num(h.phase,1)+'°');
    };
    readWave();
    const xs=[.1,.3,1,3,10,30,100];
    const common={xs,choose:setF,log:true};
    plot(panel,{...common,name:'幅频 · dB',ys:second?[-70,-50,-30,-10,0,16]:[-36,-24,-12,0,6],
      guide:db(1/Math.SQRT2),mark:[hz,h.mag],lines:[[intervals.map((v,i)=>[v,ht[i].mag]),0]]});
    const depth=Math.max(180,90*Math.ceil(-ht.at(-1).phase/90));
    plot(panel,{...common,name:'相频 · °',ys:grid(-depth,0,depth>=360?4:3),mark:[hz,h.phase,1],
      lines:[[intervals.map((v,i)=>[v,ht[i].phase]),1]]});
  }
  watch(draw);
}

// The 40 Hz branch is fixed here so a single skipped turn is visible.
export function phaseLab(area){
  const {actions,panel,range,paint,watch,box}=base(area,'40 至 50 Hz 的两种相位展开路径');
  box.classList.add('phase-demo');
  let ms=60,dense=false;
  const cursor=range('观察频率',40,50,.1,50,draw,' Hz');
  const delays=[5,25,40,60];
  const setEnd=()=>{cursor.set(50);draw();};
  const modes=delays.map(d=>btn(d+' ms',()=>{ms=d;setEnd();}));
  const coarse=btn('只测两端',()=>{dense=false;setEnd();});
  const extra=btn('补测 45 Hz',()=>{dense=true;setEnd();});
  actions.append(...modes,coarse,extra);
  playback(actions,'慢放两条路径',4400,t=>{cursor.set(40+10*t);draw();});
  function draw(){
    modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(ms===delays[i])));
    coarse.setAttribute('aria-pressed',String(!dense));extra.setAttribute('aria-pressed',String(dense));
    const phase=f=>response(f,10,ms).phase;
    const gridHz=dense?[40,45,50]:[40,50], start=phase(40);
    const nearest=[[40,start]];
    for(const x of gridHz.slice(1)){
      const prev=nearest.at(-1)[1];
      nearest.push([x,prev+wrapPhase(phase(x)-prev)]);
    }
    const f=cursor.get(), [a,u]=nearest[dense&&f>45?1:0], [b,v]=nearest[dense&&f>45?2:1];
    const model=phase(f),guess=u+(v-u)*(f-a)/(b-a);
    const end=phase(50), recovered=nearest.at(-1)[1];
    const miss=Math.round((recovered-end)/360);
    const segments=gridHz.slice(1).map((x,i)=>num(phase(x)-phase(gridHz[i]))+'°');
    paint([['模型 · 50 Hz',num(end)+'°'],['最近邻 · 50 Hz',num(recovered)+'°'],['相差',Math.abs(miss*360)+'°']],
      [['模型相位',0],['最近邻连线',2]],
      '从已知的 40 Hz 相位 '+num(start)+'° 出发，模型每段转过 '+segments.join('、')+'。'+
      (miss?'最近邻选了 +'+num(recovered-start)+'°，漏掉一个整圈。补测 45 Hz 再试。':
       '本例每段相移都小于 180°，选中了正确分支。')+
      ' 50 Hz 主值为 '+num(wrapPhase(end))+'°。两根指针在终点重合，单看终点分不出圈数。');
    const graph=el('div'),dial=el('div');
    panel.append(graph,dial);
    const lo=Math.min(end,recovered,start),hi=Math.max(end,recovered,start);
    const step=hi-lo>210?90:hi-lo>100?45:15;
    const bottom=Math.floor((lo-2)/step)*step,top=Math.ceil((hi+2)/step)*step;
    const curve=sample(40,50,120).map(x=>[x,phase(x)]);
    plot(graph,{name:'展开相位 · °',xs:[40,42,44,46,48,50],height:212,
      ys:grid(bottom,top,Math.round((top-bottom)/step)),mark:[f,model],
      lines:[[curve,0],[nearest,2,true]],choose:x=>{cursor.set(x);draw();}});
    const s=svg('svg',{viewBox:'0 0 198 212',role:'img','aria-label':num(f)+' Hz，模型 '+num(model)+'°，最近邻连线 '+num(guess)+'°'});
    const label=(x,y,t)=>s.append(svg('text',{x,y,'text-anchor':'middle'},t));
    const point=(deg,r)=>[99+r*Math.cos(deg*tau/360),95-r*Math.sin(deg*tau/360)];
    s.append(svg('circle',{cx:99,cy:95,r:67,fill:'#f3f7fd',stroke:'#cfdeef'}));
    for(let i=0;i<360;i+=30){
      const [x1,y1]=point(i,60),[x2,y2]=point(i,67);
      s.append(svg('line',{x1,y1,x2,y2,stroke:'#a4b9d0'}));
    }
    label(99,20,'+90°');label(179,99,'0°');label(19,99,'±180°');label(99,179,'−90°');
    for(const [deg,r,color] of [[model,64,0],[guess,45,2]]){
      const [x2,y2]=point(deg,r);
      s.append(svg('line',{x1:99,y1:95,x2,y2,stroke:colors[color],'stroke-width':3}));
      s.append(svg('circle',{cx:x2,cy:y2,r:4.5,fill:colors[color]}));
    }
    label(99,203,num(f,1)+' Hz · 主值 '+num(wrapPhase(model),1)+'°');
    dial.append(s);
  }
  watch(draw);
}

export function strideLab(area){
  const {actions,panel,range,paint,watch}=base(area,'一条膝角指令里有两种频率');
  const cutoff=range('跟踪截止频率',2,30,.5,10,draw,' Hz');
  const delay=range('附加输出延迟',0,60,.5,5,draw,' ms');
  let selected='both';
  const modes=[['both','合成指令'],['slow','只看 2 Hz'],['fast','只看 10 Hz']];
  const buttons=modes.map(([key,label])=>btn(label,()=>{selected=key;draw();}));
  actions.append(...buttons,btn('恢复默认参数',()=>{selected='both';cutoff.set(10);delay.set(5);draw();}));
  function draw(){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(modes[i][0]===selected)));
    const components=[[2,.10,'slow'],[10,.03,'fast']]
      .filter(([, ,key])=>selected==='both'||key===selected)
      .map(([f,a])=>({f,a,...response(f,cutoff.get(),delay.get())}));
    const command=[],measured=[],error=[];
    for(const ms of sample(0,500,600)){
      let u=.30,y=.30;
      for(const {f,a,gain,phase} of components){
        const angle=tau*f*ms/1000;
        u+=a*Math.sin(angle);
        y+=a*gain*Math.sin(angle+phase*tau/360);
      }
      command.push([ms,u]);measured.push([ms,y]);error.push([ms,u-y]);
    }
    const peak=Math.max(...error.map(([,e])=>Math.abs(e)));
    const rms=Math.sqrt(components.reduce((v,{a,gain,phase})=>
      v+a*a*(1+gain*gain-2*gain*Math.cos(phase*tau/360))/2,0));
    paint([['误差峰值（图上取样）',num(peak,4)+' rad'],['误差均方根',num(rms,4)+' rad']],
      [['目标角',2],['反馈角',0],['同一时刻的差值',1]],
      components.map(({f,a,gain,phase})=>f+' Hz 的反馈摆幅 '+num(a*gain,4)+' rad，相位 '+num(phase,1)+'°').join('。')+'。两图使用同一时间轴，下图的零线表示这时两个角度重合。');
    const xs=[0,100,200,300,400,500];
    const half=selected==='fast'?.04:.15;
    plot(panel,{name:'关节角 · rad',unit:'ms',xs,ys:grid(.30-half,.30+half),
      lines:[[command,2,true],[measured,0]],height:184});
    const bound=Math.max(.01,Math.ceil(peak/.01)*.01);
    plot(panel,{name:'指令减反馈 · rad',unit:'ms',xs,ys:grid(-bound,bound),lines:[[error,1]],height:150});
  }
  watch(draw);
}

export function marginLab(area){
  const {actions,panel,range,paint,watch}=base(area,'回路的附加延迟裕度');
  const fg=range('增益交越频率',1,25,.5,10,draw,' Hz');
  const p=range('附加极点频率',5,40,1,10,draw,' Hz');
  const delay=range('回路总延迟',0,60,.5,5,draw,' ms');
  let reading='pm';
  const selectReading=value=>{reading=value;draw();};
  const pmButton=btn('读相位裕度',()=>selectReading('pm'));
  const gmButton=btn('读增益裕度',()=>selectReading('gm'));
  actions.append(pmButton,gmButton);
  for(const ms of [0,5,12.5,25,40,60])actions.append(btn(ms+' ms',()=>{delay.set(ms);draw();}));
  function draw(){
    const f=fg.get(),m=margins(f,p.get(),delay.get());
    pmButton.setAttribute('aria-pressed',String(reading==='pm'));
    gmButton.setAttribute('aria-pressed',String(reading==='gm'));
    const hasCrossing=Number.isFinite(m.fc);
    const hz=reading==='pm'?f:m.fc;
    const upper=hasCrossing?Math.max(60,m.fc*1.2):60;
    const hi=Math.ceil(upper/10)*10, freq=sample(.1,hi,400,true);
    const xs=[.1,.3,1,3,10,30,hi];
    const text=reading==='pm'
      ?'先读上图：'+num(f,2)+' Hz 为 0 dB。沿游标向下读 '+num(m.at(f).phase,2)+'°，加 180° 得到相位裕度 '+num(m.pm,2)+'°。'
      :hasCrossing?'先读下图：'+num(m.fc,2)+' Hz 达到 −180°。沿游标向上读 '+num(-m.gm,2)+' dB，取相反数得到增益裕度 '+num(m.gm,2)+' dB。':'零延迟时，积分器与实极点合计相位在有限频率内始终高于 −180°，图中没有可标的相位交点，增益裕度为无穷大。';
    paint([['相位裕度',num(m.pm,1)+'°'],['增益裕度',hasCrossing?num(m.gm,2)+' dB':'∞'],
      ['相位交越',hasCrossing?num(m.fc,2)+' Hz':'无有限交点']],
      [['环路幅值',0],['环路相位',1],['判读线',2]],
      text+' K = '+num(m.k)+' s⁻¹。'+(m.pm>1e-6?'额外增加约 '+num(m.pm/(.36*f),2)+' ms 纯延迟就到首个临界点。':m.pm< -1e-6?'本例已越过首个稳定边界。':'本例处于临界点。'));
    const g=freq.map(x=>[x,m.at(x).mag]),ph=freq.map(x=>[x,m.at(x).phase]);
    const point=Number.isFinite(hz)?m.at(hz):null;
    const bottom=Math.min(-270,90*Math.floor(ph.at(-1)[1]/90));
    plot(panel,{name:'环路幅值 · dB',log:true,xs,ys:grid(Math.floor(g.at(-1)[1]/20)*20,Math.ceil(g[0][1]/20)*20),
      guide:0,lines:[[g,0]],mark:point?[hz,point.mag]:undefined});
    plot(panel,{name:'环路相位 · °',log:true,xs,ys:grid(bottom,0,5),
      guide:-180,lines:[[ph,1]],mark:point?[hz,point.phase,1]:undefined});
  }
  watch(draw);
}

const labels={
  identified:'已辨识',not_requested:'未指定模型',insufficient_band:'有效频带过窄',
  model_mismatch:'模型与数据不符',ambiguous_delay:'存在多组延迟',search_too_large:'搜索范围过大',
  weak_delay_constraint:'延迟范围过宽',unknown_baseline:'未确认平台',quality_gap:'存在质量断点',
  unbracketed:'未夹住交点',not_crossed:'频带内未过线',model_conditioned:'模型约束',
  bounded:'上界约束',wrapped_only:'仅主值',unresolved:'未确定',ambiguous_branch:'多个圈数可行',
  inconsistent_bound:'上界与数据矛盾',high_residual:'残差过大',nonstationary:'前后段不一致',
  irregular_sampling:'间隔异常'
};
const statusLabel=key=>labels[key]||key;
const fmt=(v,d=2)=>Number.isFinite(v)?num(v,d):'—';
export function sweepLab(area){
  const {actions,panel,paint,box,note}=base(area,'关节扫频 · 在本机分析');
  box.classList.add('sweep-demo');
  const read=el('input');read.type='file';read.accept='.csv,text/csv';read.hidden=true;
  const results=el('div'),err=el('p',undefined,'response-error');err.setAttribute('role','alert');
  const settings=el('div',undefined,'study-controls');
  const generator=el('div',undefined,'study-controls');
  function field(label,value,placeholder='未知',host=settings){
    const wrap=el('label',undefined,'study-range'),n=el('input');
    n.type='number';n.step='any';n.value=value;n.placeholder=placeholder;
    n.setAttribute('aria-label',label);wrap.append(el('span',label),n);host.append(wrap);return n;
  }
  const command=field('指令源更新率 / Hz','1000'),feedback=field('反馈源更新率 / Hz','1000');
  const corner=field('已验证参考一阶截止频率 / Hz','10','留空则不假设模型');
  const group=field('总群延迟绝对上界 / ms','','须已知直流相位为 0');
  const minDelay=field('搜索下限 / ms','0'),maxDelay=field('搜索上限 / ms','80');
  const baseline=field('已确认闭环低频平台 / dB','0','留空则不估计带宽');
  const amp=field('最小可测基波幅值','1e-10','按实际噪声选择');
  const settle=field('额外最小稳态等待 / ms','0');
  const tolerance=field('相位误差容差 / °','8');
  const residualLimit=field('最大相对残差（比例）','0.1');
  const demoFs=field('合成记录采样率 / Hz','1000','记录频率',generator);
  const demoMax=field('合成最高频率 / Hz','50','1 到 50',generator);
  const value=n=>n.value.trim()===''?null:Number(n.value);
  const config=()=>({cornerHz:value(corner),minDelayMs:value(minDelay),maxDelayMs:value(maxDelay),
    maxGroupDelayMs:value(group),commandRateHz:value(command),measurementRateHz:value(feedback),
    dcGainDb:value(baseline),minAmplitude:value(amp),phaseToleranceDeg:value(tolerance),
    residualLimit:value(residualLimit),settleMs:value(settle)});
  let rows=[],report=null,raw='',label='',truth=null,job=0,dense=false;
  const details=el('details');details.append(el('summary','逐频幅相与质量检查'),results);
  const download=(name,body)=>{
    const a=el('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/plain'}));
    a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  const save=btn('导出结果 CSV',()=>{
    if(!report)return;
    const cols=['f','mag','wrappedPhase','phase','phaseStatus','residual','fs','samplesPerCycle','maxGapMs','jitter','splitMagDb','splitPhaseDeg','inputAmplitude','outputAmplitude','quality','flags'];
    download('frequency_response.csv',[cols.join(','),...rows.map(r=>cols.map(k=>Array.isArray(r[k])?r[k].join('|'):(r[k]??'')).join(','))].join('\n'));
  });
  const saveJson=btn('导出诊断 JSON',()=>{if(report)download('frequency_diagnostics.json',JSON.stringify({source:label,...report},null,2));});
  const saveInput=btn('导出当前输入 CSV',()=>{if(raw)download('bode_input.csv',raw);});
  const recheck=btn('重新分析',run);
  const delays=[5,25,40,60],sources=delays.map(ms=>btn(ms+' ms 合成',()=>demo(ms)));
  const upload=btn('选本地 CSV',()=>read.click());
  const presets=el('div',undefined,'response-actions'),output=el('div',undefined,'response-actions');
  const method=(c,g)=>{corner.value=c;group.value=g;run();};
  const model=btn('已知一阶 10 Hz',()=>method('10',''));
  const principal=btn('仅主值',()=>method('',''));
  const bound=btn('上界 76 ms',()=>method('','76'));
  const densify=btn('加密到 5 Hz',()=>{dense=!dense;generate();});
  const edit=el('details');edit.append(el('summary','分析参数与采样率'),
    el('p','导入日志后请填写实际源更新率。参考截止频率和群延迟上界只选一项，留空则只报主值。只有明确测量闭环跟踪时才填低频平台。'),settings,recheck);
  const generatorBox=el('details');generatorBox.append(el('summary','合成记录设置'),
    el('p','按所选上限截取频点。生成后，指令和反馈更新率同步设为记录采样率。'),generator,
    btn('重新生成',generate),btn('恢复 1 kHz 合成',()=>{demoFs.value=1000;demoMax.value=50;demo(truth??60);}));
  presets.append(model,principal,bound,densify);
  actions.append(...sources,upload,read,presets);
  output.append(save,saveJson,saveInput);
  box.append(err,edit,generatorBox,details,output);
  function refreshButtons(){
    sources.forEach((b,i)=>b.setAttribute('aria-pressed',String(truth===delays[i])));
    upload.setAttribute('aria-pressed',String(truth===null));
    generatorBox.hidden=presets.hidden=truth===null;
    model.setAttribute('aria-pressed',String(value(corner)===10&&value(group)===null));
    principal.setAttribute('aria-pressed',String(value(corner)===null&&value(group)===null));
    bound.setAttribute('aria-pressed',String(value(group)===76&&value(corner)===null));
    densify.setAttribute('aria-pressed',String(dense));
    densify.textContent=dense?'还原原频点':'加密到 5 Hz';
    for(const b of [model,principal,bound,recheck,saveInput])b.disabled=!raw;
    save.disabled=saveJson.disabled=!report;
  }
  function clear(message,reason=''){
    report=null;rows=[];err.textContent=reason;results.replaceChildren();
    paint([['分析',reason?'未通过':'待更新']],[],message);refreshButtons();
  }
  settings.addEventListener('input',()=>clear('分析参数已修改，请点「重新分析」。'));
  generator.addEventListener('input',()=>{
    raw='';clear('合成设置已修改，请点「重新生成」。');
  });
  function draw(){
    if(!rows.length)return;
    const first=rows[0].f,last=rows.at(-1).f;
    const xs=sample(rows.length>1?first:first/2,rows.length>1?last:last*2,5,true);
    const r=rows.at(-1),d=report.delay,bw=report.bandwidth;
    const bad=rows.filter(s=>s.quality!=='ok').length;
    const delayText=d.status==='identified'?fmt(d.ms,3)+' ms':statusLabel(d.status);
    const bwText=bw.status==='bracketed'?fmt(bw.hz,3)+' Hz':statusLabel(bw.status);
    const summary=[label+' · '+rows.length+' 个频点，'+bad+' 点可疑。'];
    if(truth!==null)summary.push('在 '+num(r.f)+' Hz，解析相位 '+fmt(response(r.f,10,truth).phase)+'°，旧最近邻 '+fmt(r.nearestPhase)+'°。');
    if(d.status==='identified')summary.push('模型给出的延迟可行范围为 '+d.intervals[0].map(v=>fmt(v,3)).join('–')+' ms，取决于容差。');
    else if(report.options.maxGroupDelayMs!==null){
      const stop=rows.find(p=>p.phase===null);
      summary.push(stop?'在 '+num(stop.f)+' Hz 停止展开。'+(stop.flags.length?stop.flags.map(statusLabel).join('、'):statusLabel(stop.phaseStatus))+'。':'按群延迟上界逐点展开，全部频点圈数唯一。');
    }else if(d.status==='not_requested')summary.push(truth===null?'未设先验，仅报告实测主值。':'未设先验，拟合结果只报主值。两条虚线给出合成模型的解析相位和旧算法的结果，供对照。');
    else summary.push(statusLabel(d.status)+'，保留主值。');
    if(bw.status==='bracketed')summary.push('跟踪带宽由 '+bw.bracket.join('–')+' Hz 之间的幅值估算。');
    if(report.warnings.includes('source_rates_unknown'))summary.push('指令或反馈更新率未知，采样条件待确认。');
    if(truth===null)summary.push('仅在本机处理。闭环跟踪曲线不能直接读出 PM、GM。');
    paint([['最高频点',num(r.f)+' Hz'],['展开 / 主值',(r.phase===null?'—':fmt(r.phase)+'°')+' / '+fmt(r.wrappedPhase)+'°'],
      ['等效延迟',delayText],['闭环跟踪带宽',bwText]],
      [['幅值',0],['主值散点',2],['条件展开',1],...(truth!==null?[['解析相位',0],['旧最近邻',3]]:[])],summary.join(' '));
    const mags=rows.map(s=>s.mag),phases=rows.flatMap(s=>[s.wrappedPhase,s.phase,...(truth!==null?[s.nearestPhase,response(s.f,10,truth).phase]:[])]).filter(Number.isFinite);
    const ys=(arr,step)=>grid(Math.floor(Math.min(...arr)/step-.1)*step,Math.ceil(Math.max(...arr)/step+.1)*step,5);
    plot(panel,{name:'幅频 · dB',xs,log:true,ys:ys(mags,3),points:true,lines:[[rows.map(s=>[s.f,s.quality==='ok'?s.mag:null]),0],[rows.map(s=>[s.f,s.quality==='suspect'?s.mag:null]),2,false,'dots']],guide:bw.threshold});
    const lines=[];
    if(truth!==null)lines.push([rows.map(s=>[s.f,response(s.f,10,truth).phase]),0,true,'line'],[rows.map(s=>[s.f,s.nearestPhase]),3,true,'line']);
    lines.push([rows.map(s=>[s.f,s.phase]),1],[rows.map(s=>[s.f,s.wrappedPhase]),2,false,'dots']);
    plot(panel,{name:'相频 · °',xs,log:true,ys:ys(phases,30),points:true,lines});
  }
  function run(){
    try{
      const opts=config();report={...analyze(raw,opts),options:opts};rows=report.rows;err.textContent='';
      results.replaceChildren();
      table(results,[['Hz','dB','主值 °','展开 °','分支状态','残差','记录 Hz','每周期记录数','最大间隔 ms','质量 / 原因'],...rows.map(s=>[
        fmt(s.f,4),fmt(s.mag,3),fmt(s.wrappedPhase),fmt(s.phase),statusLabel(s.phaseStatus),fmt(100*s.residual)+'%',fmt(s.fs,1),fmt(s.samplesPerCycle,1),fmt(s.maxGapMs,3),s.flags.length?s.flags.map(statusLabel).join('、'):'通过'])]);
      draw();refreshButtons();
    }catch(e){clear('检查记录与参数后再试。',e.message);}
  }
  function generate(){
    if(truth===null)return;
    job++;
    const fs=value(demoFs),hi=value(demoMax);
    try{
      if(!(hi>=1&&hi<=50))throw Error('合成频率上限须在 1 到 50 Hz 之间。');
      const steps=frequencies.filter(f=>f<=hi);
      const grid=[];
      for(const f of steps){
        while(dense&&grid.length&&f-grid.at(-1)>5)grid.push(grid.at(-1)+5);
        grid.push(f);
      }
      if(!(fs>=10*grid.at(-1)))throw Error('合成记录在 '+grid.at(-1)+' Hz 需要至少 '+10*grid.at(-1)+' Hz 采样。请降低最高频率或提高采样率。');
      raw=synthetic(truth,fs,grid);
      command.value=feedback.value=fs;
      label=truth+' ms 合成数据 · '+num(fs)+' Hz 采样';
      run();
    }catch(e){raw='';clear('请修改合成记录设置。',e.message);}
  }
  function demo(ms){
    truth=ms;dense=false;
    corner.value=10;group.value='';baseline.value=0;minDelay.value=0;maxDelay.value=80;settle.value=0;
    tolerance.value=8;amp.value='1e-10';residualLimit.value=.1;
    generate();
  }
  read.onchange=async()=>{
    const file=read.files[0];if(!file)return;
    const token=++job;
    raw='';truth=null;dense=false;label=file.name;
    command.value=feedback.value=corner.value=group.value=baseline.value='';
    clear('正在读取本地记录…');
    try{
      if(file.size>8*1024*1024)throw Error('请选取 8 MB 以内的文件。');
      const csv=await file.text();
      if(job===token){raw=csv;edit.open=true;run();}
    }catch(e){if(job===token){raw='';clear('请核对文件。',e.message);}}
    finally{read.value='';}
  };
  note.setAttribute('role','status');demo(5);
  let width;
  new ResizeObserver(()=>{if(width!==panel.clientWidth&&panel.clientWidth){width=panel.clientWidth;draw();}}).observe(panel);
}

export function selfTest(area,questions){
  const total=el('p','已答对 0 / '+questions.length,'response-score');
  const done=new Set();
  area.append(total);
  questions.forEach(([question,answers,correct,reason],i)=>{
    const form=el('fieldset',undefined,'response-quiz'),feedback=el('div');
    feedback.setAttribute('aria-live','polite');
    form.append(el('legend',(i+1)+' · '+question));
    const options=answers.map((text,j)=>btn(text,()=>{
      const ok=j===correct;
      if(ok)done.add(i);else done.delete(i);
      total.textContent='已答对 '+done.size+' / '+questions.length;
      options.forEach((b,k)=>{b.setAttribute('aria-pressed',String(j===k));b.classList.toggle('wrong',!ok&&j===k);});
      feedback.textContent=(ok?'答对了。':'再算一次。')+reason;
    }));
    form.append(...options,feedback);area.append(form);
  });
}


export function stepLab(area){
  const {actions,panel,range,paint,watch,box}=base(area,'阶跃响应的完成比例');
  const tc=range('时间常数 τ',5,80,.5,16,draw,' ms');
  const delay=range('纯延迟',0,40,1,5,draw,' ms');
  const gain=range('稳态增益',.5,1.25,.05,1,draw);
  const at=range('游标时间',0,450,.5,21,draw,' ms');
  function seek(v){at.set(v);draw();}
  actions.append(...[1,2,3,5].map(n=>btn(n+'τ 后',()=>seek(delay.get()+n*tc.get()))),
    btn('复位',()=>{tc.set(16);delay.set(5);gain.set(1);seek(21);}));
  playback(actions,'慢放一次',5000,t=>seek(t*(delay.get()+5*tc.get())));
  const knees=kneePair(box,'右膝目标角与左膝反馈角的差值',
    '右膝保持目标角 0.30 rad。把游标移到 0 ms，再慢放，观察左膝何时开始弯曲。延迟、时间常数和增益都是教学设定，未经教学机器人实测。');
  function draw(){
    const time=tc.get(),d=delay.get(),k=gain.get(),t=at.get();
    const pct=u=>1-Math.exp(-Math.max(0,u-d)/time);
    const angle=u=>.2+.1*k*pct(u);
    knees(.3,angle(t),num(t,1)+' ms');
    const end=Math.ceil(Math.max(d+5*time,t)/20)*20;
    const v=sample(0,end,300);
    paint([['反馈角',num(angle(t),5)+' rad'],['完成变化量',num(100*pct(t),2)+'%'],['一阶截止频率',num(1000/(tau*time))+' Hz']],
      [['目标角',2],['反馈角',0],['63.2% 位置',1]],
      '游标 '+num(t,1)+' ms。'+(t<d?'目标还在等待传输。':'扣掉等待时间后，已响应 '+num((t-d)/time,2)+' 个时间常数。')+
      '最终角度为 '+num(.2+.1*k,3)+' rad。点选曲线或移动时间游标，查看每一拍的位置。');
    plot(panel,{name:'关节位置 · rad',unit:'ms',height:226,xs:grid(0,end,5),ys:[.2,.225,.25,.275,.3,.325],
      lines:[[[[0,.2],[0,.3],[end,.3]],2,true],[[[0,angle(d+time)],[end,angle(d+time)]],1,true],
        [v.map(u=>[u,angle(u)]),0]],mark:[t,angle(t)],choose:seek});
  }
  watch(draw);
}

export function filterLab(area){
  const {actions,panel,range,paint,watch}=base(area,'角速度滤波对换脚信号的衰减');
  const cut=range('设计截止频率',1,35,.5,10,draw,' Hz');
  const motion=range('真实运动频率',1,10,.5,3,draw,' Hz');
  const noise=range('振动频率',15,90,1,50,draw,' Hz');
  const fs=range('采样率',200,1000,100,500,draw,' Hz');
  for(const fc of [2,10,30])actions.append(btn(fc+' Hz 低通',()=>{cut.set(fc);draw();}));
  function draw(){
    const fc=cut.get(),f=motion.get(),n=noise.get(),rate=fs.get(),a=1-Math.exp(-tau*fc/rate);
    const clean=[],raw=[],filtered=[];let y=0;
    for(let i=-rate;i<=Math.round(rate*.65);i++){
      const t=i/rate,signal=Math.sin(tau*f*t),x=signal+.35*Math.sin(tau*n*t+.7);
      y+=a*(x-y);
      if(i>=0){clean.push([t*1000,signal]);raw.push([t*1000,x]);filtered.push([t*1000,y]);}
    }
    const H=u=>{
      const theta=tau*u/rate,x=1-(1-a)*Math.cos(theta),v=(1-a)*Math.sin(theta);
      return [a/Math.hypot(x,v),-Math.atan2(v,x)*360/tau];
    };
    const [ratio,phase]=H(f);
    paint([['每拍新值权重',num(a,4)],['运动幅值保留',num(100*ratio,1)+'%'],['振动幅值保留',num(100*H(n)[0],1)+'%']],
      [['含振动读数',2],['真实运动',1],['滤波输出',0]],
      '运动分量的相位为 '+num(phase,1)+'°，折合 '+num(-phase/(.36*f),2)+' ms。此处按离散递推式精确计算，已预热 1 秒。观察峰值位置与绿色参考线的差距。');
    plot(panel,{name:'角速度 · rad/s',unit:'ms',xs:[0,100,200,300,400,500,650],ys:[-1.5,-.75,0,.75,1.5],
      height:218,lines:[[raw,2],[clean,1,true],[filtered,0]]});
  }
  watch(draw);
}
export {base, btn, el, grid, num, playback, plot, sample, svg};
