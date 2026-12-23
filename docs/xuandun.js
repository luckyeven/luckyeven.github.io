import {RAD,loadModel,poseFromFrame,createSampler} from './b93-model.js?v=8';
import {jointLabel} from './b93-names.js';
import {regionGuide} from './anatomy.js?v=atlas1';
import {toePaths} from './anatomy-motion.js?v=atlas1';

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const fragment=new URLSearchParams(location.hash.slice(1));
if(fragment.has('frame'))params.set('frame',fragment.get('frame'));
const groups=[
  ['左腿',/^left_(hip|knee|ankle)/],['右腿',/^right_(hip|knee|ankle)/],
  ['左臂',/^left_(shoulder|elbow|wrist)/],['右臂',/^right_(shoulder|elbow|wrist)/],
  ['腰部',/^waist/],['颈部',/^neck/]
];
const labelAngle=q=>Number((q/RAD).toFixed(1))+'°';
function buttons(data,active){
  for(const b of document.querySelectorAll('[data-'+data+']'))b.setAttribute('aria-pressed',String(b.dataset[data]===active));
}
function make(tag,label){
  const node=document.createElement(tag);node.textContent=label;return node;
}
function updateGuide(joint){
  const guide=regionGuide(joint.name);
  $('part-label').textContent=guide.label+'的相关课程';
  $('labEngineering').href=$('part-spec').href=guide.engineering;
  $('labPhysics').href=$('part-sim').href=guide.physics;
  const cards=guide.lessons.map(({title,href,desc})=>{
    const a=make('a',title);a.title=desc;a.href=href;return a;
  });
  $('part-courses').replaceChildren(...cards);
}

function screenControls(){
  const machine=$('machine'),button=$('fullscreen');
  function active(on){
    machine.classList.toggle('focused',on);
    button.setAttribute('aria-pressed',String(on));
    button.title=on?'退出全屏':'全屏查看';
    button.setAttribute('aria-label',button.title);
  }
  document.addEventListener('fullscreenchange',()=>active(document.fullscreenElement===machine));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&machine.classList.contains('focused')&&!document.fullscreenElement)active(false);
  });
  button.onclick=async()=>{
    if(document.fullscreenElement===machine){await document.exitFullscreen();return;}
    if(machine.classList.contains('focused')){active(false);return;}
    try{
      if(!document.fullscreenEnabled)throw Error('fullscreen fallback');
      await machine.requestFullscreen();
    }catch{active(true);}
  };
}

