// The 2021 objective and the authors' later implementation use different rewards.
const paper='https://xbpeng.github.io/projects/AMP/AMP_2021.pdf';
const kit='https://github.com/xbpeng/MimicKit/blob/f4f3203cea51336572c70b9b126fcf899878858a/';
const agent=kit+'mimickit/learning/amp_agent.py';
const b93='https://github.com/luckyeven/supermimic/blob/d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0/src/supermimic/';

export const amp={
 title:'AMP 判别器',
 summary:'两台机器人都走到了指定速度，一台却拖着脚。用相邻两帧训练一个判别器，看看它怎样给 PPO 提供风格奖励。',
 html:String.raw`
 <h3>走得准，为什么还会拖脚？</h3>
 <p>给机器人下达 0.4 m/s 的前进指令。假设奖励只衡量机身速度，一个策略交替抬脚，另一个靠小幅蹭地前进。只要速度一样，这一项就给它们相同的分数。要让机器人走得像示范，可以把手里一批自然步态交给第三张网络。</p>
 <p><b>AMP（Adversarial Motion Priors，对抗式动作先验）</b>让判别器 D 学会区分两种来源。一种是动作库里截出的短片段，另一种是策略控制仿真机器人走出来的片段。判别器越容易认出某种动作来自策略，策略靠这种动作获得的风格奖励通常越低。策略改变了走法，判别器又要重新学习两边的差异。</p>
 <table><thead><tr><th>网络</th><th>输入</th><th>训练时要答的问题</th></tr></thead>
 <tbody><tr><td>Actor</td><td>当前观测、任务指令</td><td>下一个动作从什么分布采样？</td></tr>
 <tr><td>Critic</td><td>状态信息、任务指令</td><td>从这里开始，混合奖励的折扣和预计有多少？</td></tr>
 <tr><td>判别器 D</td><td>一段已经发生的运动</td><td>这段运动在示范和策略里，哪边更常见？</td></tr></tbody></table>
 <p>即使判别器给了高分，也不能据此确认左脚恰好在第 95 帧落地。原版 AMP 没有按指定动作和时刻逐帧对齐。需要按时完成起跳、摆腿、落地时，参考轨迹跟踪会直接约束这些时刻。后面玄盾 B93 采用的就是跟踪任务。</p>

 <h3>把一段落脚动作变成一行输入</h3>
 <p>动捕通常没有记录驱动器发出的动作命令。<a href="${paper}#page=5">原论文第 5 节</a>用动作前后的两个状态构成样本。记提取特征的函数为 Φ，方括号表示按列拼接。</p>
 <p><span data-tex="x_t=[\Phi(s_t),\Phi(s_{t+1})]"></span></p>
 <p>沿用课程的 50 Hz 时间轴。假设左膝角度从 0.60 rad 变到 0.64 rad，20 ms 内平均角速度就是 2 rad/s。把两帧倒过来，角速度会变成 −2 rad/s。两段动作包含相同的两张照片，关节运动方向却正好相反。保留顺序，再显式提供速度，能让判别器同时检查姿态和变化。</p>
 <p>下面用 31 个单轴关节设计一份教学输入。它便于和前面的动作库对照，<b>玄盾训练库没有这张 AMP 网络</b>。原文对球关节采用两个三维方向向量编码旋转，本例改用各铰链在连续工作区间内的角度。</p>
 <table><thead><tr><th>每帧特征</th><th>维度</th><th>检查方法</th></tr></thead><tbody>
 <tr><td>骨盆线速度和角速度</td><td>3 + 3</td><td>用机身朝向坐标系表示，保留转向角速度。</td></tr>
 <tr><td>关节角及角速度</td><td>31 + 31</td><td>参考与仿真使用相同的轴序、零位、正方向和单位。</td></tr>
 <tr><td>双手与双脚的位置</td><td>4 × 3</td><td>用正运动学算出四个点，减去骨盆位置再旋转。</td></tr></tbody></table>
 <p>设 R 为从朝向坐标系转到世界系的旋转矩阵，竖轴沿世界向上，前轴取骨盆前向在水平面的投影并归一化。转置把世界向量转回局部。以下两式分别给出左脚位置和骨盆速度。</p>
 <p><span data-tex="p^H_f=R^\top(p^W_f-p^W_{\rm pelvis}),\quad v^H_{\rm pelvis}=R^\top v^W_{\rm pelvis}"></span></p>
 <p>为什么速度没有减位置？位置随坐标原点移动，速度向量这里只换表达方向。让整段步态平移 2 m，再绕竖轴旋转 90°，相应地旋转速度。重新提取的局部特征应当基本相同。做一次这样的测试，常能找出坐标变换的方向错误。</p>
 <p>每帧 80 维，一对 160 维。取 256 对得到 <code>[256, 160]</code>。不要把只在仿真侧存在的速度指令、上次控制量或动作文件编号塞进来，否则网络可能凭某一列就猜中来源。</p>

 <h3>从两批样本到一个分数</h3>
 <ol><li><b>示范批。</b>先选同一个动作片段内的相邻帧，再打乱帧对。原始动捕若为 100 Hz，50 Hz 策略每步对应动捕的两个采样间隔。先统一采样周期，再比较运动。</li>
 <li><b>策略批。</b>取同一环境的一次真实仿真转移。若框架在跌倒时自动重置，取重置前的终止观测，拿不到就丢弃这一对。跌倒姿态和新回合站姿拼在一起，会制造瞬间起身的假数据。</li>
 <li><b>共用处理。</b>两批使用相同的特征函数与归一化统计。先按通道检查单位、均值和方差，尤其留意用差分得到的示范速度和仿真器直接给出的速度是否存在时间偏移。</li></ol>
 <p>参照<a href="${paper}#page=7">论文的双隐藏层设计</a>，取 160 → 1024 → 512 → 1。两个隐藏层使用 ReLU，末层为线性层。把每条输入写成列向量，前向计算分三步。</p>
 <p><span data-tex="h_1=\max(0,W_1x+b_1),\quad h_2=\max(0,W_2h_1+b_2)"></span></p>
 <p><span data-tex="D_\psi(x)=w_3^\top h_2+b_3"></span></p>
 <p>第一层的矩阵是 1024 × 160。一个隐藏单元可以同时读取前一帧的膝角和后一帧的足端位置，再由后一层组合多种运动特征。256 条输入得到 <code>[256, 1]</code>，每条只有一个分数。ψ 代表判别器自己的权重和偏置。下面的最小二乘版本允许输出负数，末端不接 Sigmoid。</p>
 <details><summary>算一算，三层共有多少可训练参数？</summary>
 <p>每个输出单元有一行权重和一个偏置。三层分别是 161 × 1024 = 164,864，1025 × 512 = 524,800，513 × 1 = 513，共 690,177 个。若只把时间窗口从 2 帧加到 4 帧，第一层多出 160 × 1024 个权重。</p></details>

 <h3>从最小二乘推导判别器分数</h3>
 <p>把示范标成 +1，策略标成 −1。每一批先各自取平均，再相加。用 M、P 分别表示示范与策略的特征分布，<a href="${paper}#page=5">式（6）</a>给出了下面的拟合目标。</p>
 <p><span data-tex="L_{\rm fit}=\mathbb E_{x\sim M}(D_\psi(x)-1)^2+\mathbb E_{x\sim P}(D_\psi(x)+1)^2"></span></p>
 <p>先做个小实验。只看“脚尖略微抬起后落地”这一类相似的帧对。每边各抽 100 对，示范中有 30 对，策略中有 10 对。假设这一类都输出同一个分数 d，且能独立调整。记它在两边的频率为 p 和 q，其他类别的损失先放一边。</p>
 <p><span data-tex="\ell(d)=p(d-1)^2+q(d+1)^2"></span></p>
 <p>改变 d，两边的误差会同时变化。分别对两个平方项求导，再令总导数为零。</p>
 <p><span data-tex="\ell'(d)=2p(d-1)+2q(d+1)=0"></span></p>
 <p><span data-tex="d^*=\frac{p-q}{p+q},\qquad \ell''(d)=2(p+q)>0"></span></p>
 <p>只要两边合计出现过这种动作，二阶导数就为正，这个驻点就是最小值。代入 0.30 和 0.10，得到 0.50。若两边都占 30%，答案为 0。判别器对这种动作找不到来源上的优势。若两边都没出现，数据无法确定这里该打几分。</p>
 <p>回到课首，按一次“单步”。从 d = −0.5 出发，导数为 −0.8，学习率取 0.4，下一步就是 −0.5 − 0.4 × (−0.8) = −0.18。再播放，让分数靠近 0.5。把策略样本数调到 60，观察最优值为什么变成负数。</p>
 <aside>这个推导假设每类分数可以独立拟合，忽略了正则项。真正的网络共享参数，回放池还混合了不同阶段的策略。动画中的最优值只用于理解损失函数。</aside>

 <h3>判别器打了零分，策略能拿多少奖励？</h3>
 <p>原论文希望最像示范的目标分数 +1 对应奖励 1，目标分数 −1 对应奖励 0。取一条顶点在 (1, 1) 的抛物线。</p>
 <p><span data-tex="r^S(d)=1-c(d-1)^2,\quad 0=1-c(-1-1)^2\Rightarrow c=\tfrac14"></span></p>
 <p>网络可能超出训练标签的范围，因此再把负奖励截到零。按<a href="${paper}#page=5">式（4）和式（7）</a>混合任务奖励与风格奖励。</p>
 <p><span data-tex="r^S=\max\{0,1-\tfrac14(d-1)^2\},\quad r=w_G r^G+w_S r^S"></span></p>
 <p>课首把任务分设为 0.8，权重各为 0.5。当 d = 0 时，风格分为 0.75，总分为 0.775。把 d 手动调到 0.5 和 1.5，两次风格分都是 0.9375。线性输出超过 1 后，分数越大，奖励反而越低。</p>
 <details><summary>为什么有时风格奖励上升，速度跟踪却变差？</summary>
 <p>假设 A 的任务分和风格分是 0.9、0.4，B 是 0.6、0.9。按相同权重，B 以 0.75 超过 A 的 0.65。把任务权重改为 0.8、风格权重改为 0.2，A 以 0.8 超过 B 的 0.66。实际调参先检查两项的数值范围，再看各自加权后的贡献。若示范里没有慢走，单纯提高风格权重还可能鼓励机器人走得过快。</p></details>

 <h3>让相近的示范得到相近的分数</h3>
 <p>左脚抬高 1 mm，若判别器就从接近 +1 跳到 −1，策略得到的反馈会很不稳定。小扰动 Δx 对分数的影响可以用一阶展开估计，再用柯西不等式给出一阶项的上界。</p>
 <p><span data-tex="D(x+\Delta x)-D(x)\approx\nabla_x D(x)^\top\Delta x"></span></p>
 <p><span data-tex="|\nabla_x D(x)^\top\Delta x|\leq\|\nabla_x D(x)\|_2\|\Delta x\|_2"></span></p>
 <p>于是<a href="${paper}#page=6">原文式（8）</a>在示范样本上惩罚输入梯度的平方范数，降低局部敏感度。它不保证远离示范的区域也平滑。</p>
 <p><span data-tex="L_D=L_{\rm fit}+\frac{w_{\rm gp}}2\mathbb E_{x\sim M}\|\nabla_x D_\psi(x)\|_2^2"></span></p>
 <p>先对输入 x 求导，得到每个特征影响分数的程度。再把这项惩罚连同拟合误差对网络参数 ψ 求导。第二次求导需要保留第一次求导的计算图，下面的 <code>create_graph=True</code> 就用在这里。</p>

 <h3>用 PyTorch 跑一次判别器更新</h3>
 <p>下面是按 2021 年论文公式写的独立练习。用合成张量核对维度、梯度和标签，不依赖仿真器。实际训练时，把两个随机批次换成上面处理好的示范与策略帧对。梯度惩罚系数取<a href="${paper}#page=17">论文表 4</a>的 10。</p>
 <pre data-lang="Python"><code>import torch
from torch import nn

torch.manual_seed(7)
D = nn.Sequential(
    nn.Linear(160, 1024), nn.ReLU(),
    nn.Linear(1024, 512), nn.ReLU(),
    nn.Linear(512, 1)
)
opt = torch.optim.SGD(D.parameters(), lr=1e-5)
demo = torch.randn(256, 160).requires_grad_(True)
policy = torch.randn(256, 160).detach()

dm = D(demo).squeeze(-1)
dp = D(policy).squeeze(-1)
fit = (dm - 1).square().mean() + (dp + 1).square().mean()
grad, = torch.autograd.grad(dm.sum(), demo, create_graph=True)
gp = grad.square().sum(-1).mean()
loss = fit + (10 / 2) * gp

def style(d):
    return (1 - 0.25 * (d - 1).square()).clamp_min(0)

# 先记下这批策略的奖励，再更新判别器
with torch.no_grad():
    reward = 0.5 * 0.8 + 0.5 * style(dp)
    check = style(torch.tensor([-1., 0., 0.5, 1.]))
    print(check.tolist())

opt.zero_grad()
loss.backward()
opt.step()
assert grad.shape == (256, 160)
assert reward.shape == (256,) and not reward.requires_grad
print(sum(p.numel() for p in D.parameters()))</code></pre>
 <p>应看到 <code>[0.0, 0.75, 0.9375, 1.0]</code> 和 <code>690177</code>。这里两批随机输入来自同一分布，单步运行只能验证计算流程。<code>dm.sum()</code> 把输出变成标量，这张网络各行独立，每一行的输入梯度就只来自它自己的分数。</p>
 <details><summary>排查一个不报错的维度问题</summary>
 <p>若任务奖励形状是 <code>[256]</code>，判别器输出是 <code>[256, 1]</code>，直接相加会广播成 <code>[256, 256]</code>。用 <code>squeeze(-1)</code> 只去掉最后一个长度为 1 的轴，再断言两边形状相等。用批量大小 1 复测，可以发现无参数 <code>squeeze()</code> 误删批次轴的问题。</p></details>

 <h3>三张网络各自沿哪条路径更新？</h3>
 <ol><li><b>采集。</b>用旧策略跑一批新轨迹，保存观测、动作、旧对数概率、价值、任务奖励、终止标记和连续帧特征。</li>
 <li><b>打分。</b>固定判别器和归一化统计，给这批策略帧对计算风格奖励。混合任务奖励后再算 GAE 和价值目标。同一批 PPO 重复训练时，沿用这次算出的奖励与优势。</li>
 <li><b>更新 Actor 和 Critic。</b>Actor 用概率比和优势构造裁剪目标，Critic 拟合回报。奖励以数值参与计算。这里无需对判别器或产生这段动作的仿真过程反传。</li>
 <li><b>更新判别器。</b>把策略片段加入专用回放池，从池中抽取负样本，配上新抽取的示范正样本，最小化上面的损失。旧片段帮助它记住过去的走法。下一轮重新采集 PPO 轨迹。</li></ol>
 <p>假设两次动作的任务分相同，但风格分分别为 0.75 和 0.25，等权时即时奖励相差 0.25。若当前价值、下一拍价值和终止条件也相同，两次 TD 残差就相差 0.25。这个差异会进入优势，进而影响 PPO 调整动作概率的方向。仅凭风格分高低，还无法确定最终优势的正负。</p>

 <h3>读开源代码时先核对损失和奖励</h3>
 <p>论文作者维护的 MimicKit 提供了另一种实现。打开<a href="${kit}mimickit/envs/amp_env.py#L67-L91">示范窗口采样</a>，按仿真时间间隔向前取历史，并用正运动学计算身体位置。<a href="${kit}data/envs/amp_steering_humanoid_env.yaml#L7-L13">转向示例</a>取 10 帧。<a href="${kit}mimickit/learning/amp_model.py#L29-L41">判别器最后一层</a>同样输出一个数，但这个数的含义变了。</p>
 <table><thead><tr><th>核对项</th><th>2021 论文</th><th>MimicKit 本例</th></tr></thead><tbody>
 <tr><td>拟合目标</td><td>最小二乘，标签 ±1</td><td><a href="${agent}#L224-L232">二元交叉熵</a>，标签 1 与 0</td></tr>
 <tr><td>输入梯度惩罚</td><td>示范侧</td><td><a href="${agent}#L166-L200">示范与策略两侧</a></td></tr>
 <tr><td>风格奖励</td><td>截断的二次函数</td><td><a href="${agent}#L241-L249">先过 Sigmoid，再算对数奖励</a></td></tr></tbody></table>
 <p>记 MimicKit 输出的 logit 为 z，缩放系数为 c，可以把代码写成下面的公式。</p>
 <p><span data-tex="r^S=-c\log\!\left(\max\{1-\sigma(z),10^{-4}\}\right)"></span></p>
 <p><a href="${kit}data/agents/amp_task_humanoid_agent.yaml#L47-L54">任务配置</a>里 c = 2。z = 0 时得到 2 ln 2 ≈ 1.386，已经超过 1。移植时要一起核对输出、损失和奖励尺度。用课首的 0.75 去检验这份实现就会误判。</p>

 <h3>回到玄盾，找出真正的奖励来源</h3>
 <p>打开 B93 的 <a href="${b93}utils/tracking_reward.py">tracking_reward</a>。找出 <code>motion_body_pos</code> 和 <code>action_rate_l2</code>，前者比较预测与对齐后的参考身体位置，后者计算相邻动作的变化量。各项按配置加权，最终乘以控制周期。这里直接使用参考目标，没有训练 AMP 判别器。</p>
 <p>接着读 <a href="${b93}learners/policy_learner.py">BpttPolicyLearner._train_batch</a>。从 <code>wm_env.step(actions)</code> 返回的奖励被加进 <code>ret</code>，策略损失对它求导。若照搬前面 PPO 的写法，把整个想象过程放进 <code>no_grad()</code>，就会切断策略依靠世界模型学习的路径。下一课先弄清 B93 的 Actor 到底接收了哪些输入。</p>
 <details><summary>自查练习 · AMP 训练时两类准确率一直接近 100%，先查哪里？</summary>
 <p>先让同一段示范分别经过两条特征处理路径，逐列对照。若只有角速度差一个固定倍数，检查采样周期与角度单位。若总在回合边界出现跳变，检查是否拼到了重置帧。若处理路径一致，再看采样覆盖、判别器学习速度和奖励分布。相反，两类都难分也可能是判别器没有学会，需同时检查速度误差、足滑和回放。</p></details>`,
 question:'动作库和判别器的策略回放池中，某类落脚片段都占 30%。按课首的最小二乘模型，最优分数和风格奖励各是多少？',
 options:['分数 1，风格奖励 1','分数 0，风格奖励 0.75','分数 0，风格奖励 0'],correct:1,
 why:'两边频率相等，最优分数为 (0.3 − 0.3) / 0.6 = 0。代入原论文的奖励函数得到 1 − 0.25 × (0 − 1)² = 0.75。'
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
 <p>两边各取 100 对相邻帧。示范里有 30 对出现同一种落脚动作。先播放，再把策略数量调到 60 对、初始分数调到 0.5，重新播放。</p>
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
 <small>每步只调整这类片段的分数，学习率 0.4。任务分固定为 0.8，与风格分各占一半。示例使用论文公式，未运行机器人训练。</small>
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
