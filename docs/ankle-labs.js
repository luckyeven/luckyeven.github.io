import {DEG as d,clamp,pose,project,polygon,rods,forward,transmission,margins} from './ankle-math.js?v=ank1';
import {ankleFigure} from './ankle-figure.js?v=ank1';
import {bindB93} from './b93-lesson.js';

const ink='#294970',blue='#225db4',teal='#00796f',orange='#b94a10',red='#bb3546';
const fmt=(n,k=2)=>Number(n.toFixed(k)).toString().replace('-','−');
const pair=(v,k=2)=>'['+v.map(x=>fmt(x,k)).join(', ')+']';
const degrees=x=>fmt(x/d)+'°';
function el(tag,text,cls){
  const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;
}
const box=c=>el('div',undefined,c);
function btn(label,action,cls){
  const b=el('button',label,cls);b.type='button';b.onclick=action;return b;
}
function knob(name,min,max,step,unit,update){
  const root=el('label',undefined,'ak-range'),out=el('output'),bar=el('input');
  bar.setAttribute('aria-label',name);Object.assign(bar,{type:'range',min,max,step});
  root.append(el('span',name),out,bar);
  bar.oninput=()=>update(bar.valueAsNumber);
  return {root,set:n=>{bar.value=n;out.value=fmt(n,2)+unit;}};
}
function svg(tag,attrs={},text){
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  if(text!==undefined)node.textContent=text;return node;
}
const line=(x,y,x2,y2,stroke,width=1,dash='')=>svg('line',{x1:x,y1:y,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash||'none'});
const label=(x,y,value,fill=ink,size=12,align='middle')=>svg('text',{x,y,fill,'text-anchor':align,'font-size':size},value);
const point=(x,y,fill,r=4.5)=>svg('circle',{cx:x,cy:y,r,fill,stroke:'#fff','stroke-width':1.6});
const chart=(viewBox,title)=>svg('svg',{viewBox,role:'img','aria-label':title});
function metricRow(names){
  const root=box('ak-stats');
  const cells=names.map(n=>{const c=box('ak-stat'),v=el('strong');c.append(el('small',n),v);root.append(c);return v;});
  return {root,set:values=>values.forEach((n,i)=>cells[i].textContent=n)};
}
function mapChart(handle){
  const node=chart('0 0 388 251','俯仰与横滚工作区。虚线矩形为串联范围，绿线为耦合止挡。可用下方滑块调整姿态。');
  const X=p=>39+(p+60)*3.35,Y=r=>117-r*3.55;
  node.append(svg('rect',{x:39,y:Y(28),width:335,height:56*3.55,fill:'#eff3f8',rx:4}));
  // The raster is a visual guide at 1 degree. Every pointer request is solved exactly.
  const bands=['#d8e6fa','#c2daf6','#a2c6f1','#88b4e3','#f8d8ab','#f5c7c7'].map(()=>[]);
  for(let p=-60;p<40;p++)for(let r=-28;r<28;r++){
    const a=pose((p+.5)*d,(r+.5)*d);
    if(!a.reachable)continue;
    const k=!a.stop?5:!a.motor?4:a.condition<1.4?0:a.condition<1.75?1:a.condition<2.1?2:3;
    bands[k].push('M'+X(p).toFixed(2)+' '+Y(r+1).toFixed(2)+'h3.47v3.68h-3.47Z');
  }
  bands.forEach((v,i)=>node.append(svg('path',{d:v.join(''),fill:['#d8e6fa','#c2daf6','#a2c6f1','#88b4e3','#f8d8ab','#f5c7c7'][i]})));
  for(const p of [-60,-40,-20,0,20,40])node.append(line(X(p),Y(28),X(p),Y(-28),'#9aafc3',.5),label(X(p),233,p));
  for(const r of [-20,-10,0,10,20])node.append(line(X(-60),Y(r),X(40),Y(r),'#9aafc3',.5),label(31,Y(r)+4,r,ink,11,'end'));
  node.append(label(43,12,'横滚 r / °',ink,11,'start'),label(373,248,'俯仰 p / °',ink,11,'end'),
    svg('rect',{x:X(-50),y:Y(15),width:80*3.35,height:30*3.55,fill:'none',stroke:ink,'stroke-width':1.5,'stroke-dasharray':'5 4'}),
    svg('polygon',{points:polygon.map(([p,r])=>X(p/d)+','+Y(r/d)).join(' '),stroke:teal,fill:'none','stroke-width':2.2}));
  const cursor=svg('g');node.append(cursor);
  function change(e){
    const m=node.getScreenCTM();if(!m)return;
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
    handle(clamp((pt.x-39)/3.35-60,-60,40),clamp((117-pt.y)/3.55,-28,28));
  }
  node.onpointerdown=e=>{node.setPointerCapture(e.pointerId);change(e);};
  node.onpointermove=e=>{if(node.hasPointerCapture(e.pointerId))change(e);};
  return {node,mark:(a,b)=>{
    const x=X(a.p/d),y=Y(a.r/d);
    cursor.replaceChildren(line(x,Y(-28),x,y,blue,1,'3 3'),line(X(-60),y,x,y,blue,1,'3 3'));
    if(!a.stop){
      const u=X(b.p/d),v=Y(b.r/d);
      cursor.append(line(x,y,u,v,ink,1.6),point(u,v,b.valid?teal:orange,5.4));
    }
    cursor.append(point(x,y,a.valid?blue:red,6.3));
  }};
}
function animator(play,label,update,duration){
  let start,timer=0;
  function stop(){cancelAnimationFrame(timer);timer=0;play.textContent=label;}
  function step(now){
    const t=clamp((now-start)/duration,0,1);update(t);
    if(t>=1)stop();else timer=requestAnimationFrame(step);
  }
  play.onclick=()=>{if(timer){stop();return;}play.textContent='停止';start=performance.now();timer=requestAnimationFrame(step);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});return stop;
}
export function mechanismLab(area){
  const root=box('ak-lab'),nav=box('ak-buttons'),pairBox=box('ak-twin'),left=box('ak-panel'),right=box('ak-panel'),controls=box('ak-controls');
  const fig=ankleFigure(),numbers=metricRow(['电机 A','电机 B','止挡最小余量','G 条件数']);
  const note=box('ak-note'),badge=box('ak-badge'),foot=el('small'),explain=el('small','蓝色越深，条件数越大。粉色超出止挡，浅橙在止挡内但电机越界，浅灰无几何解。绿线为止挡，虚线为原矩形。底色按 1° 采样，边界以计算结果为准。');
  const fields=box('ak-checks');
  const pad=mapChart((x,y)=>set(x,y));
  pad.node.classList.add('ak-pad');
  left.append(badge,fig.svg,foot);right.append(el('strong','点选或拖动工作区'),pad.node,explain);
  pairBox.append(left,right);
  const pitch=knob('俯仰 p',-60,40,.1,'°',v=>set(v,r));
  const roll=knob('横滚 r',-28,28,.1,'°',v=>set(p,v));
  const orbit=knob('绕小腿观察',-180,180,1,'°',v=>{yaw=v;draw();});
  let p=-20,r=8,yaw=0,current;
  const play=btn('播放两轴运动',null,'ak-main');
  const stop=animator(play,'播放两轴运动',t=>{p=-12+24*Math.cos(t*2*Math.PI);r=12*Math.sin(t*4*Math.PI);draw();},8000);
  const projection=btn('采用投影点',()=>{const q=project(p*d,r*d);set(q[0]/d,q[1]/d);});
  nav.append(play,btn('站姿',()=>set(-.363/d,0)),btn('止挡切角',()=>set(20,11)),btn('电机越界',()=>set(30,0)),btn('无几何解',()=>set(25,12)),projection,btn('复位',()=>{yaw=0;set(-20,8);}));
  controls.append(pitch.root,roll.root,orbit.root);
  root.append(nav,pairBox,controls,fields,numbers.root,note);area.append(root);
  let pitchAxis;
  const ankle=bindB93(root,{title:'把脚板姿态放到教学机器人左踝上',joint:'left_ankle_roll',camera:'angle',
    focus:[0,.09,.135],distance:1.35,
    setup(model){pitchAxis=model.joints.find(j=>j.name==='left_ankle_pitch');draw();},
    note:'只把上图实线脚板的 p、r 传给教学机器人 URDF，按教学机器人各轴限位显示。两款机器的转轴和行程有差别。A/B 电机角、推杆长度和耦合止挡只适用于上面的 G1 算例。'});
  function set(x,y){stop();p=x;r=y;draw();}
  function draw(){
    pitch.set(p);roll.set(r);orbit.set(yaw);
    const a=pose(p*d,r*d),b=pose(...project(p*d,r*d));
    current=a;
    pad.mark(a,b);
    const shown=a.valid?a:b.valid?b:pose(0,0);
    projection.disabled=a.stop||!b.valid;
    fig.draw({...shown,yaw:yaw*d,elevation:.18,ghost:a.valid?null:[a.p,a.r]});
    const source=a.valid?'请求点':b.valid?'投影预览':'中立位参考';
    badge.textContent='G1 左踝 · '+source+'　'+degrees(shown.p)+' / '+degrees(shown.r);
    const pitchReading=pitchAxis?'左踝俯仰 '+degrees(clamp(shown.p,pitchAxis.lower,pitchAxis.upper))+'\n':'';
    ankle({angles:{left_ankle_pitch:shown.p,left_ankle_roll:shown.r},
      detail:pitchReading+'G1 '+source+' · 俯仰 '+degrees(shown.p)+' · 横滚 '+degrees(shown.r)});
    foot.textContent='A 短杆 '+fmt(shown.links[0].length*1000,2)+' mm　B 长杆 '+fmt(shown.links[1].length*1000,2)+' mm';
    left.dataset.state=a.valid?'ok':'warn';
    fields.replaceChildren(...[['两杆闭合',a.reachable],['机械止挡',a.stop],['电机行程',a.reachable?a.motor:null],['局部可逆',a.reachable?!!a.G&&a.sMin>1e-7&&a.sMax<1e5:null]].map(([s,ok])=>{
      const item=el('span',s+' · '+(ok===null?'未算':ok?'通过':'失败'));item.className=ok===null?'skip':ok?'pass':'fail';return item;
    }));
    numbers.set([...(a.u?a.u.map(degrees):['—','—']),degrees(Math.min(...margins(a.p,a.r))),Number.isFinite(a.condition)?fmt(a.condition,3):'—']);
    note.dataset.state=a.valid?'ok':'warn';
    if(a.valid){
      let info='';try{
        const fk=forward(a.u);info='由 A/B 角从中立位反求，迭代 '+fk.iterations+' 次得到 '+pair(fk.q.map(x=>x/d),3)+'°。';
      }catch{info='从中立位出发的数值正解未通过，请检查初值和装配分支。';}
      note.textContent='请求点通过本页几何检查。'+info+'只改脚板、让两电机停在零位，最大杆长误差会有 '+fmt(Math.max(...a.links.map(l=>Math.abs(l.reset)))*1000,4)+' mm。';
    }else{
      const why=!a.reachable?'曲柄圆与杆长球面不相交。':!a.stop?'至少一条机械止挡不等式被违反。':!a.motor?'曲柄超出角度范围，A 为 −47° 至 85°，B 为 −85° 至 47°。':'传动接近奇异。';
      note.textContent='拒绝请求。'+why+(b.valid?'绿点是最近的止挡投影 '+pair([b.p/d,b.r/d],3)+'°。图中读数仍对应请求，点击「采用投影点」再算。':'投影后仍未通过独立检查，不能直接采用。');
    }
  }
  draw();
  return ()=>{stop();return current;};
}

