// The catalogue is shared by the homepage, route parser and site search.
import {route,stages,groups,objectives} from './sm-route.js?v=2';

const catalogue=[
 {name:'SuperMimic',tag:'世界模型',paperId:'2610.28480',
  subtitle:'用可微世界模型训练玄盾 B93，完成跨仿真验证。',small:'参考动作、世界模型与跨仿真验证',color:['#acd9ff','#155add'],type:'动作跟踪',steps:[]},
 {name:'PPO',tag:'算法基础',paperId:'1707.06347',
  subtitle:'从一次动作采样出发，算完一次策略更新。',small:'从动作采样到一次完整的策略更新',color:['#bee1fe','#225ec9'],type:'策略优化',steps:[
 ['采集一段轨迹','记录左膝动作和旧策略给出的概率。',[
 ['观测与动作','给定关节位置、速度和速度指令，分清观测向量与策略输出。','#sm-3'],
 ['高斯策略采样','固定均值和标准差，用同一个噪声样本复算关节动作。','#sm-actor'],
 ['保存旧策略的对数概率','记录采样时的观测、动作和旧策略对数概率，更新时保持这份记录不变。','sm-studio.html#source/ppo']]],
 ['估计动作优势','用三步奖励，倒推每一步的优势。',[
 ['回报与价值','比较一条轨迹的折扣回报和 Critic 在起点给出的估计。','#sm-rl'],
 ['计算 TD 残差','若奖励为 1、当前价值为 2、下一步价值为 1.5，取折扣系数 0.9，算出非终止步的 TD 残差。','@proof-1'],
 ['从后往前计算 GAE','把三步 TD 残差按时间倒序累加，再改变 λ，观察较远奖励的影响。','@proof-2']]],
 ['裁剪与更新','翻转优势符号，观察裁剪在哪一侧生效。',[
 ['新旧策略的概率比','取相同观测和动作，算出新旧对数概率之差，再取指数。','#sm-ppo'],
 ['正负优势与裁剪','取裁剪范围 0.2，把概率比分别设为 0.7 和 1.3，比较正负优势下的目标值。','@proof-3'],
 ['策略损失与价值损失','沿两条反传路径查找 Actor 和 Critic 更新的参数。','sm-studio.html#graph/ppo']]],
 ['训练与验证','用倒立摆检验一次完整的策略更新。',[
 ['搭建两张网络','检查动作分布和标量价值各自的输出形状。','sm-studio.html#graph/ppo'],
 ['分批更新参数','保留原始采样动作，比较同一小批量在参数更新前后的概率比。','sm-studio.html#source/ppo'],
 ['倒立摆对照实验','固定随机种子和初始状态，比较两组裁剪范围下的平均平衡步数。','sm-studio.html#projects/2']]]]},
 {name:'AMP',tag:'算法基础',paperId:'2104.02180',
  subtitle:'从真人动作中学习风格奖励，改善机器人的步态。',small:'让参考动作变成步态的风格奖励',color:['#b0ead9','#087963'],type:'动作模仿',steps:[
 ['准备参考动作','对齐参考动作与机器人运动特征。',[
 ['动作重定向','选择同一段慢走，检查人体左右腿和机器人腿的对应关系。','#sm-1'],
 ['坐标系与帧率','把参考运动和策略运动对齐到同一坐标系与采样间隔。','~simulation'],
 ['相邻帧的动作特征','将同一时刻的膝角与角速度并排对照，再构造两帧输入。','~b93-style']]],
 ['训练判别器','给示范和策略各打一次分。',[
 ['示范样本和策略样本','分别从参考数据和策略轨迹取一段动作，确认时间窗口一致。','#sm-amp'],
 ['最小二乘判别损失','给出两个样本的得分，按论文的目标标签分别计算损失。','@proof-1'],
 ['输入梯度惩罚','区分判别器对输入的梯度与损失对模型参数的梯度。','sm-studio.html#source/amp']]],
 ['把得分变成奖励','分清风格奖励和任务奖励的作用。',[
 ['判别分数与风格奖励','手算不同得分对应的奖励，检查截断后奖励的范围。','@proof-2'],
 ['混合任务与风格奖励','保持跟速奖励不变，改变风格奖励权重，比较总奖励。','~equations'],
 ['用 PPO 更新策略','指出奖励流向优势估计的位置，并标出判别器自己的优化目标。','sm-studio.html#graph/amp']]],
 ['步态对照实验','用慢走、转向和停步检验动作风格。',[
 ['单关节奖励对照','固定动作序列，比较引入判别器前后各步奖励。','sm-studio.html#projects/3'],
 ['慢走与停步','对照相同指令下的停步片段，找出脚底反复换重心的时刻。','@walking'],
 ['足滑与单支撑时间','选同一速度区间，对比足滑、单支撑占比和速度误差。','read.html?course=train-gait#evaluation']]]]},
 {name:'SONIC',tag:'全身控制',paperId:'2511.07820',
  subtitle:'用同一套控制策略跟踪多种全身动作。',small:'从人体动捕到多种全身动作的跟踪',color:['#ffdeae','#a7540b'],type:'全身控制',steps:[
 ['准备多种参考动作','在参考动作和实测动作中找到同一个点。',[
 ['动作序列与时间轴','选一段连续动作，检查动作帧和控制步长的对应关系。','@problem'],
 ['机器人动作重定向','比较人体与机器人肢段长度不同带来的末端位置变化。','#sm-1'],
 ['统一参考坐标系','把两个脚踝位置变换到同一坐标系，再计算误差。','@method']]],
 ['全身动作跟踪','比较关节和末端两种跟踪误差。',[
 ['关键点误差','固定参考点，分别改变手腕和脚踝的实际位置。','@simulation'],
 ['跟踪奖励','把位置误差从 10 cm 调到 20 cm，记录奖励变化。','@equations'],
 ['接触与平衡','比较摆动脚和支撑脚误差对动作稳定性的影响。','@walking']]],
 ['训练规模与泛化','分开检查数据覆盖和网络容量。',[
 ['动作库覆盖范围','比较同类动作的重复采样和补入新动作的差别。','@method'],
 ['网络容量','固定动作集合，只改变网络规模，列出需要对照的指标。','@evidence'],
 ['训练算力','区分采样量、并行环境数与训练时长三种口径。','@method']]],
 ['控制接口与评估','用未见过的动作检验跟踪能力。',[
 ['导航参考','追踪一条导航指令如何生成连续动作目标。','@method'],
 ['VR 与上层策略','把上层输入和底层动作控制器的责任分开。','@method'],
 ['留出动作评测','分别统计已见动作和未见动作的跟踪误差与跌倒率。','@practical']]]]},
 {name:'TWIST2',tag:'全身控制',paperId:'2511.02832',
  subtitle:'把 VR 操作者的全身动作变成可复用的示范。',small:'全身遥操作与第一视角示范采集',color:['#d8ceff','#6543ba'],type:'遥操作',steps:[
 ['采集人体动作','对齐头显和机器人的正前方。',[
 ['VR 设备位姿','列出头显与手柄直接提供的位姿信息。','@problem'],
 ['全身姿态估计','区分直接测得的关节与根据观测估计的关节。','@method'],
 ['坐标系标定','检查操作者前进方向与机器人坐标轴是否一致。','@problem']]],
 ['动作重定向','计算末端移动 2 cm 需要的关节增量。',[
 ['末端位姿误差','把目标和当前手腕位姿换到同一参考系。','@simulation'],
 ['阻尼逆运动学','改变阻尼，比较末端误差和关节增量。','@simulation'],
 ['关节限位','观察目标超出工作空间时误差增长的位置。','@simulation']]],
 ['第一视角遥操作','在回放中核对手部动作与画面时间差。',[
 ['主动颈部跟踪','跟踪头部转向到机器人相机画面的对应关系。','@method'],
 ['手脚协同','从取放片段找出底盘移动、支撑切换和抓取开始的时间。','@method'],
 ['视频延迟','对齐图像时间戳和动作时间戳，计算相对延迟。','@practical']]],
 ['示范整理与评估','分开衡量采集成功率和自主完成率。',[
 ['多路数据同步','统一图像、关节观测与动作的时间轴。','@practical'],
 ['筛查失效片段','标记遮挡、丢帧与抓取失败所处的区间。','@practical'],
 ['视觉策略评估','为人工示范和自主执行分别定义成功标准。','@evidence']]]]},
 {name:'SuperVisualMimic',tag:'全身控制',paperId:'2612.23596',
  subtitle:'结合深度图和参考动作，学习根据地形越障。',small:'从地形配对到视觉越障与跨仿真复测',color:['#abe6ed','#086d84'],type:'视觉控制',steps:[
 ['动作与地形配对','给一段翻越动作配准墙面与起点。',[
 ['选择参考动作','定位起跳、手掌接触和落脚三处关键时刻。','@walking'],
 ['地形配准','调整障碍物位置，使手掌在参考帧中接触墙面。','@walking'],
 ['方向指令','固定场景，观察改变目标方向后参考信息的变化。','@method']]],
 ['地形世界模型','检查探针在哪些位置能感知障碍。',[
 ['距离和表面法向','比较墙面和地面对探针距离与方向的影响。','@equations'],
 ['48 个地形探针','移动手掌，检查近距离几何信息何时消失。','@simulation'],
 ['八步开环预测','跟踪同一个身体点的多步预测误差。','@simulation']]],
 ['视觉策略与解码器','追踪深度图怎样变成关节目标。',[
 ['编码深度图','沿视觉分支标出图像历史与本体观测。','@method'],
 ['共享动作解码器','比较两条策略分支在解码器之前的输入。','@method'],
 ['潜变量对齐','找出两个 32 维向量各自的监督信号。','@gradient']]],
 ['跨仿真复测','核对推理时真正需要的观测。',[
 ['图像延迟','改变图像滞后步数，计算时间差和机身位移，再说明如何测量落脚时刻。','@delay'],
 ['策略导出','确认部署策略不依赖训练时才有的地形探针。','@practical'],
 ['MuJoCo 复测','在同一段障碍物序列上检查输入、动作与触地误差。','read.html?repo=SuperVisualMimic%2FSuperVisualMimic#trace']]]]},
 {name:'TWISTER',tag:'世界模型',paperId:'2503.04416',
  subtitle:'用 Transformer 从动作和图像中学习未来状态。',small:'对比预测与世界模型中的策略学习',color:['#f6c6d6','#af3d66'],type:'世界模型',steps:[
 ['视觉观测与状态','画出一帧图像进入模型的路径。',[
 ['采样序列','从轨迹中截取连续图像、动作和奖励。','paper'],
 ['观测编码','区分图像特征与模型中的随机状态。','paper'],
 ['图像重建','沿解码器检查隐状态保留的观测信息。','repo']]],
 ['Transformer 世界模型','区分能看到的历史和待预测的未来。',[
 ['时间与动作对齐','标记动作与下一帧观测的因果顺序。','paper'],
 ['因果注意力','画出前三步的可见位置，排除未来观测。','paper'],
 ['状态与奖励预测','分别标注状态、奖励和轨迹延续预测的目标。','repo']]],
 ['动作条件对比预测','把未来表示和对应的动作片段配对。',[
 ['多步预测','标出一步预测和长时域目标之间的差别。','paper'],
 ['正负样本','给一个预测时刻选择相应未来表示，再列出候选干扰样本。','paper'],
 ['对比学习目标','解释预测表示如何在候选样本中匹配正确的未来。','repo']]],
 ['想象轨迹与验证','在论文原有基准上理解验证边界。',[
 ['隐空间展开','从给定状态依次写出采样动作和预测状态。','paper'],
 ['Actor 与 Critic','寻找策略与价值网络各自的训练信号。','repo'],
 ['复核基准结果','区分 Atari 与连续控制实验。讨论迁移到人形机器人还需要验证什么。','paper']]]]}
]
;
export const learningMaps=catalogue.map(({steps,name,paperId,...info})=>{
 const id=name.toLowerCase(),sm=id==='supermimic';
 const paper='https://arxiv.org/abs/'+paperId;
 const note=id==='twister'?null:'read.html?paper='+paperId;
 const hash=sm?'#home':'#map-'+id;
 // Keep all old SuperMimic anchors and storage keys, including the original numeric keys.
 if(sm)steps=stages.map((title,i)=>[title,objectives[i],groups[i].map(j=>[route[j].title,'',route[j].hash])]);
 const lessons=[];
 const units=steps.map(([title,goal,items],stage)=>({
   title,goal,stage,items:items.map(([title,task,ref])=>{
     const index=lessons.length;
     const resource=ref.startsWith('@')?note+'#'+ref.slice(1):
       ref.startsWith('~')?'read.html?course=ppo-amp#'+ref.slice(1):
       ref.startsWith('sm-studio.html#')?ref.replace('#','?from='+encodeURIComponent(hash.slice(1)+'/'+(index+1))+'#'):
       ref==='paper'?paper:ref==='repo'?'https://github.com/burchim/TWISTER':ref;
     const item={title,task,resource,stage,index,hash:sm?ref:hash+'/'+(index+1),key:sm?route[index].key:index+1};
     lessons.push(item);
     return item;
   })
 }));
 return {...info,id,sm,name,hash,units,lessons,paper,note};
});

export function mapAt(hash){
 const [path,number,...rest]=hash.split('/');
 const course=learningMaps.find(c=>c.hash===path);
 if(!course||rest.length)return null;
 if(number===undefined)return {course};
 const lesson=course.lessons[Number(number)-1];
 return lesson?.hash===hash?{course,lesson}:null;
}
