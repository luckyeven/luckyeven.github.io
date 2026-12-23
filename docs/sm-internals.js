// Source excerpts from luckyeven/supermimic at d7666ed. Common indentation
// removed for display. Explanations and standalone exercises are original.
// Copyright 2026 The SuperMimic Authors. Apache-2.0, license included below.
const base='https://github.com/luckyeven/supermimic/blob/d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0/';
const src=base+'src/supermimic/';
const paper='https://arxiv.org/pdf/2610.28480v3';
const runner=src+'runners/supermimic_runner.py';
const policy=src+'learners/policy_learner.py';
const learner=src+'learners/wm_learner.py';
const rep=src+'representations.py';
const env=src+'envs/world_model_env.py';
const models=src+'models.py';
const credit=`<p><small>本节源码节选自玄盾训练库，省略外围代码和公共缩进。© 2026 The SuperMimic Authors · <a href="${base}LICENSE">Apache 2.0</a></small></p>`;

export const internals=[
String.raw`<h3>用源码追踪两次拼接</h3>
<p>读 <a href="${models}#L190-L203">MultiEncoderAE.forward 第 190–203 行</a> 时，先看 <code>dim</code>。设一个批次有 64 个环境，每行对应一台模拟机器人。下面三行决定了哪两组量放在同一行。</p>
<pre data-lang="Python · models.py L201–203"><code>z = torch.cat([torch.tanh(eo) for eo in enc_outs], dim=0)
history_n = self.obs_normalizer(obs_td["history"])
return self.decoder(torch.cat([z, history_n.flatten(start_dim=1)], dim=-1))</code></pre>
<ol><li><b>先按行接。</b>一个任务用一个编码器。<a href="${base}checkpoints/latest/config.json#L77-L80">这份配置</a>把全部样本分给 <code>motion</code>，<code>velocity</code> 的行数为 0。循环跳过空任务，得到一块 [64, 32]。即使将来分别有 48 行和 16 行，沿第 0 维接起来仍是 [64, 32]。</li>
<li><b>再按列接。</b><code>history_n</code> 形状是 [64, 1, 103]。从第 1 维开始展平，保留环境索引，得到 [64, 103]。与目标编码沿末维拼接，得到 [64, 135]。同一行的目标和身体必须来自同一个环境。</li></ol>
<p>令 g 是未来动作，o 是当前观测，横线表示各自归一化后的值。把编码器、解码器写成 E 和 D，整条策略可以压缩成两式。</p>
<p><span data-tex="u=E(\bar g),\qquad z=\tanh(u)"></span></p>
<p><span data-tex="a=D([z,\bar o])"></span></p>
<p>给两台机器人相同的目标向量，一台左膝已弯，一台还伸直。它们得到相同的 z，解码器仍能通过各自的观测给出不同动作。反过来，同样的站姿换成后退目标，变化先出现在 z。32 个数一起描述任务，不要求第 3 项就代表左膝。</p>
<details><summary>为什么只有 z 经过 tanh？</summary>
<p>它把各任务的编码限制在同一个范围内。由 <span data-tex="\tanh u=(e^{2u}-1)/(e^{2u}+1)"></span> 对分式求导，整理得到</p>
<p><span data-tex="\frac{dz}{du}=\frac{4e^{2u}}{(e^{2u}+1)^2}=1-z^2"></span></p>
<p>第一个编码分量 z ≈ −0.108695 时，局部斜率约 0.988。若 z = 0.99，斜率只有 0.0199。解码器往这个通道传回同样大的梯度，后一种情况下编码器收到的信号更小。可统计每一列有多少样本落入饱和区，再检查目标归一化。若在 31 维动作后另加 tanh，则会改变已经训练好的关节目标，例如左膝指令 0.810 会变成约 0.670。</p></details>
<h3>翻开权重，认出三个网络</h3>
<p>只拿到一份 <code>latest.pt</code>，怎么判断找到了哪个网络？先看首尾两个矩阵。PyTorch 把线性层的权重存成 [输出宽度, 输入宽度]。<a href="${src}runners/local_session.py#L126-L145">存档代码</a>把 Actor、Critic 和世界模型分别保存。在仓库根目录用装有 PyTorch 的环境运行这个检查，不需要启动仿真。</p>
<pre data-lang="Python · 独立检查"><code>import torch
ck = torch.load("checkpoints/latest/latest.pt",
                map_location="cpu", weights_only=True)
parts = [
    ("目标编码", ck["actor"], "encoders.motion."),
    ("动作解码", ck["actor"], "decoder."),
    ("状态估值", ck["critic"], ""),
    ("动力学", ck["world_model"]["dynamics"], "mlp."),
]
for name, weights, prefix in parts:
    layer = {k: v for k, v in weights.items() if k.startswith(prefix)}
    matrices = [tuple(v.shape) for k, v in layer.items()
                if k.endswith("weight") and v.ndim == 2]
    print(name, matrices, sum(v.numel() for v in layer.values()))</code></pre>
<table><thead><tr><th>模块</th><th>第一块矩阵</th><th>最后一块</th><th>参数量</th></tr></thead><tbody>
<tr><th scope="row">目标编码</th><td>[512, 710]</td><td>[32, 128]</td><td>534,176</td></tr>
<tr><th scope="row">动作解码</th><td>[512, 135]</td><td>[31, 128]</td><td>239,647</td></tr>
<tr><th scope="row">状态估值</th><td>[256, 817]</td><td>[1, 128]</td><td>243,201</td></tr>
<tr><th scope="row">动力学</th><td>[512, 138]</td><td>[37, 256]</td><td>477,221</td></tr>
</tbody></table>
<p><a href="${models}#L31-L43">build_mlp</a> 在每个隐藏层放 Linear、LayerNorm、GELU。输入宽度 m、输出宽度 n 时，隐藏层共有 <span data-tex="mn+n+2n"></span> 个参数，最后的线性层只有 <span data-tex="mn+n"></span> 个。按层求和就得到上表。表内只数选中模块的参数，不含归一化统计和未参与本次跟踪的速度编码器。</p>
<p>再看 <a href="${env}#L138-L143">Critic 的拼接</a>和<a href="${runner}#L377-L386">创建过程</a>。Critic 直接看完整目标，没有复用 Actor 的 z，也没拼上一拍动作。把 72 换成 103，会多出 31 列。若摩擦改变，Critic 可根据上下文调低预期回报，即使此刻 Actor 看到的观测还没变。<a href="${base}scripts/b93_play_policy.py#L91-L125">本地 Play</a> 只取第一、二行的两张网络及其归一化统计。</p>
<details><summary>论文里的多任务接口在玄盾上启用了吗？</summary>
<p><a href="${paper}#page=15">原论文表 A.4</a> 给运动和速度指令安排不同的编码器，解码器使用 10 帧观测。<a href="${src}tasks/task_spec.py#L196-L212">玄盾训练库</a>也创建两种任务，但这里仅运动跟踪分到样本，历史长度为 1。配置中的 <code>latent_bc_weight = 0.1</code> 只约束非主任务的编码。<a href="${models}#L218-L231">辅助损失</a>遇到主任务和空任务会跳过，因此这一项为零。看到速度编码器的权重键，不能据此认定该策略学过速度命令。</p>
<p>上一课的 AMP 从运动样本学出风格打分。这里用参考姿态和速度直接计算跟踪奖励，训练中没有调用 AMP 判别器。Actor 直接给出 31 个指令，更新时也没有 PPO 的概率比。两种方法是理解这条训练路径的对照。</p></details>
${credit}`,
String.raw`<h3>世界模型究竟学了哪一部分？</h3>
<p>把机器人沿平地平移一米，关节状态、姿态、控制和接触条件都不变。下一拍速度该变吗？在均匀地面上，两次运动的局部规律相同。<a href="${rep}#L383-L416">GenCoordRepresentation</a> 把 75 维仿真记录转换成两份相互关联的数据。72 维局部状态保留高度、重力方向、机身速度和关节信息。7 维辅助状态保留世界坐标下的位置与四元数。它们有重叠，不能简单相加来计算自由度。</p>
<p>打开 <a href="${models}#L82-L98">Dynamics.forward</a>。先找出只有网络才能确定的量，再看物理公式接手的位置。</p>
<pre data-lang="Python · models.py L93–98"><code>state_norm = self.state_normalizer(rep_state)
action_norm = self.action_normalizer(self.proc(action))
x = torch.cat([state_norm, action_norm, sim_ctx], dim=-1)
with torch.autocast("cuda", torch.bfloat16, enabled=x.is_cuda):
  prediction = self.mlp(x).float()
return self._apply_prediction(aux_state, rep_state, prediction, self.dt)</code></pre>
<ol><li><b>准备网络输入。</b>先按关节把动作缩放、加上零位，随后才归一化。<a href="${src}sim_context.py#L156-L191">sim_ctx</a> 读出时已按随机化范围的中点和尺度换算。这里不再把它当作关节角处理。辅助位姿没有进入 138 维输入。</li>
<li><b>预测速度变化。</b>三个隐藏层依次有 512、512、256 个单元，每层依次做线性变换、层归一化和 GELU。末层线性输出 37 个量。输入中没有动作名称，因此行走、转弯和起身的仿真数据都能用来校正同一套动力学参数。</li>
<li><b>积分与观测。</b><a href="${rep}#L435-L467">积分函数</a>更新关节和根位姿，并由新姿态重算重力方向。<a href="${rep}#L326-L340">观测函数</a>在当前配置下把新状态与本次动作拼成下一拍的 103 维输入。</li>
<li><b>打分与终止。</b><a href="${env}#L99-L130">WorldModelEnv.step</a> 用正运动学算出各连杆的位姿、速度，代入<a href="${src}utils/tracking_reward.py#L68-L92">跟踪奖励</a>，再计入分阶段动作代价。<a href="${env}#L145-L164">终止概率</a>由根高度和倾斜偏差计算。这里没有额外的奖励网络或终止分类器。</li></ol>
<aside><b>把论文的符号对应到实现。</b><a href="${paper}#page=5">原论文式 (1)</a> 允许状态、奖励、观测和终止都参与监督，并注明解析计算的部分省去对应损失。这个版本只优化积分后的状态误差。论文表 A.4 的动力学隐藏层为 2048、2048、2048，玄盾使用<a href="${src}scripts/train_b93.py#L146-L166">本地训练入口指定的较小网络</a>。按这份配置复算时，以实际构造的网络为准。</aside>
<h3>沿着七次预测找到监督信号</h3>
<p>设一个小批次有 B 条窗口。<a href="${learner}#L108-L136">训练入口</a>从 <code>[B, 8, 75]</code> 的状态中取第 0 行作时间起点，取同一行的仿真上下文。动作张量为 <code>[B, 8, 31]</code>。下面的循环里，哪个变量一直从日志读取？哪个变量每次由模型重写？</p>
<pre data-lang="Python · wm_learner.py L163–166"><code>for k in range(actions.shape[1] - 1):
  aux, rep_state = self.dynamics(rep_state, actions[:, k], aux, sim_ctx)
  pred_rep_states.append(rep_state)
  pred_aux_states.append(aux)</code></pre>
<p><a href="${learner}#L145-L167">这四行</a>始终读取 <code>actions[:, k]</code>，但把模型刚预测的 <code>rep_state</code> 和 <code>aux</code> 传回下一步。堆叠后两者分别为 [B, 7, 72] 和 [B, 7, 7]。对照值从原日志的 <code>[:, 1:]</code> 取，和预测逐项对齐。第 7 步的损失会通过中间状态回到第 1 步，七次使用的动力学网络共享参数。若每次塞回日志里的真实状态，训练就退化成七次独立的单步拟合。</p>
<p>为什么前面算出 37 个输出，最后却按 74 列打分？<a href="${rep}#L482-L491">loss_blocks</a> 比较积分后的四组数据。末速度增量只在内部传递。根速度影响未来的位姿，但损失中没有单独的根速度项。</p>
<table><thead><tr><th>比较量</th><th>列数</th><th>名义误差尺度</th><th>日志字段</th></tr></thead><tbody>
<tr><th scope="row">根位置</th><td>3</td><td>0.01 m</td><td>Loss/root_pos</td></tr>
<tr><th scope="row">根旋转矩阵除以 √2</th><td>9</td><td>0.02，按小角度近似</td><td>Loss/root_ori</td></tr>
<tr><th scope="row">关节角</th><td>31</td><td>0.10 rad</td><td>Loss/joint_pos</td></tr>
<tr><th scope="row">关节角速度</th><td>31</td><td>3.14 rad/s</td><td>Loss/joint_vel</td></tr>
</tbody></table>
<p>设第 g 组有 n<sub>g</sub> 列，误差尺度为 s<sub>g</sub>。先对样本、时间和该组各列的误差平方求平均，记为 M<sub>g</sub>。每组除以尺度平方，把单位消掉。要让每一列拥有相同的基础权重，就把组平均乘回列数，再除以总列数。</p>
<p><span data-tex="\mathcal L_{\rm WM}=\frac{1}{74}\sum_g n_g\frac{M_g}{s_g^2}"></span></p>
<p>对照<a href="${learner}#L176-L191">损失代码</a>，<code>group_mse</code> 存放各组未缩放的均方误差，<code>weights</code> 是尺度平方的倒数。假设所有窗口中只有左膝持续多预测 0.01 rad，那么 <code>Loss/joint_pos</code> 为 0.01² / 31，<code>Loss/state</code> 为 (0.01 / 0.10)² / 74 ≈ 0.000135。若只在最后一步有这项偏差，再除以 7。</p>
<details><summary>旋转矩阵为什么要除以 √2？</summary>
<p>四元数 q 和 −q 表示同一姿态，直接相减可能惩罚完全相同的方向。<a href="${rep}#L130-L137">根姿态损失</a>先把它们转换成旋转矩阵。令预测矩阵和真值矩阵之间的夹角为 θ，利用旋转矩阵的正交性展开平方和。</p>
<p><span data-tex="\tfrac12\|\hat R-R\|_F^2=3-\operatorname{tr}(\hat R^\top R)"></span></p>
<p>从相对旋转的轴方向看，一条轴保持不动，垂直平面内转过 θ。因此迹是 1 + 2 cos θ。代回上式得到</p>
<p><span data-tex="2(1-\cos\theta)\approx\theta^2"></span></p>
<p>这是九项的平方和。日志取九列平均，因此小角度下，从 <code>Loss/root_ori</code> 估算角度均方根要先乘 9 再开方。90° 时左边只有 2，角度平方约为 2.47，大角度要回到旋转本身算夹角。</p></details>
<details><summary>独立算例 · 复算 Loss/state 和左膝的梯度</summary>
<p>只保留最后一拍左膝误差 e。前六步全对，e = 0.01 rad。沿着归一化平方损失求导，得到该项对末端角度的梯度。</p>
<p><span data-tex="\frac{\partial L}{\partial \hat q}=\frac{2e}{7\cdot74\cdot0.1^2}"></span></p>
<pre data-lang="Python · 独立算例"><code>def loss(e):
    return (e / 0.1)**2 / (7 * 74)

e, h = 0.01, 1e-6
slope = (loss(e + h) - loss(e - h)) / (2*h)
print(round(loss(e), 8), round(slope, 8))
print(round(slope * 0.02 * 9/16, 8))</code></pre>
<p>依次得到 0.00001931、0.003861 和 0.00004344。最后一项把梯度乘上 9/16 积分式中速度增量的系数，只表示末角这一条路径对末步速度增量的贡献。训练时还要把关节速度等其他路径的贡献相加，再继续传到 MLP 的参数。</p></details>
${credit}`,
String.raw`<h3>同一条轨迹，为什么要存两份？</h3>
<p>在 <a href="${policy}#L99-L126">_train_batch</a> 里找 <code>detach()</code>。第一次读到这里，很容易怀疑上面推导的多步梯度已经被截断。把目光从存入列表的对象移到累积回报 <code>ret</code> 上。</p>
<pre data-lang="Python · policy_learner.py L108–115"><code>next_obs, reward, term_prob = self.wm_env.step(actions)
step = {"critic": obs["critic"], "reward": reward, "done": term_prob}
rollout.append(TensorDict(step, batch_size=reward.shape).detach())
ret = ret + cfg.gamma**t * survival * reward
aux_loss = aux_loss + getattr(self.actor, "auxiliary_loss", lambda: 0.0)()
if cfg.survival_masking:
  survival = survival * (1 - term_prob)
obs = next_obs</code></pre>
<ol><li><b>留给 Critic 的记录。</b><code>rollout</code> 存的是动作前的 Critic 输入，以及动作后的奖励与终止概率。这里的 <code>detach()</code> 把记录从计算图中分离，供稍后拟合价值时使用。</li>
<li><b>给 Actor 的回报。</b><code>ret</code> 直接累加仍在计算图里的 <code>reward</code>。下一轮使用的 <code>survival</code> 与 <code>next_obs</code> 也保留梯度。循环结束后加入<a href="${policy}#L165-L171">末端估值</a>。当前只有跟踪任务，辅助损失为零，最小化负平均回报就会提高想象回报。</li></ol>
<p>把下一步及以后的回报写作 F，当前这一步结束时的终止概率记作 p。当前动作既能改变立即得分，也能影响下一步是否还有机会得分。</p>
<p><span data-tex="J=r+\gamma(1-p)F"></span></p>
<p>对动作 a 求导时，对乘积的两项分别求导。把其他已定输入固定，下面的每一个导数都包含动作通过预测状态带来的影响。</p>
<p><span data-tex="\frac{dJ}{da}=\frac{dr}{da}+\gamma(1-p)\frac{dF}{da}-\gamma F\frac{dp}{da}"></span></p>
<p>例如，某一维动作增大时，当前奖励的斜率为 +0.2，未来价值 F = 3、局部斜率为 0，终止概率斜率为 +0.1。总斜率变成 0.2 − 0.99 × 3 × 0.1 = −0.097。只按即时奖励会继续加大动作，考虑失衡风险后方向反了。若在代码里额外分离 <code>term_prob</code>，这项风险梯度就丢了。</p>
<details><summary>把两步标量推导推广到 31 轴</summary>
<p>把状态、辅助位姿、上一拍动作和需要递推的其他量合记为 x。给定参考序列和环境参数，写成 <span data-tex="x_{t+1}=f(x_t,\pi_\theta(x_t))"></span>。定义 <span data-tex="S_t=\partial x_t/\partial\theta"></span>，它记录状态随策略参数变化的灵敏度。经验池初态固定，故起点灵敏度为零。</p>
<p><span data-tex="S_{t+1}=(f_x+f_a\pi_x)S_t+f_a\pi_\theta'"></span></p>
<p>下标 x、a 表示偏导，带撇号的策略项表示固定输入时动作对参数的偏导。右侧第一项是先前决策经身体演化和反馈带来的影响，第二项是本次决策直接带来的影响。它们在每一步相加。自动求导通常沿相反方向用向量与雅可比矩阵的乘积回传，无需把所有参数的灵敏度矩阵都存下来。</p>
<p>冻结动力学参数只表示本轮不修改 f 的权重，仍需要它对动作的导数。例如左膝最终奖励经左膝角，再经角速度增量，能影响更早的髋关节指令。该导数来自学习到的动力学近似。轨迹误差很小也无法保证碰撞附近的导数准确，应把更新后的策略放回刚体仿真检查。</p></details>
<h3>从 GAE 推出论文里的价值目标</h3>
<p><a href="${paper}#page=5">原论文式 (3)</a> 写的是回报，<a href="${policy}#L39-L58">gae_returns</a> 却在递推优势。令 <span data-tex="R_t=V_t+A_t"></span>。把前一节的优势递推代入，正负两个当前价值抵消，下一时刻的优势再换成回报与价值之差。</p>
<p><span data-tex="R_t=r_{t+1}+\gamma(1-d_{t+1})(V_{t+1}+\lambda A_{t+1})"></span></p>
<p><span data-tex="R_t=r_{t+1}+\gamma(1-d_{t+1})[(1-\lambda)V_{t+1}+\lambda R_{t+1}]"></span></p>
<p>因此 λ = 0 时只向前看一步，再接价值估计。λ = 1 时一直累加到想象窗口末端，仍要接上末端价值。例子中末步真正终止，所以最后一项消失。实际训练的软终止可能只把它按比例减小。</p>
<p><a href="${policy}#L173-L199">_fit_critic</a> 在不记录梯度的情况下算一遍价值，倒推 R，然后给目标设上限。它把时间维和批量维合并，预测值和固定目标之差平方后取平均。</p>
<p><span data-tex="L_V=\frac{1}{N}\sum_i(V_\psi(x_i)-y_i)^2,\quad y_i=\min(R_i,V_{\max})"></span></p>
<p>假设一个小批次只有一个样本，预测 V₀ = 2，目标 2.95525 没触及上限。损失对预测的导数就是 2 × (2 − 2.95525) = −1.9105。梯度下降会推高估值。此时 Actor 已经完成更新，优化器只调整 Critic。</p>
<h3>数清一次更新用了多少数据</h3>
<p>从<a href="${runner}#L515-L568">主循环</a>跟一次 <code>local.updates += 1</code>。下面按随附配置的 1,096 个并行环境来算。环境数决定一次采集多少行，批量大小决定每次从经验池抽多少组，两者可以不同。</p>
<ol><li><b>采集。</b>每次 <code>step()</code> 得到 1,096 条记录。经验池每个环境留 512 行。外层每次都采集，是否触发学习还取决于缓存长度和重放比例。</li>
<li><b>动力学。</b>一次学习取 2 批，每批 1,024 个八行窗口。取出的记录共 16,384 行，实际参与打分的预测共 2 × 1,024 × 7 = 14,336 次。重复抽到同一段数据是允许的。每批更新一次动力学网络。</li>
<li><b>Actor。</b>另抽 1,024 个起点，各展开 16 步，得到 16,384 次想象转移。新动作来自当前策略。平均各起点的负回报，更新一次 Actor。</li>
<li><b>Critic。</b>输入由 [16, 1024, 817] 展平成 [16384, 817]。随机排列一次，分 4 个小批次，每批 4,096 条，同一排列循环 5 轮。一次策略更新对应 20 次价值拟合，不需要额外跑 20 轮仿真。</li></ol>
<details><summary>为什么本地试跑时看到的数量更少？</summary>
<p><a href="${src}scripts/train_b93.py#L159-L166">训练入口</a>在环境数低于 1,024 时把两种批量都改成 256。若下一课用 256 个环境试跑，一次学习只取 2 × 256 × 8 = 4,096 行动力学数据、256 个策略起点。<a href="${runner}#L521-L527">更新频率</a>按采集量与重放量计算，稳定阶段平均约为 256 × 8 / 4,096 = 0.5 次学习每采集步。缓存未满八行时还要跳过学习。不能把训练步数直接当作参数更新次数。</p>
<p>对照<a href="${policy}#L90-L97">日志的计算</a>，<code>Policy/reward</code> 还把含末端估值的平均想象回报除以想象时长 16 × 0.02 秒。它与刚体仿真里的单步奖励、整段回放的膝角误差含义不同。论文使用 32 步想象，比较数值前也要检查展开时长。</p></details>
${credit}`
];
/*
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/
