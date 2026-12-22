import {trace,scenarios,compare,readLog,exampleLogs,gaitFields,jointFields,maxBytes,faultPose,logAxis} from './diagnose-math.js?v=6';
import {cards,listing,table} from './gait.js?v=edit1';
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
const cases={
  mismatch:{
    title:'换到 MuJoCo 后，左膝跟着右膝摆',
    preview:'比较双膝目标。原设置依次写入右、左两个槽，对照组按名称还原左右膝。',
    symptom:'同一帧喂给两端，网络输出可以完全相同。若动作解码阶段把 [右膝, 左膝] 按 [左膝, 右膝] 写入，站直时几乎看不出差异，迈步才突然反相。',
    probe:'用左右不同的确定性动作绕开网络。固定默认角 0.42 rad，左右分别加减一条正弦。红线照抄槽 0，蓝线按名称取槽 1。把同样的检查沿观测、原始动作、解码目标、实际关节逐层做，找第一个不相同的张量。',
    limit:'把轴名、正方向和单位一起核对。这里仅比较目标角。若目标一致而反馈分叉，再查增益、传动、碰撞、步长和延迟。',
    link:['逐列查策略输入','policy-io#debug'],
    code:`source = ["R_KNEE_P", "L_KNEE_P"]
target = ["L_KNEE_P", "R_KNEE_P"]
raw = [0.28, 0.56]
assert len(set(source)) == len(source) == len(raw)
assert len(set(target)) == len(target) and set(target) == set(source)
aligned = [raw[source.index(name)] for name in target]
assert aligned == [0.56, 0.28]`
  },
  vibration:{
    title:'膝关节静止时反复振荡',
    preview:'把左膝的 0.42 rad 屈曲位定为偏移零点。切换两组增益，观察相对该位置的振荡。',
    symptom:'把命令固定，观察一次微小偏移能否自己衰减。此处每 5 ms 根据角度和角速度算一次反馈力矩，先限幅到 ±12 N·m，再等队列延迟后施加。延迟可能让原本用于刹车的力矩在关节反向后继续做正功。',
    probe:'实验给惯量 0.12 kg·m² 的单轴一个 0.02 rad 初始偏移，目标为零，队列初值为零。红线用 Kp=120、Kd=5，蓝线用 12 和 1.4。依次选 5、25、40、60 ms。看末段是否衰减，再看实际力矩有没有碰到上限。',
    limit:'这里延迟的是整个反馈力矩。若只延迟上层位置命令而本地 PD 使用即时反馈，结论会不同。该模型没有机械止挡、结构柔性或接触，超大位移只能解释为模型失稳。两组参数仅用于离线辨别原因。',
    link:['回到扫频与相位实验','bode#bode-lab'],
    code:`def trial(kp, kd, delay_ms):
    assert delay_ms in range(5, 61, 5)
    q, v, queue = 0.02, 0.0, [0.0] * (delay_ms // 5)
    for _ in range(200):
        queue.append(max(-12, min(12, -kp*q - kd*v)))
        v += 0.005 * queue.pop(0) / 0.12
        q += 0.005 * v
    return q
print(trial(120, 5, 25), trial(12, 1.4, 25))`
  },
  start:{
    title:'从站立切到行走，第一拍就往前冲',
    preview:'假设这一路目标控制零位附近的左髋俯仰。模型只显示历史残留带来的额外目标角。',
    symptom:'先分清起步瞬间的目标突跳和持续失衡。这个实验只保留上一回合的四帧关节偏差，新读数都为零。一个取五帧平均的线性策略示例把旧状态传到了新回合。',
    probe:'当前帧加四帧历史，间隔 20 ms。红线保留旧缓冲，蓝线按本例复位约定用当前帧填满。输出取五帧偏差均值乘 1 rad⁻¹，再按 0.25 rad 缩放。把残留调成 0.4 rad，第一拍会多出 0.08 rad，80 ms 后偏差消失。',
    limit:'真实策略要按训练时的历史、上次动作、隐藏状态及延迟队列方式复位。若差异持续数秒，还须查重心、支撑脚、动作交接和命令斜坡。这里没有模拟跌倒。',
    link:['看历史帧排列','policy-io#tensor'],
    code:`from collections import deque
for initial in (0.4, 0.0):
    history = deque([initial] * 5, maxlen=5)
    for t in range(0, 100, 20):
        history.append(0.0)
        print(t, 0.25 * sum(history) / 5)`
  },
  yaw:{
    title:'直行正常，却不肯原地转向',
    preview:'将偏航速度命令按 20 ms 梯形积分，显示期望朝向。两组惩罚开关共用同一条命令，实验没有预测实际转向。',
    symptom:'给定平移为零、偏航非零的命令。若站立约束只检查平移速率，转弯时也会惩罚迈步。让同一帧命令同时经过两种判定，观察开关重叠的区间。',
    probe:'红线只检查平移速度是否低于 0.06 m/s，蓝线还要求偏航角速度的绝对值小于 0.12 rad/s。1 表示站立惩罚生效。偏航峰值降到 0.1 rad/s 时，两条线重合，小幅转向被判为站立。',
    limit:'本实验只显示掩码。还应分桶统计转向样本、检查命令坐标系、航向控制器覆盖及奖惩贡献，并用相同种子做训练消融。',
    link:['速度命令采样与奖励','train-gait#commands'],
    code:`from math import hypot
def standing(vx, vy, wz):
    return hypot(vx, vy) < 0.06 and abs(wz) < 0.12
assert standing(0, 0, 0)
assert not standing(0, 0, -0.45)
assert not standing(0.1, 0, 0)`
  },
  amp:{
    title:'AMP 判别准确率很高，步态仍不自然',
    preview:'假设第 1、2 列依次表示左膝、左髋俯仰。原设置把髋读数放到了膝上。三维只比较这一对输入，分类准确率仍用原始读数计算。',
    symptom:'先做最容易被忽略的空白对照。把完全相同的动作送进专家和策略两条预处理管线，检查能否仅凭数据格式把两边分开。',
    probe:'每个样本是一对相同的膝、髋读数，两轴在同一扰动上加不同的偏置。专家首列为膝，红线的策略首列误用髋，蓝线换回膝。用“首列大于零就判为专家”这一条规则累计正确率。默认间距下，100 对样本中这条规则的最终准确率为 97%，对齐后为 50%。',
    limit:'两边样本完全相同时，确定性二分类器在配对平衡集上只能命中一半。真实训练没有固定的理想准确率。继续核对刚体名、局部坐标、四元数、帧间隔与归一化，使用保留动作集复测。',
    link:['判别器与历史窗口','ppo-amp#simulation'],
    code:`from math import sin, cos
def score(gap):
    hits = [0, 0]
    for i in range(100):
        s = .12*sin(2.415*i) + .05*cos(5.22*i)
        knee, hip = s + gap/2, s - gap/2
        for j, first in enumerate((hip, knee)):
            hits[j] += int(knee > 0) + int(first <= 0)
    return [h / 200 for h in hits]
print(score(.32))`
  },
  bus:{
    title:'接入第六台电机后，有一路不再更新',
    symptom:'抓包上发送还在增加，但某个 ID 的接收计数停了。先离线统计收发 ID、周期和时间戳。如果只是单个 ID 消失，优先核对 ID 冲突、解析过滤、总线分组和供电，再检验带宽假设。',
    probe:'这里模拟每周期每台电机各一帧请求和一帧应答。第 11 个周期从 5 台变 6 台。假设每帧平均占线 90 μs，每 1 ms 的需求就从 900 变成 1,080 μs。红线看单通道未服务完的时间，蓝线看均分到两条独立通道后最忙的一路。',
    limit:'单帧时长应来自实测或完整位预算。这里只算连续工作量积压，未模拟有限缓冲、仲裁、错误帧和重传，无法预测先丢哪个 ID。总线未满也可能因突发而超期。',
    link:['核算 CAN 与 CAN-FD 占用','toolkit#can'],
    code:`single = split = 0
for motors in [5]*10 + [6]*30:
    single = max(0, single + motors*2*90 - 1000)
    split = max(0, split + ((motors+1)//2)*2*90 - 1000)
print(single / 1000, split / 1000)  # ms`
  },
  ankle:{
    title:'并联踝目标正确，脚板却反向转动',
    preview:'用 G1 算例正解得到的俯仰和横滚驱动教学机器人左踝。两台电机的 A、B 角仅用于 G1 计算，教学机器人按自身等效轴与限位显示。',
    symptom:'两台电机都有角度解，单轴限位也通过了，脚板却往反方向走。只看张量维数发现不了电机名字写反。',
    probe:'按并联踝课的 G1 左踝几何，脚板从中立位走到负俯仰和正横滚再返回。先做逆解得到 A、B。红线把两轴互换后求正解，蓝线按名称还原。默认峰值处，期望俯仰 −20°，互换后约为 +19.13°。',
    limit:'假定零点与方向已标定。这里检查单一装配分支的静态运动学，不含驱动闭环或碰撞。目标还需逐步验证工作区、速度、力矩和足底接触，右踝另做标定。',
    link:['核对 SDK 槽位与 PR、AB','parallel-ankle#implementations'],
    code:`# 本例假设左侧两个槽按 B、A 排列
motor = {"A": 0.60617, "B": -0.37519}
slot_name = {4: "B", 5: "A"}
slots = {i: motor[name] for i, name in slot_name.items()}
assert slots == {4: -0.37519, 5: 0.60617}
readback = {name: slots[i] for i, name in slot_name.items()}
assert readback == motor`
  }
};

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

