import {forward,basePosition,sub} from './b93-fk.js';
import {euler} from './b93-lesson.js';
import {poseFromFrame} from './b93-model.js?v=6';

function stroke(start,v,scale,label,color){
  return {start,end:start.map((x,i)=>x+v[i]*scale),label,color};
}
function forces(row,load){
  const list=[];
  if(row.pos)list.push(stroke(row.pos,[0,0,-load*9.81],.007,(load*9.81).toFixed(1)+' N','#c46910'));
  if(row.push)list.push(stroke(row.at,[row.push,0,0],.002,Math.round(row.push)+' N','#c46910'));
  if(row.cop)list.push(stroke(row.cop,[row.fx,0,row.fz],.00054,'地面 '+Math.round(row.fz)+' N','#008975'));
  return list;
}
function projector(node,model){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 400 400');svg.setAttribute('aria-label','运动链投影');svg.setAttribute('role','img');
  const line=(a,b,color,w)=>{
    const n=document.createElementNS(ns,'line');
    for(const [key,value] of Object.entries({x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:color,'stroke-width':w,'stroke-linecap':'round'}))n.setAttribute(key,value);
    svg.append(n);
  };
  node.replaceChildren(svg);
  return (pose,active,view,arrows)=>{
    const q=Object.fromEntries(model.joints.map((j,i)=>[j.name,pose.q[i]]));
    const ref=forward(model,q,pose.rot,pose.move);
    const angle=view==='front'?0:view==='angle'?.62:Math.PI/2;
    const xy=([x,y,z])=>[200+176*(y*Math.cos(angle)-x*Math.sin(angle)),361-176*z];
    svg.replaceChildren();line([24,361],[376,361],'var(--muted)',1);
    for(const [i,j] of model.joints.entries()){
      const p=ref.links[j.child].p;
      line(xy(ref.links[j.parent].p),xy(p),i===active?'#f78925':'#4571a5',8);
      line(xy(p),xy(p),i===active?'#f78925':'#7facdd',11);
    }
    for(const {start,end,color} of arrows)line(xy(start),xy(end),color,5);
    const t=document.createElementNS(ns,'text');
    t.textContent='关节投影 · WebGL 不可用';t.setAttribute('x','200');t.setAttribute('y','391');t.setAttribute('text-anchor','middle');t.setAttribute('fill','currentColor');svg.append(t);
  };
}

export function sceneViewer(model,choose,onChange){
  const node=document.getElementById('scene'),box=document.getElementById('boxes');
  const cameras=[...document.querySelectorAll('[data-camera]')];
  const home=forward(model);
  let engine,fallback,mode='body',camera='detail',active=-2,pose=poseFromFrame(),arrows=[];
  function view(which){
    camera=which;
    for(const b of cameras)b.setAttribute('aria-pressed',b.dataset.camera===camera?'true':'false');
    if(camera==='detail'&&active>=0){
      const joint=model.joints[active].name;
      const center=[...home.joints[joint].p];
      const length=/hip|waist/.test(joint)?.99:/knee|shoulder/.test(joint)?.64:/elbow/.test(joint)?.44:.23;
      center[2]+=(/waist|neck/.test(joint)?.33:-.36)*length;
      const side=/pitch|elbow/.test(joint);
      engine?.view(side?'left':'angle',center,Math.max(1.05,length*3.6,1.1*length*node.clientHeight/Math.max(1,node.clientWidth)));
    }else engine?.view(which==='detail'?'left':which);
    fallback?.(pose,active,camera,arrows);
  }
  function fallbackNow(){
    engine=null;
    fallback=projector(node,model);
    box.disabled=true;cameras[0].disabled=true;
    view(camera==='detail'?'left':camera);
  }
  async function start(){
    try{
      if(!window.WebGL2RenderingContext){fallbackNow();return;}
      const {mount}=await import('./b93-stage.js?v=atlas1');
      engine=await mount(node,model,{lesson:true,onLost:fallbackNow,onPick:i=>choose(model.joints[i].name)});
      node.querySelector('img')?.remove();
      engine.focus(active,mode);engine.layers({forces:arrows});
      view(camera);engine.pose(pose);
    }catch(e){console.warn('三维显示不可用',e);fallbackNow();}
  }
  start();
  for(const b of cameras)b.onclick=()=>view(b.dataset.camera);
  box.onclick=()=>{
    mode=mode==='body'?'collision':'body';box.setAttribute('aria-pressed',String(mode==='collision'));engine?.focus(active,mode);
  };
  const expand=document.getElementById('expand'),panel=document.querySelector('.phys-view');
  expand.onclick=()=>{
    const on=panel.classList.toggle('expanded');
    expand.title=on?'还原视图':'展开实验视图';expand.setAttribute('aria-label',expand.title);
    requestAnimationFrame(()=>view(camera));
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&panel.classList.contains('expanded'))expand.click();
  });
  return {
    focus(id){
      if(id===active)return;
      active=id;
      cameras[0].hidden=id<0;
      view(id<0||fallback?'left':'detail');
      engine?.focus(id,mode);
    },
    idle(){engine?.setPlaying(false);},
    show(row,config,now){
      pose=poseFromFrame();
      if(config.mode==='joint')pose.q[active]=row.q;
      else{
        const [x,y,z,w,i,j,k,...q]=row.root;
        pose.move=sub([x,y,z],basePosition);
        pose.rot=euler([i,j,k,w]);
        if(q.length)pose.q=q;
      }
      arrows=forces(row,config.load);
      engine?.layers({forces:arrows});engine?.pose(pose,now);
      fallback?.(pose,active,camera,arrows);
    }
  };
}

