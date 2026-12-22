// CAN timing and self-contained PPO teaching curves.
function check(condition,message){
  if(!condition)throw new Error(message);
}
function integer(n,lo,hi,name){
  check(Number.isSafeInteger(n)&&n>=lo&&n<=hi,name+' 应为 '+lo+' 到 '+hi+' 的整数');
}
export const lengths=[0,1,2,3,4,5,6,7,8,12,16,20,24,32,48,64];

// Equivalent phase split for equal sample points in BRS and CRC delimiter.
// Charge the slow segment first for a conservative dynamic stuffing bound.
export function frame({mode,idBits,nominal,data,stuff},bytes){
  check(['cc','fd','brs'].includes(mode),'帧格式无效。');
  const fd=mode!=='cc',brs=mode==='brs',extended=idBits===29;
  check(extended||idBits===11,'仅支持 11 或 29 位 ID。');
  integer(bytes,0,fd?64:8,'有效载荷字节数');
  integer(nominal,1,1000,'仲裁速率 kbit/s');
  if(brs)integer(data,nominal,20000,'数据速率 kbit/s');
  check(['min','typical','max'].includes(stuff),'填充假设无效。');
  const dlc=lengths.findIndex(n=>n>=bytes),wireBytes=lengths[dlc];
  const crc=fd?(wireBytes<=16?17:21):15;
  const prefix=fd?(extended?36:17):(extended?39:19)+8*wireBytes+15;
  const tail=fd?5+8*wireBytes:0;
  const crcBits=fd?crc+4+(crc===17?6:7):0;
  const max=Math.floor((prefix+tail-1)/4),slowMax=Math.floor((prefix-1)/4);
  const dynamic=stuff==='max'?max:stuff==='min'?0:Math.round(.1*(prefix+tail));
  const slowExtra=stuff==='max'?slowMax:stuff==='min'?0:Math.round(.1*prefix);
  const arbBits=prefix+slowExtra+13,fastBits=tail+crcBits+dynamic-slowExtra;
  const slowUs=(arbBits+(brs?0:fastBits))*1000/nominal;
  const fastUs=brs?fastBits*1000/data:0;
  return {bytes,dlc,wireBytes,crc,dynamic,bits:arbBits+fastBits,slowUs,fastUs,us:slowUs+fastUs};
}
export function bus(config){
  const {txCount,rxCount,txBytes,rxBytes,hz}=config;
  integer(hz,1,100000,'周期频率 Hz');
  integer(txCount,0,1024,'每周期命令帧');integer(rxCount,0,1024,'每周期反馈帧');
  check(txCount+rxCount>0,'请至少设置一个命令帧或反馈帧。');
  const tx=frame(config,txBytes),rx=frame(config,rxBytes);
  const used=tx.us*txCount+rx.us*rxCount,period=1e6/hz;
  return {tx,rx,period,used,load:used/period,headroom:period-used,ceiling:1e6/used};
}

export function samplePpo(spike=true){
  const points=[];
  for(let i=1;i<=75;i++){
    const pulse=spike?Math.exp(-Math.pow((i-49)/3,2)):0;
    const kl=.008+.0018*Math.cos(i*.71)+pulse*.023;
    const entropy=2.4-.012*i+.07*Math.sin(i*.29)-(spike&&i>48 ? .56 : 0);
    const loss=.8*Math.exp(-i/22)+.25+.04*Math.cos(i*.44)+pulse*1.42;
    points.push({step:i,kl,entropy,loss});
  }
  return points;
}
export function ppoStats(points,target){
  check(Number.isFinite(target)&&target>0&&target<=1e6,'KL 提醒阈值须大于 0 且不超过 1,000,000。');
  const over=points.filter(x=>x.kl>target);
  const peak=points.reduce((a,x)=>x.loss>a.loss?x:a);
  const k=Math.min(10,Math.floor(points.length/2));
  const mean=(xs,key)=>xs.reduce((s,x)=>s+x[key],0)/xs.length;
  const trends=['kl','entropy','loss'].map(key=>{
    const begin=mean(points.slice(0,k),key),end=mean(points.slice(-k),key);
    return {begin,end,delta:end-begin};
  });
  return {count:over.length,first:over[0]?.step,peak,k,trends};
}
