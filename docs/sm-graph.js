// Three computation graphs. Paths name their endpoints in data-flow order.
// Treat derivatives separately: records used as targets must not acquire edges.
const repo='https://github.com/luckyeven/supermimic/blob/d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0/src/supermimic/';
const labels={ppo:'PPO',amp:'PPO + AMP',b93:'SuperMimic'};
const names={a:'Actor',v:'Critic',w:'动力学',d:'判别器 D'};
const lesson={ppo:'ppo',amp:'amp',b93:'6'};
const notes={
 ppo:'用第 5 课的两张网络跟踪参考动作。选中一张网，查它的输入、参数和梯度。',
 amp:'这里给同一套 PPO 加上第 7 课的判别器，方便单独比较风格奖励的作用。',
 b93:'玄盾 B93 使用可微动力学模型。选「训练策略」，看梯度怎样穿过两张冻结的网络。'
};
const joints='左髋俯仰 左髋侧摆 左髋旋转 左膝 左踝俯仰 左踝侧摆 右髋俯仰 右髋侧摆 右髋旋转 右膝 右踝俯仰 右踝侧摆 腰旋转 腰侧摆 腰俯仰 左肩俯仰 左肩侧摆 左肩旋转 左肘 左腕侧摆 左腕俯仰 左腕旋转 右肩俯仰 右肩侧摆 右肩旋转 右肘 右腕侧摆 右腕俯仰 右腕旋转 颈旋转 颈俯仰'.split(' ');
const xyz=name=>['X','Y','Z'].map(axis=>name+' '+axis);
const joint=name=>joints.map(j=>j+' · '+name);
const velocity=[...xyz('基座线速度'),...xyz('基座角速度')];
const q=[...joint('角度'),...joint('角速度')];
const state=['根高度',...xyz('身体坐标系的向下方向'),...velocity,...q];
const history=[...state,...joint('上拍动作')];
const context=['足底摩擦',...xyz('质心偏移'),...joint('编码器偏差')];
const frames=columns=>Array.from({length:10},(_,t)=>columns.map(col=>'首个目标 +'+(5*t)+' 帧 · '+col)).flat();
const goal=[...frames(q),...frames(xyz('根相对位置')),...frames(['11','12','21','22','31','32'].map(ij=>'相对旋转 R'+ij))];
const frame=[...velocity,...q,...['左手','右手','左脚','右脚'].flatMap(k=>xyz(k+'相对位置'))];
const inputs=[...history,...goal];
const tensor=(name,cols,at=0)=>({name,cols,at});
const body=tensor('身体',history,13),target=tensor('目标',goal,3);
const jointAction=tensor('输出',joint('原始动作'),3);
const scalar=tensor('输出',['预计回报 V']);
const ppoFeatures=tensor('观测',inputs,13);
const layers=(sizes,ln=false)=>sizes.slice(1).map((n,i)=>({
 n,from:sizes[i],norm:ln&&i<sizes.length-2,
 count:(sizes[i]+1+(ln&&i<sizes.length-2?2:0))*n
}));
function net(sizes,fields,desc,objective,link,extra=0) {
 const seq=Array.isArray(sizes[0])?sizes:[sizes];
 const groups=seq.map(s=>layers(s,Boolean(link)));
 return {groups,fields,desc,objective,link,extra,total:groups.flat().reduce((n,item)=>n+item.count,extra)};
}
const ppo={
 a:net([813,256,128,31],[ppoFeatures,tensor('均值',joint('均值 μ'),3),tensor('探索',joint('对数标准差 ℓ'),3)],
   '先拼身体 103 列和目标 710 列。每个关节都有自己的均值，另有 31 个跨样本共享的对数标准差。训练时从高斯分布抽取动作。',
   '用当前网络重新计算旧动作的对数密度。放大好动作的相对密度，抑制差动作，超出裁剪区间的一侧可能停止获益。',null,31),
 v:net([813,256,128,1],[ppoFeatures,scalar],
   '和 Actor 读同一行数据，使用独立的权重。动作还没发出，Critic 就要估计接下来能得多少分。',
   '目标 y = 旧估值 + 优势。对 ½(V − y)² 取平均，让当前估值接近这个固定目标。',null)
};
const amp={...ppo,
 d:net([160,1024,512,1],[tensor('帧对',['前帧','后帧'].flatMap(t=>frame.map(k=>t+' · '+k)),9),tensor('输出',['风格分数 D'])],
  '相邻两帧各 80 列。每帧有 6 列基座速度、62 列关节量和 12 列手脚位置。示范和策略都走这张网，来源标签只用来算损失。',
  '示范分数往 +1 拉，策略分数往 −1 拉。另加示范处的输入梯度惩罚，缓和分数对微小动作变化的反应。',null)};
