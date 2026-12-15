export const tau=2*Math.PI;
export const db=a=>20*Math.log10(a);
export function response(f,corner,delayMs=0,zeta=null,k=1){
  const r=f/corner, x=zeta===null?1:1-r*r, y=zeta===null?r:2*zeta*r;
  const gain=k/Math.hypot(x,y);
  return {gain,mag:db(gain),phase:-Math.atan2(y,x)*360/tau-.36*f*delayMs};
}
export function margins(fg,fp,ms){
  const k=tau*fg*Math.hypot(1,fg/fp);
  function at(f){
    return {mag:db(k/(tau*f*Math.hypot(1,f/fp))),
      phase:-90-Math.atan(f/fp)*360/tau-.36*f*ms};
  }
  const pm=180+at(fg).phase;
  if(ms===0)return {at,pm,gm:Infinity,fc:Infinity,k};
  let lo=0,hi=250/ms;
  for(let i=0;i<65;i++){
    const mid=(hi+lo)/2;
    if(at(mid).phase>-180)lo=mid;
    else hi=mid;
  }
  return {at,pm,gm:-at(hi).mag,fc:hi,k};
}

export function synthetic(){
  const rows=['t_s,f_hz,command,measured'];
  let start=0;
  for(const f of [1,2,5,8,10,12,16,20,25,32,40,50]){
    const n=Math.round(6000/f),h=response(f,10,5);
    for(let i=0;i<n;i++){
      const a=tau*f*i/1000;
      const u=.3+.1*Math.sin(a), y=.28+.1*h.gain*Math.sin(a+h.phase*tau/360)+.001*Math.sin(3*a);
      rows.push([(start+i)/1000,f,u.toFixed(10),y.toFixed(10)].join(','));
    }
    start+=n;
  }
  return rows.join('\n')+'\n';
}

function fit(rows,col,f){
  let sx=0,sy=0,sz=0,xx=0,xy=0,yy=0,xz=0,yz=0;
  const n=rows.length, t0=rows[0][0];
  for(const row of rows){
    const a=tau*f*(row[0]-t0),x=Math.sin(a),y=Math.cos(a),z=row[col];
    sx+=x;sy+=y;sz+=z;xx+=x*x;xy+=x*y;yy+=y*y;xz+=x*z;yz+=y*z;
  }
  xx-=sx*sx/n; xy-=sx*sy/n; yy-=sy*sy/n; xz-=sx*sz/n; yz-=sy*sz/n;
  const det=xx*yy-xy*xy;
  if(!(det>1e-12*n*n))throw Error(f+' Hz 的采样相位不足，无法拟合。');
  const a=(xz*yy-yz*xy)/det,b=(yz*xx-xz*xy)/det,c=(sz-a*sx-b*sy)/n;
  const amplitude=Math.hypot(a,b);
  if(!(amplitude>=1e-10))throw Error(f+' Hz 的'+(col===2?'输入':'输出')+'缺少可测的正弦分量。');
  let e=0,v=0;
  for(const row of rows){
    const r=tau*f*(row[0]-t0);
    e+=(row[col]-a*Math.sin(r)-b*Math.cos(r)-c)**2;
    v+=(row[col]-sz/n)**2;
  }
  return {amplitude,angle:Math.atan2(b,a),residual:Math.sqrt(e/v)};
}

export function estimate(csv){
  const lines=csv.trim().split(/\r?\n/);
  const cols=lines.shift().split(',').map(s=>s.trim());
  const ids=['t_s','f_hz','command','measured'].map(k=>cols.indexOf(k));
  if(ids.includes(-1))throw Error('表头应包含 t_s,f_hz,command,measured 四列。');
  if(lines.length>120000)throw Error('请截取不超过 12 万行的完整频段。');
  let last=-Infinity,f0=0;
  const groups=[];
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const fields=line.split(',');
    const row=ids.map(id=>fields[id]?.trim()?Number(fields[id]):NaN);
    const [t,f]=row;
    if(!row.every(Number.isFinite)||t<=last||f<=0)throw Error('第 '+(i+2)+' 行有空值、时间倒退或频率非正。');
    if(f!==f0){
      if(f<f0)throw Error('频率应逐段递增，每个频点只保留一段连续记录。');
      if(groups.length>=300)throw Error('频段数超过 300。请使用定频分段记录，不能直接使用连续扫频。');
      groups.push([]);f0=f;
    }else if((t-last)*f>.10000001)throw Error(f+' Hz 段有采样间隔大于周期的 1/10，请先检查丢帧或采样率。');
    groups.at(-1).push(row);last=t;
  }
  if(!groups.length)throw Error('没有可用的数据行。');
  let phase0;
  return groups.map(g=>{
    const [start,f]=g[0];
    const keep=g.filter(r=>(r[0]-start)*f>=2-1e-8);
    if(keep.length<30||(keep.at(-1)[0]-keep[0][0])*f<2.89)throw Error(f+' Hz 段偏短。舍弃前两周期后至少再留三周期。');
    const u=fit(keep,2,f),v=fit(keep,3,f);
    let phase=(v.angle-u.angle)*360/tau;
    phase-=360*Math.round((phase-(phase0??0))/360);
    phase0=phase;
    const mag=db(v.amplitude/u.amplitude),residual=Math.max(u.residual,v.residual);
    if(![mag,residual,phase].every(Number.isFinite))throw Error(f+' Hz 的幅值或相位无法确定。');
    return {f,mag,phase,residual};
  });
}
