import {parseCSV} from './csv.js?v=eng1';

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

export const frequencies=[1,2,5,8,10,12,16,20,25,32,40,50];
export const wrapPhase=x=>((x+180)%360+360)%360-180;
export function synthetic(delayMs=5, fs=1000, freqs=frequencies, harmonic=.001){
  if(!Number.isFinite(delayMs)||delayMs<0||!Number.isFinite(fs)||fs<=0||freqs.some(f=>!Number.isFinite(f)||f<=0)||freqs.reduce((n,f)=>n+Math.round(6*fs/f),0)>120000)throw Error("合成参数无效或数据过多");
  const rows=['t_s,f_hz,command,measured'];
  let start=0;
  for(const f of freqs){
    const n=Math.round(6*fs/f),h=response(f,10,delayMs);
    for(let i=0;i<n;i++){
      const a=tau*f*i/fs;
      const u=.3+.1*Math.sin(a), y=.28+.1*h.gain*Math.sin(a+h.phase*tau/360)+harmonic*Math.sin(3*a);
      rows.push([(start+i)/fs,f,u.toFixed(10),y.toFixed(10)].join(','));
    }
    start+=n;
  }
  return rows.join('\n')+'\n';
}

function fit(rows,col,f,minAmplitude){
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
  if(!(amplitude>=minAmplitude))throw Error(f+' Hz 的'+(col===2?'输入':'输出')+'缺少可测的正弦分量。');
  let e=0,v=0;
  for(const row of rows){
    const r=tau*f*(row[0]-t0);
    e+=(row[col]-a*Math.sin(r)-b*Math.cos(r)-c)**2;
    v+=(row[col]-sz/n)**2;
  }
  return {amplitude,angle:Math.atan2(b,a),residual:Math.sqrt(e/v)};
}

// All thresholds below are teaching/quality-screening defaults, not safety limits.
const defaults={minAmplitude:1e-10,residualLimit:.1,phaseToleranceDeg:8,
  maxDelayMs:80,minDelayMs:0,cornerHz:null,commandRateHz:null,measurementRateHz:null,
  maxGroupDelayMs:null,dcGainDb:null,settleMs:0};