const b93={
 a:net([[710,512,256,128,32],[135,512,256,128,31]],[target,body,tensor('解码', [...Array.from({length:32},(_,i)=>'目标编码 z['+i+']'),...history],45),jointAction],
  '目标窗口按首个目标帧起算，每 5 帧取一次。710 列运动目标先压成 32 列并经过 tanh，接上 103 列身体观测，再解码为 31 个原始指令。这里只计参与跟踪的两个模块。动作输出层是线性的。',
  '最小化想象回报的负值并计入辅助项。当前仅用运动跟踪任务，辅助匹配项为零。编码器和解码器一起更新。','models.py#L144-L203'),
 w:net([138,512,512,256,37],[tensor('输入',[...state,...joint('目标角'),...context],75),tensor('输出',[...velocity.map(k=>k+'增量'),...joint('角速度增量')],9)],
  '把 72 列状态、31 列电机目标角和 35 列仿真条件拼起来。输出 37 个速度增量，积分函数再用它们推进姿态。未来参考动作没有直接送进这张网。',
  '连续 8 行产生 7 步预测。把各组预测误差除以对应尺度后求平方，合计 74 列取平均。更新时使用仿真记录里的动作。','models.py#L46-L98'),
 v:net([817,256,128,1],[tensor('输入',[...state,...goal,...context],13),scalar],
  '输入依次为 72 列身体状态、710 列目标和 35 列仿真条件。计算策略回报时，用末端状态估计想象窗口之后的收益。',
  '用分离出的想象轨迹倒推价值目标，计入折扣与终止概率。拟合时最小化均方误差，目标保持不变。','learners/policy_learner.py#L149-L202')
};
export const networks={ppo,amp,b93};
const choice=(name,loss,focus,forward,backward,read,back,step)=>({name,loss,focus,forward:forward.split(' '),backward:backward?backward.split(' '):[],read,back,step});
const actor=choice('训练策略','策略损失','a','oa af rf','fa',
 '重看旧观测和旧动作，算出新旧密度比 ρ。优势 Â 和旧密度保持采样时的数值。',
 '用 −min(ρÂ, clip(ρ)Â) 求导。箭头只回到 Actor，优势、旧动作和旧密度都当作常量。',
 '优化器修改均值网络和对数标准差。旧轨迹原样保留，下一轮再用新参数采样。');
const value=choice('训练价值','价值损失','v','ov vf rf','fv',
 'Critic 对同一批观测重新估值。用采样时的旧估值和倒推的优势构造目标。',
 '均方误差的梯度沿 Critic 往回传。这里两网独立，价值损失不会改动 Actor。',
 '优化器调整 Critic 的权重和偏置。给策略用的优势已经算完，不随本次估值改写。');
