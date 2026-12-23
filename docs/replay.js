import {selectionURL} from './replay-frameworks.js?v=674200';
import {clips,release} from './motions/verified-index.js?v=674200';
import {getPlayback,referenceFrames,base,iterationLabel,warningText} from './motions/policy-data.js?v=674200';
import {getSequence} from './motions/policy-source.js?v=674200';
import {inspectLocalB93,diagnoseB93,B93_PT_LIMIT,B93_FINGERPRINT} from './b93-weights.js?v=674200';
import {runB93} from './b93-policy.js?v=674200';
import {axes,robotHash} from './b93-play-control.js?v=674200';
import {seriesNames} from './motions/series.js?v=674200';
import {loadModel} from './b93-model.js?v=8';
import {viewer} from './replay-view.js?v=2';
import {validatePolicy,runPolicy} from './replay-engine.js?v=3';
import {jointLabel} from './b93-names.js';

const $=id=>document.getElementById(id);
const data={clips,joints:release.joints,base};
const params=new URL(location.href).searchParams;
const lab=params.get('mode')==='lab';
let seq,localRef;
$('tutorial').hidden=$('labAdvanced').hidden=$('labIntro').hidden=!lab;
$('real').hidden=$('formats').hidden=$('guide').hidden=lab;
if(lab){
 document.body.classList.add('tracking');
 document.title='教学机器人 · 动作跟踪实验｜人形机器人笔记';
 $('heading').textContent='动作跟踪实验';
 $('mode').textContent='策略对比 · 选择训练框架 →';
 $('privacy').hidden=$('toolTitle').hidden=true;
 const files=$('labFiles');
 files.append($('actions'),$('weights'),$('clear'));
 $('load').textContent='导入练习 JSON';$('input').accept='.json';
 document.querySelector('#stats h2').textContent='逐帧看关节角';
 $('plotHint').textContent='点曲线跳到对应帧。虚线代表参考动作，限矩比例表示达到力矩上限的占比。';
}
let labRuns=[],focusFrame=null,labView,preview=false;
const labUI=lab?import('./replay-lab.js'):null;
const robot=loadModel();
const channels=[$('left'),$('right')],colors=['--blue','--orange'];
const local=[], configs=new Map(), runs=new Map();
let uid=0,clip,draw,frame=0,rAF,controller,version=0,busy=0,left='ref',right='',lines=[],paths=[],manual=0;
const ref={label:'参考动作',kind:'动作库参考'};
const initial=params.get('clip')?.toLowerCase();
const opt=(label,key,where)=>where.append(new Option(label,key));
const select=$('clip'), groups=new Map();
for(const c of data.clips){
 if(!groups.has(c.series)){
  const parent=document.createElement('optgroup');parent.label=seriesNames[c.series]||c.series;
  select.append(parent);groups.set(c.series,parent);
 }
 opt(c.id+' · '+c.title,c.id,groups.get(c.series));
}
select.value=data.clips.find(c=>c.id.toLowerCase()===initial)?.id||'L01';
function enable(ok){
 for(const id of ['method','load','fit','play','seek','prev','next','joint','left','right'])$(id).disabled=!ok;
 $('weights').disabled=!ok;
}
function tell(text,bad=false){
 $('message').textContent=text;$('message').className=bad?'error':'';
}
// Provenance stays visible after progress and playback messages change.
function textNode(tag,text,parent){
 const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
}
function showChecks(){
 const host=$('checks');
 host.replaceChildren();
 const items=[...new Set([left,right])].map(k=>configs.get(k)).filter(m=>m?.weights);
 host.hidden=!items.length;
 for(const item of items){
  const side=item.key===left?(left===right?'A / B':'A'):'B';
  const card=document.createElement('div');
  card.className='check';
  const diagnostic=item.diagnostic;
  const conflict=!!diagnostic?.issues.length;
  const warning=conflict||!item.sourceMatch;
  card.classList.toggle('caution',warning);
  const identity=item.exact?'与默认权重文件一致':'已读入本机策略';
  textNode('b',side+' · '+identity,card);
  if(conflict)textNode('p','配置与网页不同，结果仅供排查。',card);
  else if(!item.sourceMatch)textNode('p',diagnostic?'训练来源不同。仿真沿用网页参数。':'训练来源不同。可按网页参数试跑，建议核对原训练的关节和控制设置。',card);
  else if(!item.exact)textNode('p','训练配置指纹相同，权重文件与默认权重不同。',card);
  const detail=document.createElement('details');
  textNode('summary','查看核对结果',detail);
  detail.open=!!item.detailOpen;
  detail.ontoggle=()=>{if(detail.isConnected)item.detailOpen=detail.open};
  const rows=[
   ['文件',item.fileName],
   ['任务',item.task],
   ['结构','观测 103 · 目标 710 · 输出 31'],
   ['来源指纹',item.sourceMatch?'与默认配置相同':'与默认配置不同'],
   ['本机来源',item.fingerprint],
   ['默认来源',B93_FINGERPRINT],
   ['本机 SHA-256',item.hash],
   [iterationLabel,release.checkpoint]
  ];
  for(const [title,value] of rows){
   const row=document.createElement('div');
   textNode('span',title,row);textNode('code',value,row);detail.append(row);
  }
  card.append(detail);
  if(!item.exact){
   const button=textNode('button','核对训练配置（可选）',card);
   button.className='profileButton';
   button.onclick=()=>chooseProfile(item);
   if(diagnostic){
    const report=[...diagnostic.issues,...diagnostic.changes];
    textNode('p','config.json 与该权重来源一致。',card);
    if(!diagnostic.issues.length)textNode('p','关节顺序、观测和控制参数与网页一致。',card);
    if(report.length){
     const list=document.createElement('ul');
     for(const issue of report)textNode('li',issue,list);
     card.append(list);
    }
   }
   if(item.profileMsg)textNode('p',item.profileMsg,card).setAttribute('role','status');
  }
  host.append(card);
 }
}
function chooseProfile(item){
 const input=$('profile');
 input.value='';
 input.onchange=async()=>{
  const file=input.files[0];
  input.value='';if(!file)return;
  const id=item.profileRequest=(item.profileRequest||0)+1;
  let result,message='';
  try{
   if(file.size>512*1024)throw Error('请选择原始 config.json，最大 512 KiB。');
   result=await diagnoseB93(await file.text(),item);
  }catch(e){message=e.message}
  if(id!==item.profileRequest||!local.includes(item))return;
  item.diagnostic=result;item.profileMsg=message;
  showChecks();
 };
 input.click();
}
function stop(){preview=false;cancelAnimationFrame(rAF);rAF=0;$('play').textContent='播放'}
function abort(){$('labWait').hidden=true;controller?.abort();busy++;$('process').hidden=true}
function urlFor(id){
 const url=new URL(location.href);url.searchParams.set('clip',id);url.searchParams.delete('compare');
 $('frameworkSwitch').href=selectionURL(url).href;
 $('mode').href=lab?$('frameworkSwitch').href:'?clip='+encodeURIComponent(id)+'&mode=lab';
 $('refFile').textContent='选择 '+id+'.npz';
 history.replaceState(null,'',url);$('studio').href='motions.html?clip='+encodeURIComponent(id);
}
function options(){
 configs.clear();configs.set('ref',ref);
 if(!lab)configs.set('default',{label:'默认策略',kind:iterationLabel,record:clip,
   rmseDeg:clip.jointRMSE,rootRmseM:clip.rootRMSE,stop:clip.stop,reason:clip.reason,turn:clip.turn});
 for(const item of labRuns)configs.set(item.key,item);
 for(const item of local)if(!item.id||item.id===clip.id)configs.set(item.key,item);
 if(!configs.has(left))left='ref';
 if(right&&!configs.has(right))right=lab?(labRuns.length?'round20':''):left==='default'?'ref':'default';
 channels.forEach((el,i)=>{
  el.replaceChildren();if(i&&lab&&!right)opt('计算结果…','',el);
  for(const [key,item] of configs){
   if(lab&&i&&key==='ref')continue;
   opt(item.label,key,el);
   if(item.record)el.lastElementChild.title='默认策略 · 训练 '+iterationLabel;
   if(lab&&key===(i?left:right))el.lastElementChild.disabled=true;
  }
  el.value=i?right:left;
 });
 $('clear').hidden=!local.length;
}
function use(item){
 item.key='local'+(++uid);local.push(item);
 if(local.length>2)runs.delete(local.shift().key);
 left=lab?'ref':'default';
 right=item.key;options();compare();
}
function setProgress(v,label){
 if(lab){
  $('labWait').hidden=false;
  $('labWait').textContent=label+'　'+Math.round(100*v)+'%';
 }
 $('process').hidden=false;$('process').querySelector('progress').value=v;
 tell(label+'　'+Math.round(100*v)+'%');
}
async function compare(){
 stop();abort();const token=busy,intent=manual;
 controller=new AbortController();
 const {signal}=controller;
 frame=0;lines=[];
 const selected=[left,right].map(k=>configs.get(k));
 const live=!lab&&selected.some(x=>x?.weights);
 const mixed=live&&selected.some(x=>x?.record);
 const pending=[],failures=[];
 showChecks();
 if(!lab){
  $('how').hidden=!live;
  $('how').textContent=mixed?'从同一首帧开始，浏览器仿真与默认回放的接触计算可能有差异。':'两侧仿真都从参考动作的首帧开始。';
 }
 for(const [i,key] of [left,right].entries()){
  const item=configs.get(key);
  if(item?.frames)lines[i]=item;
  else if(runs.has(key))lines[i]=runs.get(key);
  else if(item)pending.push([key,i,item]);
 }
 function sync(){
  const b=lines[1];
  $('weights').disabled=!b?.policy;
  if(lab&&labView)focusFrame=labView.showFocus(clip,lines,right,data.joints);
  $('la').textContent=(lab&&lines[0]===ref?'参考动作':lines[0]?.kind)||'';
  $('lb').textContent=b?.kind||'';
  $('leg').classList.toggle('sourcesKnown',!!lines[0]&&!!b);
  scores();refresh();
 }
 sync();tell('');
 for(const [key,i,item] of pending){
  if(token!==busy)return;
  const label=(item.record?'正在读取 ':'正在仿真 ')+item.label;
  try{
   setProgress(0,label);
   if(!runs.has(key)){
    const onProgress=f=>{if(token===busy)setProgress(f,label)};
    let result;
    if(item.record)result=await getPlayback(item.record,signal);
    else if(lab)result=await runPolicy({clip,joints:data.joints,base:data.base,policy:item.policy,signal,onProgress});
    else result=await runB93({weights:item.weights,seq:{...seq,id:clip.id},signal,onProgress});
    if(token!==busy)return;
    if(lab)Object.assign(result,labView.inspectTrack(clip,result));
    runs.set(key,{...item,...result});
   }
   lines[i]=runs.get(key);sync();
  }catch(e){
   if(token!==busy||signal.aborted)return;
   failures.push((i?'B':'A')+' 侧未生成轨迹。'+e.message);
   if(token===busy)sync();
  }
 }
 if(token===busy){
  $('labWait').hidden=true;$('process').hidden=true;
  tell('');
  if(failures.length){
   if(!lines[0])$('la').textContent='未生成轨迹';
   if(!lines[1])$('lb').textContent='未生成轨迹';
   tell(failures.join(' '),true);
  }else if(left===right)tell('两侧选择了同一条轨迹。可切换左侧来源作对照。');
  else if(live){
   const bad=lines.find(x=>x?.stop!=null);
   const imported=lines.filter(x=>x?.weights);
   const status=imported.some(x=>!x.sourceMatch)?'模型结构检查通过。':imported.length?'权重检查通过。':'';
   tell(status+(bad?'检测到偏离，点下方帧号查看。':'仿真完成，本段未触发预警。'),!!bad);
  }
  if(!lab&&intent===manual&&!rAF&&!document.hidden&&right&&pending.some(([, ,x])=>!x.record)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
 }
}
async function change(){
 stop();abort();enable(false);
 const current=++version;
 controller=new AbortController();
 const {signal}=controller;
 const c=data.clips.find(c=>c.id===select.value);
 const last=right,lastA=left;
 if(lab){labRuns=[];focusFrame=null;left='ref';right='';$('labResults').hidden=$('labFocus').hidden=$('fit').hidden=true;options();$('la').textContent=$('lb').textContent='';}
 if(localRef?.id!==c.id)localRef=null;
 $('clear').disabled=true;$('checks').hidden=true;
 clip=null;lines=[];paths=[];runs.clear();frame=0;urlFor(c.id);
 $('how').hidden=true;tell('');
 $('hint').hidden=false;$('hint').firstChild.textContent='正在载入 '+c.title+'…';
 $('metrics').replaceChildren();$('values').replaceChildren();$('plot').getContext('2d').clearRect(0,0,$('plot').width,$('plot').height);
 try{
  const [model,reference]=await Promise.all([robot,localRef?.seq||getSequence(c,signal)]);
  if(current!==version)return;
  if(model.joints.some((j,i)=>j.name!==data.joints[i]))throw Error('关节表与动作的轴顺序不一致');
  draw??=viewer(model,refresh);
  if(!$('joint').options.length){
   data.joints.forEach((name,i)=>opt(jointLabel(name),String(i),$('joint')));
   $('joint').value='3';
  }
  seq=reference;
  clip={...c,fps:release.fps,frames:referenceFrames(seq)};
  ref.frames=clip.frames;
  $('fps').textContent=clip.fps+' Hz · '+((clip.frames.length-1)/clip.fps).toFixed(2)+' s';
  $('seek').max=clip.frames.length-1;
  $('hint').hidden=true;lines=[ref];refresh();
  $('clear').disabled=false;
  if(lab)return runExperiment();
  else{
   if(release.model!==robotHash||release.fps!==50||axes.some(([name],i)=>name!==release.joints[i]))
    throw Error('回放与当前模型或参考动作不匹配');
   left=lastA;right=last||'default';
  }
  options();enable(true);await compare();
 }catch(e){
  if(current!==version)return;
  $('hint').hidden=false;$('hint').firstChild.textContent='载入失败。';
  const a=document.createElement('a');a.href=location.href;a.textContent='重新加载';$('hint').firstChild.append(a);
  tell(e.message,true);$('offline').open=true;
 }
}
function play(endFrame){
 if(!clip||!lines.some(Boolean))return;
 if(rAF){stop();return}
 if(preview||frame>=clip.frames.length-1)frame=0;
 preview=false;
 const start=performance.now(),first=frame,speed=Number($('speed').value);
 $('play').textContent='暂停';
 function step(now){
  const last=endFrame??clip.frames.length-1,t=Math.min(last,first+Math.floor(Math.max(0,now-start)*clip.fps*speed/1000));
  if(t!==frame){frame=t;refresh()}
  if(t===last)stop();else rAF=requestAnimationFrame(step);
 }
 rAF=requestAnimationFrame(step);
}
function seek(v){if(!clip)return;manual++;stop();frame=Math.min(clip.frames.length-1,Math.max(0,Math.round(v)));refresh()}
function refresh(){
 if(!clip||!draw)return;
 draw([lines[0]?.frames[frame],lines[1]?.frames[frame]]);
 $('seek').value=frame;
 $('time').textContent=(frame/clip.fps).toFixed(2)+' s';
 $('frame').textContent='帧 '+frame+' / '+(clip.frames.length-1);
 plot();
}
function scores(){
 const container=$('metrics');container.replaceChildren();
 for(let i=0;i<2;i++){
  const x=lines[i];
  // Reference data has no tracking error. Only score computed trajectories.
  if(x===ref||!x||(i===1&&lines[0]===x))continue;
  const el=document.createElement('div');el.className='score';el.dataset.side=i?'b':'a';
  const label=document.createElement('b');label.textContent=(lines[0]===lines[1]?'A / B　':i?'B　':'A　')+(x.record?x.label+' · 训练 '+iterationLabel:x.label);el.append(label);
  const metrics=[['关节',x.rmseDeg.toFixed(2)+'°'],['骨盆位置',(100*x.rootRmseM).toFixed(1)+' cm']];
  if(x.turn)metrics.push(['末跳空中转体',x.turn.reasons.includes('missing_flight')?'腾空未达标':
    x.turn.contact_frame==null?'未测得':x.turn.air_yaw_deg.toFixed(1)+'° / 360°']);
  if(Number.isFinite(x.saturation))metrics.push(['限矩',(100*x.saturation).toFixed(1)+'%']);
  const row=document.createElement('div');row.className='row';
  for(const [name,val] of metrics){
   const cell=document.createElement('span'),strong=document.createElement('strong');
   if(name==='末跳空中转体')cell.className='turn-metric';
   strong.textContent=val;cell.append(name+' ',strong);row.append(cell);
  }
  el.append(row);
  if(x.stop!=null){
   const jump=document.createElement('button');jump.textContent='第 '+x.stop+' 帧 · '+(lab?x.reason:warningText(x))+' ↗';
   jump.onclick=()=>seek(x.stop);el.append(jump);
  }else if(!lab){
   const ok=document.createElement('small');ok.textContent='未触发高度或倾斜预警';el.append(ok);
  }
  container.append(el);
 }
 preparePlot();
}
function preparePlot(){
 if(!clip)return;
 const j=+$('joint').value;
 if(!lab){
  const [,,,limit,kp,kd]=axes[j];
  $('gains').hidden=false;
  $('gains').textContent=jointLabel(data.joints[j])+' · '+data.joints[j]+'　Kp '+kp.toFixed(3)+' N·m/rad　Kd '+kd.toFixed(3)+' N·m·s/rad　限矩 ±'+Number(limit.toFixed(3))+' N·m';
 }
 paths=[{item:ref,color:'--sub',title:'参考',dash:true}];
 lines.forEach((item,i)=>{if(item&&item!==ref)paths.push({item,color:colors[i],title:i?'B':'A'})});
 $('values').replaceChildren();
 for(const l of paths){
  l.data=l.item.frames.map(f=>f[j]);l.lo=Math.min(...l.data);l.hi=Math.max(...l.data);l.tag=document.createElement('span');$('values').append(l.tag);
 }
 plot();
}
function plot(){
 if(!clip||!paths.length)return;
 const cv=$('plot'),w=cv.clientWidth,h=cv.clientHeight,r=Math.min(2,devicePixelRatio),k=cv.getContext('2d'),style=getComputedStyle(document.documentElement);
 if(cv.width!==Math.round(w*r)||cv.height!==Math.round(h*r)){cv.width=Math.round(w*r);cv.height=Math.round(h*r)}
 k.setTransform(r,0,0,r,0,0);k.clearRect(0,0,w,h);
 let lo=Infinity,hi=-Infinity;
 for(const l of paths){lo=Math.min(lo,l.lo);hi=Math.max(hi,l.hi)}
 if(hi-lo<1){hi+=.5;lo-=.5}
 const x=i=>48+i/(clip.frames.length-1)*(w-56),y=v=>13+(hi-v)/(hi-lo)*(h-26);
 const line=(a,b,c,d)=>{k.beginPath();k.moveTo(a,b);k.lineTo(c,d);k.stroke()};
 k.strokeStyle=style.getPropertyValue('--line');k.fillStyle=style.getPropertyValue('--sub');k.lineWidth=1;k.font='11px system-ui';
 for(let i=0;i<=4;i++){const v=lo+i*(hi-lo)/4;k.fillText(v.toFixed(1)+'°',1,y(v)+4);line(x(0),y(v),w-8,y(v))}
 for(const l of paths){
  l.tag.textContent=l.title+'　'+l.data[frame].toFixed(2)+'°';
  k.strokeStyle=l.tag.style.color=style.getPropertyValue(l.color);
  k.setLineDash(l.dash?[5,4]:[]);k.lineWidth=l.dash?1.6:2;k.beginPath();
  l.data.forEach((v,i)=>k.lineTo(x(i),y(v)));k.stroke();
  k.fillStyle=k.strokeStyle;k.beginPath();k.arc(x(frame),y(l.data[frame]),3.7,0,2*Math.PI);k.fill();
 }
 k.setLineDash([]);k.lineWidth=1;k.strokeStyle=style.getPropertyValue('--ink');line(x(frame),0,x(frame),h);
}
function save(name,obj){
 const csv=typeof obj==='string';
 const url=URL.createObjectURL(new Blob([csv?obj:JSON.stringify(obj)],{type:csv?'text/csv':'application/json'}));
 const a=document.createElement('a');a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
let importRequest=0;
$('input').onchange=async e=>{
 const f=e.target.files[0],ticket=version,job=busy,req=++importRequest;
 if(!f)return;
 e.target.value='';
 const stale=()=>version!==ticket||job!==busy||req!==importRequest;
 try{
  if(f.size>B93_PT_LIMIT)throw Error('单个文件不超过 48 MiB。');
  if(lab){
   const o=JSON.parse(await f.text());
   if(stale())return;
   validatePolicy(o,data.joints);
   use({label:f.name,kind:'本机练习 · MuJoCo',policy:o});
  }else{
   if(!/\.pt$/i.test(f.name))throw Error('请选择教学机器人的完整 .pt 训练检查点。');
   tell('正在核对训练任务、来源指纹和模型张量…');
   const model=await inspectLocalB93(await f.arrayBuffer());
   if(stale())return;
   const slot='本机 '+(uid+1);
   use({...model,label:slot+' · '+model.step+' · '+f.name,kind:'网页 · '+model.step, fileName:f.name});
  }
 }catch(e){if(!stale())tell(e instanceof SyntaxError?'无法解析练习权重 JSON。':e.message,true)}
};
$('refFile').onclick=()=>{
 const input=$('raw'),id=select.value;
 input.value='';input.accept='.npz';
 input.onchange=async()=>{
  const f=input.files[0];if(!f||id!==select.value)return;
  input.value='';
  try{
   $('localMsg').textContent='正在校验…';
   const seq=await getSequence(id,undefined,f);
   if(id!==select.value)return;
   localRef={id,seq};change();
   $('localMsg').textContent='已通过参考动作校验。';
  }catch(e){$('localMsg').textContent=e.message}
 };
 input.click();
};
function selectPair(a,b){
 left=a;right=b;
 options();compare();
}
function replayFocus(){
 if(focusFrame==null||!clip)return;
 const end=Math.min(clip.frames.length-1,focusFrame+Math.round(.7*clip.fps));
 seek(Math.max(0,focusFrame-Math.round(.9*clip.fps)));
 $('player').scrollIntoView({block:'nearest'});
 $('speed').value='.5';
 play(end);
}
$('slow').onclick=replayFocus;
$('compareRounds').onclick=()=>{
 selectPair('round20','round80');
 replayFocus();
};
async function runExperiment(){
 if(!lab||!clip)return;
 stop();abort();enable(false);
 controller=new AbortController();
 const {signal}=controller,token=busy,selected=$('method').value;
 const fresh=()=>token===busy&&!signal.aborted;
 const imagine=selected==='imagine';
 labRuns=[];left='ref';right='';
 lines=[ref];frame=0;paths=[];focusFrame=null;
 $('clear').disabled=true;
 $('fit').hidden=$('labResults').hidden=$('labFocus').hidden=true;
 $('la').textContent='参考动作';$('lb').textContent='仿真中';
 $('labType').textContent=imagine?'8 步推演':'指令拟合';
 $('labOptions').textContent=imagine
 ?'用简化模型推演接下来 8 步，再到仿真里检查整段表现。点表格左列切换右侧回放。'
 :'只训练关节跟随，不训练身体平衡。点下表左列，切换右侧机器人。';
 options();scores();refresh();
 const progress=p=>{
  if(!fresh())return;
  const title=p<.3?'准备仿真环境':p<.5333?'1/3　直接跟随参考角':p<.7666?'2/3　训练并仿真 20 轮':'3/3　训练并仿真 80 轮';
  setProgress(p,title);
 };
 try{
  progress(0);
  const [model,ui]=await Promise.all([robot,labUI]);
  if(!fresh())return;
  const limits=model.joints.map(({name,lower,upper})=>({name,lower,upper}));
  const batch=await runPolicy({clip,joints:data.joints,base:data.base,experiment:{method:selected,limits},
    signal,onProgress:progress});
  if(!fresh())return;
  labRuns=batch.runs.map(r=>Object.assign(r,ui.inspectTrack(clip,r),{
   key:r.epochs?'round'+r.epochs:'pd',label:r.epochs?r.epochs+' 轮':'直接跟随',
   kind:r.epochs?'训练 '+r.epochs+' 轮':'仅 PD 控制'
  }));
  $('labWait').hidden=true;$('process').hidden=true;enable(true);$('clear').disabled=false;
  labView=ui;
  ui.reportLab(batch,key=>{
   selectPair('ref',key);
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)replayFocus();
   else{
    if(focusFrame!=null)seek(focusFrame);
    $('player').scrollIntoView({block:'nearest'});
   }
  });
  selectPair('ref','round20');
  // The first frame is identical by construction. Show a meaningful starting point.
  if(focusFrame!=null){seek(focusFrame);preview=true;$('play').textContent='从头播放'}
 }catch(e){
  if(!fresh())return;
  labFailed(e.message||'仿真未完成，请重试。');
 }
}
function labFailed(message){
 $('labWait').hidden=$('process').hidden=$('labResults').hidden=$('labFocus').hidden=true;
 $('fit').hidden=false;
 $('lb').textContent='等待重试';
 enable(true);$('clear').disabled=false;$('weights').disabled=true;
 $('left').disabled=$('right').disabled=true;
 tell(message,true);
}
$('method').onchange=$('fit').onclick=runExperiment;
$('clear').onclick=()=>{
 local.splice(0);runs.clear();$('clear').hidden=true;
 if(clip)selectPair('ref',lab?(labRuns.length?'round20':''):'default');
};
$('load').onclick=()=>$('input').click();
$('weights').onclick=()=>{if(lines[1]?.policy)save(clip.id+'-actor.json',lines[1].policy)};
$('cancel').onclick=()=>{
 if(lab&&!labRuns.length){abort();labFailed('已停止，可以重新运行。');return}
 selectPair('ref',lab?'round20':'default');tell('已停止本次仿真。');
};
$('left').onchange=$('right').onchange=()=>selectPair($('left').value,$('right').value);
$('play').onclick=()=>{manual++;play()};$('prev').onclick=()=>seek(frame-1);$('next').onclick=()=>seek(frame+1);
$('speed').onchange=()=>{if(rAF){stop();play()}};
$('seek').oninput=e=>seek(+e.target.value);
$('joint').onchange=preparePlot;
$('plot').onclick=e=>{if(clip)seek((e.offsetX-48)/($('plot').clientWidth-56)*(clip.frames.length-1))};
new ResizeObserver(()=>refresh()).observe($('stage'));
new MutationObserver(()=>refresh()).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
$('formats').addEventListener('toggle',()=>{if(!$('formats').open&&location.hash==='#formats')history.replaceState(null,'',location.pathname+location.search)});
function openFormat(){if(!lab&&location.hash==='#formats'){$('formats').open=true;$('formats').scrollIntoView()}}
addEventListener('hashchange',openFormat);
select.onchange=change;
export function startReplay(){return change().then(openFormat)}
