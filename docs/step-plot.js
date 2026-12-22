// Both the course overview and the derivation use the same analytical step.
import {step,tuning,responseMetrics} from './pd-math.js?v=step2';
export const kp=40, goal=.2;
export function values(J,kd,stiffness=kp){
 const {omega,zeta}=tuning(J,stiffness,kd);
 const {overshoot,t90}=responseMetrics(J,stiffness,kd);
 const peak=zeta<1?Math.PI/(omega*Math.sqrt((1-zeta)*(1+zeta))):null;
 return {omega,zeta,overshoot,t90,peak};
}
const ns='http://www.w3.org/2000/svg';
function node(tag,attrs,text){
 const el=document.createElementNS(ns,tag);
 for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
 if(text!==undefined)el.textContent=text;
 return el;
}
export function drawResponse(root,J,kd,compact=false){
 const w=compact?440:560,h=compact?125:236,L=40,R=w-15,T=9,B=h-23;
 const ymax=compact?.30:.40, x=t=>L+(R-L)*t, y=q=>B-(B-T)*q/ymax;
 const svg=node('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':'0 至 1 秒内的角度（rad），原惯量 0.10 kg·m² 超调 16.3%，对照组超调 '+values(J,kd).overshoot.toFixed(1)+'%'});
 const grid=node('g',{class:'plot-grid'});
 svg.append(grid);
 for(const t of [0,.25,.5,.75,1]){
   grid.append(node('path',{d:'M'+x(t)+' '+T+'V'+B}),
     node('text',{x:x(t),y:h-4,'text-anchor':'middle'},t===1?'1 s':t));
 }
 for(let i=0;i<=Math.round(ymax*10);i++){
   const Y=y(i/10);
   grid.append(node('path',{d:'M'+L+' '+Y+'H'+R,class:i===2?'setpoint':''}),
      node('text',{x:L-8,y:Y+4,'text-anchor':'end'},i?(i/10).toFixed(1):'0'));
 }
 for(const [m,b,cls] of [[.1,2,'reference'],[J,kd,'contrast']]){
   const g=node('g',{class:cls});
   const coords=Array.from({length:321},(_,i)=>{
     const t=i/320;
     return (i?'L':'M')+x(t).toFixed(2)+' '+y(step(m,kp,b,goal,t).q).toFixed(2);
   });
   const peak=values(m,b).peak;
   g.append(node('path',{d:coords.join('')}));
   if(peak!==null&&peak<=1)g.append(node('circle',{cx:x(peak),cy:y(step(m,kp,b,goal,peak).q),r:4.4}));
   svg.append(g);
 }
 root.replaceChildren(svg);
}
