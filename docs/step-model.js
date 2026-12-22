// Times on the display and delay buffers are integer milliseconds.
import {step} from './pd-math.js?v=step2';
import {goal} from './step-plot.js?v=2';

export const cases={
  reset:{j:.10,kp:40,kd:2},load:{j:.20,kp:40,kd:2},
  ratio:{j:.20,kp:40,kd:Math.sqrt(8)},both:{j:.20,kp:80,kd:4}
};
export const initial={...cases.load,sim:0,hz:200,delay:40,lag:0,limit:10,drag:0,gap:0,noise:0,plot:'q',ms:200,zoom:1};
const choices={hz:[50,200,1000],plot:['q','tau'],zoom:[1,2,4],sim:[0,1]};
const ranges={j:[5,30,100],kp:[10,120,1],kd:[0,1400,100],ms:[0,1000,1],
  delay:[0,60,1],lag:[0,60,1],limit:[1,50,1],drag:[0,20,10],gap:[0,30,1],noise:[0,10,1]};
export const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function decode(search){
  const s={...initial}, query=new URLSearchParams(search);
  for(const name of Object.keys(s)){
    const raw=query.get(name);
    if(raw===null||raw.trim()==='')continue;
    const x=name==='plot'?raw:Number(raw);
    if(name in choices){
      if(choices[name].includes(x))s[name]=x;
    }else if(Number.isFinite(x)){
      const [lo,hi,k]=ranges[name];
      if(x*k>=lo-1e-8&&x*k<=hi+1e-8)s[name]=Math.round(x*k)/k;
    }
  }
  // Leave exact gain matches exact, even when the slider thumb is rounded to .01.
  if(query.get('kd')==='half')s.kd=Math.sqrt(s.j*s.kp);
  if(query.get('kd')==='critical')s.kd=2*Math.sqrt(s.j*s.kp);
  return s;
}
export function encode(state){
  const params=new URLSearchParams(),c=Math.sqrt(state.j*state.kp);
  for(const key of Object.keys(initial)){
    if(state[key]===initial[key])continue;
    let value=state[key];
    if(key==='kd'&&value!==Math.round(value*100)/100){
      if(value===c)value='half';
      if(value===2*c)value='critical';
    }
    params.set(key,value);
  }
  return params.toString();
}
export function sample({j,kp,kd},ms){
  return step(j,kp,kd,goal,ms/1000);
}
export function trace(config){
  return Array.from({length:1001},(_,ms)=>sample(config,ms));
}
// Kinematic play at the output only. No reflected impact or feedback from the load.
export const play=(prev,shaft,width)=>clip(prev,shaft-width/2,shaft+width/2);

export function simulate({j,kp,kd,hz,delay,lag,limit,drag,gap,noise}){
  const period=1000/hz,dt=.001;
  // Exact evolution of J v' = tau - b v over each 1 ms segment of held torque.
  const a=drag/j;
  const weight=a===0?dt:-Math.expm1(-a*dt)/a;
  const integral=a===0?.5*dt*dt:(dt-weight)/a;
  const points=[],arrival=Math.ceil(delay/period)*period;
  let shaft=0,v=0,q=0,tau=0,raw=0,clippedMs=0,peak=0,seed=705;
  for(let ms=0;ms<=1000;ms++){
    // The policy issues a constant goal every 20 ms from t = 0 onward.
    // Drive feedback comes from the input shaft on the 1 ms sampling grid.
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const measured=shaft+(seed/2**31-1)*noise/1000;
    if(ms%period===0){
      const y=lag?points[ms-lag]:{measured,v};
      const desired=ms>=delay?goal:0;
      raw=kp*(desired-(y?.measured??0))-kd*(y?.v??0);
      tau=clip(raw,-limit,limit);
    }
    if(tau!==raw&&ms<1000)clippedMs++;
    points.push({shaft,q,v,tau,raw,measured});
    if(q>points[peak].q)peak=ms;
    const dv=(tau-drag*v)/j;
    shaft+=v*dt+dv*integral;
    v+=dv*weight;
    q=play(q,shaft,gap/1000);
  }
  return {points,arrival,clippedMs,peak};
}
