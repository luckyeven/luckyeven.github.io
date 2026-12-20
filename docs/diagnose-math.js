// Pure offline calculations. Teaching scenarios deliberately perturb one factor at a time.
import {parseCSV} from './csv.js?v=eng1';
import {DEG,pose,forward} from './ankle-math.js?v=ank1';
import {transferAxis} from './b93-transfer.js?v=6';
import {axis as benchAxes} from './twin-math.js?v=eng1';

const twoPi=2*Math.PI;
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
const sample=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
export const scenarios={
  mismatch:{
    knob:['双膝摆幅','rad',.02,.3,.01,.14],unit:'rad',x:'ms',value:'左膝目标',
    extra:['输入槽 0 · 右膝 rad','输入槽 1 · 左膝 rad'],
    frames:a=>sample(101,i=>{
      const d=a*Math.sin(twoPi*i/50),left=.42+d,right=.42-d;
      return [i*20,right,left,right,left];
    })
  },
  vibration:{
    knob:['力矩延迟','ms',5,60,5,25],unit:'rad',x:'ms',value:'膝关节偏移',
    extra:['原模型实际力矩 N·m','对照实际力矩 N·m'],
    frames:ms=>{
      const lag=ms/5;
      function integrate(kp,kd){
        let q=.02,v=0;
        const cmd=[];
        return sample(201,i=>{
          cmd.push(Math.max(-12,Math.min(12,-kp*q-kd*v)));
          const u=cmd[i-lag]??0;
          const step=[q,u];
          v+=.005*u/.12;
          q+=.005*v;
          return step;
        });
      }
      const before=integrate(120,5),after=integrate(12,1.4);
      return before.map(([q,t],i)=>[5*i,q,after[i][0],t,after[i][1]]);
    }
  },
  start:{
    knob:['历史残留','rad',-.6,.6,.02,.4],unit:'rad',x:'ms',value:'额外目标偏移',
    extra:['旧帧数','残留帧的值 rad'],
    frames:a=>sample(13,i=>{
      const old=Math.max(0,4-i);
      return [20*i,.25*(old*a/5),0,old,old?a:0];
    })
  },
  yaw:{
    knob:['原地转向峰值','rad/s',.05,1,.05,.5],unit:'',x:'ms',value:'站立惩罚开关',step:true,
    extra:['偏航命令 rad/s','平移速率 m/s','命令积分 rad'],
    frames:a=>{
      let yaw=0,prev=0;
      return sample(201,i=>{
        const w=i>=20&&i<180?a*Math.sin((i-20)*twoPi/160):0;
        yaw+=(prev+w)*.02/2;
        prev=w;
        return [20*i,1,+(Math.abs(w)<.12),w,0,yaw];
      });
    }
  },
  amp:{
    knob:['两轴均值间距','rad',0,.6,.02,.32],unit:'%',x:'样本',value:'累计分类准确率',
    extra:['专家第 1 列 rad','换序前策略第 1 列 rad','换序后策略第 1 列 rad'],
    frames:a=>{
      let bad=0,fixed=0;
      return sample(100,i=>{
        const s=.12*Math.sin(2.415*i)+.05*Math.cos(5.22*i),k=s+a/2,h=s-a/2;
        bad+=+(k>0) + +(h<=0);
        fixed+=+(k>0) + +(k<=0);
        return [i+1,bad*50/(i+1),fixed*50/(i+1),k,h,k];
      });
    }
  },
  bus:{
    knob:['单帧占线','μs',60,200,5,90],unit:'ms',x:'周期',value:'队尾积压',
    extra:['电机数','单路总需求 μs','分流后最忙一路 μs'],
    frames:dur=>{
      let one=0,two=0;
      return sample(40,i=>{
        const n=i<10?5:6,need=n*2*dur,busy=Math.ceil(n/2)*2*dur;
        one=Math.max(0,one+need-1000);
        two=Math.max(0,two+busy-1000);
        return [i+1,one/1000,two/1000,n,need,busy];
      });
    }
  },
  ankle:{
    knob:['俯仰幅度','°',1,20,1,20],unit:'°',x:'ms',value:'左踝俯仰',
    extra:['请求俯仰 °','请求横滚 °','A °','B °','原设置横滚 °','对照横滚 °'],
    frames:a=>sample(81,i=>{
      const p=-a*(1-Math.cos(i*twoPi/80))/2,r=-p*.4;
      const state=pose(p*DEG,r*DEG);
      check(state.valid,'请求超过示例左踝的可行域');
      const [A,B]=state.u,wrong=forward([B,A]).q,aligned=forward([A,B]).q;
      return [20*i,wrong[0]/DEG,aligned[0]/DEG,p,r,A/DEG,B/DEG,wrong[1]/DEG,aligned[1]/DEG];
    })
  }
};

// Leave every trace in its original units. Only the 3-D viewer limits the pose.
export function faultPose(id,row,aligned){
  const q=row[aligned?2:1];
  switch(id){
    case 'mismatch':
      return {joint:'left_knee_pitch',angles:{left_knee_pitch:q,right_knee_pitch:row[aligned?3:4]}};
    case 'vibration':
      return {joint:'left_knee_pitch',angles:{left_knee_pitch:.42+q}};
    case 'start':
      return {joint:'left_hip_pitch',angles:{left_hip_pitch:q}};
    case 'yaw':
      return {rot:[0,0,row[5]]};
    case 'amp':
      return {joint:'left_knee_pitch',angles:{left_knee_pitch:row[aligned?5:4],left_hip_pitch:row[aligned?4:3]}};
    case 'ankle':
      return {joint:'left_ankle_pitch',angles:{left_ankle_pitch:q*DEG,left_ankle_roll:row[aligned?8:7]*DEG}};
    default:return null;
  }
}

// Only known identifiers: exact URDF names or axes exported by the teaching bench.
export function logAxis(joints,axis){
  if(joints.some(j=>j.name===axis))return {joint:axis,sign:1};
  const {index,sign}=transferAxis(benchAxes.indexOf(axis));
  return index<0?null:{joint:joints[index].name,sign};
}

export function trace(id,value){
  const s=scenarios[id];
  check(s&&s.knob,'未知情景');
  const [,,lo,hi,step,initial]=s.knob;
  const a=value??initial;
  check(Number.isFinite(a)&&a>=lo&&a<=hi&&Math.abs(Math.round((a-lo)/step)-(a-lo)/step)<1e-7,'实验参数超出范围或步进不符');
  const rows=s.frames(a);
  const peak=rows.reduce((best,row,i)=>Math.abs(row[1]-row[2])>Math.abs(rows[best][1]-rows[best][2])?i:best,0);
  return {rows,peak};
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
