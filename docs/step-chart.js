import {clip,sample,cases,trace} from './step-model.js?v=1';
import {goal,values} from './step-plot.js?v=2';

function add(parent,tag,attrs={},label){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v);
  if(label!==undefined)el.textContent=label;
  parent.append(el);
  return el;
}
const ref=trace(cases.reset);
export function stepChart(root,onTime,onZoom){
  let span=1000,start=0,projection,zoom=1;
  function center(ms,z){
    span=1000/z;
    start=clip(ms-span/2,0,1000-span);
    zoom=z;
  }
  function plot(s,continuous,sim){
    if(s.zoom!==zoom)center(s.ms,s.zoom);
    if(s.ms<start||s.ms>start+span)center(s.ms,s.zoom);
    const w=Math.max(236,Math.round(root.clientWidth)||560),h=w<430?171:206;
    const L=38,R=w-19,T=12,B=h-24;
    const key=s.plot,angle=key==='q',end=start+span;
    const series=[
      ['reference',ref,cases.reset],['contrast',continuous,s]
    ];
    if(sim)series.push(['sampled',sim.points,null]);
    let min=0,max=angle?goal:0;
    for(const [,points] of series){
      for(let i=start;i<=end;i++){
        min=Math.min(min,points[i][key]);
        max=Math.max(max,points[i][key]);
      }
    }
    // Round outwards to avoid clipping at the limits. All traces share one scale.
    let tick=angle?.1:.5;
    for(const dt of (angle?[.05,.1,.2,.5,1,2,5,10,20,50,100,200,500,1000]:[.5,1,2,4,5,10,20,25,50])){
      tick=dt;
      if(Math.ceil(max/tick)-Math.floor(min/tick)<=5)break;
    }
    const lo=Math.floor(min/tick),hi=Math.max(lo+1,Math.ceil(max/tick));
    const x=ms=>L+(R-L)*(ms-start)/span;
    const y=v=>B-(B-T)*(v/tick-lo)/(hi-lo);
    const svg=add(document.createDocumentFragment(),'svg',{
      viewBox:'0 0 '+w+' '+h,role:'img','aria-label':(angle?'关节角度，弧度':'控制力矩，牛米')+'。时间 '+start+' 至 '+end+' 毫秒。下方有游标读数。'
    });
    const grid=add(svg,'g',{class:'plot-grid'});
    const count=w<330?2:4;
    for(let i=0;i<=count;i++){
      const t=start+span*i/count;
      add(grid,'path',{d:'M'+x(t)+' '+T+'V'+B});
      add(grid,'text',{x:x(t),y:h-5,'text-anchor':'middle'},t);
    }
    for(let i=lo;i<=hi;i++){
      const v=i*tick;
      add(grid,'path',{d:'M'+L+' '+y(v)+'H'+R,class:v===(angle?goal:0)?'setpoint':''});
      add(grid,'text',{x:L-8,y:y(v)+4,'text-anchor':'end'},Number(v.toFixed(2)));
    }
    if(angle&&tick>goal)add(grid,'path',{d:'M'+L+' '+y(goal)+'H'+R,class:'setpoint'});
    for(const [cls,points,config] of series){
      const g=add(svg,'g',{class:cls});
      let d='M'+L+' '+y(points[start][key]).toFixed(2);
      for(let i=start+1;i<=end;i++){
        const xx=x(i).toFixed(2),yy=y(points[i][key]).toFixed(2);
        if(!angle&&!config){
          if(points[i].tau!==points[i-1].tau||i===end)d+='H'+xx+'V'+yy;
        }else d+='L'+xx+' '+yy;
      }
      add(g,'path',{d});
      if(config&&angle){
        const {peak}=values(config.j,config.kd,config.kp);
        if(peak!==null&&1000*peak>=start&&1000*peak<=end){
          add(g,'circle',{cx:x(peak*1000),cy:y(sample(config,peak*1000).q),r:3.8});
        }
      }
    }
    const cursor=add(svg,'g',{class:'step-cursor'});
    const line=add(cursor,'line',{y1:T,y2:B});
    const pins=series.map(([cls])=>add(add(cursor,'g',{class:cls}),'circle',{r:4}));
    projection={w,L,R,move(ms){
      line.setAttribute('x1',x(ms));line.setAttribute('x2',x(ms));
      pins.forEach((pin,i)=>{
        pin.setAttribute('cx',x(ms));
        pin.setAttribute('cy',y(series[i][1][ms][key]));
      });
    }};
    root.replaceChildren(svg);
    move(s.ms);
  }
  function move(ms){projection.move(ms)}
  function select(x){
    const box=root.getBoundingClientRect();
    const {w,L,R}=projection;
    onTime(Math.round(start+span*clip(((x-box.left)*w/box.width-L)/(R-L),0,1)));
  }
  root.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||e.button!==0)return;
    root.setPointerCapture(e.pointerId);select(e.clientX);
  });
  root.addEventListener('pointermove',e=>{
    if(root.hasPointerCapture(e.pointerId)&&e.pointerType!=='touch')select(e.clientX);
  });
  // Leave one-finger vertical scrolling and browser zoom outside the plot alone.
  let gesture=null;
  function distance(list){return Math.hypot(list[1].clientX-list[0].clientX,list[1].clientY-list[0].clientY)}
  root.addEventListener('touchstart',e=>{
    const l=e.touches;
    if(l.length===1)gesture={x:l[0].clientX,y:l[0].clientY};
    if(l.length===2){
      e.preventDefault();
      gesture={gap:Math.max(1,distance(l)),zoom};
    }
  },{passive:false});
  root.addEventListener('touchmove',e=>{
    const l=e.touches;
    if(!gesture)return;
    if(l.length===2&&gesture.gap){
      e.preventDefault();
      const z=2**clip(Math.round(Math.log2(gesture.zoom*distance(l)/gesture.gap)),0,2);
      if(z!==zoom)onZoom(z);
    }else if(l.length===1&&!gesture.gap){
      const dx=Math.abs(l[0].clientX-gesture.x),dy=Math.abs(l[0].clientY-gesture.y);
      if(dy>dx&&!gesture.drag){gesture=null;return}
      if(dx>4||gesture.drag){gesture.drag=true;e.preventDefault();select(l[0].clientX)}
    }
  },{passive:false});
  root.addEventListener('touchend',e=>{
    if(gesture&&!gesture.gap&&!gesture.drag&&e.changedTouches.length)select(e.changedTouches[0].clientX);
    gesture=null;
  });
  root.addEventListener('touchcancel',()=>{gesture=null});
  return {plot,move,visible:ms=>ms>=start&&ms<=start+span};
}
