function svgNode(tag,attributes) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,val] of Object.entries(attributes))node.setAttribute(key,val);
  return node;
}
function appendText(svg,x,y,str){
  const t=svgNode('text',{x,y});t.textContent=str;svg.append(t);
}
export async function traceLab(parent,version) {
  const response=await fetch('sim-traces.json');
  if(!response.ok){parent.append('可运行 step 命令查看完整 CSV。');return;}
  const data=await response.json();
  const rows=data.traces[data.versions[version]];
  const box=document.createElement('div');box.className='amp-lab trace-box';
  const label=document.createElement('label');label.textContent='观察关节 ';
  const joint=document.createElement('select');
  joint.add(new Option('髋关节','0'));joint.add(new Option('膝关节','1'));label.append(joint);
  const chart=svgNode('svg',{viewBox:'0 0 510 176','aria-label':'目标角、实测角与当前腿姿','role':'img',class:'sim-trace'});
  const slider=document.createElement('input');
  Object.assign(slider,{type:'range',min:0,max:rows.length-1,value:25,step:1});
  slider.setAttribute('aria-label','采样时刻');slider.style.width='100%';
  const out=document.createElement('output');out.className='amp-number';
  const play=document.createElement('button');play.type='button';play.textContent='播放记录';
  const uploadLabel=document.createElement('label');uploadLabel.textContent='叠加自己的 IsaacLeg_step.csv ';
  const upload=document.createElement('input');upload.type='file';upload.accept='.csv,text/csv';uploadLabel.append(upload);
  const info=document.createElement('p');info.setAttribute('role','status');
  let overlay=null;
  upload.onchange=async()=>{
    const file=upload.files[0];
    if(!file)return;
    try{
      const lines=(await file.text()).trim().split(/\r?\n/);
      const fields=lines.shift().trim().split(',');
      const ids=['t_s','q_hip','q_knee','target_hip','target_knee'].map(name=>fields.indexOf(name));
      if(ids.includes(-1)||lines.length<rows.length)throw Error('需要台架输出的列名和至少两秒的记录。');
      const parsed=lines.slice(0,rows.length).map((line,i)=>{
        const fields=line.split(',');
        const [time,hip,knee,hipTarget,kneeTarget]=ids.map(k=>fields[k]?.trim()?Number(fields[k]):NaN);
        if(![time,hip,knee,hipTarget,kneeTarget].every(Number.isFinite)||Math.abs(time-i*data.period)>1e-5)throw Error('时间轴应从零开始，每行相隔 0.02 秒。');
        if(Math.max(Math.abs(hipTarget-rows[i][4]),Math.abs(kneeTarget-rows[i][5]))>0.0001)throw Error('目标角与台架阶跃不一致，请选择 step 模式的 CSV。');
        return [hip,knee];
      });
      overlay=parsed;info.textContent='绿线为 '+file.name+'。';
    }catch(error){overlay=null;info.textContent=error.message;}
    draw();
  };
  let active=0;
  function stop(){clearInterval(active);active=0;play.textContent='播放记录';}
  function draw(){
    const j=Number(joint.value),i=Number(slider.value),r=rows[i];
    const other=overlay?overlay.map(values=>values[j]):[];
    const lo=Math.min(j ? .32 : -.04,...other),hi=Math.max(j ? .5 : .26,...other);
    const x=k=>30+300*k/(rows.length-1),y=a=>130-(a-lo)/(hi-lo)*93;
    chart.replaceChildren();
    for(const val of [lo,hi]){
      chart.append(svgNode('line',{x1:30,x2:330,y1:y(val),y2:y(val),stroke:'#bbcada'}));
      appendText(chart,2,y(val)+4,String(val));
    }
    for(const [col,color] of [[4+j,'#b4552b'],[j,'#3266a3']]){
      const pts=rows.map((r,k)=>x(k)+','+y(r[col])).join(' ');
      chart.append(svgNode('polyline',{points:pts,fill:'none',stroke:color,'stroke-width':2.4}));
    }
    if(overlay)chart.append(svgNode('polyline',{points:overlay.map((v,k)=>x(k)+','+y(v[j])).join(' '),fill:'none',stroke:'#247858','stroke-width':2}));
    chart.append(svgNode('line',{x1:x(i),x2:x(i),y1:30,y2:135,stroke:'#707984','stroke-dasharray':'3 3'}));
    chart.append(svgNode('circle',{cx:x(i),cy:y(r[j]),r:4,fill:'#2e5c9c'}));
    appendText(chart,30,159,'0 s');appendText(chart,301,159,'2 s');
    appendText(chart,30,20,'角度 rad');appendText(chart,382,20,'矢状面');
    const hip=[435,37],knee=[hip[0]-50*Math.sin(r[0]),hip[1]+50*Math.cos(r[0])];
    const foot=[knee[0]-43*Math.sin(r[0]+r[1]),knee[1]+43*Math.cos(r[0]+r[1])];
    chart.append(svgNode('polyline',{points:[hip,knee,foot].map(p=>p.join(',')).join(' '),fill:'none',stroke:'#597799','stroke-width':8,'stroke-linecap':'round','stroke-linejoin':'round'}));
    for(const [id,pos] of [hip,knee].entries())chart.append(svgNode('circle',{cx:pos[0],cy:pos[1],r:6,fill:id===j?'#b4552b':'#244a76'}));
    out.textContent=(i*data.period).toFixed(2)+' s　目标 '+r[4+j].toFixed(3)+' rad　实测 '+r[j].toFixed(3)+' rad　角速度 '+r[2+j].toFixed(3)+' rad/s'+(overlay?'　两端角差 '+(overlay[i][j]-r[j]).toFixed(4)+' rad':'');
  }
  joint.onchange=draw;slider.oninput=()=>{stop();draw();};
  play.onclick=()=>{
    if(active){stop();return;}
    if(+slider.value>=rows.length-1)slider.value=0;
    play.textContent='暂停';
    active=setInterval(()=>{slider.value=Number(slider.value)+1;draw();if(+slider.value===rows.length-1)stop();},1000*data.period);
  };
  window.addEventListener('pagehide',stop,{once:true});
  const legend=document.createElement('p');legend.textContent='橙线为目标角，蓝线为实测角。拖动时间轴查看前两秒。';
  box.append(label,chart,legend,slider,play,out,uploadLabel,info);parent.append(box);draw();
}