// Keep a single stage on the case page. Moving it preserves the camera and
// avoids opening an independent WebGL context for each playback.
function faultViewer(){
  const host=box('dg-region'),note=box('dg-note');
  const names=['原设置','对照组'];
  let active,aligned=false;
  const bar=choices(host,names,i=>{aligned=!!i;draw();});
  host.append(note);
  const update=bindB93(host,{title:'故障帧回放',note:'未给出角度的关节保持零位。限位只影响画面，图表保留原始值。'});
  function draw(){
    const {id,row}=active;
    if(!row)return;
    const pose=faultPose(id,row,aligned);
    const detail=id==='yaw'?'命令积分 '+show(pose.rot[2])+' rad，站立开关 '+row[1]+' / '+row[2]:
      names[+aligned]+' · '+(id==='amp'?'样本 '+row[0]:row[0]+' ms')+' · '+show(pose.angles[pose.joint])+' rad';
    update({...pose,detail});
  }
  const start=location.hash.slice(1);
  return (id,root,toolbar)=>{
    const item={id};
    function activate(){
      if(active===item)return;
      active?.toggle.setAttribute('aria-pressed','false');
      active?.toggle.classList.remove('dg-primary');
      active=item;
      item.toggle.setAttribute('aria-pressed','true');
      item.toggle.classList.add('dg-primary');
      note.textContent=cases[id].preview;
      bar.style.display=id==='yaw'?'none':'';
      root.append(host);
      draw();
    }
    item.toggle=button('教学机器人三维对照',()=>{activate();host.scrollIntoView({block:'nearest'});});
    item.toggle.setAttribute('aria-pressed','false');
    toolbar.append(item.toggle);
    if(id===(cases[start]?.preview?start:'mismatch'))activate();
    window.addEventListener('hashchange',()=>{if(location.hash==='#'+id)activate();});
    return row=>{item.row=row;if(item===active)draw();};
  };
}

