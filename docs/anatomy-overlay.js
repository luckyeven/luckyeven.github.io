import {Vector3} from './vendor/three/core.js';
import {worldState,gravityHold,support,toes} from './anatomy-motion.js?v=atlas1';
import {add,cross} from './b93-fk.js';

const ns='http://www.w3.org/2000/svg';
const scale=(v,s)=>v.map(x=>x*s);
const orange='#e77716',green='#009d83',blue='#386cea',violet='#8b56d3';
const colors=[blue,violet];
const axisColors=['#e35252','#199766','#4674f5'];

export function makeOverlay(host,model,joints,links){
  // One responsive vector overlay, projected through the current Three camera.
  // Reuse SVG nodes during gait playback; diagram geometry never enters picking.
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class','anatomy-overlay');
  svg.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
  host.append(svg);
  const pool=new Map(),pos=new Vector3();
  let camera,w,h;
  function shape(id,type,attrs,text){
    let node=pool.get(id);
    if(!node){
      node=document.createElementNS(ns,type);pool.set(id,node);svg.append(node);
    }
    node.active=true;
    if(node.style.display)node.style.display='';
    for(const [key,value] of Object.entries(attrs)){
      if(node.getAttribute(key)!==String(value))node.setAttribute(key,value);
    }
    if(text!==undefined&&node.textContent!==text)node.textContent=text;
    return node;
  }
  function xy(p){
    pos.fromArray(p).project(camera);
    return [w*.5*(1+pos.x),h*.5*(1-pos.y)];
  }
  const orient=p=>{pos.fromArray(p).transformDirection(camera.matrixWorldInverse);return [pos.x,-pos.y];};
  function path(id,points,color,width=2,dash='',alpha=1){
    const d=points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join('');
    shape(id,'path',{d,fill:'none',stroke:color,'stroke-width':width,'stroke-dasharray':dash,
      'stroke-linecap':'round','stroke-linejoin':'round',opacity:alpha});
  }
  function point(id,[cx,cy],fill,r=5){
    shape(id,'circle',{cx,cy,r,fill,stroke:'#fff','stroke-width':1.3});
  }
  function label(id,[x,y],text,color){
    if(!text)return;
    const length=Array.from(text).reduce((s,c)=>s+(c.charCodeAt(0)>127?12:6.8),14);
    x=Math.min(w-length-3,Math.max(3,x));y=Math.min(h-15,Math.max(14,y));
    shape(id+'-bg','rect',{x,y:y-11,width:length,height:22,fill:'#0e2039',rx:6,opacity:.91});
    shape(id+'-txt','text',{x:x+7,y:y+4,fill:color||'white','font-size':11.5,'font-weight':600},text);
  }
  function arrow(id,pts,color,width=2.5){
    const [x,y]=pts.at(-1),[x0,y0]=pts.at(-2),a=Math.atan2(y-y0,x-x0);
    const head=d=>[x-8*Math.cos(a+d),y-8*Math.sin(a+d)];
    path(id+'-edge',pts,'#fff',width+2,'',.78);
    path(id,pts,color,width);
    path(id+'-tip',[head(.51),[x,y],head(-.51)],color,width);
  }
  function force(id,{start,end,color,label:text},side=1){
    const from=xy(start),to=xy(end);
    if(Math.hypot(to[0]-from[0],to[1]-from[1])>=5)arrow(id,[from,to],color,3);
    point(id+'-at',from,color,4);
    if(text)label(id+'-label',[to[0]+(side>0?5:-10-text.length*7),to[1]-9],text);
  }
  function worldAxes(){
    const at=[37,h-41];
    for(let i=0;i<3;i++){
      const direction=orient([0,1,2].map(k=>Number(k===i)));
      const offset=n=>at.map((x,k)=>x+n*direction[k]);
      const end=offset(22);
      path('ref'+i,[at,end],axisColors[i],2.3);
      const length=Math.hypot(...direction);
      const [x,y]=length<.15?[at[0]+(i?7:-8),at[1]+10]:offset(31);
      shape('reflabel'+i,'text',{x,y:y+3,fill:axisColors[i],stroke:'#fff','stroke-width':1.5,
        'paint-order':'stroke','font-size':11,'font-weight':750,'text-anchor':'middle'},'XYZ'[i]);
    }
  }
  function layoutLines(exploding,current){
    for(const [i,{body,pivot}] of joints.entries()){
      const a=exploding?pivot:links.get(model.joints[i].parent);
      const pa=xy(pos.setFromMatrixPosition(a.matrixWorld).toArray());
      const pb=xy(pos.setFromMatrixPosition(body.matrixWorld).toArray());
      path('wire'+i,[pa,pb],i===current?orange:'#2b79b2',exploding?1.5:2.4,exploding?'4 4':'',.8);
    }
  }
  function paint(frame){
    svg.style.display=frame.enabled?'':'none';
    if(!frame.enabled||!frame.width||!frame.height)return;
    for(const node of pool.values())node.active=false;
    w=frame.width;h=frame.height;camera=frame.camera;
    const {options:o,state,current,mode,explosion}=frame;
    if(explosion||mode==='xray')layoutLines(explosion>0,current);
    if(!explosion&&state){
      if(o.axis||o.com||o.gravity||o.support||o.trail){
        const world=worldState(model,state),mass=world.com,joint=model.joints[current],pivot=joint&&world.joints[joint.name];
        const readout={mass,pivot};
        if(o.trail){
          const tips=toes(model,world);
          readout.toes=tips;
          tips.forEach((p,i)=>{
            const trail=o.trajectory?.[i];
            if(trail?.length){
              const trace=trail.map(xy);
              path('trajectory-edge'+i,trace,'#fff',4.5,'',.66);
              path('trajectory'+i,trace,colors[i],2.4);
            }
            point('toe'+i,xy(p),colors[i],4.5);
          });
        }
        if(o.com){
          const centre=xy(mass),floor=xy([mass[0],mass[1],0]);
          path('mass-edge',[centre,floor],'#fff',4,'',.69);
          path('mass-line',[centre,floor],green,2.5,'5 4');
          point('mass',centre,green,6);point('projection',floor,green,4);
          const x=centre[0]+(centre[0]>w*.62?-79:34);
          path('leader',[centre,[x+(x<centre[0]?37:0),centre[1]-14]],green,1.5);
          label('mass-note',[x,centre[1]-14],'质心','#8afce4');
        }
        if(o.support){
          readout.support=support(model,world);
          readout.support?.forEach(({p,force:n},i)=>{
            const length=.50*n/(model.mass*9.81);
            force('support'+i,{start:p,end:add(p,[0,0,length]),color:colors[i],
              label:(i?'右 ':'左 ')+n.toFixed(1)+' N'},i===Number(xy(readout.support[0].p)[0]<xy(readout.support[1].p)[0])?1:-1);
          });
        }
        if(o.axis&&pivot){
          const {p,axis}=pivot;
          const a=xy(add(p,scale(axis,-.12))),b=xy(add(p,scale(axis,.18))),c=xy(p);
          if(Math.hypot(c[0]-b[0],c[1]-b[1])>7){
            path('minus-axis',[a,c],orange,2,'4 3');
            arrow('plus-axis',[c,b],orange,3);
          }
          point('axis-pivot',c,orange);
          worldAxes();
        }
        if(o.gravity&&pivot){
          const moment=gravityHold(model,world,joint);
          readout.torque=moment;
          const {p,axis}=pivot,centre=xy(p);
          if(Math.abs(moment)>.0005){
            const a=cross(axis,Math.abs(axis[2])<.9?[0,0,1]:[1,0,0]);
            const u=scale(a,.11/Math.hypot(...a)),v=cross(axis,u);
            const arc=Array.from({length:21},(_,i)=>{
              const theta=(i/20*1.28-.55)*Math.PI*Math.sign(moment);
              return xy(add(p,add(scale(u,Math.cos(theta)),scale(v,Math.sin(theta)))));
            });
            arrow('torque',arc,orange);
          }
          label('torque-note',[centre[0]+(centre[0]>w*.52?-114:27),centre[1]+16],(Math.abs(moment)<.0005?'0.000':moment.toFixed(3))+' N·m','#ffcf93');
        }
        o.readout?.(readout);
      }
      o.forces?.forEach((f,i)=>force('applied'+i,f));
    }
    for(const node of pool.values())if(!node.active)node.style.display='none';
  }
  return {paint};
}