const jobs={
 ppo:[
  choice('采集','算优势','a','oa ae er ov vf rf','',
   'Actor 采样并交给仿真，Critic 估分。按时间保存奖励、价值、动作和旧对数密度，再倒推优势。'),
  actor,value],
 amp:[
  choice('采集','混合计分','d','oa ae er rp pd df rf ov vf','',
   '策略帧对经 D 打分，换成风格奖励，与任务分混合。用混合奖励和旧估值算优势，保存这一批的结果。'),
  choice('训练 D','判别损失','d','md pd df','fd',
   '从动作库抽示范，从回放池抽策略帧对。判别器按同一套参数给两批数据打分。',
   '先在示范处求分数对输入的导数，再让拟合误差和梯度惩罚一起向 D 的参数反传。',
   'D 的权重和偏置更新。这批动作仍用采集时保存的奖励，下一批采样时才用新判别器。'),
  {...actor,back:'任务分和风格分已经折算到优势里。只对新动作密度求导，所以策略更新不会改变 D。'},value],
 b93:[
  choice('采集','未计损失','a','oa ae er','',
   'Actor 发出指令，仿真器推进 20 ms。经验池保存动作、状态和仿真条件，后面既能取连续窗口，也能取想象起点。'),
  choice('训练模型','预测损失','w','rw ws sf rf','fs sw',
   '从经验池抽连续的八行。用日志动作递推七步，和后七行的真实仿真状态对照。这里不调用 Actor。',
   '预测误差穿过积分运算，回到产生速度增量的动力学网络。七次调用共享参数，梯度会相加。',
   '每批裁剪整体梯度后，Adam 与 Muon 分工更新动力学参数。当前配置每次学习取两批。'),
  choice('训练策略','负回报','a','oa aw ws so sv vf sf tf','fv vs fs sw wa os ao',
   '用经验池的起点在模型中走 16 步，累加跟踪奖励，末端再加 Critic 的估值。图中突出经预测状态传递的两路收益。',
   '从每步打分和末端估值往回走。两张冻结的网仍能对输入求导，梯度经预测状态和动作回到 Actor，跨拍累加。',
   '只把 Actor 的梯度交给优化器。先限制整体范数，再逐项限幅到 ±0.1。动力学与 Critic 的参数保持原值。'),
  choice('训练价值','价值损失','v','sv vf sf','fv',
   '想象时另存 Critic 输入、奖励和终止概率。更新 Actor 后，用尚未更新的 Critic 计算各拍估值与尾值，再倒推 GAE 目标。',
   '当前估值与固定目标做差，平方后取平均。梯度只返回 Critic，策略和动力学都不再参与求导。',
   'Critic 做 5 轮拟合，每轮 4 个小批。20 次更新都用这一段想象产生的训练数据。')]
};
function nodeLayout(mode,job){
 const b=mode==='b93';
 const top=[['o','观测',b?'103 + 710':'813 维'],['a','Actor',b?'31 指令':'31 均值'],['e','仿真器','20 ms']];
 const v=['v','Critic','1 估值'], f=['f',job.loss,job.name==='采集'?'采样阶段':'标量'], r=['r',b?'经验池':'记录',b?'仿真数据':'本轮数据'];
 if(b)return [...top,['s','预测状态','积分后'],['w','动力学','37 增量'],r,v,f,['t','动作库','参考姿态']];
 const nodes=[...top,v,f,r];
 return mode==='ppo'?nodes:[...nodes,['m','动作库','示范帧对'],['d','判别器 D','1 分数'],['p','策略帧对','160 维']];
}
const pathLabels={oa:'观测输入',ae:'动作执行',er:'保存结果',ov:'估值输入',vf:'当前估值',rf:'固定数据',af:'当前策略',md:'示范帧对',pd:'策略帧对',df:'判别分数',rp:'提取帧对',rw:'记录动作',ws:'状态积分',sf:'状态与奖励',sv:'估值输入',aw:'动作',so:'下一拍',tf:'参考'};
const formats={a:'策略网络',d:'风格判别器',v:'价值网络',w:'动力学网络'};
const fmt=n=>n.toLocaleString('en-US');
const num=n=>String(Number(n.toFixed(5))).replace('-','−');
export function feedback(k,cut){
 const b=1-.5*k;
 return {x:b*b,loss:b**4/2,first:cut?0:-.5*b**3,last:-.5*b**3,grad:-(cut ? .5 : 1)*b**3};
}
const button=(key,id,label,active)=>`<button type="button" data-${key}="${id}" aria-pressed="${active}">${label}</button>`;

