// A small numerical example, independent of the checkpoint. Keep the same
// sequence of operations as each full module so one frame feeds the next.
const sum=a=>a.reduce((u,v)=>u+v,0);
const mean=a=>sum(a)/a.length;
const dot=(a,b)=>sum(a.map((v,j)=>v*b[j]));
const firstWeights=[[.8,-.5,.4],[-.3,.9,.2],[.1,-.2,.7]];
const firstBias=[.1,.05,-.1];
const deepWeights=[[.6,.9,-.5],[-.2,.8,.3],[-.8,.2,.9]];
const deepBias=[-.2,.3,.2];
const endWeights=[[.9,-.5,.3],[.5,-.4,.2],[.7,.2,-.3],[.3,-.2,.5]];
const inputs=[['目标膝角','目标髋角','膝角速度'],['当前膝角','目标编码','上拍动作'],['当前膝角','目标膝角','足底摩擦'],['指令膝角','当前膝角','膝角速度']];
const outputs=['编码 z₁','膝动作','估值 V','速度增量'];
const density=x=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
// Integrated Gaussian series. The plot and normalized values stay in [-2,2].
function cdf(x){
 let term=x,s=x;
 for(let i=1;i<=22;i++){term*=-x*x/(2*i);s+=term/(2*i+1)}
 return .5+s/Math.sqrt(2*Math.PI);
}
const gelu=x=>x*cdf(x);
export function signalTrace(c,drive,seed=1){
 const x=[drive,.4,-.3],layers=[{x}];
 let h=x;
 for(let i=0;i<(c===2?2:3);i++){
  const weights=i?deepWeights:firstWeights,bias=i?deepBias:firstBias;
  const y=weights.map((row,j)=>dot(row,h)+bias[j]);
  const m=mean(y),sd=Math.sqrt(mean(y.map(v=>(v-m)**2))+1e-5);
  const u=y.map(v=>(v-m)/sd),out=u.map(gelu);
  layers.push({x:h,w:weights,b:bias,y,m,sd,u,out});
  h=out;
 }
 const w=endWeights[c],raw=dot(w,h)+.05,z=c?raw:Math.tanh(raw);
 const slope=c?1:1-z*z,dy=[seed*slope];
 layers.push({x:h,w:[w],b:[.05],y:[raw],out:[z],dy,slope});
 for(let i=layers.length-1;i>0;i--){
  const l=layers[i];
  if(l.u){
   l.slopes=l.u.map(v=>cdf(v)+v*density(v));
   l.du=l.dh.map((v,j)=>v*l.slopes[j]);
   const a=mean(l.du),b=dot(l.du,l.u)/3;
   l.dy=l.du.map((g,j)=>(g-a-b*l.u[j])/l.sd);
  }
  l.dx=l.x.map((_,j)=>dot(l.dy,l.w.map(row=>row[j])));
  layers[i-1].dh=l.dx;
 }
 return {layers,z,seed};
}
const fmt=v=>(Math.abs(v)<.00005?'0':Math.abs(v)<.01?v.toFixed(4):String(+v.toFixed(3))).replace('-','−');
const txt=(x,y,s,fill='var(--ink)',size=13,weight=550)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="${fill}" font-size="${size}" font-weight="${weight}">${s}</text>`;
const trace='var(--trace)',muted='var(--muted)';
const box=(x,y,w,h,fill=trace,opacity=.09)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" opacity="${opacity}"/>`;
function wire(a,b,y,end,back,k=0){
 const path=back?`M${b} ${end}L${a} ${y}`:`M${a} ${y}L${b} ${end}`;
 return `<path d="${path}" stroke="${trace}" opacity=".33" fill="none" stroke-width="1.6"/>
 <path class="sx-travel" d="${path}" stroke="${trace}" stroke-linecap="round" stroke-width="3.4" pathLength="100" stroke-dasharray="10 90" style="animation-delay:${k*.13}s"/>`;
}
// Sum into the first destination neuron, or gather all contributions to
// the first input's gradient. Display signals on the same side both ways.
function affine(l,back,labels,focus){
 const a=back?l.dy:l.x,b=back?l.w.map(row=>row[0]):l.w[0],v=back?l.dx[0]:l.y[0];
 let svg=txt(43,16,back?'传回输入 1':labels?'输入特征':'上一层',muted,12)+txt(164,16,'权重 × 信号',muted,12)+txt(284,16,back?'传入梯度':'神经元 1',muted,12);
 const end=back?43:284,start=back?284:43;
 const max=Math.max(1,...a.map((v,j)=>Math.abs(v*b[j])));
 a.forEach((x,j)=>{
  const y=83+(j-(a.length-1)/2)*44;
  svg+=focus&&j?'<g opacity=".6">':'<g>';
  svg+=wire(84,111,back?83:y,y,back,j)+wire(217,243,y,back?y:83,back,j);
  svg+=box(start-40,y-20,80,40,trace,j?.045:.12)+txt(start,y-4,labels?labels[j]:(back?'梯度 ':'特征 ')+(j+1),muted,11)+txt(start,y+13,fmt(x),trace,14,690);
  const len=x*b[j]*45/max;
  svg+=`<path d="M119 ${y+18}h90M164 ${y+14}v8" stroke="var(--rule)" stroke-width="1.8"/>
    <path d="M164 ${y+18}h${len}" stroke="${trace}" stroke-width="3.2" stroke-linecap="round"/>`;
  svg+=txt(164,y-4,fmt(b[j])+' × '+fmt(x),'var(--ink)',12)+txt(164,y+13,fmt(b[j]*x),trace,14,680)+'</g>';
 });
 svg+=box(end-40,56,80,54)+txt(end,76,back?'← 求和':'求和 →',trace,12)+txt(end,97,fmt(v),trace,15,700);
 if(!back)svg+=txt(end,132,'含偏置',muted,11)+txt(end,147,(l.b[0]>=0?'+':'')+fmt(l.b[0]),muted,12);
 return svg;
}
function normalization(l,back){
 const left=back?l.dy:l.y,right=back?l.du:l.u;
 let s=txt(44,16,back?'传回梯度':'加权结果',muted,12)+txt(164,16,back?'三项共同求导':'同一行统计量',muted,12)+txt(284,16,back?'传入梯度':'归一化后',muted,12);
 for(let j=0;j<3;j++){
  const y=40+43*j;
  s+=box(4,y-15,80,30,trace,j?.05:.13)+box(244,y-15,80,30,trace,j?.05:.13)+txt(44,y+5,fmt(left[j]))+txt(284,y+5,fmt(right[j]));
  s+=wire(85,115,y,83,back,j)+wire(213,243,83,y,back,j);
 }
 return s+box(115,35,98,96)+txt(164,55,back?'减平均梯度':'减均值',muted,12)+txt(164,76,back?'减耦合项':fmt(l.m),trace,14)+txt(164,98,'除以',muted,12)+txt(164,118,fmt(l.sd),trace,14);
}
function curve(l,tanh,back,seed){
 const fn=tanh?Math.tanh:gelu,x=tanh?l.y[0]:l.u[0],y=fn(x),slope=tanh?l.slope:l.slopes[0];
 const X=v=>95+42*v,Y=v=>89-36*v;
 const path=Array.from({length:81},(_,i)=>[X(i/20-2),Y(fn(i/20-2))].join(',')).join(' ');
 const r=Math.min(.6,2-Math.abs(x));
 const before=back?(tanh?seed:l.dh[0]):x,after=back?before*slope:y;
 return `<path d="M8 89H182M95 10V144" stroke="${muted}" opacity=".55"/><polyline fill="none" points="${path}" stroke="var(--nn-front)" stroke-width="2.6"/>
 <path d="M${X(x)} 89V${Y(y)}H95" fill="none" stroke="${muted}" stroke-dasharray="3 3"/>
 <path d="M${X(x-r)} ${Y(y-r*slope)}L${X(x+r)} ${Y(y+r*slope)}" stroke="var(--nn-back)" stroke-width="2.6"/>
 <circle cx="${X(x)}" cy="${Y(y)}" r="4" fill="var(--nn-back)" stroke="var(--surface)" stroke-width="1.5"/>`+
 txt(95,157,'切线斜率 '+fmt(slope),'var(--nn-back)',12)+box(193,15,132,132)+
 txt(259,40,back?'传入梯度':'输入',muted,12)+txt(259,61,fmt(before),trace,15,700)+
 txt(259,85,back?'↓ × '+fmt(slope):tanh?'↓ tanh':'↓ × '+fmt(cdf(x)),muted,13)+
 txt(259,108,back?'传回梯度':'输出',muted,12)+txt(259,132,fmt(after),trace,15,700);
}
export function signalFrame(c,read,drive){
 const {op,i,back}=read,{z,layers,seed}=signalTrace(c,drive);
 const l=layers[i||1];
 let title,body,s;
 if(op==='norm'){
  s=normalization(l,back);
  title=back?'各分量通过均值和方差相互影响':'同一样本的三个分量共同归一化';
  body=back?'每个输入均影响三项输出。左侧的每项梯度为三条路径贡献之和。':'各分量减去均值后除以 √(方差 + ε)。本例取增益为 1、偏移为 0。';
 }else if(op==='gelu'||op==='tanh'){
  const tanh=op==='tanh';
  s=curve(l,tanh,back,seed);
  title=back?tanh?'tanh 的局部导数与上游梯度':'GELU 局部斜率与梯度缩放':tanh?'tanh 将编码分量限制在 −1 与 1 之间':'GELU 的输入与输出';
  body=back?'曲线上的圆点对应当前输入。反向传播将上游梯度乘以该点的切线斜率。':tanh?'拖动滑块，比较中心区域与两端饱和区域的斜率。':'第一个分量的输出为 u × Φ(u)。拖动滑块，观察输入 u 与乘数 Φ(u) 的对应关系。';
 }else if(op==='seed'){
  title='单个输出的梯度起点';
  body='设损失对所选输出的导数为 +1。反传时，上一层的各项梯度由对应权重决定。';
  s=box(5,47,102,68)+box(222,47,102,68)+txt(56,73,outputs[c],muted)+txt(56,97,fmt(z),trace,16,700)+txt(273,73,'上游梯度',muted)+txt(273,97,'+1',trace,16,700)+wire(108,221,81,81,true)+txt(164,65,'← 反传',trace);
 }else{
  s=affine(l,back,i<=1&&!back?inputs[c]:null,!i&&!back);
  const grad=l.dy[0]*l.x[0];
  title=back?i?'输入 1 的梯度合计':'有限差分验证反传结果':i?'三个乘积加上偏置':'第一个输入对加权和的贡献';
  body=back?i?'第一条线的权重梯度 = '+fmt(l.dy[0])+' × '+fmt(l.x[0])+' = '+fmt(grad)+'。左侧显示输入梯度。权重仍保持原值。':
    '把首个输入分别调高、调低 0.001。两次输出之差除以 0.002，得到 '+fmt((signalTrace(c,drive+.001).z-signalTrace(c,drive-.001).z)/.002)+'。对照左侧反传得到的 '+fmt(l.dx[0])+'，小数末位可能有差异。':
    i?'横条向左是负贡献，向右是正贡献。这里只看第一个神经元，其余神经元各用一组权重。':'三项都已归一化。第一项每增加 0.1，右边的总和增加 0.08。顶部显示经过所有层后的输出。';
 }
 const phase={linear:'加权',gelu:'GELU',norm:'归一化',out:'末层',tanh:'tanh',seed:'起点',input:back?'验算':'输入'}[op];
 return {phase,title,body,svg:`<svg viewBox="0 0 328 162" role="img" aria-label="${title}">${s}</svg>`,input:inputs[c][0],output:outputs[c],z,drive:fmt(drive),result:fmt(z)};
}