const median=a=>{const b=[...a].sort((x,y)=>x-y),m=Math.floor(b.length/2);return (b[m]+b[Math.floor((b.length-1)/2)])/2;};
function options(input){
  const o={...defaults,...input};
  for(const key of ['minAmplitude','residualLimit','phaseToleranceDeg'])
    if(!(Number.isFinite(o[key])&&o[key]>0))throw Error('无效参数 '+key);
  if(o.phaseToleranceDeg>=90||o.residualLimit>=1)throw Error('残差/相位容差不合理');
  for(const key of ['cornerHz','commandRateHz','measurementRateHz','maxGroupDelayMs'])
    if(o[key]!==null&&!(Number.isFinite(o[key])&&o[key]>0))throw Error('无效参数 '+key);
  if(!Number.isFinite(o.minDelayMs)||!Number.isFinite(o.maxDelayMs)||o.minDelayMs<0||o.maxDelayMs<o.minDelayMs||o.maxDelayMs>10000)throw Error('延迟搜索范围无效');
  if(!Number.isFinite(o.settleMs)||o.settleMs<0)throw Error('无效稳态等待时间');
  if(o.dcGainDb!==null&&!Number.isFinite(o.dcGainDb))throw Error('无效直流增益');
  if(o.cornerHz!==null&&o.maxGroupDelayMs!==null)throw Error('请选择模型辨识或有界展开之一');
  return o;
}
function point(g,o){
  const [start,f]=g[0];
  const gaps=g.slice(1).map((r,i)=>r[0]-g[i][0]);
  if(!gaps.length)throw Error(f+' Hz 段缺少样本');
  const maxGap=gaps.reduce((a,b)=>Math.max(a,b),0),dt=median(gaps),fs=1/dt;
  // Subtracting two Unix timestamps can cost one ULP of the original clock.
  // Allow at most 1 µs and 0.1% of one sample, never a whole dropped frame.
  const clockScale=Math.max(1,Math.abs(start),Math.abs(g.at(-1)[0]));
  const timeTol=Math.min(1e-6,dt*.001,Math.max(1e-8/f,Number.EPSILON*clockScale));
  for(const [name,rate,tol] of [['记录',fs,timeTol],['指令源',o.commandRateHz,0],['反馈源',o.measurementRateHz,0]]){
    if(rate===null)continue;
    if(f>=rate/2-1e-9)throw Error(f+' Hz：'+name+'达到/超过 Nyquist '+rate/2+' Hz');
    if(f/rate>.1+f*tol)throw Error(f+' Hz：'+name+'不足每周期 10 个独立样本');
  }
  if(maxGap*f>.1+f*timeTol)throw Error(f+' Hz 段最大采样间隔超过周期的 1/10（丢帧或采样率不足）');
  const keep=g.filter(r=>r[0]-start>=Math.max(2/f,o.settleMs/1000)-timeTol);
  if(keep.length<30||keep.at(-1)[0]-keep[0][0]+dt<3/f-2*timeTol)throw Error(f+' Hz 段偏短：舍弃指定稳态等待（至少两周期）后再留三周期');
  const transfer=rs=>{
    const u=fit(rs,2,f,o.minAmplitude),v=fit(rs,3,f,o.minAmplitude);
    return {mag:db(v.amplitude/u.amplitude),wrappedPhase:wrapPhase((v.angle-u.angle)*360/tau),
      residual:Math.max(u.residual,v.residual),inputAmplitude:u.amplitude,outputAmplitude:v.amplitude};
  };
  const p=transfer(keep), m=Math.floor(keep.length/2),a=transfer(keep.slice(0,m)),b=transfer(keep.slice(m));
  const splitMagDb=Math.abs(a.mag-b.mag),splitPhaseDeg=Math.abs(wrapPhase(a.wrappedPhase-b.wrappedPhase));
  const jitter=median(gaps.map(g=>Math.abs(g-dt)))/dt, flags=[];
  if(p.residual>o.residualLimit)flags.push('high_residual');
  if(splitMagDb>1||splitPhaseDeg>10)flags.push('nonstationary');
  if(maxGap>1.5*dt||jitter>.2)flags.push('irregular_sampling');
  if(!Object.values(p).every(Number.isFinite))throw Error(f+' Hz 幅相无法确定');
  return {f,...p,phase:null,phaseStatus:'wrapped_only',fs,samplesPerCycle:fs/f,maxGapMs:1000*maxGap,
    jitter,splitMagDb,splitPhaseDeg,quality:flags.length?'suspect':'ok',flags};
}
// Fit phase on the circle, not on a guessed unwrap. The known first-order pole
// is an explicit prior; amplitude shape and phase must both agree with it.
function identify(rows,o){
  const valid=rows.filter(r=>r.quality==='ok');
  const fail=(status,extra={})=>({status,ms:null,...extra});
  if(valid.length<3||valid.at(-1).f-valid[0].f<5)return fail('insufficient_band');
  const offsets=valid.map(r=>r.mag-response(r.f,o.cornerHz).mag);
  const gainDb=offsets.reduce((a,b)=>a+b,0)/offsets.length;
  const magErrorDb=Math.max(...offsets.map(v=>Math.abs(v-gainDb)));
  if(magErrorDb>1)return fail('model_mismatch',{magErrorDb});
  const residuals=valid.map(r=>wrapPhase(r.wrappedPhase-response(r.f,o.cornerHz).phase));
  // Intersect ALL admissible delay intervals analytically: no grid can miss an alias.
  let intervals=[[o.minDelayMs,o.maxDelayMs]];
  const tol=o.phaseToleranceDeg;
  for(const [i,r] of valid.entries()){
    const a=.36*r.f, q=residuals[i];
    const k0=Math.ceil((q+a*o.minDelayMs-tol)/360),k1=Math.floor((q+a*o.maxDelayMs+tol)/360);
    if(k1-k0>100000)return fail('search_too_large');
    const windows=[];
    for(let k=k0;k<=k1;k++)windows.push([(360*k-tol-q)/a,(360*k+tol-q)/a]);
    const next=[];let j=0;
    for(const [lo,hi] of intervals){
      while(j<windows.length&&windows[j][1]<lo)j++;
      for(let h=j;h<windows.length&&windows[h][0]<=hi;h++){
        const l=Math.max(lo,windows[h][0]),u=Math.min(hi,windows[h][1]);
        if(l<=u)next.push([l,u]);
      }
    }
    intervals=next;
    if(!intervals.length)return fail('model_mismatch',{magErrorDb});
  }
  if(intervals.length!==1)return fail('ambiguous_delay',{intervals,magErrorDb});
  const [lo,hi]=intervals[0];
  if(hi-lo>5)return fail('weak_delay_constraint',{intervals,magErrorDb});
  // Within the unique interval every circular residual stays on one linear branch.
  const mid=(lo+hi)/2, slopes=valid.map(r=>.36*r.f);
  const e=residuals.map((q,i)=>wrapPhase(q+slopes[i]*mid));
  const ms=Math.max(lo,Math.min(hi,mid-e.reduce((s,v,i)=>s+v*slopes[i],0)/slopes.reduce((s,v)=>s+v*v,0)));
  const errors=residuals.map((q,i)=>Math.abs(wrapPhase(q+slopes[i]*ms)));
  return {status:'identified',ms,rms:Math.sqrt(errors.reduce((s,v)=>s+v*v,0)/errors.length),
    max:Math.max(...errors),intervals,magErrorDb,gainDb,usedFrequencies:valid.map(r=>r.f)};
}

