// The 2021 objective and the authors' later implementation use different rewards.
const paper='https://xbpeng.github.io/projects/AMP/AMP_2021.pdf';
const kit='https://github.com/xbpeng/MimicKit/blob/f4f3203cea51336572c70b9b126fcf899878858a/';
const agent=kit+'mimickit/learning/amp_agent.py';
const b93='https://github.com/luckyeven/supermimic/blob/d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0/src/supermimic/';

export const amp={
 title:'AMP 判别器',
 summary:'速度都对，一台机器人却拖着脚。给 PPO 加一个判别器，让它看两帧动作打分。拿同一次落脚，算一遍三张网各自改了哪些参数。',
 html:String.raw`
 <h3>走得准，为什么还会拖脚？</h3>
 <p>给机器人下达 0.4 m/s 的前进指令。一个策略交替抬脚，另一个靠蹭地前进。只看机身速度，两者拿同样的分。可把两段录像并排放，一眼就能看出脚抬得不一样。</p>
 <p>让一张网络也来做这个判断。给它看动作库里的一段步态，告诉它“这是示范”。再放一段策略控制仿真机器人走出来的步态，告诉它“这是策略”。这张网络叫<b>判别器 D</b>，它从带有来源标记的片段里学会打分。把分数换算成<b>风格奖励</b>，与跟踪速度的任务奖励相加，再交给<a href="#sm-ppo">上节课的 PPO</a>。</p>
 <p>这就是 <b>AMP（Adversarial Motion Priors，对抗式动作先验）</b>的做法。判别器学得越好，越能找出蹭地这样的差异。策略学着抬脚，差异又会变小，所以判别器也要跟着更新。这里有三张网，分别保管自己的权重。</p>
 <table><thead><tr><th>网络</th><th>输入</th><th>训练时要答的问题</th></tr></thead>
 <tbody><tr><td>Actor</td><td>当前观测、任务指令</td><td>下一个动作从什么分布采样？</td></tr>
 <tr><td>Critic</td><td>状态信息、任务指令</td><td>从这里开始，混合奖励的折扣和预计有多少？</td></tr>
 <tr><td>判别器 D</td><td>一段已经发生的运动</td><td>这段运动在示范和策略里，哪边更常见？</td></tr></tbody></table>
 <p>举个区别。示范在第 95 帧落脚，机器人晚两拍，落脚姿势很自然。AMP 仍可能给很高的风格分，因为它看到的是落脚片段。后面玄盾 B93 要跟踪一条指定的参考轨迹，晚两拍就可能产生明显的位置误差。</p>

 <h3>把一段落脚动作变成一行输入</h3>
 <p>人走路的动作捕捉文件里找不到电机指令，怎么跟机器人比？两边都有膝角、脚的位置等身体状态。<a href="${paper}#page=5">原论文第 5 节</a>取动作前后的两个状态，各挑出要比较的量。把挑选和换坐标的过程记作 Φ，方括号表示把两帧的数依序排成一行。</p>
 <p><span data-tex="x_t=[\Phi(s_t),\Phi(s_{t+1})]"></span></p>
 <p>沿用课程的 50 Hz 时间轴。假设左膝角度从 0.60 rad 变到 0.64 rad，20 ms 内平均角速度就是 2 rad/s。把两帧倒过来，角速度会变成 −2 rad/s。两段动作包含相同的两张照片，关节运动方向却正好相反。保留顺序，再显式提供速度，能让判别器同时检查姿态和变化。</p>
 <p>下面用 31 个单轴关节设计一份教学输入。它便于和前面的动作库对照，<b>玄盾训练库没有这张 AMP 网络</b>。原文对球关节采用两个三维方向向量编码旋转，本例改用各铰链在连续工作区间内的角度。</p>
 <table><thead><tr><th>每帧特征</th><th>维度</th><th>检查方法</th></tr></thead><tbody>
 <tr><td>骨盆线速度和角速度</td><td>3 + 3</td><td>用机身朝向坐标系表示，保留转向角速度。</td></tr>
 <tr><td>关节角及角速度</td><td>31 + 31</td><td>参考与仿真使用相同的轴序、零位、正方向和单位。</td></tr>
 <tr><td>双手与双脚的位置</td><td>4 × 3</td><td>用正运动学算出四个点，减去骨盆位置再旋转。</td></tr></tbody></table>
 <p>例如在同一段走路动作里，换条街道、换个朝向，左脚相对骨盆抬高了多少应当不变。用这样的局部量，判别器就不能靠人站在场地哪一边猜来源。</p>
 <details><summary>怎么去掉世界位置与朝向？</summary>
 <p>设 R 为从朝向坐标系转到世界系的旋转矩阵，竖轴沿世界向上，前轴取骨盆前向在水平面的投影并归一化。转置把世界向量转回局部。以下两式分别给出左脚位置和骨盆速度。</p>
 <p><span data-tex="p^H_f=R^\top(p^W_f-p^W_{\rm pelvis}),\quad v^H_{\rm pelvis}=R^\top v^W_{\rm pelvis}"></span></p>
 <p>为什么速度没有减位置？位置随坐标原点移动，速度向量这里只换表达方向。让整段步态平移 2 m，再绕竖轴旋转 90°，相应地旋转速度。重新提取的局部特征应当基本相同。做一次这样的测试，常能找出坐标变换的方向错误。</p></details>
 <p>每帧 80 维，一对 160 维。取 256 对得到 <code>[256, 160]</code>。不要把只在仿真侧存在的速度指令、上次控制量或动作文件编号塞进来，否则网络可能凭某一列就猜中来源。</p>

 <h3>从两批样本到一个分数</h3>
 <ol><li><b>示范批。</b>先选同一个动作片段内的相邻帧，再打乱帧对。原始动捕若为 100 Hz，50 Hz 策略每步对应动捕的两个采样间隔。先统一采样周期，再比较运动。</li>
 <li><b>策略批。</b>在同一次仿真里取连续两帧。若框架在跌倒时自动重置，取重置前的终止观测，拿不到就丢弃这一对。跌倒姿态和新回合站姿拼在一起，会制造瞬间起身的假数据。</li>
 <li><b>共用处理。</b>两批使用相同的特征函数与归一化统计。先按通道检查单位、均值和方差，尤其留意用差分得到的示范速度和仿真器直接给出的速度是否存在时间偏移。</li></ol>
 <p>示范和策略样本都送进同一个 D，<b>来源标记留到算损失时才用</b>。参照<a href="${paper}#page=7">论文的双隐藏层设计</a>，取 160 → 1024 → 512 → 1。把单个样本写成列向量 x，前两层各做一次加权求和、加偏置，再用 ReLU 把负数置零。末层直接给出一个分数。</p>
 <p><span data-tex="h_1=\max(0,W_1x+b_1),\quad h_2=\max(0,W_2h_1+b_2)"></span></p>
 <p><span data-tex="D_\psi(x)=w_3^\top h_2+b_3"></span></p>
 <p>第一层的矩阵是 1024 × 160。一个隐藏单元可以同时读取前一帧的膝角和后一帧的足端位置，再由后一层组合多种运动特征。256 条输入得到 <code>[256, 1]</code>，每条只有一个分数。ψ 代表判别器自己的权重和偏置。下面的最小二乘版本允许输出负数，末端不接 Sigmoid。</p>
 <details><summary>算一算，三层共有多少可训练参数？</summary>
 <p>每个输出单元有一行权重和一个偏置。三层分别是 161 × 1024 = 164,864，1025 × 512 = 524,800，513 × 1 = 513，共 690,177 个。若只把时间窗口从 2 帧加到 4 帧，第一层多出 160 × 1024 个权重。</p></details>

 <h3>从最小二乘推导判别器分数</h3>
 <p>给示范贴上 +1 标签，策略贴上 −1 标签。哪怕某次策略走得跟示范一样好，只要它来自仿真，这一行的训练标签仍然是 −1。<b>标签记录片段从哪来，策略能拿多少奖励另算。</b></p>
 <p>分数减去标签，再把差平方，这就得到一条样本的误差。分别在示范批 M 和策略批 P 内取平均，再把两项相加。这是<a href="${paper}#page=5">论文式（6）</a>的拟合损失。</p>
 <p><span data-tex="L_{\rm fit}=\mathbb E_{x\sim M}(D_\psi(x)-1)^2+\mathbb E_{x\sim P}(D_\psi(x)+1)^2"></span></p>
 <p>先做个小实验。只看“脚尖略微抬起后落地”这一类相似的帧对。每边各抽 100 对，示范中有 30 对，策略中有 10 对。假设这一类都输出同一个分数 d，且能独立调整。记它在两边的频率为 p 和 q，其他类别的损失先放一边。</p>
 <p><span data-tex="\ell(d)=p(d-1)^2+q(d+1)^2"></span></p>
 <p>改变 d，两边的误差会同时变化。分别对两个平方项求导，再令总导数为零。</p>
 <p><span data-tex="\ell'(d)=2p(d-1)+2q(d+1)=0"></span></p>
 <p><span data-tex="d^*=\frac{p-q}{p+q},\qquad \ell''(d)=2(p+q)>0"></span></p>
 <p>只要两边合计出现过这种动作，二阶导数就为正，这个驻点就是最小值。代入 0.30 和 0.10，得到 0.50。若两边都占 30%，答案为 0。判别器对这种动作找不到来源上的优势。若两边都没出现，数据无法确定这里该打几分。</p>
 <p>回到课首，按一次“单步”。从 d = −0.5 出发，导数为 −0.8，学习率取 0.4，下一步就是 −0.5 − 0.4 × (−0.8) = −0.18。再播放，让分数靠近 0.5。把策略样本数调到 60，观察最优值为什么变成负数。</p>
 <aside>课首实验允许单独调一个分数 d。网络里没有为每类落脚动作各存一个 d。所有片段共用一套权重和偏置，改一次权重，一批片段的分数都会受影响。第 7 小节就来算这笔账。</aside>

 <h3>判别器打了零分，策略能拿多少奖励？</h3>
 <p>原论文希望最像示范的目标分数 +1 对应奖励 1，目标分数 −1 对应奖励 0。取一条顶点在 (1, 1) 的抛物线。</p>
 <p><span data-tex="r^S(d)=1-c(d-1)^2,\quad 0=1-c(-1-1)^2\Rightarrow c=\tfrac14"></span></p>
 <p>网络可能超出训练标签的范围，因此再把负奖励截到零。按<a href="${paper}#page=5">式（4）和式（7）</a>混合任务奖励与风格奖励。</p>
 <p><span data-tex="r^S=\max\{0,1-\tfrac14(d-1)^2\},\quad r=w_G r^G+w_S r^S"></span></p>
 <p>课首把任务分设为 0.8，权重各为 0.5。当 d = 0 时，风格分为 0.75，总分为 0.775。把 d 手动调到 0.5 和 1.5，两次风格分都是 0.9375。线性输出超过 1 后，分数越大，奖励反而越低。</p>
 <details><summary>为什么有时风格奖励上升，速度跟踪却变差？</summary>
 <p>假设 A 的任务分和风格分是 0.9、0.4，B 是 0.6、0.9。按相同权重，B 以 0.75 超过 A 的 0.65。把任务权重改为 0.8、风格权重改为 0.2，A 以 0.8 超过 B 的 0.66。实际调参先检查两项的数值范围，再看各自加权后的贡献。若示范里没有慢走，单纯提高风格权重还可能鼓励机器人走得过快。</p></details>

 <h3>为什么要对输入求一次导数？</h3>
 <p>左脚只抬高了 1 mm，判别器就从 +1 跳到 −1，风格奖励一下子从 1 掉到 0。要减少这样的跳变，可以在示范附近约束分数对输入变化的敏感程度。想象分数只有一个输入，D(x) = wx + b。输入多 0.01，分数就多 0.01w。给损失加一项与 w² 成正比的代价，斜率过大就会吃亏。</p>
 <p>换成 160 个输入，分别算每一列的斜率，合起来就是输入梯度 ∇ₓD。每列斜率平方后求和，作用和刚才的 w² 一样。这项额外的代价叫<b>梯度惩罚</b>。</p>
 <details><summary>多列一起变，分数最多能变多少？</summary>
 <p>把各列的微小变化记为 Δx。附近的斜率近似不变时，用每列斜率乘相应的变化量，再加起来，就得到分数的近似变化。用柯西不等式可以估计这个量的上限。</p>
 <p><span data-tex="D(x+\Delta x)-D(x)\approx\nabla_x D(x)^\top\Delta x"></span></p>
 <p><span data-tex="|\nabla_x D(x)^\top\Delta x|\leq\|\nabla_x D(x)\|_2\|\Delta x\|_2"></span></p>
 <p>在相同扰动幅度下，输入梯度越短，这个上限越低。跨过 ReLU 的折点时，局部近似可能失效。</p></details>
 <p><a href="${paper}#page=6">论文式（8）</a>只对示范样本计算这项惩罚。把它和分类误差相加，才是要最小化的判别器损失。</p>
 <p><span data-tex="L_D=L_{\rm fit}+\frac{w_{\rm gp}}2\mathbb E_{x\sim M}\|\nabla_x D_\psi(x)\|_2^2"></span></p>
 <p>两次求导的对象不同。先对输入 x 求导，算出惩罚有多大。再对参数 ψ 求导，决定权重怎么改。代码中第一次求导指定 <code>create_graph=True</code>，PyTorch 才会记下输入梯度是怎样用权重算出来的。优化器只拿到网络参数，动作库里的数据不会被改写。</p>

 <h3>一对示范、一对策略，怎样改动同一个权重？</h3>
 <p>先把 160 列缩成一列 x，表示脚尖比常见高度高了多少，已经减去均值、除以标准差。示范 x = 0.5，策略 x = −0.5。负号表示比平均值低半个标准差。<b>这两个数是输入。</b>训练标签仍是 +1、−1。</p>
 <p>用刚才的直线 D(x) = wx + b，初始权重 w = 0.1，偏置 b = 0.05。示范得 0.1，策略得 0。先把策略这一拍的混合奖励 0.775 存进轨迹，后面会用到。</p>
 <p>把示范和策略的分数分别记作 dₘ、dₚ。梯度惩罚系数取<a href="${paper}#page=17">论文表 4</a>的 10。直线对输入的导数是 w，所以惩罚是 5w²。</p>
 <p><span data-tex="L_D=(d_M-1)^2+(d_P+1)^2+5w^2"></span></p>
 <p>先算示范这一项。分数 dₘ 改一点，平方误差的斜率是 2(dₘ − 1) = −1.8。权重 w 改一点，分数的斜率是输入 x = 0.5。沿这两步往回乘，示范给 w 的梯度就是 −1.8 × 0.5 = −0.9。换成偏置 b，分数对它的斜率恒为 1。把标签记作 y，这两条规则可以写成下式。</p>
 <p><span data-tex="\frac{\partial(d-y)^2}{\partial w}=2(d-y)x,\qquad \frac{\partial(d-y)^2}{\partial b}=2(d-y)"></span></p>
 <table><thead><tr><th>损失来源</th><th>损失值</th><th>对 w 的梯度</th><th>对 b 的梯度</th></tr></thead><tbody>
 <tr><td>示范</td><td>0.81</td><td>−1.8 × 0.5 = −0.9</td><td>−1.8</td></tr>
 <tr><td>策略</td><td>1</td><td>2 × (−0.5) = −1</td><td>2</td></tr>
 <tr><td>梯度惩罚</td><td>0.05</td><td>10w = 1</td><td>0</td></tr>
 <tr><td>合计</td><td>1.86</td><td>−0.9</td><td>0.2</td></tr></tbody></table>
 <p>两个样本的标签相反，为什么都想增大 w？斜率变大，直线右边的示范分数会上升，左边的策略分数会下降，两者同时靠近自己的标签。梯度惩罚抵消了一部分改动。</p>
 <p>用不带动量的随机梯度下降（SGD），每个参数都减去学习率乘以自己的梯度。本例给 D 的学习率取 0.1。为了方便手算，这里和下一节都选用简单的数值，实际训练需要另行设定学习率。</p>
 <p><span data-tex="\begin{aligned}w'&amp;=0.1-0.1(-0.9)=0.19\\b'&amp;=0.05-0.1(0.2)=0.03\end{aligned}"></span></p>
 <p>再算一遍。示范得 0.125，策略得 −0.065，损失从 1.86 降到 1.82035。这一步只更新了 D，机器人还没有换走法。</p>
 <details><summary>换回 690,177 个参数，第一层也能收到梯度吗？</summary>
 <p>先看最后一层。第 j 个权重乘的是隐藏单元 h₂ⱼ，把刚才公式里的 x 换成 h₂ⱼ，就得到该权重的拟合梯度。再往前，分数对 h₂ⱼ 的斜率是权重 w₃ⱼ。把这一层传来的误差乘它，再经过 ReLU，正输入继续往前传，负输入的这条路径给零。</p>
 <p>如果同一个单元通向多个后续单元，先把各条路径的贡献相加。这样逐层向前，就能算出第一层每个权重的梯度。实际训练还要按示范批和策略批分别取平均，另加梯度惩罚的贡献。最后调用一次优化器，把各层参数一起更新。</p></details>

 <h3>判别器已经改了，PPO 用哪一次分数？</h3>
 <p>用采集时记下的分数。对照<a href="${paper}#page=6">原论文算法 1</a>，同一条落脚记录有两种用法。</p>
 <ol><li><b>采集和打分。</b>旧策略选动作，仿真器走一步。此时 D 给这对帧打 0 分，风格奖励 0.75。任务奖励是 0.8，等权混合得 0.775。把奖励、动作、旧对数密度、旧价值和回合边界一起保存。</li>
 <li><b>更新判别器。</b>把帧对也存进回放池。它像一段最近的训练录像，能抽到旧策略的走法。从这里抽策略样本，从动作库抽示范，训练 D。上一节更新后，同一帧对的新分数是 −0.065。保留原轨迹里的 0.775，不回去重算奖励。</li>
 <li><b>更新策略和价值。</b>PPO 只用本轮新采的轨迹。用存下来的奖励倒推 GAE 和价值目标，在同一批数据上做几轮更新。下一轮采集时，再请更新后的 D 打分。</li></ol>
 <p>假设这一拍正好完成任务，回合真正结束。旧 Critic 估计还能拿 0.7，实际拿到 0.775，优势就有 +0.075。为便于复算，把这一个状态下的价值 V 和单轴策略均值 μ 各当作一个可训练参数。下面不做优势标准化，也不加熵奖励。</p>
 <ul><li><b>Critic。</b>目标固定为 0.775。取一半平方误差，梯度是 0.7 − 0.775 = −0.075。学习率取 0.1，V 更新到 0.7075。即使先改了 V，给 Actor 的优势仍是旧值算出来的 +0.075。</li>
 <li><b>Actor。</b>沿用第 6 课的某次左膝动作 a = 0.3，μ = 0.2，σ = 0.1。刚开始更新时密度比 ρ = 1，没碰到裁剪边界。对数密度对 μ 的导数是 10，乘以优势，再给要最小化的损失添一个负号。</li></ul>
 <p><span data-tex="\left.\frac{\partial L_\pi}{\partial\mu}\right|_{\rho=1}=-\hat A\,\frac{a-\mu}{\sigma^2}=-0.75"></span></p>
 <p>学习率取 0.01，μ 从 0.2 变成 0.2075，更靠近刚才的 0.3。<a href="${paper}#page=7">AMP 原文第 6.2 节</a>固定了探索标准差。若沿用第 5 课的可训练对数标准差，它归策略优化器管理。</p>
 <div data-weight-lab="amp"></div>
 <p><b>风格奖励能改变 Actor 的梯度，却不用对 D 求导。</b>把上面的任务分从 0.8 调到 0.45，风格分仍为 0.75。混合奖励就变成 0.6，低于 0.7 的预期，优势变成 −0.1。同一个左膝动作会让均值往反方向移到 0.19。改变方向的是优势这个数值。</p>
 <details><summary>用 PyTorch 复算三次更新，检查哪一张网拿到了梯度</summary>
 <p>可单独运行。这里把已经采到的一条记录写死，三个优化器分别只管理自己的参数。每次先清空梯度，反传后检查另两张网的梯度仍为空。</p>
 <pre data-lang="Python"><code>import torch
from torch import nn
from torch.distributions import Normal

w = nn.Parameter(torch.tensor(0.1))
b = nn.Parameter(torch.tensor(0.05))
mu = nn.Parameter(torch.tensor(0.2))
v = nn.Parameter(torch.tensor(0.7))

def D(x):
    return w * x + b

xm = torch.tensor(0.5, requires_grad=True)
xp = torch.tensor(-0.5)
a = torch.tensor(0.3)

# 采集时记下分数、价值目标和旧动作密度
with torch.no_grad():
    style = (1 - (D(xp) - 1).square() / 4).clamp_min(0)
    target = 0.5 * 0.8 + 0.5 * style  # 真正终止
    adv = target - v
    old_logp = Normal(mu, 0.1).log_prob(a)

def update(params, lr, loss):
    opt = torch.optim.SGD(params, lr=lr)
    for p in (w, b, v, mu):
        p.grad = None
    loss.backward()
    for p in (w, b, v, mu):
        assert (p.grad is not None) == any(p is q for q in params)
    print("grad", [round(p.grad.item(), 5) for p in params])
    opt.step()
    print("new ", [round(p.item(), 5) for p in params])

dm, dp = D(xm), D(xp)
gx, = torch.autograd.grad(dm, xm, create_graph=True)
loss_d = (dm - 1)**2 + (dp + 1)**2 + 5 * gx**2
update([w, b], 0.1, loss_d)

# 使用保存的 target、adv，不用新判别器重打分
update([v], 0.1, 0.5 * (v - target)**2)
logp = Normal(mu, 0.1).log_prob(a)
ratio = (logp - old_logp).exp()
obj = torch.minimum(ratio * adv, ratio.clamp(0.8, 1.2) * adv)
update([mu], 0.01, -obj)</code></pre>
 <p>依次输出三组梯度 [−0.9, 0.2]、[−0.075]、[−0.75]，更新后的参数为 [0.19, 0.03]、[0.7075]、[0.2075]。试着把 <code>5 * gx**2</code> 改为 <code>5 * gx.detach()**2</code>。损失值不变，但惩罚项的梯度被切断，w 的梯度变成 −1.9，更新后会跳到 0.29。</p></details>

 <h3>把单个数字换成 160 维的帧对</h3>
 <p>下面把输入换回 256 行、每行 160 列，训练第 3 小节的完整判别器。代码用两批同分布的随机数演示怎样检查更新。真正训练时，分别传入示范和回放池中的策略帧对。算奖励用本轮新采的帧对。</p>
 <details><summary>独立运行一次，检查第一层和末层的权重</summary>
 <pre data-lang="Python"><code>import torch
from torch import nn

torch.manual_seed(7)
D = nn.Sequential(
    nn.Linear(160, 1024), nn.ReLU(),
    nn.Linear(1024, 512), nn.ReLU(),
    nn.Linear(512, 1)
)
opt = torch.optim.SGD(D.parameters(), lr=1e-5)
fresh = torch.randn(256, 160)
demo = torch.randn(256, 160).requires_grad_(True)
policy = torch.randn(256, 160).detach()

def style(d):
    return (1 - 0.25 * (d - 1).square()).clamp_min(0)

# 新轨迹用于 PPO，给它打分时不保留 D 的计算图
with torch.no_grad():
    reward = 0.5 * 0.8 + 0.5 * style(D(fresh).squeeze(-1))
    check = style(torch.tensor([-1., 0., 0.5, 1.]))
    print(check.tolist())

# 更新 D 时重新计算两批分数，这里要保留计算图
dm = D(demo).squeeze(-1)
dp = D(policy).squeeze(-1)
fit = (dm - 1).square().mean() + (dp + 1).square().mean()
grad, = torch.autograd.grad(dm.sum(), demo, create_graph=True)
gp = grad.square().sum(-1).mean()
loss = fit + (10 / 2) * gp

layers = [D[0].weight, D[-1].weight]
before = [p.detach().clone() for p in layers]
opt.zero_grad()
loss.backward()
opt.step()
for old, p in zip(before, layers):
    change = (p.detach() - old).abs().max().item()
    print(p.shape, change)
    assert change &gt; 0
assert grad.shape == (256, 160)
assert reward.shape == (256,) and not reward.requires_grad
print(sum(p.numel() for p in D.parameters()))</code></pre>
 <p>首行是 <code>[0.0, 0.75, 0.9375, 1.0]</code>，末行是参数总数 <code>690177</code>。中间两行打印第一层和末层的权重形状 [1024, 160]、[1, 512]，以及每层最大的权重变化量。两行都大于零，说明首尾两层都有参数被改动。随机数实验只能验证计算流程。</p>
 <p><code>dm.sum()</code> 把输出变成标量。这里不同样本各自计算，每一行的输入梯度只来自它自己的分数。<code>policy.detach()</code> 让回放的输入保持固定，后面的 <code>D(policy)</code> 仍然对 D 的权重求导。若把它也包进 <code>no_grad()</code>，策略样本的拟合误差就无法更新 D。</p></details>
 <details><summary>排查一个不报错的维度问题</summary>
 <p>若任务奖励形状是 <code>[256]</code>，判别器输出是 <code>[256, 1]</code>，直接相加会广播成 <code>[256, 256]</code>。用 <code>squeeze(-1)</code> 只去掉最后一个长度为 1 的轴，再断言两边形状相等。用批量大小 1 复测，可以发现无参数 <code>squeeze()</code> 误删批次轴的问题。</p></details>

 <details><summary>MimicKit 也叫 AMP，为什么风格奖励能超过 1？</summary>
 <p>论文作者维护的 MimicKit 提供了另一种实现。打开<a href="${kit}mimickit/envs/amp_env.py#L67-L91">示范窗口采样</a>，按仿真时间间隔向前取历史，并用正运动学计算身体位置。<a href="${kit}data/envs/amp_steering_humanoid_env.yaml#L7-L13">转向示例</a>取 10 帧。<a href="${kit}mimickit/learning/amp_model.py#L29-L41">判别器最后一层</a>同样输出一个数，但这个数的含义变了。</p>
 <table><thead><tr><th>核对项</th><th>2021 论文</th><th>MimicKit 本例</th></tr></thead><tbody>
 <tr><td>拟合目标</td><td>最小二乘，标签 ±1</td><td><a href="${agent}#L224-L232">二元交叉熵</a>，标签 1 与 0</td></tr>
 <tr><td>输入梯度惩罚</td><td>示范侧</td><td><a href="${agent}#L166-L200">示范与策略两侧</a></td></tr>
 <tr><td>风格奖励</td><td>截断的二次函数</td><td><a href="${agent}#L241-L249">先过 Sigmoid，再算对数奖励</a></td></tr></tbody></table>
 <p>MimicKit 的原始输出 z 叫 logit。Sigmoid 函数 σ 把它压到 0 和 1 之间，作为示范的概率估计。这里的训练损失叫二元交叉熵，给正确来源的概率越小，损失越大。把奖励缩放系数记为 c。</p>
 <p><span data-tex="r^S=-c\log\!\left(\max\{1-\sigma(z),10^{-4}\}\right)"></span></p>
 <p><a href="${kit}data/agents/amp_task_humanoid_agent.yaml#L47-L54">任务配置</a>里 c = 2。z = 0 时得到 2 ln 2 ≈ 1.386，已经超过 1。移植时要一起核对输出、损失和奖励尺度。用课首的 0.75 去检验这份实现就会误判。</p></details>

 <h3>玄盾的奖励从哪里来？</h3>
 <p>打开 B93 的 <a href="${b93}utils/tracking_reward.py">tracking_reward</a>。找出 <code>motion_body_pos</code> 和 <code>action_rate_l2</code>，前者比较预测与对齐后的参考身体位置，后者计算相邻动作的变化量。各项按配置加权，最终乘以控制周期。这里直接使用参考目标，没有训练 AMP 判别器。</p>
 <p>接着读 <a href="${b93}learners/policy_learner.py">BpttPolicyLearner._train_batch</a>。从 <code>wm_env.step(actions)</code> 返回的奖励被加进 <code>ret</code>，策略损失对它求导。若照搬前面 PPO 的写法，把整个想象过程放进 <code>no_grad()</code>，就会切断策略依靠世界模型学习的路径。下一课先弄清 B93 的 Actor 到底接收了哪些输入。</p>
 <details><summary>自查练习 · AMP 训练时两类准确率一直接近 100%，先查哪里？</summary>
 <p>先让同一段示范分别经过两条特征处理路径，逐列对照。若只有角速度差一个固定倍数，检查采样周期与角度单位。若总在回合边界出现跳变，检查是否拼到了重置帧。若处理路径一致，再看采样覆盖、判别器学习速度和奖励分布。相反，两类都难分也可能是判别器没有学会，需同时检查速度误差、足滑和回放。</p></details>`,
 question:'采集时 D 给一次落脚打了 0 分，混合奖励为 0.775。训练 D 后，同一次落脚变成 −0.065 分。按论文算法 1，这批 PPO 怎么更新？',
 options:['用 −0.065 重算奖励和优势','沿用 0.775，用旧价值算优势，更新 Actor 和 Critic','用 0.775 作为判别器的训练标签，三张网一起反传'],correct:1,
 why:'采集时已经把混合奖励写进轨迹。真正终止且旧价值为 0.7 时，优势仍为 +0.075。判别器用示范与策略的来源标签单独训练，新分数在下次采集时才影响奖励。'
};

