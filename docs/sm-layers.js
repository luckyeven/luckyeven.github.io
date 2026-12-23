// The Actor is read from a verified CPU trace. The other large networks use
// deterministic teaching cases and expose the same inspection interface.
import {layerView} from './sm-layer-view.js?v=2';
import {layersFor} from './sm-layers-data.js?v=674200';
import {exampleLayers} from './sm-layer-examples.js?v=1';

const names={actor:'SuperMimic · Actor',world:'动力学模型',value:'价值网络',ppo:'PPO · Actor',critic:'PPO · Critic',amp:'AMP · 判别器',tiny:'隐藏层扩展'};
const traits={
 actor:['关节动作','左膝 a[3]',3],world:['速度增量','左膝 Δω',9],value:['价值估计','估值 V',0],
 ppo:['动作均值','左膝 μ[3]',3],critic:['价值估计','估值 V',0],amp:['风格分数','分数 D',0],tiny:['输出','指令 a',0]
};
const text=(x,p=5)=>{
 if(!x)return '0';
 return (Math.abs(x)<10**-p||Math.abs(x)>1e4?x.toExponential(3):x.toFixed(p)).replace(/-/g,'−');
};
const key=(k,v,label,aria='')=>'<button type="button" data-ml-'+k+'="'+v+'"'+(aria?' aria-label="'+aria+'"':'')+'>'+label+'</button>';
const toggles=(k,items)=>items.map((s,i)=>key(k,i,s)).join('');
const seq=n=>Array.from({length:n},(_,i)=>i);
const heading=(j,n,model,enc)=>j===0?(enc?'参考运动':model==='actor'?'拼接输入':model==='amp'?'相邻两帧':'输入'):j===n-1?(enc?'目标编码':traits[model][0]):'隐藏层 '+j;
const smallMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const stages={forward:'前向计算',back:'反向传播',update:'参数写入'};
const arrow='&#9654;';
function diagram(n){
 return '<div class="ml-draw"><canvas role="img" aria-label="分层网络"></canvas><div class="ml-labels" style="--n:'+n+'"></div></div>';
}
function miniView(root,signal,options){
 const dims=options.dims??[138,512,512,256,37];
 root.className+=' ml ml-mini';
 root.innerHTML='<div class="ml-screen"><div class="ml-mini-head"><span></span><b></b></div>'+diagram(dims.length)+'</div>';
 const canvas=root.querySelector('canvas'),labels=root.querySelector('.ml-labels');
 const view=layerView(canvas,signal,{mini:true});
 labels.innerHTML=dims.map((n,j)=>'<span><b>'+n+'</b>'+(options.labels?.[j]??heading(j,dims.length,options.model,false))+'</span>').join('');
 function phase(kind='forward',play=false,bins){
  const rows=dims.map((dim,i)=>({dim,nodes:bins?.[i]??Array(Math.min(14,dim)).fill(1)}));
  root.dataset.mlPhase=kind;
  const msg=options.title??(bins?'分组平均绝对值':'网络结构');
  root.querySelector('.ml-mini-head span').textContent=msg;
  root.querySelector('.ml-mini-head b').textContent=stages[kind];
  canvas.setAttribute('aria-label',msg+'，'+stages[kind]+'，层宽 '+dims.join('、'));
  view.set(rows,kind,{j:kind==='back'?0:rows.length-1});
  if(play)view.play(null,230);
 }
 phase();
 return {phase,stop:()=>view.stop()};
}

