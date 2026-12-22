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
  if(!response.ok){parent.append('台架示例暂时无法加载，请刷新页面重试。');return;}
  const data=await response.json();
  const rows=data.traces[data.versions[version]];
  const step=rows.findIndex((row,i)=>i>0&&row[4]!==rows[i-1][4]);
  const box=document.createElement('div');box.className='amp-lab trace-box';
  const label=document.createElement('label');label.textContent='观察关节 ';
  const joint=document.createElement('select');
  joint.add(new Option('髋关节','0'));joint.add(new Option('膝关节','1'));label.append(joint);
  const chart=svgNode('svg',{viewBox:'0 0 510 176','aria-label':'目标角、仿真角度与当前腿姿','role':'img',class:'sim-trace'});
  const slider=document.createElement('input');
  Object.assign(slider,{type:'range',min:0,max:rows.length-1,value:Math.max(0,step),step:1});
  slider.setAttribute('aria-label','采样时刻');slider.style.width='100%';
  const out=document.createElement('output');out.className='amp-number';
  const play=document.createElement('button');play.type='button';play.textContent='播放记录';
  const controls=document.createElement('div');
  controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-block:8px';
  function jump(text,index){
    const button=document.createElement('button');
    button.type='button';button.textContent=text;
    button.onclick=()=>{stop();slider.value=index();draw();};
    return button;
  }
  const prev=jump('上一帧',()=>+slider.value-1),next=jump('下一帧',()=>+slider.value+1);
  controls.append(play,prev,next);
  if(step>0)controls.append(jump('回到阶跃时刻',()=>step));
  let active=0;
  function stop(){clearInterval(active);active=0;play.textContent='播放记录';}
  function draw(){
    const j=Number(joint.value),i=Number(slider.value),r=rows[i];
    prev.disabled=i===0;next.disabled=i===rows.length-1;
    const lo=j ? .32 : -.04,hi=j ? .5 : .26;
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
    chart.append(svgNode('line',{x1:x(i),x2:x(i),y1:30,y2:135,stroke:'#707984','stroke-dasharray':'3 3'}));
    chart.append(svgNode('circle',{cx:x(i),cy:y(r[j]),r:4,fill:'#2e5c9c'}));
    appendText(chart,30,159,'0 s');appendText(chart,301,159,(rows.length-1)*data.period+' s');
    appendText(chart,30,20,'角度 rad');appendText(chart,382,20,'矢状面');
    const hip=[435,37],knee=[hip[0]-50*Math.sin(r[0]),hip[1]+50*Math.cos(r[0])];
    const foot=[knee[0]-43*Math.sin(r[0]+r[1]),knee[1]+43*Math.cos(r[0]+r[1])];
    chart.append(svgNode('polyline',{points:[hip,knee,foot].map(p=>p.join(',')).join(' '),fill:'none',stroke:'#597799','stroke-width':8,'stroke-linecap':'round','stroke-linejoin':'round'}));
    for(const [id,pos] of [hip,knee].entries())chart.append(svgNode('circle',{cx:pos[0],cy:pos[1],r:6,fill:id===j?'#b4552b':'#244a76'}));
    out.textContent=(i*data.period).toFixed(2)+' s　目标 '+r[4+j].toFixed(3)+' rad　反馈 '+r[j].toFixed(3)+' rad　误差 '+(r[4+j]-r[j]).toFixed(3)+' rad　角速度 '+r[2+j].toFixed(3)+' rad/s';
  }
  joint.onchange=draw;slider.oninput=()=>{stop();draw();};
  play.onclick=()=>{
    if(active){stop();return;}
    if(+slider.value>=rows.length-1)slider.value=0;
    play.textContent='暂停';
    active=setInterval(()=>{slider.value=Number(slider.value)+1;draw();if(+slider.value===rows.length-1)stop();},1000*data.period);
  };
  window.addEventListener('pagehide',stop,{once:true});
  const legend=document.createElement('p');legend.textContent='橙线为目标角，蓝线为仿真反馈。误差等于目标角减去反馈角。';
  box.append(label,chart,legend,slider,controls,out);parent.append(box);draw();
}