function inspect(box,mode,key){
 const net=networks[mode][key],{fields,groups,total,extra,link}=net;
 const fn=link?'LayerNorm + GELU':key==='d'?'ReLU':'tanh';
 const url=link?repo+link:'index.html#sm-'+(key==='d'?'amp':'actor');
 const layers=groups.map((list,g)=>{
  const label=groups.length>1?g?'动作解码':'目标编码':'层宽';
  const sizes=[list[0].from,...list.map(item=>item.n)];
  return `<div class="ng-layers"><span>${label}</span><b>${sizes.join(' → ')}</b></div>`;
 }).join('');
 const weights=groups.map((list,g)=>list.map((layer,i)=>{
  const {n,from,count,norm}=layer;
  const opt=link?(i>0&&i<list.length-1?'Muon + Adam':'Adam'):key==='d'?'SGD':'Adam';
  return `<tr><th>${groups.length>1?g?'解':'编':''}${i+1}</th><td>${n} × ${from}</td><td>${fmt(count)}</td><td>${opt}</td></tr>`;
 }).join('')).join('');
 box.innerHTML=`<div class="ng-netname"><h3>${formats[key]}</h3><b>${fmt(total)} 参数</b></div>
 ${layers}
 <p>${net.desc}</p>
 <div class="ng-cols">
  <div role="group" aria-label="选择张量">${fields.map((f,i)=>button('field',i,f.name,!i)).join('')}</div>
  <label><span></span><input type="number" min="0" step="1" inputmode="numeric" aria-label="输入列号"></label>
  <input type="range" min="0" step="1" aria-label="张量列索引">
  <output></output>
 </div>
 <div class="ng-purpose"><b>怎样训练</b><p>${net.objective}</p></div>
 <details><summary>展开每层参数与优化器</summary>
 <p>隐藏层用 ${fn}。权重形状按输出 × 输入列出，参数量含偏置${link?'及隐藏层的归一化增益和偏置':''}。</p>
 <table><thead><tr><th>层</th><th>权重</th><th>参数</th><th>优化器</th></tr></thead><tbody>${weights}
 ${extra?'<tr><th>ℓ</th><td>31</td><td>31</td><td>Adam</td></tr>':''}</tbody></table>
 <p>${link?'基础学习率 0.0002。每个子网首末层之间的权重矩阵用 Muon，其余参数用 Adam。':key==='d'?'第 7 课的完整判别器示例使用 SGD，学习率 0.00001。':'这里按第 6 课的整网练习使用 Adam，学习率 0.000005。单参数手算另用 SGD。'}</p>
 ${link?'<a href="'+repo+'learners/learner_utils.py#L13-L36">核对优化器分组 ↗</a>':''}</details>
 <div class="ng-links"><a href="${url}">${link?'训练库源码 ↗':'查看主课代码'}</a><button data-source type="button">逐行读代码 →</button></div>`;
 const slider=box.querySelector('input[type=range]'),index=box.querySelector('input[type=number]'),range=box.querySelector('label span'),out=box.querySelector('output');
 const tabs=[...box.querySelectorAll('[data-field]')];
 function choose(i){
  const f=fields[i];
  tabs.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  slider.max=index.max=f.cols.length-1;slider.value=f.at;
  slider.disabled=index.disabled=f.cols.length===1;
  range.textContent='列号 0 至 '+(f.cols.length-1);
  const show=()=>{
   const label='['+slider.value+'] '+f.cols[+slider.value];
   out.textContent=label;slider.setAttribute('aria-valuetext',label);
  };
  index.value=slider.value;
  slider.oninput=()=>{index.value=slider.value;show()};
  index.oninput=()=>{if(index.value!==''&&index.validity.valid){slider.value=index.value;show()}};
  index.onchange=()=>{index.value=slider.value};
  show();
 }
 tabs.forEach((b,i)=>b.onclick=()=>choose(i));choose(0);
}

// Edge geometry follows the actual button boxes, including compact layouts and zoom.
function drawLines(board,paths) {
 const svg=board.querySelector('svg');
 const outer=board.getBoundingClientRect();
 if(!outer.width)return;
 const pos=id=>{
  const r=board.querySelector('[data-port="'+id+'"]').getBoundingClientRect();
  return {x:r.x+r.width/2-outer.x,y:r.y+r.height/2-outer.y,w:r.width/2,h:r.height/2};
 };
 svg.setAttribute('viewBox','0 0 '+outer.width+' '+outer.height);
 svg.innerHTML=paths.map((edge,i)=>{
  const a=pos(edge[0]),b=pos(edge[1]);
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  if(!d)return '';
  const u=dx/d,v=dy/d;
  const offset=p=>Math.min(p.w/Math.abs(u),p.h/Math.abs(v))+1;
  const x=b.x-u*offset(b),y=b.y-v*offset(b);
  const line='M'+(a.x+u*offset(a))+' '+(a.y+v*offset(a))+' L'+(x-u*4)+' '+(y-v*4);
  const label=pathLabels[edge]||'梯度';
  return `<g><title>${label}</title><path d="${line}" stroke="currentColor" stroke-width="1.8" opacity=".7"/>
  <path class="ng-dot" d="${line}" stroke="currentColor" fill="none" pathLength="100" style="animation-delay:${i*.105}s"/>
  <path transform="translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})" d="M0 0 -7 -4 -7 4Z" fill="currentColor"/></g>`;
 }).join('');
}

