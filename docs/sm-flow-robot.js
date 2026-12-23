import {mountXuandun} from './sm-xuandun.js?v=2';
import {euler} from './b93-lesson.js';
import {basePosition,sub} from './b93-fk.js';
import {cycle} from './sm-cycle.js?v=674200';

export const knee=cycle.joints.indexOf('left_knee_pitch');
export function poseAt(trace,ms){
 // The slider stops on a recorded integration step. No interpolation of
 // angles, root orientation or contact poses between simulation samples.
 const i=Math.max(0,Math.min(trace.states.length-1,Math.round(ms/cycle.dtMs)));
 const state=trace.states[i];
 const [x,y,z,w,qx,qy,qz]=state;
 return {q:state.slice(7),move:sub([x,y,z],basePosition),rot:euler([qx,qy,qz,w])};
}
export function mountRobot(container,signal,step){
 const trace=step===23?cycle.exercise:cycle.play;
 const show=mountXuandun(container,signal);
 const points=trace.states.map(row=>row[7+knee]);
 const lo=Math.min(...points),hi=Math.max(...points);
 const path=points.map((v,i)=>[4+11*i,4+32*(hi-v)/(hi-lo)]);
 let chart;
 if(step===2){
  chart=document.createElement('div');chart.className='fl-knee';
  chart.innerHTML=`<span>左膝角变化</span><svg aria-hidden="true" viewBox="0 0 96 40">
   <path d="M4 4H92M4 20H92M4 36H92" stroke="currentColor" opacity=".14" fill="none"/>
   <polyline points="${path.join(' ')}" stroke="currentColor" opacity=".3" stroke-width="2" fill="none"/>
   <polyline data-segment stroke="currentColor" stroke-width="2" fill="none"/>
   <circle r="3.5" fill="currentColor"/></svg><b></b>`;
  container.append(chart);
 }
 function update(ms){
  const pose=poseAt(trace,ms);
  show(pose);
  if(chart){
   const i=Math.round(ms/cycle.dtMs),dot=chart.querySelector('circle');
   dot.setAttribute('cx',path[i][0]);dot.setAttribute('cy',path[i][1]);
   chart.querySelector('[data-segment]').setAttribute('points',path.slice(0,i+1).join(' '));
   chart.querySelector('b').textContent=((pose.q[knee]-points[0])*1000).toFixed(2).replace('-','−')+' mrad';
  }
  return pose.q[knee];
 }
 update.focus=show.focus;
 update(0);
 return update;
}