export function traceChart(host,onSeek){
  const W=520,H=144,x=t=>57+222*t;
  let y,last,field;
  host.style.cursor='crosshair';
  function seek(event){
    const chart=host.querySelector('svg');
    if(!chart)return;
    const rect=chart.getBoundingClientRect();
    onSeek(Math.min(last,Math.max(0,((event.clientX-rect.x)/rect.width*W-57)/222)));
  }
  host.onpointerdown=e=>{host.setPointerCapture(e.pointerId);seek(e);};
  host.onpointermove=e=>{if(host.hasPointerCapture(e.pointerId))seek(e);};
  return {
    draw(a,b,metric){
      field=metric.sample;
      last=a.samples.at(-1).t;
      const target=metric.target?.(a);
      const data=[...a.samples,...b.samples].map(field).filter(Number.isFinite);
      if(Number.isFinite(target))data.push(target);
      const lo=Math.min(0,...data),hi=Math.max(.001,...data);
      y=v=>H-127*(v-lo)/(hi-lo);
      function path(trace){
        let pen=false,d='';
        for(const r of trace.samples){
          const v=field(r);
          if(Number.isFinite(v)){
            d+=(pen?'L':'M')+x(r.t).toFixed(2)+' '+y(v).toFixed(2);
            pen=true;
          }else pen=false;
        }
        return d;
      }
      const label=n=>+n.toFixed(hi-lo>100?0:hi-lo>5?1:hi-lo>.1?2:4);
      const zone=a.config.mode==='contact'?`<rect x="${x(.3)}" width="${222*a.config.pulse/1000}" y="15" height="130" fill="var(--amber)" opacity=".11"/>`:'';
      const guide=Number.isFinite(target)?`<path d="M57 ${y(target)}H501" stroke="var(--amber)" stroke-width="1.7" stroke-dasharray="2 4"/>`:'';
      const rows=[0,.5,1].map(f=>{
        const h=lo+f*(hi-lo);
        return `<path d="M57 ${y(h)}H501" stroke="var(--edge)"/><text x="50" y="${y(h)+4}" text-anchor="end">${label(h)}</text>`;
      }).join('');
      const ticks=[0,.5,1,1.5,2].map(t=>`<text x="${x(t)}" y="166" text-anchor="middle">${t} s</text>`).join('');
      host.innerHTML=`<svg viewBox="0 0 520 174" aria-label="${metric.label}随时间的两组计算结果" role="img">
        ${zone}${rows}${ticks}${guide}
        <path d="${path(a)}" fill="none" stroke="var(--curve)" stroke-width="2.4"/>
        <path d="${path(b)}" fill="none" stroke="var(--green)" stroke-width="1.9" stroke-dasharray="6 4"/>
        <path class="cursor" stroke="currentColor" opacity=".45" stroke-dasharray="3 3"/>
        <circle class="point" r="5.3" stroke="var(--surface)" stroke-width="2" fill="var(--curve)"/>
      </svg>`;
    },
    mark(row){
      const cursor=host.querySelector('.cursor');
      if(!cursor)return;
      cursor.setAttribute('d',`M${x(row.t)} 10V${H}`);
      const v=field(row),point=host.querySelector('.point');
      point.setAttribute('cx',x(row.t));point.setAttribute('cy',Number.isFinite(v)?y(v):0);
      point.style.display=Number.isFinite(v)?'':'none';
    }
  };
}