function mountFreeze(box) {
 box.innerHTML=`<h3>把参数锁住，梯度还能走多远？</h3>
 <p>只看第 10 课的两步例子。起点 x₀ = 1，策略给出 a = −kx，动力学按 x′ = x + 0.5a 预测。两步都用同一个 k，固定动力学系数 0.5。唯一的损失是 x₂² / 2。</p>
 <div class="ng-cut" role="group" aria-label="第一拍的梯度连接">${button('cut',0,'保留输入梯度',true)}${button('cut',1,'断开第一拍',false)}</div>
 <label>策略参数 k <strong></strong><input aria-label="策略参数 k" type="range" min=".1" max="1.6" step=".05" value=".4"></label>
 <div class="ng-steps" aria-label="两次连续决策">
  <div>误差 x₀<b>1</b></div><span>→</span><div>误差 x₁<b></b></div><span>→</span><div>误差 x₂<b></b></div>
 </div>
 <div class="ng-metrics"></div><p class="ng-answer" role="status"></p>
 <a href="${repo}learners/policy_learner.py#L83-L123">看训练库怎样冻结参数 ↗</a>`;
 const range=box.querySelector('input'),buttons=[...box.querySelectorAll('[data-cut]')];
 let cut=false;
 function draw(){
  const k=+range.value,{loss,grad,first,last}=feedback(k,cut);
  buttons.forEach((el,i)=>el.setAttribute('aria-pressed',Boolean(i)===cut));
  box.querySelector('strong').textContent=num(k);
  const values=box.querySelectorAll('.ng-steps b');
  values[1].textContent=num(1-.5*k);
  values[2].textContent=num((1-.5*k)**2);
  box.querySelector('.ng-steps').classList.toggle('ng-cutoff',cut);
  box.querySelector('.ng-metrics').innerHTML=[['损失',loss],['第一拍贡献',first],['第二拍贡献',last],['梯度之和',grad]].map(([name,value])=>`<div><span>${name}</span><b>${num(value)}</b></div>`).join('');
  box.querySelector('.ng-answer').textContent=cut?
   '调用 x₁.detach()，第二拍读到相同的 x₁，但反传到此为止。第一拍贡献消失，两步共享的 k 只收到第二拍的梯度。':
   '固定的系数 0.5 仍是下一状态对动作的导数。每拍误差都会乘以 (1 − 0.5k)，所以 x₂ = (1 − 0.5k)²。对 k 求导时，两次决策各贡献一半。';
 }
 buttons.forEach((el,i)=>el.onclick=()=>{cut=Boolean(i);draw()});
 range.oninput=draw;draw();
}