function bounded(rows,o){
  // User must establish DC phase = 0 and a bound on absolute TOTAL group delay.
  // Propagate the feasible true phases from DC; re-centering on each noisy
  // observation would let small pairwise errors accumulate without limit.
  let lo=0,hi=0,f0=0,active=true;
  const tol=o.phaseToleranceDeg;
  for(const r of rows){
    if(!active||r.quality!=='ok'){active=false;r.phaseStatus='unresolved';continue;}
    const step=.36*o.maxGroupDelayMs*(r.f-f0);
    lo-=step;hi+=step;
    const k0=Math.ceil((lo-tol-r.wrappedPhase)/360),k1=Math.floor((hi+tol-r.wrappedPhase)/360);
    if(k0!==k1){active=false;r.phaseStatus=k0>k1?'inconsistent_bound':'ambiguous_branch';continue;}
    r.phase=r.wrappedPhase+360*k0;r.phaseStatus='bounded';
    lo=Math.max(lo,r.phase-tol);hi=Math.min(hi,r.phase+tol);f0=r.f;
  }
}
export function trackingBandwidth(rows,dcGainDb){
  if(dcGainDb===null)return {status:'unknown_baseline'};
  const threshold=dcGainDb-db(Math.SQRT2);
  if(!rows.length||rows[0].quality!=='ok'||rows[0].mag<threshold)return {status:'unbracketed',threshold};
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    if(b.quality!=='ok')return {status:'quality_gap',threshold};
    if(a.mag>=threshold&&b.mag<=threshold&&a.mag>b.mag){
      const r=(threshold-a.mag)/(b.mag-a.mag);
      return {status:'bracketed',threshold,hz:a.f*(b.f/a.f)**r,bracket:[a.f,b.f]};
    }
  }
  return {status:'not_crossed',threshold,maxHz:rows.at(-1).f};
}
export function analyze(csv,input={}){
  const o=options(input);
  const lines=parseCSV(csv,120001);
  const cols=(lines.shift()||[]).map(s=>s.trim());
  const ids=['t_s','f_hz','command','measured'].map(k=>cols.indexOf(k));
  if(ids.includes(-1)||cols.includes('')||new Set(cols).size!==cols.length)throw Error('表头列名须非空、唯一，且包含 t_s,f_hz,command,measured。');
  // Same decimal syntax as bode_sweep.py, including scientific notation.
  const decimal=/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
  let last=-Infinity,f0=0;const groups=[];
  for(const [i,fields] of lines.entries()){
    if(fields.length!==cols.length)throw Error('CSV 第 '+(i+2)+' 条记录的列数与表头不一致。');
    const row=ids.map(id=>fields[id].trim()).map(x=>decimal.test(x)?Number(x):NaN);
    const [t,f]=row;
    if(!row.every(Number.isFinite)||t<=last||f<=0)throw Error('CSV 第 '+(i+2)+' 条记录有空值、非有限十进制数、时间未递增或频率非正。');
    if(f!==f0){
      if(f<f0)throw Error('频率应逐段递增，每个频点只保留一段连续记录。');
      if(groups.length>=300)throw Error('频段数超过 300。请使用定频分段记录。');
      groups.push([]);f0=f;
    }
    groups.at(-1).push(row);last=t;
  }
  if(!groups.length)throw Error('没有可用的数据行。');
  const rows=groups.map(g=>point(g,o));
  let previous=0;
  for(const r of rows){r.nearestPhase=previous+wrapPhase(r.wrappedPhase-previous);previous=r.nearestPhase;}
  const delay=o.cornerHz===null?{status:'not_requested',ms:null}:identify(rows,o);
  if(delay.status==='identified'){
    for(const r of rows){
      if(r.quality!=='ok'){r.phaseStatus='unresolved';continue;}
      const reference=response(r.f,o.cornerHz,delay.ms).phase;
      r.phase=reference+wrapPhase(r.wrappedPhase-reference);r.phaseStatus='model_conditioned';
    }
  }else if(o.maxGroupDelayMs!==null)bounded(rows,o);
  const warnings=[];
  if(o.commandRateHz===null||o.measurementRateHz===null)warnings.push('source_rates_unknown');
  if(rows.some(r=>r.quality!=='ok'))warnings.push('suspect_segments');
  if(rows.some(r=>r.phase===null))warnings.push('phase_unresolved');
  return {rows,delay,bandwidth:trackingBandwidth(rows,o.dcGainDb),warnings};
}
// Preserve the row-oriented API; phase=null explicitly means no certified branch.
export function estimate(csv,opts={}){return analyze(csv,opts).rows;}
