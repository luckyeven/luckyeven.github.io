// Source excerpts from luckyeven/supermimic at 23875f3. Common indentation
// removed for display. Explanations and standalone exercises are original.
// Copyright 2026 The SuperMimic Authors. Apache-2.0, license included below.
const base='https://github.com/luckyeven/supermimic/blob/23875f311aa9ce45a14c4616f986a43e614c99d6/';
const src=base+'src/supermimic/';
const paper='https://arxiv.org/pdf/2610.28480v3';
const runner=src+'runners/supermimic_runner.py';
const policy=src+'learners/policy_learner.py';
const learner=src+'learners/wm_learner.py';
const rep=src+'representations.py';
const env=src+'envs/world_model_env.py';
const models=src+'models.py';
const optim=src+'learners/learner_utils.py';
const credit=`<p><small>本节源码节选自玄盾训练库，省略外围代码和公共缩进。© 2026 The SuperMimic Authors · <a href="${base}LICENSE">Apache 2.0</a></small></p>`;

export const internals=[
String.raw`<h3>批次内的目标与观测配对</h3>
<p>以 64 个并行仿真环境构成的批次为例，每行对应一个环境，每列对应一种特征。在<a href="${models}#L190-L203">Actor 的 forward 函数</a>中，<code>torch.cat</code> 沿 <code>dim</code> 指定的维度拼接张量。两次拼接的维度不同。</p>
<pre data-lang="Python · models.py L201–203"><code>z = torch.cat([torch.tanh(eo) for eo in enc_outs], dim=0)
history_n = self.obs_normalizer(obs_td["history"])
return self.decoder(torch.cat([z, history_n.flatten(start_dim=1)], dim=-1))</code></pre>
<ol><li><b>沿批次维拼接不同任务的样本。</b>每项任务配备独立的编码器。<a href="${base}checkpoints/latest/config.json#L70-L73">这份配置</a>把全部样本分给 <code>motion</code>，<code>velocity</code> 的行数为 0。跳过空任务后，<code>enc_outs</code> 里只剩一个 [64, 32] 数组。若给跟踪和速度任务分别分配 48 行和 16 行，<code>dim=0</code> 会把后 16 行接到前 48 行下面，结果仍是 [64, 32]。</li>
<li><b>沿特征维拼接同一环境的输入。</b><code>history_n</code> 形状是 [64, 1, 103]。中间的 1 表示只用一帧。<code>flatten(start_dim=1)</code> 保留 64 行，把后两维合成 103 列。<code>dim=-1</code> 指最后一维，32 列目标编码和 103 列身体观测左右并排，得到 [64, 135]。同一行的目标和身体必须来自同一个环境。</li></ol>
<p>令 g 表示未来动作目标，o 表示当前观测。变量上方的横线表示已做输入归一化。编码器 E 先把 g 压成 32 个数，用 tanh 把每个数限制在 −1 和 1 之间。解码器 D 读入编码 z 和观测，输出 31 个关节指令 a。</p>
<p><span data-tex="u=E(\bar g),\qquad z=\tanh(u)"></span></p>
<p><span data-tex="a=D([z,\bar o])"></span></p>
<p>设两个环境使用相同的目标向量，一个环境中左膝弯曲，另一个环境中左膝伸直。两者的目标编码 z 相同，解码器可根据观测差异输出不同动作。若固定站姿并将目标改为后退，变化则首先出现在 z。输出动作的索引 3 对应左膝，编码 z 的索引 3 则没有预先指定的关节。</p>
<details><summary>左膝动作的梯度向目标编码器的传播</summary>
<p>取目标编码的第一个分量 z，将解码器简化为线性函数 a = wz + b，其中 a 表示左膝指令。设损失对动作的偏导为 −0.2。由链式法则，权重 w 的梯度为 −0.2 × z，编码 z 的梯度为 −0.2 × w。</p>
<p>梯度传至编码器末层还需乘以 tanh 的局部导数。对<span data-tex="\tanh u=(e^{2u}-1)/(e^{2u}+1)"></span> 求导，整理得</p>
<p><span data-tex="\frac{dz}{du}=\frac{4e^{2u}}{(e^{2u}+1)^2}=1-z^2"></span></p>
<p>取 z ≈ −0.499112、w = 0.5。权重的梯度约为 +0.09982，编码器输出 u 的梯度约为 −0.2 × 0.5 × 0.751 ≈ −0.07509。两项梯度符号相反。对 w 和 u 分别沿负梯度作微小调整，均可增大动作 a。多层解码器按逆序逐层应用链式法则，同一参数在各条路径上的梯度贡献相加。</p>
<p>当 z = 0.99 时，局部导数为 0.0199，该通道仅传回上游梯度的 1.99%。训练库仅对目标编码使用 tanh 限幅。若在动作后也加上 tanh，左膝指令会从约 0.826 变成 0.679。</p></details>
<h3>检查点中的可训练参数与归一化统计量</h3>
<p>检查点 <code>latest.pt</code> 保存三套网络参数。Actor 的目标编码器和动作解码器同时更新，Critic 和动力学网络分别使用独立的优化器。PyTorch 线性层权重的形状为 [输出宽度, 输入宽度]。<a href="${src}runners/local_session.py#L138-L157">存档代码</a>把 Actor、Critic 和世界模型分别保存。在仓库根目录使用 PyTorch 运行下列代码即可检查各模块的首末层矩阵与参数量，无需启动仿真。</p>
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
<table><thead><tr><th>模块</th><th>首层权重矩阵</th><th>末层权重矩阵</th><th>参数量</th></tr></thead><tbody>
<tr><th scope="row">目标编码</th><td>[512, 710]</td><td>[32, 128]</td><td>534,176</td></tr>
<tr><th scope="row">动作解码</th><td>[512, 135]</td><td>[31, 128]</td><td>239,647</td></tr>
<tr><th scope="row">状态估值</th><td>[256, 817]</td><td>[1, 128]</td><td>243,201</td></tr>
<tr><th scope="row">动力学</th><td>[512, 138]</td><td>[37, 256]</td><td>477,221</td></tr>
</tbody></table>
<p><a href="${models}#L31-L43">build_mlp</a> 在每个隐藏层放 Linear、LayerNorm、GELU。输入宽度 m、输出宽度 n 时，隐藏层共有 <span data-tex="mn+n+2n"></span> 个参数，最后的线性层只有 <span data-tex="mn+n"></span> 个。上表按层求和。运动跟踪任务使用表中前两个模块，共 773,823 个参数。速度任务编码器单独保存，本批次未使用该编码器。</p>
<p>输入归一化的均值和标准差属于样本统计量，未计入可训练参数。<a href="${runner}#L349-L361">采集新数据时</a>，程序据此更新统计量。隐藏层 LayerNorm 的增益和偏置由优化器依据损失梯度更新。回放时需同时加载参数与统计量，<a href="${base}scripts/b93_play_policy.py#L91-L129">播放器</a>只需要 Actor 这一侧。</p>
<p><a href="${env}#L148-L153">Critic</a> 有自己的一套 <a href="${runner}#L374-L383">817 列输入</a>。它读取完整目标，不复用 Actor 的 z，也没有上一拍动作。某一列摩擦系数改变时，Critic 的估值可以先变，Actor 此时的指令可能仍然一样。</p>
<details><summary>论文的多任务结构与玄盾的单任务配置</summary>
<p><a href="${paper}#page=15">原论文表 A.4</a> 给运动和速度指令安排不同的编码器，解码器使用 10 帧观测。<a href="${src}tasks/task_spec.py#L196-L212">玄盾训练库</a>也创建两种任务，但这里仅运动跟踪分到样本，历史长度为 1。配置中的 <code>latent_bc_weight = 0.1</code> 只约束非主任务的编码。<a href="${models}#L218-L231">辅助损失</a>遇到主任务和空任务会跳过，因此这一项为零。仅凭检查点中的速度编码器权重无法判定策略已接受速度跟踪训练。</p>
</details>
${credit}`,
String.raw`<h3>世界模型中的神经网络与解析计算</h3>
<p>把机器人连同动作起点平移一米，地面均匀，关节和接触条件也相同。它下一拍的速度变化应当相同，脚落在世界坐标里的位置却会相差一米。模型需要分别保存这两类信息。<a href="${rep}#L328-L361">GenCoordRepresentation</a> 读取位置和姿态 7 项、关节角 31 项、机身和关节速度 37 项，共 75 项。72 维局部状态保留高度、重力方向、机身速度和关节信息。7 维辅助状态保留世界坐标下的位置与四元数。例如高度在两边都出现。两组数字描述同一个机器人，模型只把前一组送进网络。</p>
<p>在 <a href="${models}#L82-L98">Dynamics.forward</a> 中，可训练参数属于 <code>self.mlp</code>。前三行完成输入预处理，末行按积分公式更新姿态。<code>autocast</code> 允许显卡在部分运算中使用较低精度，<code>.float()</code> 把预测结果转回单精度。</p>
<pre data-lang="Python · models.py L93–98"><code>state_norm = self.state_normalizer(rep_state)
action_norm = self.action_normalizer(self.proc(action))
x = torch.cat([state_norm, action_norm, sim_ctx], dim=-1)
with torch.autocast("cuda", torch.bfloat16, enabled=x.is_cuda):
  prediction = self.mlp(x).float()
return self._apply_prediction(aux_state, rep_state, prediction, self.dt)</code></pre>
<ol><li><b>准备网络输入。</b>先按关节把动作缩放、加上零位，随后才归一化。<a href="${src}sim_context.py#L156-L191">sim_ctx</a> 读出时已按随机化范围的中点和尺度换算。辅助位姿留给最后一行的积分函数使用。</li>
<li><b>预测速度变化。</b>三个隐藏层依次有 512、512、256 个单元，每层依次做线性变换、层归一化和 GELU。末层线性输出 37 个量。输入中没有动作名称，因此行走、转弯和起身的仿真数据都能用来校正同一套动力学参数。</li>
<li><b>积分与观测。</b><a href="${rep}#L380-L412">积分函数</a>更新关节和根位姿，并由新姿态重算重力方向。<a href="${rep}#L271-L285">观测函数</a>在当前配置下把新状态与本次动作拼成下一拍的 103 维输入。</li>
<li><b>奖励计算与终止判定。</b><a href="${env}#L106-L140">WorldModelEnv.step</a> 根据基座和各关节状态推算脚、手等连杆的位置、朝向与速度，该过程称为正运动学。将结果代入<a href="${src}utils/tracking_reward.py#L68-L92">跟踪奖励</a>，再计入分阶段动作代价。<a href="${env}#L155-L174">终止概率</a>由根高度和倾斜偏差计算。这里没有额外的奖励网络或终止分类器。</li></ol>
<aside><b>原论文与玄盾配置的差异</b><a href="${paper}#page=5">原论文式 (1)</a> 允许状态、奖励、观测和终止都参与监督，并注明解析计算的部分省去对应损失。这个版本只优化积分后的状态误差。论文表 A.4 的动力学隐藏层为 2048、2048、2048，玄盾使用<a href="${src}scripts/train_b93.py#L223-L246">本地训练入口指定的较小网络</a>。按这份配置复算时，以实际构造的网络为准。</aside>
<h3>连续七步预测的监督信号</h3>
<p>设左膝参考角为 0.66 rad，刚体仿真得到 0.61 rad。若模型预测值为 0.61 rad，<b>该分量的动力学预测误差为零</b>。相对于参考动作的跟踪误差仍为 −0.05 rad。前者用于拟合动力学，后者影响策略训练中的跟踪奖励。</p>
<p><a href="${src}replay_buffer.py#L122-L147">抽样时</a>，先在有合格窗口的环境中等概率抽一台机器人，再从它的合格窗口里等概率抽一个起点，允许重复。一次取 B 段，每段 8 行，每行 75 个状态量。<a href="${learner}#L94-L129">训练函数</a>取第 0 行的状态与仿真条件作为起点。另有动作数组 <code>[B, 8, 31]</code>，<code>actions[:, k]</code> 取出所有窗口在第 k 拍发出的 31 个指令。</p>
<pre data-lang="Python · wm_learner.py L156–159"><code>for k in range(actions.shape[1] - 1):
  aux, rep_state = self.dynamics(rep_state, actions[:, k], aux, sim_ctx)
  pred_rep_states.append(rep_state)
  pred_aux_states.append(aux)</code></pre>
<p><a href="${learner}#L138-L160">这四行</a>里，动作一直用日志值。身体状态用模型上一次的预测。把七次预测叠起来，局部状态 <code>rep_state</code> 的形状是 [B, 7, 72]，辅助位姿 <code>aux</code> 的形状是 [B, 7, 7]。对照值从原日志的 <code>[:, 1:]</code> 取，和预测逐项对齐。七次调用的是同一个网络。第 1 步把膝角估高了，后六步的输入也会受影响，所以第 7 步的误差也能沿中间状态传回第 1 步。若每次均以仿真记录为输入，各次预测将相互独立，训练相当于七次单步拟合。</p>
<p>网络输出 37 个速度增量，监督误差覆盖 74 个分量。<a href="${rep}#L414-L423">loss_blocks</a> 比较积分后的四组数据。速度增量是用来算这些量的中间结果。根速度影响未来的位姿，但损失中没有单独的根速度项。</p>
<table><thead><tr><th>比较量</th><th>列数</th><th>名义误差尺度</th><th>日志字段</th></tr></thead><tbody>
<tr><th scope="row">根位置</th><td>3</td><td>0.01 m</td><td>Loss/root_pos</td></tr>
<tr><th scope="row">根旋转矩阵除以 √2</th><td>9</td><td>0.02，按小角度近似</td><td>Loss/root_ori</td></tr>
<tr><th scope="row">关节角</th><td>31</td><td>0.10 rad</td><td>Loss/joint_pos</td></tr>
<tr><th scope="row">关节角速度</th><td>31</td><td>3.14 rad/s</td><td>Loss/joint_vel</td></tr>
</tbody></table>
<p>设第 g 组有 n<sub>g</sub> 列，误差尺度为 s<sub>g</sub>。先对样本、时间和该组各列的误差平方求平均，记为 M<sub>g</sub>。每组除以尺度平方，把单位消掉。要让每一列拥有相同的基础权重，就把组平均乘回列数，再除以总列数。</p>
<p><span data-tex="\mathcal L_{\rm WM}=\frac{1}{74}\sum_g n_g\frac{M_g}{s_g^2}"></span></p>
<p>对照<a href="${learner}#L169-L184">损失代码</a>，<code>group_mse</code> 存放各组未缩放的均方误差，<code>weights</code> 是尺度平方的倒数。换一个条件，假设每个时刻只有左膝偏高，偏差都恰好是 0.01 rad，不再逐步累积。那么 <code>Loss/joint_pos</code> 为 0.01² / 31，<code>Loss/state</code> 为 (0.01 / 0.10)² / 74 ≈ 0.000135。若只在最后一步有这项偏差，再除以 7。</p>
<details><summary>旋转矩阵的缩放与小角度近似</summary>
<p>四元数 q 和 −q 表示同一姿态，直接相减可能惩罚完全相同的方向。<a href="${rep}#L82-L89">根姿态损失</a>先把它们转换成旋转矩阵。令预测矩阵和真值矩阵之间的夹角为 θ，利用旋转矩阵的正交性展开平方和。</p>
<p><span data-tex="\tfrac12\|\hat R-R\|_F^2=3-\operatorname{tr}(\hat R^\top R)"></span></p>
<p>从相对旋转的轴方向看，一条轴保持不动，垂直平面内转过 θ。因此迹是 1 + 2 cos θ。代回上式得到</p>
<p><span data-tex="2(1-\cos\theta)\approx\theta^2"></span></p>
<p>这是九项的平方和。日志取九列平均，因此小角度下，从 <code>Loss/root_ori</code> 估算角度均方根要先乘 9 再开方。90° 时左边只有 2，角度平方约为 2.47，大角度要回到旋转本身算夹角。</p></details>
<h3>左膝角误差对末层权重的梯度</h3>
<p>选取一个包含八行记录的窗口。设前六步预测均准确，第七步左膝角高于仿真记录 0.01 rad，其余分量误差为零。为计算末次调用对单个权重的梯度贡献，暂时固定前六步的预测状态。</p>
<p>令 e 为预测角与记录角之差。该项损失为 (e / 0.1)² / (7 × 74)，约 0.00001931。记录角为常数，因此 e 对预测角的导数为 1。对平方损失求导得</p>
<p><span data-tex="\frac{\partial L}{\partial \hat q}=\frac{2e}{7\cdot74\cdot0.1^2}"></span></p>
<p>找出动力学网络最后一层的第 10 行（索引 9），这行负责左膝速度增量。它有 256 个权重。任选一个 w，接到它的隐藏层输出为 h。为了方便手算，取 h = 0.5、w = 0.4，其他项连同偏置合计为零，预测的速度增量就是 wh = 0.20 rad/s。</p>
<p>权重 w 先影响预测速度增量，再通过积分改变膝角，进而影响损失。按链式法则，损失对 w 的导数为这三项局部导数的乘积。</p>
<p><span data-tex="g=\frac{\partial L}{\partial w}=\frac{\partial L}{\partial \hat q}\cdot\frac{9}{16}\Delta t\cdot h"></span></p>
<p>损失对预测角的导数约为 0.003861。乘 0.02 × 9/16 得到速度增量的梯度，再乘 0.5 得到权重梯度 +0.0000217181。正号说明在这个点稍微减小 w 会降低损失。</p>
<p><a href="${optim}#L13-L36">这块输出矩阵用 Adam</a>。假设优化器刚创建，第一次更新时还没有以前的梯度记录。设学习率为 η，分母加一个很小的 ε 避免除零。按第 6 课的偏差校正，第一步可以简化为</p>
<p><span data-tex="w_{\rm new}=w-\eta\,\frac{g}{|g|+\varepsilon}"></span></p>
<p>代入<a href="${base}checkpoints/latest/config.json#L25-L33">配置</a>中的 0.0002 和 ε = 10⁻⁸，权重变成约 0.39980009。用新权重再预测同一拍，误差从 0.01000000 降到约 0.00999888 rad。将下方算例中的误差改为负值，对照梯度符号与权重更新方向。</p>
<div data-weight-lab="wm"></div>
<details><summary>使用 PyTorch 在 CPU 上验证单个权重的更新</summary>
<p>固定输入后，其他角度项合并成一个常数。用原误差加上速度增量相对 0.20 的变化，便能计算换过权重后的误差。</p>
<pre data-lang="Python · 动力学末层"><code>import torch
w = torch.tensor(0.4, dtype=torch.float64, requires_grad=True)
opt = torch.optim.Adam([w], lr=0.0002, eps=1e-8)
h, c = 0.5, 0.02 * 9/16

def error():
    # w=0.4 时，预测角比日志高 0.01 rad。
    return 0.01 + c * (w*h - 0.20)

opt.zero_grad(set_to_none=True)
loss = (error()/0.1).square() / (7*74)
loss.backward()
print(f"{loss.item():.10f}", f"{w.grad.item():.10f}")
torch.nn.utils.clip_grad_norm_([w], 1.0)
opt.step()
print(f"{w.item():.10f}", f"{error().item():.10f}")</code></pre>
<p>第一行输出损失和梯度，第二行输出更新后的权重和新误差。注释掉 <code>opt.step()</code> 后，<code>backward()</code> 仍计算梯度，权重和误差均保持原值。</p></details>
<p><a href="${learner}#L116-L132">实际训练</a>对整批窗口求平均，共享的 w 在七次调用中都可能影响角度、速度和后续姿态。程序将所有路径的梯度相加，再对动力学网络整体做梯度裁剪。本例只保留一个极小的梯度，达不到裁剪阈值。续训还会<a href="${src}runners/local_session.py#L70-L86">恢复优化器的历史记录</a>，不能再套用第一步的简式。</p>
${credit}`,
String.raw`<h3>想象轨迹中的梯度保留与截断</h3>
<p>同一条想象轨迹用于策略优化和价值拟合。Actor 需要回报对动作的梯度，Critic 将轨迹中的记录作为固定数据。<a href="${policy}#L99-L126">训练循环</a>中，<code>ret</code> 累加给 Actor 的回报，<code>rollout</code> 是稍后给 Critic 用的记录表。下列代码中，<code>detach()</code> 仅作用于写入记录表的副本。</p>
<pre data-lang="Python · policy_learner.py L108–115"><code>next_obs, reward, term_prob = self.wm_env.step(actions)
step = {"critic": obs["critic"], "reward": reward, "done": term_prob}
rollout.append(TensorDict(step, batch_size=reward.shape).detach())
ret = ret + cfg.gamma**t * survival * reward
aux_loss = aux_loss + getattr(self.actor, "auxiliary_loss", lambda: 0.0)()
if cfg.survival_masking:
  survival = survival * (1 - term_prob)
obs = next_obs</code></pre>
<ol><li><b>起点固定。</b><a href="${env}#L206-L214">从经验池抽一行</a>，带入当前状态、上一拍动作、参考进度与仿真条件。<a href="${env}#L86-L104">初始化</a>时分离已记录的状态和上一拍动作。反向传播止于起点，不追溯采集阶段的决策。</li>
<li><b>固定价值拟合数据。</b><code>step</code> 保存动作前的 Critic 输入，以及动作后的奖励和终止概率。<code>detach()</code> 保留数值，切断这份记录与生成它的运算之间的求导路径。以后用它拟合价值，梯度就不会沿着奖励回到 Actor。</li>
<li><b>保留策略梯度。</b><code>ret</code> 累加原来的 <code>reward</code>，后续还用原来的 <code>survival</code> 和 <code>next_obs</code>。这些变量没有被分离。循环结束后再加上<a href="${policy}#L165-L171">末端估值</a>。玄盾只跟踪运动，辅助损失是零，<code>loss = (-ret + aux_loss).mean()</code> 就是取平均回报的相反数。最小化此损失等价于最大化模型预测的平均回报。</li></ol>
<p><a href="${policy}#L83-L88">冻结动力学</a>和冻结末端 Critic，固定的都是网络里的权重。比如动力学的系数固定为 0.5，动作增加 0.01，下一状态仍会增加 0.005。反传要用的正是这个斜率。若末端估值超过上限被截平，超过上限的这部分就传不回状态梯度，较早的奖励仍能起作用。</p>
<p>把下一步及以后的回报写作 F，当前这一步结束时的终止概率记作 p。当前动作同时影响即时奖励、后续回报和本步终止概率。</p>
<p><span data-tex="J=r+\gamma(1-p)F"></span></p>
<p>对动作 a 求导时，对乘积的两项分别求导。把其他已定输入固定，下面的每一个导数都包含动作通过预测状态带来的影响。</p>
<p><span data-tex="\frac{dJ}{da}=\frac{dr}{da}+\gamma(1-p)\frac{dF}{da}-\gamma F\frac{dp}{da}"></span></p>
<p>例如，某一维动作增大时，当前奖励的斜率为 +0.2，未来价值 F = 3、局部斜率为 0，终止概率斜率为 +0.1。总斜率变成 0.2 − 0.99 × 3 × 0.1 = −0.097。即时奖励与总回报的导数符号相反。若对 <code>term_prob</code> 额外执行梯度截断，终止概率对应的梯度项将消失。</p>
<details><summary>把两步标量推导推广到 31 轴</summary>
<p>把状态、辅助位姿、上一拍动作和其他递推量合记为 x。给定参考序列和环境参数，写成 <span data-tex="x_{t+1}=f(x_t,\pi_\theta(x_t))"></span>。定义 <span data-tex="S_t=\partial x_t/\partial\theta"></span>，它记录状态随策略参数变化的灵敏度。经验池初态固定，故起点灵敏度为零。</p>
<p><span data-tex="S_{t+1}=(f_x+f_a\pi_x)S_t+f_a\pi_\theta'"></span></p>
<p>下标 x、a 表示偏导，带撇号的策略项表示固定输入时动作对参数的偏导。右侧第一项是先前决策经身体演化和反馈带来的影响，第二项是本次决策直接带来的影响。它们在每一步相加。如果只想得到一个总损失对各权重的梯度，可以从末端的损失倒着乘每一步的局部导数，省去存储整张灵敏度矩阵的开销。</p>
<p>例如，髋关节动作会改变后面的膝角，膝角又影响跟踪奖励。因此，末端的膝角误差也能给更早发出的髋关节指令提供梯度。这个导数来自动力学模型。轨迹误差很小也无法保证碰撞附近的导数准确，应把更新后的策略放回刚体仿真检查。</p></details>
<h3>从 GAE 推出论文里的价值目标</h3>
<p><a href="${paper}#page=5">原论文式 (3)</a> 写的是回报，<a href="${policy}#L39-L58">gae_returns</a> 却在递推优势。令 <span data-tex="R_t=V_t+A_t"></span>。把前一节的优势递推代入，正负两个当前价值抵消，下一时刻的优势再换成回报与价值之差。</p>
<p><span data-tex="R_t=r_{t+1}+\gamma(1-d_{t+1})(V_{t+1}+\lambda A_{t+1})"></span></p>
<p><span data-tex="R_t=r_{t+1}+\gamma(1-d_{t+1})[(1-\lambda)V_{t+1}+\lambda R_{t+1}]"></span></p>
<p>λ = 0 时只看一步，再接下一状态的估值。λ = 1 时沿整条轨迹累加，再接窗口末端的估值。上面的两步示例恰好在第二步终止，最后一项才消失。在玄盾的想象中，d 是介于 0 和 1 之间的终止概率，后续价值会乘上 1 − d。</p>
<p><a href="${policy}#L173-L199">_fit_critic</a> 对同一组输入做两类计算。先用 <code>no_grad()</code> 算出原始估值，包括窗口末端的值，倒推 R，再设上限得到固定目标 y。接着恢复 Critic 参数的梯度，重新计算预测 V。每次权重变化后，下一小批的预测会跟着变，目标 y 在这五轮中一直不变。</p>
<p><span data-tex="L_V=\frac{1}{N}\sum_i(V_\psi(x_i)-y_i)^2,\quad y_i=\min(R_i,V_{\max})"></span></p>
<p>沿用两步示例，只拿第一条样本做练习，V₀ = 2，目标 2.95525 没触及上限。假设只优化最后一层的偏置。偏置每增加 1，估值就增加 1，因此偏置收到的梯度是 2 × (2 − 2.95525) = −1.9105。若全网只有这一个梯度，裁剪后约为 −1，Adam 的第一步会把它对应的估值从 2 推到约 2.0002。真实训练把同一小批的贡献平均后一起优化，未必每条样本都朝自己的目标靠近。</p>
<h3>三套网络的损失与参数更新范围</h3>
<p><a href="${optim}#L39-L58">共用的优化函数</a>依次调用<code>zero_grad</code>、<code>backward</code>、<code>clip_grad_norm_</code>、<code>step</code>。前三步依次清除旧梯度、计算当前梯度、限制梯度总范数。仅最后一步写入新参数。</p>
<table><thead><tr><th>更新对象</th><th>损失来源</th><th>可训练参数</th></tr></thead><tbody>
<tr><th scope="row"><a href="${learner}#L94-L132">动力学</a></th><td>七次预测与刚体仿真日志的误差</td><td>预测 37 个速度增量的网络</td></tr>
<tr><th scope="row"><a href="${policy}#L105-L125">Actor</a></th><td>16 步想象回报和末端估值之和取负，再对起点取平均</td><td>运动目标编码器和动作解码器</td></tr>
<tr><th scope="row"><a href="${policy}#L176-L199">Critic</a></th><td>估值与固定的 GAE 回报目标的均方误差</td><td>817 维输入、1 维输出的价值网络</td></tr>
</tbody></table>
<p>把当前这套网络的全部梯度排成一个长向量。如果长度超过 1，就把它整体按比例缩短到约 1。<b>只有 Actor 还会把每个分量限制在 ±0.1。</b>例如只剩两个梯度 3 和 4，总长度是 5。整体裁剪得到约 0.6 和 0.8，Actor 再逐项裁成 0.1 和 0.1。这里裁剪的是求导后的数值，和第 6 课里用概率比构造 PPO 目标是两件事。</p>
<p><a href="${optim}#L13-L36">分配优化器时</a>，程序逐个检查由多层组成的 <code>Sequential</code>。例如动力学的四个 Linear 中，第 2、3 层的权重矩阵交给 Muon。第 1、4 层的权重、所有偏置和 LayerNorm 的增益与偏置交给 Adam。编码器、解码器分别照此分组。Critic 只有三个 Linear，Muon 只接手中间一个权重矩阵。</p>
<details><summary>Adam 与 Muon 的参数分组和更新规则</summary>
<p>Adam 为每个参数维护梯度与梯度平方的指数移动平均。两者经偏差校正后，以一阶矩除以二阶矩平方根与稳定项之和，得到更新方向。Muon 把一整块矩阵的梯度和历史动量合起来，近似正交化这个更新方向，再按矩阵形状调整幅度。两个优化器的参数集合互不重叠。</p>
<p>这里的<a href="${base}checkpoints/latest/config.json#L74-L83">策略基础学习率</a>和<a href="${base}checkpoints/latest/config.json#L25-L33">动力学基础学习率</a>都为 0.0002。翻腾专项在恢复后将 Actor 的学习率设为 0.00005，以下算例采用基础学习率。<a href="${policy}#L74-L77">Actor 的 Adam</a> 对梯度平方保留 95% 的旧平均和 5% 的新值，<a href="${policy}#L160-L163">Critic</a> 与<a href="${learner}#L54-L55">动力学</a>用默认的 99.9% 和 0.1%。这使 Actor 的尺度估计更快反映近期变化。<a href="read.html?course=book-math#optimizers">用小矩阵计算 Adam 和 Muon</a></p></details>
<details><summary>在 CPU 上验证两步反传，分别检查 Actor 和 Critic</summary>
<p>回到 k = 0.4 的两步模型。用 φ = 0.5 表示固定的动力学系数。再给末端评分加一个能学习的系数 u，定义 V(x) = −ux²/2，初值 u = 1。两步的即时奖励都取零，没有终止，γ 和 λ 都取 1。此时 Actor 最小化 −V(x₂)，恰好得到前面手算的损失 0.2048。</p>
<p>这个练习只保留标量，全部交给 Adam，各做一步。常规训练用 16 步和多层网络，也会对同一组价值目标做多次拟合。</p>
<pre data-lang="Python · 两步更新"><code>import torch
from torch.nn.utils import clip_grad_norm_, clip_grad_value_

def scalar(v):
    return torch.tensor(v, dtype=torch.float64)

k = scalar(0.4).requires_grad_()
phi, u = scalar(0.5), scalar(1.0)
actor = torch.optim.Adam([k], lr=2e-4, betas=(0.9, 0.95))
critic = torch.optim.Adam([u], lr=2e-4)

# 先沿两步预测更新 k，phi 和 u 固定。
x = scalar(1.0)
states = []
for _ in range(2):
    states.append(x.detach())
    x = x + phi * (-k*x)
value = -u * x.square()/2
actor.zero_grad(set_to_none=True)
(-value).backward()
assert phi.grad is None and u.grad is None
print(k.grad.item())
clip_grad_norm_([k], 1.0)
clip_grad_value_([k], 0.1)
actor.step()
print(k.grad.item(), k.item())

# 再用原轨迹拟合 u，保持目标不动。
y = value.detach()
u.requires_grad_(True)
saved = torch.stack(states)
prediction = -u * saved.square()/2
critic.zero_grad(set_to_none=True)
loss = (prediction - y).square().mean()
loss.backward()
clip_grad_norm_([u], 1.0)
critic.step()
print(u.grad.item(), u.item())</code></pre>
<ol><li><b>Actor。</b>k 的梯度为 −0.512，整体长度不到 1，逐项裁剪后是 −0.1。Adam 首步把 k 从 0.4 改到约 0.4002。前面得到的 0.4512 用的是学习率 0.1 的普通梯度下降。两次用同一个原始梯度，更新规则不同。</li>
<li><b>Critic。</b>保存的两个状态是 1 和 0.8，原估值是 −0.5 和 −0.32。在本例条件下，两个目标都等于末端价值 −0.2048。分别将两项误差乘以估值对 u 的导数 −0.5 和 −0.32，再乘 2 取平均，得到梯度 +0.184464。u 从 1 降到约 0.9998，使两个负估值都略微升高。</li></ol>
<p>将 <code>value</code> 替换为 <code>value.detach()</code>，再执行反向传播。本例只有这条回报路径，断开后 PyTorch 会提示损失不再需要梯度。把 u 固定并没有这种后果，x 仍然依赖 k。</p></details>
<h3>一次学习所需的样本量与更新次数</h3>
<p>在<a href="${runner}#L512-L565">主循环</a>中，动力学、Actor 和 Critic 都训练完，计数器 <code>local.updates</code> 才加 1。以下按 1,096 个环境的常规训练计算。环境数决定每次采集的记录数，批量大小决定每次从经验池抽取的样本组数，两者彼此独立。</p>
<ol><li><b>采集。</b>每次 <code>runner.step()</code> 在刚体仿真中采集 1,096 条记录。<code>runner.step()</code> 推进仿真，<code>optimizer.step()</code> 更新权重。经验池按环境保留最近 512 行。外层循环每次均采集数据，学习时机由缓存长度和重放比例决定。</li>
<li><b>动力学。</b>一次学习取 2 批，每批 1,024 个八行窗口。取出的记录共 16,384 行，用于计算损失的预测共 2 × 1,024 × 7 = 14,336 次。重复抽到同一段数据是允许的。每批更新一次动力学网络。</li>
<li><b>Actor。</b>另抽 1,024 个起点，各展开 16 步，得到 16,384 次想象转移。新动作来自当前策略。平均各起点的负回报，更新一次 Actor。</li>
<li><b>Critic。</b>输入由 [16, 1024, 817] 展平成 [16384, 817]。随机排列一次，分 4 个小批次，每批 4,096 条，同一排列循环 5 轮。一次策略更新对应 20 次价值拟合，不需要额外跑 20 轮仿真。</li></ol>
<p>随附权重启用了 <code>--flips</code>。为了让一次推演覆盖末跳腾空，策略改用 768 个起点，各展开 32 步。一次学习得到 24,576 次想象转移，每个价值小批次 6,144 条。动力学窗口长度仍为 8 行。</p>
<div data-weight-lab="cycle"></div>
<details><summary>小规模训练的批量设置与更新频率</summary>
<p><a href="${src}scripts/train_b93.py#L236-L246">训练入口</a>在环境数低于 1,024 时把两种批量都改成 256。若下一课用 256 个环境试跑，一次学习只取 2 × 256 × 8 = 4,096 行动力学数据、256 个策略起点。<a href="${runner}#L518-L524">更新频率</a>按采集量与重放量计算，稳定后平均每采集两步学习一次，因为 256 × 8 / 4,096 = 0.5。缓存未满八行时还要跳过学习。不能把训练步数直接当作参数更新次数。</p>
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
