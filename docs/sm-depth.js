// Match the chapters in the public reader. Short explanations stand alone so
// switching modes never produces disconnected paragraphs or orphan equations.
export const chapters=[
 [
 'L01 第 95 帧的左膝参考角为 0.651812 rad。乘以 180/π，换算为 37.35°。',
 '网页默认策略在该帧的左膝角为 40.83°，比参考角大约 3.48°。更换策略后，实际角度可能改变。',
 '已有机器人参考轨迹时可直接进入第 2 课。若使用人体动捕文件，先核对骨架、单位与采样率。',
 '重定向先建立人体与机器人各部位的对应关系，再根据机器人的连杆长度求解关节角，使相应部位接近目标。',
 '支撑期的足底滑移需要通过连续帧判断。对齐右脚的触地时刻，测量支撑期内接触点的水平位移。',
 '控制器每隔 20 ms 读取一帧。将轨迹重采样至 50 Hz 时应保留原时长，复核角速度与着地时刻。'
 ],[
 '左膝在动作文件、仿真位置、仿真速度和策略输出中的索引可能不同。应按关节名称分别查表。',
 '关节正方向相反时，角度与角速度均需变号。固定零位偏移只影响角度，其时间导数为零。',
 '本例中左膝的策略输出为无量纲数值 0.826497。乘以动作缩放系数 π/4，得到目标角 0.649129 rad。',
 '比例项由角度误差决定，微分项由角速度误差决定。角度误差相同时，关节转动方向不同，控制力矩也会不同。',
 '执行器达到力矩上限后，继续增大同向的角度误差，输出力矩仍保持在上限。对照曲线可定位饱和区间。'
 ],[
 '策略读取身体观测和参考目标，输出动作。仿真器推进一个控制周期后，根据新的身体状态评价该动作。',
 '本例的身体观测包含 103 个分量。即使总维度正确，互换两个关节的列也会使读数与对应的输入权重错位。',
 '相同站姿可以衔接前进或后退。未来十个时刻的参考姿态与速度为策略提供运动方向和节奏信息。',
 '跟踪误差越小，单项奖励越高。增大误差尺度，同样 1 cm 的位置偏差引起的奖励下降幅度就越小。',
 '比较轨迹前须对齐时间戳。即使两条轨迹形状相同，错开一帧也会在快速运动时产生明显误差。'
 ],[
 '参考动作给出期望姿态。策略需要根据当前身体状态生成控制指令，以适应重力、惯性和足部接触的影响。',
 '抬腿会消耗能量，也可能避免下一拍绊倒。折扣回报将即时奖励与未来各拍的奖励按时间加权求和。',
 '状态价值表示按当前策略行动的期望回报。指定动作的期望回报减去状态价值，即为该动作的优势。',
 '一步时序差分残差由当前奖励、下一拍估值和当前估值计算。广义优势估计（GAE）按时间间隔加权累加多个残差。',
 '第二拍的残差为 −0.06，第三拍平稳落地的残差为 +0.4。计入后续影响后，第二拍优势为 −0.06 + 0.72 × 0.4 = 0.228。',
 '真正终止后，后续价值取零。若仅因外部时限而截断，仍用重置前的末状态估值补足回报，优势递推止于该段边界。'
 ],[
 'Actor 输出动作分布，Critic 估计期望折扣回报。本例的两张网络接收同一组观测，各自使用独立的权重。',
 '神经元对输入加权求和，再加偏置并应用激活函数。同一层多个神经元的计算可写成一次矩阵运算和逐元素激活。',
 '反向传播计算损失对每个参数的偏导数，优化器依据梯度更新参数。九参数实验可逐项核对更新前后的数值。',
 '高斯分布的均值决定动作中心，标准差决定采样的分散程度。训练时从分布采样，确定性回放通常采用均值。',
 '给定观测后，若各关节动作独立采样，联合密度等于各维密度之积。取对数后，联合对数密度等于各维对数密度之和。',
 'Actor 用优势调整动作分布。Critic 以固定的回报目标为监督信号，最小化预测值与目标值之间的均方误差。',
 '批内每行观测对应一组动作和一个估值。64 个环境的估值形状为 [64, 1]，计算逐样本误差前可压缩为 [64]。'
 ],[
 '在采样策略处，PPO 的策略目标梯度等于动作对数密度梯度按优势加权后的平均值。环境无需提供状态转移的导数。',
 '当前动作无法改变此前的奖励。用决策之后的折扣回报减去决策前的估值，可估计本次动作的优势。',
 '若采样动作位于均值右侧且优势为正，在未触发裁剪时，单独对均值做一次小步更新会使均值向该动作靠近。',
 '多轮复用同一批样本时，固定原观测、原动作和旧策略密度，逐轮重新计算当前策略密度与旧策略密度之比。',
 '取 ε = 0.2。优势为正时，密度比超过 1.2 后目标进入平台。优势为负时，平台位于密度比低于 0.8 的一侧。',
 '分别计算均值权重、对数标准差和价值权重的梯度。本例末拍奖励等于旧估值 0.6 时，三项梯度同时为零。',
 '同一样本连续参与三轮更新。每轮重算密度比，一旦进入裁剪平台，该样本对均值的直接梯度贡献为零。',
 '采集一批轨迹后，固定旧对数密度、优势和价值目标，再分小批更新 Actor 与 Critic。下一轮采集使用更新后的策略。',
 '保存更新前的参数副本，并在反传后检查梯度。执行 Adam 更新后逐项计算参数差值，区分梯度大小与实际更新量。'
 ],[
 '相同的前进速度可以对应不同的抬脚高度。速度奖励评价跟踪精度，风格奖励评价步态与示范动作的相似性。',
 '相邻两帧的足部位置变化能区分抬脚与落脚。判别器将两帧的状态特征按时间顺序拼接为一行输入。',
 '示范样本的标签为 +1，策略样本的标签为 −1。两批样本使用相同的特征处理方式，并输入同一个判别器。',
 '在本例的最小二乘目标下，若某类动作在两批样本中的出现频率相同且非零，最优判别分数为 0。该分数可以为负。',
 '原论文的奖励函数将判别分数 0 映射为风格奖励 0.75，再按权重与任务奖励相加。',
 '判别分数对脚尖高度过于敏感时，微小扰动也可能引起奖励跳变。梯度惩罚限制示范附近的输入梯度。',
 '本例中，示范和策略样本的拟合误差都促使斜率增大，梯度惩罚抵消部分增量。优化器依据三项梯度之和更新权重。',
 'PPO 使用采集时保存的风格奖励。判别器更新后，已有轨迹的奖励保持不变，新分数用于后续采样。',
 '本例每帧含 80 维特征，两帧拼接为 160 维。示范与策略样本须使用相同的坐标系、单位和归一化统计量。',
 '玄盾 B93 的 SuperMimic 配置直接根据参考跟踪误差和动作代价等计算奖励，训练过程不包含 AMP 判别器。'
 ],[
 '策略根据目标与身体观测输出动作，价值网络估计期望回报。受控关节数改变时，动作维度可变，状态价值仍为标量。',
 '归一化时，左膝角减去训练均值，再按训练标准差与稳定项之和缩放。回放时沿用训练阶段保存的统计量。',
 '线性层对每行输入加权求和并加上偏置。随后对该层特征做层归一化，再应用激活函数，得到隐藏层输出。',
 '编码器压缩参考目标，解码器接收目标编码与身体观测。固定参考目标，仅改变左膝角，解码器仍可调整动作。',
 '训练时，Critic 可使用仿真器提供的摩擦系数等额外信息。部署时只运行 Actor，无需为 Critic 额外采集这些量。',
 '批内每行对应一个环境。拼接目标与身体观测时，环境编号和采样时刻均须一致。',
 '检查点分别保存策略、价值与动力学网络的参数。归一化统计量根据样本计算，其变化不能作为优化器更新的证据。',
 '将左膝动作增加 0.001，目标角随之增加约 0.000785 rad。实际膝角的变化还取决于接触状态与全身动力学。',
 '从想象回报沿预测状态反向求导，可计算第一拍左膝指令通过后续状态和动作对整段回报的影响。'
 ],[
 '将单步预测与同一时刻的仿真记录比较。先检查左膝角变化的正负，再计算角度误差，避免遗漏方向相反的小幅变化。',
 '策略根据参考目标选动作。动力学模型根据当前身体状态、控制指令与仿真条件预测下一状态，以仿真记录为监督信号。',
 '一个控制周期含 8 个物理子步。假设加速度恒定，每步先更新速度再积分位置，速度增量的平均系数为 9/16。',
 '固定初始角度和速度，将末速度增加 0.1 rad/s。按本例的积分公式，预测角度增加 0.02 × 9/16 × 0.1 = 0.001125 rad。',
 '以首行状态为起点，按顺序输入 7 个记录动作。每次预测的状态作为下一步输入，早期偏差可随推演累积。',
 '神经网络预测速度增量，解析公式负责积分与姿态变换。反向传播时，梯度可以通过这两部分返回网络参数。',
 '逐拍对齐预测状态和仿真状态。位置、角度与速度的单位不同，应先按各自的误差尺度归一化，再汇总平方误差。',
 '左膝角的预测误差经积分公式传至速度增量，再由输出层的输入与上游梯度计算末层权重的梯度。',
 '若触地前已出现偏差，先核对初态与动作顺序。若误差从触地时刻开始突增，再检查接触样本和摩擦条件。'
 ],[
 '拟合动力学时，动作来自仿真记录。训练策略时，每拍都由 Actor 根据当前观测重新生成动作，后续观测来自预测状态。',
 '每拍奖励的权重取决于折扣因子与此前各拍的存活概率。第二拍的终止概率升高时，第三拍起的奖励权重随之降低。',
 '第一拍动作改变第二拍的初始状态，进而影响第二拍的决策。两次策略调用共用参数，反向传播时累加各次贡献。',
 '常规训练中想象轨迹展开 16 步，共 0.32 秒。翻腾专项扩展到 32 步，覆盖末跳的腾空过程。Critic 估计窗口结束后的回报，乘以折扣和存活权重后计入总回报。',
 '策略使用保留计算图的想象回报。价值网络使用截断梯度的轨迹副本，拟合误差仅用于训练 Critic。',
 '旧估值加上广义优势估计得到价值目标。应用上限后固定目标，随后多轮拟合只重算当前预测值。',
 '三张网络分别更新。计算策略梯度时固定动力学模型参数，仍可计算预测状态对动作的导数。',
 '按本课配置，每触发一次学习，依次更新动力学网络 2 次、策略网络 1 次、价值网络 20 次。采集步数另计。',
 '模型偏差可能导致想象回报上升而仿真步态失稳。复测时固定动作序列，按时间定位最早出现明显预测误差的时刻。'
 ],[
 '先固定代码版本，再分别安装播放与训练所需的 Python 环境，避免依赖版本冲突。',
 '使用仓库附带的权重回放一次，记录参考动作、训练步数和跟踪误差，作为后续对照的基线。',
 '在训练环境中使用当前 Python 解释器检查 CUDA 设备的可用性。CPU 播放成功仅验证了播放环境。',
 '续训 32 个采集步，检查数据采集、参数更新和存档流程。对照起始存档，分别核对新增步数与累计步数。',
 '日志计数增加只表明训练循环仍在运行。确认存档已写入后，逐项比较训练前后各网络的参数。',
 '分段保存训练结果，记录每个存档的完整目录。回放时指定目录，避免默认入口随新存档变化。',
 '固定参考动作、重置条件与评分方法，分别记录行走、起身和转身的复测结果。',
 '检查三连前空翻时，从末跳离地到首次触地计算空中转体角。脚尖触地后的转动不计入腾空角度，还应单独核对落地是否站稳。',
 '先按必测动作的通过情况筛选存档，再比较跟踪误差。若任务要求独立起身，起身失败的策略不满足要求。',
 '按采集、抽样、动力学更新、策略更新和价值拟合的顺序核查日志，定位首次异常的阶段与批次。',
 '记录代码版本、训练命令、存档标识和复测结果。下一次对照试验只改变一个条件，其余条件保持一致。'
 ],[
 '实际轨迹与参考轨迹之差反映跟踪误差。检验跨仿真一致性时，应在相同时间轴上比较两个环境的实际轨迹。',
 '核对模型、参数、关节顺序和参考动作版本，排除配置差异对仿真结果的影响。',
 '从相同初态推进一个控制周期，依次核对身体观测、策略输出和目标角，定位最早出现差异的环节。',
 '第一帧出现偏差时优先核对重置与输入。若控制输出相同而轨迹逐渐分离，再检查积分、延迟和接触条件。',
 '将三个时刻的误差分别平方，求平均后开平方，得到均方根误差。正负偏差在平方后不会相互抵消。',
 '均方根误差概括整段轨迹，首次超限时刻标记偏差越过阈值的位置。回放该时刻前后的动作，核对双脚的支撑转换。'
 ]
];
export const links=[
 [['iteration','左膝动作回放'],['projects/4','左膝读数']],
 [['faults/7','延迟与摩擦'],['iteration','控制周期']],
 [['faults/1','奖励调整'],['graph/b93','观测输入层']],
 [['projects/1','四拍落脚'],['neural','选修 · 神经网络']],
 [['neural','选修 · 九个参数'],['graph/ppo','策略与价值网络']],
 [['graph/ppo','PPO 网络图'],['source/ppo','PPO 源码'],['projects/2','倒立摆回放']],
 [['graph/amp','AMP 网络图'],['source/amp','判别器源码'],['projects/3','混合奖励'],['faults/2','步态诊断']],
 [['flow','训练全景'],['graph/b93','网络与梯度'],['neural','手算梯度']],
 [['flow/world','动力学更新'],['iteration','重放七步预测'],['source/b93','动力学源码'],['faults/6','预测漂移']],
 [['flow/back','策略梯度路径'],['iteration','逐帧回放'],['graph/b93','冻结与反传'],['source/b93','源码解析']],
 [['flow','训练全景'],['iteration','核对训练顺序'],['projects/4','B93 回放'],['faults/8','训练诊断']],
 [['faults/7','迁移偏差'],['projects/4','B93 回放']]
];
const terms={
 rollout:'轨迹展开。策略连续产生动作，环境返回下一观测和奖励。状态转移可由刚体仿真器计算，也可由世界模型预测。',
 bootstrap:'自举。用末状态的估值近似采样窗口之后的回报。任务真正终止时，后续价值取零。',
 log_prob:'离散动作的对数概率或连续动作的对数概率密度。给定观测后，若各关节独立采样，联合对数密度等于各维对数密度之和。',
 detach:'张量分离。保留张量数值，切断该分支与原计算图的梯度连接。其他未分离的路径仍可传递梯度。',
 epoch:'训练轮次。完整遍历一批已有样本计为一轮。例如将 1024 个样本均分为 4 个小批次，依次训练完这 4 批即完成一轮。',
 Actor:'策略网络。根据观测与任务目标输出动作或动作分布的参数。训练时由策略损失的梯度更新。',
 Critic:'价值网络。本课使用状态价值函数，估计从给定状态出发、按当前策略行动时的期望折扣回报。',
 AMP:'对抗式动作先验。训练判别器区分示范片段与策略生成的运动片段，再将判别分数转换为风格奖励。',
 PPO:'近端策略优化。本课采用裁剪版本，用新旧策略的动作密度比和优势构造目标，限制过度改变动作密度所带来的目标增益。',
 GAE:'广义优势估计。将当前与后续的时序差分残差按时间间隔加权求和，估计指定动作相对于当前策略平均表现的优势。',
 BPTT:'随时间反向传播。将重复调用同一网络的计算按时间展开，逆序求导，累加共享参数在各时刻的梯度贡献。',
 MLP:'多层感知机。由多个全连接层构成的前馈网络。各层对输入加权求和并加上偏置，隐藏层通常再使用非线性激活函数。',
 Adam:'自适应矩估计优化器。利用梯度和梯度平方的指数移动平均，经偏差校正后确定各参数的更新方向和步长。',
 Muon:'用于矩阵参数的优化器。对动量矩阵做近似正交化以构造更新方向。本课的训练配置将其用于指定的隐藏线性层权重。',
 SGD:'随机梯度下降。用随机抽取的小批样本估计梯度。无动量时，新参数等于原参数减去学习率与梯度的乘积。',
 backward:'反向传播。沿计算图从损失反向求导，将梯度累积到需要求导的叶子张量。权重在优化器执行更新时才改变。',
 zero_grad:'清除优化器所管理参数的旧梯度，避免下一次反向传播时意外累加上一批的梯度。',
 tanh:'双曲正切函数。将实数平滑映射到 −1 与 1 之间。输入绝对值越大，输出越接近边界，导数越小。',
 PD:'比例微分控制。比例项与位置误差成正比，微分项与速度误差成正比。实际输出还受执行器力矩上限约束。',
 GMR:'动作重定向工具。根据人体与机器人各部位的对应关系，将人体运动转换为目标机器人的姿态序列。',
 NPZ:'NumPy 用于存储多个数组的归档格式。可按名称读取关节位置、速度等数组，并核对各数组的形状和采样时刻。',
 Sim2Sim:'跨仿真验证。在不同的仿真环境中运行同一策略，对齐初始状态、关节顺序、单位及控制周期后，比较状态轨迹与任务表现。',
 优势:'在同一状态下，指定动作的期望回报与按当前策略选择动作的期望回报之差。正优势表示该动作优于当前策略的平均水平。',
 梯度:'标量函数对各变量的偏导数组成的向量。以损失为例，每个分量描述固定其余参数时，损失对该参数的局部变化率。',
 回报:'从当前时刻开始累积的未来奖励。计算折扣回报时，奖励每推迟一个控制周期，权重就再乘一次折扣因子。',
 归一化:'将不同量级的数据调整到相近的数值尺度。例如把每列角度减去训练均值，再除以标准差与稳定项之和。',
 判别器:'根据运动特征区分示范与策略样本的网络。本课采用最小二乘判别器，用输出的实数值计算风格奖励。',
 经验池:'存储环境交互记录的缓冲区。训练动力学时，从同一回合抽取连续记录，以仿真状态作为预测的监督信号。',
 反向传播:'从损失出发，沿计算依赖的反方向反复应用链式法则。若同一参数影响多条路径，其梯度为各路径贡献之和。',
 学习率:'控制参数更新步长的系数。学习率过大可能导致振荡，过小则可能使训练收敛缓慢。',
};
const maths=[
 '帧号从 0 开始。以 50 Hz 采样时，第 95 帧对应 95 ÷ 50 = 1.90 秒。',
 '角度误差 = 目标角 − 实际角。计算前应统一零位、正方向和角度单位。',
 '将 10 个时刻的 71 维特征依次拼接，得到 10 × 71 = 710 维目标向量。',
 '先计算一步残差 δ = 奖励 + 折扣因子 × 下一状态价值 − 当前价值，再按时间倒序计算优势。',
 '线性层的权重数等于输入维度与输出维度之积。启用偏置时，每个输出单元还对应一个偏置。',
 '正优势对应密度比的上侧裁剪，负优势对应下侧裁剪。比较原目标与裁剪目标，取二者中的较小值。',
 '先对输入求判别分数的梯度，将梯度范数的平方作为惩罚项计入损失，再对判别器参数求导。',
 '编码器将 710 维目标压缩为 32 维特征。与 103 维身体观测拼接后，解码器输入为 135 维。',
 '同一回合的 8 行记录形成 7 次相邻转移。第一次预测与第 2 行对齐，第七次预测与第 8 行对齐。',
 '两拍调用同一策略参数时，总梯度为两次调用的贡献之和。截断第一拍的预测状态会切断相应路径。',
 '32 个采集步 × 256 个并行环境 = 8192 条转移记录。网络更新次数另计。',
 '根位置误差按各帧三维距离的平方求平均后开方。关节角误差的平方则同时对帧和关节取平均后开方。'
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
     .map(([name,def])=>'<div><b>'+name+'</b><p>'+def+'</p></div>').join('')||'<p>未找到匹配的术语。可输入缩写或中文关键词。</p>';
  };
  field.oninput();
 };
 const descriptions=['','各节显示内容提要。选择「展开本节」可查看算例和推导。',maths[i],'含代码、命令或操作步骤的小节已展开，其余各节显示内容提要。'];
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
