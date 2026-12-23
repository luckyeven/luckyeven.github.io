// Match the chapters in the public reader. Short explanations stand alone so
// switching modes never produces disconnected paragraphs or orphan equations.
export const chapters=[
 [
 '选 L01，停在第 95 帧。把 0.6518 弧度换成角度，左膝应该弯 37.35°。这个数来自动作文件。',
 '网页里走出了 36.50°。同一时刻，参考姿势和实际姿势可以不同。换一份策略，实际角度还会变。',
 '已有机器人动作文件，可以直接进入第 2 课。若手里只有人体动作，先弄清骨架、单位和采样率。',
 '人的腿和机器人的腿长度不同。先选对应的身体部位，再找一组关节角，让这些部位尽量到达目标。',
 '单看一帧可能看不出滑脚。把右脚着地前后的轨迹连起来，检查应该支撑时脚底还在不在移动。',
 '控制器每隔 20 毫秒取一帧。改变采样率后，要保留原来动作的时长，再检查速度和着地时刻。'
 ],[
 '左膝在动作文件、仿真位置、仿真速度和策略输出里的列号可能不同。先按名字找到它，再查列号。',
 '如果机器人规定的弯曲方向相反，角度和角速度都要改符号。零位偏移只加在角度上。',
 '策略给左膝一个没有单位的数 0.809743。乘以这台机器人的动作比例，得到 0.635971 弧度的目标角。',
 '位置差让电机往目标赶，阻尼项抑制运动。即使差同样的角度，正在接近和正在远离时的力矩也不同。',
 '当请求的力矩超过执行器上限，继续增大目标角也换不来更多力矩。先看限幅前后的两条曲线。'
 ],[
 '策略先看身体和目标，选动作，仿真器再推进一拍。这时才有执行后的姿态可以评分。',
 '身体观测有 103 个数。即使总长度正确，只要两列关节对调，策略理解的姿势就变了。',
 '同样的站姿可能准备前行，也可能准备后退。再看接下来十个时刻的参考，策略才能分辨意图。',
 '误差越小，这项跟踪得分越高。容差决定同样一厘米的偏差要扣多少分。',
 '比较之前先对齐时间。把动作快放一帧，即使整条轨迹形状完全相同，也可能算出很大的误差。'
 ],[
 '参考动作描述想摆成什么样。控制器还要在重力、惯性和接触下找到能做到这一点的指令。',
 '这一拍抬腿可能费力，却能避免下一拍绊倒。把眼前和之后的奖励加起来，再给较远的奖励打折。',
 '先问按现在的走法通常还能拿几分。实际得到的比预期多，这次尝试就值得再做。',
 '一步估计先看当下的奖励和对下一拍的预期。GAE 再把后面几拍的意外收获或损失折回来。',
 '眼前比预期差，后面几步却走稳了。后面的好处足够大，仍然可以把眼前这次动作评为好尝试。',
 '真的摔倒并结束，本局后面就没分了。只是采够一批数据，机器人还会继续走，仍要估计后面的收益。'
 ],[
 'Actor 决定怎么试，Critic 估计从这里出发通常能拿几分。两者即使看同一组观测，也有各自的权重。',
 '一个神经元把输入分别乘上权重，加起来再加偏置。把多个神经元并排放，就得到一层。',
 '先算每个参数往上挪一点会让损失改变多少，再由优化器决定怎么改。可在九参数实验里逐项核对。',
 '均值给出动作的中心，标准差决定尝试能散多开。训练时采样，回放时常直接用均值。',
 '如果各关节在给定观测后独立采样，整套动作的密度等于各项相乘。取对数后就能逐项相加。',
 '动作好不好看它比预期多拿了多少分。估值准不准则看它离回报目标还差多少，两种误差各有用途。',
 '把一批观测交给两张网。每行应得到一组动作和一个估值，留意多余的长度为 1 的轴。'
 ],[
 '不必知道地面对每个动作的导数。先记录哪次尝试表现好，再让策略提高类似动作的概率。',
 '动作发生之前的得分已经无法改变。只看此后的收益，再减去原来预期的分数。',
 '一次采样落在均值右边，结果还比预期好。只调整均值时，它会往这次采样的方向靠。',
 '复用同一批动作时，策略已经变过了。需要比较新旧策略对当时那个动作分别给出多大的密度。',
 '好动作的概率已经涨得够多，继续涨没有额外好处。对坏动作，平台在另一侧。拖动概率比看拐点。',
 '先算三项梯度，再分别更新策略和价值。把末拍奖励调到旧估值 0.6，这个简化样本的三项梯度都会变成零。',
 '同一个样本连用三次，每次都先重新算新旧密度比。越过平台后，这个样本可能不再推动均值。',
 '先采一批数据，固定旧密度和目标，再分小批训练。下一轮采样时，才用已经更新的策略重新尝试。',
 '保存更新前的参数副本。执行一步后再逐项相减，可以分清是没有梯度，还是有梯度但更新太小。'
 ],[
 '脚尖拖地也可能跟得上速度命令。给走法单独打分，才有机会区分两种速度一样的步态。',
 '两张相邻的照片比一张更容易看出脚正抬起还是落下。判别器把这两帧的动作特征放在一起读。',
 '给示范贴上 +1、给策略样本贴上 −1。判别器从两批样本中找差别，然后给新的帧对打分。',
 '如果同一种动作在两批样本中一样常见，给它打 0 分最合算。0 是一个分数，不能当作概率。',
 '判别器给 0 分时，风格奖励仍有 0.75。先把分数换成奖励，再和任务奖励按权重相加。',
 '脚尖只动一点，分数却剧烈跳动，策略就很难学。对示范附近过大的输入斜率加一项代价。',
 '调大斜率可以分开两个样本，梯度惩罚又把斜率往回拉。优化器要合并两种作用再改权重。',
 '这一批动作沿用采样时存下的风格奖励。即使判别器后来改了分，也不会回头重写这段经历。',
 '把一个特征换成两帧共 160 列，训练原则相同。检查两批输入是否用了同样的坐标系和单位。',
 '玄盾 B93 这套配置根据跟踪误差等信息计算奖励。这里学过的判别器属于另一种模仿方法。'
 ],[
 '策略根据目标和身体观测选动作。价值网络估计往后能拿多少分。换一台机器人，动作的个数可能变，整台机器人的估值仍是一个数。',
 '左膝角度先减去历史均值，再按波动尺度缩放。训练时用了哪组统计量，回放就要带上同一组。',
 '从输入的每一列取一个加权贡献，加上偏置，再做层内归一化和激活，得到一个隐藏单元的输出。',
 '先压缩参考目标，再与身体观测拼接。保持目标编码不变，只改膝角，解码器也能给出不同指令。',
 'Critic 可以看到训练中才知道的仿真条件。部署策略时，不必强迫真实机器人也提供这些量。',
 '一行放一台机器人的数据。拼接目标与身体时，不要把第一台的目标配给第二台的身体。',
 '策略、价值和动力学网络分开保存。还有一些数由数据统计得到，看到它们变化不代表优化器改了它们。',
 '只把左膝指令稍微改大一点，比较预测结果。局部斜率告诉我们这个小变化可能帮忙还是添乱。',
 '从整段想象回报沿预测姿态往回走，就能算出第一拍左膝指令对最终结果的影响。'
 ],[
 '先看模型有没有猜对膝盖弯曲的方向，再看它把变化幅度估大了还是估小了。',
 '动作参考告诉策略希望往哪走。动力学模型要回答的是身体在当前状态下收到指令后会怎样动。',
 '控制周期里有多个物理小步。先更新速度再更新位置会改变每一小步的贡献，合并后才出现 9/16。',
 '改变速度增量，比较一步后的位置。同样的初始速度下，增量越大，走完这一拍时位置差得越远。',
 '只给定第一个身体状态，后面的七次预测要接着自己上一次的输出往下算。早期的小错可能累积。',
 '网络预测运动变化。已知的积分和姿态运算交给明确的数学规则，两部分都能把梯度往回传。',
 '每个预测时刻都与日志中相同时刻的身体状态对齐。不同物理量各有单位，需要先定好误差尺度。',
 '沿着左膝角度误差，依次经过积分和速度增量，最终找到末层一个权重应当怎样改。',
 '触地前就偏了，先核对起点和动作顺序。触地后误差才突然变大，再检查训练样本和接触条件。'
 ],[
 '训练动力学时动作来自日志。训练策略时，第二拍指令要根据第一拍预测出来的姿态重新计算。',
 '一次冒险动作可能立刻得高分，却使后面更容易摔倒。越难活到下一拍，后面的收益权重就越小。',
 '第一拍会改变第二拍的起点，也会改变下一次决策。两条影响路径都要算进第一拍的梯度。',
 '想象在第 16 步停下，任务还没结束。用 Critic 补估后面还能拿到的分数。',
 '同一段想象分成两份。一份保留计算过程给策略反传，另一份只存数值供 Critic 拟合。',
 '把旧估值加上这段经历带来的修正，得到新的价值目标。拟合目标时不要让目标跟着网络一起移动。',
 '动力学、策略和价值都有自己的优化器。固定动力学的参数，仍然可以计算输出对动作的导数。',
 '按本课配置，一次学习里先更新动力学两次，再改策略一次，最后拟合价值二十次。',
 '世界模型有偏差时，优化器可能找到一种在预测里得分高、回到仿真就失衡的走法。要用同一段动作复测。'
 ],[
 '先固定代码版本。播放用的 Python 环境和训练环境分别安装，避免两套依赖相互覆盖。',
 '先让随库权重完成一次回放，记下动作名、步数和误差，后面才有相同条件下的基线。',
 '训练前检查当前 Python 能不能看到 CUDA 设备。能播放模型只证明播放环境可用。',
 '先续训 32 步验证数据、更新和保存流程。只有确认加载起点后，累计步数才有意义。',
 '日志在走不等于权重已经保存。比较两个存档中的网络参数，检查究竟有没有变化。',
 '每次比较都记住具体目录。上一次训练结束后，默认加载的存档可能已经不同。',
 '用相同的动作、重置方式和评分方法重复回放，把行走、起身和转身分开记录。',
 '按任务选择权重。行走平均误差降低，不能抵消需要起身时出现的提前失衡。',
 '沿着数据收集、抽样、动力学、策略和价值更新查日志，先定位哪一次更新开始异常。',
 '保留版本、训练命令、存档标识和复测结果，下一次才能单独改变一个条件。'
 ],[
 '把同一个动作的参考轨迹与策略实际跑出的轨迹放在相同时间轴上，先找第一次明显分叉。',
 '核对模型、参数、关节顺序和动作版本，避免把配置差异误认为仿真器误差。',
 '从相同初始状态只走一个控制周期。对比观测、策略输出与目标角，缩短排查范围。',
 '第一帧就不同，先看重置与输入。输出相同但运动逐步分开，再看积分、延迟和接触。',
 '把三个时刻的误差分别平方、取平均、开根号，正负偏差就不会相互抵消。',
 '平均误差描述整段表现，首次超限记录问题从何时开始。回放那个时刻，检查是哪只脚先失去支撑。'
 ]
];
export const links=[
 [['iteration','看左膝动作'],['projects/4','左膝读数']],
 [['faults/7','延迟与摩擦'],['iteration','控制周期']],
 [['faults/1','改奖励'],['graph/b93','观测进哪一层']],
 [['projects/1','四拍落脚'],['neural','选修 · 神经网络']],
 [['neural','选修 · 九个参数'],['graph/ppo','展开两张网']],
 [['graph/ppo','PPO 网络图'],['source/ppo','逐行读 PPO'],['projects/2','倒立摆回放']],
 [['graph/amp','AMP 网络图'],['source/amp','判别器源码'],['projects/3','混合奖励'],['faults/2','排查步态']],
 [['flow','训练全景'],['graph/b93','网络与梯度'],['neural','手算梯度']],
 [['flow/world','动力学更新'],['iteration','重放七步预测'],['source/b93','动力学源码'],['faults/6','预测漂移']],
 [['flow/back','跟着梯度走'],['iteration','逐帧回放'],['graph/b93','冻结与反传'],['source/b93','逐行读源码']],
 [['flow','训练全景'],['iteration','核对训练顺序'],['projects/4','B93 回放'],['faults/8','诊断训练']],
 [['faults/7','迁移偏差'],['projects/4','B93 回放']]
];
const terms={
 rollout:'轨迹采样。让策略连续走若干步，把每一步的观测、动作和结果记下来。在世界模型里，也可以用预测来展开这段轨迹。',
 bootstrap:'用估值补尾。只采到半段路时，末状态的估值可以代替还没看到的未来奖励。真正终止时，后续价值按零处理。',
 log_prob:'对数概率。对连续动作，取的是概率密度的自然对数。多个独立关节的对数密度相加，就得到整套动作的对数密度。',
 detach:'保留当前数值，截断通往上游的梯度。对分离后的记录求损失，不会沿这条路改写原来的策略。',
 epoch:'一轮遍历。同一批 1024 个样本分成 4 份，依次训练完这 4 份算 1 轮，不代表又采了 1024 个样本。',
 Actor:'策略网络。读取当前信息，给出动作或动作分布。训练时怎样改它，取决于使用的算法。',
 Critic:'价值网络。在动作执行前估计，从当前状态出发，按现有策略继续走，预计还能得到多少折扣奖励。',
 AMP:'对抗式动作先验。比较示范和策略生成的短动作片段，将判别器分数转成风格奖励。',
 PPO:'近端策略优化。用新旧策略的密度比衡量变化。裁剪目标会让部分变化失去继续扩大的激励。',
 GAE:'广义优势估计。把当前和接下来几步的估值误差按距离加权，判断一次尝试比原来预期好多少。',
 BPTT:'沿时间反向传播。把同一个网络在多拍里的运算展开，从后往前累计每次使用同一参数产生的梯度。',
 MLP:'多层感知机。每一层都把上一层的输出做加权组合，隐藏层通常再经过非线性激活函数。',
 Adam:'优化器。用历史梯度的移动平均估计方向，用平方梯度的移动平均调整每个参数的更新尺度。',
 Muon:'用于矩阵参数的优化器，利用动量矩阵的近似正交化构造更新方向。玄盾在指定的中间线性层使用它。',
 SGD:'随机梯度下降。以小批数据估计梯度，最简单的版本把每个权重减去学习率乘该权重的梯度。',
 backward:'反向传播。沿当前计算图求导，将梯度累积到需要求导的叶子参数上。此时权重本身还没有改变。',
 zero_grad:'清掉上一轮留下的梯度，防止这次 backward 把结果加到旧梯度上。',
 tanh:'把实数平滑压到 −1 与 1 之间。输入绝对值很大时，输出变化缓慢，反传斜率也会变小。',
 PD:'比例与微分控制。位置误差产生纠正力矩，速度误差提供阻尼，最终还要检查力矩限幅。',
 GMR:'动作重定向工具。把人体动作换算成目标机器人能够表达的姿态序列。',
 NPZ:'NumPy 的数组压缩包格式，可按名称读取关节位置、速度等数组。载入后先看各数组的形状。',
 Sim2Sim:'把同一份策略放进另一套仿真条件中复测。对齐关节、单位、时间和输入顺序后，再比较表现。',
 优势:'这次行动的结果比原来预期多出多少。正优势通常会推动策略更常尝试该动作。',
 梯度:'把每个参数单独增大一点，损失会以多快的速度变化。所有这些偏导数排在一起就是梯度。',
 回报:'从当前时刻往后，把一连串奖励按规则加起来。使用折扣时，越远的奖励权重越小。',
 归一化:'把不同量级的输入变换到相近尺度。例如将一列角度减去训练均值，再除以标准差。',
 判别器:'接收短动作片段，估计它更像示范还是策略样本的网络。在本课的 AMP 例子里输出的是分数。',
 经验池:'装着先前交互记录的缓冲区。训练动力学时，可以随机选一段连续记录来对比预测和真实后果。',
 反向传播:'从损失出发沿计算顺序反向求导。一个权重影响了多条路径时，要把每一条的贡献加起来。',
 学习率:'决定一次更新步幅的系数。过大可能跨过合适的位置，过小则需要更多次更新。',
};
const maths=[
 '帧号从 0 开始。第 95 帧的时间是 95 ÷ 50 = 1.90 秒。',
 '位置差 = 目标角 − 当前角。两者必须在同一个零位、正方向和单位下。',
 '把 10 个时刻各 71 列的特征排开，得到 710 列目标。再检查每一列的含义。',
 '先算一步残差 δ = 奖励 + 折扣 × 下一拍价值 − 当前价值，再从尾部倒推优势。',
 '线性层的权重数等于输入宽度乘输出宽度。每个输出还可以有一个偏置。',
 '先分清优势的正负，再看 min 选中了哪一项。裁剪只在一侧形成平台。',
 '先求分数对输入的导数，再把它的平方加入损失，最后对判别器参数求导。',
 '把 710 列目标压成 32 列。解码器输入宽度等于 32 + 103 = 135。',
 '八帧记录只能形成七次相邻转移。第一个预测应当与第二帧记录对齐。',
 '一个参数在多拍出现，导数是所有路径贡献的和。先从两拍的例子算起。',
 '32 个采集步 × 256 个并行环境 = 8192 条转移记录。网络更新次数另计。',
 '检查均方根的分母。根位置按每一帧的三维距离算，关节误差还要按关节数平均。'
];
function glossary(reader,prose,signal){
 const card=document.createElement('aside');
 card.className='sd-meaning';card.hidden=true;card.id='sd-meaning';
 card.innerHTML='<button aria-label="关闭解释">×</button><strong></strong><p></p>';
 reader.append(card);
 const seen=new Set();
 const words=new RegExp(Object.keys(terms).sort((a,b)=>b.length-a.length).map(k=>/^[a-z]/i.test(k)?'\\b'+k+'\\b':k).join('|'),'gi');
 const lookup=new Map(Object.entries(terms).map(([k,v])=>[k.toLowerCase(),[k,v]]));
 let active,timer,openedAt=0;
 function close(){
  clearTimeout(timer);card.hidden=true;
  active?.removeAttribute('aria-describedby');active=null;
 }
 function show(el){
  close();active=el;openedAt=scrollY;
  const [term,def]=lookup.get(el.textContent.toLowerCase());
  card.querySelector('strong').textContent=term;card.querySelector('p').textContent=def;
  card.hidden=false;el.setAttribute('aria-describedby',card.id);
  const b=el.getBoundingClientRect();
  card.style.left=Math.max(10,Math.min(innerWidth-card.offsetWidth-10,b.left-15))+'px';
  const h=card.offsetHeight;
  card.style.top=Math.max(8,Math.min(innerHeight-h-10,b.bottom+h+12>innerHeight?b.top-h-7:b.bottom+7))+'px';
 }
 const hover=matchMedia('(hover:hover)');
 function leave(){timer=setTimeout(close,200)}
 card.onpointerenter=()=>clearTimeout(timer);card.onpointerleave=leave;
 card.querySelector('button').onclick=()=>{active?.focus({preventScroll:true});close()};
 const walker=document.createTreeWalker(prose,NodeFilter.SHOW_TEXT);
 const texts=[];
 while(walker.nextNode()){
  const node=walker.currentNode,el=node.parentElement;
  if(el.closest('p,li')&&!el.closest('pre,svg,button,a,[data-tex],summary,table,details,.sx,.sd-brief,[data-weight-lab],[data-sm-calc],.amp-demo'))texts.push(node);
 }
 for(const node of texts){
  let current=node,offset=0;
  for(const match of node.nodeValue.matchAll(words)){
   const id=match[0].toLowerCase();if(seen.has(id))continue;
   seen.add(id);
   const start=current.splitText(match.index-offset);
   current=start.splitText(match[0].length);offset=match.index+match[0].length;
   const b=document.createElement('button');b.className='sd-word';b.textContent=match[0];
   b.onclick=()=>show(b);
   b.onpointerenter=()=>{if(hover.matches)show(b)};
   b.onpointerleave=()=>{if(hover.matches)leave()};
   b.onfocus=()=>show(b);
   b.onblur=()=>{if(!card.matches(':hover'))leave()};
   start.replaceWith(b);
  }
 }
 const opts={signal};
 document.addEventListener('pointerdown',e=>{if(!card.contains(e.target)&&e.target!==active)close()},opts);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active)close()},opts);
 window.addEventListener('scroll',()=>{if(active&&Math.abs(scrollY-openedAt)>3)close()},{signal,passive:true});
 window.addEventListener('resize',close,opts);
 signal.addEventListener('abort',close);
}
export function installDepth({reader,prose,i,row,signal,readPref,writePref,schedule,pop,dialog}){
 const bar=reader.querySelector('.sd-depth'),list=[...prose.querySelectorAll(':scope>.lesson-step')];
 const modes=['全文','直观理解','数学推导','工程实现'];
 const intro=reader.querySelector('.sd-invite');
 bar.innerHTML=modes.map((label,j)=>`<button data-depth="${j}">${label}</button>`).join('');
 intro.innerHTML=`<div class="sd-hint"></div><div class="sd-links">${links[i].map(([path,label])=>`<a href="sm-studio.html?from=${row.id}#${path}">${label} ↗</a>`).join('')}</div>`;
 const termsButton=document.createElement('button');
 termsButton.className='sd-terms';termsButton.textContent='查术语';
 intro.querySelector('.sd-links').append(termsButton);
 termsButton.onclick=()=>{
  pop('课程术语','<input class="sd-search" type="search" aria-label="搜索术语" placeholder="搜索名称或解释"><div class="sd-list"></div>');
  const field=dialog.querySelector('.sd-search'),items=dialog.querySelector('.sd-list');
  field.oninput=()=>{
   const key=field.value.trim().toLowerCase();
   items.innerHTML=Object.entries(terms).filter(([name,def])=>(name+' '+def).toLowerCase().includes(key))
     .map(([name,def])=>'<div><b>'+name+'</b><p>'+def+'</p></div>').join('')||'<p>没有找到这个词，试试缩写或中文关键词。</p>';
  };
  field.oninput();
 };
 const descriptions=['','先读每节的简短解释。要看例子和推导，点「展开本节」。',maths[i],'含代码、命令或操作步骤的小节已展开。其他小节保留简短说明。'];
 let mode=-1;
 const original=new Map([...prose.querySelectorAll('details')].map(d=>[d,d.open]));
 for(const [j,section] of list.entries()){
  const brief=document.createElement('div');brief.className='sd-brief';
  brief.innerHTML='<p>'+chapters[i][j]+'</p><button>展开本节 ↓</button>';
  section.querySelector('h3').after(brief);
  const toggle=brief.querySelector('button');
  toggle.onclick=()=>{
   const opened=section.classList.toggle('sd-expanded');
   toggle.textContent=opened?'收起本节 ↑':'展开本节 ↓';
   toggle.setAttribute('aria-expanded',String(opened));schedule();
  };
 }
 function switchTo(n){
  if(n===mode)return;
  const at=[...list,reader.querySelector('.quiz')].filter(el=>el.getBoundingClientRect().top<115).pop();
  const offset=at?.getBoundingClientRect().top;
  const pinned=bar.getBoundingClientRect().top<=70;
  if(mode===0)for(const [d] of original)original.set(d,d.open);
  mode=n;reader.dataset.depth=String(n);
  bar.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===n)));
  intro.querySelector('.sd-hint').textContent=descriptions[n];
  for(const [d,open] of original)d.open=open||!!(n===2&&d.querySelector('[data-tex]'))||!!(n===3&&d.querySelector('pre'));
  for(const [j,part] of list.entries()){
   const formula=part.querySelector('[data-tex],table,[data-weight-lab],[data-sm-calc]')||i===10;
   const engineering=part.querySelector('pre,table,[data-weight-lab],[data-sm-calc],a[href*="github.com"],[data-motion-example],.sx,ol')||i===10||i===11;
   const compact=n===1||(n===2&&!formula)||(n===3&&!engineering);
   part.classList.toggle('sd-compact',compact);part.classList.remove('sd-expanded');
   const button=part.querySelector('.sd-brief button');
   button.setAttribute('aria-expanded','false');button.textContent='展开本节 ↓';
  }
  if(at&&pinned){
   const rect=at.getBoundingClientRect();
   const compact=at.classList.contains('sd-compact');
   window.scrollBy(0,rect.top-(compact||rect.height+offset<200?102:offset));
  }
  schedule();
 }
 for(const button of bar.children)button.onclick=()=>{const n=+button.dataset.depth;switchTo(n);writePref('depth',n)};
 glossary(reader,prose,signal);
 const saved=+readPref('depth');switchTo(modes[saved]?saved:0);
 return el=>{
  const part=el?.closest('.sd-compact:not(.sd-expanded)');
  if(part)part.querySelector('.sd-brief button').click();
 };
}
