import {openLibrary} from './library.js?v=b9401';
import {revision} from './catalog.js?v=b9302';
import {seriesNames} from './series.js?v=5';
import {openPolicyLibrary,iterationLabel} from './policy-data.js?v=3';
const query=new URLSearchParams(location.search);
const studio=query.get('source')==='studio'||query.has('raw')||query.get('mode')==='focus';
import {loadModel} from '../b93-model.js?v=8';
let movieModule;
async function getMovie(){
  if(!movieModule)movieModule=await import('./movie.js?v=5');
  return movieModule;
}
const $=name=>document.getElementById(name);
// The original motion groups still drive the camera, contact timing.
const seriesOf=c=>c.series;
const numbered=c=>/^[DLTGPW]\d{2}$/.test(c.id);
const num=n=>String(n).padStart(2,'0');
function glyph(c){
  const pt=i=>c.glyph[i].join(',');
  const seg=ids=>'<polyline points="'+ids.map(pt).join(' ')+'"/>';
  return '<svg viewBox="0 0 40 40" aria-hidden="true">'+seg([6,4,2,0,8,10,12])+seg([0,15,31])+seg([22,19,17,15,24,26,29])+'<circle fill="currentColor" stroke="none" cx="'+c.glyph[31][0]+'" cy="'+c.glyph[31][1]+'" r="3.5"/></svg>';
}
// Just the first two seconds, projected from the selected trajectory by the
// offline URDF packer. Nothing in the thumbnail is fed back into the 3D scene.
function loadingPreview(clip,animate){
  const host=$('loading'),status=document.createElement('span');
  status.textContent='正在载入'+clip.title+'…';
  host.replaceChildren(status);
  (studio?import('./previews.js?v=7075a3d92b7a'):import('./verified-thumbs.js?v=492900')).then(({previews,revision:packed})=>{
    if((studio&&packed!==revision)||!previews[clip.id]||!status.isConnected||host.hidden)return;
    const [duration,encoded]=previews[clip.id],stride=38;
    const frames=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    if(frames.length!==21*stride)return;
    for(let i=stride;i<frames.length;i++)frames[i]+=frames[i-stride];
    const canvas=document.createElement('canvas');
    const pen=canvas.getContext('2d');
    if(!pen)return;
    canvas.width=canvas.height=512;
    canvas.setAttribute('aria-hidden','true');
    pen.scale(2,2);pen.lineCap=pen.lineJoin='round';
    const box=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('small');
    box.className='motion-preview';
    title.textContent=(numbered(clip)?clip.id+' · ':'')+clip.title;
    detail.textContent=(studio?'参考动作':iterationLabel)+' · 正在载入 3D';
    box.append(canvas,title,detail);status.replaceWith(box);
    const t0=performance.now(),motion=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    const p=new Float32Array(stride);
    function path(color,width,...points){
      pen.beginPath();pen.lineWidth=width;pen.strokeStyle=color;
      for(const i of points)pen.lineTo(p[2*i],p[2*i+1]);
      pen.stroke();
    }
    function joint(i,r,color){
      pen.beginPath();pen.arc(p[2*i],p[2*i+1],r,0,Math.PI*2);
      pen.fillStyle=color;pen.fill();
    }
    function draw(now){
      if(!box.isConnected||host.hidden)return;
      const k=(Math.max(0,now-t0)%duration)*20/duration,at=Math.floor(k)*stride,t=k%1;
      for(let j=0;j<stride;j++)p[j]=frames[at+j]*(1-t)+frames[at+stride+j]*t;
      pen.clearRect(0,0,256,256);
      const blue='#2463ce',navy='#24496e',mist='#80a6dc';
      path(mist,9,0,1,2,3,4);path(mist,7,9,10,11,12,13);
      path(navy,16,0,9);path(navy,7,9,18);path(navy,10,10,9,14);
      path(blue,9,0,5,6,7,8);path(blue,7,14,15,16,17);
      joint(18,11,navy);joint(9,5,'#4e9de7');
      for(const i of [2,3,6,7,11,12,15,16]){
        joint(i,5.6,navy);joint(i,3.5,'#eff7ff');
      }
      if(motion)requestAnimationFrame(draw);
    }
    draw(t0);
  }).catch(()=>{}); // The full scene also works without a preview pack.
}
function linkRecovery(a,b,base){
  const last=a.frames.at(-1),first=b.frames[0],yaw=last[36]+(b.entryYaw??-first[36]);
  const n=a.frames.length-1;
  // Only the linked take uses the dive's clock. Standalone recoveries keep
  // every 50 Hz source frame, including their different resting poses.
  const count=Math.round(b.period*a.fps);
  const at=f=>n+Math.round(f*count/(b.frames.length-1));
  function sample(rows,i){
    const f=(i+1)*(rows.length-1)/count,j=Math.floor(f);
    if(f===j)return rows[j].slice();
    return rows[j].map((x,k)=>x+(rows[j+1][k]-x)*(f-j));
  }
  const radians=yaw*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
  function transform(x,y){
    const dx=x-first[31],dy=y-first[32];
    return [last[31]+cos*dx-sin*dy,last[32]+sin*dx+cos*dy];
  }
  const frames=Array.from({length:count},(_,i)=>{
    const v=sample(b.frames,i);
    [v[31],v[32]]=transform(v[31],v[32]);
    v[36]+=yaw;
    // Ease out the resting-pose difference before the first push or roll.
    const u=Math.min(1,(i+1)/(.42*a.fps)),w=u*u*(3-2*u);
    if(u<1)for(let j=0;j<v.length;j++)v[j]=last[j]+(v[j]-last[j])*w;
    return v;
  });
  // Keep the tracking camera continuous when both clips have independently smoothed targets.
  const offset=b.look.map(([x,y,z])=>{
    const [px,py]=transform(x-base[0],y-base[1]);
    return [base[0]+px,base[1]+py,z];
  });
  const look=Array.from({length:count},(_,i)=>{
    const w=Math.max(0,1-(i+1)/(.42*a.fps));
    return sample(offset,i).map((x,j)=>x+(a.look[n][j]-offset[0][j])*w*w*(3-2*w));
  });
  const subject=b.id==='rise-left'?'-left':'';
  return {...a,leadId:a.id,id:a.id+subject+'-recover',period:(n+count)/a.fps,joinFrame:n,recovery:b,
    frames:a.frames.concat(frames),look:a.look.concat(look),
    events:a.events.concat(b.events.map(e=>({...e,frame:at(e.frame)}))),
    flights:a.flights.concat(b.flights.map(([s,e])=>[at(s),at(e)]))};
}
async function main(){
  const params=query;
  const {data,load,sfx,ready}=studio?openLibrary():openPolicyLibrary();
  if(studio){
    $('switch').textContent='策略回放';
    $('switch').title='回到 SuperMimic 策略回放';
    $('provenance').textContent='参考动作演示 · 仅供仿真';
  }else{
    $('mode').querySelector('[value=focus]').remove();
    $('provenance').textContent='训练 '+iterationLabel+' · '+data.clips[0].fps+' Hz';
  }
  const initial=Math.max(0,data.clips.findIndex(c=>c.id.toLowerCase()===params.get('clip')?.toLowerCase()));
  // The list and its click handlers do not depend on Three.js, the hull
  // index, the first motion or WebGL. Commit only the latest requested clip.
  let engine,lookup,toDisplay;
  const stage=Promise.all([
    import('./scene.js?v=scene3'),import('./impact.js'),loadModel(),ready
  ]).then(async ([scene,impact,model])=>{
    ({lookup,toDisplay}=impact);
    engine=await scene.mount($('scene'),model,data);
  });
  const controls=document.querySelector('.deck-controls'),actions=document.querySelector('.links');
  let request=0,waiting=false;
  const hd=$('hd');
  async function quality(high){
    hd.disabled=true;
    try{
      await engine.quality(high);
      hd.setAttribute('aria-pressed',String(high));
    }catch{notify('高清模型载入失败，点「高清」重试')}
    finally{hd.disabled=false}
  }
  // Keep the seven full-resolution mesh requests behind the HD toggle.
  hd.onclick=()=>quality(hd.getAttribute('aria-pressed')!=='true');
  let index=0,clip,frame=0,playing=false,stamp=0,seekDrag=false,previous=0;
  const feature=c=>['show','boxing','kick','dive'].includes(c.group);
  let enhanced=!params.has('raw'),display=0,audioEnabled=false;
  const sound=document.createElement('audio');sound.id='audio';sound.preload='auto';sound.hidden=true;document.body.append(sound);
  function clock(){return enhanced&&clip?.fx?clip.fx.clock:null}
  const duration=c=>enhanced&&!c.recovery?c.seconds:c.period;
  function syncAudio(force=false){
    if(!audioEnabled||!playing||document.hidden){
      if(!sound.paused)sound.pause();
      return;
    }
    const {trackKey,audioSource}=movieModule;
    const key=trackKey(clip,!!clock());
    if(sound.dataset.key!==key){
      if(sound.src)URL.revokeObjectURL(sound.src);
      sound.src=audioSource(sfx,clip,clock());
      sound.dataset.id=clip.id;sound.dataset.key=key;force=true;
    }
    sound.playbackRate=Math.max(.25,+$('speed').value);
    if(+$('speed').value<.25){sound.pause();return;}
    const at=display/clip.fps;
    if(force||Math.abs(sound.currentTime-at)>.104)sound.currentTime=at;
    if(sound.paused&&at<duration(clip)-.04)sound.play().catch(()=>{});
  }
  $('sfx').onclick=async()=>{
    $('sfx').disabled=true;
    try{await getMovie()}catch{notify('音效载入失败，请刷新后重试');return}
    finally{$('sfx').disabled=false}
    audioEnabled=!audioEnabled;
    $('sfx').setAttribute('aria-pressed',String(audioEnabled));
    $('sfx').setAttribute('aria-label',$('sfx').title=audioEnabled?'关闭合成音效':'开启合成音效');
    $('wave').setAttribute('d',audioEnabled?'M16 8q4 4 0 8M19 5q7 7 0 14':'m16 9 6 6m0-6-6 6');
    syncAudio(true);
  };
  function updateMode(){
    $('impact').hidden=!clip.fx;
    $('impact').textContent=enhanced?'双机对练':'单机原速';
    $('impact').setAttribute('aria-pressed',String(enhanced));
    $('sfx').hidden=!studio;
    $('hits').hidden=!clock();
    $('viewport').classList.toggle('impact',!!clock());
    rows.forEach((b,i)=>{b.querySelector('small').textContent=duration(data.clips[i]).toFixed(1)+' s'});
    $('type').textContent=seriesNames[seriesOf(clip)]+'　/　'+num(index+1);
    $('duration').textContent='/ '+duration(clip).toFixed(2)+' s';
    $('seek').max=(clock()?.length??clip.frames.length)-1;
  }
  function effects(enabled){
    enhanced=enabled;stamp=0;timeline();show(frame);syncAudio(true);
  }
  $('impact').onclick=()=>effects(!enhanced);
  const rows=[],byId=new Map(data.clips.map(c=>[c.id,c]));
  let requestedView='auto';
  $('count').textContent=data.clips.length+' 段';
  const sections=new Map();
  for(const [i,c] of data.clips.entries()){
    const key=seriesOf(c);
    if(!sections.has(key)){
      $('series').add(new Option(seriesNames[key],key));
      const section=document.createElement('section');
      section.dataset.series=key;
      const title=document.createElement('h3'),count=document.createElement('small');
      const action=document.createElement('button');
      action.type='button';action.textContent='▶ 循环本组';
      action.setAttribute('aria-label','循环播放'+seriesNames[key]+'系列');
      action.onclick=()=>{$('mode').value='group';select(i)};
      title.append(seriesNames[key],count,action);
      section.append(title);$('list').append(section);
      sections.set(key,{section,count,title,size:0,first:i});
    }
    const entry=sections.get(key);
    entry.count.textContent=(++entry.size)+' 段';
    const b=document.createElement('button');b.type='button';b.dataset.clip=c.id;
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 40 40"></svg><span></span><small></small>';
    b.querySelector('span').textContent=c.title;
    if(c.stop!=null){
      b.classList.add('warning');b.title='第 '+c.stop+' 帧'+c.reason+'超限';
      b.setAttribute('aria-label',c.title+'，'+b.title);
    }
    if(numbered(c)){
      const tag=document.createElement('code');
      tag.textContent=c.id;b.querySelector('svg').replaceWith(tag);
    }
    b.onclick=()=>{
      if($('mode').value==='sequence')$('mode').value='once';
      select(i);
    };
    rows.push(b);entry.section.append(b);
  }
  ready.then(()=>{
    for(const [i,c] of data.clips.entries()){
      if(!numbered(c)){
        const icon=rows[i].querySelector('svg');
        if(c.glyph)icon.outerHTML=glyph(c);
        else{const tag=document.createElement('code');tag.textContent=num(i+1);icon.replaceWith(tag)}
      }
      rows[i].querySelector('small').textContent=duration(c).toFixed(1)+' s';
    }
  }).catch(()=>{}); // Errors are shown by the main stage loader.
  $('series').onchange=()=>{
    $('mode').value='group';
    select(sections.get($('series').value).first);
  };
  function label(name){
    for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===name));
  }
  function view(name){requestedView=name;engine.view(name);label(name)}
  function show(f){
    frame=Math.min(clip.frames.length-1,Math.max(0,f));
    const map=clock();display=toDisplay(map,frame);
    const pct=display/((map?.length??clip.frames.length)-1)*100;
    engine.pose(clip,frame,map?display:null);engine.draw();
    $('seek').value=display;$('track').firstElementChild.style.width=pct+'%';
    $('now').textContent=(display/clip.fps).toFixed(2);
    if(map){
      const count=clip.fx.hits.filter(e=>e.frame<=display+.001).length;
      $('hits').textContent='击中  '+num(count)+' / '+num(clip.fx.hits.length);
    }
    const marker=clip.events.filter(k=>k.frame<=frame).at(-1)||clip.events[0];
    const cue=!studio&&marker.frame===0?'策略回放':marker.label;
    if($('cue').textContent!==cue)$('cue').textContent=cue;
    const chapter=clip.chapters?.filter(([at])=>frame>=at).at(-1);
    const current=chapter?byId.get(chapter[1]):(frame>=clip.joinFrame?clip.recovery:clip);
    const title=numbered(current)?current.id+' · '+current.title:current.title;
    if($('name').textContent!==title)$('name').textContent=title;
    // Linked landings have their own motion IDs. Never link to a synthetic ID.
    if(!waiting&&clip.recovery){
      const id=current===clip?clip.leadId:current.id;
      const href='replay.html?clip='+encodeURIComponent(id);
      if($('replay').getAttribute('href')!==href)$('replay').href=href;
    }
  }
  function present(f){show(lookup(clock(),f))}
  let preloadTimer;
  function play(active){
    playing=active;stamp=0;
    if(active)prefetch();else clearTimeout(preloadTimer);
    if(active&&frame>=clip.frames.length-1)show(0);
    syncAudio(true);
    $('sym').setAttribute('d',active?'M7 5v14m10-14v14':'M6 4v16l13-8z');
    $('sym').setAttribute('fill',active?'none':'currentColor');
    $('play').setAttribute('aria-label',active?'暂停':'播放');$('play').setAttribute('aria-pressed',String(active));
  }
  function highlight(target){
    const next=data.clips[target];
    $('series').value=seriesOf(next);
    const id=encodeURIComponent(next.id);
    const mode=$('mode').value;
    $('switch').href=(studio?'?clip=':'?source=studio&clip=')+id+'&mode='+(mode==='focus'?'group':mode);
    $('switch').hidden=!studio&&['walk','run','shield'].includes(next.id);
    const url=new URL(location.href);url.searchParams.set('clip',next.id);
    url.searchParams.set('mode',mode);history.replaceState(null,'',url);
    $('replay').href='replay.html?clip='+encodeURIComponent(next.id);
    rows.forEach((b,j)=>b.setAttribute('aria-current',String(j===target)));
    const list=$('list'),row=rows[target].getBoundingClientRect(),box=list.getBoundingClientRect();
    const headerHeight=sections.get(seriesOf(next)).title.offsetHeight;
    if(row.bottom>box.bottom-4)list.scrollTop+=row.bottom-box.bottom+8;
    else if(row.top<box.top+headerHeight)list.scrollTop+=row.top-box.top-headerHeight-2;
  }
  async function select(i,start=true){
    const token=++request;
    const target=(i+rows.length)%rows.length,next=data.clips[target];
    highlight(target);
    if(!clip||!next.frames){
      if(clip)play(false);
      waiting=controls.inert=actions.inert=true;
      $('loading').hidden=false;
      loadingPreview(next,start);
    }
    try{
      await Promise.all([stage,load(next,{foreground:true})]);
    }catch(error){
      if(token!==request)return;
      if(clip){
        waiting=controls.inert=actions.inert=false;
        $('loading').hidden=true;
        highlight(index);
        notify(next.title+' 载入失败，请重新选择');
      }else{
        $('loading').innerHTML='<div>预览暂时无法载入，可切换动作或重试。<br><a href="">重新加载</a></div>';
      }
      return;
    }
    if(token!==request)return;
    waiting=controls.inert=actions.inert=false;
    $('loading').hidden=true;
    clearTimeout(noticeTimer);$('notice').hidden=true;
    const first=!clip;
    index=target;clip=next;previous=0;
    if($('mode').value==='focus'&&!feature(clip))$('mode').value='sequence';
    $('linkup').hidden=!studio||clip.group!=='dive'||!byId.has(clip.id==='dive-back'?'rise-right':'rise-front');
    $('linkup').setAttribute('aria-pressed','false');
    $('roll').hidden=true;
    $('name').textContent=clip.title;
    timeline();
    if(first)label(requestedView);
    else{engine.pose(clip,0);view(requestedView)}
    show(0);play(start);
    if($('mode').value==='focus'&&!$('linkup').hidden){
      chain(true);
      if(!start)play(false);
    }
    if(first){
      window.studio={data,select,play,show,present,effects,view,engine,get display(){return display},get frame(){return frame},get clip(){return clip}};
      requestAnimationFrame(tick);
    }
  }
  function timeline(){
    $('study').hidden=!studio?false:clip.group!=='rise'&&!clip.recovery&&!numbered(clip);
    $('study').classList.toggle('warning',clip.stop!=null);
    $('context').title=studio?'':'训练 '+iterationLabel+'，比较全段 31 个关节角及骨盆位置与参考动作的均方根误差';
    $('context').textContent=!studio?(clip.stop!=null?
      (clip.stop/clip.fps).toFixed(2)+' s 起'+clip.reason+'超限 · 可逐帧查看':
      '关节误差 '+clip.jointRMSE.toFixed(2)+'° · 骨盆误差 '+(clip.rootRMSE*100).toFixed(1)+' cm'):
      numbered(clip)?
      (clip.group==='traffic'?'三指手势示意 · 仅供仿真':seriesNames[clip.series]+' · 参考动作'):
      '仅供仿真 · 已放宽限位，深屈膝时外壳干涉';
    updateMode();
    const ticks=clock()?clip.fx.hits.map(h=>({frame:h.source})):clip.chapters?clip.chapters.slice(1).map(([frame])=>({frame})):clip.events.slice(1);
    $('dots').replaceChildren(...ticks.map(m=>{
      const dot=document.createElement('i');dot.style.left=toDisplay(clock(),m.frame)*100/(+$('seek').max)+'%';if(clock())dot.className='beat';
      if(clip.chapters?.some(([at])=>at===m.frame))dot.classList.add('chapter');
      return dot;
    }));
  }
  function chain(join){
    const original=data.clips[index],back=original.id==='dive-back';
    const next=byId.get(back?$('roll').value:'rise-front');
    clip=join?linkRecovery(original,next,data.base):original;
    $('replay').href='replay.html?clip='+encodeURIComponent(original.id);
    $('roll').hidden=!(join&&back&&byId.has('rise-left'));
    $('linkup').setAttribute('aria-pressed',String(join));timeline();
    show(frame>=original.frames.length-1?0:frame);play(true);
  }
  $('linkup').onclick=()=>chain(data.clips[index]===clip);
  $('roll').onchange=()=>chain(true);
  $('scene').addEventListener('orbit',()=>label(''));
  for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>view(b.dataset.view);
  $('mode').onchange=()=>{
    if($('mode').value==='focus')select(data.clips.findIndex(feature));
    else{highlight(index);if(playing)prefetch()}
  };
  $('all').onclick=()=>{$('mode').value='sequence';select(0)};
  function adjacent(step){
    let i=index;
    do i=(i+step+rows.length)%rows.length;
    while(($('mode').value==='group'&&seriesOf(data.clips[i])!==seriesOf(clip))||
          ($('mode').value==='focus'&&!feature(data.clips[i])));
    return i;
  }
  function prefetch(){
    clearTimeout(preloadTimer);
    const network=navigator.connection;
    if(network?.saveData||['slow-2g','2g'].includes(network?.effectiveType)||document.hidden||
       !['sequence','group','focus'].includes($('mode').value))return;
    // Let the first frame paint and allow a quick change before speculating.
    preloadTimer=setTimeout(()=>{
      if(playing&&!document.hidden&&!waiting)load(data.clips[adjacent(1)]).catch(()=>{});
    },350);
  }
  function advance(step){select(adjacent(step))}
  $('prev').onclick=()=>advance(-1);$('next').onclick=()=>advance(1);
  $('play').onclick=()=>play(!playing);
  $('seek').onpointerdown=()=>{seekDrag=playing;play(false)};
  $('seek').oninput=()=>{play(false);present(+$('seek').value)};
  $('seek').onchange=()=>{if(seekDrag)play(true);seekDrag=false};
  $('seek').onpointercancel=()=>{seekDrag=false};
  $('speed').onchange=()=>{stamp=0;syncAudio(true)};
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{$('full').title='浏览器未允许全屏，请检查页面权限'}
  };
  let noticeTimer;
  function notify(message){
    clearTimeout(noticeTimer);
    $('notice').textContent=message;$('notice').hidden=false;
    noticeTimer=setTimeout(()=>$('notice').hidden=true,5000);
  }
  addEventListener('keydown',e=>{
    if(!clip||waiting||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey||e.target.tagName==='SELECT')return;
    if(e.code==='Space'){e.preventDefault();play(!playing)}
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();play(false);present(Math.round(display)+(e.code==='ArrowLeft'?-1:1))}
  });
  document.addEventListener('visibilitychange',()=>{
    stamp=0;syncAudio(true);
    if(playing)prefetch();
  });
  function tick(t){
    if(playing&&!document.hidden){
      const dt=stamp?Math.min(.12,(t-stamp)*.001):0;stamp=t;
      const next=display+dt*clip.fps*Number($('speed').value);
      if(next>=(clock()?.length??clip.frames.length)-1){
        show(clip.frames.length-1);previous+=dt;
        if($('mode').value==='once')play(false);
        else if($('mode').value==='repeat'&&clip.loop){previous=0;show(next%(clip.frames.length-1))}
        else if(previous>(clock()?.075:.32)){
          previous=0;
          if($('mode').value==='repeat')show(0);else advance(1);
        }
      }else{previous=0;present(next);syncAudio()}
    }else engine.draw();
    requestAnimationFrame(tick);
  }
  const mode=params.get('mode');
  $('mode').value=['focus','sequence','repeat','group','once'].includes(mode)?mode:
    params.has('clip')?'once':'group';
  $('all').disabled=$('series').disabled=false;
  await select(initial,!params.has('paused'));
}
main().catch(error=>{
  console.error(error);
  $('loading').hidden=false;
  $('loading').innerHTML='<div>三维预览暂时无法载入。<br><a href="">重新加载</a></div>';
});