// A single bin of the least-squares fit with 30 demo transitions per 100.
// The two classes are averaged separately, as in the derivation.
export function ampPoint(d,n){
 const p=.3,q=n/100;
 const style=Math.max(0,1-.25*(d-1)**2);
 return {
  loss:p*(d-1)**2+q*(d+1)**2,
  next:d-.4*(2*p*(d-1)+2*q*(d+1)),
  best:(p-q)/(p+q),
  style,total:.4+.5*style
 };
}

export function mountAmp(host,signal){
 host.innerHTML=`
 <div class="amp-demo">
 <style>
 .amp-demo {color:var(--copy);font-variant-numeric:tabular-nums}
 .amp-demo .viz-head{color:var(--ink)}
 .amp-demo .amp-plot{width:100%;max-width:500px;display:block;margin:4px auto 0;overflow:visible}
 .amp-demo .amp-plot text{font-size:12px;fill:currentColor}
 .amp-demo .amp-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:9px 4px;background:var(--plate);text-align:center;border-radius:12px;font-size:13px}
 .amp-demo .amp-stats b{display:block;color:var(--ink);font-size:17px;line-height:1.45}
 .amp-demo .amp-stats b[data-fit]{color:var(--sm-blue)}
 .amp-demo .amp-stats b[data-style]{color:var(--positive)}
 .amp-demo .amp-controls{margin:11px 0 8px;display:grid;gap:14px;grid-template-columns:1fr 1fr}
 .amp-demo .amp-controls label{display:block;min-width:0}
 .amp-demo .amp-controls b{float:right;color:var(--sm-blue)}
 .amp-demo .amp-buttons{display:flex;align-items:center;justify-content:space-between;gap:7px;flex-wrap:wrap;margin:2px 0 10px}
 #smReader .amp-demo .amp-buttons button{min-height:40px;min-width:58px;padding:7px 10px;font-size:14px;border:1px solid var(--rule);border-radius:11px;font-weight:600}
 #smReader .amp-demo .amp-buttons [data-run]{background:#2059d8;color:#fff;border-color:transparent;min-width:80px}
 .amp-demo .amp-buttons span{font-size:13px;color:var(--muted)}
 .amp-demo .amp-caption{font-size:13px;text-align:center}
 .amp-demo .amp-caption b{color:var(--ember)}
 .amp-demo .amp-live{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 @media(max-width:540px){
 .amp-demo .amp-controls{grid-template-columns:1fr;gap:0;margin-bottom:3px}
 .amp-demo .amp-buttons{gap:4px}
 #smReader .amp-demo .amp-buttons button{min-width:50px}
 #smReader .amp-demo .amp-buttons [data-run]{min-width:60px}
 }
 @media(prefers-reduced-motion:no-preference){
 .amp-demo.running .amp-mark{transition:transform .24s ease-out}
 }
 </style>
 <div class="viz-head"><h2>判别器学会了，风格分会更高吗？</h2></div>
 <div class="viz-content">
 <p>从示范和机器人试走的录像里，各取 100 对相邻帧。某种落脚动作在示范里出现 30 次，在机器人试走里出现 10 次。按一次“单步”，看蓝点的误差和绿点的奖励各往哪边走。</p>
 <svg class="amp-plot" viewBox="0 0 352 184" role="img" aria-label="两幅曲线共用横轴 d。上图为这类片段的拟合损失，下图为对应的风格奖励。实线标出当前分数，虚线标出损失最小的位置。">
 <g fill="none" stroke="currentColor" stroke-opacity=".17">
 <path d="M42 12V71H338M42 96V155H338M42 12H338M42 96H338"/>
 <path d="M79 12V155M153 12V155M227 12V155M301 12V155" stroke-dasharray="2 4"/>
 </g>
 <g text-anchor="end">
 <text x="34" y="16" data-cap></text><text x="34" y="75">0</text>
 <text x="34" y="100">1</text><text x="34" y="159">0</text>
 </g>
 <text x="5" y="46" style="fill:var(--sm-blue)">损失</text>
 <text x="5" y="130" style="fill:var(--positive)">风格</text>
 <g text-anchor="middle">
 <text x="79" y="175">−1</text><text x="153" y="175">0</text><text x="227" y="175">1</text><text x="301" y="175">2</text><text x="337" y="175">d</text>
 </g>
 <g fill="none" stroke-width="2.2" stroke-linecap="round">
 <path data-loss-curve stroke="var(--sm-blue)"/>
 <path data-style-curve stroke="var(--positive)"/>
 </g>
 <path d="M0 6V156" data-best-line stroke="var(--ember)" stroke-dasharray="4 3" stroke-width="1.6"/>
 <path d="M0 6V156" class="amp-mark" data-score-line stroke="currentColor" opacity=".67"/>
 <g stroke="var(--surface)" stroke-width="1.8">
 <circle class="amp-mark" data-loss-dot r="5" fill="var(--sm-blue)"/>
 <circle class="amp-mark" data-style-dot r="5" fill="var(--positive)"/>
 </g>
 </svg>
 <p class="amp-caption">实线 d = <strong data-sd></strong>　<b>虚线 d* = <span data-best></span></b></p>
 <div class="amp-stats">
 <div>拟合损失<b data-fit></b></div><div>风格奖励<b data-style></b></div><div>混合奖励<b data-total></b></div>
 </div>
 <div class="amp-controls">
 <label>策略里出现几对 <b data-count></b><input type="range" min="0" max="100" step="1" value="10" aria-label="策略的 100 对帧中，这类落脚动作的数量" data-pairs></label>
 <label>初始分数 d <b data-init></b><input type="range" min="-1.5" max="2.5" step=".05" value="-.5" aria-label="初始判别器分数" data-d></label>
 </div>
 <div class="amp-buttons">
 <button type="button" data-run>播放</button>
 <button type="button" data-once>单步</button>
 <button type="button" data-reset>重置</button>
 <span data-counter></span>
 </div>
 <small>实验里只改这一类片段的分数 d。任务分固定为 0.8，与风格分各占一半。把策略数量调到 60 对，初始分数调到 0.5，再播放一次，观察误差和奖励会不会一起下降。</small>
 <span class="amp-live" role="status" aria-atomic="true"></span>
 </div></div>`;
 const el=s=>host.querySelector(s),$=key=>el('[data-'+key+']');
 const root=el('.amp-demo'),run=$('run'),once=$('once'),initial=$('d'),pairs=$('pairs');
 const x=d=>42+74*(d+1.5),yLoss=v=>71-59*v/cap,yStyle=v=>155-59*v;
 const curve=f=>Array.from({length:121},(_,i)=>{
  const d=-1.5+i/30;
  return (i?'L':'M')+x(d).toFixed(2)+' '+f(d).toFixed(2);
 }).join('');
 let d,n,cap,step,done,timer=null;
 function draw(){
  const {loss,best,style,total}=ampPoint(d,n);
  const mark=(key,y)=>$(key).style.transform='translate('+x(d)+'px,'+y+'px)';
  mark('score-line',0);mark('loss-dot',yLoss(loss));mark('style-dot',yStyle(style));
  $('sd').textContent=(Math.abs(d)<.0005?0:d).toFixed(3);
  $('best').textContent=best.toFixed(3);
  $('fit').textContent=loss.toFixed(4);
  $('style').textContent=style.toFixed(4);
  $('total').textContent=total.toFixed(4);
  $('counter').textContent='第 '+step+' 步';
  once.disabled=done;
 }
 function announce(){
  el('.amp-live').textContent='第 '+step+' 步，当前分数 '+$('sd').textContent+'，最优分数 '+$('best').textContent+'，损失 '+$('fit').textContent+'，风格奖励 '+$('style').textContent+'，混合奖励 '+$('total').textContent;
 }
 function pause(){
  clearInterval(timer);timer=null;
  root.classList.remove('running');
  run.textContent=done?'重播':'播放';
 }
 function reset(){
  step=0;done=false;pause();d=+initial.value;n=+pairs.value;
  $('init').textContent=d.toFixed(2);$('count').textContent=n+' 对';
  cap=Math.ceil(Math.max(ampPoint(-1.5,n).loss,ampPoint(2.5,n).loss));
  $('cap').textContent=cap;
  $('loss-curve').setAttribute('d',curve(v=>yLoss(ampPoint(v,n).loss)));
  $('best-line').setAttribute('transform','translate('+x(ampPoint(d,n).best)+' 0)');
  draw();announce();
 }
 function update(){
  d=ampPoint(d,n).next;step++;
  done=Math.abs(d-ampPoint(d,n).best)<.00001||step>=50;
  draw();if(done)pause();
  if(!timer)announce();
 }
 function toggle(){
  if(timer){pause();announce();return}
  if(done)reset();
  root.classList.add('running');run.textContent='暂停';
  timer=setInterval(update,365);
 }
 const on=(target,event,fn)=>target.addEventListener(event,fn,{signal});
 on(run,'click',toggle);
 on(once,'click',()=>{pause();update()});
 on($('reset'),'click',reset);
 on(initial,'input',reset);on(pairs,'input',reset);
 on(document,'visibilitychange',()=>{if(document.hidden)pause()});
 signal.addEventListener('abort',pause,{once:true});
 $('style-curve').setAttribute('d',curve(v=>yStyle(ampPoint(v,0).style)));
 reset();
}