function region(node,data,wish){
  const limit=Math.max(80,...data.box.flat().map(Math.abs)),scale=Math.min(151/limit,104/Math.max(60,...data.box.map(v=>Math.abs(v[1]))));
  const xy=([x,y])=>[192+x*scale,138-y*scale],inside=data.fraction>=1;
  const marks=[];
  for(const t of [-60,-30,0,30,60]){
    const [x,y]=xy([t,t]);
    marks.push(line(x,30,x,246,t===0?ink:'#d8e4f1',t===0?1.2:.8),label(x,262,t));
    if(t!==0)marks.push(line(29,y,355,y,'#d8e4f1',.8),label(24,y+4,t,ink,11,'end'));
  }
  const [x,y]=xy(wish),[a,b]=xy(data.actual);
  node.replaceChildren(...marks,label(18,17,'τ roll / N·m',ink,12,'start'),label(366,282,'τ pitch / N·m',ink,12,'end'),
    svg('polygon',{points:data.box.map(v=>xy(v).join(',')).join(' '),fill:'#65c5ca',opacity:.35}),
    svg('polygon',{points:data.box.map(v=>xy(v).join(',')).join(' '),fill:'none',stroke:teal,'stroke-width':2.1}),
    line(192,138,x,y,red,1.7,'4 3'),line(192,138,a,b,blue,2.4),point(x,y,inside?'#fff':red,6),point(a,b,blue,4.8));
}
export function torqueLab(area,readPose){
  const root=box('ak-lab'),nav=box('ak-buttons'),twins=box('ak-twin'),left=box('ak-panel'),right=box('ak-panel');
  const graph=chart('0 0 378 286','运动中电机力矩上限经雅可比转置变成的踝力矩平行四边形');
  left.append(el('strong','踝端可用力矩'),graph,el('small','绿色边界为两电机各 ±25 N·m。蓝点为分配结果，红点为超出范围的请求。'));
  const read=metricRow(['请求 A / N·m','请求 B / N·m','共同缩放','两侧功率差']);
  const notes=box('ak-note'),lines=box('ak-values'),status=el('strong');
  const defaultPose=()=>pose(-20*d,8*d);
  let state=defaultPose(),p=50,r=30,v=.2,w=-.1,info='';
  const controls=box('ak-controls');
  const sliders=[['请求俯仰力矩',-75,75,1,' N·m',a=>p=a],['请求横滚力矩',-50,50,1,' N·m',a=>r=a],
    ['俯仰角速度',-2,2,.05,' rad/s',a=>v=a],['横滚角速度',-2,2,.05,' rad/s',a=>w=a]].map(([name,min,max,step,u,apply])=>{
      const item=knob(name,min,max,step,u,a=>{stop();apply(a);draw();});controls.append(item.root);return item;
    });
  const play=btn('播放姿态变化',null,'ak-main');
  const stop=animator(play,'播放姿态变化',t=>{
    info='';state=pose((-12+25*Math.sin(2*Math.PI*t))*d,11*d*Math.sin(4*Math.PI*t));draw();
  },7600);
  const select=(next,msg='')=>{stop();info=msg;if(next.valid)state=next;else info='上图请求未通过，保留此处原姿态。';draw();};
  nav.append(play,btn('带入上图姿态',()=>select(readPose())),btn('中立位',()=>select(pose(0,0))),btn('站姿',()=>select(pose(-.363,0))),
    btn('小负载',()=>{p=20;r=8;select(state);}),btn('复现超限',()=>{p=50;r=30;v=.2;w=-.1;select(defaultPose());}));
  right.append(status,lines);twins.append(left,right);root.append(nav,twins,read.root,controls,notes);area.append(root);
  function draw(){
    const tau=[p,r],vel=[v,w],data=transmission(state,tau,vel);
    region(graph,data,tau);sliders.forEach((s,i)=>s.set([p,r,v,w][i]));
    status.textContent='p = '+degrees(state.p)+'　r = '+degrees(state.r);
    const rows=[['G 第一行 · A',pair(state.G[0],4)],['G 第二行 · B',pair(state.G[1],4)],
      ['电机速度 rad/s',pair(data.rate,4)],['分配后电机 N·m',pair(data.limited,3)],['回算踝端 N·m',pair(data.actual,3)],
      ['两侧功率 W',fmt(data.pMotor,4)+' / '+fmt(data.pAnkle,4)],['等效刚度对角',pair([data.km[0][0],data.km[1][1]])],['刚度交叉项',fmt(data.km[0][1],3)],
      ['惯量对角 kg·m²',pair([data.inertia[0][0],data.inertia[1][1]],5)]];
    lines.replaceChildren(...rows.map(([k,x])=>{const row=box('ak-value');row.append(el('span',k),el('b',x));return row;}));
    read.set([fmt(data.motor[0],3),fmt(data.motor[1],3),fmt(data.fraction*100,2)+'%',fmt(Math.abs(data.pMotor-data.pAnkle),8)+' W']);
    const overload=data.fraction<1;
    notes.dataset.state=overload||info?'warn':'ok';
    notes.textContent=info+(overload?'按同一比例缩小两个电机力矩，保留踝端方向。':'两台电机都未越过演示上限。')+
      '本图只检查静态力矩。速度是独立的瞬时探针，与姿态播放速度无关。等效刚度取两电机各 14.25 N·m/rad。';
  }
  draw();
}
function replayPose([p,r,A,B]){
  const a=pose(p*d,r*d);
  return {p:p*d,r:r*d,links:a.links.map(({anchor},i)=>{
    const u=[A,B][i]*d,{center,arm,swing}=rods[i];
    return {center,anchor,u,tip:center.map((v,j)=>v+arm[j]*Math.cos(u)+swing[j]*Math.sin(u))};
  })};
}
export function replayLab(area,records){
  const root=box('ak-lab'),twins=box('ak-twin ak-replay'),nav=box('ak-buttons');
  const cards=['仅写脚板 PR','同时装配 PR 和 AB'].map((title,i)=>{
    const panel=box('ak-panel'),fig=ankleFigure(),summary=el('strong'),read=el('small');
    panel.append(el('strong',title),fig.svg,summary,read);twins.append(panel);
    return {fig,summary,read,samples:i?records.good:records.bad};
  });
  const trend=chart('0 0 680 137','0 到 200 毫秒内，两条推杆中最大的绝对杆长误差，单位毫米');
  const X=i=>52+3*i,Y=v=>107-v*8.7;
  for(const y of [0,5,10])trend.append(line(X(0),Y(y),X(200),Y(y),'#b9cbe0'),label(42,Y(y)+4,y,ink,12,'end'));
  for(const x of [0,50,100,150,200])trend.append(label(X(x),127,x));
  trend.append(label(6,12,'mm',ink,12,'start'),label(678,127,'ms',ink,12,'end'));
  cards.forEach((card,i)=>trend.append(svg('polyline',{points:card.samples.map((row,k)=>X(k)+','+Y(row[4])).join(' '),fill:'none',stroke:i?teal:red,'stroke-width':2.2})));
  const cursor=svg('g');trend.append(cursor);
  const play=btn('回放 200 ms',null,'ak-main');let index=0;
  const range=knob('仿真时刻',0,200,1,' ms',set);
  const stop=animator(play,'回放 200 ms',t=>{index=Math.round(t*200);draw();},8000);
  nav.append(play,btn('复位瞬间',()=>set(0)),btn('俯仰偏移峰值',()=>set(30)),btn('仿真末帧',()=>set(200)));
  root.append(nav,twins,trend,range.root,el('small','红线仅写 PR，绿线同步装配。横轴是仿真时间，播放已放慢。紫色虚线为初始目标。'));
  area.append(root);
  function set(i){stop();index=i;draw();}
  function draw(){
    range.set(index);
    cursor.replaceChildren(line(X(index),10,X(index),109,ink,1.2,'4 2'));
    cards.forEach(({fig,summary,read,samples},i)=>{
      const sample=samples[index];
      fig.draw({...replayPose(sample),yaw:-.18,elevation:.17,ghost:[-20*d,8*d]});
      summary.style.color=i?teal:red;
      summary.textContent='误差 '+fmt(sample[4],6)+' mm';
      read.textContent='p '+fmt(sample[0],3)+'°　r '+fmt(sample[1],3)+'°';
      cursor.append(point(X(index),Y(sample[4]),i?teal:red,4.8));
    });
  }
  draw();
}
