import {tau,db,response,margins,estimate,synthetic} from './response-math.js';
import {table} from './gait.js?v=bam1';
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
  const w=Math.max(288,host.clientWidth||640),l=w<370?46:53,r=w-14,b=height-25,t=23;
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
  lines.forEach(([line,color,dash])=>{
    const d=line.map(([x,y],i)=>(i?'L':'M')+X(x).toFixed(2)+' '+Y(y).toFixed(2)).join(' ');
    group.append(svg('path',{d,stroke:colors[color],fill:'none','stroke-width':2.1,'stroke-linejoin':'round','stroke-dasharray':dash?'5 4':'none'}));
    if(points)for(const [x,y] of line)group.append(svg('circle',{cx:X(x),cy:Y(y),r:3.3,fill:colors[color]}));
  });
  s.append(group);
  if(mark){
    const [x,y,c=0]=mark;
    rule(X(x),t,X(x),b,'#567397','3 3');
    if(y!==undefined)s.append(svg('circle',{cx:X(x),cy:Y(y),r:4.7,fill:colors[c],stroke:'white','stroke-width':1.5}));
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

export function bodeLab(area){
  const {actions,panel,range,paint,watch}=base(area,'一次只看一个频率');
  const f=range('输入频率',.1,100,.1,10,draw,' Hz');
  const c=range('一阶截止频率',2,30,1,10,draw,' Hz');
  const d=range('纯延迟',0,20,.5,5,draw,' ms');
  const z=range('二阶阻尼比',.1,1.5,.05,.3,draw);
  let second=false;
  const model=el('select');model.setAttribute('aria-label','系统模型');
  model.add(new Option('一阶低通','one'));model.add(new Option('二阶关节','two'));
  model.onchange=()=>{second=model.value==='two';draw();};
  const setF=v=>{f.set(v);draw();};
  actions.append(model,...[1,10,50].map(v=>btn(v+' Hz',()=>setF(v))),btn('复位',()=>{
    second=false;model.value='one';f.set(10);c.set(10);d.set(5);z.set(.3);draw();
  }));
  playback(actions,'自动扫频',9000,t=>setF(.1*1000**t));
  function draw(){
    z.wrap.hidden=!second;
    const caption=second?'固有频率':'一阶截止频率';
    c.wrap.firstChild.firstChild.nodeValue=caption;c.input.setAttribute('aria-label',caption);
    const hz=f.get(),evalH=v=>response(v,c.get(),d.get(),second?z.get():null);
    const h=evalH(hz),intervals=sample(.1,100,360,true),ht=intervals.map(evalH);
    const t=sample(0,2,260),bound=Math.max(1.1,Math.ceil(1.05*h.gain*10)/10);
    paint([['输出 / 输入',num(h.gain,4)+' 倍'],['幅值',num(h.mag)+' dB'],['展开相位',num(h.phase,1)+'°']],
      [['输入',2],['稳态输出',0],['相位',1]],
      '点击下方两条频率曲线选点。此时一个周期为 '+num(1000/hz,2)+' ms，纯延迟贡献 '+num(-.36*hz*d.get(),1)+'°。按展开相位折算，同频正弦滞后 '+num(-1000*h.phase/(360*hz),2)+' ms。');
    plot(panel,{name:'正弦响应 · 输入幅值 1',xs:[0,.5,1,1.5,2],unit:'周期',ys:[-bound,0,bound],lines:[
      [t.map(v=>[v,Math.sin(v*tau)]),2,true],[t.map(v=>[v,h.gain*Math.sin(v*tau+h.phase*tau/360)]),0]],height:140});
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

export function strideLab(area){
  const {actions,panel,range,paint,watch}=base(area,'一条膝角指令里有两种频率');
  const cutoff=range('跟踪截止频率',2,30,.5,10,draw,' Hz');
  const delay=range('附加输出延迟',0,20,.5,5,draw,' ms');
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
  const {actions,panel,range,paint,watch}=base(area,'同一个回路，延迟最多还能加多少');
  const fg=range('增益交越频率',1,25,.5,10,draw,' Hz');
  const p=range('附加极点频率',5,40,1,10,draw,' Hz');
  const delay=range('回路总延迟',0,25,.5,5,draw,' ms');
  let reading='pm';
  const selectReading=value=>{reading=value;draw();};
  const pmButton=btn('读相位裕度',()=>selectReading('pm'));
  const gmButton=btn('读增益裕度',()=>selectReading('gm'));
  actions.append(pmButton,gmButton);
  for(const ms of [0,5,12.5,15])actions.append(btn(ms+' ms',()=>{delay.set(ms);draw();}));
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
    const bottom=Math.min(-270,90*Math.floor((point?.phase??-180)/90));
    plot(panel,{name:'环路幅值 · dB',log:true,xs,ys:grid(Math.floor(g.at(-1)[1]/20)*20,Math.ceil(g[0][1]/20)*20),
      guide:0,lines:[[g,0]],mark:point?[hz,point.mag]:undefined});
    plot(panel,{name:'环路相位 · °',log:true,xs,ys:grid(bottom,0,Math.round(-bottom/90)),
      guide:-180,lines:[[ph,1]],mark:point?[hz,point.phase,1]:undefined});
  }
  watch(draw);
}

export function sweepLab(area){
  const {actions,panel,paint,box,note}=base(area,'把一段 CSV 还原成两条曲线');
  const read=el('input');read.type='file';read.accept='.csv,text/csv';read.hidden=true;
  const results=el('div'),err=el('p',undefined,'response-error');err.setAttribute('role','alert');
  const download=el('a','下载示例 CSV');
  const demo=synthetic();
  download.href=URL.createObjectURL(new Blob([demo],{type:'text/csv'}));download.download='bode_input.csv';
  const save=btn('导出幅相表',()=>{
    const a=el('a');
    const output=['f_hz,gain_db,phase_deg,residual_ratio',...rows.map(({f,mag,phase,residual})=>[f,mag,phase,residual].join(','))];
    a.href=URL.createObjectURL(new Blob([output.join('\n')],{type:'text/csv'}));
    a.download='frequency_response.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  });
  let rows=[],label='',job=0;
  const details=el('details');details.append(el('summary','展开每个频点的计算结果'),results);
  actions.append(btn('选本地 CSV',()=>read.click()),btn('恢复示例',()=>{job++;load(demo,'合成数据');}),read,download,save);
  box.append(err,details);
  function draw(){
    if(!rows.length)return;
    const first=rows[0].f,last=rows.at(-1).f;
    const lo=rows.length>1?first:first/2,hi=rows.length>1?last:last*2;
    const xs=sample(lo,hi,5,true);
    const reference=rows.reduce((a,b)=>Math.abs(Math.log(b.f/10))<Math.abs(Math.log(a.f/10))?b:a);
    const worst=Math.max(...rows.map(s=>s.residual));
    paint([['读数频点',num(reference.f,4)+' Hz'],['幅值',num(reference.mag,3)+' dB'],['展开相位',num(reference.phase,2)+'°']],
      [['基波幅值',0],['基波相位',1]],label+' · '+rows.length+' 个频点，显示最接近 10 Hz 的点。最大相对残差 '+num(worst*100,2)+'%。'+(worst>.1?'有频段残差超过本练习的 10% 提醒线，请核对瞬态、噪声和限幅。':'结合原波形检查是否存在偏差。'));
    for(const [key,title,color] of [['mag','幅频 · dB',0],['phase','相频 · °',1]]){
      const values=rows.map(v=>v[key]),min=Math.min(...values),max=Math.max(...values);
      const step=key==='mag'?3:30;
      const ys=grid(Math.floor(min/step-.1)*step,Math.ceil(max/step+.1)*step);
      plot(panel,{name:title,xs,log:true,ys,points:true,lines:[[rows.map(s=>[s.f,s[key]]),color]],mark:[reference.f,reference[key],color]});
    }
  }
  function load(csv,name){
    rows=estimate(csv);label=name;err.textContent='';
    results.replaceChildren();
    table(results,[['Hz','dB','相位 / °','相对残差'],...rows.map(s=>[num(s.f,5),num(s.mag,3),num(s.phase),num(100*s.residual)+'%'])]);
    draw();
  }
  read.onchange=async()=>{
    const file=read.files[0];if(!file)return;
    const token=++job;
    try{
      if(file.size>8*1024*1024)throw Error('请选取 8 MB 以内的文件。');
      const csv=await file.text();
      if(job===token)load(csv,'本地文件');
    }catch(e){if(job===token)err.textContent=e.message+' 图中保留上次成功的结果。';}
    finally{read.value='';}
  };
  note.setAttribute('role','status');
  load(demo,'合成数据');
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
  const {actions,panel,range,paint,watch}=base(area,'阶跃到达后，读数走了多远');
  const tc=range('时间常数 τ',5,80,.5,16,draw,' ms');
  const delay=range('纯延迟',0,40,1,5,draw,' ms');
  const gain=range('稳态增益',.5,1.25,.05,1,draw);
  const at=range('游标时间',0,450,.5,21,draw,' ms');
  function seek(v){at.set(v);draw();}
  actions.append(...[1,2,3,5].map(n=>btn(n+'τ 后',()=>seek(delay.get()+n*tc.get()))),
    btn('复位',()=>{tc.set(16);delay.set(5);gain.set(1);seek(21);}));
  playback(actions,'慢放一次',5000,t=>seek(t*(delay.get()+5*tc.get())));
  function draw(){
    const time=tc.get(),d=delay.get(),k=gain.get(),t=at.get();
    const pct=u=>1-Math.exp(-Math.max(0,u-d)/time);
    const angle=u=>.2+.1*k*pct(u);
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
  const {actions,panel,range,paint,watch}=base(area,'角速度平滑后，换脚信号还剩多少');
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
