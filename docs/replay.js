import {clips,release} from './motions/policy-index.js?v=1';
import {clips as recorded,release as playRelease} from './motions/verified-index.js?v=492900';
import {getPlayback,referenceFrames,base} from './motions/policy-data.js?v=2';
import {getSequence,getAuthor} from './motions/policy-source.js?v=3';
import {inspectLocalB93,sameMotionPolicy,diagnoseB93,B93_PT_LIMIT,B93_FINGERPRINT} from './b93-weights.js?v=2';
import {runB93} from './b93-policy.js?v=1';
import {axes,robotHash} from './b93-play-control.js?v=1';
import {seriesNames} from './motions/series.js?v=5';
import {loadModel} from './b93-model.js?v=7';
import {viewer} from './replay-view.js?v=1';
import {templatePolicy,validatePolicy,runPolicy} from './replay-engine.js?v=1';

const $=id=>document.getElementById(id);
const data={clips,joints:release.joints,base};
const params=new URL(location.href).searchParams;
const lab=params.get('mode')==='lab';
let actor,seq,localRef;
$('tutorial').hidden=$('baseline').hidden=document.querySelector('.downloads').hidden=!lab;
$('rerun').hidden=$('real').hidden=$('formats').hidden=$('guide').hidden=$('authorFile').hidden=lab;
if(lab){
 $('heading').textContent='小策略实验';
 $('toolTitle').textContent='练习策略';
 $('privacy').textContent='先观察 PD 基线，再用下方的训练工具拟合。如果已保存练习权重，可直接导入 JSON。';
 $('authorFile').hidden=true;
 $('mode').textContent='返回 SuperMimic 权重对比 →';
 $('load').textContent='导入练习 JSON';$('input').accept='.json';
}
const robot=loadModel();
const channels=[$('left'),$('right')],colors=['--blue','--orange'];
const local=[], configs=new Map(), runs=new Map();
let uid=0,clip,draw,frame=0,rAF,controller,version=0,busy=0,left='ref',right='',lines=[],paths=[],manual=0;
const ref={label:'参考动作',kind:'动作库参考'};
const initial=params.get('clip')?.toLowerCase();
if(!lab&&params.get('compare')===String(release.step))left='author';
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
 for(const id of ['method','epochs','rerun','load','fit','baseline','play','seek','prev','next','tryPD','joint','left','right'])$(id).disabled=!ok;
 if(ok){
  $('fit').disabled=$('method').disabled=$('epochs').disabled=!!clip.displayOnly;
  const locked=$('method').options[1].disabled=clip.fps!==50;
  if(locked)$('method').value='supervised';
  $('method').options[1].textContent=locked?'8 步想象 · 仅 50 Hz':'世界模型 · 8 步想象';
 }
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
  if(actor&&item.same==null)item.same=item.exact||sameMotionPolicy(item.weights,actor);
  const side=item.key===left?(left===right?'A / B':'A'):'B';
  const card=document.createElement('div');
  card.className='check';
  const diagnostic=item.diagnostic;
  const conflict=!!diagnostic?.issues.length;
  const warning=conflict||!item.sourceMatch;
  card.classList.toggle('caution',warning);
  const identity=item.hash===playRelease.checkpoint?'与 Windows 回放权重完全相同':item.exact?'与公开权重完全相同':item.same?'与公开权重推理参数相同':item.same===false?'与公开权重推理参数不同':'已读入本机策略';
  textNode('b',side+' · '+identity,card);
  if(conflict)textNode('p','配置与网页不同，结果仅供排查。',card);
  else if(!item.sourceMatch)textNode('p',diagnostic?'训练来源不同。仿真采用网页 B93 参数。':'训练来源不同。可按网页 B93 参数试跑，原训练环境的关节与控制设置待核对。',card);
  else if(!item.exact)textNode('p','训练配置指纹相同，权重文件与公开版不同。',card);
  const detail=document.createElement('details');
  textNode('summary','查看核对结果',detail);
  detail.open=!!item.detailOpen;
  detail.ontoggle=()=>{if(detail.isConnected)item.detailOpen=detail.open};
  const rows=[
   ['文件',item.fileName],
   ['任务',item.task],
   ['结构','观测 103 · 目标 710 · 输出 31'],
   ['推理张量',item.same==null?'未加载公开权重':item.same?'与公开版 32 个全部一致':'与公开版存在差异'],
   ['来源指纹',item.sourceMatch?'与发布版相同':'与发布版不同'],
   ['本机来源',item.fingerprint],
   ['发布来源',B93_FINGERPRINT],
   ['本机 SHA-256',item.hash],
   ['Play '+playRelease.step,playRelease.checkpoint],
   ['公开 '+release.step,release.checkpoint]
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
function stop(){cancelAnimationFrame(rAF);rAF=0;$('play').textContent='播放'}
function abort(){controller?.abort();busy++;$('process').hidden=true}
function urlFor(id){
 const url=new URL(location.href);url.searchParams.set('clip',id);
 $('mode').href='?clip='+encodeURIComponent(id)+(lab?'':'&mode=lab');
 $('refFile').textContent='选择 '+id+'.npz';
 history.replaceState(null,'',url);$('studio').href='motions.html?clip='+encodeURIComponent(id);
}
function recording(c,step,label){
 return {label:label+' · '+step,kind:'Play · '+step,record:c,step,
  rmseDeg:c.jointRMSE,rootRmseM:c.rootRMSE,stop:c.stop,reason:c.reason};
}
function options(){
 configs.clear();configs.set('ref',ref);
 if(!lab){
  configs.set('windows',recording(recorded.find(c=>c.id===clip.id),playRelease.step,'Windows 回放'));
  configs.set('author',recording(clip,release.step,'作者'));
  configs.set('web',{label:'网页复算 · '+release.step,kind:'网页 · '+release.step,author:true});
 }
 if(lab)configs.set('pd',{label:'参考角 PD 基线',kind:'MuJoCo · 教学',policy:templatePolicy(data.joints)});
 for(const item of local)if(!item.id||item.id===clip.id)configs.set(item.key,item);
 if(!configs.has(left))left='ref';
 if(right&&!configs.has(right))right=lab?'':left==='windows'?'ref':'windows';
 channels.forEach((el,i)=>{
  el.replaceChildren();if(i&&lab)opt('选择策略…','',el);
  for(const [key,item] of configs)opt(item.label,key,el);
  el.value=i?right:left;
 });
 $('clear').hidden=!local.length;
}
function use(item){
 item.key='local'+(++uid);local.push(item);
 if(local.length>2)runs.delete(local.shift().key);
 // Match by the complete file digest. Step numbers and training fingerprints
 // alone do not identify weights. An imported policy always runs live.
 left=lab?(right||'ref'):item.exact?'author':'windows';
 right=item.key;options();compare();
}
function setProgress(v,label){
 $('process').hidden=false;$('process').querySelector('progress').value=v;
 tell(label+'　'+Math.round(100*v)+'%');
}
async function compare(){
 stop();abort();const token=busy,intent=manual;
 if(!lab){
  // A shared link can reproduce this comparison without either checkpoint.
  const url=new URL(location.href);
  if(left==='author'&&right==='windows')url.searchParams.set('compare',release.step);
  else url.searchParams.delete('compare');
  if(url.href!==location.href)history.replaceState(null,'',url);
 }
 controller=new AbortController();
 const {signal}=controller;
 frame=0;lines=[];
 const selected=[left,right].map(k=>configs.get(k));
 const live=!lab&&selected.some(x=>x?.weights||x?.author);
 const mixed=live&&selected.some(x=>x?.record);
 const pending=[],failures=[];
 showChecks();
 if(!lab){
  $('availability').textContent=(mixed?'Play 3.3.3 / 网页 4.2.0':live?'网页 MuJoCo 4.2.0':'Play · MuJoCo 3.3.3')+' · 50 Hz';
  $('how').textContent=mixed?'回放保留桌面逐帧结果。网页用同一动作从首帧重新仿真，接触时可能出现偏差。':live?'两侧可分别选择导入的权重。网页仿真从参考首帧开始。':'Windows 回放来自第 '+playRelease.step+' 步。可切换到作者第 '+release.step+' 步对比旧结果。';
 }
 $('rerun').textContent=live?'回到默认回放':'复算公开权重 '+release.step;
 for(const [i,key] of [left,right].entries()){
  const item=configs.get(key);
  if(item?.frames)lines[i]=item;
  else if(runs.has(key))lines[i]=runs.get(key);
  else if(item)pending.push([key,i,item]);
 }
 // Start a needed public download while the first local policy runs. An
 // unavailable public mirror must not prevent checking one's own weights.
 let request;
 if(!lab&&!actor&&pending.some(([, ,item])=>item.author)){
  request=getAuthor(signal).then(model=>({model}),error=>({error}));
  pending.sort((a,b)=>Number(!!a[2].author)-Number(!!b[2].author));
 }
 function sync(){
  const b=lines[1];
  $('weights').disabled=!b?.policy||!!b.author;
  $('empty').hidden=!lab||!!right;
  $('la').textContent=lines[0]?.kind||'';
  $('lb').textContent=b?.kind||'';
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
    if(item.record)result=await getPlayback(item.record,signal,item.step);
    else if(lab)result=await runPolicy({clip,joints:data.joints,base:data.base,policy:item.policy,signal,onProgress});
    else{
     if(item.author&&!actor){
      setProgress(0,'正在从 GitHub 读取作者权重并校验');
      const {model:official,error}=await request;
      if(token!==busy)return;
      if(error)throw error;
      actor=official.weights;showChecks();
     }
     result=await runB93({weights:item.author?actor:item.weights,seq,signal,onProgress});
    }
    if(token!==busy)return;
    runs.set(key,{...item,...result});
   }
   lines[i]=runs.get(key);sync();
  }catch(e){
   if(token!==busy||signal.aborted)return;
   failures.push((i?'B':'A')+' 侧未生成轨迹。'+e.message);
   if(item.author&&!actor)$('offline').open=true;
   // Let a valid local policy run even if the public checkpoint is unreachable.
   if(token===busy)sync();
  }
 }
 if(token===busy){
  $('process').hidden=true;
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
   tell(status+(bad?'检测到偏离，点下方超限帧查看。':'仿真完成，本段未触发高度或倾斜预警。'),!!bad);
  }else if(lines.some(x=>x?.policy))tell('已完成本机仿真。两侧按同一时间轴播放。');
  if(intent===manual&&!rAF&&!document.hidden&&right&&pending.some(([, ,x])=>!x.record)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
 }
}
async function change(){
 stop();abort();enable(false);
 const current=++version;
 controller=new AbortController();
 const {signal}=controller;
 const c=data.clips.find(c=>c.id===select.value);
 const last=right,lastA=left;
 if(localRef?.id!==c.id)localRef=null;
 $('clear').disabled=true;$('checks').hidden=true;
 clip=null;lines=[];paths=[];runs.clear();frame=0;urlFor(c.id);
 $('loss').textContent='';$('availability').textContent='正在载入动作…';tell('');
 $('hint').hidden=false;$('hint').firstChild.textContent='正在载入 '+c.title+'…';
 $('metrics').replaceChildren();$('values').replaceChildren();$('plot').getContext('2d').clearRect(0,0,$('plot').width,$('plot').height);
 try{
  const [model,reference]=await Promise.all([robot,localRef?.seq||getSequence(c,signal)]);
  if(current!==version)return;
  if(model.joints.some((j,i)=>j.name!==data.joints[i]))throw Error('B93 轴表与动作版本不一致');
  draw??=viewer(model,refresh);
  if(!$('joint').options.length){
   data.joints.forEach((name,i)=>opt(name,String(i),$('joint')));
   $('joint').value='3';
  }
  seq=reference;
  clip={...c,fps:release.fps,frames:referenceFrames(seq)};
  ref.frames=clip.frames;
  $('fps').textContent=clip.fps+' Hz · '+((clip.frames.length-1)/clip.fps).toFixed(2)+' s';
  $('seek').max=clip.frames.length-1;
  $('hint').hidden=true;lines=[ref];refresh();
  $('clear').disabled=false;
  if(lab){
   left=lastA;right=last;
   $('labOptions').textContent='用同一条 V5 参考轨迹做简化实验。这里的 PD 和练习策略使用教学模型，可切回权重对比运行正式策略。';
  }else{
   const row=recorded.find(r=>r.id===c.id);
   if(row?.npz!==c.npz||row.count!==c.count||playRelease.fps!==release.fps||
      playRelease.model!==robotHash||playRelease.joints.join()!==release.joints.join()||
      axes.some(([name],i)=>name!==release.joints[i]))throw Error('Windows 回放与网页模型或参考动作版本不一致');
   left=lastA;right=last||'windows';
  }
  options();enable(true);await compare();
 }catch(e){
  if(current!==version)return;
  $('hint').hidden=false;$('hint').firstChild.textContent='载入失败。';
  const a=document.createElement('a');a.href=location.href;a.textContent='重新加载';$('hint').firstChild.append(a);
  tell(e.message,true);$('availability').textContent='可从本机选择配套版本的 '+c.id+'.npz 再试。';$('offline').open=true;
 }
}
function play(){
 if(!clip||!lines.some(Boolean))return;
 if(rAF){stop();return}
 if(frame>=clip.frames.length-1)frame=0;
 const start=performance.now(),first=frame,speed=Number($('speed').value);
 $('play').textContent='暂停';
 function step(now){
  const last=clip.frames.length-1,t=Math.min(last,first+Math.floor(Math.max(0,now-start)*clip.fps*speed/1000));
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
  const x=lines[i],el=document.createElement('div');el.className='score';
  const label=document.createElement('b');label.textContent=(i?'B　':'A　')+(x?.label||'等待轨迹');el.append(label);
  if(!x||x===ref){
   const s=document.createElement('small');s.textContent=x?'跟踪目标 · 不计作策略结果':'等待仿真结果';el.append(s);
  }else{
   const row=document.createElement('div');row.className='row';
   for(const [name,val] of [['关节',x.rmseDeg.toFixed(2)+'°'],['根位置',x.rootRmseM.toFixed(3)+' m'],['限矩',Number.isFinite(x.saturation)?(100*x.saturation).toFixed(1)+'%':'—']]){
    const cell=document.createElement('span'),strong=document.createElement('strong');strong.textContent=val;cell.append(name+' ',strong);row.append(cell);
   }
   el.append(row);
   if(!lab){
    if(x.stop!=null){
     const jump=document.createElement('button');jump.textContent='第 '+x.stop+' 帧 · '+x.reason+'超限 ↗';
     jump.onclick=()=>seek(x.stop);el.append(jump);
    }else{
     const ok=document.createElement('small');ok.textContent='未触发高度或倾斜预警';el.append(ok);
    }
   }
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
  $('gains').textContent='网页控制参数　Kp '+kp.toFixed(3)+' N·m/rad　Kd '+kd.toFixed(3)+' N·m·s/rad　限矩 ±'+Number(limit.toFixed(3))+' N·m';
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
   if(!/\.pt$/i.test(f.name))throw Error('请选择完整的 B93 V5 .pt 训练检查点。');
   tell('正在本机核对训练任务、指纹和模型张量…');
   const model=await inspectLocalB93(await f.arrayBuffer());
   if(stale())return;
   // A byte-identical copy has passed the same release digest, step and
   // source checks. Avoid a redundant 15 MiB download on mobile data.
   if(model.exact&&!actor)actor=model.weights;
   const slot='本机 '+(uid+1);
   use({...model,label:slot+' · '+model.step+' · '+f.name,kind:'网页 · '+model.step, fileName:f.name});
  }
 }catch(e){if(!stale())tell(e instanceof SyntaxError?'无法解析练习权重 JSON。':e.message,true)}
};
$('rerun').onclick=()=>{
 const live=[left,right].some(k=>configs.get(k)?.weights||k==='web');
 left=live?'ref':'author';right=live?'windows':'web';options();compare();
};
function chooseRaw(author){
 const input=$('raw'),id=select.value;
 input.value='';input.accept=author?'.pt':'.npz';
 input.onchange=async()=>{
  const f=input.files[0];if(!f||id!==select.value)return;
  input.value='';
  try{
   $('localMsg').textContent='正在校验…';
   if(author){
    actor=(await getAuthor(undefined,f)).weights;
    if(clip){left='author';right='web';options();compare()}
   }else{
    const seq=await getSequence(id,undefined,f);
    if(id!==select.value)return;
    localRef={id,seq};change();
   }
   $('localMsg').textContent='已通过发布版本校验。';
  }catch(e){$('localMsg').textContent=e.message+(author?' 自己训练的权重请用「导入我的 .pt」。':'')}
 };
 input.click();
}
$('authorFile').onclick=()=>chooseRaw(true);
$('refFile').onclick=()=>chooseRaw(false);
$('fit').onclick=async()=>{
 stop();abort();
 const ticket=version,token=busy,epochs=Number($('epochs').value);
 try{
  if($('method').value==='imagine'){
   controller=new AbortController();
   if(!runs.has('pd')){
    const item=configs.get('pd');
    setProgress(0,'正在采集 PD 日志');
    const result=await runPolicy({clip,joints:data.joints,base:data.base,policy:item.policy,signal:controller.signal,onProgress:p=>{if(token===busy)setProgress(p,'正在采集 PD 日志')}});
    if(token!==busy)return;
    runs.set('pd',{...item,...result});
   }
   const [{imagine},model]=await Promise.all([import('./replay-imagine.js?v=1'),robot]);
   if(token!==busy)return;
   const m=imagine(clip,runs.get('pd'),model.joints,epochs);
   $('loss').textContent='留出段一步预测误差 '+m.oneStep.toFixed(3)+'°，8 步想象跟踪 RMSE 从 '+m.initial.toFixed(3)+'° 变为 '+m.final.toFixed(3)+'°。下方为实际仿真结果。';
   right='pd';
   use({label:clip.id+' · 想象 '+epochs+' 轮',kind:'本机想象训练 · MuJoCo',policy:m.policy});
   return;
  }
  const {trainSmall}=await import('./replay-fit.js?v=1');if(ticket!==version||token!==busy)return;
  const m=trainSmall(clip,data.joints,{epochs});
  $('loss').textContent='训练 '+m.trainCount+' 帧，留出 '+m.testCount+' 帧。留出目标角 RMSE 从 '+m.rmseBefore.toFixed(3)+'° 变为 '+m.rmseAfter.toFixed(3)+'°。仅为监督拟合。';
  use({label:clip.id+' · '+m.epochs+' 轮',kind:'本机训练 · MuJoCo',policy:m.policy});
 }catch(e){if(token===busy){$('process').hidden=true;tell(e.message,true)}}
};
$('clear').onclick=()=>{if(local.some(m=>m.weights===actor))actor=null;local.splice(0);runs.clear();left='ref';right=lab?'':'windows';$('loss').textContent='';$('clear').hidden=true;if(clip){options();compare()}};
$('baseline').onclick=$('tryPD').onclick=()=>{left='ref';right='pd';options();compare()};
$('load').onclick=()=>$('input').click();
$('weights').onclick=()=>{if(lines[1]?.policy&&!lines[1].author)save(clip.id+'-actor.json',lines[1].policy)};
$('cancel').onclick=()=>{
 right=lab?'':'windows';left='ref';options();compare();tell('已停止本次仿真。');
};
$('left').onchange=$('right').onchange=()=>{left=$('left').value;right=$('right').value;compare()};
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
change().then(openFormat);
