// Offline comparison of two time-stamped logs.
import {parseCSV} from './csv.js?v=eng1';
import {transferAxis} from './b93-transfer.js?v=6';
import {axis as benchAxes} from './twin-math.js?v=eng1';

const twoPi=2*Math.PI;
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
// Only known identifiers: exact URDF names or axes exported by the teaching bench.
export function logAxis(joints,axis){
  if(joints.some(j=>j.name===axis))return {joint:axis,sign:1};
  const {index,sign}=transferAxis(benchAxes.indexOf(axis));
  return index<0?null:{joint:joints[index].name,sign};
}

export const gaitFields=['t_s','phase','cmd_mps','v_mps','contact','foot_mps','saturated','delay_ms','seq'];
export const jointFields=['t_s','phase','q_des_rad','q_rad','saturated','delay_ms','seq','axis'];

// Deliberately different absolute origins. Time correction is explicit, never fit on the output signal.
export function exampleLogs(mode='gait'){
  const joint=mode==='joint';
  return [0,1].map(real=>{
    const lines=[(joint?jointFields:gaitFields).join(',')];
    for(let i=0;i<=400;i++){
      if(real&&i>=245&&i<248)continue;
      const t=i*.005,phase=i<60?'ready':i<300?'walk':'stop',d=real?.045:.01;
      const cmd=t=>t<.3||t>=1.5?0:joint?.25*Math.sin((t-.3)*twoPi/.6):.55;
      const x=real?Math.max(0,(t-.7))*Math.exp(-((t-1)**2)/.02):0;
      const measured=cmd(t-d)+.004*Math.sin(t*26)+x*.45;
      const support=+(phase!=='walk'||Math.sin((t-.3)*twoPi/.6)>=0);
      const delay=real?(i%18===0?58:45):10;
      const row=[(t+.012*real).toFixed(3),phase,cmd(t).toFixed(6),measured.toFixed(6)];
      if(!joint)row.push(support,(support?.006+.4*x:.85).toFixed(5));
      row.push(+(x>.25),delay,i);
      if(joint)row.push('L_KNEE_P');
      lines.push(row.join(','));
    }
    return lines.join('\n')+'\n';
  });
}

const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
export const maxBytes=12*1024*1024;
const safeName=v=>v.length>0&&v.length<=80&&!/[\u0000-\u001f\u007f]/.test(v);
export function readLog(text){
  check(typeof text==='string'&&text.length<=maxBytes,'文件太大，请分割到每份 12 MiB 以内');
  const raw=parseCSV(text,60001);
  check(raw.length>=3&&raw.length<=60001,'需表头与 2 至 60,000 条记录');
  const header=raw[0].map(v=>v.trim());
  check(header.length<=128&&header.every(Boolean)&&new Set(header).size===header.length,'列名须非空且唯一，最多 128 列');
  const joint=header.includes('q_des_rad')||header.includes('q_rad');
  check(!joint||(!header.includes('cmd_mps')&&!header.includes('v_mps')),'同一文件只保留步态或关节一组信号');
  const fields=joint?jointFields:gaitFields;
  const missing=fields.filter(f=>!header.includes(f));
  check(!missing.length,'缺少列 '+missing.join('、'));
  const cols=Object.fromEntries(fields.map(f=>[f,header.indexOf(f)]));
  let prev,axis='',drops=0;
  const rows=[],phases=new Set();
  for(let i=1;i<raw.length;i++){
    const r=raw[i],label='记录 '+i+' · ';
    check(r.length===header.length,label+'列数与表头不符');
    const str=k=>r[cols[k]].trim();
    function num(k){
      const s=str(k),n=Number(s);
      check(decimal.test(s)&&Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER,label+k+' 需有限十进制数');
      return n;
    }
    function flag(k){
      const v=num(k);
      check(v===0||v===1,label+k+' 只接受 0 或 1');
      return v;
    }
    const t=num('t_s'),phase=str('phase'),seq=num('seq'),delay=num('delay_ms');
    check(safeName(phase),label+'工况名需 1 至 80 个可打印字符');
    phases.add(phase);
    check(phases.size<=64,label+'工况类别超过 64，请先分段或合并标签');
    check(Number.isSafeInteger(seq)&&seq>=0&&delay>=0,label+'序号应为非负整数，延迟非负');
    if(prev){
      check(t>prev.t&&seq>prev.seq,label+'时间和序号必须递增，遇到复位或回绕请先分段');
      drops+=seq-prev.seq-1;
    }
    const cmd=num(fields[2]),value=num(fields[3]),sat=flag('saturated');
    let contact=0,foot=0;
    if(joint){
      axis=str('axis');
      check(safeName(axis)&&(!prev||axis===prev.axis),label+'每份文件须只包含同一关节');
    }else{
      contact=flag('contact');foot=num('foot_mps');
      check(foot>=0,label+'foot_mps 应为切向速率的非负大小');
    }
    prev={t,phase,seq,delay,cmd,value,sat,contact,foot,axis};
    rows.push(prev);
  }
  return {rows,joint,axis,drops};
}

