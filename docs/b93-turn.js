// F07 only. Same sampling instant, contact boxes and decision windows as
// SuperMimic scripts/b93_turn.py. Frame numbers are in the 50 Hz reference.
const fps=50,steps=8,eps=1e-6,deg=180/Math.PI;
const flips=[[69,106],[106,141],[141,176]],punch=187,touch=215;
const messages={
  short_turn:'空中未转满一周',missing_flight:'未检测到有效腾空',wrong_sequence:'前翻衔接异常',
  pre_rotation:'地面提前转体',inverted:'腾空倾角过大',reversal:'转体方向反复',
  overspin:'转体过量',nonfoot_contact:'非足部触地',landing_heading:'落地方向偏差',
  unstable_finish:'落地未站稳'
};
export function turnFailure({reasons}){
  return messages[Object.keys(messages).find(k=>reasons.includes(k))]??'末跳未通过';
}

// mj_step updates qpos, but its contact and pose caches still describe
// the beginning of the substep. Never mix qpos with those caches.
export function turnSampler(mj,m){
  function id(type,name){
    const index=mj.mj_name2id(m,type.value,name);
    if(index<0)throw Error('转体检测缺少模型部件 '+name);
    return index;
  }
  const floor=id(mj.mjtObj.mjOBJ_GEOM,'floor'),base=id(mj.mjtObj.mjOBJ_BODY,'BASE_S');
  const feet=['L','R'].flatMap(side=>[0,1,2,3].map(i=>id(mj.mjtObj.mjOBJ_GEOM,side+'_FOOT_c'+i)));
  const sizes=m.geom_size.slice();
  return d=>{
    const matrix=d.geom_xmat,pos=d.geom_xpos,body=d.xmat,p=d.xpos;
    const low=[Infinity,Infinity];
    for(const [i,g] of feet.entries()){
      const k=g*9+6,h=g*3;
      const radius=Math.abs(matrix[k])*sizes[h]+Math.abs(matrix[k+1])*sizes[h+1]+Math.abs(matrix[k+2])*sizes[h+2];
      low[i>>2]=Math.min(low[i>>2],pos[h+2]-radius);
    }
    let other=false;
    if(d.ncon){
      const contacts=d.contact;
      try{
        for(let i=0;i<contacts.size();i++){
          const c=contacts.get(i);
          try{
            if(c.geom1!==floor&&c.geom2!==floor)continue;
            const foot=feet.indexOf(c.geom1===floor?c.geom2:c.geom1);
            if(foot<0)other=true;
            else low[foot>>2]=Math.min(0,low[foot>>2]);
          }finally{c.delete()}
        }
      }finally{contacts.delete()}
    }
    const r=base*9,b=base*3;
    return {left:low[0],right:low[1],other,yaw:Math.atan2(body[r+3],body[r]),
      pitch:Math.atan2(-body[r+6],body[r+8]),up:body[r+8],x:p[b],y:p[b+1],z:p[b+2]};
  };
}

function unwrap(samples,key){
  let shift=0;
  return samples.map((s,i)=>{
    if(i){
      const d=s[key]-samples[i-1][key];
      if(d>Math.PI)shift-=360;
      if(d< -Math.PI)shift+=360;
    }
    return s[key]*deg+shift;
  });
}
const range=xs=>Math.max(...xs)-Math.min(...xs);
const crossing=(a,b)=>Math.min(1,Math.max(0,a/(a-b)));
function clearance(s){
  const h=Math.min(s.left,s.right);
  return Math.abs(h)<=eps||s.other&&h>0?0:h;
}

