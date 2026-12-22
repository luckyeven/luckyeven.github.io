import {loadModel,RAD} from './b93-model.js?v=7';
import {forward,point,boxCorners,sub as subPos} from './b93-fk.js';
import {jointLabel} from './b93-names.js';

let source;
export function lessonModel(){
  return source??=loadModel().catch(e=>{source=null;throw e;});
}
export function euler([x,y,z,w]){
  const s=Math.hypot(x,y,z,w);
  if(!Number.isFinite(s)||!s)throw Error('姿态四元数无效');
  x/=s;y/=s;z/=s;w/=s;
  const sinP=Math.max(-1,Math.min(1,2*(w*y-z*x)));
  if(Math.abs(sinP)>1-1e-10)return [0,Math.sign(sinP)*Math.PI/2,Math.atan2(2*(w*z-x*y),1-2*(x*x+z*z))];
  return [Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y)),Math.asin(sinP),Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))];
}
export function boundedPose(model,state={}){
  const {angles={},rot=[0,0,0],move=[0,0,0],quat}=state;
  if(state.q && state.q.length!==model.joints.length)
    throw Error('请按名称提供局部关节，完整向量应包含 31 个关节');
  const limited=[];
  const q=model.joints.map(({name,upper,lower},i)=>{
    const a=state.q?.[i]??angles[name]??0;
    if(!Number.isFinite(a))throw Error('角度无效 '+name);
    const v=Math.max(lower,Math.min(upper,a));
    if(Math.abs(a-v)>1e-7)limited.push(name);
    return v;
  });
  const r=quat?euler(quat):rot;
  if(r.length!==3||move.length!==3||![...move,...r].every(Number.isFinite))throw Error('根部姿态无效');
  return {q,move,rot:r,limited};
}
export function frameLink(model,pose,joint){
  const param=joint?'?joint='+encodeURIComponent(joint):'';
  // Keep the local state out of HTTP requests, including when comparing imported logs.
  return './xuandun.html'+param+'#frame='+[...pose.q,...pose.move,...pose.rot].map(x=>+x.toFixed(6)).join(',');
}
const el=(tag,cls,txt)=>{
  const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;
};
function put(n,value){if(n.textContent!==value)n.textContent=value;}
const deg=v=>+(v/RAD).toFixed(1)+'°';
function wireframe(host,model,options){
  // Orthographic FK fallback for readers without WebGL; it uses the same link frames.
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 310 310');svg.setAttribute('role','img');svg.setAttribute('aria-label','实验机运动链投影');
  const edges=model.joints.map(()=>{
    const line=document.createElementNS(ns,'line');line.setAttribute('stroke-linecap','round');svg.append(line);return line;
  });
  const tips=['L_FOOT','R_FOOT','L_WRIST_Y_S','R_WRIST_Y_S'].map(name=>{
    const link=model.links.find(l=>l.name===name);
    const line=document.createElementNS(ns,'line');
    line.setAttribute('stroke','#237f84');line.setAttribute('stroke-width','7');line.setAttribute('stroke-linecap','round');svg.append(line);
    return {link,line};
  });
  host.replaceChildren(svg);
  return (pose,index,camera)=>{
    const angles=Object.fromEntries(model.joints.map(({name},i)=>[name,pose.q[i]]));
    const {links}=forward(model,angles,pose.rot,pose.move);
    const close=camera==='close' && options.focus;
    const a=({front:0,angle:.68,left:Math.PI/2,back:Math.PI})[close?options.camera:camera]??.68;
    const center=close?options.focus:[0,0,.87],scale=close?540/(options.distance||1.4):144;
    const xy=p=>{
      const [x,y,z]=subPos(p,center);
      return [155+scale*(y*Math.cos(a)-x*Math.sin(a)),155-z*scale];
    };
    for(const {link,line} of tips){
      if(!link)continue;
      const frame=links[link.name];
      const corners=link.boxes.flatMap(box=>boxCorners(frame,box));
      const far=corners.reduce((a,b)=>Math.hypot(...subPos(b,frame.p))>Math.hypot(...subPos(a,frame.p))?b:a,frame.p);
      const p=xy(frame.p),q=xy(corners.length?far:point(frame,link.com));
      ['x1','y1','x2','y2'].forEach((k,n)=>line.setAttribute(k,[...p,...q][n]));
    }
    for(const [i,line] of edges.entries()){
      const j=model.joints[i],p=xy(links[j.parent].p),q=xy(links[j.child].p);
      ['x1','y1','x2','y2'].forEach((k,n)=>line.setAttribute(k,[...p,...q][n]));
      line.setAttribute('stroke',i===index?'#ee731b':'#28548e');line.setAttribute('stroke-width',i===index?10:6);
    }
  };
}
// Call with the complete teaching state each time: named radians, metres and
// fixed-axis RPY radians (or a normalized XYZW quaternion). Input is never mutated.
export function bindB93(host,options={}){
  if(typeof window==='undefined'||!host?.append)return ()=>{};
  const card=el('div','b93-lesson'), left=el('div','b93-labview'),host3d=el('div','b93-labstage');
  const cameraRow=el('div','b93-cameras'),status=el('span','b93-load','正在准备模型…');
  const right=el('div','b93-study'),title=el('strong','b93-name',options.title||'关节联动');
  const tag=el('span','b93-tag','实验机 B93'),live=el('div','b93-current'),label=el('b'),reading=el('span');
  const detail=el('div','b93-detail'),caution=el('div','b93-bound'),note=el('div','b93-note',options.note||'');
  const open=el('a','b93-open','展开当前姿态 ↗');open.href='./xuandun.html';
  card.setAttribute('role','group');card.setAttribute('aria-label','实验机 B93 · '+title.textContent);
  left.append(host3d,cameraRow,status);live.append(label,reading);
  right.append(tag,title,live,detail,caution,note,open);
  card.append(left,right);host.append(card);
  let model,stage,fallback,view=options.focus?'close':options.camera||'angle',latest={},index=-2,rendered,selected=null;
  let visible=false,pending=false,started=false,resetTimer,prev=-Infinity;
  function draw(now){
    pending=false;
    if(!model||!visible||!card.isConnected)return;
    try{
      const pose=boundedPose(model,latest);
      const joint=latest.joint===undefined?options.joint:latest.joint;
      const i=model.joints.findIndex(j=>j.name===joint);
      rendered=pose;selected=model.joints[i]?.name;
      if(stage){
        if(index!==i)stage.focus(i);
        if(now-prev<110){
          stage.pose(pose,now);
          clearTimeout(resetTimer);
          resetTimer=setTimeout(()=>stage?.setPlaying(false),175);
        }else stage.pose(pose);
      }
      if(fallback)fallback(pose,i,view);
      prev=now;index=i;
      card.dataset.joint=selected||'base';
      put(label,selected?jointLabel(selected):'基座姿态');
      put(reading,selected?deg(pose.q[i]):pose.rot.map(deg).join(' / '));
      put(detail,latest.detail||'');
      put(caution,pose.limited.length?'显示已限幅 · '+pose.limited.map(jointLabel).join('、'):'');
    }catch(e){
      put(caution,'无法显示当前输入，请检查角度和单位。');
      console.warn(e);
    }
  }
  function schedule(){
    if(!visible||!model||pending)return;
    pending=true;requestAnimationFrame(draw);
  }
  function update(value={}){latest=value;schedule();}
  function setHref(){
    if(rendered)open.href=frameLink(model,rendered,selected);
  }
  for(const event of ['focus','pointerdown','click','contextmenu'])open.addEventListener(event,setHref);
  const views=[['angle','前侧'],['front','正面'],['left','侧面'],['back','背面']];
  if(options.focus)views.unshift(['close','局部']);
  function applyView(){
    if(view==='close')stage?.view(options.camera||'angle',options.focus,options.distance||1.4);
    else stage?.view(view);
  }
  const cameras=views.map(([mode,name])=>{
    const b=el('button',null,name);b.type='button';b.setAttribute('aria-pressed',String(view===mode));
    b.onclick=()=>{
      view=mode;
      cameras.forEach(x=>x.setAttribute('aria-pressed',String(b===x)));
      applyView();schedule();
    };
    cameraRow.append(b);return b;
  });
  function project(){
    stage=null;status.hidden=false;fallback=wireframe(host3d,model,options);
    status.textContent='运动链投影';card.dataset.state='projection';schedule();
  }
  async function start(){
    if(started)return;
    started=true;
    try{
      model=await lessonModel();
      options.setup?.(model);
      schedule();
    }catch(e){
      started=false;status.textContent='模型暂未载入';
      const retry=el('button',null,'重试');retry.type='button';retry.onclick=()=>{retry.remove();start();};
      status.append(retry);console.warn(e);return;
    }
    try{
      if(!window.WebGL2RenderingContext){project();return;}
      const renderer=await import('./b93-stage.js?v=7');
      if(!card.isConnected)return;
      stage=await renderer.mount(host3d,model,{small:true,lesson:true,onLost:project});
      applyView();index=-2;status.hidden=true;card.dataset.state='ready';schedule();
    }catch(e){project();}
  }
  if('IntersectionObserver' in window){
    const io=new IntersectionObserver(entries=>{
      visible=entries.at(-1).isIntersecting;
      if(visible){start();schedule();}
      else stage?.setPlaying(false);
    },{rootMargin:'260px 0px'});
    io.observe(card);
  }else if(typeof requestAnimationFrame==='function'&&window.WebGLRenderingContext){
    visible=true;start();
  }
  return update;
}