const phases=['前向','反传','更新'];
export function mount(root,{signal,go,option,setLesson}){
 let mode=Object.hasOwn(networks,option)?option:'b93';
 let cursor=0,phase=0,timer=0,paths=[];
 root.innerHTML=`<section class="ng" aria-label="算法网络对照">
 <div class="ng-modes seg" role="group" aria-label="切换算法">${Object.entries(labels).map(([id,name])=>button('mode',id,name,mode===id)).join('')}</div>
 <p class="ng-note"></p>
 <div class="ng-layout">
  <div class="card ng-work">
   <div class="ng-jobs" role="group" aria-label="选择训练任务"></div>
   <div class="ng-board"><svg aria-hidden="true"></svg></div>
   <div class="ng-key"><span>前向计算</span><span>反向求导</span><span>更新参数</span></div>
   <div class="ng-controls">
    <div role="group" aria-label="选择计算方向">${phases.map((name,i)=>button('phase',i,name,!i)).join('')}</div>
    <button class="primary" type="button" data-play>播放</button>
   </div>
   <p class="ng-caption" role="status"></p>
  </div>
  <div class="card ng-inspect">
   <div role="group" class="ng-pick" aria-label="展开网络"></div>
   <div class="ng-detail"></div>
  </div>
 </div>
 <div class="card ng-freeze"></div>
 <div class="ng-footer"><span></span><a></a></div>
 </section>`;
 const app=root.querySelector('.ng'),get=q=>app.querySelector(q),all=q=>[...app.querySelectorAll(q)];
 const board=get('.ng-board'),play=get('[data-play]'),detail=get('.ng-detail'),jobsBar=get('.ng-jobs');
 const active=()=>jobs[mode][cursor];
 function stop(){
  clearInterval(timer);timer=0;
  play.textContent=!active().backward.length||phase===2?'重播':'播放';
  app.classList.remove('ng-running');
 }
 function select(key,scroll){
  all('[data-net]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.net===key));
  inspect(detail,mode,key);
  if(scroll&&get('.ng-inspect').getBoundingClientRect().top>innerHeight*.5){
   get('.ng-inspect').scrollIntoView({block:'start'});
  }
 }
 function draw(){
  const job=active(),isTrain=job.backward.length>0;
  paths=phase===2?[]:phase===1?job.backward:job.forward;
  app.dataset.stage=phase;
  all('[data-phase]').forEach((el,i)=>{
   el.disabled=!isTrain&&i>0;
   el.setAttribute('aria-pressed',phase===i);
  });
  play.textContent=!isTrain?'重播':timer?'暂停':phase===2?'重播':'播放';
  get('.ng-caption').textContent=[job.read,job.back,job.step][phase];
  all('[data-port]').forEach(el=>{
   const id=el.dataset.port;
   const changing=phase===2&&job.focus===id;
   const touched=paths.some(edge=>edge.includes(id));
   const frozen=mode==='b93'&&job.focus==='a'&&isTrain&&(id==='w'||id==='v');
   el.classList.toggle('ng-on',touched||changing);
   el.classList.toggle('ng-step',changing);
   el.classList.toggle('ng-locked',frozen);
   const subtitle=changing?'参数更新':frozen?'参数冻结':el.dataset.sub;
   el.querySelector('small').textContent=subtitle;
  });
  drawLines(board,paths);
 }
 function choose(i){
  stop();cursor=i;phase=0;
  const job=active(),rows=nodeLayout(mode,job);
  all('[data-job]').forEach((el,n)=>el.setAttribute('aria-pressed',n===i));
  board.classList.toggle('ng-small',rows.length===6);
  board.innerHTML='<svg aria-hidden="true"></svg>'+rows.map(([id,title,desc])=>{
   const tag=names[id]?'button':'div';
   const meta=names[id]?`type="button" data-net="${id}" aria-label="展开${formats[id]} · ${title}"`:'';
   return `<${tag} data-port="${id}" data-sub="${desc}" ${meta}><b>${title}</b><small>${desc}</small></${tag}>`;
  }).join('');
  select(job.focus,false);draw();
 }
 function change(next){
  mode=next;setLesson?.(({ppo:6,amp:7,b93:10})[mode],mode);
  all('[data-mode]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.mode===mode));
  get('.ng-note').textContent=notes[mode];
  jobsBar.innerHTML=jobs[mode].map((job,i)=>button('job',i,job.name,false)).join('');
  get('.ng-pick').innerHTML=Object.keys(networks[mode]).map(id=>button('net',id,names[id],false)).join('');
  get('.ng-freeze').hidden=mode!=='b93';
  get('.ng-footer span').textContent=mode==='b93'?'B93 运动跟踪配置 · 只画当前任务的主要路径':'教学网络 · 维度按课程示例选取';
  const a=get('.ng-footer a');a.href='index.html#sm-'+lesson[mode];
  a.textContent='回到第 '+({ppo:6,amp:7,b93:10})[mode]+' 课 →';
  choose(jobs[mode].findIndex(j=>j.focus==='a'&&j.backward.length));
 }
 function animate(){
  if(!active().backward.length){draw();return}
  if(timer){stop();app.classList.add('ng-paused');return}
  if(phase===2)phase=0;
  app.classList.add('ng-running');
  timer=setInterval(()=>{
   if(!app.isConnected||signal.aborted){stop();return}
   phase++;
   if(phase===2)stop();
   draw();
  },3200);draw();
 }
 app.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;
  const d=btn.dataset;
  if(d.net){select(d.net,!!d.port);return}
  app.classList.remove('ng-paused');
  if(d.mode)change(d.mode);
  if(d.job)choose(+d.job);
  if(d.phase){stop();phase=+d.phase;draw()}
  if(btn===play)animate();
  if('source' in d){stop();go('source',mode)}
 },{signal});
 const observer=new ResizeObserver(()=>drawLines(board,paths));
 observer.observe(board);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
 signal.addEventListener('abort',()=>{stop();observer.disconnect()},{once:true});
 mountFreeze(get('.ng-freeze'));change(mode);
}