function sideStats(rows,joint){
  let square=0,sat=0,foot=0,count=0;
  const delays=[];
  for(const r of rows){
    square+=(r.value-r.cmd)**2;
    sat+=r.sat;
    if(r.contact){foot+=r.foot;count++;}
    delays.push(r.delay);
  }
  delays.sort((a,b)=>a-b);
  const n=rows.length;
  return {rmse:Math.sqrt(square/n),sat:sat/n,slip:joint||!count?null:foot/count,
    p95:delays[Math.ceil(n*.95)-1],p99:delays[Math.ceil(n*.99)-1]};
}
function summarize(pairs,joint){
  const n=pairs.length;
  return {count:n,a:sideStats(pairs.map(p=>p.a),joint),b:sideStats(pairs.map(p=>p.b),joint),
    gapRMSE:Math.sqrt(pairs.reduce((s,p)=>s+p.delta**2,0)/n)};
}
export function compare(A,B,{shiftMs=0,toleranceMs=2,threshold=.08,cmdTolerance=.01}={}){
  check([shiftMs,toleranceMs,threshold,cmdTolerance].every(Number.isFinite)&&toleranceMs>=0&&threshold>0&&cmdTolerance>=0,
    '时差必须有限，配对和命令容差非负，差异阈值须为正');
  check(A.joint===B.joint&&A.axis===B.axis,'模式或关节名不一致，不能比较');
  const a=A.rows,b=B.rows,pairs=[],groups=new Map();
  const rejected={phase:0,cmd:0};
  const shift=shiftMs/1000,tol=toleranceMs/1000+1e-10;
  let i=0,j=0,lastI=-2,lastJ=-2;
  // Time-only monotone mutual nearest neighbours. No resampling through lost frames.
  while(i<a.length&&j<b.length){
    const gap=b[j].t+shift-a[i].t,abs=Math.abs(gap);
    if(gap>tol){i++;continue;}
    if(gap < -tol){j++;continue;}
    if(j+1<b.length&&Math.abs(b[j+1].t+shift-a[i].t)<abs-1e-10){j++;continue;}
    if(i+1<a.length&&Math.abs(b[j].t+shift-a[i+1].t)<abs-1e-10){i++;continue;}
    if(a[i].phase!==b[j].phase)rejected.phase++;
    else if(Math.abs(a[i].cmd-b[j].cmd)>cmdTolerance+1e-12)rejected.cmd++;
    else {
      const discontinuity=lastI!==i-1||lastJ!==j-1||a[i].seq!==a[lastI].seq+1||b[j].seq!==b[lastJ].seq+1;
      const item={a:a[i],b:b[j],delta:b[j].value-a[i].value,skewMs:gap*1000,discontinuity};
      if(!groups.has(a[i].phase))groups.set(a[i].phase,[]);
      groups.get(a[i].phase).push(item);
      pairs.push(item);
      lastI=i;lastJ=j;
    }
    i++;j++;
  }
  check(pairs.length>0,'无可比帧。请核对时钟偏移、重叠时间、工况标签、命令及单位');
  const byPhase=[...groups.entries()].map(([phase,rows])=>({phase,...summarize(rows,A.joint)}));
  const first=pairs.findIndex(r=>Math.abs(r.delta)>threshold);
  const peak=pairs.reduce((k,r,i)=>Math.abs(r.delta)>Math.abs(pairs[k].delta)?i:k,0);
  return {joint:A.joint,axis:A.axis,pairs,byPhase,first,peak,rejected,totals:summarize(pairs,A.joint),
    missing:[a.length-pairs.length,b.length-pairs.length],drops:[A.drops,B.drops]};
}