export function mountLayers(root,signal,options={}){
 const {mini=false,compact=false,onJoint,onEnd}=options;
 if(mini)return miniView(root,signal,options);
 let model=options.model||'actor',net=options.encoder?0:1,back=0,delta=0,width=2;
 let example=options.example,selection,group,data,rows,chain=false;
 root.classList.add('ml');root.classList.toggle('ml-compact',compact);
 const find=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
 root.innerHTML=`<div class="ml-frame">
  <div class="ml-heading"><div><h3></h3><span class="ml-source"></span></div>
   <div class="ml-tabs" role="group" aria-label="策略子网络">${toggles('net',['目标编码器','动作解码器'])}</div>
   <div class="ml-width" role="group" aria-label="隐藏层宽度">${[2,16,128,512].map(w=>key('width',w,w)).join('')}</div>
  </div>
  <div class="ml-screen">
   <div class="ml-over"><span></span><div aria-label="视角">${key('zoom','-1','−','缩小')}${key('zoom',0,'复位','还原视角')}${key('zoom',1,'＋','放大')}</div></div>
   ${diagram(5)}
   <div class="ml-reading" role="status"><span></span><b></b></div>
  </div>
  <div class="ml-toolbar"><div class="ml-tabs" role="group" aria-label="传播方向">${toggles('mode',['前向激活','左膝灵敏度'])}</div>
   <button type="button" data-ml-play class="primary">${arrow} 播放</button>
  </div>
  <div class="ml-input"><label><span></span><output></output>
   <input type="range" min="-1" max="1" step="1" value="0"></label>
   <div><span></span><b></b></div></div>
  <details class="ml-inspector"><summary>神经元与连接权重</summary>
   <div class="ml-select"><label>网络层<select data-ml-layer></select></label><label>代表神经元<select data-ml-unit></select></label></div>
   <div class="ml-numbers"></div>
   <div class="ml-link"><label>上游神经元<select data-ml-from></select></label><div></div></div>
   <p class="ml-explain"></p>
  </details>
  <p class="ml-hint"></p></div>`;
 const canvas=find('canvas'),labels=find('.ml-labels'),play=find('[data-ml-play]'),inspect=find('.ml-inspector');
 const fields=['layer','unit','from'].map(k=>find('[data-ml-'+k+']'));
 const view=layerView(canvas,signal,{onPick:pick,onTurn:j=>{selection={j};read()}});
 const encoder=()=>model==='actor'&&net===0;
 const title=j=>heading(j,rows.length,model,encoder());
 const label=(key,current)=>all('[data-ml-'+key+']').forEach(el=>el.setAttribute('aria-pressed',String(el.getAttribute('data-ml-'+key)===String(current))));
 const row=(name,value)=>'<div><span>'+name+'</span><b>'+value+'</b></div>';
 function animationButton(state){
  play.innerHTML=state==='pause'?'Ⅱ 暂停':state==='resume'?arrow+' 继续':smallMotion()?'单步 →':arrow+' 播放';
 }
 function stop(){chain=false;view.stop();animationButton()}
 function pause(){
  if(view.running){view.pause();animationButton('resume')}
 }
 function selectOptions(field,labels,index){
  field.innerHTML=labels.map((word,i)=>'<option value="'+i+'">'+word+'</option>').join('');
  field.value=String(index);
 }
 function read(){
  const {j,k}=selection,layer=rows[j];
  label('col',j);
  const point=k!=null?layer.rep[k]:null;
  let left=title(j)+' · '+(back?'平均绝对梯度 ':'平均绝对值 ')+text(layer.m,4);
  let right='峰值 ['+layer.peak+']  '+text(layer.pv,4);
  if(!encoder()&&j===rows.length-1){
   const value=layer.rep[traits[model][2]].value;
   left=traits[model][1]+'  '+text(value,6);
   right=back?(model==='tiny'?'损失对输出的导数 '+text(layer.rep[0].grad):'输出导数 1'):
    model==='actor'?'目标角 '+text(value*Math.PI/4)+' rad':model==='tiny'?'平方损失 '+text(.5*(value-example.y)**2):'输出维度 '+layer.dim;
  }
  if(point){
   left=title(j)+' ['+point.index+']　'+text(point.value);
   right=selection.i!=null?'连接权重 '+text(layer.weights[selection.i][k]):(model==='tiny'?'损失':traits[model][1])+' 对该值的导数 '+text(point.grad);
  }
  find('.ml-reading span').textContent=left;
  find('.ml-reading b').textContent=right;
  if(inspect.open)details();
 }
 function details(){
  const {j}=selection,layer=rows[j];
  const representative=layer.rep.findIndex(r=>layer.peak>=r.first&&layer.peak<=r.last);
  const k=selection.k??layer.target??Math.max(0,representative),r=layer.rep[k];
  const unit=v=>'['+v.index+']   '+text(v.value,4);
  selectOptions(fields[0],rows.map((l,i)=>title(i)+' · '+l.dim),j);
  selectOptions(fields[1],layer.rep.map(unit),k);
  const deriv=model==='tiny'?'∂L':model==='actor'?'∂a[3]':model==='ppo'?'∂μ[3]':model==='world'?'∂Δω':model==='amp'?'∂D':'∂V';
  find('.ml-numbers').innerHTML=(j?row('线性输出 u',text(r.linear))+row('偏置 b',text(r.bias)):'')+
   (r.norm!=null?row('LayerNorm',text(r.norm)):'')+
   row(j?'层输出 h':'输入 h',text(r.value))+row(deriv+'/∂h',text(r.grad))+(j?row(deriv+'/∂u',text(r.dlinear)):'');
  find('.ml-link').hidden=j===0;
  if(j){
   const src=rows[j-1].rep;
   const i=selection.i??src.reduce((a,b,n)=>Math.abs(layer.weights[n][k]*b.value)>Math.abs(layer.weights[a][k]*src[a].value)?n:a,0);
   selectOptions(fields[2],src.map(unit),i);
   const w=layer.weights[i][k];
   find('.ml-link>div').innerHTML=row('权重 W['+r.index+', '+src[i].index+']',text(w))+
    row('输入贡献 W × h',text(w*src[i].value))+row(deriv+'/∂W',text(layer.dWeights[i][k]));
  }
  const hidden=j>0&&j<rows.length-1;
  const activation=hidden?(r.norm!=null?'LayerNorm 后使用 GELU。':model==='amp'?'隐藏层使用 ReLU。':model==='tiny'&&!example.nl?'隐藏层使用线性映射。':'隐藏层使用 tanh。'):encoder()&&j===rows.length-1?'编码器末层使用 tanh。':'';
  find('.ml-explain').textContent=(r.first===r.last?'当前点对应单个分量。':'该组覆盖索引 '+r.first+'–'+r.last+'，显示其中的第 '+r.index+' 号分量。')+activation+(j?'单条连接的权重导数等于上游输出乘以线性输出的导数。':'');
 }
 function pick(hit,open=true){
  stop();selection=hit;
  if(open)inspect.open=true;
  view.focus(hit);read();
  if(hit.j===rows.length-1&&model==='actor'&&net&&hit.k!=null)onJoint?.(hit.k);
 }
 function metrics(){
  const real=model==='actor',tiny=model==='tiny',out=real?data[1][0].at(-1):group[0].at(-1);
  find('.ml-input').hidden=compact||tiny;
  find('.ml-input label span').textContent=real?'左膝观测偏移':'输入 x[0] 的偏移';
  const amount=delta*(real?.1:1);
  find('.ml-input output').textContent=(delta>0?'+':'')+text(amount,2)+(real?' rad':'');
  find('.ml-input input').value=String(delta);
  find('.ml-input>div span').textContent=traits[model][1];
  find('.ml-input>div b').textContent=text(out.rep[traits[model][2]].value,6);
 }
 function load(){
  if(model==='actor'){
   data=layersFor(delta*.1);group=data[net];
  }else group=exampleLayers(model,delta,{...example,width});
  metrics();
 }
 function refresh(){
  rows=group[back];
  if(!encoder())rows.at(-1).target=traits[model][2];
  root.dataset.mlPhase=back?'back':'forward';
  label('net',net);label('mode',back);label('width',width);
  const real=model==='actor',tiny=model==='tiny';
  const caption=real?'左膝灵敏度':tiny?'损失反传':'输出灵敏度';
  find('[data-ml-mode="1"]').textContent=caption;
  find('.ml-heading h3').textContent=names[model];
  find('.ml-source').textContent=real?'L01 首帧 · 674,200 步':tiny?'隐藏单元数 · '+width:'教学权重 · 固定初始化';
  find('[data-ml-net]').parentNode.hidden=!real;
  find('.ml-width').hidden=!tiny;
  find('.ml-over span').textContent=back?(tiny?'损失梯度':traits[model][1]+' 的局部梯度'):encoder()?'参考运动 → 目标编码':real?'32 维编码 + 103 维观测':tiny?'等价扩展 · '+(4*width+1)+' 参数':'前向计算 · '+traits[model][1];
  labels.style.setProperty('--n',rows.length);
  labels.innerHTML=rows.map((r,j)=>key('col',j,'<b>'+r.dim+'</b>'+title(j))).join('');
  canvas.setAttribute('aria-label',names[model]+'，层宽 '+rows.map(l=>l.dim).join('、')+'。光点的大小与深浅表示各组在层内的相对幅值。');
  const legend=encoder()?'':'菱形标记'+traits[model][1]+'，圆环标记所选分量。';
  find('.ml-hint').textContent=legend+(compact?'点选层名查看数值。点选光点或连线可查看代表神经元及权重。':
   '点选光点或连线查看代表值。拖动可旋转，放大后点层名定位。光点大小按层内各组的平均绝对值缩放，连线经抽样。'+
   (real?'左膝偏移只改变身体观测，目标编码保持不变。灵敏度表示动作对中间量的局部导数。':tiny?
   (width===2?'两个隐藏单元共用同一对输入。切换层宽，比较输出值。':'每个隐藏单元复制为 '+width/2+' 个，原输出权重由各副本均分，网络输出保持不变。每个副本的输入权重梯度为原梯度的 1/'+width/2+'。将各副本的梯度相加，得到原输入权重的梯度。训练仍更新原来的 9 个参数。'):
   '教学网络使用固定的随机种子。灵敏度以选定输出为求导起点。'+(['world','value'].includes(model)?'GELU 采用 tanh 近似。':'')));
  selection={j:back?0:rows.length-1};
  view.set(rows,back?'back':'forward',selection);
  read();animationButton();
 }
 function run(){
  if(view.running){pause();return}
  if(smallMotion()){
   pick({j:(selection.j+(back?rows.length-1:1))%rows.length},false);
   return;
  }
  animationButton('pause');
  view.play(()=>{
   if(chain&&encoder()){
    net=1;group=data[net];refresh();run();return;
   }
   if(chain){chain=false;onEnd?.()}
   animationButton();
  },compact?430:715);
 }
 function reset(next=model){
  const changed=next!==model;
  stop();model=next;net=options.encoder?0:1;delta=back=0;width=2;view.zoom(0);
  inspect.open=false;load();refresh();
  if(changed&&!smallMotion())run();
 }
 root.addEventListener('click',event=>{
  const target=event.target.closest('button');if(!target||!root.contains(target))return;
  const d=target.dataset;
  if('mlPlay' in d){run();return}
  if('mlZoom' in d){view.zoom(+d.mlZoom*.3);return}
  if('mlCol' in d){pick({j:+d.mlCol},false);return}
  if('mlNet' in d){stop();net=+d.mlNet;group=data[net];refresh();if(!smallMotion())run()}
  if('mlMode' in d){
   if(options.onDirection)options.onDirection(+d.mlMode);
   else{stop();back=+d.mlMode;refresh();if(!smallMotion())run()}
  }
  if('mlWidth' in d){stop();width=+d.mlWidth;load();refresh();if(!smallMotion())run()}
 },{signal});
 inspect.ontoggle=()=>{if(inspect.open){pause();details()}};
 fields[0].onchange=()=>pick({j:+fields[0].value});
 fields[1].onchange=()=>pick({j:selection.j,k:+fields[1].value});
 fields[2].onchange=()=>pick({j:selection.j,k:+fields[1].value,i:+fields[2].value});
 find('.ml-input input').oninput=e=>{
  stop();delta=+e.target.value;const previous=selection;load();refresh();
  selection=previous;view.focus(previous);read();
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
 root.closest('.sf-scene')?.addEventListener('suspend',pause,{signal});
 signal.addEventListener('abort',stop,{once:true});
 reset();
 return {reset,stop,pause,
  example(next,phase,animate=false){
   example=next;stop();
   if(phase!=null)back=phase===2?1:0;
   load();refresh();
   if(phase===3){
    root.dataset.mlPhase='update';find('.ml-over span').textContent='更新后 · 等价扩展';view.set(rows,'update',selection);
    view.play(null,280);
   }else if(animate&&!smallMotion())run();
  },
  playActor(){
   stop();back=0;net=smallMotion()?1:0;group=data[net];inspect.open=false;refresh();
   if(smallMotion())return;
   chain=true;run();
  }
 };
}
