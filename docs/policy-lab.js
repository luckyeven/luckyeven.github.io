import {comparison} from './b93-transfer.js?v=6';
import {names,fields,q0,start,tick,span,offset,locate,encode,model,bias,forward} from './policy-math.js?v=obs1';
import {poseFigure} from './policy-figure.js?v=obs1';

const f=(n,d=3)=>Number(n.toFixed(d)).toString().replace('-','−');
function el(tag,text,cls){
  const item=document.createElement(tag);
  if(cls)item.className=cls;
  if(text!==undefined)item.textContent=text;
  return item;
}
const box=cls=>el('div',undefined,cls);
function button(s,action,cls){
  const b=el('button',s,cls);b.type='button';b.onclick=action;return b;
}
function select(label,options,value,action){
  const s=el('select');s.setAttribute('aria-label',label);
  for(const [key,text] of options)s.add(new Option(text,String(key)));
  s.value=String(value);s.onchange=()=>action(s.value);return s;
}
function range(label,min,max,step,unit,change){
  const wrap=el('label',undefined,'pt-range'),v=el('output'),input=el('input');
  Object.assign(input,{type:'range',min,max,step});input.setAttribute('aria-label',label);
  const set=x=>{input.value=x;v.value=f(x,4)+' '+unit;};
  input.oninput=()=>change(input.valueAsNumber);
  wrap.append(el('span',label),v,input);return {wrap,input,set};
}
function matrixTable(headers){
  const wrap=box('study-table pt-table'),grid=el('table');
  const row=grid.createTHead().insertRow();
  headers.forEach(t=>{const n=el('th',t);n.scope='col';row.append(n);});
  const body=grid.createTBody();wrap.append(grid);
  const add=values=>{const tr=body.insertRow();return values.map(v=>{const c=tr.insertCell();if(typeof v==='object')c.append(v);else c.textContent=v;return c;});};
  return {wrap,add};
}
function stats(labels){
  const panel=box('pt-stats'),values=[];
  for(const label of labels){
    const pair=box('pt-stat'),v=el('strong');values.push(v);pair.append(el('span',label),v);panel.append(pair);
  }
  return {panel,set:a=>a.forEach((item,i)=>values[i].textContent=item)};
}
function graph(){
  const svg=(tag,attrs,text)=>{
    const s=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))s.setAttribute(k,v);
    if(text!==undefined)s.textContent=text;
    return s;
  };
  const chart=svg('svg',{viewBox:'0 0 212 224',role:'img','aria-label':'Actor 五层数值节选。中央节点跟踪选中通道，连线只画部分连接。'});
  const X=i=>80+28*i,Y=l=>17+l*47;
  const layers=[],dots=[];
  for(let l=0;l<4;l++)for(let i=0;i<5;i++)for(let k=0;k<5;k++){
    const central=i===2&&k===2;
    chart.append(svg('path',{d:'M'+X(i)+' '+Y(l)+'L'+X(k)+' '+Y(l+1),stroke:central?'var(--nn-front)':'var(--nn-border)','stroke-width':central?2.4:.75,opacity:central?1:.62,class:central?'pt-wire':''}));
  }
  for(let l=0;l<5;l++){
    const caption=svg('text',{x:5,y:Y(l)+4,fill:'var(--nn-ink)','font-size':13,'font-weight':650});chart.append(caption);layers.push(caption);
    const nodes=[];
    for(let i=0;i<5;i++){
      const circle=svg('circle',{cx:X(i),cy:Y(l),r:i===2?8:5.3,stroke:i===2?'var(--nn-front)':'var(--nn-neutral)','stroke-width':i===2?1.8:.8});
      const title=svg('title',{});circle.append(title);chart.append(circle);nodes.push({circle,title});
    }
    dots.push(nodes);
  }
  return {chart,update:(r,col,j)=>{
    [r.x,r.h1,r.h2,r.h3,r.raw].forEach((values,l)=>{
      layers[l].textContent=(l===0?'x ':l===4?'μ ':'h'+l+' ')+values.length;
      dots[l].forEach(({circle,title},i)=>{
        const k=((l?j:col)+i-2+values.length)%values.length,n=values[k];
        circle.setAttribute('fill',n===0?'var(--nn-panel)':'var(--nn-front)');
        circle.setAttribute('stroke-dasharray',n<0?'3 2':'none');
        circle.setAttribute('fill-opacity',n===0?1:.24+Math.min(.76,Math.abs(n)*1.3));
        title.textContent='['+k+'] = '+f(n,5);
      });
    });
  }};
}
const stageTitles=['读数','编码','堆历史','前向','解码','积分','反馈'];
export function mountPolicy({flow,inputs,trace,neuron,output,debug}){
  let H=8,j=9,S=start(),past=[],t=0,r,stage=1,sub=0,timer=null,mode='',view=0,resume=null;
  let column=offset(3,H,j),unit=j,problem='frame';
  const root=box('pt-shell'),toolbar=box('pt-toolbar'),paths=box('pt-stages'),scene=box('pt-scene');
  const clock=el('strong'),hint=box('pt-caption'),text=box('pt-explain');
  const reset=()=>{stop();S=start();past=[];t=0;j=9;unit=9;view=0;stage=1;sub=0;column=offset(3,H,j);problem='frame';refresh();};
  const chooseJoint=n=>{j=n;unit=j;column=offset(3,H,j);stage=1;sub=0;stop();refresh();};
  const joint=select('跟踪关节',names.map((s,i)=>[i,s+' · '+i]),j,v=>chooseJoint(+v));
  const length=select('历史长度',[[8,'8 帧 · 768 维'],[3,'3 帧 · 288 维']],H,v=>{H=+v;reset();});
  const play=button('播放一拍',()=>{if(timer){clearTimeout(timer);timer=null;display();}else if(resume){resume();}else run('once');},'pt-primary');
  const cycle=button('连播 8 拍',()=>{stop();run('eight');});
  const next=button('推进 20 ms',()=>{stop();advance();stage=0;refresh();});
  toolbar.append(clock,joint,length,button('复位',reset));
  const tabs=stageTitles.map((label,i)=>button(label,()=>{stop();stage=i;sub=0;display();}));
  paths.append(...tabs);
  const avatar=box('pt-pose'),person=poseFigure(),poseLabel=el('strong');
  const angle=button('侧视',()=>{view=view?0:.87;angle.textContent=view?'斜前视':'侧视';drawPose();});
  const top=box('pt-heading');top.append(poseLabel,angle);
  const legendB93=el('small','橙色为所选关节 · 青虚线为目标');
  avatar.append(top,person.svg,legendB93);
  const sendPose=comparison(person.svg,angle,legendB93);
  const stripes=box('pt-fields'),rowHead=box('pt-heading');
  const historyCaption=el('small');rowHead.append(el('strong','六项观测'),historyCaption);stripes.append(rowHead);
  const groups=fields.map(([key,name,n,color],k)=>{
    const item=button('',()=>{stop();column=offset(k,H,[2,0,0,j,j,j][k]);stage=k<3?0:1;sub=0;refresh();},'pt-field');
    item.style.setProperty('--term','var(--pt-field-'+k+','+color+')');
    const nameTag=el('b',name),num=el('strong'),index=el('small'),trail=box('pt-trail');
    item.append(nameTag,trail,index,num);stripes.append(item);return {item,trail,num,index};
  });
  const activeCell=el('div',undefined,'pt-active');stripes.append(activeCell);
  const mlp=box('pt-actor'),net=graph(),pred=el('strong');
  mlp.append(el('strong','Actor · 三个 ELU 隐藏层'),net.chart,pred);
  scene.append(avatar,stripes,mlp);
  const summary=stats(['动作 a','目标角 rad','首步力矩 N·m','20 ms 后 rad']);
  const nav=box('pt-toolbar');nav.append(play,button('下一步',()=>{stop();if(stage===6){advance();stage=0;refresh();}else if(stage===5&&sub<3){sub++;display();}else{sub=0;stage++;display();}}),next,cycle,
    button('屈膝回放',()=>{reset();S.q[9]=1.18;S.dq[9]=0;view=.87;refresh();run('bend');}),
    button('命令阶跃',()=>{reset();S.command=[0,0,0];column=offset(2,H,0);refresh();run('command');}));
  hint.append(nav,text);root.append(toolbar,paths,scene,summary.panel,hint);flow.append(root);
  const knobs=box('pt-controls'),presets=box('pt-toolbar'),readout=el('div',undefined,'pt-note');
  const rad=Math.PI/180;
  const bindings=[
    ['前进 vx*',-1,1.6,.05,'m/s',()=>S.command[0],v=>S.command[0]=v,2,0],
    ['左移 vy*',-.8,.8,.05,'m/s',()=>S.command[1],v=>S.command[1]=v,2,1],
    ['转向 ωz*',-1.2,1.2,.05,'rad/s',()=>S.command[2],v=>S.command[2]=v,2,2],
    ['陀螺仪 ωz',-1.5,1.5,.01,'rad/s',()=>S.omega[2],v=>S.omega[2]=v,0,2],
    ['横滚角',-35,35,1,'°',()=>S.roll/rad,v=>S.roll=v*rad,1,1],
    ['俯仰角',-35,35,1,'°',()=>S.pitch/rad,v=>S.pitch=v*rad,1,0],
    ['所选关节角 q',-2,2,.001,'rad',()=>S.q[j],v=>S.q[j]=v,3],
    ['所选关节速度 dq',-10,10,.01,'rad/s',()=>S.dq[j],v=>S.dq[j]=v,4]
  ];
  const sliders=bindings.map(([label,min,max,step,u,get,set,k,c])=>{
    const knob=range(label,min,max,step,u,v=>{stop();set(v);column=offset(k,H,c??j);stage=1;sub=0;refresh();});
    knobs.append(knob.wrap);return ()=>{const a=get();knob.input.min=Math.min(a,min);knob.input.max=Math.max(a,max);knob.set(a);};
  });
  const joint2=select('调节关节',names.map((s,i)=>[i,s+' · '+i]),j,v=>chooseJoint(+v));
  presets.append(joint2);
  for(const [s,c] of [['零命令',[0,0,0]],['向前走',[.8,0,0]],['原地左转',[0,0,.8]],['边走边转',[.8,.1,.3]]]){
    presets.append(button(s,()=>{stop();S.command=c.slice();column=offset(2,H,c[2]?2:0);stage=0;sub=0;refresh();}));
  }
  presets.append(button('推进一拍',()=>next.click()),button('重置读数',reset));
  inputs.append(presets,knobs,readout);
  const label=el('strong'),offsetNote=box('pt-note'),grid=box('pt-grid'),legend=box('pt-legend');
  const cursor=range('模型输入列',0,767,1,'',v=>{stop();column=v;stage=2;sub=0;refresh();});
  const jump=box('pt-toolbar');
  for(const [s,k,c] of [['命令 vx',2,0],['关节位置',3],['关节速度',4],['上次动作',5]]){
    jump.append(button(s,()=>{stop();column=offset(k,H,c??j);stage=2;sub=0;refresh();}));
  }
  jump.append(button('上一拍同一项',()=>{stop();const loc=locate(column,H);column=offset(loc.k,H,loc.j,(loc.lag+1)%H);stage=2;sub=0;refresh();}));
  trace.append(jump,label,cursor.wrap,grid,legend,offsetNote);
  const unitSlider=range('第一层神经元',0,511,1,'',v=>{stop();unit=v;renderNeuron();});
  const mult=el('div',undefined,'pt-equation'),dot=box('pt-sums'),activation=box('pt-note');
  neuron.append(unitSlider.wrap,mult,dot,activation);
  const jointTable=matrixTable(['编号与关节','q','q − q₀','dq','上次 a','均值 μ','本次 a','目标角','首步力矩']);
  const jointCells=names.map((name,n)=>jointTable.add([button(n+' '+name,()=>chooseJoint(n)),...Array(8).fill('')]));
  const details=el('details');details.append(el('summary','展开全部 29 个动作，点名称切换跟踪关节'),jointTable.wrap);
  const subTable=matrixTable(['起点','q (rad)','dq (rad/s)','PD 请求','限幅后 N·m','末端 q']);
  const stepCells=[0,1,2,3].map(k=>subTable.add([k*5+' ms',...Array(5).fill('')]));
  const stepLead=box('pt-equation');output.append(stepLead,subTable.wrap,details);
  const issue=select('故障类型',[['frame','按整帧拼接'],['reverse','把时间倒过来'],['swap','交换左右膝的位置'],['absolute','忘记减默认角'],['deg','把相对角写成度'],['rate','用指令替换陀螺仪读数']],problem,v=>{stop();problem=v;renderBug();});
  const diff=stats(['发生变化的列','首个差异列','最大 |Δμ|','最大 |Δ目标| rad']);
  const reason=box('pt-note'),panel=box('pt-toolbar');panel.append(issue,button('向前推 3 拍',()=>{stop();for(let i=0;i<3;i++)advance();stage=0;refresh();}),button('恢复示例',reset));
  debug.append(panel,diff.panel,reason);

  function describe(i){
    const {k,j:c,lag}=locate(i,H),[,name,,color,channels,u]=fields[k];
    const unit=k===2?(c===2?'rad/s':'m/s'):u;
    return {key:k,label:name+' · '+channels[c],color:'var(--pt-field-'+k+','+color+')',unit,age:lag?'t−'+lag:'t',lag};
  }
  function renderGrid(){
    const info=describe(column);
    label.textContent='x[0, '+column+'] = '+f(r.x[column],6)+'　'+info.label+'　'+info.age+'　'+info.unit;
    label.style.color=info.color;
    cursor.input.max=96*H-1;cursor.set(column);
    const {k,j:c,lag}=locate(column,H),width=fields[k][2],first=span(k,H);
    offsetNote.textContent='列号 = '+first+' + '+(H-1-lag)+' × '+width+' + '+c+' = '+column+
      '。这是该项第 '+(H-lag)+' 个时间槽，'+(lag>t?'复位时用首个样本补齐。':'对应第 '+(t-lag)+' 拍。')+
      ' 这组字段占 ['+first+', '+span(k+1,H)+')。';
    if(grid.children.length!==r.x.length){
      grid.replaceChildren();legend.replaceChildren();
      fields.forEach(([,name,,color],a)=>{
        const chip=el('span',name+' '+span(a,H)+'–'+(span(a+1,H)-1));chip.style.color='var(--pt-field-'+a+','+color+')';legend.append(chip);
      });
      r.x.forEach((_,i)=>{
        const cell=button('',()=>{stop();stage=2;sub=0;column=i;refresh();},'pt-cell');
        cell.tabIndex=-1;
        cell.onkeydown=e=>{
          const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-24,ArrowDown:24}[e.key];if(!delta)return;
          e.preventDefault();const dest=grid.children[i+delta];if(dest){dest.click();dest.focus();}
        };
        grid.append(cell);
      });
    }
    r.x.forEach((v,i)=>{
      const cell=grid.children[i],desc=describe(i);
      cell.style.setProperty('--term',desc.color);
      cell.style.setProperty('--intensity',.17+.83*Math.min(Math.abs(v),1));
      cell.classList.toggle('pt-neg',v<0);cell.tabIndex=i===column?0:-1;
      cell.setAttribute('aria-pressed',String(i===column));
      cell.title='x['+i+'] '+desc.label+' '+desc.age+' = '+f(v,5);cell.setAttribute('aria-label',cell.title);
    });
  }
  function renderNeuron(){
    unitSlider.set(unit);
    const weights=model(H)[0][unit],term=weights[column]*r.x[column];
    mult.textContent='W₁['+unit+', '+column+'] × x['+column+'] = '+f(weights[column],6)+' × '+f(r.x[column],6)+' = '+f(term,7);
    dot.replaceChildren();
    const sums=fields.map((field,k)=>{
      let sum=0;for(let i=span(k,H);i<span(k+1,H);i++)sum+=weights[i]*r.x[i];return sum;
    });
    const bound=Math.max(1e-9,...sums.map(Math.abs));
    sums.forEach((n,k)=>{
      const bar=box('pt-track'),fill=el('i'),row=box('pt-sum');
      Object.assign(fill.style,{width:Math.abs(n)/bound*50+'%',left:(n<0?50+n/bound*50:50)+'%',background:'var(--pt-field-'+k+','+fields[k][3]+')'});
      bar.append(fill);row.append(el('span',fields[k][1]),bar,el('b',f(n,6)));dot.append(row);
    });
    activation.textContent='六组乘积合计 '+f(sums.reduce((a,b)=>a+b,0),6)+'，偏置 '+f(bias(0,unit))+'。相加得到 z['+unit+'] = '+f(r.z[unit],6)+'，通过 ELU 后 h₁['+unit+'] = '+f(r.h1[unit],6)+'。'+(r.z[unit]>=0?'非负，原样通过。':'负数，计算 exp(z) − 1。');
  }
  function renderBug(){
    issue.value=problem;
    const x=encode(r.rows,problem),bad=forward(x);
    const first=x.findIndex((v,i)=>Math.abs(r.x[i]-v)>1e-10);
    const changed=x.filter((v,i)=>Math.abs(r.x[i]-v)>1e-10).length;
    const peak=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
    diff.set([changed,first===-1?'无':first,f(peak(bad.raw,r.raw),6),f(peak(bad.target,r.target),6)]);
    reason.textContent=first<0?'本次两个向量碰巧一样。首拍历史全部相同，或两个被交换的值相等时，错误可能藏起来。推进 3 拍或让两侧读数不同，再查一次。':
      '形状仍为 [1, '+x.length+']。x['+first+'] 应读 '+describe(first).label+'（'+describe(first).age+'），正确值 '+f(r.x[first],6)+'，错误值 '+f(x[first],6)+'。'+names[j]+' 的动作均值从 '+f(r.raw[j],5)+' 变为 '+f(bad.raw[j],5)+'。错误分支只做对照，不写入历史。';
  }
  function drawPose(){
    const q=stage===6?r.q_next:stage===5?r.steps[sub].afterQ:S.q;
    sendPose(q,j);
    person.draw({q,target:r.target,j,roll:S.roll,pitch:S.pitch,view});
    angle.textContent=view?'斜前视':'侧视';
    poseLabel.textContent=names[j]+' '+f(q[j])+' rad';
  }
  function display(){
    clock.textContent='第 '+t+' 拍 · '+(t*20)+' ms';
    root.dataset.stage=String(stage);root.classList.toggle('pt-running',!!timer);
    tabs.forEach((tab,n)=>tab.setAttribute('aria-pressed',String(n===stage)));
    play.textContent=timer?'暂停':resume?'继续播放':'播放一拍';
    drawPose();
    const step=r.steps[sub],i=offset(3,H,j);
    const lines=[
      '读数　陀螺仪测到 ωz = '+f(S.omega[2])+' rad/s。命令希望以 '+f(S.command[2])+' rad/s 转向。两者分别进入 x['+offset(0,H,2)+'] 和 x['+offset(2,H,2)+']。',
      '编码　'+names[j]+'实测 '+f(S.q[j],5)+'，减去默认角 '+f(q0[j])+'，得到 '+f(r.now.pos[j],5)+' rad。它占最新位置块的第 '+j+' 列（从 0 开始）。',
      '堆历史　'+H+' 帧按字段展开。当前'+names[j]+'位置在 x['+i+']。'+(past.length===0?'复位首拍，各时间槽暂时相同。':'每个字段左移一格，最右边写入新样本。'),
      '前向　从 x['+column+'] 看第一层第 '+j+' 号神经元。z = '+f(r.z[j],5)+'，ELU 输出 '+f(r.h1[j],5)+'。经过后面三次矩阵乘法，μ['+j+'] = '+f(r.raw[j],5)+'。',
      '解码　先把 '+f(r.raw[j],5)+' 限到 [−1, 1]，再算 '+f(q0[j])+' + 0.25 × ('+f(r.action[j],5)+') = '+f(r.target[j],5)+' rad。',
      '积分　子步 '+(sub+1)+'/4，目标保持 '+f(r.target[j],5)+' rad。当前力矩 '+f(step.tau[j],4)+' N·m，'+(5*(sub+1))+' ms 时角度 '+f(step.afterQ[j],5)+' rad。',
      '反馈　下一拍 x['+i+'] 将变为 '+f(r.q_next[j]-q0[j],5)+'。本次动作 '+f(r.action[j],5)+' 将进入 x['+offset(5,H,j)+']。'+(timer?'即将自动推进 20 ms。':'点击「推进 20 ms」提交这一拍。')
    ];
    text.textContent=(timer&&mode==='command'?'前进命令 '+f(S.command[0])+' m/s　':'')+lines[stage];
    stepCells.forEach((cells,s)=>cells[0].parentElement.classList.toggle('pt-current',stage===5&&s===sub));
  }
  function refresh(){
    r=tick(S,past,H);joint.value=joint2.value=String(j);length.value=String(H);
    historyCaption.textContent=H+' 帧　旧 → 新';
    const loc=locate(column,H);
    groups.forEach(({item,trail,num,index},k)=>{
      const c=k===loc.k?loc.j:[2,0,0,j,j,j][k],desc=describe(offset(k,H,c));
      item.setAttribute('aria-pressed',String(k===loc.k));
      item.setAttribute('aria-label','定位'+fields[k][1]);
      const i=offset(k,H,c,k===loc.k?loc.lag:0);
      index.textContent='['+i+']';num.textContent=f(r.x[i]);
      trail.replaceChildren();
      for(let lag=H-1;lag>=0;lag--){
        const v=r.x[offset(k,H,c,lag)],bar=el('i');
        bar.title=desc.label+'　t−'+lag+'　'+f(v,5);
        bar.style.opacity=String(.22+.78*Math.min(1,Math.abs(v)*2));
        bar.classList.toggle('pt-picked',k===loc.k&&lag===loc.lag);
        trail.append(bar);
      }
    });
    const info=describe(column);
    activeCell.textContent=info.label+'　'+info.age+'　x['+column+'] = '+f(r.x[column],5);
    activeCell.style.color=info.color;
    net.update(r,column,j);pred.textContent='μ['+j+'] = '+f(r.raw[j],5);
    summary.set([f(r.action[j],5),f(r.target[j],5),f(r.tau[j],4),f(r.q_next[j],5)]);
    sliders.forEach(fn=>fn());
    readout.textContent='第 '+t+' 拍　命令 ['+S.command.map(v=>f(v)).join(', ')+']　重力 ['+r.now.gravity.map(v=>f(v,4)).join(', ')+']。'+names[j]+' 的 μ = '+f(r.raw[j],5)+'，目标 '+f(r.target[j],5)+' rad。';
    renderGrid();renderNeuron();renderBug();
    jointCells.forEach((cells,n)=>{
      cells[0].firstChild.setAttribute('aria-pressed',String(n===j));
      [S.q,r.now.pos,S.dq,S.last,r.raw,r.action,r.target,r.tau].forEach((v,k)=>{cells[k+1].textContent=f(v[n],5);});
    });
    stepLead.textContent='第 '+t+' 拍 · '+names[j]+'　q* = '+f(q0[j])+' + 0.25 × ('+f(r.action[j],6)+') = '+f(r.target[j],6)+' rad';
    r.steps.forEach((s,k)=>[s.q,s.dq,s.demand,s.tau,s.afterQ].forEach((v,n)=>stepCells[k][n+1].textContent=f(v[j],6)));
    display();
  }
  function advance(){
    past=[...past,r.now].slice(-(H-1));S=r.next;t++;sub=0;
  }
  function stop(){
    clearTimeout(timer);timer=null;resume=null;play.textContent='播放一拍';root.classList.remove('pt-running');
  }
  function run(kind){
    mode=kind;stage=0;sub=0;let left=kind==='once'?1:8;
    const delay=()=>mode==='once'?(stage===5?360:1250):mode==='bend'?(stage===5?95:55):(stage===5?80:165);
    function step(){
      if(stage===6){
        advance();stage=0;
        if(mode==='command'&&t===2)S.command[0]=.8;
        if(--left===0){stop();refresh();return;}
        refresh();
      }else if(stage===5&&sub<3)sub++;
      else stage++;
      timer=setTimeout(step,delay());display();
    }
    resume=()=>{timer=setTimeout(step,delay());display();};resume();
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  refresh();
}