export function scoreTurn(samples,finished=true){
  const reasons=[],n=samples.length,now=(n-1)/steps;
  const result={passed:false,twist_pass:false,landing_pass:false,phase:'before',
    air_yaw_deg:0,takeoff_frame:null,contact_frame:null,reasons};
  if(now<punch-8)return result;
  const h=samples.map(clearance);
  // Ignore toe chatter. Once the first sustained departure starts, even one
  // contact sample terminates the turn. Later hops do not add any degrees.
  let i,j;
  for(let k=(punch-8)*steps;k<=Math.min(n-1,(punch+10)*steps);k++){
    if(h[k-1]>0||h[k]<=0)continue;
    let end=k;
    while(end<n&&h[end]>0)end++;
    if(end===n||(end-k>=2*steps&&Math.max(...h.slice(k,end))>=.005)){
      i=k;j=end;break;
    }
  }
  if(i===undefined){
    if(now<=punch+10)return result;
    result.phase='landed';
    reasons.push('missing_flight');
  }else{
    const landed=j<n,span=samples.slice(i-1,j+1),yaw=unwrap(span,'yaw');
    const u=crossing(h[i-1],h[i]);
    yaw[0]+=u*(yaw[1]-yaw[0]);
    const start=(i-1+u)/steps;
    let end=now;
    if(landed){
      const v=crossing(h[j-1],h[j]);
      yaw[yaw.length-1]=yaw.at(-2)+v*(yaw.at(-1)-yaw.at(-2));
      end=(j-1+v)/steps;
    }
    let turn=yaw.at(-1)-yaw[0];
    if(Math.abs(turn-360)<1e-8)turn=360;
    const duration=(end-start)/fps,peak=Math.max(...h.slice(i,j));
    const heading=((yaw.at(-1)+180)%360+360)%360-180;
    const reverse=yaw.reduce((sum,val,k)=>k?sum+Math.max(0,yaw[k-1]-val):0,0);
    Object.assign(result,{phase:landed?'landed':'air',takeoff_frame:start,contact_frame:landed?end:null,
      air_yaw_deg:turn,duration_s:duration,peak_clearance_m:peak,reverse_deg:reverse,
      launch_heading_deg:yaw[0],landing_heading_deg:landed?heading:null});
    if(!landed&&!finished)return result;
    if(!landed||duration<.30||duration>.78||peak<.04||Math.abs(end-touch)>10)reasons.push('missing_flight');
    const pitch=unwrap(samples,'pitch');
    result.front_pitch_deg=flips.map(([a,b])=>pitch[b*steps]-pitch[a*steps]);
    if(!flips.every(([a,b],k)=>{
      const rotation=result.front_pitch_deg[k];
      return rotation>=290&&rotation<=430&&
        samples.slice(a*steps,b*steps).some((s,t)=>s.up<-.6&&h[a*steps+t]>0)&&
        h.slice((b-6)*steps,(b+7)*steps).some(v=>v<=0);
    }))reasons.push('wrong_sequence');
    if(span.some(s=>s.up<.6))reasons.push('inverted');
    const prior=h.findIndex((v,k)=>k>=171*steps&&k<i&&v<=0);
    if(prior>=0){
      result.ground_yaw_range_deg=range(unwrap(samples.slice(prior,i),'yaw'));
      if(result.ground_yaw_range_deg>25||Math.abs(yaw[0])>20)reasons.push('pre_rotation');
    }
    if(reverse>6||Math.min(...yaw)<yaw[0]-3)reasons.push('reversal');
    if(turn<360)reasons.push('short_turn');
    if(Math.max(...yaw)-yaw[0]>380)reasons.push('overspin');
    if(landed&&Math.abs(heading)>22)reasons.push('landing_heading');
    if(samples.some(s=>s.other))reasons.push('nonfoot_contact');
    result.twist_pass=!reasons.length;
  }
  if(finished){
    result.phase='finished';
    let controlled=false;
    if(j<n){
      result.post_yaw_range_deg=range(unwrap(samples.slice(j),'yaw'));
      result.post_rebound_m=Math.max(0,...h.slice(j));
      controlled=result.post_yaw_range_deg<=25&&result.post_rebound_m<.04;
    }
    const tail=samples.slice(-12*steps-1);
    result.finish_drift_m=Math.hypot(...['x','y','z'].map(key=>range(tail.map(s=>s[key]))));
    result.double_support_fraction=tail.filter(s=>s.left<=eps&&s.right<=eps).length/tail.length;
    const stable=result.double_support_fraction>=.9&&result.finish_drift_m<=.08&&
      tail.every(s=>s.z>=.94&&s.up>=.94&&Math.abs(s.yaw)<=25/deg)&&!samples.some(s=>s.other);
    result.settled_pass=stable;
    result.post_control_pass=controlled;
    if(!stable||(result.twist_pass&&!controlled))reasons.push('unstable_finish');
    result.landing_pass=stable&&controlled;
    result.passed=result.landing_pass&&result.twist_pass;
  }
  return result;
}