async function main(){
  screenControls();
  // Keep the very first tap, even while the model module is in flight.
  let first=params.get('pose');
  const tabs=[...document.querySelectorAll('[data-pose]')];
  for(const b of tabs)b.onclick=()=>{
    first=b.dataset.pose;
    buttons('pose',first);
    $('hint').textContent=first==='stand'?'正在准备模型':'模型就绪后自动播放';
  };
  const viewReady=import('./b93-stage.js?v=8');
  viewReady.catch(()=>{});
  const model=await loadModel();
  const {links,joints,motion}=model;
  $('meta').textContent='教学机器人 · '+joints.length+' 关节 · '+links.length+' 连杆 · '+model.mass.toFixed(2)+' kg';
  let engine, selected=-1,group=-1,mode='body',rows=[],state=poseFromFrame();
  let kind='stand',active=false,phase=0,raf=0,last=0,request=0;
  const evaluate=createSampler();
  let lastReadout=-Infinity;
  const layerButtons=[...document.querySelectorAll('[data-layer]')];
  const initialLayers=new Set((params.get('layers')||'').split(','));
  const layers=Object.fromEntries(layerButtons.map(({dataset:{layer}})=>[layer,initialLayers.has(layer)]));
  if(layers.gravity)layers.support=false;
  const traces={};
  let reference=params.get('reference')==='run'?'run':'walk';
  const fixed=(x,digits)=>Math.abs(x)<.5*10**-digits?(0).toFixed(digits):x.toFixed(digits);
  const xyz=(v,digits)=>v.map(x=>fixed(x,digits)).join(' / ');
  function put(id,value){const el=$(id+'-note');if(el.textContent!==value)el.textContent=value;}
  let readTime=-Infinity;
  function readout({pivot,mass,torque,support,toes}){
    const now=performance.now();
    if(active&&now-readTime<80)return;
    readTime=now;
    if(layers.axis&&pivot)put('axis','世界轴 '+xyz(pivot.axis,3)+'　原点 '+xyz(pivot.p,3)+' m');
    if(layers.com)put('com','质心 XYZ　'+xyz(mass,3)+' m　虚线为垂直投影');
    if(layers.trail&&toes){
      const label=kind==='run'?'慢跑':kind==='walk'?'行走':kind==='custom'&&reference==='run'?'慢跑参考':'行走参考';
      put('trail',label+' · 前掌高度　左蓝 '+fixed(toes[0][2]*1000,1)+' / 右紫 '+fixed(toes[1][2]*1000,1)+' mm');
    }
    if(layers.gravity&&Number.isFinite(torque)){
      put('gravity','固定基座、双脚悬空　'+jointLabel(joints[selected].name)+'重力补偿 '+fixed(torque,3)+' N·m');
    }
    if(layers.support)put('support',support?
      '双脚静力估算　左 '+support[0].force.toFixed(1)+' / 右 '+support[1].force.toFixed(1)+' N　按当前姿态静止计算':
      '需双脚平贴地面、质心投影在可分配区域内。选「零位」可查看示例。');
  }
  function syncLayers(){
    const use=kind==='stand'?'walk':reference;
    const settings={...layers,readout,onError(){
      $('layer-error').hidden=false;$('layer-error').textContent='图层加载失败，请重新开启图层。';
    }};
    if(layers.trail)settings.trajectory=traces[use]??=toePaths(model,motion[use]);
    readTime=-Infinity;
    $('metrics').hidden=!Object.values(layers).some(Boolean);
    $('layer-error').hidden=true;
    for(const b of layerButtons){
      const key=b.dataset.layer;
      b.setAttribute('aria-pressed',String(layers[key]));$(key+'-note').hidden=!layers[key];
    }
    engine?.layers(settings);
  }
  for(const b of layerButtons)b.onclick=()=>{
    const key=b.dataset.layer;
    layers[key]=!layers[key];
    // Ground-supported and suspended statics have different boundary conditions.
    if(layers[key]&&key==='support'){layers.gravity=false;pause();}
    if(layers[key]&&key==='gravity'){layers.support=false;pause();}
    syncLayers();
  };
  function motionControls(on){
    $('transport').classList.toggle('has-motion',on);
    $('play').disabled=$('time').disabled=!on;
    $('poseHint').textContent=kind==='custom'?'手动姿态':'选行走或慢跑看回放';
  }
  function controls(){
    for(const {input,output,i} of rows){
      const label=labelAngle(state.q[i]);
      if(output.value!==label)output.value=label;
      input.value=state.q[i]/RAD;
    }
    if(motion?.[kind]){
      $('time').value=phase*1000;
      $('elapsed').textContent=(phase*motion[kind].period).toFixed(2)+' s · '+Math.round(phase*100)+'%';
    }
  }
  function refresh(now){
    engine?.pose(state,now);
    if(now===undefined || now-lastReadout>=80){
      controls();lastReadout=now??-Infinity;
    }
  }
  function pause(){
    cancelAnimationFrame(raf);
    if(active){engine?.setPlaying(false);controls();}
    active=false;lastReadout=-Infinity;$('play').textContent='播放';
  }
  function edit(i,angle){
    pause();request++;kind='custom';
    motionControls(false);
    $('time').value=0;$('elapsed').textContent='手动姿态';
    buttons('pose','');
    const j=joints[i];state.q[i]=Math.min(j.upper,Math.max(j.lower,angle*RAD));
    select(i);refresh();if(layers.trail)syncLayers();
  }
  function pickGroup(index){
    group=index;rows=[];
    const list=document.createDocumentFragment();
    [...$('regions').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===group)));
    joints.forEach((j,i)=>{
      if(!groups[group][1].test(j.name))return;
      const root=make('div',''),b=make('button',jointLabel(j.name)),input=make('input',''),output=make('output','');
      root.className='channel';b.title=j.name;b.onclick=()=>select(i);
      Object.assign(input,{type:'range',min:(j.lower/RAD).toFixed(6),max:(j.upper/RAD).toFixed(6),step:'any',value:state.q[i]/RAD});
      input.setAttribute('aria-label',jointLabel(j.name)+'角度');
      input.onfocus=()=>select(i);
      input.oninput=()=>edit(i,input.valueAsNumber);
      input.onkeydown=e=>{
        if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
        e.preventDefault();edit(i,state.q[i]/RAD+(e.shiftKey?5:1)*(['ArrowRight','ArrowUp'].includes(e.key)?1:-1));
      };
      output.value=labelAngle(state.q[i]);root.append(b,input,output);list.append(root);
      rows.push({root,input,output,i});
    });
    $('sliders').replaceChildren(list);
  }
  function select(i){
    if(selected===i)return;
    selected=i;const j=joints[i],index=groups.findIndex(([,re])=>re.test(j.name));
    if(index!==group)pickGroup(index);
    for(const r of rows)r.root.classList.toggle('chosen',r.i===i);
    $('axis-name').textContent=$('locator').textContent=jointLabel(j.name);
    $('axis-id').textContent=j.name;
    $('values').replaceChildren(...[
      ['位置范围',labelAngle(j.lower)+' 至 '+labelAngle(j.upper)],
      ['轴向 · 局部坐标',j.axis.map(v=>+v.toFixed(3)).join(' / ')],
      ['URDF 限矩',+j.effort.toFixed(2)+' N·m'],['URDF 限速',+j.velocity.toFixed(2)+' rad/s'],
      ['父连杆',j.parent],['子连杆',j.child]
    ].map(([label,v])=>{const row=make('div','');row.append(make('dt',label),make('dd',v));return row;}));
    readTime=-Infinity;
    updateGuide(j);
    engine?.focus(i,mode);
  }
  groups.forEach(([title,re])=>{
    const btn=make('button',title);btn.onclick=()=>select(joints.findIndex(j=>re.test(j.name)));$('regions').append(btn);
  });
  function seek(fraction,now){
    phase=fraction;
    evaluate(motion[kind],phase,state);
    refresh(now);
  }
  function tick(t){
    if(!active)return;
    const delta=last===null?0:Math.max(0,t-last)*Number($('rate').value)/1000;
    last=t;
    seek((phase+delta/motion[kind].period)%1,t);raf=requestAnimationFrame(tick);
  }
  function play(){
    if(!motion?.[kind])return;
    cancelAnimationFrame(raf);
    layers.support=false;layers.gravity=false;syncLayers();
    active=true;last=null;$('play').textContent='暂停';raf=requestAnimationFrame(tick);
  }
  function preset(name){
    request++;
    if(name==='stand'){
      pause();kind=name;reference='walk';phase=0;buttons('pose',name);
      motionControls(false);
      $('time').value=0;$('elapsed').textContent='零位';
      state=poseFromFrame();syncLayers();refresh();return;
    }
    kind=reference=name;phase=0;lastReadout=-Infinity;buttons('pose',name);
    motionControls(true);play();
  }
  $('play').onclick=()=>active?pause():play();
  $('time').oninput=()=>{const t=$('time').valueAsNumber/1000;pause();seek(t);};
  $('reset').onclick=()=>preset('stand');
  for(const b of document.querySelectorAll('[data-pose]'))b.onclick=()=>preset(b.dataset.pose);
  for(const b of document.querySelectorAll('[data-camera]'))b.onclick=()=>engine?.view(b.dataset.camera);
  for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
    mode=b.dataset.mode;buttons('mode',mode);engine?.focus(selected,mode);
    $('tip').textContent=mode==='collision'?'简化碰撞盒仅展示覆盖范围，不执行实时碰撞检测。':
      mode==='xray'?'透视线连接父子连杆坐标原点，表示 URDF 运动链，不代表电机外形。':
      mode==='axes'?'蓝点标记关节原点，橙点标记当前关节。点选关节可切换到对应分组。':'点选机身或拖动滑块，查看单个关节的运动。';
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  $('zoomIn').onclick=()=>engine?.zoom(.82);$('zoomOut').onclick=()=>engine?.zoom(1.22);
  $('share').onclick=async()=>{
    const u=new URL('xuandun.html',location.href);
    u.searchParams.set('joint',joints[selected].name);u.searchParams.set('mode',mode);
    const visible=Object.keys(layers).filter(name=>layers[name]);
    if(visible.length)u.searchParams.set('layers',visible.join(','));
    if(layers.trail&&kind!=='stand'&&reference==='run')u.searchParams.set('reference','run');
    if(kind!=='stand'){
      const snapshot=[...state.q,...state.move,...state.rot].map(x=>+x.toFixed(6));
      u.hash='frame='+snapshot.join(',');
    }
    try{await navigator.clipboard.writeText(u.href);$('share').textContent='已复制姿态';}
    catch{window.prompt('当前关节与姿态链接',u.href);}
    setTimeout(()=>{$('share').textContent='复制链接';},1800);
  };
  const requested=joints.findIndex(j=>j.name===params.get('joint'));
  select(requested<0?3:requested);
  if(['axes','collision','xray'].includes(params.get('mode')))document.querySelector('[data-mode="'+params.get('mode')+'"]').click();
  if(params.has('frame')){
    const a=params.get('frame').split(',').map(Number);
    if(a.length===37&&a.every(Number.isFinite)&&a.slice(31,34).every(x=>Math.abs(x)<=.5)&&a.slice(34).every(x=>Math.abs(x)<=Math.PI+.00001)){
      state={q:a.slice(0,31),move:a.slice(31,34),rot:a.slice(34)};
      state.q.forEach((x,i)=>state.q[i]=Math.max(joints[i].lower,Math.min(joints[i].upper,x)));
      edit(selected,state.q[selected]/RAD);
    }
  }
  function unavailable(){
    pause();engine=null;$('transport').hidden=true;
    $('stage').classList.remove('is-ready');$('locator').hidden=true;
    $('hint').textContent='静态预览 · 可查看模型参数';
    $('tip').textContent='三维视图暂不可用。可切换关节查看参数，或下载模型。';
    const reload=make('button','重试加载');
    reload.onclick=()=>location.reload();$('tip').append(' ',reload);
    for(const key in layers)layers[key]=false;
    syncLayers();
    const overlay=$('stage').querySelector('.anatomy-overlay');
    if(overlay)overlay.style.display='none';
    document.querySelectorAll('[data-mode],[data-camera],[data-layer],[data-pose]:not([data-pose="stand"]),#play,#rate,#time,.view-actions button:not(#fullscreen)').forEach(b=>b.disabled=true);
  }
  try{
    const {mount}=await viewReady;
    engine=await mount($('stage'),model,{onPick:select,onLost:unavailable,quality:$('meshDetail')});
    engine.focus(selected,mode);syncLayers();refresh();$('stage').classList.add('is-ready');
    $('locator').hidden=false;$('hint').textContent='拖动旋转 · 点选关节';
    if(!request && ['walk','run'].includes(first))preset(first);
  }catch(e){console.warn('三维模型未载入',e);unavailable();}
}
main().catch(e=>{
  console.warn(e);$('hint').textContent='模型未载入';
  const retry=make('button','重新加载');retry.onclick=()=>location.reload();
  $('sliders').replaceChildren(retry);$('tip').textContent='请检查网络，或下载 URDF 在本机查看。';
});
