// These lessons use a small, independent PPO baseline to teach probability gradients.
// Motion dimensions match the previous lesson. The example returns and weights are synthetic.
export const foundations=[
{
 title:'回报、价值与 GAE',
 summary:'左膝刚才偏离了目标，三拍后却稳稳落地。这一拍的动作该多试几次，还是少试几次？用三行数据算出答案。',
 html:String.raw`
 <h3>参考动作给了角度，为什么还要学控制？</h3>
 <p>暂停在前行动作的第 95 帧。左膝现在是 0.615794 rad，下一帧参考角是 0.659581 rad。我们知道想去哪里，却没有一条标签告诉我们，双脚正受这样的力时，31 个电机分别该收到什么指令。</p>
 <p>把完全相同的参考动作交给两个仿真环境，让第二个环境的支撑脚稍微打滑。即使两边都精确追上了膝角，第二个机器人也可能需要提前迈步才能站稳。<b>强化学习（RL）让策略在环境中试动作，依据后续结果调整下一次的选择。</b>下面先用 PPO 做一组对照实验。奖励、网络宽度和采样数据都为教学而设。后面读 SuperMimic 源码时，再看它怎样利用动力学预测来改策略。</p>
 <ol>
 <li>在时刻 t，环境有一个状态 <span data-tex="s_t"></span>。把身体、地面参数、参考动作的进度、控制器记忆等影响未来的量装进去。给定它和动作，若预测下一步不再需要更早的历史，就满足马尔可夫性。</li>
 <li>策略只能看到观测 <span data-tex="o_t"></span>。这里把上一课的 103 维身体观测和 710 维目标拼在一起。看不到的摩擦系数仍会影响结果，这就是部分可观测。可尝试叠加几拍历史来推断脚是否在滑。</li>
 <li>策略 <span data-tex="\pi_\theta(a_t\mid o_t)"></span> 是一条由参数 θ 决定的选动作规则。训练时从它给出的分布里抽取一组 31 维动作。动作经过缩放和 PD 控制，仿真推进 20 ms。</li>
 <li>环境返回新状态和这次动作的奖励 <span data-tex="r_{t+1}"></span>。连续记录这些转移就得到一段轨迹。任务结束后重置，再进行下一回合。</li>
 </ol>
 <aside>“一步”在这里指一次策略决策。一个控制周期内的 8 个物理子步只收到一组目标角。用每拍折扣计算时，别把这组奖励重复算 8 次。</aside>

 <h3>用未来三拍评价现在的动作</h3>
 <p>假设一次短任务只剩三拍，三次奖励依次是 0.5、0.2、1.0。最后一次落地后任务结束。只看第一拍，就会错过最后落地的好处。每多等一拍，就给那一拍的奖励多乘一次折扣 γ，得到从当前开始的<b>回报</b>。</p>
 <p><span data-tex="G_t=\sum_{k=0}^{T-t-1}\gamma^k r_{t+k+1}"></span></p>
 <p>把第一项提出，余项都含一个 γ，括号里的和正好是下一拍的回报。由此得到递推式。</p>
 <p><span data-tex="G_t=r_{t+1}+\gamma G_{t+1},\qquad G_T=0"></span></p>
 <p>取 γ = 0.9，从末尾往回算，<span data-tex="G_2=1"></span>，<span data-tex="G_1=0.2+0.9=1.1"></span>，<span data-tex="G_0=0.5+0.9\times1.1=1.49"></span>。另一种动作若立刻得到 0.9 分却随即跌倒终止，这一回合只得 0.9。训练的目标是在不同初态和采样动作下，最大化平均回报 <span data-tex="J(\theta)=\mathbb E_{\pi_\theta}[G_0]"></span>。</p>
 <details><summary>控制频率翻倍，折扣也要改吗？</summary>
 <p>50 Hz 下，1 秒后奖励的权重是 <span data-tex="\gamma^{50}"></span>。γ = 0.9 时只剩约 0.005，γ = 0.99 时还剩约 0.605。若改成 100 Hz 并要求同一秒后的权重不变，要有 <span data-tex="\gamma_{100}^{100}=\gamma_{50}^{50}"></span>，因此新折扣取原来的平方根。若每拍奖励近似连续时间收益的积分，还要随步长调整每拍的量级。一次性的跌倒代价要分开处理。</p></details>

 <h3>价值是行动之前的预期</h3>
 <p>假如刚才的 1.49 分来自一次特别顺利的试验，能否据此断言第一个动作很好？从同一个状态多跑几次，先看看原来的策略通常能拿几分。</p>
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
 <p>实践中，用 Critic 网络的预测 <span data-tex="V_t"></span> 近似价值，再用一次仿真结果替代上面的平均值。减去当前预测，得到<b>时序差分残差（TD）</b>。</p>
 <p><span data-tex="\delta_t=r_{t+1}+\gamma V_{t+1}-V_t"></span></p>
 <p>如果价值预测准确，固定当前状态和动作后，δ 的期望就是优势。单次的 δ 仍会受落脚、碰撞等偶然结果影响。Critic 还没学准时，就连平均值也可能偏。</p>

 <h3>从一步 TD 推到多步 GAE</h3>
 <p>用下一拍的预测估计后续收益叫做自举。若对下一拍的估计没把握，可以多看一拍。把两项残差按折扣相加，中间的价值估计恰好抵消。</p>
 <p><span data-tex="\begin{aligned}\delta_t+\gamma\delta_{t+1}&amp;=r_{t+1}+\gamma V_{t+1}-V_t\\&amp;\quad+\gamma r_{t+2}+\gamma^2 V_{t+2}-\gamma V_{t+1}\\&amp;=r_{t+1}+\gamma r_{t+2}+\gamma^2 V_{t+2}-V_t\end{aligned}"></span></p>
 <p>一直展开到 n 步，只有起点和终点的价值留下来。实际奖励看得越多，越少依赖中间预测，但也带进了更多未来随机性。</p>
 <p><span data-tex="\hat A_t^{(n)}=\sum_{k=0}^{n-1}\gamma^k\delta_{t+k}"></span></p>
 <p>广义优势估计（GAE）把不同长度的估计加权平均。只剩三步时，将权重分给一步、两步、三步，依次取 <span data-tex="1-\lambda"></span>、<span data-tex="(1-\lambda)\lambda"></span> 和剩下的 <span data-tex="\lambda^2"></span>。总和是 1。</p>
 <p><span data-tex="\hat A_0=(1-\lambda)\hat A_0^{(1)}+(1-\lambda)\lambda\hat A_0^{(2)}+\lambda^2\hat A_0^{(3)}"></span></p>
 <p>三项都有 δ₀，系数和为 1。后两项有 γδ₁，权重之和为 λ。仅最后一项有 γ²δ₂，权重为 λ²。于是可以从后向前用一行公式计算任意长度的连续轨迹。</p>
 <p><span data-tex="\hat A_t=\delta_t+\gamma\lambda\hat A_{t+1}"></span></p>
 <p>γ 决定训练目标有多看重未来，λ 决定估计优势时纳入多少后续残差。λ = 0 时只用一步 TD。λ = 1 且走到真正终点时，优势就是实际回报减去起点估值。</p>

 <h3>第二拍的 TD 为负，优势却为正</h3>
 <p>让 Critic 报出 1.0、0.8、0.6，终点价值设为 0。取 γ = 0.9、λ = 0.8，每向前传一拍就乘 0.72。看表时，先沿着时间读奖励，再从最后一行往上读优势。</p>
 <table><thead><tr><th>决策 t</th><th>奖励</th><th>价值 V</th><th>残差 δ</th><th>优势 Â</th></tr></thead>
 <tbody><tr><td>0</td><td>0.5</td><td>1.0</td><td>0.22</td><td>0.38416</td></tr>
 <tr><td>1</td><td>0.2</td><td>0.8</td><td>−0.06</td><td>0.228</td></tr>
 <tr><td>2</td><td>1.0</td><td>0.6</td><td>0.4</td><td>0.4</td></tr></tbody></table>
 <p>第二拍的即时结果加上后续估值只有 0.2 + 0.9 × 0.6 = 0.74，比原估值 0.8 少 0.06。等到落脚成功，最后一拍又超出预期 0.4。往回传后，−0.06 + 0.72 × 0.4 = <b>+0.228</b>。把页首实验里的 λ 调到 0，观察这一项的符号。</p>
 <p>Actor 使用优势调整动作分布。给 Critic 的学习目标可以取旧价值加上未经标准化的优势 <span data-tex="y_t=V_t^{\rm old}+\hat A_t"></span>。第一拍目标是 1.38416，和完整回报 1.49 的差距来自 λ 小于 1 时掺入的中间估值。</p>

 <h3>实现倒推，别跨回合借分</h3>
 <p>仿真会重置，倒推时要问两个问题。下一状态还有未来收益吗？下一行数据和当前行还属于同一段连续轨迹吗？下面代码只依赖 Python，按每个环境各自的时间顺序计算。</p>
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
 <p>应输出 <code>[0.38416, 0.228, 0.4]</code> 和 <code>[1.38416, 1.028, 1.0]</code>。若有 64 个环境，应沿时间轴倒推，不能先把时间和环境压成一列。</p>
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
 summary:'给定同一帧，Actor 要选 31 个动作，Critic 只报一个数。搭一对小网络，算出左膝采样值，再检查整组动作的对数概率。',
 html:String.raw`
 <h3>同一批观测分给谁？</h3>
 <p>回到左脚即将落地的那一拍。<b>Actor</b> 要回答“下一组关节指令怎么选”，<b>Critic</b> 要回答“从这里继续走，平均还能得多少分”。前者产生动作，后者提供判断动作好坏的基准。执行策略时只需要前者。</p>
 <p>近端策略优化（PPO）规定了更新策略的方法，网络结构可以自行选择。先搭一个前馈基线。把 103 维身体观测和 710 维参考目标逐列归一化后拼成 813 维向量。两张网各用自己的权重，隐藏层宽度相同，便于排查训练问题。后面的 SuperMimic 会单独编码目标。</p>
 <table><thead><tr><th>分支</th><th>每层宽度</th><th>64 个环境的输出</th></tr></thead>
 <tbody><tr><td>Actor 均值</td><td>813 → 256 → 128 → 31</td><td>[64, 31]</td></tr>
 <tr><td>Actor 对数标准差</td><td>独立学习 31 个参数</td><td>[31] 广播到 [64, 31]</td></tr>
 <tr><td>Critic 价值</td><td>813 → 256 → 128 → 1</td><td>[64, 1] 压成 [64]</td></tr></tbody></table>
 <p>这组宽度给教学算例留了两层非线性，足以看清数据流。训练中还可以共享前几层以减少计算，代价是两种损失同时修改这些参数。若让 Critic 额外读取足底摩擦等仿真信息，就要为两边准备不同输入，避免 Actor 依赖部署时缺失的列。</p>

 <h3>算一个神经元，再扩到整层</h3>
 <p>观察第一层的第 j 个单元。它给输入的每一列分配一个权重，求加权和再加偏置，最后用 tanh 把结果挤到 −1 和 1 之间。</p>
 <p><span data-tex="z_j=b_j+\sum_{i=1}^{813}W_{ji}x_i,\qquad h_j=\tanh z_j"></span></p>
 <p>只保留两列试算。归一化膝角为 −0.5、目标特征为 0.8，权重分别取 −0.4、0.5，偏置 −0.1。前两项贡献 0.2 和 0.4，得到 z = 0.5，激活后 h ≈ 0.4621。若省去激活函数，连续两层线性变换能合并成一层。</p>
 <p>把 64 个环境按行堆叠，PyTorch 的权重按“输出数 × 输入数”存放。相乘时转置权重，每行都加同一份偏置。</p>
 <p><span data-tex="H=\tanh(XW^\top+b),\quad [64,813][813,256]\to[64,256]"></span></p>
 <p>第一层有 813 × 256 + 256 = 208,384 个参数。第二层有 32,896 个，均值输出层有 3,999 个。再加 31 个对数标准差，整个 Actor 共 245,310 个可训练参数。并行环境从 64 增加到 256，参数量保持不变。</p>
 <details><summary>反传时，一个权重怎么知道该往哪边改？</summary>
 <p>假设损失对本单元输出的导数为 0.2。tanh 的导数为 <span data-tex="1-h_j^2"></span>，加权和对第 i 个权重的导数就是输入 <span data-tex="x_i"></span>。链式法则把三段相乘。</p>
 <p><span data-tex="\frac{\partial L}{\partial W_{ji}}=\frac{\partial L}{\partial h_j}(1-h_j^2)x_i"></span></p>
 <p>代入膝角 −0.5，得到约 −0.0786。用梯度下降、学习率 0.01 做一步，权重从 −0.4 变成约 −0.39921。若输入尺度过大，激活接近 ±1，导数就接近 0。这也是逐列归一化有用的原因。</p></details>

 <h3>从均值到一次实际尝试</h3>
 <p>如果给同一状态总是同一条命令，我们很难知道稍微抬高膝盖会怎样。让策略输出一个高斯分布，训练时围绕均值 μ 试探，试探幅度由标准差 σ 控制。这里每个关节各有一个可学习的 <span data-tex="\ell=\log\sigma"></span>，取指数就能保证标准差为正。</p>
 <p><span data-tex="\epsilon\sim\mathcal N(0,1),\qquad a=\mu+\exp(\ell)\epsilon"></span></p>
 <p>在页首实验中，令 μ = 0.2，σ = 0.1。噪声取 1 时得到 0.3。沿用前面左膝零位为 0、每单位动作对应 π/4 rad 的换算，目标角就是 0.23562 rad。<b>这是虚构的单轴样本，方便手算概率，和前面回放的网络输出分开看。</b></p>
 <p>仅把 σ 加倍，动作仍以 0.2 为中心，但目标角的标准差从约 4.5° 增至 9°。若多轴同时大幅探索，很容易频繁触碰限幅。评估时可先固定使用均值，观察去掉采样噪声后步态是否仍然抖动。</p>

 <h3>31 个关节为什么只记一个 log_prob？</h3>
 <p>连续动作落在某个精确点的概率为零。我们关心的是这个点附近单位宽度的概率，也就是概率密度。先用下式衡量一个动作离均值多远。</p>
 <p><span data-tex="p(a)=\frac{1}{\sqrt{2\pi}\sigma}\exp\!\left[-\frac{(a-\mu)^2}{2\sigma^2}\right]"></span></p>
 <p>将上式取自然对数，指数中的项直接落下来。0.3 离均值正好一个标准差，密度约为 2.4197，对数密度约为 0.88365。密度可以超过 1。要算区间概率，还要对密度积分。</p>
 <p><span data-tex="\log p(a)=-\tfrac12((a-\mu)/\sigma)^2-\log\sigma-\tfrac12\log(2\pi)"></span></p>
 <p>这组策略假定<b>给定观测后</b>，各轴的探索噪声彼此独立。整组动作的联合密度是 31 项的乘积。取对数后乘法变加法，避免直接连乘极小数。</p>
 <p><span data-tex="\log\pi_\theta(a\mid o)=\sum_{j=1}^{31}\log p_j(a_j\mid o)"></span></p>
 <p>必须把关节轴的 31 项求和，保留环境和时间维。左右腿的均值都由同一组身体特征决定，所以噪声独立时，策略仍能学出交替迈步。</p>
 <aside>保存采样时的原始动作和对应的联合对数密度。若环境在动作送入 PD 前额外限幅，训练仍可把限幅视作环境的一部分。把被截平的数值代回原高斯，会算错被采动作的密度。若策略本身采用 tanh 变换，则变换后密度还涉及变量替换。</aside>

 <h3>给 Critic 一个单独的学习目标</h3>
 <p>之前算出的第一拍目标为 1.38416。Critic 当前若报 1.0，偏差就是 −0.38416。为了让预测靠近目标，用平方损失，并在一批样本上取平均。这里乘 1/2 方便求导。</p>
 <p><span data-tex="L_V=\frac1{2B}\sum_{i=1}^B(V_\phi(x_i)-y_i)^2"></span></p>
 <p><span data-tex="\nabla_\phi L_V=\frac1B\sum_i(V_\phi(x_i)-y_i)\nabla_\phi V_\phi(x_i)"></span></p>
 <p>先把 y 固定。单样本下，损失对输出的导数为 −0.38416，所以梯度下降会尝试抬高预测。若把新的预测又接到 y 的计算图里，目标也会随着网络改动，原来这步推导就不成立。</p>

 <h3>用 PyTorch 检查前向计算</h3>
 <p>下面的代码可在装有 PyTorch 的 CPU 环境独立运行。随机张量代替一批归一化输入，用来检查形状和概率。网络从随机权重开始，不能用来驱动机器人。</p>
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
 summary:'同一个左膝动作，落地顺利就提高它的密度，失去平衡就降低。推导梯度，算出更新方向，再看 PPO 在哪一侧停止奖励改动。',
 html:String.raw`
 <h3>没有仿真器的导数，怎么改策略？</h3>
 <p>让左膝试一次 0.3。仿真器能告诉我们脚落在哪里、任务得了几分，却未必能给出“均值多改 0.001 会多得几分”的导数。可以换个问题。<b>改动策略权重后，刚才这次尝试会变得更常见，还是更少见？</b></p>
 <p>设 τ 是从初态开始，交替记录状态和动作得到的轨迹。初态按分布 d₀ 抽取，动作由策略给出，下一状态由环境转移规律 P 给出。为简化记号，把观测看成状态的函数。</p>
 <p><span data-tex="p_\theta(\tau)=d_0(s_0)\prod_{t=0}^{T-1}\pi_\theta(a_t\mid o_t)P(s_{t+1}\mid s_t,a_t)"></span></p>
 <p>求一条固定轨迹的对数密度时，乘积变成求和。只要环境和初始分布没有与策略共享可训练参数，求导后就只剩选动作的项。确定性模拟器也可以按条件转移来理解这一步。</p>
 <p><span data-tex="\nabla_\theta\log p_\theta(\tau)=\sum_t\nabla_\theta\log\pi_\theta(a_t\mid o_t)"></span></p>
 <p>从期望回报的积分出发。固定轨迹上的奖励没有直接依赖 θ，变化的是采到这条轨迹的密度。用对数求导恒等式 <span data-tex="\nabla p=p\nabla\log p"></span>，就能把导数重新写成可用样本平均估计的期望。</p>
 <p><span data-tex="\begin{aligned}\nabla_\theta J&amp;=\int G_0(\tau)\nabla_\theta p_\theta(\tau)\,d\tau\\&amp;=\mathbb E_{\tau\sim p_\theta}\!\left[G_0\sum_t\nabla_\theta\log\pi_\theta(a_t\mid o_t)\right]\end{aligned}"></span></p>
 <p>仿真器只需给出采样结果。反向传播从已选动作的对数密度回到 Actor，不需要穿过足底接触求导。</p>

 <h3>把整段总分换成每一步的优势</h3>
 <p>如果机器人先站稳了 10 秒，最后一拍才绊倒，不能把前 10 秒已经拿到的分也记给最后一拍。固定过去和当前观测，对这一步所有可能动作取平均，有一个关键的零。</p>
 <p><span data-tex="\begin{aligned}\mathbb E_{a\sim\pi_\theta}[\nabla_\theta\log\pi_\theta(a\mid o)]&amp;=\int\nabla_\theta\pi_\theta(a\mid o)\,da\\&amp;=\nabla_\theta 1=0\end{aligned}"></span></p>
 <p>把任何在抽取本次动作前就已确定的数乘到这个零上，结果仍为零。于是可以去掉过去的奖励，也能减去当时的价值基线。基线在策略求导中视为常量。</p>
 <p><span data-tex="\nabla_\theta J=\mathbb E\!\left[\sum_t\gamma^t\nabla_\theta\log\pi_\theta(a_t\mid o_t)\big(G_t-V_t\big)\right]"></span></p>
 <p>式中的 γᵗ 来自把起点回报分为过去奖励和从 t 开始的 <span data-tex="\gamma^tG_t"></span>。工程中常把采到的决策等权平均，用 GAE 估计每一步的优势。下面的 PPO 优化的是这种按批次平均的替代目标，与上式的起点折扣权重有区别。</p>
 <details><summary>为什么减去价值后，梯度有时反而更稳定？</summary>
 <p>同一个状态下，两种动作的回报若分别是 101 和 99，只看总分，两次都给出很大的正权重。减去 100 后，两个权重变成 +1 和 −1，更容易辨别哪种尝试优于平常。基线与当前动作无关时不改变上式期望，估计很差的基线也可能使波动增大。基于不准确价值做多步自举还会引入偏差。</p></details>

 <h3>手算一个高斯策略的更新</h3>
 <p>对上一课的对数密度求导。固定采到的动作 a 和标准差 σ，只有平方项依赖均值。令对数标准差为 ℓ，分别得到两条梯度。</p>
 <p><span data-tex="\frac{\partial\log p(a)}{\partial\mu}=\frac{a-\mu}{\sigma^2},\qquad \frac{\partial\log p(a)}{\partial\ell}=\frac{(a-\mu)^2}{\sigma^2}-1"></span></p>
 <p>代入 a = 0.3、μ = 0.2、σ = 0.1，两项分别为 10 和 0。若优势是 +0.4，这个样本给均值的上升方向为 +4。直接对均值做一步梯度上升，学习率取 0.005，μ 就从 0.20 变到 0.22。若优势为 −0.4，则变到 0.18。</p>
 <p>这次动作刚好离均值一个标准差，所以它对 ℓ 的直接贡献为零。换成离均值两个标准差的高分动作，ℓ 的导数是 4 − 1 = 3，策略有增大探索范围的倾向。真实网络还要把这些导数沿各层传回权重，多个样本会共同决定结果。</p>

 <h3>同一批数据为什么要存旧密度？</h3>
 <p>如果每走一步就丢掉采样，仿真成本很高。PPO 让旧策略先采一批数据，再用同一批做几轮小更新。第一次更新后，采样分布和现在的策略已不同。在一个固定观测上，把新策略下的期望改写成旧策略可计算的形式。</p>
 <p><span data-tex="\int\pi_\theta(a\mid o) f(a)\,da=\int\pi_{\rm old}(a\mid o)\frac{\pi_\theta(a\mid o)}{\pi_{\rm old}(a\mid o)} f(a)\,da"></span></p>
 <p>这是重要性采样。旧策略需要覆盖新策略可能取到的动作。把 f 换成旧策略下的优势估计，就能用同一批动作来比较。这里调整的是给定观测时的动作分布，状态仍来自旧策略，因此只是局部近似。</p>
 <p><span data-tex="\rho_t=\exp\!\left(\log\pi_\theta(a_t\mid o_t)-\log\pi_{\rm old}(a_t\mid o_t)\right)"></span></p>
 <p>更新前两者相同，ρ = 1。均值从 0.20 变到 0.22 后，仍然评估原动作 0.30。旧对数密度约为 0.88365，新值约为 1.06365，所以 ρ = exp(0.18) ≈ 1.1972。求导时 <span data-tex="\nabla\rho_t=\rho_t\nabla\log\pi_\theta"></span>，所以在旧参数处，最大化 ρÂ 的梯度与前面的对数密度加权梯度一致。</p>
 <aside>每轮更新都用保存的同一个动作、同一个旧对数密度。若每次都用新网络重算分母，ρ 的数值会一直是 1。若分母还保留梯度，两边的导数甚至会抵消。</aside>

 <h3>裁剪哪一边，取决于优势的符号</h3>
 <p>一直提高高分样本的密度，可能使策略在短短几轮里远离采样时的行为。PPO-Clip 对每个样本同时计算原目标和裁剪后的目标，保留较小者，再最大化批次平均。这里取 ε = 0.2。</p>
 <p><span data-tex="L_t=\min\big(\rho_t\hat A_t,\operatorname{clip}(\rho_t,1-\varepsilon,1+\varepsilon)\hat A_t\big)"></span></p>
 <p>优势为正时提出来，取较小值。优势为负时除以负数，不等号翻转，里面变为较大值。再消去不可能被选上的那侧边界。</p>
 <p><span data-tex="L_t=\begin{cases}\hat A_t\min(\rho_t,1+\varepsilon),&amp;\hat A_t\ge0\\\hat A_t\max(\rho_t,1-\varepsilon),&amp;\hat A_t&lt;0\end{cases}"></span></p>
 <table><thead><tr><th>优势</th><th>密度比</th><th>ρÂ</th><th>取小后</th><th>继续改变 ρ</th></tr></thead>
 <tbody><tr><td>+0.4</td><td>1.3</td><td>0.52</td><td>0.48</td><td>再升无收益</td></tr>
 <tr><td>+0.4</td><td>0.7</td><td>0.28</td><td>0.28</td><td>仍鼓励升高</td></tr>
 <tr><td>−0.4</td><td>0.7</td><td>−0.28</td><td>−0.32</td><td>再降无收益</td></tr>
 <tr><td>−0.4</td><td>1.3</td><td>−0.52</td><td>−0.52</td><td>仍鼓励降低</td></tr></tbody></table>
 <p>在页首实验中把 ρ 调到 1.3，交换优势的正负号。正优势样本在平台上，负优势样本仍有斜率。PPO 没有把关节命令或密度比强行锁在 [0.8, 1.2]。其他样本、共享参数和优化器动量仍可能继续推动这个比值。</p>

 <h3>用三轮更新看见平台</h3>
 <p>只让单轴均值参加优化。这里专门用无动量的梯度下降，把最大化目标写成最小化负目标，便于逐行与手算对照。每行输出的是该轮更新前的均值、密度比和损失对均值的导数。</p>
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
 <li>沿时间倒推 GAE。先用原始优势构造 Critic 目标，再按需把供 Actor 使用的优势标准化。目标、优势、旧对数密度都从计算图分离。</li>
 <li>把 2,048 条记录打乱，切成每批 256 条，共 8 批。每轮重新打乱，若重复 4 轮，优化器共更新 32 次。之后换新策略重新采样。这些数值只是计算例子。</li>
 </ol>
 <p>策略希望最大化裁剪目标，Critic 希望减小平方损失，熵奖励则鼓励保留探索。统一用梯度下降时，常见组合如下。H 是当前策略在采样观测上的平均分布熵。</p>
 <p><span data-tex="L_{\rm train}=-\operatorname{mean}(L_t)+c_v L_V-c_H H"></span></p>
 <details><summary>接着上一课的两张网，运行一次完整的小批更新</summary>
 <p>把这段代码追加到上一课定义 <code>actor</code>、<code>critic</code> 和 <code>log_std</code> 的 Python 示例后。为了在 CPU 上独立核对梯度，另设一个只走一拍就终止的简单任务，让左膝原始动作靠近 0.3。此时只有一次奖励，Critic 目标就等于奖励。多步任务再换回 GAE 目标。</p>
 <pre data-lang="Python"><code>reward = -(action[:, 3] - 0.3).square()
target = reward.detach()
adv = (target - old_v).detach()
adv = (adv - adv.mean()) / (adv.std(unbiased=False) + 1e-8)
params = [*actor.parameters(), *critic.parameters(), log_std]
opt = torch.optim.Adam(params, lr=5e-6)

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
    opt.step()
    print(epoch, ratio.min().item(), ratio.mean().item(),
          ratio.max().item(), v_loss.item())</code></pre>
 <p>第一轮的所有比值都应为 1。第二轮还在用原来的动作和旧密度，但两张网络已经更新。在 PyTorch 2.5.1 CPU 上按上述种子试算，第二轮最小、平均、最大比值分别约为 0.699、1.010、1.315。平均值很接近 1，仍然有样本越过了裁剪区间。这里的学习率和损失系数只供试算，不同环境的随机数与结果可能略有差异。</p>
 <p>把价值输出留成 [64, 1] 再减 [64]，会广播成 [64, 64]，让每个环境都去拟合别人的目标，代码里的形状断言可以拦住这个错误。</p></details>
 <p>诊断训练时，先看更新前的比值是否接近 1，再看更新后超出裁剪区间的样本比例、策略变化量和分动作的跟踪误差。若超界比例和新旧策略的 KL 散度同时快速增大，先检查动作、归一化和旧密度是否对齐，再尝试减小学习率或每批重复轮数。单看超界比例，不能判断有多少样本已经进入平台。</p>
 <p>下一课把奖励中的一部分交给 AMP 判别器。得到新的逐步奖励后，仍可以沿用这里的 GAE 和 PPO 更新。再往后，SuperMimic 会让梯度沿预测出来的运动轨迹传回 Actor。</p>
 <p>原文可对照 <a href="https://proceedings.neurips.cc/paper/1999/hash/464d828b85b0bed98e80ade0a5c43b0f-Abstract.html">策略梯度定理</a>、<a href="https://spinningup.openai.com/en/latest/spinningup/rl_intro3.html">从轨迹概率推到基线</a>、<a href="https://arxiv.org/pdf/1707.06347#page=3">PPO 式 7 与图 1</a> 和 <a href="https://arxiv.org/pdf/1707.06347#page=5">算法 1</a>。</p>`,
 question:'优势为 −0.4，新旧密度比为 1.3，ε = 0.2。只看这个样本的 PPO 裁剪目标，下一步倾向于怎样改变密度比？',
 options:['降低。目标取 −0.52，仍有斜率','保持不变。只要超出 1.2 就进入平台','继续提高。新策略更常选它，说明它更好'],correct:0,
 why:'负优势表示这次尝试比预期差。取 min(−0.52, −0.48) = −0.52。降低密度比可以增大目标，降到 0.8 以下才进入这一侧的平台。'
}
];
