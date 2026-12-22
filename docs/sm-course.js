// Keep lesson links and measurements tied to the same B93 checkpoint.
const repo='https://github.com/luckyeven/supermimic';
const revision='d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0';
const blob=repo+'/blob/'+revision+'/',tree=repo+'/tree/'+revision+'/';
const src=blob+'src/supermimic/',assets=blob+'assets/xuandun_b93_v4/';
const play=blob+'scripts/b93_play_policy.py',config=blob+'checkpoints/latest/config.json';
const slider=(label,min,max,value,step,kind)=>`<aside data-sm-calc="${kind}"><label style="display:block"><b>${label}</b><input style="display:block;width:100%;margin:10px 0;min-height:28px;accent-color:#2864ea" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label><output aria-live="polite"></output></aside>`;

export const lessons=[
{
 title:'选动作，验帧率',summary:'从 L01 前行开始，分清参考动作和策略回放，亲手验算一次左膝角速度。',
 html:String.raw`
 <h3>先看同一步，左膝弯了多少</h3>
 <p>打开 <a href="replay.html?clip=L01">L01 作者权重回放</a>，看 1.90 秒附近的左膝。参考动作给出想要的姿势。作者的策略每隔 20 毫秒读一次仿真状态，发出新的关节目标。接触和惯量会让实际姿势偏离参考。</p>
 <p>本路线用 <a href="${repo}">玄盾 B93 项目</a> 的 <a href="${tree}">d7666ed 版本</a>。<a href="${tree}data/b93_all_v5/">V5 动作目录</a> 共 12 类、64 段、23,247 帧，统一为 50 Hz。<a href="${blob}data/b93_all_v5/manifest.json">动作清单</a> 记录文件名、帧数、关节顺序和校验值。下文帧号、数组列号均从 0 起算。</p>
 <h3>为什么第 95 帧在 1.90 秒</h3>
 <p>50 Hz 表示相邻两帧相隔 <span data-tex="\Delta t=1/50=0.02\,\mathrm{s}"></span>。L01 有 434 帧，第 0 帧就在起点，最后一帧在 433 × 0.02 = 8.66 秒。类似地，1.90 × 50 = 95。</p>
 <ol><li>在 <code>joint_names</code> 里查 <code>left_knee_pitch</code>，得到列号 3。<code>joint_pos</code> 和 <code>joint_vel</code> 都是 434 行、31 列，单位分别是 rad 和 rad/s。</li>
 <li>第 94、95、96 帧的左膝角依次约为 0.642103、0.651812、0.659581 rad。速度是角度对时间的导数。用左右两帧夹住第 95 帧，分母要包含两个采样间隔。</li></ol>
 <p><span data-tex="\dot q_{95}\approx\frac{q_{96}-q_{94}}{2\Delta t}\approx0.43696\,\mathrm{rad/s}"></span></p>
 <p>原文件的 <code>joint_vel[95, 3]</code> 是 0.43696314 rad/s。若误用 0.02 秒作分母，算出的速度会翻倍。首尾帧缺一侧邻居，不能把下一段动作接上来求差分。</p>
 <details><summary>在仓库根目录用 NumPy 复算</summary>
 <pre><code>import numpy as np
with np.load("data/b93_all_v5/L01.npz", allow_pickle=False) as m:
    j = m["joint_names"].tolist().index("left_knee_pitch")
    q = m["joint_pos"][:, j].astype(float)
    fps = float(m["fps"].item())
    print(len(q), (len(q)-1)/fps, j)
    print((q[96]-q[94])*fps/2, m["joint_vel"][95, j])</code></pre>
 <p>另查世界系的根位置 <code>root_pos_w</code>、四元数 <code>root_quat_w</code>（w, x, y, z）、线速度 <code>root_lin_vel_w</code> 和角速度 <code>root_ang_vel_w</code>。第 8 课会用它们还原初态。</p></details>
 <aside>后面的实测值来自仓库随附的第 482,900 步权重和 <a href="${play}">CPU 播放器</a>，使用 MuJoCo 3.3.3、PyTorch 2.5.1，从第 0 帧启动。浏览器结果可用作独立对照。完整训练在第 7 课搭建。</aside>`,
 question:'第 95 帧的中心差分用第 94 和 96 帧，相减后该除以多长时间？',
 options:['0.02 秒','0.04 秒','0.06 秒'],correct:1,why:'第 94 帧到第 96 帧跨过两个 20 毫秒的间隔。'
},
{
 title:'关节映射与 PD',summary:'从策略输出算到目标角和力矩，再从惯量推导仿真增益。',
 html:String.raw`
 <h3>同一个关节有三种地址</h3>
 <p>在 <a href="${assets}xuandun_b93.xml">B93 模型</a> 中查左膝。自由基座的位置与四元数占 7 个位置量，线速度与角速度占 6 个速度量。因此关节列 3 对应 <code>qpos[10]</code>、<code>qvel[9]</code>、<code>ctrl[3]</code>。换模型后要按关节名、<code>jnt_qposadr</code>、<code>jnt_dofadr</code> 和执行器映射重新查表。</p>
 <p>若源轴与模型轴方向相反，用 <span data-tex="q_m=sq_r+b"></span> 换算。固定零位偏置 b 的导数为零，所以 <span data-tex="\dot q_m=s\dot q_r"></span>。仿真中每次只动一轴，先确认左右和正方向，再查全部 31 轴。</p>
 <h3>从二阶方程推回增益</h3>
 <ol><li>用单轴惯量 J 近似关节，忽略接触和重力，令 <span data-tex="J\ddot q=K_p(q^*-q)-K_d\dot q"></span>。在目标固定的时间段内，设 <span data-tex="e=q-q^*"></span>，则速度和加速度与 q 相同。</li>
 <li>移项再除以 J，得到 <span data-tex="\ddot e+(K_d/J)\dot e+(K_p/J)e=0"></span>。对照标准二阶方程，速度项系数为 <span data-tex="2\zeta\omega_n"></span>，位置项系数为 <span data-tex="\omega_n^2"></span>。</li>
 <li><a href="${src}b93_control.py">控制配置</a> 取 <span data-tex="\omega_n=2\pi\times10"></span>、阻尼比 2。<a href="${assets}joint_parameters.csv">左膝的自由轴等效惯量</a> 约 0.130189 kg·m²。代入得 <span data-tex="K_p=J\omega_n^2\approx513.97"></span>，<span data-tex="K_d=2\zeta J\omega_n\approx32.72"></span>。左右髋外展轴各自沿用同侧髋俯仰轴的增益。</li></ol>
 <p>这里的惯量用于仿真调参。模型已含连杆惯量，重复写入转子惯量会改变动力学。10 Hz 是设计参数，带接触的整机响应还要实测。<a href="derive.html#pd">复习 PD 闭环</a> · <a href="derive.html#experiment">改变惯量与延迟</a></p>
 <h3>还原第 95 帧的左膝指令</h3>
 <p>CPU 回放此时左膝为 0.615794 rad，角速度 0.008654 rad/s。策略给出 a ≈ 0.80974。按 <a href="${assets}config/training.json">每轴缩放表</a>，左膝零位为 0，目标 <span data-tex="q^*=(\pi/4)a"></span>。代入 PD 式，当前力矩约 10.09 N·m。</p>
 ${slider('改变左膝策略输出 a',0,2,.80974,.00001,'pd')}
 <p>把 a 调到 2，观察 ±300 N·m 的力矩上限。<a href="${play}">播放脚本</a> 把电机配置成隐式位置伺服，写进 ctrl 的是目标角。每个目标保持 8 个 2.5 毫秒物理步，力矩随状态变化。滑块只计算当前瞬间。</p>
 <p><b>关节映射表</b>　记录左膝的三个地址、单位、缩放和力矩上限。用同样的方法核对右膝和两侧髋关节。</p>`,
 question:'如果 qₘ = −qᵣ + 0.1 rad，参考角速度是 +0.4 rad/s，模型里该填多少？',
 options:['−0.4 rad/s','−0.3 rad/s','+0.4 rad/s'],correct:0,why:'对时间求导时，固定偏置的导数为零，方向的负号保留。'
},
{
 title:'观测与奖励',summary:'拼出 B93 实际使用的 103 维观测和 710 维目标，理解策略怎样得到反馈。',
 html:String.raw`
 <h3>策略看到了什么</h3>
 <p>强化学习把一次控制拆成循环。策略读取观测和参考目标，给出动作。仿真推进一个控制周期，环境给出下一状态、奖励和终止信号。训练要提高整段动作的累计回报，因此要兼顾眼前的跟踪和稍后的落脚。</p>
 <p>对照 <a href="${play}">Actor.__call__</a>。令 R 把基座系向量变换到世界系。第 95 帧输入只含一帧历史，按以下顺序拼接。</p>
 <ol><li>基座高度 1 维，世界向下方向在基座系的投影 <code>-R[2]</code> 占 3 维。</li>
 <li>将世界系线速度行向量右乘 R，得到基座系线速度，再接已在基座系的角速度，各 3 维。</li>
 <li>31 个绝对关节角和 31 个关节角速度，合计得到 72 维状态。最后加上一步未经角度缩放的 31 维动作，总共 103 维。第 0 帧的上一步动作全为零。</li></ol>
 <h3>同一个时刻，参考窗口从哪里取</h3>
 <p>从下一帧开始每隔 5 帧取一次，共取 10 次。第 95 帧取 96、101、106，一直到 141，覆盖未来 0.02 到 0.92 秒。超过片尾的索引都取最后一帧。</p>
 <p>按块拼接 10 组关节角和角速度（620 维）、相对根位置（30 维）、相对根朝向（60 维），共 710 维。位置用 <code>(p_ref - p) @ R</code>，朝向取 <code>R.T @ R_ref</code> 的前两列并按行展开。若逐帧交错这三个块，长度仍然正确，含义却变了。</p>
 <h3>误差怎样影响得分</h3>
 <p>第 95 帧根位置的实测误差约为 0.025 m。用这个距离做单项实验，设教学尺度为 0.10 m。先除以尺度消去单位，再平方，最后用 <span data-tex="r=\exp[-(e/0.10)^2]"></span> 换成得分。误差为零得 1，达到一个尺度时约为 0.368。</p>
 ${slider('改变根位置误差（m）',0,.25,.025,.005,'reward')}
 <p><a href="${src}utils/tracking_reward.py">训练奖励</a> 按配置给各项单独设权重与尺度，跟踪根和身体的位姿、速度，惩罚动作突变与关节越界。<a href="${src}runners/b93_focus.py">分阶段代价</a> 还区分支撑和腾空。比如回旋踢腾空时若强求脚贴地，策略就可能放弃起跳。</p>
 <p>把即时得分沿时间相加，得 <span data-tex="G_t=r_{t+1}+\gamma G_{t+1}"></span>。若后两步得 1 和 2 后结束，本项目的折扣为 0.99，从末步倒推得 1 + 0.99 × 2 = 2.98。<a href="read.html?course=book-rl">强化学习基础</a> · <a href="read.html?course=policy-io#tensor">检查张量顺序</a></p>`,
 question:'第 95 帧生成动作时，目标窗口的第一帧和最后一帧是什么？',
 options:['95 和 104','96 和 146','96 和 141'],correct:2,why:'第一帧是 95 + 1，取 10 帧只跨 9 个间隔。末帧是 96 + 9 × 5。'
},
{
 title:'Actor、Critic 与 PPO',summary:'沿着权重矩阵追踪一次前向计算，再比较 PPO 与 SuperMimic 的更新方法。',
 html:String.raw`
 <h3>把两个输入变成 31 个动作</h3>
 <p>打开 <a href="${src}models.py">模型定义</a> 与 <a href="${config}">第 482,900 步配置</a>。这里的尺寸来自 B93 权重。多层感知机（MLP）的每个隐藏层先做线性变换 <span data-tex="u=Wx+b"></span>，再做 LayerNorm 和 GELU。最后一层是线性层。</p>
 <ol><li><b>分别归一化。</b>CPU 播放器读取随 Actor 保存的均值和标准差，按 <span data-tex="(x-\mu)/(\sigma+0.01)"></span> 处理。目标用 <code>goal_normalizers.motion</code>，观测用 <code>obs_normalizer</code>。批量为 1 也沿用训练统计量。</li>
 <li><b>编码目标。</b>动作编码器的宽度是 710 → 512 → 256 → 128 → 32，末端再过 tanh 得到向量 z。本次训练分配给 motion 的比例是 1，velocity 为 0。</li>
 <li><b>解码动作。</b>先放 z，再接 103 维观测。解码器为 135 → 512 → 256 → 128 → 31。输出直接按第 2 课换成目标角，末尾没有额外的 tanh。若用 64 个环境，输出形状为 [64, 31]。</li></ol>
 <h3>Critic 为什么有 817 列输入</h3>
 <p><a href="${src}envs/world_model_env.py">想象环境</a> 拼接 72 维状态、710 维目标和 35 维<a href="${src}sim_context.py">仿真上下文</a>。上下文包括足底摩擦 1 维、基座质心偏移 3 维和编码器偏差 31 维。Critic 经过 817 → 256 → 128 → 1 估计未来折扣回报。播放只执行 Actor，不需要测出这些额外输入。</p>
 <h3>PPO 对照实验</h3>
 <p>给相同状态和采样动作计算新旧策略对数概率之差，取指数得到概率密度比 ρ。优势 A 表示这次动作比原来预期好多少。PPO 的裁剪项在原值与限制后的值之间取较小者。</p>
 <p><span data-tex="L=\min(\rho A,\mathrm{clip}(\rho,0.8,1.2)A)"></span></p>
 ${slider('调节新旧策略概率比 ρ',.4,1.6,1.4,.05,'ppo')}
 <p>当 ρ = 1.4 且 A = 2，未裁剪得 2.8，裁剪后取 2.4。若 A = −2，取更小的 −2.8。这里限制的是优化目标的收益，无法保证概率比永远落在区间内。</p>
 <aside><b>本项目用哪种方法</b>　PPO 可用采样动作的对数概率更新策略。本项目通过世界模型反传回报，Critic 用想象轨迹的优势估计构造监督目标。PPO 只用于本课对照。</aside>
 <p><b>策略输入输出表</b>　记录每项名称、坐标系、形状、归一化位置、历史顺序和输出缩放。用 <a href="compare.html?fault=swap&amp;frame=7">合成策略实验</a> 看交换两个关节的后果。继续读 <a href="read.html?paper=1707.06347">PPO</a> 与 <a href="read.html?paper=1506.02438">GAE</a>。</p>`,
 question:'两种训练都可以用 Critic。哪一项最能说明 SuperMimic 的策略梯度从哪里来？',
 options:['给每个关节拟合独立价值','沿可微动力学反传想象回报','裁剪新旧策略概率比'],correct:1,why:'SuperMimic 沿模型预测的多步状态转移求导。Critic 负责补上展开窗口以后的回报。'
},
{
 title:'学习动力学',summary:'从 37 个速度增量还原下一状态，检查连续预测在触地之后是否漂移。',
 html:String.raw`
 <h3>为什么只有参考动作还不够</h3>
 <p>同一个目标角，踩在不同摩擦的地面上，落点会不同。<a href="${src}runners/supermimic_runner.py">训练循环</a> 让当前策略在并行刚体仿真中采样，把状态、执行动作、仿真上下文和回合边界存入经验池。世界模型要学的是给定这些条件后身体会怎样运动。</p>
 <p><a href="${src}models.py">Dynamics</a> 把 31 维动作换成目标角，与 72 维状态分别归一化，再接 35 维仿真上下文。网络宽度为 138 → 512 → 512 → 256 → 37。输出是基座线速度增量 3 维、角速度增量 3 维，以及 31 个关节速度增量。</p>
 <h3>速度增量怎样变成角度</h3>
 <ol><li>记关节速度为 v，一个控制周期内的增量为 Δv。先得 <span data-tex="v'=v+\Delta v"></span>。若增量均摊到 8 个物理步，第 i 个子步更新后速度为 <span data-tex="v_i=v+i\Delta v/8"></span>。</li>
 <li>每步用更新后的速度积分角度。把 8 个子步加起来，增量的平均系数为 <span data-tex="(1+2+\cdots+8)/8^2=9/16"></span>。因此 <span data-tex="q'=q+0.02(v+9\Delta v/16)"></span>。</li>
 <li>用 L01 参考数据验算积分近似。第 95 帧角度 0.651812，速度从 0.436963 变到 0.339630 rad/s，代入得 0.659456 rad。第 96 帧文件值 0.659581 rad。相差约 0.000125 rad，此处用的是已知速度，尚未评估网络预测精度。</li></ol>
 <p><a href="${src}representations.py">广义坐标表示</a> 另存根位置和四元数，用预测的线速度与角速度更新位姿，再把速度和重力方向转到新的基座坐标系。</p>
 <h3>8 行样本能检查几次预测</h3>
 <p><code>wm.horizon = 8</code>。<a href="${src}replay_buffer.py">经验池</a> 在同一回合取连续 8 行。初态取第 0 行，喂入记录的第 0 个动作，预测第 1 行。接着用预测状态与第 1 个动作预测第 2 行。最后一次对齐第 7 行，合计 7 次转移，覆盖 0.14 秒。</p>
 <p><a href="${src}learners/wm_learner.py">模型损失</a> 把各组均方误差除以各自名义误差的平方，再按通道数加权平均。关节角的尺度为 0.10 rad。假设每一步都多预测 0.01 rad，拖动滑块看同向误差累积后，单个关节在该步的损失项。</p>
 ${slider('连续预测步数 j',1,7,7,1,'wm')}
 <p><b>检验触地误差</b>　留出一段未用于拟合的仿真记录。先每步重置到记录状态，再试只给第一帧。两轮都用记录动作。若第二轮在换脚后才明显偏离，检查接触样本、姿态积分和摩擦。<a href="read.html?course=world-model#lab">模型偏差实验</a></p>`,
 question:'本项目的世界模型用 8 行连续样本训练，一条样本窗口有几次对齐下一状态的预测？',
 options:['7 次','8 次','16 次'],correct:0,why:'首行提供初态，后面 7 行提供对照。第 8 行的动作缺少下一行状态，训练时不展开。'
},
{
 title:'想象轨迹与 BPTT',summary:'把两步链式法则算到一个具体数字，再用有限差分验算。',
 html:String.raw`
 <h3>固定世界模型，更新策略</h3>
 <p>从回放中取初态和上下文。策略根据预测观测与参考目标产生动作，世界模型推进状态，重复 H 步。B93 的 <code>policy.horizon = 16</code>，共想象 0.32 秒。第 5 课固定了日志动作，这里每一步都要根据刚预测的身体状态重新决策。</p>
 <p>令 <span data-tex="c_0=1,\ c_{t+1}=c_t(1-\hat d_{t+1})"></span>，其中 d̂ 是终止概率。若连续两步终止概率为 0.1 和 0.2，第三次奖励前的存活权重就只剩 0.72。把 γ = 0.99 和末端价值代入，回报部分为</p>
 <p><span data-tex="\hat J=\sum_{t=0}^{H-1}\gamma^t c_t \hat r_{t+1}+\gamma^H c_H V_H"></span>。</p>
 <p>末端价值有上限，取单步奖励上界除以 1 − γ。沿时间反向传播（BPTT）时，模型和末端 Critic 的参数固定，仍要保留它们对输入的导数。若把模型前向整个包进 <code>no_grad()</code>，未来状态对当前动作的梯度就断了。</p>
 <h3>手算两步，再让数值检验</h3>
 <p>把误差缩成一个数 x，初值 1。令动作 a = −kx，模型每步执行 x′ = x + 0.5a。这里仅最小化末端平方误差，便于核对梯度。</p>
 <ol><li>设 b = 1 − 0.5k。第一步得到 x₁ = b，第二步得到 x₂ = b²。</li><li>损失 <span data-tex="L=\tfrac12 x_2^2=\tfrac12 b^4"></span>。两步都用了同一个 k。求导得到 <span data-tex="dL/dk=2b^3(-0.5)=-b^3"></span>。</li>
 <li>取 k = 0.4 得到 x₁ = 0.8、x₂ = 0.64、梯度 −0.512。梯度下降会把 k 增大。再将 k 上下各扰动 0.0001，用两次损失之差除以 0.0002。</li></ol>
 ${slider('反馈系数 k',0,2,.4,.05,'bptt')}
 <details><summary>Critic 怎么从想象轨迹学习？</summary>
 <p>对每一步算时间差分误差 <span data-tex="\delta_t=r_{t+1}+\gamma(1-d_{t+1})V_{t+1}-V_t"></span>，然后从后往前累积 <span data-tex="A_t=\delta_t+\gamma\lambda(1-d_{t+1})A_{t+1}"></span>，窗口末端优势置零。将 <span data-tex="V_t+A_t"></span> 截到同一上限，作为固定目标。这里 λ = 0.95。样本打乱后分为 4 个小批次，用均方误差拟合 Critic，共做 5 轮。它给短窗口后才发生的恢复动作提供了价值信号。</p></details>
 <p><b>梯度对照记录</b>　抄下两个不同 k 的解析值与数值解。两者一致只能证明此例求导正确。还需要回到刚体仿真检验策略有没有利用模型偏差。</p>
 <p><a href="read.html?paper=2610.28480#simulation">对照原论文实验</a> · <a href="${src}learners/policy_learner.py">对照策略更新与 Critic 拟合</a></p>`,
 question:'更新 Actor 时，对世界模型的哪种操作保留了所需的梯度？',
 options:['把预测状态全部 detach','将模型计算放入 no_grad','冻结模型参数，保留输入梯度'],correct:2,why:'策略产生动作，动作影响未来状态和回报。这条计算路径需要保留，即使当前步骤不更新世界模型参数。'
},
{
 title:'训练与选权重',summary:'从仓库搭起训练环境，选择从头训练或接着作者的存档训练，再检查模型有没有学到东西。',
 html:String.raw`
 <h3>先准备与权重匹配的环境</h3>
 <p>浏览器可以回放和对比模型。完整训练需要 Ubuntu 或 WSL Ubuntu、NVIDIA CUDA、Python 3.13、Git 和 uv。在 Linux 终端运行下面的命令，固定到本课使用的版本。</p>
 <pre><code>git clone ${repo}.git
cd supermimic
git checkout ${revision}
uv sync --locked --no-dev</code></pre>
 <p><a href="${src}scripts/train_b93.py">训练入口</a> 核对模型与关节表、64 段 V5 动作及校验值，以及仿真步长与帧率。若启动时报动作或控制配置不匹配，先恢复同版本的模型、动作目录和配置，不要把其他版本的文件混进来。</p>
 <h3>选择一种启动方式</h3>
 <p><b>接着已保存的权重训练</b>　第一次运行可从作者的第 482,900 步开始，追加 20,000 步，目标为 502,900 步。</p>
 <pre><code>bash scripts/b93.sh resume --iterations 20000 --envs 1096</code></pre>
 <p><b>从头训练</b>　若想观察从随机初始化到开始跟踪的过程，改用下面这条命令。20,000 步仅是这次实验的预算。</p>
 <pre><code>bash scripts/b93.sh start --iterations 20000 --envs 1096</code></pre>
 <details><summary>Windows 管理 WSL 训练</summary>
 <p>在仓库根目录用 PowerShell 操作 <a href="${blob}B93.ps1">B93.ps1</a>。第一行启动带画面的续训，第二行查询进度。需要结束时再执行 <code>.\B93.ps1 stop</code>。</p>
 <pre><code>.\B93.ps1 resume -Iterations 20000 -Envs 1096 -Gui
.\B93.ps1 status</code></pre></details>
 <p><a href="${blob}scripts/b93.sh">启动脚本</a> 为这次训练新建日志目录。<code>logs/B93-current.txt</code> 记录当前任务名，<code>logs/B93-checkpoint.txt</code> 指向已保存的本地任务。续训优先用后者，没有该标记时才用 <a href="${tree}checkpoints/latest/">随附存档</a>。续训恢复世界模型、Actor、Critic、优化器、步数和起身课程，经验池与采样器重新填充。</p>
 <h3>观察一次更新</h3>
 <ol><li>1,096 个环境每步产生 1,096 份样本。经验池每个环境存 512 行。回放比例设为 8，更新时取 2 批世界模型样本和 1 批策略初态，各 1,024 条，两边学习率均为 0.0002。显存不足时减少环境数，低于 1,024 个环境时批量自动降到 256。</li>
 <li>检查 <code>logs/任务名/train.log</code> 和 <code>status.json</code>。先看 step、updates 和损失是否正常，再看 <code>weight_max_delta</code> 中各网络被监测的矩阵是否发生变化。<code>per_clip</code> 是采集数，<code>wm_frames</code> 和 <code>policy_starts</code> 分别记录模型用帧数和策略起点数。</li>
 <li><a href="${src}runners/rise_practice.py">重置采样</a> 为起身和回旋踢分别分配 5% 和 6%，其余分给均匀、整段起点和自适应采样。若某个动作长期跟不好，先比较它的采集数与训练用量，再定位摔倒的阶段。</li></ol>
 <h3>保存后怎样选模型</h3>
 <p>把要比较的 <code>latest.pt</code> 和同一任务的 <code>config.json</code> 一起留存，续训还需保留起身课程记录。假设同样的 64 段从头测试，A 有 58 段全程未越阈，B 有 62 段，A 在共同完成的动作上误差更小。先设最低通过率，再选误差较小者。</p>
 ${slider('最低通过率（教学例）',80,100,95,1,'pick')}
 <p>作者权重已见过 V5 动作。重测 64 段能检查回归，评价泛化还需另备训练中没有出现过的动作。想先体验训练与验证的区别，可用<a href="replay.html?clip=L01&amp;mode=lab">简化教学实验</a>，实验结果不能用作 B93 续训存档。</p>`,
 question:'本地已有成功保存的训练任务。运行 resume --iterations 20000 会从哪里开始？',
 options:['从第 0 步开始','从本地存档追加 20,000 步','固定从作者的第 482,900 步开始'],correct:1,why:'启动脚本优先查找本地已保存任务。iterations 是本次追加的预算。'
},
{
 title:'Sim2Sim 验收',summary:'用作者模型作基线，选择自己训练的 latest.pt，再用同帧推理、单步控制和闭环测试定位偏差。',
 html:String.raw`
 <h3>在浏览器对比自己的权重</h3>
 <p>先看 <a href="replay.html?clip=L01">L01 作者权重回放</a>，再选择自己在第 7 课保存的 <code>latest.pt</code>。保持动作、起点和时间轴一致，两套策略都对照同一条 V5 参考。再试 <a href="replay.html?clip=show-spin">助跑蓄力回旋踢</a> 与 <a href="replay.html?clip=rise-front">俯卧撑起</a>，观察出现偏差的第一帧。</p>
 <p><b>文件不兼容时</b>　核对训练任务 <code>SuperMimic-GenCoord-XuanDun</code> 和 <a href="${config}">存档配置</a>。页面在本机检查原始 PyTorch ZIP 存档（上限 48 MiB）、任务、来源指纹、网络结构和归一化数据。检查点内的 <code>fingerprint</code> 对应模型、关节表、动作集与控制配置等来源。它与整个文件的 SHA-256 用途不同，自己的权重更新后，文件摘要通常会变。</p>
 <p>即使改成相同的文件名，其他机器人的策略也不能直接使用。如果提示层尺寸或数值错误，按第 4 课核对网络结构，检查参数是否出现 NaN 或无穷值，换用最近一次正常保存的完整文件。通过格式检查只说明可以尝试运行，跟踪质量要看下面的闭环结果。</p>
 <details><summary>在 Windows 本地复核 CPU 结果</summary>
 <p>在仓库根目录另建 Python 3.10 播放环境，按 <a href="${blob}requirements-play.txt">播放依赖</a> 安装后启动。</p>
 <pre><code>py -3.10 -m venv .venv-play
.\.venv-play\Scripts\python.exe -m pip install -r requirements-play.txt
.\B93-play.cmd</code></pre>
 <p>左右键选动作，空格暂停，R 重播，F5 重载最新权重。用 <a href="${blob}B93-play-four.cmd">B93-play-four.cmd</a> 集中看三种起身和回旋踢。播放器优先读取本地存档，比较作者版本时先核对启动日志中的步数和文件摘要。</p></details>
 <h3>按顺序做三次检查</h3>
 <ol><li><b>同帧推理。</b>将同一份观测和目标送入两个 Actor 实现，比较 31 个原始输出。作者 CPU 播放器在 L01 初始帧的左膝输出约为 0.515524。若此处有明显偏差，先查张量顺序、归一化、旋转矩阵展开顺序和权重版本。</li>
 <li><b>单步控制。</b>按 <a href="${play}">Simulator.reset</a> 读入首帧根位姿、关节角、世界系线速度和关节速度，世界系根角速度要左乘 <span data-tex="R_0^\top"></span>。把初始目标设为当前关节角，上一次原始动作清零。两端施加完全相同的目标，推进 8 个物理步后比较第 1 帧速度与位置。</li>
 <li><b>独立闭环。</b>此后双方各读自己的状态，重新计算动作，与下一帧参考对齐。若触地后才出现偏差，检查摩擦、足底几何、力矩限制、求解器迭代数和步长。同一物理引擎的不同运行环境能检验部署流程。要评价跨引擎迁移，还应另测第二种物理引擎。</li></ol>
 <h3>用实测数据写验收报告</h3>
 <p><a href="${blob}scripts/b93_play.py">桌面播放器</a> 显示当前帧的关节平均绝对误差，另记录首次高度误差超过 0.25 m 或倾斜指标差超过 0.8 的帧。倾斜指标取基座竖轴与世界竖轴的夹角余弦，0.8 没有角度单位。越阈后播放器仍会继续。</p>
 <p>要比较整段动作，取 N 帧、D 个关节，逐项用实际角减参考角，平方后求平均再开方。</p>
 <p><span data-tex="\mathrm{RMSE}=\sqrt{\frac{1}{ND}\sum_{t,j}(q_{tj}-q^{ref}_{tj})^2}"></span></p>
 <p>L01 第 94 至 96 帧左膝误差约 −0.02733、−0.03602、−0.04504 rad。保持前两帧不变，试着改变第三帧。弧度乘 180/π 得到度。</p>
 ${slider('第三帧左膝误差（rad）',-.15,.15,-.04504,.00001,'rmse')}
 <aside><b>一次 CPU 闭环实测</b>　作者第 482,900 步权重在 L01 的 434 帧、31 轴上得到关节 RMSE 4.31°，根位置三维距离的均方根为 2.63 cm。回旋踢未越阈，但根位置均方根误差达 34.61 cm。俯卧撑起在第 216 帧首次越阈。看完一段回放并不代表全程跟踪成功。</aside>
 <p><b>跨仿真报告</b>　记录权重版本、动作、仿真环境、初始条件、首次越阈帧、共同时间段的误差和支撑期足滑。模型与控制参数仅用于仿真。<a href="read.html?course=mujoco#closed-loop">继续检查 MuJoCo 闭环</a></p>`,
 question:'两端喂入完全相同的观测和目标，第一帧网络输出就不一致。应优先排查什么？',
 options:['模型版本、张量顺序和归一化','地面摩擦和接触刚度','第二秒的足滑'],correct:0,why:'固定输入后，物理求解器还没有参与第一次网络计算。先把推理接口对齐，再比较闭环。'
}
];

