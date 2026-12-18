// A reproducible, synthetic policy. No learned checkpoint or device interface.
export const names=['左髋俯仰','右髋俯仰','腰偏航','左髋横滚','右髋横滚','腰横滚','左髋偏航','右髋偏航','腰俯仰',
  '左膝','右膝','左肩俯仰','右肩俯仰','左踝俯仰','右踝俯仰','左肩横滚','右肩横滚','左踝横滚','右踝横滚',
  '左肩偏航','右肩偏航','左肘','右肘','左腕俯仰','右腕俯仰','左腕偏航','右腕偏航','左腕横滚','右腕横滚'];
export const fields=[
  ['omega','角速度',3,'#3667cf',['ωx','ωy','ωz'],'rad/s'],
  ['gravity','重力投影',3,'#7d55b8',['gx','gy','gz'],''],
  ['command','速度命令',3,'#087b72',['vx','vy','ωz*'],''],
  ['pos','相对位置',29,'#be580e',names,'rad'],
  ['vel','相对速度',29,'#18759d',names,'rad/s'],
  ['last','上次动作',29,'#b13e70',names,'']
];
export const q0=Object.freeze(names.map((_,j)=>[0,1,13,14].includes(j)?-.2:[9,10].includes(j)?.4:0));
export const zeros=()=>Array(29).fill(0);
export const clip=(x,b)=>Math.min(b,Math.max(-b,x));
const historySize=h=>{if(h!==8&&h!==3)throw RangeError('示例仅支持 3 或 8 帧');return h;};
function check(a,n){
  if (!a || a.length!==n || !Array.from(a).every(Number.isFinite)) throw TypeError('请检查向量长度和有限性');
  return a;
}
export function start(){
  const q=q0.slice(),dq=zeros();q[9]+=.2;dq[9]=-.5;
  return {q,dq,command:[.8,.1,.3],omega:[.04,-.08,.12],roll:0,pitch:10*Math.PI/180,last:zeros()};
}
export function observe({omega,roll:r,pitch:p,command,q,dq,last}){
  const gravity=[Math.sin(p),-Math.sin(r)*Math.cos(p),-Math.cos(r)*Math.cos(p)];
  const frame={omega:omega.slice(),gravity,command:command.slice(),pos:q.map((v,j)=>v-q0[j]),vel:dq.slice(),last:last.slice()};
  for (const [key,,n] of fields)check(frame[key],n);
  return frame;
}
// The current sample is a preview. Editing a slider never consumes an extra frame.
export function frames(past,now,H){
  historySize(H);
  const all=[...past,now].slice(-H);
  return [...Array(H-all.length).fill(all[0]),...all];
}
export function span(k,H){return H*fields.slice(0,k).reduce((n,f)=>n+f[2],0);}
export function offset(k,H,j,lag=0){
  const n=fields[k]?.[2];
  if(!n||![j,lag].every(Number.isInteger)||j<0||j>=n||lag<0||lag>=historySize(H))throw RangeError('观测索引越界');
  return span(k,H)+(H-1-lag)*n+j;
}
export function locate(i,H){
  if(!Number.isInteger(i)||i<0||i>=96*historySize(H))throw RangeError('输入列越界');
  const k=fields.findIndex((_,k)=>i<span(k+1,H)),n=fields[k][2],v=i-span(k,H);
  return {k,j:v%n,lag:H-1-Math.floor(v/n)};
}
export function encode(rows,bug='none'){
  historySize(rows.length);
  if(bug==='frame')return rows.flatMap(r=>fields.flatMap(([key])=>Array.from(r[key])));
  return fields.flatMap(([key,,n])=>(bug==='reverse'?[...rows].reverse():rows).flatMap(r=>{
    let v=Array.from(check(r[key],n));
    if(key==='pos'){
      if(bug==='absolute')v=v.map((x,i)=>x+q0[i]);
      if(bug==='deg')v=v.map(x=>x*180/Math.PI);
      if(bug==='swap')[v[9],v[10]]=[v[10],v[9]];
    }
    if(bug==='rate'&&key==='omega')v[2]=r.command[2];
    return v;
  }));
}
const sizes=[512,256,128,29];
export const bias=(l,o)=>((o*3+l*5)%11-5)*.002;
export const elu=x=>x>=0?x:Math.expm1(x);
const weights=new Map();
export function model(H){
  historySize(H);
  if(weights.has(H))return weights.get(H);
  const layers=sizes.map((height,l)=>{
    const width=l?sizes[l-1]:96*H;
    return Array.from({length:height},(_,o)=>{
      const row=Float64Array.from({length:width},(_,i)=>((o*37+i*17+l*13+o*i*7)%101-50)*.00024);
      if(o<29){
        if(l) row[o]+=1;
        else{
          const sign=o%2?1:-1;
          for (const [k,j,w] of [[0,2,.08],[1,0,.2],[2,0,.6],[2,1,.2*sign],[2,2,.35*sign],[3,o,-1.2],[4,o,-.08],[5,o,.18]])
            row[offset(k,H,j)]+=w;
        }
      }
      return row;
    });
  });
  weights.set(H,layers);return layers;
}
export function forward(x){
  const H=historySize(x.length/96),layers=model(H);
  check(x,96*H);
  let v=x,z;const activations=[];
  for(const [l,w] of layers.entries()){
    const out=w.map((row,o)=>{
      let s=bias(l,o);
      for(let i=0;i<row.length;i++)s+=row[i]*v[i];
      return s;
    });
    if(!l)z=out;
    v=l<3?out.map(elu):out;
    activations.push(v);
  }
  const action=v.map(y=>clip(y,1)),target=action.map((a,i)=>q0[i]+.25*a);
  return {x,z,h1:activations[0],h2:activations[1],h3:activations[2],raw:v,action,target};
}
// Independent inertias for inspecting the four inner updates, without gravity or contacts.
export function substeps(state,target){
  let q=state.q.slice(),dq=state.dq.slice();
  return Array.from({length:4},()=>{
    const demand=q.map((v,j)=>80*(target[j]-v)-3*dq[j]);
    const tau=demand.map(u=>clip(u,20));
    const afterDq=dq.map((v,j)=>v+.005*tau[j]/.25);
    const afterQ=q.map((v,j)=>v+.005*afterDq[j]);
    const step={q,dq,demand,tau,afterQ,afterDq};
    q=afterQ;dq=afterDq;
    return step;
  });
}
export function tick(state,past=[],H=8){
  const now=observe(state),rows=frames(past,now,H),policy=forward(encode(rows));
  const steps=substeps(state,policy.target),end=steps[3];
  const next={...state,q:end.afterQ.slice(),dq:end.afterDq.slice(),last:policy.action.slice()};
  return {...policy,now,rows,steps,next,tau:steps[0].tau,q_next:next.q,dq_next:next.dq};
}
