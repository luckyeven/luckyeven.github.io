import {loadModel} from './b93-model.js?v=8';

// Source columns are policy-math's 29 coordinates, NOT URDF order. For this
// preview preserve the dominant local axis, including the B93 reversed right
// hip pitch, wrist Z sign and X/Z name change. Two neck joints stay neutral.
const columns=[0,3,6,9,13,17, 1,4,7,10,14,18, 2,5,8, 11,15,19,21,25,23,27, 12,16,20,22,26,24,28];
const reverse=new Set([6,19,26]);
export function transferAxis(selected){
  const index=columns.indexOf(selected);
  return {index,sign:reverse.has(index)?-1:1};
}
export function transfer(joints,q,selected){
  let clipped=0;
  const pose=joints.map(({lower,upper},i)=>{
    if(i>=columns.length)return 0;
    const rad=q[columns[i]]*(reverse.has(i)?-1:1);
    const value=Math.max(lower,Math.min(upper,rad));
    if(Math.abs(rad-value)>1e-6)clipped++;
    return value;
  });
  return {pose,clipped,index:columns.indexOf(selected)};
}

export function comparison(svg,flip,legend){
  const controls=document.createElement('div'),preview=document.createElement('div');
  const toggle=document.createElement('button'), link=document.createElement('a'),note=document.createElement('small');
  controls.className='transfer-bar';preview.className='b-stage transfer-body is-ready';note.className='transfer-note';
  toggle.type='button';toggle.textContent='映射到教学机器人';toggle.setAttribute('aria-pressed','false');
  link.href='./xuandun.html';link.textContent='打开 31 轴模型 ↗';
  controls.append(toggle,link);
  svg.after(preview,controls,note);
  let show=false,model,stage,last,index=-1,animation;
  function switchView(active){
    show=active;
    svg.toggleAttribute('hidden',show);
    if(legend)legend.hidden=show;
    preview.hidden=note.hidden=!show;
    flip.disabled=show;
    toggle.textContent=show?'返回台架图':'映射到教学机器人';
    toggle.setAttribute('aria-pressed',String(show));
    if(show)draw();
  }
  function draw(){
    if(!last||!stage||!show)return;
    const result=transfer(model.joints,last.q,last.j);
    if(index!==result.index){
      index=result.index;stage.focus(index);
      link.href='./xuandun.html?joint='+encodeURIComponent(model.joints[index].name);
    }
    stage.pose({q:result.pose});
    note.textContent='按主轴映射姿态，颈部归零。读数仍来自原台架。'+(result.clipped?'本帧有 '+result.clipped+' 个关节按教学机器人的限位截断。':'');
  }
  link.addEventListener('click',()=>{
    if(!last||!model)return;
    const {pose,index}=transfer(model.joints,last.q,last.j);
    link.href='./xuandun.html?joint='+encodeURIComponent(model.joints[index].name)+'#frame='+[...pose,0,0,0,0,0,0].map(v=>+v.toFixed(6)).join(',');
  });
  toggle.onclick=async()=>{
    if(stage){switchView(!show);return;}
    toggle.disabled=true;toggle.textContent='载入中…';
    try{
      const [renderer,data]=await Promise.all([import('./b93-stage.js?v=8'),loadModel()]);
      model=data;
      preview.hidden=false;
      stage=await renderer.mount(preview,model,{small:true,lesson:true,onLost:()=>switchView(false)});
      switchView(true);
    }catch{
      switchView(false);toggle.textContent='重试三维预览';
    }finally{toggle.disabled=false;}
  };
  switchView(false);
  // Keep the original mathematical diagram available even if 3D is unavailable.
  if('IntersectionObserver' in window){
    const watch=new IntersectionObserver(entries=>{
      if(!entries.at(-1).isIntersecting)return;
      watch.disconnect();
      if(!stage&&!toggle.disabled)toggle.click();
    },{rootMargin:'120px 0px'});
    watch.observe(controls);
  }
  return (q,j)=>{
    last={q,j};
    if(show && !animation)animation=requestAnimationFrame(()=>{animation=0;draw();});
  };
}
