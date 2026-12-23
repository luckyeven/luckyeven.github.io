// These lessons use a small, independent PPO baseline to teach probability gradients.
// Motion dimensions match the previous lesson. The example returns and weights are synthetic.
export const foundations=[
{
 title:'回报、价值与 GAE',
 summary:'摆腿后，估计的回报比原先低了 0.06 分。再看下一拍，脚却落得很稳。下次遇到同样的情况，还该不该这样摆腿？',
 html:String.raw`
 <h3>参考动作给了角度，为什么还要学控制？</h3>
 <p>暂停在前行动作的第 95 帧。左膝现在是 0.615794 rad，下一帧参考角是 0.659581 rad。我们知道想去哪里，却没有一条标签告诉我们，双脚正受这样的力时，31 个电机分别该收到什么指令。</p>
 <p>把完全相同的参考动作交给两个仿真环境，让第二个环境的支撑脚稍微打滑。即使两边都精确追上了膝角，第二个机器人也可能需要提前迈步才能站稳。<b>强化学习（RL）让策略在环境中试动作，依据后续结果调整下一次的选择。</b>把仿真重置到起点，再走到任务结束，这一趟叫一个<b>回合</b>。</p>
 <p>训练时先走一段，记下每拍做了什么、得了几分。再拿记录改网络里的数字，也就是<b>参数</b>。第 4 课算每个动作比预期好多少，第 5 课搭两个网络，第 6 课用近端策略优化（PPO）改参数。这里用一组便于手算的例子，到了第 8 课再换回玄盾的网络。</p>
 <ol>
 <li>在时刻 t，环境有一个状态 <span data-tex="s_t"></span>。把身体、地面参数、参考动作的进度、控制器记忆等影响未来的量装进去。给定它和动作，若预测下一步不再需要更早的历史，就满足马尔可夫性。</li>
 <li>策略只能看到观测 <span data-tex="o_t"></span>。这里把上一课的 103 维身体观测和 710 维目标拼在一起。看不到的摩擦系数仍会影响结果，这就是部分可观测。可尝试叠加几拍历史来推断脚是否在滑。</li>
 <li>策略网络（Actor）给出动作分布，训练时按它随机抽取一组 31 维动作，叫做<b>采样</b>。读 <span data-tex="\pi_\theta(a_t\mid o_t)"></span> 时从竖线右边开始。看到了观测 oₜ，用参数为 θ 的策略，动作 aₜ 在这里有多常见？动作经过缩放和 PD 控制，仿真推进 20 ms。</li>
 <li>环境返回新状态和这次动作的奖励 <span data-tex="r_{t+1}"></span>。连续记录这些转移就得到一段轨迹。下标 t+1 提醒我们，这个分数属于刚刚执行的 aₜ。</li>
 </ol>
 <aside>满足马尔可夫性时，状态、动作、转移规律、奖励和折扣构成马尔可夫决策过程（MDP）。这里“一步”指一次策略决策。玄盾在一个控制周期内跑 8 个物理子步，期间沿用同一组目标角。用每拍折扣计算时，别把这组奖励重复算 8 次。</aside>

 <h3>用未来三拍评价现在的动作</h3>
 <p>假设一次短任务只剩三拍，三次奖励依次是 0.5、0.2、1.0。最后一次落地后任务结束。只看第一拍，就会错过最后落地的好处。<b>奖励</b>只记这一次，<b>回报</b>把接下来能拿的分数也算进来。先给后续奖励打九折，每多等一拍就多乘一次 0.9。这样第一拍的回报是 0.5 + 0.9 × 0.2 + 0.9² × 1 = <b>1.49</b>。</p>
 <p>用 γ 表示每拍折扣，T 表示回合结束时刻。下面的 Σ 读作求和，k 从 0 起数，表示这笔奖励比眼前这一笔晚了几拍。</p>
 <p><span data-tex="G_t=\sum_{k=0}^{T-t-1}\gamma^k r_{t+k+1}"></span></p>
 <p>把第一项提出，余项都含一个 γ，括号里的和正好是下一拍的回报。由此得到递推式。</p>
 <p><span data-tex="G_t=r_{t+1}+\gamma G_{t+1},\qquad G_T=0"></span></p>
 <p>取 γ = 0.9，从末尾往回算，<span data-tex="G_2=1"></span>，<span data-tex="G_1=0.2+0.9=1.1"></span>，<span data-tex="G_0=0.5+0.9\times1.1=1.49"></span>。另一种动作若立刻得到 0.9 分却随即跌倒终止，这一回合只得 0.9。让策略在不同起点反复试走，每次都记下从第一拍开始的整趟回报。回合足够多时，这些数的平均值就接近期望，记作 𝔼。训练希望把这个期望提高，即最大化 <span data-tex="J(\theta)=\mathbb E_{\pi_\theta}[G_0]"></span>。</p>
 <details><summary>控制频率翻倍，折扣也要改吗？</summary>
 <p>50 Hz 下，1 秒后奖励的权重是 <span data-tex="\gamma^{50}"></span>。γ = 0.9 时只剩约 0.005，γ = 0.99 时还剩约 0.605。若改成 100 Hz 并要求同一秒后的权重不变，要有 <span data-tex="\gamma_{100}^{100}=\gamma_{50}^{50}"></span>，因此新折扣取原来的平方根。若每拍奖励近似连续时间收益的积分，还要随步长调整每拍的量级。一次性的跌倒代价要分开处理。</p></details>

 <h3>价值是行动之前的预期</h3>
 <p>假如刚才的 1.49 分来自一次特别顺利的试验，能否据此断言第一个动作很好？从同一个状态多跑几次，先看看原来的策略通常能拿几分。公式里的上标 π 说明我们在评价哪套策略。</p>
 <ul>
 <li><b>状态价值 V</b> 让当前策略从这里开始选所有动作，求回报的期望。</li>
 <li><b>动作价值 Q</b> 指定第一拍必须做 a，此后仍由当前策略接管，再求回报的期望。</li>
 <li><b>优势 A</b> 用 Q 减去 V。它比较同一个起点下，指定动作比平常多赚或少赚多少。</li>
 </ul>
 <p><span data-tex="V^\pi(s)=\mathbb E_\pi[G_t\mid s_t=s]"></span></p>
 <p><span data-tex="Q^\pi(s,a)=\mathbb E_\pi[G_t\mid s_t=s,a_t=a]"></span></p>
 <p><span data-tex="A^\pi(s,a)=Q^\pi(s,a)-V^\pi(s)"></span></p>
 <p>从同一起点以相同概率选两种动作，若各自的平均回报为 1.6 和 1.2，V 就是 1.4，两种优势分别是 +0.2 和 −0.2。第二种动作总分为正，但比这里通常能做到的差。若按原策略加权，两个优势正好抵消。</p>
 <p>把回报递推式代入 Q，并对下一状态之后的随机性取平均，得到贝尔曼期望关系。这里把控制器需要的记忆也算进状态。</p>
 <p><span data-tex="Q^\pi(s,a)=\mathbb E[r_{t+1}+\gamma V^\pi(s_{t+1})\mid s,a]"></span></p>
 <p>训练中很难让机器人从每个起点都走上几百次。我们另外训练一张<b>价值网络（Critic）</b>，让它在动作发出前先估分。用它的预测 <span data-tex="V_t"></span> 近似价值，再用一次仿真结果替代上面的平均值。减去当前预测，得到<b>时序差分残差（TD）</b>。</p>
 <p><span data-tex="\delta_t=r_{t+1}+\gamma V_{t+1}-V_t"></span></p>
 <p>举个例子。刚才估计能得 1 分，走一拍先拿了 0.5，下一状态还值 0.8。按九折算，新估计是 0.5 + 0.9 × 0.8 = 1.22，比原来多了 0.22，这就是 δ。真正终止后没有未来收益，下一状态价值取 0。</p>
 <p>如果 Critic 准确知道每个状态的价值，固定当前状态和动作后，δ 的期望就是优势。实际的 Critic 可能只看得到部分状态，预测也会有偏差。单次 δ 还会受落脚、碰撞等偶然结果影响。</p>

 <h3>从一步 TD 推到多步 GAE</h3>
 <p>用下一拍的预测补上还没走完的部分，叫做<b>自举</b>。下面给 A 加上小帽子，表示从样本算出的估计值。若对下一拍的估计没把握，可以多看一拍。把两项残差按折扣相加，中间的价值估计恰好抵消。</p>
 <p><span data-tex="\begin{aligned}\delta_t+\gamma\delta_{t+1}&amp;=r_{t+1}+\gamma V_{t+1}-V_t\\&amp;\quad+\gamma r_{t+2}+\gamma^2 V_{t+2}-\gamma V_{t+1}\\&amp;=r_{t+1}+\gamma r_{t+2}+\gamma^2 V_{t+2}-V_t\end{aligned}"></span></p>
 <p>一直展开到 n 步，只有起点和终点的价值留下来。实际奖励看得越多，越少依赖中间预测，但也带进了更多未来随机性。</p>
 <p><span data-tex="\hat A_t^{(n)}=\sum_{k=0}^{n-1}\gamma^k\delta_{t+k}"></span></p>
 <p>广义优势估计（GAE）把不同长度的估计加权平均。只剩三步时，将权重分给一步、两步、三步，依次取 <span data-tex="1-\lambda"></span>、<span data-tex="(1-\lambda)\lambda"></span> 和剩下的 <span data-tex="\lambda^2"></span>。总和是 1。</p>
 <p><span data-tex="\hat A_0=(1-\lambda)\hat A_0^{(1)}+(1-\lambda)\lambda\hat A_0^{(2)}+\lambda^2\hat A_0^{(3)}"></span></p>
 <p>三项都有 δ₀，系数和为 1。后两项有 γδ₁，权重之和为 λ。仅最后一项有 γ²δ₂，权重为 λ²。于是可以从后向前用一行公式计算任意长度的连续轨迹。</p>
 <p><span data-tex="\hat A_t=\delta_t+\gamma\lambda\hat A_{t+1}"></span></p>
 <p>γ 决定训练目标有多看重未来，λ 决定估计优势时纳入多少后续残差。λ = 0 时只用一步 TD。λ = 1 且走到真正终点时，优势就是实际回报减去起点估值。</p>

 <h3>第二拍的 TD 为负，优势却为正</h3>
 <p>让 Critic 报出 1.0、0.8、0.6，终点价值设为 0。取 γ = 0.9、λ = 0.8，每往更早的一拍传一次就乘 0.72。看表时，先沿着时间读奖励，再从最后一行往上读优势。</p>
 <table><thead><tr><th>决策 t</th><th>奖励</th><th>价值 V</th><th>残差 δ</th><th>优势 Â</th></tr></thead>
 <tbody><tr><td>0</td><td>0.5</td><td>1.0</td><td>0.22</td><td>0.38416</td></tr>
 <tr><td>1</td><td>0.2</td><td>0.8</td><td>−0.06</td><td>0.228</td></tr>
 <tr><td>2</td><td>1.0</td><td>0.6</td><td>0.4</td><td>0.4</td></tr></tbody></table>
 <p>第二拍的即时结果加上后续估值只有 0.2 + 0.9 × 0.6 = 0.74，比原估值 0.8 少 0.06。等到落脚成功，最后一拍又超出预期 0.4。往回传后，−0.06 + 0.72 × 0.4 = <b>+0.228</b>。把页首实验里的 λ 调到 0，观察这一项的符号。</p>
 <p>同一行数据要用两次。第二拍的优势 +0.228 告诉 Actor，今后在类似情况下可以多试试这组动作。Critic 原来估了 0.8，训练时让它朝着 0.8 + 0.228 = 1.028 靠近。一般写作 <span data-tex="y_t=V_t^{\rm old}+\hat A_t"></span>。这里的 old 表示走这三拍时记录的估值，算出目标后就固定下来。第一拍目标是 1.38416，和完整回报 1.49 的差距来自 λ 小于 1 时掺入的中间估值。</p>

 <h3>任务结束与采样截断怎么区分？</h3>
 <p>仿真会重置，倒推时要问两个问题。下一状态还有未来收益吗？下一行数据和当前行还属于同一段连续轨迹吗？下面代码只依赖 Python。<code>terminated</code> 只标记真正结束，<code>end</code> 标记这段轨迹的边界，包含真正结束和中途重置。<code>tail</code> 是上一轮循环算出的优势，它在时间上比当前这拍晚一步。</p>
 <pre data-lang="Python"><code>def gae(reward, value, next_v, terminated, end,
        gamma=0.9, lam=0.8):
    tail = 0.0
    adv = [0.0] * len(reward)
    for t in reversed(range(len(reward))):
        boot = 0.0 if terminated[t] else next_v[t]
        delta = reward[t] + gamma * boot - value[t]
        tail = delta + gamma * lam * (0.0 if end[t] else tail)
        adv[t] = tail
    return adv

v = [1.0, 0.8, 0.6]
a = gae([0.5, 0.2, 1.0], v, [0.8, 0.6, 0.0],
        [False, False, True], [False, False, True])
print([round(i, 5) for i in a])
print([round(x + y, 5) for x, y in zip(v, a)])</code></pre>
 <p>第一行是给 Actor 的优势 <code>[0.38416, 0.228, 0.4]</code>，第二行是给 Critic 的目标 <code>[1.38416, 1.028, 1.0]</code>。64 台仿真机器人同时走，就给每台分别倒推。若把所有记录按存储顺序拉成一列，1 号机器人的落地得分可能会被算到 2 号头上。</p>
 <ul>
 <li>任务规定跌倒即结束时，<code>terminated</code> 和 <code>end</code> 都为真，既不补价值，也不传入新回合的优势。</li>
 <li>外部限时导致重置，而任务本可继续时，仅 <code>end</code> 为真。<code>next_v</code> 要取重置前最后状态的价值。任务本身规定的有限时域终点则按真终止处理。</li>
 <li>采样批次用完但机器人仍在走时，末行也要补下一状态价值。本段倒推从零开始，不需要等下一批采完才训练。</li>
 </ul>
 <p>对照阅读 <a href="https://spinningup.openai.com/en/latest/spinningup/rl_intro.html">强化学习基本概念</a>、<a href="https://arxiv.org/pdf/1506.02438#page=4">GAE 论文式 10–16</a> 和 <a href="https://gymnasium.farama.org/tutorials/gymnasium_basics/handling_time_limits/">Gymnasium 的终止与截断示例</a>。</p>`,
 question:'外部限时截断时，最后一次奖励 0.2，当前价值 0.8，重置前下一状态的价值 0.6。取 γ = 0.9，本段最后一步的优势是多少？',
 options:['−0.6，重置时一律不补未来价值','−0.06，补上末状态价值并在这里停止倒推','+0.228，继续加下一回合首拍的残差'],correct:1,
 why:'任务本可继续，故加上 0.9 × 0.6。新回合的轨迹与这一步无关，优势就等于 0.2 + 0.54 − 0.8 = −0.06。'
},
{
 title:'PPO 的两张网络',
 summary:'给定同一帧，Actor 要选 31 个动作，Critic 只报一个数。搭一对小网络，算出左膝采样值，再检查整组动作的对数密度。',
 html:String.raw`
 <h3>同一批观测分给谁？</h3>
 <p>回到左脚即将落地的那一拍。<b>Actor</b> 要回答“下一组关节指令怎么选”，<b>Critic</b> 要回答“从这里继续走，平均还能得多少分”。前者产生动作，后者提供判断动作好坏的基准。执行策略时只需要前者。</p>
 <p>PPO 规定了怎么更新策略，网络可以自己设计。把 103 维身体观测和 710 维参考目标拼成一行，共 813 个数。每列减去训练中统计的均值，再除以加了小量的标准差，让角度、速度等不同量纲的数值范围接近，这一步叫<b>归一化</b>。</p>
 <p>这里用两张多层感知机（MLP）。一行数据从左到右依次经过各层，算出结果，叫做一次<b>前向计算</b>。输入与输出之间是隐藏层。箭头之间的数字表示这一层为每台机器人算出几个数。64 台机器人凑成一批，表中的 [64, 31] 就是 64 行、每行 31 项。</p>
 <table><thead><tr><th>分支</th><th>每层宽度</th><th>64 个环境的输出</th></tr></thead>
 <tbody><tr><td>Actor 均值</td><td>813 → 256 → 128 → 31</td><td>[64, 31]</td></tr>
 <tr><td>Actor 对数标准差</td><td>单独训练 31 个数</td><td>同一组数供 64 行共用</td></tr>
 <tr><td>Critic 价值</td><td>813 → 256 → 128 → 1</td><td>[64, 1] 压成 [64]</td></tr></tbody></table>
 <p>两张网络虽然都读这 813 列，但各有一套参数。Actor 输出 31 个关节的动作均值，另外学 31 个数来控制每个关节试探的幅度。Critic 每行只输出一个价值。到了玄盾的实现，Actor 会先把目标单独压缩，Critic 还能读到额外的仿真信息。</p>

 <h3>算一个神经元，再扩到整层</h3>
 <p>第一层有 256 个计算单元，叫做神经元。以第 j 个为例，它给每列输入分配一个乘数，叫<b>权重</b>。把乘积相加，再加一个独立的常数，叫<b>偏置</b>。两者都可以训练。最后用激活函数 tanh 把结果压到 −1 和 1 之间。</p>
 <p><span data-tex="z_j=b_j+\sum_{i=1}^{813}W_{ji}x_i,\qquad h_j=\tanh z_j"></span></p>
 <p>只保留两列试算。归一化膝角为 −0.5、目标特征为 0.8，权重分别取 −0.4、0.5，偏置 −0.1。前两项贡献 0.2 和 0.4，得到 z = 0.5，激活后 h ≈ 0.4621。若省去激活函数，连续两层线性变换能合并成一层。</p>
 <p>把 64 个环境按行堆叠，PyTorch 的权重按“输出数 × 输入数”存放。上标 ⊤ 表示转置，也就是交换行和列。权重原本是 256 行、813 列，转置后，每列装着一个神经元的 813 个权重。每行输入逐一与这些列配对相乘求和，最后加上对应偏置。</p>
 <p><span data-tex="H=\tanh(XW^\top+b),\quad [64,813][813,256]\to[64,256]"></span></p>
 <p>第一层有 813 × 256 + 256 = 208,384 个参数。第二层有 32,896 个，均值输出层有 3,999 个。再加 31 个对数标准差，整个 Actor 共 245,310 个可训练参数。并行环境从 64 增加到 256，参数量保持不变。</p>
 <h3>反向传播和更新参数分哪两步？</h3>
 <p>训练时我们把希望减小的量叫<b>损失 L</b>，例如估分误差的平方。固定其他参数，只把一个权重调大一点。用损失的改变量除以权重的改变量，让这个步子越来越小，比值趋近的数就叫<b>导数</b>。导数为负时，小幅增大这个权重通常能降低损失。把每个参数对应的导数排在一起，就得到<b>梯度</b>。</p>
 <p><b>第一步，求梯度。</b>从损失往回追，逐层算每个参数对损失的影响，这叫反向传播。此时权重还没动。假设后面各层已经算出，损失对刚才那个单元输出 h 的导数为 0.2。现在还要经过激活函数和加权和。这里的 ∂ 表示只看某一个变量变化时的导数。</p>
 <p>tanh 的导数为 <span data-tex="1-h_j^2"></span>，加权和对第 i 个权重的导数就是输入 <span data-tex="x_i"></span>。链式法则把三段相乘。</p>
 <p><span data-tex="\frac{\partial L}{\partial W_{ji}}=\frac{\partial L}{\partial h_j}(1-h_j^2)x_i"></span></p>
 <p>代入上面的膝角和激活值，0.2 × (1 − 0.4621²) × (−0.5) ≈ −0.0786。若输入太大，激活接近 ±1，这一段导数会接近 0。</p>
 <p><b>第二步，改参数。</b>优化器负责把梯度换成参数的改变量。最简单的梯度下降沿梯度的反方向走，学习率 η 控制步长。拿一个权重 w 来算。</p>
 <p><span data-tex="w_{\rm new}=w_{\rm old}-\eta\,\frac{\partial L}{\partial w}"></span></p>
 <p>取 η = 0.01，新的权重是 −0.4 − 0.01 × (−0.0786) ≈ <b>−0.39921</b>。权重增大了一点。下次即使送入同一帧，前向计算的结果也会变。学习率太大可能一步跨过最低点，所以要用更新后的参数再算一次，检查损失。</p>

 <h3>从均值到一次实际尝试</h3>
 <p>总在同一个姿态发出同一条命令，就很难知道膝盖再抬高一点会怎样。看页首的钟形曲线，它叫高斯分布，也叫正态分布。训练时，动作大多落在曲线中心，也就是均值 μ 附近。标准差 σ 越大，曲线越宽，尝试的动作越分散。这里每个关节各有一个可学习的 <span data-tex="\ell=\log\sigma"></span>。log 是自然对数，exp 是它的逆运算。把 ℓ 送进 exp 还原 σ，即使 ℓ 是负数，σ 也始终为正。下面从均值为 0、标准差为 1 的正态分布中抽一个随机数 ε。</p>
 <p><span data-tex="\epsilon\sim\mathcal N(0,1),\qquad a=\mu+\exp(\ell)\epsilon"></span></p>
 <p>在页首实验中，令 μ = 0.2，σ = 0.1。噪声取 1 时得到 0.3。沿用前面左膝零位为 0、每单位动作对应 π/4 rad 的换算，目标角就是 0.23562 rad。这里用一组便于手算的数，前面回放中左膝的实际输出仍是 0.809743。</p>
 <p>仅把 σ 加倍，动作仍以 0.2 为中心，但目标角的标准差从约 4.5° 增至 9°。若多轴同时大幅探索，很容易频繁触碰限幅。评估时可先固定使用均值，观察去掉采样噪声后步态是否仍然抖动。</p>

 <h3>31 个关节为什么只记一个 log_prob？</h3>
 <p>连续动作恰好等于 0.300000… 的概率为零，但落在 0.299 到 0.301 之间的概率可以计算。看曲线在这段区间下的面积。区间很窄时，面积约等于曲线高度乘宽度。这个高度就是<b>概率密度</b>，高斯曲线的高度按下式计算。</p>
 <p><span data-tex="p(a)=\frac{1}{\sqrt{2\pi}\sigma}\exp\!\left[-\frac{(a-\mu)^2}{2\sigma^2}\right]"></span></p>
 <p>将上式取自然对数，指数中的项直接落下来。0.3 离均值正好一个标准差，密度约为 2.4197，对数密度约为 0.88365。密度可以超过 1。上面宽度为 0.002 的小区间，概率约为 2.4197 × 0.002 = 0.00484，也就是 0.484%。</p>
 <p><span data-tex="\log p(a)=-\tfrac12((a-\mu)/\sigma)^2-\log\sigma-\tfrac12\log(2\pi)"></span></p>
 <p>这组策略假定<b>给定观测后</b>，各轴的探索噪声彼此独立。整组动作的联合密度是 31 项的乘积。取对数后乘法变加法，避免直接连乘极小数。</p>
 <p><span data-tex="\log\pi_\theta(a\mid o)=\sum_{j=1}^{31}\log p_j(a_j\mid o)"></span></p>
 <p>必须把关节轴的 31 项求和，保留环境和时间维。左右腿的均值都由同一组身体特征决定，所以噪声独立时，策略仍能学出交替迈步。</p>
 <aside>保存采样时的原始动作和对应的联合对数密度。若环境在动作送入 PD 前额外限幅，训练仍可把限幅视作环境的一部分。把被截平的数值代回原高斯，会算错被采动作的密度。若策略本身采用 tanh 变换，则变换后密度还涉及变量替换。</aside>

 <h3>给 Critic 一个单独的学习目标</h3>
 <p>第 4 课第一拍的估分是 1.0，优势是 +0.38416，所以训练目标是 1.38416。Critic 当前若报 1.0，偏差就是 −0.38416。为了让预测靠近目标，用平方损失，并在一批样本上取平均。这里乘 1/2 方便求导。B 表示一批有几行，φ 是 Critic 的所有参数，∇ 表示对这些参数一起求梯度。</p>
 <p><span data-tex="L_V=\frac1{2B}\sum_{i=1}^B(V_\phi(x_i)-y_i)^2"></span></p>
 <p><span data-tex="\nabla_\phi L_V=\frac1B\sum_i(V_\phi(x_i)-y_i)\nabla_\phi V_\phi(x_i)"></span></p>
 <p>如果只训练最后一层的偏置 b，它每增加 1，预测也增加 1。因此这条样本对 b 的梯度是 −0.38416。学习率取 0.1，用梯度下降更新后，b 增加 0.038416，预测从 1.0 变成 <b>1.038416</b>，朝着目标靠近了。</p>
 <p>把 y 固定这一点很重要。若每次都用当前预测加上固定优势去构造目标，并让两边一起求导，误差就成了 V − (V + Â) = −Â，跟 V 无关。Critic 收到的梯度是 0。</p>

 <h3>用 PyTorch 检查前向计算</h3>
 <p>下面的代码可在装有 PyTorch 的 CPU 环境独立运行。<code>torch.no_grad()</code> 让 PyTorch 只记录结果，省去沿途的求导信息。我们先保存采样记录，第 6 课更新时再做一次允许求导的前向计算。随机张量代替一批归一化输入，用来检查形状和概率。网络从随机权重开始，不能用来驱动机器人。</p>
 <pre data-lang="Python"><code>import math
import torch
from torch import nn
from torch.distributions import Independent, Normal

torch.manual_seed(7)

def mlp(n_out):
    return nn.Sequential(
        nn.Linear(813, 256), nn.Tanh(),
        nn.Linear(256, 128), nn.Tanh(),
        nn.Linear(128, n_out)
    )

actor, critic = mlp(31), mlp(1)
log_std = nn.Parameter(torch.full((31,), math.log(0.1)))
x = torch.randn(64, 813)

with torch.no_grad():
    mean = actor(x)
    normal = Normal(mean, log_std.exp())
    policy = Independent(normal, 1)
    action = policy.sample()
    old_logp = policy.log_prob(action)
    old_v = critic(x).squeeze(-1)
    assert action.shape == (64, 31)
    assert old_logp.shape == old_v.shape == (64,)
    assert torch.allclose(old_logp, normal.log_prob(action).sum(-1))

print(sum(p.numel() for p in actor.parameters()) + log_std.numel())
print(Normal(0.2, 0.1).log_prob(torch.tensor(0.3)).item())</code></pre>
 <p>应看到 245310 和约 0.88365。<code>Independent(normal, 1)</code> 把最后一维当作一个联合事件，因此无需再求和。<code>squeeze(-1)</code> 只去掉价值输出最后的 1，单环境时也保留批次维。</p>
 <details><summary>把这两张网放进并行采样器，哪些量要保存？</summary>
 <p>以 64 个环境连续走 32 拍为例。输入形状为 [32, 64, 813]，动作 [32, 64, 31]，旧对数密度、旧价值、奖励、终止和边界标记各为 [32, 64]。还要能拿到截断前和采样末尾的下一状态价值。算完优势再摊成 2,048 行。</p>
 <p>训练时必须把独立定义的 <code>log_std</code> 一并交给优化器，例如 <code>torch.optim.Adam([*actor.parameters(), log_std], lr=5e-6)</code>。遗漏它时，策略均值还会改变，探索标准差却始终不变。保存权重也要带上这个参数。</p></details>
 <p>继续阅读 <a href="https://docs.pytorch.org/docs/stable/distributions.html#independent">PyTorch 的 Independent 分布</a> 和 <a href="https://arxiv.org/pdf/1707.06347#page=5">PPO 论文第 5 节</a>。下一课将固定采样动作，用新旧两次的对数密度求更新方向。</p>`,
 question:'32 拍、64 个环境、31 个关节。用普通 Normal 计算得到 [32, 64, 31] 的逐轴 log_prob。算整组动作的密度比之前应做什么？',
 options:['沿 31 个关节求平均','沿时间轴相加得到整段分数','沿关节轴求和，保留 [32, 64]'],correct:2,
 why:'给定观测后，独立各轴的联合密度为各密度之积。取对数后按关节求和，每次决策对应一个联合对数密度。'
},
{
 title:'策略梯度与裁剪',
 summary:'同一个左膝动作，哪次值得多试，哪次应该少试？用三拍记录中的最后一拍，算出 Actor 的两个参数和 Critic 的一个权重各改了多少。',
 html:String.raw`
 <h3>没有仿真器的导数，怎么改策略？</h3>
 <p>让左膝试一次 0.3。仿真器能告诉我们脚落在哪里、任务得了几分，却未必能给出“均值多改 0.001 会多得几分”的导数。现在保持刚才的动作不动，把策略改一点。<b>同样的观测下，抽到 0.3 附近动作的机会变大了还是变小了？</b>这个变化能直接从高斯密度算出来。</p>
 <p>回到<a href="#sm-actor">上一课的高斯曲线</a>。标准差固定在 0.1，均值从 0.2 往 0.3 移，橙线处的密度就升高。若这次尝试比预期好，我们希望它附近的动作以后更常见。若比预期差，就往反方向改。优势的正负决定方向，大小决定这条样本的分量。</p>
 <details><summary>从整段动作的概率推到策略梯度</summary>
 <p>设 τ 是从初态开始，交替记录状态和动作得到的轨迹。初态按分布 d₀ 抽取，动作由策略给出，下一状态由环境转移规律 P 给出。为简化记号，把观测看成状态的函数。∏ 把各步的因子相乘，像算两次独立抛硬币都朝上的概率那样，但每一步都要用当时的状态。</p>
 <p><span data-tex="p_\theta(\tau)=d_0(s_0)\prod_{t=0}^{T-1}\pi_\theta(a_t\mid o_t)P(s_{t+1}\mid s_t,a_t)"></span></p>
 <p>求一条固定轨迹的对数密度时，乘积变成求和。只要环境和初始分布没有与策略共享可训练参数，求导后就只剩选动作的项。确定性模拟器也可以按条件转移来理解这一步。</p>
 <p><span data-tex="\nabla_\theta\log p_\theta(\tau)=\sum_t\nabla_\theta\log\pi_\theta(a_t\mid o_t)"></span></p>
 <p>对所有可能的轨迹，分别把回报乘以相应的密度，再累加起来。连续情形下，这个加权和写成积分 ∫。固定轨迹上的奖励没有直接依赖 θ，变化的是采到这条轨迹的密度。用对数求导恒等式 <span data-tex="\nabla p=p\nabla\log p"></span>，就能把导数重新写成可用样本平均估计的期望。</p>
 <p><span data-tex="\begin{aligned}\nabla_\theta J&amp;=\int G_0(\tau)\nabla_\theta p_\theta(\tau)\,d\tau\\&amp;=\mathbb E_{\tau\sim p_\theta}\!\left[G_0\sum_t\nabla_\theta\log\pi_\theta(a_t\mid o_t)\right]\end{aligned}"></span></p>
 <p>仿真器只需给出采样结果。反向传播从已选动作的对数密度回到 Actor，不需要穿过足底接触求导。</p></details>

 <h3>把整段总分换成每一步的优势</h3>
 <p>如果机器人先站稳了 10 秒，最后一拍才绊倒，不能把前 10 秒已经拿到的分也记给最后一拍。所以第 t 拍只看从这里开始的回报 Gₜ，再减去动作发出前的估分 Vₜ，看看这次尝试好过预期多少。实际训练时，可以用第 4 课算的 GAE 估计这个差值。</p>
 <details><summary>丢掉过去的奖励、减去估分，为什么不会改变期望梯度？</summary>
 <p>固定过去和当前观测，对这一步所有可能动作取平均，下面的结果恰好等于零。</p>
 <p><span data-tex="\begin{aligned}\mathbb E_{a\sim\pi_\theta}[\nabla_\theta\log\pi_\theta(a\mid o)]&amp;=\int\nabla_\theta\pi_\theta(a\mid o)\,da\\&amp;=\nabla_\theta 1=0\end{aligned}"></span></p>
 <p>把任何在抽取本次动作前就已确定的数乘到这个零上，结果仍为零。于是可以去掉过去的奖励，也能减去当时的价值基线。基线在策略求导中视为常量。</p>
 <p><span data-tex="\nabla_\theta J=\mathbb E\!\left[\sum_t\gamma^t\nabla_\theta\log\pi_\theta(a_t\mid o_t)\big(G_t-V_t\big)\right]"></span></p>
 <p>式中的 γᵗ 来自把起点回报分为过去奖励和从 t 开始的 <span data-tex="\gamma^tG_t"></span>。工程中常把采到的决策等权平均，用 GAE 估计每一步的优势。下面的 PPO 优化的是这种按批次平均的替代目标，与上式的起点折扣权重有区别。</p></details>
 <details><summary>为什么减去价值后，梯度有时反而更稳定？</summary>
 <p>同一个状态下，两种动作的回报若分别是 101 和 99，只看总分，两次都给出很大的正权重。减去 100 后，两个权重变成 +1 和 −1，更容易辨别哪种尝试优于平常。基线与当前动作无关时不改变上式期望，估计很差的基线也可能使波动增大。基于不准确价值做多步自举还会引入偏差。</p></details>

 <h3>手算一个高斯策略的更新</h3>
 <p>把已执行的动作 a 当成常数。为了知道如何调节下一次的分布，先求对数密度对均值 μ 和对数标准差 ℓ 的偏导数。每次只改其中一个，另一个保持不变。</p>
 <p><span data-tex="\frac{\partial\log p(a)}{\partial\mu}=\frac{a-\mu}{\sigma^2},\qquad \frac{\partial\log p(a)}{\partial\ell}=\frac{(a-\mu)^2}{\sigma^2}-1"></span></p>
 <p>代入 a = 0.3、μ = 0.2、σ = 0.1，两项分别为 10 和 0。若优势是 +0.4，这个样本给均值的上升方向为 +4。直接对均值做一步梯度上升，学习率取 0.005，μ 就从 0.20 变到 0.22。若优势为 −0.4，则变到 0.18。</p>
 <p>这次动作刚好离均值一个标准差，所以它对 ℓ 的直接贡献为零。换成离均值两个标准差的高分动作，ℓ 的导数是 4 − 1 = 3，策略有增大探索范围的倾向。真实网络还要把这些导数沿各层传回权重，多个样本会共同决定结果。</p>

 <h3>同一批数据为什么要存旧密度？</h3>
 <p>如果每走一步就丢掉采样，仿真成本很高。PPO 让旧策略先采一批数据，再用同一批做几轮小更新。第一轮改完参数，当前策略与采样时的策略已有差别。用当前策略给原动作的密度除以采样时的密度，就知道它在这个观测下变得多常见。这个比值记作 ρ。ρ = 1.2 表示密度升高了 20%，与关节角放大 20% 是两回事。</p>
 <details><summary>为什么乘上这个比值？</summary>
 <p>对于同一个观测，假设每个动作对应一个分数 f(a)。求新策略的平均分时，把新密度乘除同一个旧密度，消去后原式不变。</p>
 <p><span data-tex="\int\pi_\theta(a\mid o) f(a)\,da=\int\pi_{\rm old}(a\mid o)\frac{\pi_\theta(a\mid o)}{\pi_{\rm old}(a\mid o)} f(a)\,da"></span></p>
 <p>这是重要性采样。旧策略需要覆盖新策略可能取到的动作。把 f 换成旧策略下的优势估计，就能用同一批动作来比较。这里调整的是给定观测时的动作分布，状态仍来自旧策略，因此只是局部近似。</p></details>
 <p>上一课存下了整组动作的旧对数密度。把新旧对数密度相减，再取指数，就得到密度比。</p>
 <p><span data-tex="\rho_t=\exp\!\left(\log\pi_\theta(a_t\mid o_t)-\log\pi_{\rm old}(a_t\mid o_t)\right)"></span></p>
 <p>更新前两者相同，ρ = 1。均值从 0.20 变到 0.22 后，仍然评估原动作 0.30。旧对数密度约为 0.88365，新值约为 1.06365，所以 ρ = exp(0.18) ≈ 1.1972。求导时 <span data-tex="\nabla\rho_t=\rho_t\nabla\log\pi_\theta"></span>，所以在旧参数处，最大化 ρÂ 的梯度与前面的对数密度加权梯度一致。</p>
 <aside>每轮更新都用保存的同一个动作、同一个旧对数密度。若每次都用新网络重算分母，ρ 的数值会一直是 1。若分母还保留梯度，两边的导数甚至会抵消。</aside>

 <h3>裁剪哪一边，取决于优势的符号</h3>
 <p>一直提高高分样本的密度，可能使策略在短短几轮里远离采样时的行为。PPO-Clip 对每个样本同时计算原目标和裁剪后的目标，保留较小者，再最大化批次平均。这里取 ε = 0.2。clip 做的事是把小于 0.8 的数改成 0.8，把大于 1.2 的数改成 1.2，中间的数保持原样。</p>
 <p><span data-tex="L_t=\min\big(\rho_t\hat A_t,\operatorname{clip}(\rho_t,1-\varepsilon,1+\varepsilon)\hat A_t\big)"></span></p>
 <p>Lₜ 是希望增大的分数，等会儿写损失时要加负号。先拿正优势 +0.4 和 ρ = 1.3 试算。原分数为 0.52，裁剪后为 0.48，取较小的 0.48。换成 −0.4，两个数变成 −0.52 和 −0.48，反而留下了原分数 −0.52。把负数从最小值里提出时，里面的比较方向会翻转。</p>
 <p><span data-tex="L_t=\begin{cases}\hat A_t\min(\rho_t,1+\varepsilon),&amp;\hat A_t\ge0\\\hat A_t\max(\rho_t,1-\varepsilon),&amp;\hat A_t&lt;0\end{cases}"></span></p>
 <table><thead><tr><th>优势</th><th>密度比</th><th>ρÂ</th><th>取小后</th><th>继续改变 ρ</th></tr></thead>
 <tbody><tr><td>+0.4</td><td>1.3</td><td>0.52</td><td>0.48</td><td>再升无收益</td></tr>
 <tr><td>+0.4</td><td>0.7</td><td>0.28</td><td>0.28</td><td>仍鼓励升高</td></tr>
 <tr><td>−0.4</td><td>0.7</td><td>−0.28</td><td>−0.32</td><td>再降无收益</td></tr>
 <tr><td>−0.4</td><td>1.3</td><td>−0.52</td><td>−0.52</td><td>仍鼓励降低</td></tr></tbody></table>
 <p>在页首实验中把 ρ 调到 1.3，交换优势的正负号。正优势样本在平台上，负优势样本仍有斜率。PPO 没有把关节命令或密度比强行锁在 [0.8, 1.2]。其他样本、共享参数和优化器动量仍可能继续推动这个比值。</p>

 <h3>一次落地，三个参数怎么改？</h3>
 <p>取<a href="#sm-rl">第 4 课三拍表</a>的最后一行。预估 0.6，落地拿到 1.0 分，回合结束。于是 <b>Â = 1.0 − 0.6 = 0.4</b>，价值目标 <b>y = 1.0</b>。假设这次左膝抽到了 0.40，离均值 0.20 正好两个标准差，这回探索幅度也会变。</p>
 <p>先把两张网络各自的隐藏层固定，假设两边都输出 h = 0.5。去掉偏置，只留下三个要改的数。Actor 用权重 w = 0.4 算均值 μ = wh = 0.2，用 ℓ = log(0.1) 控制探索。Critic 用权重 u = 1.2 算价值 V = uh = 0.6。</p>
 <p><b>先算 Actor。</b>第一次用这条记录，ρ = 1，处在裁剪区间里。暂时不加探索奖励，也不缩放优势，最小化的损失就是 −ρÂ。分母固定，只有分子依赖当前参数。所以即使比值现在等于 1，它的导数也可以不为零。</p>
 <p><span data-tex="\begin{aligned}\frac{\partial L_{\pi}}{\partial w}&amp;=-\rho\hat A\,\frac{a-\mu}{\sigma^2}\,h\\\frac{\partial L_{\pi}}{\partial\ell}&amp;=-\rho\hat A\!\left[\frac{(a-\mu)^2}{\sigma^2}-1\right]\end{aligned}"></span></p>
 <p>均值的梯度是 −1 × 0.4 × 0.2 / 0.01 = −8。均值由 w 乘 h 算出，所以 w 的梯度还要乘一次 0.5，得到 −4。ℓ 的梯度是 −0.4 × (4 − 1) = −1.2。两项都为负，梯度下降时两个参数都增大。</p>
 <p><b>再算 Critic。</b>它要把估分从 0.6 往 1.0 拉。损失是 ½ × (0.6 − 1)² = 0.08。对 u 求导，同样要乘一次输入 h。</p>
 <p><span data-tex="\frac{\partial L_V}{\partial u}=(uh-y)h=(0.6-1)\times0.5=-0.2"></span></p>
 <p>用上一课的“旧值减学习率乘梯度”更新。给 Actor 的学习率是 0.005，给 Critic 的是 0.1。下表中的梯度都对应要减小的损失。</p>
 <table><thead><tr><th>参数</th><th>原值</th><th>梯度</th><th>新值</th></tr></thead>
 <tbody><tr><td>均值权重 w</td><td>0.4</td><td>−4</td><td>0.42</td></tr>
 <tr><td>对数标准差 ℓ</td><td>−2.302585</td><td>−1.2</td><td>−2.296585</td></tr>
 <tr><td>价值权重 u</td><td>1.2</td><td>−0.2</td><td>1.22</td></tr></tbody></table>
 <div data-weight-lab="ppo"></div>
 <p>再送入同一帧，均值变成 <b>0.21</b>，标准差变成 <b>0.10060</b>，估分变成 <b>0.61</b>。历史记录里的动作 0.40、优势 0.4 和目标 1.0 全都没改。下次遇到类似姿态，机器人会从更新后的分布里重新抽动作。</p>
 <details><summary>用 PyTorch 对照表中的三个梯度和新参数</summary>
 <p>这段代码可以单独运行。<code>zero_grad</code> 清掉上次的梯度，<code>backward</code> 反向传播，把结果写到各参数的 <code>.grad</code>，<code>step</code> 才真正修改参数。这里用不带动量的随机梯度下降（SGD），便于手算。</p>
 <pre data-lang="Python"><code>import math
import torch
from torch.distributions import Normal

w = torch.tensor(0.4, requires_grad=True)
ell = torch.tensor(math.log(0.1), requires_grad=True)
u = torch.tensor(1.2, requires_grad=True)
actor_opt = torch.optim.SGD([w, ell], lr=0.005)
critic_opt = torch.optim.SGD([u], lr=0.1)

h, a = 0.5, torch.tensor(0.4)
old_logp = Normal(0.2, 0.1).log_prob(a)
dist = Normal(w * h, ell.exp())
rho = (dist.log_prob(a) - old_logp).exp()
actor_loss = -torch.minimum(rho * 0.4, rho.clamp(0.8, 1.2) * 0.4)
critic_loss = 0.5 * (u * h - 1.0).square()

actor_opt.zero_grad(set_to_none=True)
critic_opt.zero_grad(set_to_none=True)
actor_loss.backward()
assert u.grad is None
critic_loss.backward()
for p in (w, ell, u):
    print(f"{p.item():.6f}, grad={p.grad.item():.6f}")
actor_opt.step()
critic_opt.step()
for p in (w, ell, u):
    print(f"{p.item():.6f}")</code></pre>
 <p><code>requires_grad=True</code> 表示要对这个数求导。只对策略损失反传后，u 还没有梯度，所以断言通过。尽管算优势时用到了 Critic 的旧估值，采样结束后我们把优势作为固定数据交给 Actor。若放开隐藏层，梯度还会沿着各自的 h 传到前面每层，重复上一课神经元的计算。</p></details>

 <h3>用三轮更新看见平台</h3>
 <p>回到动作 0.30 的例子。这次固定标准差，只让单轴均值参加优化。仍用不带动量的 SGD，损失取裁剪目标的负数。每行输出的是该轮更新前的均值、密度比和损失对均值的导数。</p>
 <pre data-lang="Python"><code>import torch
from torch.distributions import Normal

a = torch.tensor(0.3)
old_logp = Normal(0.2, 0.1).log_prob(a)
for adv in (0.4, -0.4):
    mu = torch.tensor(0.2, requires_grad=True)
    opt = torch.optim.SGD([mu], lr=0.005)
    for _ in range(3):
        logp = Normal(mu, 0.1).log_prob(a)
        ratio = (logp - old_logp).exp()
        loss = -torch.minimum(ratio * adv,
                              ratio.clamp(0.8, 1.2) * adv)
        opt.zero_grad()
        loss.backward()
        print(f"{mu.item():.5f} {ratio.item():.5f} {mu.grad.item():.5f}")
        opt.step()</code></pre>
 <p>正优势的三次密度比约为 1、1.1972、1.3701，负优势约为 1、0.8025、0.6252。两组都在第三次计算时进入平台，梯度为零。把裁剪宽度改成 0.1，两组都在第二次计算时进入平台。</p>

 <h3>把采样、估值和优化接成一轮</h3>
 <ol>
 <li>固定旧策略和输入归一化统计，64 个环境各采 32 拍。保存每一拍的输入、动作、旧联合对数密度、旧价值、奖励和边界信息。</li>
 <li>沿时间倒推 GAE。先用原始优势构造 Critic 目标。训练 Actor 时，可选择把一批优势减去平均值，再除以标准差加小量，这叫优势标准化。单样本手算时别做这一步，单个数减去自己的平均值就成了零。目标、优势、旧对数密度都当作固定数据。PyTorch 会记录张量之间的运算关系，称为计算图。用 <code>detach()</code> 取出当前数值，就能让反向传播在这里停下。</li>
 <li>把 2,048 条记录打乱，切成每批 256 条，共 8 批。每轮重新打乱，若重复 4 轮，每个优化器共执行 32 次更新。然后用更新后的策略去走下一段，新记录里的动作和对数密度就成了下一批训练用的旧数据。</li>
 </ol>
 <p>上面用两个优化器分别更新网络。也可以把所有参数交给同一个优化器，用下面的总损失反传一次。H 叫熵，用来衡量探索的分散程度。对这里的高斯策略，标准差越大，熵越大。cᵥ 和 c_H 分别调节价值误差和探索奖励在总损失中的分量。</p>
 <p><span data-tex="L_{\rm train}=-\operatorname{mean}(L_t)+c_v L_V-c_H H"></span></p>
 <ul>
 <li><b>均值网络的权重和偏置</b>只收到策略项的梯度。这种高斯分布的熵与均值无关。</li>
 <li><b>31 个对数标准差</b>同时收到策略项和熵项的梯度。如果只裁平了策略项，熵项仍然能改变探索幅度。</li>
 <li><b>Critic 的权重和偏置</b>只收到价值损失的梯度。这里两张网没有共用参数。若把前几层改成共用，那几层就会收到两边的梯度之和。</li>
 </ul>
 <h3>检查 Adam 到底改了哪几个数</h3>
 <p>把训练换成 <a href="read.html?course=book-math#optimizers">Adam 优化器</a>。反向传播得到的梯度仍然相同，区别是 Adam 为每个参数记录梯度和梯度平方的移动平均，用前者估计方向、后者调节步长。</p>
 <p>先看第一次更新。若初始记录全为零，不加权重衰减，偏差修正后的两个平均值分别等于这一步的梯度 g 和 g²。开平方后得到 |g|。于是第一次实际改变量可写成</p>
 <p><span data-tex="\Delta w=-\eta\,\frac{g}{|g|+\epsilon_{\rm Adam}}"></span></p>
 <p>分母里的小量用来避免除以零。取默认值 10⁻⁸，若梯度是 −4，学习率取 0.005，Adam 第一步约增加 0.005，前面 SGD 却增加了 0.020。从第二步起，Adam 还要参考之前的梯度，不能继续套用这个首步公式。</p>
 <details><summary>接上第 5 课的网络，检查 64 行数据上的真实更新</summary>
 <p>把这段代码追加到<a href="#sm-actor">第 5 课</a>定义 <code>actor</code>、<code>critic</code> 和 <code>log_std</code> 的 Python 示例后。为了在 CPU 上独立核对梯度，另设一个只走一拍就终止的简单任务，让左膝原始动作靠近 0.3。奖励是误差平方取负，越接近 0 分越好。此时只有一次奖励，Critic 目标就等于奖励。多步任务再换回 GAE 目标。</p>
 <p>两轮都只用这 64 行保存的数据。这里给价值项的系数是 0.5，给熵项的是 0.001。下面挑三个参数打印。索引 3 对应左膝，<code>actor[-1].bias[3]</code> 是最后一层给左膝均值加的偏置。每行依次打印名称、旧值、梯度和新值。</p>
 <pre data-lang="Python"><code>reward = -(action[:, 3] - 0.3).square()
target = reward.detach()
adv = (target - old_v).detach()
adv = (adv - adv.mean()) / (adv.std(unbiased=False) + 1e-8)
params = [*actor.parameters(), *critic.parameters(), log_std]
opt = torch.optim.Adam(params, lr=5e-6)
watch = [("knee_bias", actor[-1].bias, 3),
         ("log_std", log_std, 3),
         ("value_bias", critic[-1].bias, 0)]

for epoch in range(2):
    dist = Independent(Normal(actor(x), log_std.exp()), 1)
    ratio = (dist.log_prob(action) - old_logp).exp()
    if epoch == 0:
        assert torch.allclose(ratio, torch.ones_like(ratio))
    obj = torch.minimum(ratio * adv, ratio.clamp(0.8, 1.2) * adv)
    value = critic(x).squeeze(-1)
    assert value.shape == target.shape == obj.shape
    v_loss = 0.5 * (value - target).square().mean()
    loss = -obj.mean() + 0.5 * v_loss - 0.001 * dist.entropy().mean()
    opt.zero_grad()
    loss.backward()
    before = [p[i].item() for _, p, i in watch]
    opt.step()
    if epoch == 0:
        for old, (name, p, i) in zip(before, watch):
            print(name, old, p.grad[i].item(), p[i].item())
    print(epoch, ratio.min().item(), ratio.mean().item(),
          ratio.max().item(), v_loss.item())</code></pre>
 <p>在 PyTorch 2.5.1 CPU 上，按第 5 课的种子试算，第一次更新得到下表。换版本后随机数可能有差异。</p>
 <table><thead><tr><th>参数</th><th>旧值</th><th>梯度</th><th>新值</th></tr></thead>
 <tbody><tr><td>左膝均值偏置</td><td>0.033695</td><td>−1.6770</td><td>0.033700</td></tr>
 <tr><td>左膝对数标准差</td><td>−2.302585</td><td>0.1926</td><td>−2.302590</td></tr>
 <tr><td>估分偏置</td><td>−0.024541</td><td>0.0446</td><td>−0.024546</td></tr></tbody></table>
 <p>三项梯度中最大和最小的绝对值相差约 38 倍，Adam 第一步的改变量绝对值却都接近学习率 0.000005。最后两行日志中的密度比是在各轮更新前算的。第一轮全为 1。第二轮仍然用原来的动作和旧密度，最小、平均、最大比值约为 0.699、1.010、1.315。平均值很接近 1，仍然有样本越过了裁剪区间。</p>
 <p>把价值输出留成 [64, 1] 再减 [64]，会广播成 [64, 64]，让每个环境都去拟合别人的目标，代码里的形状断言可以拦住这个错误。</p></details>
 <p>诊断训练时，先看更新前的比值是否接近 1，再看更新后超出裁剪区间的样本比例、策略变化量和分动作的跟踪误差。KL 散度衡量同一观测下新旧动作分布相差多远。若它和超界比例同时快速增大，先检查动作、归一化和旧密度是否对齐，再尝试减小学习率或每批重复轮数。单看超界比例，不能判断有多少样本已经进入平台。</p>
 <p>下一课把奖励中的一部分交给 AMP 判别器。得到新的逐步奖励后，仍可以沿用这里的 GAE 和 PPO 更新。再往后，SuperMimic 会让梯度沿预测出来的运动轨迹传回 Actor。</p>
 <p>原文可对照 <a href="https://proceedings.neurips.cc/paper/1999/hash/464d828b85b0bed98e80ade0a5c43b0f-Abstract.html">策略梯度定理</a>、<a href="https://spinningup.openai.com/en/latest/spinningup/rl_intro3.html">从轨迹概率推到基线</a>、<a href="https://arxiv.org/pdf/1707.06347#page=3">PPO 式 7 与图 1</a> 和 <a href="https://arxiv.org/pdf/1707.06347#page=5">算法 1</a>。</p>`,
 question:'优势为 −0.4，新旧密度比为 1.3，ε = 0.2。只看这个样本的 PPO 裁剪目标，下一步倾向于怎样改变密度比？',
 options:['降低。目标取 −0.52，仍有斜率','保持不变。只要超出 1.2 就进入平台','继续提高。新策略更常选它，说明它更好'],correct:0,
 why:'负优势表示这次尝试比预期差。取 min(−0.52, −0.48) = −0.52。降低密度比可以增大目标，降到 0.8 以下才进入这一侧的平台。'
}
];