const calculators={
 pd(a){
  const target=Math.PI*a/4;
  const torque=513.9656526150651*(target-.615794395)-32.720069677255815*.008653596;
  return `a = ${a.toFixed(5)}　目标角 ${target.toFixed(5)} rad　力矩 ${Math.max(-300,Math.min(300,torque)).toFixed(2)} N·m${Math.abs(torque)>300?'（已限幅）':''}`;
 },
 reward:e=>`e = ${e.toFixed(3)} m　单项得分 ${Math.exp(-((e/.1)**2)).toFixed(4)}`,
 ppo(r){
  const clip=Math.min(1.2,Math.max(.8,r));
  return `ρ = ${r.toFixed(2)}　A = 2 时取 ${(2*Math.min(r,clip)).toFixed(2)}　A = −2 时取 ${(-2*Math.max(r,clip)).toFixed(2)}`;
 },
 wm:j=>`第 ${j} 步　误差 ${(.01*j).toFixed(2)} rad　该步平方项 ${((j/10)**2).toFixed(2)}`,
 bptt(k){
  const h=1e-4, loss=v=>.5*(1-.5*v)**4;
  return `k = ${k.toFixed(2)}　解析梯度 ${(-((1-.5*k)**3)).toFixed(6)}　数值梯度 ${((loss(k+h)-loss(k-h))/(2*h)).toFixed(6)}`;
 },
 pick:r=>`门槛 ${r}%　A 90.63%　B 96.88%　`+(r<=100*58/64?'两者都达标，按误差选 A。':r<=100*62/64?'仅 B 达标，选 B。':'两者都未达标。'),
 rmse(e){
  const err=Math.hypot(.02733,.03602,e)/Math.sqrt(3);
  return `误差 ${e.toFixed(5)} rad　RMSE = ${err.toFixed(5)} rad ≈ ${(err*180/Math.PI).toFixed(2)}°`;
 }
};

export function mountLesson(root){
 for(const box of root.querySelectorAll('[data-sm-calc]')){
  const input=box.querySelector('input'), output=box.querySelector('output');
  input.oninput=()=>{output.textContent=calculators[box.dataset.smCalc](+input.value)};
  input.oninput();
 }
}