function faultPlot(id,area,viewer){
  const s=scenarios[id],root=box('dg-lab'),head=box('dg-bar'),knob=create('label',undefined,'dg-knob');
  const [name,unit,min,max,step,initial]=s.knob,control=create('input'),output=create('output');
  Object.assign(control,{type:'range',min,max,step,value:initial});
  control.setAttribute('aria-label',name);
  knob.append(create('span',name),output,control);
  head.append(knob,button('还原参数',()=>{control.value=initial;refresh();}));
  root.append(head,create('strong',s.value+' · 合成对照'));
  const slot=box('dg-region');
  const chart=player(root,s.value,cases[id].preview?viewer(id,slot,head):undefined);
  let data;
  const names=[s.x,'原设置','对照组',...s.extra];
  const labels=[[s.x==='ms'?'时刻':'索引',s.x],['原设置',s.unit],['对照组',s.unit]];
  chart.bar.append(button('最大差异',()=>chart.go(data.peak)));
  const sample=box('dg-data');
  const detail=create('details',undefined,'dg-details');
  detail.append(create('summary','对照前后逐帧数据'),p('下表取最大差异附近的帧。完整数据按当前滑块值生成。'),
    sample,button('保存这组 CSV',()=>offerCSV([names.map((v,i)=>i===1||i===2?v+' '+s.unit:v),...data.rows].map(row=>row.join(',')).join('\n')+'\n',id+'.csv')));
  function refresh(){
    const value=control.valueAsNumber;
    output.value=show(value)+' '+unit;
    data=trace(id,value);
    const {rows,peak}=data;
    const start=Math.max(0,Math.min(peak-2,rows.length-5));
    sample.replaceChildren();
    table(sample,[names,...rows.slice(start,start+5).map(row=>row.map(v=>show(v,6)))]);
    chart.reset(rows,labels,i=>{
      const r=rows[i];
      return '差值（原 − 对照） '+show(r[1]-r[2])+' '+s.unit+'　'+s.extra.map((v,k)=>v+'　'+show(r[k+3])).join(' / ');
    },peak,s.step);
  }
  control.oninput=refresh;
  root.append(slot,detail);
  area.append(root);
  refresh();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)chart.stop();});
}
export function renderFaults({section,link,meta}){
  meta.append(link('问题索引','#symptoms'),link('双日志对照','read.html?course=acceptance#simulation'));
  const intro=section('symptoms','从出问题的那一帧查起');
  intro.append(p('在两份离线记录中定位首次分叉，依次比较命令、观测各列、策略动作、关节目标和力矩。若分叉前已有丢帧，优先排查时序。'),
    p('下面七组数据都是可调的教学构造，每组只检验一种假设。红色虚线为原设置，蓝色实线为对照。点「最大差异」定位两条曲线相距最远的第一帧。对照结果不能直接认定为真实故障原因或上机参数。'));
  cards(intro,link,Object.entries(cases).map(([id,c],i)=>[(i+1)+' · '+c.title,'#'+id]));
  const viewer=faultViewer();
  for(const [id,c] of Object.entries(cases)){
    const area=section(id,c.title);
    area.append(p(c.symptom),p(c.probe));
    faultPlot(id,area,viewer);
    area.append(h('复算与排除其他原因'),p(c.limit));
    listing(area,'Python 3 · 离线核对关键一步',c.code);
    cards(area,link,[[c.link[0],'read.html?course='+c.link[1]],['返回问题索引','#symptoms']]);
  }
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
