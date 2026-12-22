// Website traces and the repository's training checkpoint are distinct.
import {clips,release} from './motions/verified-index.js?v=492900';
import {study} from './sm-lab-data.js?v=492900';
const walk=clips.find(c=>c.id==='L01'),spin=clips.find(c=>c.id==='show-spin');
const rises=clips.filter(c=>c.series==='rise'),riseWarnings=rises.filter(c=>c.stop!=null);
const knee=study.knee[95],toDeg=n=>n*180/(1e6*Math.PI);
const errors=study.knee.slice(94,97).map(([ref,actual])=>+((actual-ref)/1e6).toFixed(5));
const sumSquares=errors.reduce((sum,e)=>sum+e*e,0),rms=Math.sqrt(sumSquares/errors.length);
const label=release.step+' 步';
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
 <h3>在回放中找到左膝</h3>
 <p>想知道机器人为何跟不上，先给这句判断配上数字。今天只追一条信号，<code>left_knee_pitch</code>。从动作文件的第 95 帧出发，后面会一直追到电机目标角和模型输出。</p>
 <ol><li>打开 <a href="replay.html?clip=L01">L01 策略对比</a>，A 选「参考动作」，B 选「${label}」。点播放，看完一次换脚再暂停。</li>
 <li>在下方曲线区选择 <code>left_knee_pitch</code>。拖动播放条到 1.90 s 左右，用前后单帧按钮停在第 95 帧。曲线上的虚线是期望角度，B 线来自闭环仿真。</li>
 <li>读出两条线的值，按「实际减参考」计算误差。</li></ol>
 <details><summary>展开核对读数</summary><p>参考约 ${toDeg(knee[0]).toFixed(2)}°，回放约 ${toDeg(knee[1]).toFixed(2)}°。用未取整的数相减，得到 ${toDeg(knee[1]-knee[0]).toFixed(2)}°。B93 左膝屈曲方向为正，这一帧实际弯曲${knee[1]<knee[0]?'小于':'达到或超过'}参考值。页面的 ${walk.jointRMSE.toFixed(2)}° 统计整段动作的 31 个关节，和单帧左膝误差的范围不同。</p></details>
 <h3>把秒数换成帧号</h3>
 <p>打开 <a href="${repo}">玄盾 B93 项目</a> 的 <a href="${tree}">d7666ed 版本</a>，查看 <a href="${tree}data/b93_all_v5/">V5 目录</a> 里的<a href="${blob}data/b93_all_v5/manifest.json">动作清单</a>。12 类、64 段、23,247 帧，统一为 50 Hz。找到 L01，它有 434 帧。帧号和列号都从 0 起算。</p>
 <p>50 Hz 表示一秒有 50 个等长间隔，因此 <span data-tex="\Delta t=1/50=0.02\,\mathrm{s}"></span>。第 0 帧在起点，第 1 帧在 0.02 s，第 433 帧在 8.66 s。要从时间回到帧号，计算 1.90 ÷ 0.02 = 95。</p>
 ${slider('改变采样频率，观察同一份帧数据的播放速度（Hz）',25,100,50,5,'clock')}
 <p>试试 60 Hz。角度数组没有改变，整段却缩短到约 7.22 s。相邻两帧要在更短时间走完，按这个时钟重算的速度会增加 20%。若仍沿用原来的速度列，模型就会同时收到两套互相矛盾的信号。</p>
 <h3>逐列读懂一个动作文件</h3>
 <p>一个 NPZ 文件装了多组有名字的数组。后续如果自己处理动作，先按下面的顺序核对同一行。</p>
 <ol><li><b>坐标和方向。</b><code>root_pos_w</code> 是世界系的三维位置，单位 m。<code>root_quat_w</code> 的列顺序为 w、x、y、z，单位四元数的模长应接近 1。把 w 移到末尾，模长仍然可能正确，要再看首帧躯干的朝向。</li>
 <li><b>根速度。</b><code>root_lin_vel_w</code> 和 <code>root_ang_vel_w</code> 各有三列，以世界系表达。它们分别用 m/s 和 rad/s。<a href="#sm-8">第 8 课</a>会把其中的角速度转到基座系。</li>
 <li><b>关节。</b><code>joint_names</code> 给出列名。查到左膝列号 3 后，从 <code>joint_pos</code> 和 <code>joint_vel</code> 的第 3 列取值。这两个数组都是 434 行、31 列，单位为 rad、rad/s。角度乘 180/π 才对应网页上的度数。</li></ol>
 <h3>用三个角度验算一次速度</h3>
 <p>先回忆斜率的含义。弯曲角度变化了多少，除以这段时间有多长，就是平均角速度。取第 95 帧两侧各一帧，可以让区间的中点恰好落在第 95 帧。</p>
 <ol><li>第 94、95、96 帧左膝分别为 0.6421027、0.6518116、0.6595812 rad。</li>
 <li>用右端减左端，角度变化约 0.0174785 rad。两端相隔两个周期，共 0.04 s。</li>
 <li>相除得 <span data-tex="\dot q_{95}\approx(q_{96}-q_{94})/(2\Delta t)=0.43696\,\mathrm{rad/s}"></span>。和文件的 0.43696314 rad/s 一致。如果算到 0.874，先查分母是否只用了一个周期。</li></ol>
 <p>片头只取下一帧做前向差分，片尾只取上一帧做后向差分。把下一段的第 0 帧接过来相减，会把重置时的跳变算成运动。<a href="derive.html#velocity">继续推导中心差分与加速度</a></p>
 <h3>在本机复核，再留下实验记录</h3>
 <p>浏览器练习做到这里已经可以进入下一课。有仓库的读者可以在仓库根目录，用安装了 NumPy 的 Python 执行下段程序。环境搭建见<a href="#sm-7">第 7 课</a>。</p>
 <pre data-lang="Python"><code>import numpy as np
with np.load("data/b93_all_v5/L01.npz", allow_pickle=False) as m:
    j = m["joint_names"].tolist().index("left_knee_pitch")
    q = m["joint_pos"][:, j].astype(float)
    fps = float(m["fps"].item())
    print(len(q), (len(q)-1)/fps, j)
    print((q[96]-q[94])*fps/2, m["joint_vel"][95, j])</code></pre>
 <p>第一行应得到 <code>434 8.66 3</code>，第二行的两个值都约为 0.43696。在关节映射表里写下 L01、50 Hz、0–433 帧、左膝列 3 和第 95 帧的带符号误差。</p>
 <aside>网页回放展示 ${label} 的闭环轨迹。后面拆解网络和控制量时，使用课程仓库随附的训练快照，便于你用<a href="${play}">本地播放器</a>逐行复算。两者共用 V5 参考动作，实际关节角会随权重改变。</aside>`,
 question:'第 95 帧的中心差分用第 94 和 96 帧，相减后该除以多长时间？',
 options:['0.02 秒','0.04 秒','0.06 秒'],correct:1,why:'第 94 帧到第 96 帧跨过两个 20 毫秒的间隔。'
},
{
 title:'关节映射与 PD',summary:'从策略输出算到目标角和力矩，再从惯量推导仿真增益。',
 html:String.raw`
 <h3>左膝在四张表里的地址</h3>
 <p>本课用仓库 <code>checkpoints/latest</code> 随附的快照复现实验。它在第 95 帧的左膝比参考少弯约 2.06°。先沿着名字查清每个索引。如果把膝关节指令写到脚踝，调大增益只会让错误更明显。</p>
 <ol><li>动作文件第 3 列是 <code>left_knee_pitch</code>。在 <a href="${assets}xuandun_b93.xml">模型</a> 中搜索这个名字，确认它同时出现在关节和驱动器定义里。</li>
 <li>自由基座的位置有 3 个分量，四元数有 4 个分量，所以左膝位置地址是 <code>qpos[7+3]</code>。基座的线速度和角速度各 3 维，左膝速度地址是 <code>qvel[6+3]</code>。四元数有单位长度约束，描述其转动只需要 3 个角速度分量。</li>
 <li>自由基座没有对应的位置电机。B93 的 31 个执行器恰好按这组关节排序，左膝指令写到 <code>ctrl[3]</code>。换模型时要查地址和传动关系，不能普遍假定这三个偏移。</li></ol>
 <details><summary>用原版播放器核对地址和传动</summary>
 <p>先按<a href="#sm-8">第 8 课</a>准备 CPU 播放环境。在仓库根目录执行以下 Python，其中最后一行核对执行器连接到的实际关节。</p>
 <pre data-lang="Python"><code>from pathlib import Path
from scripts.b93_play_policy import Simulator
sim = Simulator(Path("checkpoints/latest"))
name = "left_knee_pitch"
j = sim.m.joint(name)
a = sim.m.actuator(name)
print(j.qposadr[0], j.dofadr[0], a.id)
assert sim.m.actuator_trnid[a.id, 0] == j.id</code></pre>
 <p>应得到 <code>10 9 3</code>。如果第一处不同，检查模型有没有额外关节。如果最后一项不同，核对驱动器顺序。</p></details>
 <h3>从单位和正方向开始</h3>
 <p>若零位相差 b，两个轴方向用 s = ±1 表示，换算式为 <span data-tex="q_m=sq_r+b"></span>。对时间求导，常量 b 消失，所以 <span data-tex="\dot q_m=s\dot q_r"></span>。例如源角 0.30 rad、s = −1、b = 0.10 rad，模型应填 −0.20 rad。源角继续增大时，模型角度应减小。</p>
 <p>打开 <a href="xuandun.html">整机 3D</a>，只动左膝，再只动右膝。记下屈曲时的符号。检查<a href="${assets}joint_parameters.csv">关节表</a>中两侧的上下限，理解为什么镜像同一个动作时不能直接复制数值。原始 V5 文件已经在模型坐标下，无需再次翻转。</p>
 <h3>把策略输出换成目标角</h3>
 <p>CPU Play 先逐轴计算 <span data-tex="q^*=q_{home}+s_a a"></span>。这里 <span data-tex="s_a"></span> 是每单位输出对应的弧度，和前面的方向符号不同。查 <a href="${assets}config/training.json">policy_radians_per_unit</a>，左膝零位为 0，缩放为 π/4。</p>
 <ol><li>第 95 帧 Actor 输出 0.809743，目标角为 0.635971 rad。</li><li>当前实测角 0.615794 rad，所以伺服器的目标差约 0.020177 rad。</li><li>第 95 帧参考角却是 0.651812 rad。策略还要考虑下一步运动、支撑和躯干稳定，目标角可以和参考角不同。把参考角直接写进控制器会改变实验。</li></ol>
 <h3>用惯量求出一组 PD 增益</h3>
 <p>先把身体简化成一个转动惯量为 J 的关节。相同力矩下，惯量越大，角加速度越小。暂忽略重力、接触和其他轴的运动，固定目标角，并给转速加一个反向阻尼。</p>
 <p><span data-tex="J\ddot q=K_p(q^*-q)-K_d\dot q"></span></p>
 <p>令 <span data-tex="e=q-q^*"></span>。目标固定时 <span data-tex="\dot e=\dot q"></span>，<span data-tex="\ddot e=\ddot q"></span>。把右边两项移到左边再除以 J。</p>
 <p><span data-tex="\ddot e+(K_d/J)\dot e+(K_p/J)e=0"></span></p>
 <p>对照标准二阶方程，速度项系数为 <span data-tex="2\zeta\omega_n"></span>，位置项系数为 <span data-tex="\omega_n^2"></span>，所以 <span data-tex="K_p=J\omega_n^2"></span>，<span data-tex="K_d=2\zeta J\omega_n"></span>。频率从 Hz 换到 rad/s 要乘 2π。</p>
 <p><a href="${src}b93_control.py">仿真配置</a>取 10 Hz、阻尼比 2。左膝自由轴等效惯量约 0.130189 kg·m²，代入得到 513.97 N·m/rad 和 32.72 N·m·s/rad。双侧髋外展轴有例外，各自复用同侧髋俯仰增益。设计频率与实际闭环带宽要分开测量。</p>
 <details><summary>关节表里的自由轴惯量从哪里来？</summary>
 <p>零位时先忽略速度和重力项，写成 <span data-tex="M\ddot q=\tau"></span>。只对第 j 轴施加单位力矩，其余轴自由，解得该轴加速度为 <span data-tex="(M^{-1})_{jj}"></span>。由力矩除以角加速度得到 <span data-tex="J_j=1/(M^{-1})_{jj}"></span>。其他轴锁住时边界条件已改变。这里把它用作调参近似，重复加到模型的转子惯量上会改变被控对象。</p>
 <p><a href="derive.html#inertia">从动能推导惯量</a> · <a href="derive.html#pd">闭环方程</a> · <a href="derive.html#roots">二次方程的根</a></p></details>
 <h3>看力矩何时达到上限</h3>
 <p>第 95 帧的角速度为 0.008654 rad/s。比例项约 +10.37 N·m，阻尼项约 −0.28 N·m，合力矩约 +10.09 N·m。先猜把输出翻倍会发生什么，再试着拖动。</p>
 ${slider('改变左膝策略输出 a',0,2,.80974,.00001,'pd')}
 <p>取 a = 2，控制律要求的力矩超过 +300 N·m，仿真执行器达到上限。查 <code>control.csv</code> 时看本次控制配置的峰值列。这里的实验参数仅用于仿真。</p>
 <p><a href="${play}">播放脚本</a>把电机设为隐式位置伺服，写进 ctrl 的是目标角。指令每 20 ms 更新一次，期间保持 8 个 2.5 ms 物理步。状态每个子步都在变，滑块算的是当前瞬间。下一帧左膝实际变为 0.614540 rad，尽管控制器要求正力矩。整机还受重力、接触和多关节耦合影响。</p>
 <p>把左膝地址、单位、目标角、峰值写进关节映射表。再到<a href="derive.html#experiment">单轴响应实验</a>，只增大惯量，先观察反应，再按上式同比例增大两个增益，比较达到目标所需的时间。</p>`,
 question:'如果 qₘ = −qᵣ + 0.1 rad，参考角速度是 +0.4 rad/s，模型里该填多少？',
 options:['−0.4 rad/s','−0.3 rad/s','+0.4 rad/s'],correct:0,why:'对时间求导时，固定偏置的导数为零，方向的负号保留。'
},
{
 title:'观测与奖励',summary:'拼出 B93 实际使用的 103 维观测和 710 维目标，理解策略怎样得到反馈。',
 html:String.raw`
 <h3>分清当前状态、下一步目标和奖励</h3>
 <p>用仓库随附的快照重放 L01，暂停在 第 95 帧。机器人已经走到了这里，能看到自己的姿势和接下来的参考动作。它必须选一个控制量，等仿真推进后，才知道这一步做得怎样。把这次选择拆开，强化学习的几个变量就能对上代码。</p>
 <ol><li><b>观测</b>回答现在身体怎样。左膝实际角为 0.615794 rad。</li>
 <li><b>目标</b>回答往哪里走。下一参考帧的左膝为 0.659581 rad。</li>
 <li><b>动作</b>由策略计算。左膝收到的 0.809743 经<a href="#sm-2">第 2 课</a>的换算，得到目标角 0.635971 rad。</li>
 <li><b>转移和反馈</b>由仿真或世界模型给出。第 96 帧实际角为 0.614540 rad。跟踪、速度、身体姿态和代价共同决定这一动作的收益。</li></ol>
 <p>即使某一帧弯得更准，如果下一步因此摔倒，之后很多帧的回报也会损失。训练要同时处理这两段时间。</p>
 <h3>把 103 个数按顺序放好</h3>
 <p>查 <a href="${config}">runner_cfg</a>，当前配置用 <code>actor_obs = rep_state</code>，历史长度 1。<a href="${play}">Actor.__call__</a> 先拼 72 维状态，再接 31 维上一拍动作。以下区间沿用 Python 切片，包含左端，排除右端。</p>
 <ol><li><code>[0:4]</code> 是高度和基座系的世界向下方向。实测约为 [1.0069, 0.1071, −0.0170, −0.9941]。高度单位 m，方向向量无量纲。</li>
 <li><code>[4:10]</code> 是基座系线速度与角速度，各 3 项。</li>
 <li><code>[10:41]</code> 放 31 个绝对关节角，<code>[41:72]</code> 放 31 个角速度。左膝分别在第 13、44 列。</li>
 <li><code>[72:103]</code> 放上一拍原始动作。第 75 列是 0.787465。若填成了 0.809743，就把尚未计算的本拍结果提前给了模型。第 0 帧用零向量。</li></ol>
 <details><summary>为什么要转到身体坐标系？</summary>
 <p>假设机器人朝世界系 +Y 走，世界速度为 [0, 1, 0]，它自己感觉仍是沿身体 +X 前进。令 R 把身体坐标变到世界坐标，那么反过来，列向量左乘 <span data-tex="R^\top"></span>，行向量右乘 R。</p>
 <p>本帧世界线速度 [0.26124, 0.12839, 0.06615] 经过 <code>v[:3] @ R</code> 得 [0.24127, 0.15101, 0.08995] m/s。重力方向 [0, 0, −1] 右乘 R 就是 <code>-R[2]</code>。自由关节的角速度已经在基座系，不能再转一次。</p></details>
 <h3>为什么目标有 710 维</h3>
 <p>同样的膝角，下一拍可能要蹬地，也可能要收腿。只给一个目标姿势，几乎看不出运动的方向。项目给了未来十个采样点和对应的速度。</p>
 <p>CPU Play 在第 95 帧从 96 开始，每隔 5 帧取样，依次为 96、101、106、111、116、121、126、131、136、141。窗口覆盖未来 0.02 到 0.92 秒，超出片尾的索引重复最后一帧。把 t 改成 430，十个索引中只有第一个是 431，其余全是 433。</p>
 <p>用<a href="#sm-8">第 8 课</a>的 CPU 播放环境，在仓库根目录运行下面的示例。它先重放到第 95 帧，再按 <a href="${play}">Play</a> 的顺序拼接目标。</p>
 <pre data-lang="Python"><code>from pathlib import Path
import numpy as np
from scripts.b93_play_policy import Simulator, rot
sim = Simulator(Path("checkpoints/latest"))
sim.reset("L01")
for _ in range(95):
    sim.tick()
t, seq, q = sim.t, sim.seq, sim.d.qpos
R = rot(q[3:7])
idx = np.minimum(t + 1 + 5*np.arange(10), 433)
angles = seq["angles"][idx]
pos = (seq["ref"][idx, :3] - q[:3]) @ R
ori = (R.T @ seq["R"][idx])[:, :, :2]
goal = np.concatenate([
    angles.ravel(), pos.ravel(), ori.ravel()
])
print(goal.shape, goal[3], goal[34])
print(goal[620:623], goal[650:656])</code></pre>
 <p>示例把 L01 末帧写成了 433。换动作时请用 <code>len(seq["ref"])-1</code>。输出第一项应是 <code>(710,)</code>，按下面三段逐项核对。</p>
 <ol><li>每帧先放 31 个角和 31 个速度，10 × 62 = 620。第 3 列应为 0.659581，第 34 列应为 0.339630。</li>
 <li>再放相对当前基座的根位置，10 × 3 = 30。第 620–622 列约为 [−0.01188, −0.00991, −0.00514] m。</li>
 <li>最后放相对旋转矩阵的前两列，按行展平，10 × 6 = 60。第 650–655 列约为 [0.99781, 0.01042, −0.00908, 0.99974, 0.06549, −0.02016]。检查相邻两项是否来自同一行。</li></ol>
 <details><summary>训练代码中为什么没有显式加 1？</summary>
 <p><a href="${src}representations.py">goal_window_indices</a> 直接以命令管理器给出的 motion_times 为首个目标索引，再加 0、5、10 等偏移。Play 的 t 指当前仿真帧号，首个目标用 t + 1。移植时分别记录当前身体帧号和首个目标索引，先确认这两个量的定义，再决定是否要补 1。若只看变量名，给已经指向下一目标的索引再加一次，就会错开 20 ms。</p></details>
 <p>这三块要整体连接。若每帧都塞入角、速度、位置、朝向再接下一帧，长度依然是 710，但第 62 列就错了。排查这种问题要看分界处的值。</p>
 <h3>误差怎样变成得分</h3>
 <p>第 95 帧根位置偏差约为 0.025 m。假设只看这一项，教学尺度取 0.10 m。先除以尺度消去单位，再平方，最后用 <span data-tex="r=\exp[-(e/0.10)^2]"></span> 变成得分。代入 0.025，得到约 0.9394。</p>
 ${slider('改变根位置误差（m）',0,.25,.025,.005,'reward')}
 <p>调到 0.10 和 0.20 m。前者得 0.368，后者只剩 0.018。误差很大时，继续偏离对得分的影响很小。若从未接近过正确姿势，要检查重置采样是否给过足够的成功机会。</p>
 <p><a href="${src}utils/tracking_reward.py">训练奖励</a>给不同项设置独立权重与尺度。全局根位置测世界坐标偏差，身体相对项把参考姿态按当前平面位置和朝向重新对齐。因此步形可以很像，走过的路径却已经偏了。另有动作变化和越限代价。</p>
 <h3>检查错一帧的后果</h3>
 <p>在<a href="${src}envs/world_model_env.py">想象环境</a>里按顺序看 <code>step</code>。先推进身体，再按当前保存的参考评估奖励和终止，随后推进命令。网页验收则按相同时间戳比较两条轨迹。重写训练时应核对两边更新参考的时机，别把验收误差直接当作训练奖励。</p>
 <p>打开<a href="replay.html?clip=show-spin">助跑蓄力回旋踢</a>，分别停在 71、95 和 150 帧。对照<a href="${src}runners/b93_focus.py">分阶段代价</a>，71–81 帧强化蹬地，82–117 帧是主要腾空段，150 帧起才增加足部平面速度与倾斜约束。参考脚在腾空时会移动，全程强行压低脚速会妨碍起跳。</p>
 <p>把即时得分沿时间相加，得 <span data-tex="G_t=r_{t+1}+\gamma G_{t+1}"></span>。若后两步得 1 和 2 后结束，本项目折扣为 0.99，从末步倒推得 1 + 0.99 × 2 = 2.98。把本课的 13、44、75、620、650 五个列号填进输入表。<a href="read.html?course=book-rl">强化学习基础</a> · <a href="read.html?course=policy-io#tensor">检查张量顺序</a></p>`,
 question:'第 95 帧生成动作时，CPU Play 目标窗口的第一帧和最后一帧是什么？',
 options:['95 和 104','96 和 146','96 和 141'],correct:2,why:'第一帧是 95 + 1，取 10 帧只跨 9 个间隔。末帧是 96 + 9 × 5。'
},
{
 title:'Actor、Critic 与 PPO',summary:'沿着权重矩阵追踪一次前向计算，再比较 PPO 与 SuperMimic 的更新方法。',
 html:String.raw`
 <h3>先用一个数字检查归一化</h3>
 <p>从<a href="#sm-3">第 3 课</a>找到观测第 13 列。用仓库随附的快照重放时，左膝角是 0.615794 rad。打开 <a href="${play}">Actor.norm</a>，看到它要从权重取这一列的均值和标准差。为什么不直接把角度送进去？如果一列是毫米、另一列是弧度，同样的权重乘上两列后，前者可能大出几个数量级。</p>
 <p>这个存档的均值约 0.915392，标准差约 0.584005。按播放代码计算</p>
 <p><span data-tex="\frac{0.615794-0.915392}{0.584005+0.01}\approx -0.50437"></span></p>
 <p>负号只表示低于训练均值。观测用 <code>obs_normalizer</code>，目标用 <code>goal_normalizers.motion</code>。一次只播放一个环境也要沿用训练统计。若用单个样本重算均值，每一列都会被减成零。</p>
 <h3>追踪第一个隐藏单元</h3>
 <p>多层感知机（MLP）就是把几次矩阵运算和非线性变换串起来。打开<a href="${src}models.py">网络定义</a>，跟着 <code>build_mlp</code> 看目标编码器第一层。</p>
 <ol><li><b>Linear。</b>710 个输入乘上一个 [512, 710] 权重矩阵，再加 512 个偏置。第一行有 710 项乘积，求和再加该行偏置，得到第一个隐藏值。第 95 帧实测约 −0.04717。</li>
 <li><b>LayerNorm。</b>在这一条样本的 512 个输出上算均值和方差，减均值、除以带稳定项的标准差，再乘每个通道学习到的增益、加偏置。第一项变成 −0.02404。它用的是当前层内的统计，与输入端不同。</li>
 <li><b>GELU。</b>将 u 乘标准正态累计分布函数 <span data-tex="\Phi(u)"></span>。接近零时乘数接近 0.5，第一项变成 −0.01179。若把所有非线性与归一化都去掉，多层线性变换可以合并成一次，表达能力会受限。</li></ol>
 <p>只算首个 Linear 的参数，把每个神经元的 710 个权重与 1 个偏置相加，再乘 512，得到 364,032。LayerNorm 的 512 个增益和 512 个偏置另计。</p>
 <h3>把目标和身体状态合在一起</h3>
 <p>核对 <a href="${config}">这份训练配置</a>。motion 任务占比为 1，velocity 为 0。这一轮只走动作跟踪编码器。</p>
 <ol><li>目标编码器依次为 710 → 512 → 256 → 128 → 32。末层线性输出再过 tanh 得到 z。第 95 帧第一项从 −0.109126 变为 −0.108695。</li>
 <li>把 z 放前面，拼入 103 维归一化观测，共 135 维。第 13 列左膝移到了第 45 列。135 → 512 → 256 → 128 → 31 是解码器宽度。输出最后一层是线性层，末尾没有额外的 tanh。</li>
 <li>左膝读输出第 3 项，约 0.809743。回到<a href="#sm-2">第 2 课</a>换算成 0.635971 rad。使用 64 个并行环境时每行对应一个环境，输出形状为 [64, 31]，关节顺序不变。</li></ol>
 <details><summary>自己重放这次前向计算</summary>
 <p>用<a href="#sm-8">第 8 课</a> CPU 播放环境，在仓库根目录执行。网络冻结，连续推进 95 个控制周期才得到本课输入，直接把参考姿态填进第 95 帧会改变整个状态历史。</p>
 <pre data-lang="Python"><code>from pathlib import Path
from scripts.b93_play_policy import Simulator
s = Simulator(Path("checkpoints/latest"))
s.reset("L01")
for _ in range(95):
    s.tick()
w = s.actor.w
mu = w["obs_normalizer._mean"].flatten()[13].item()
sd = w["obs_normalizer._std"].flatten()[13].item()
print((s.d.qpos[10]-mu)/(sd+0.01))
print(s.prev[3], s.action()[3])</code></pre>
 <p>预期约为 −0.50437、0.787465、0.809743。首项错，先查角度单位和统计量。首项对、上次动作错，往前找第一次分叉。</p></details>
 <h3>Critic 为什么需要 817 列</h3>
 <p>Actor 选动作。Critic 预测「从这里继续按当前策略走，未来还能得到多少折扣回报」。同一个落脚姿态在不同摩擦下，后续收益可能差很多。训练时，仿真器知道地面的参数，价值网络可以利用这些信息减少估计的不确定性。</p>
 <p><a href="${src}envs/world_model_env.py">想象环境</a>拼接 72 维状态、710 维目标和 35 维<a href="${src}sim_context.py">仿真上下文</a>。上下文有足底摩擦 1 维、基座质心偏移 3 维和编码器偏差 31 维。Critic 的宽度为 817 → 256 → 128 → 1。末端只有一个数，表示当前状态的价值。CPU 播放只执行 Actor。</p>
 <h3>PPO 怎样决定一次更新</h3>
 <p>用一个对照实验理解 PPO。采样时把某个动作的旧策略对数概率存下来。更新时仍在同一个状态评估同一个动作，取新旧对数概率之差的指数，得到概率密度比 ρ。优势 A 衡量它比预期好多少。例如一次回报 2.98，价值估计 0.98，简单相减得到 +2。</p>
 <p>若 A 为正，希望提高该动作概率。若 A 为负，希望降低。PPO 在原目标和裁剪目标之间取较小者，再最大化样本平均。这里用 0.2 的裁剪范围。</p>
 <p><span data-tex="L=\min(\rho A,\mathrm{clip}(\rho,0.8,1.2)A)"></span></p>
 ${slider('调节新旧策略概率比 ρ',.4,1.6,1.4,.05,'ppo')}
 <p>当 ρ = 1.4 且 A = 2，未裁剪得 2.8，裁剪后取 2.4。若 A = −2，取更小的 −2.8。试着拖到 0.6，观察轮到哪一项停止变化。这里限制的是优化目标的收益，仍可能出现超出区间的概率比。</p>
 <h3>回到 SuperMimic 看更新路径</h3>
 <p>在 <a href="${src}learners/policy_learner.py">_train_batch</a> 里搜索 <code>ret</code> 和 <code>_bootstrap</code>。当前项目让动作通过世界模型改变未来状态，直接沿这条路径反传回报，Critic 补足展开窗口以后的价值。上面的 PPO 用来对照，改动裁剪范围不会改变这条训练路径。</p>
 <p>打开 <a href="compare.html?fault=swap&amp;frame=7">关节错位实验</a>，观察交换两列后矩阵运算为何仍能运行。该实验使用合成策略。回到 B93 输入表，补上编码器输出、解码器第 45 列和末端左膝动作。延伸阅读 <a href="read.html?paper=1707.06347">PPO</a> 与 <a href="read.html?paper=1506.02438">GAE</a>。</p>`,
 question:'两种训练都可以用 Critic。哪一项最能说明 SuperMimic 的策略梯度从哪里来？',
 options:['给每个关节拟合独立价值','沿可微动力学反传想象回报','裁剪新旧策略概率比'],correct:1,why:'SuperMimic 沿模型预测的多步状态转移求导。Critic 负责补上展开窗口以后的回报。'
},
{
 title:'学习动力学',summary:'从 37 个速度增量还原下一状态，检查连续预测在触地之后是否漂移。',
 html:String.raw`
 <h3>先给世界模型一道预测题</h3>
 <p>回想<a href="#sm-2">第 2 课</a>的疑问。左膝当前速度略大于零，电机还在给正力矩，20 ms 后左膝却往反方向动了。仅知道参考姿势无法回答这个问题。世界模型要学的正是「在这个身体状态、接触环境下，发出这组动作，下一步会怎样」。</p>
 <p>先做一个不需要神经网络的基线。假定速度保持不变，直接把第 95 帧速度乘 0.02 加到当前位置。得到约 0.615967 rad。实际第 96 帧是 0.614540 rad。偏差只有约 0.00143 rad，但运动方向已经错了。</p>
 <p>看<a href="${src}runners/supermimic_runner.py">采集代码</a>中的 <code>_step_and_store</code>。每次推进刚体仿真，记录推进前的状态、原始动作、上一次动作、目标帧号、仿真上下文和回合边界。只要下一行仍在同一回合，它就提供了可以拿来对照的结果。</p>
 <h3>区分身体状态和运动参考</h3>
 <p><a href="${src}models.py">Dynamics.forward</a> 先把 31 维原始动作换成目标角，再把目标角和 72 维状态分别归一化，最后拼入 35 维仿真上下文。网络依次为 138 → 512 → 512 → 256 → 37。</p>
 <ol><li><a href="#sm-3">第 3 课</a>的 710 维目标用于策略选动作。只要已经知道发出的目标角，动力学模型就能学习执行它的后果。它也可以学习执行错误指令后摔倒的后果。</li>
 <li>如果两次试验只改足底摩擦，身体和目标角可能完全相同，下一时刻的滑移却不同。把摩擦、质心偏移和编码器偏差作为条件，能让模型区分这些试验。</li>
 <li>输出前 3 项是当前基座系的线速度增量，后 3 项是角速度增量，其余 31 项给关节。左膝读第 6 + 3 = 9 列。增量已经跨过一个控制周期，单位是 rad/s，再乘一次 0.02 才加到速度上会把变化缩小 50 倍。</li></ol>
 <h3>从八个物理步推出 9/16</h3>
 <p>记当前关节速度为 v、一个周期的速度增量为 Δv。得到下一步速度很简单，<span data-tex="v'=v+\Delta v"></span>。但积分位置究竟用起点速度、终点速度，还是二者平均？看看半隐式积分每个子步的顺序。</p>
 <ol><li>用均匀加速度做近似。先更新速度，第 i 个子步末是 <span data-tex="v_i=v+i\Delta v/8"></span>，i 从 1 到 8。</li>
 <li>每个子步用刚更新的速度推进位置，时间间隔为 0.02/8 秒。速度 v 的贡献出现 8 次，增量的系数则从 1/8 一直加到 8/8。</li>
 <li>因为 1 + 2 + … + 8 = 36，平均系数为 36/64 = 9/16。于是得到</li></ol>
 <p><span data-tex="q'=q+0.02(v+9\Delta v/16)"></span></p>
 <p>把 8 改成 n，一般形式是 <span data-tex="(n+1)/(2n)"></span>。当 n 很大时才趋近 1/2。<a href="${src}representations.py">广义坐标表示</a>另存根位置和四元数。它用基座速度更新位姿，再把速度和重力方向转到新的基座系。</p>
 <h3>做一次可以复算的积分实验</h3>
 <p>先把网络输出换成从记录里读出的真实速度变化，单独测试积分近似。使用原版 CPU 的第 95 至 96 帧。</p>
 <pre data-lang="Python"><code>q0, q1 = 0.615794395, 0.614539838
v0, v1 = 0.008653596, -0.097739724
for c in [0, 0.5, 9/16, 1]:
    pred = q0 + 0.02*(v0 + c*(v1-v0))
    print(c, round(pred, 6), round(pred-q1, 6))</code></pre>
 <p>9/16 这一项得到 0.614771 rad，误差约 +0.000231 rad。即使知道准确的终点速度，接触和力矩也可能让中间的加速度变化，积分近似仍有残差。这个数不能写成世界模型的预测误差。</p>
 <details><summary>如果网络把末速度多估了 0.1 rad/s，会怎样？</summary>
 <p>把上面程序的 v1 改成 0.002260276。初始角度、初始速度和实测终点保持不变。式子中只有 Δv 增加 0.1，于是预测角度增加 0.02 × 9/16 × 0.1 = 0.001125 rad。9/16 那一行现在应显示约 0.615896 rad，误差约 +0.001356 rad。</p>
 <p>用新误差减去原先的 +0.000231 rad，恰好得到速度偏差带来的那一部分。只比较一次预测和实测，会把积分近似和速度预测的影响混在一起。连续滚动时误差还会改变下一步的输入，不能每一步都直接加 0.001125。</p></details>
 <p>换成 L01 的参考数组复算。第 95 帧角度为 0.651812，速度从 0.436963 变到 0.339630 rad/s。代入得 0.659456 rad，与文件的 0.659581 rad 相差约 0.000125 rad。参考轨迹与策略仿真是两组不同的序列，不能混用初值和终值。</p>
 <h3>把一次预测延伸到七步</h3>
 <p><code>wm.horizon = 8</code>。<a href="${src}replay_buffer.py">经验池</a>从同一个环境的同一回合抽连续 8 行。假设抽到了第 95 到 102 帧。初态取 95，用日志中第 95 个动作预测第 96 帧。保留预测状态，配上日志中第 96 个动作，继续预测 97。最后对齐 102，合计 7 次转移，覆盖 0.14 秒。第 102 个动作没有对应的下一行可打分。</p>
 <p>如果第 98 帧结束了这个回合，下一行可能重置到另一种姿态。这个窗口必须丢弃。日志一旦出现 <code>no valid sequences</code>，检查回合是否反复在 8 行以内结束、初始姿态和终止条件是否正常。</p>
 <p><a href="${src}learners/wm_learner.py">模型损失</a>把各组均方误差除以各自名义误差的平方，再按通道数加权。关节位置组尺度为 0.10 rad。假设每一步都同向多预测 0.01 rad，看看单个关节在第 j 步的平方项。</p>
 ${slider('连续预测步数 j',1,7,7,1,'wm')}
 <p>第 7 步的 0.49 只对应一个通道、一个时刻。<code>Loss/state</code> 还包含其他时刻、关节速度和根位姿。拿总损失开方直接解释成角度会混淆单位。</p>
 <h3>定位从触地开始的漂移</h3>
 <ol><li>从未参与拟合的仿真日志中选一段跨过换脚的窗口。固定动作和上下文，每一步都从记录里的真实状态开始，只预测下一步。</li>
 <li>对同一窗口只在第一行初始化，后面都接预测状态。仍用记录动作。把两次试验的左膝误差、根高度误差和误差开始变大的帧号并排记录。</li>
 <li>若第一轮也在触地时跳变，优先检查接触样本、摩擦与时间对齐。若第一轮很小、第二轮持续变大，检查速度偏置和姿态积分。若两轮都好、换成策略闭环才退化，进入下一课看动作如何反馈到模型。</li></ol>
 <p><a href="read.html?course=world-model#lab">做模型偏差实验</a>。不具备训练环境时，用上面的积分实验保留两组误差，注明用了记录速度。</p>`,
 question:'本项目的世界模型用 8 行连续样本训练，一条样本窗口有几次对齐下一状态的预测？',
 options:['7 次','8 次','16 次'],correct:0,why:'首行提供初态，后面 7 行提供对照。第 8 行的动作缺少下一行状态，训练时不展开。'
},
{
 title:'想象轨迹与 BPTT',summary:'把两步链式法则算到一个具体数字，再用有限差分验算。',
 html:String.raw`
 <h3>把日志动作换成策略现场决策</h3>
 <p><a href="#sm-5">第 5 课</a>用日志动作检验模型。现在从经验池取一个真实初态与仿真上下文，第一步由 Actor 选动作，世界模型给出下一状态。第二步 Actor 看到的是刚预测的身体姿势，可能改变落脚位置。这个过程称为想象轨迹。</p>
 <p><code>policy.horizon = 16</code>，每步 20 ms，共想象 0.32 秒。对照<a href="#sm-5">第 5 课</a>，那里 8 行数据只能监督 7 次转移。这里的 16 指循环实际执行的次数。</p>
 <ol><li>在 <a href="${src}learners/policy_learner.py">_train_batch</a> 找到 Actor 输出动作的位置。</li><li>顺着 <code>wm_env.step</code> 进入<a href="${src}envs/world_model_env.py">世界模型环境</a>，依次找预测状态、奖励、终止概率。</li><li>返回第一处循环，确认下一拍用的是新观测。思考第 0 步的动作怎样影响第 15 步的奖励。</li></ol>
 <h3>摔倒以后还应不应该计分</h3>
 <p>如果直接把预测的所有奖励相加，模型可能在已经失衡的姿态上继续得分。这里用一个介于 0 和 1 之间的终止概率。高度差和倾斜差各除以对应阈值，取较大者 u，再算 <span data-tex="\hat d=\sigma((u-1)/0.05)"></span>。恰好到阈值时概率是 0.5，超过阈值越多越接近 1。</p>
 <p>令存活权重 <span data-tex="c_0=1"></span>，每一步结束后更新 <span data-tex="c_{t+1}=c_t(1-\hat d_{t+1})"></span>。若最初两步的终止概率分别为 0.1 和 0.2，第三次奖励之前只剩 0.9 × 0.8 = 0.72。再乘折扣 0.99²，第三次奖励对总和的系数约为 0.706。</p>
 <p><span data-tex="\hat J=\sum_{t=0}^{H-1}\gamma^t c_t\hat r_{t+1}+\gamma^Hc_HV_H"></span></p>
 <p>如果恢复站立发生在窗口外，末端 Critic 的估计 <span data-tex="V_H"></span> 仍能给当前动作反馈。代码把它限制在单步奖励上界除以 1 − γ 以内。这个上限来自等比级数，假设未来每一步都拿到相同的最高奖励，即使一直存活也超不过这个和。</p>
 <h3>手算两步反向传播</h3>
 <p>为了看清每一步的导数，把身体误差缩成一个数 x，初值 1。动作是 <span data-tex="a=-kx"></span>，动力学为 <span data-tex="x'=x+0.5a"></span>。本例只最小化末端平方误差。两个时刻共享同一个反馈系数 k。</p>
 <ol><li>设 b = 1 − 0.5k。第一步得到 x₁ = b，第二步得到 x₂ = bx₁ = b²。</li>
 <li>对第二步用乘积法则。<span data-tex="dx_2/dk=(-0.5)x_1+b(-0.5)"></span>。前项来自第二次决策，后项来自第一次动作改变了第二次的输入。两项相加得到 −b。</li>
 <li>损失为 <span data-tex="L=\tfrac12 x_2^2"></span>。由链式法则，<span data-tex="dL/dk=x_2(-b)=-b^3"></span>。取 k = 0.4，得到 x₁ = 0.8、x₂ = 0.64、损失 0.2048、梯度 −0.512。</li></ol>
 <p>若学习率为 0.1，一次普通梯度下降给出 k = 0.4512。现在把 k 上下各扰动 0.0001，用两次损失之差除以 0.0002。先猜方向，再拖动核对。</p>
 ${slider('反馈系数 k',0,2,.4,.05,'bptt')}
 <details><summary>只得到 −0.256，可能断了哪条路径？</summary>
 <p>把 x₁ 当成常数会丢掉乘积法则的后一项，刚好只剩一半。在下面的循环中，仅在第一次迭代末尾对 x 调用 <code>x = x.detach()</code>。前向数值保持相同，反向结果却会变化。</p>
 <pre data-lang="Python"><code>import torch
k = torch.tensor(0.4, requires_grad=True)
x = torch.tensor(1.0)
for t in range(2):
    x = x + 0.5*(-k*x)
    # if t == 0: x = x.detach()
loss = x.square()/2
loss.backward()
print(loss.item(), k.grad.item())</code></pre>
 <p>正式更新 Actor 时，世界模型和末端 Critic 的参数冻结，仍要保留它们对输入的导数。若把整段模型前向包进 <code>no_grad()</code>，未来状态对当前动作的梯度就断了。</p></details>
 <h3>让 Critic 学会补上窗口以后的价值</h3>
 <p>策略更新后，用刚才想象时留下的奖励、终止概率和状态来训练 Critic。先预测各时刻的价值，再倒序计算时间差分误差与广义优势估计（GAE）。这里 γ = 0.99、λ = 0.95，窗口末端的优势置零。</p>
 <p><span data-tex="\delta_t=r_{t+1}+\gamma(1-d_{t+1})V_{t+1}-V_t"></span></p>
 <p><span data-tex="A_t=\delta_t+\gamma\lambda(1-d_{t+1})A_{t+1}"></span></p>
 <ol><li>两步示例的奖励为 1 和 2。当前估值 V₀ = 2、V₁ = 1.5。第一步继续，第二步结束。末步 <span data-tex="A_1=\delta_1=2-1.5=0.5"></span>。</li>
 <li>前一步的误差为 1 + 0.99 × 1.5 − 2 = 0.485。还有下一步的影响，所以 A₀ = 0.485 + 0.99 × 0.95 × 0.5 = 0.95525。</li>
 <li>把 V 和 A 相加，得到两个监督目标 2.95525 和 2。先应用上限，再把目标固定。打乱样本，分为 4 个小批次，连续训练 5 轮，最小化估值与目标之间的均方误差。</li></ol>
 <p>这里的 GAE 用于构造价值目标。Actor 的更新沿预测轨迹反传，无需计算 PPO 的新旧概率比。</p>
 <h3>检查每一组参数究竟有没有变</h3>
 <p><a href="${src}learners/learner_utils.py">优化器代码</a>对每个 Sequential 中首尾 Linear 之间的隐藏层权重用 Muon，首尾矩阵、偏置和归一化参数等用 Adam。当前学习率均为 0.0002。更新 Actor 时先把总梯度范数限制到 1，再把每个梯度元素限制在 ±0.1。<a href="read.html?course=book-math#optimizers">复算 Adam 与 Muon</a></p>
 <p>带着两个问题进<a href="#sm-7">第 7 课</a>。若 <code>Policy/grad_norm</code> 长期接近零，先检查终止概率是否让后半段回报几乎消失，再看梯度路径。若梯度正常、训练内奖励上升，但刚体仿真动作变差，先核对<a href="#sm-5">第 5 课</a>的多步预测。模型梯度算对了，也可能在优化一个有偏差的预测。</p>
 <p>把 k = 0.4 和 k = 1 时的解析值与数值解填进梯度对照记录，并说明截断第一步为什么会改变结果。<a href="read.html?paper=2610.28480#simulation">对照原论文实验</a></p>`,
 question:'更新 Actor 时，对世界模型的哪种操作保留了所需的梯度？',
 options:['把预测状态全部 detach','将模型计算放入 no_grad','冻结模型参数，保留输入梯度'],correct:2,why:'策略产生动作，动作影响未来状态和回报。这条计算路径需要保留，即使当前步骤不更新世界模型参数。'
},
{
 title:'训练与选权重',summary:'从作者的存档续训 32 步，对照日志检查采样和权重变化，再决定是否继续训练。',
 html:String.raw`
 <h3>先确认训练从哪一步开始</h3>
 <p>这一课先用 32 步验证环境，再决定是否投入长时间训练。要交付三样东西，一份能读懂的日志、一份可重载的 <code>latest.pt</code>，还有一条能和原模型公平比较的动作。训练得好不好放到<a href="#sm-8">第 8 课</a>判断。</p>
 <p>如果手边只有手机，先打开<a href="replay.html?clip=L01&amp;mode=lab">小策略实验</a>。选「监督拟合」，分别跑 20 和 80 轮，记录留出误差和闭环误差。它能帮你看清拟合与实测的区别。完整 B93 训练需要有 NVIDIA GPU 的 Linux 或 WSL Ubuntu，以下命令在电脑运行。</p>
 <p>先读<a href="${config}">随附配置</a>。<code>step = 482900</code> 是并行环境累计向前推进的轮数，<code>updates = 258391</code> 是执行联合更新的次数。两列的单位不同。训练脚本的 <code>--iterations</code> 指本次追加轮数。</p>
 <h3>固定代码、动作和依赖</h3>
 <p>在 Ubuntu 或 WSL Ubuntu 打开终端。先运行第一组命令。确认能看到显卡型号和显存、Git 和 uv 版本。WSL 用户需要在 Ubuntu 里检查显卡，单看宿主机任务管理器还不能确认训练进程可见它。</p>
 <pre data-lang="终端"><code>nvidia-smi
git --version
uv --version</code></pre>
 <details><summary>还没有 Git 或 uv</summary>
 <p>在 Ubuntu 上按需安装，已装好的步骤可跳过。若第一次安装 pipx，需要关掉终端再打开，让用户目录进入 PATH，再执行最后一条。</p>
 <pre data-lang="终端"><code>sudo apt update
sudo apt install git pipx
pipx ensurepath</code></pre>
 <pre data-lang="终端"><code>pipx install uv</code></pre></details>
 <p>选一个空目录，运行下一组。已有训练工程请单独建一个教学副本，避免影响已有日志。这里固定到配套提交，<code>uv sync</code> 根据锁文件在仓库里建训练环境。下载依赖时需要能访问 GitHub 和软件包源。</p>
 <pre data-lang="终端"><code>git clone ${repo}.git
cd supermimic
git checkout ${revision}
uv python install 3.13
uv sync --locked --no-dev</code></pre>
 <p><a href="${blob}pyproject.toml">项目依赖</a>限定 Python 3.13，并固定了 mjlab 的研究分支提交。不要把<a href="#sm-8">第 8 课</a>的 CPU 播放依赖装到这里。后续命令都从仓库根目录执行。</p>
 <h3>把启动故障挡在训练之前</h3>
 <p>先让项目自己的解释器检查 PyTorch 能否使用 CUDA，再用训练入口的 <code>read_motions()</code> 验证动作和机型。检查过程不启动训练。</p>
 <pre data-lang="终端"><code>export B93_PYTHON="$PWD/.venv/bin/python"
export MUJOCO_GL=egl
"$B93_PYTHON" - &lt;&lt;'PY'
import sys, torch
print(sys.version, torch.__version__)
assert torch.cuda.is_available(), "CUDA unavailable"
print(torch.cuda.get_device_name(0))
from supermimic.scripts.train_b93 import read_motions
m = read_motions()
print(len(m["clips"]), m["fps"])
print(sum(c["frames"] for c in m["clips"]))
PY</code></pre>
 <p>末两行应显示 64 段、50 Hz 和 23247 帧。<a href="${src}scripts/train_b93.py">训练入口</a>会逐个检查动作文件的 SHA-256，再核对机器人 XML、关节清单和参数表。下载不完整或本地改过文件时，先按报错文件名找差异。</p>
 <details><summary>显卡能被 nvidia-smi 看到，Python 却报告 CUDA unavailable</summary>
 <p>打印 <code>sys.executable</code> 与 <code>torch.version.cuda</code>，检查正在使用哪个虚拟环境。前者应指向本项目的 .venv，后者为 None 说明该 PyTorch 没有 CUDA 支持。若有 CUDA 构建，核对驱动和容器、WSL 的显卡可见性。这个训练入口在无 CUDA 时会退出。</p></details>
 <h3>做一次 32 步续训</h3>
 <p>第一次建议用干净副本，从已知能动的模型开始。先看哪个存档会被读入。<a href="${blob}scripts/b93.sh">启动脚本</a>优先读本地成功保存的任务名，没有标记时才读作者的 <a href="${tree}checkpoints/latest/">checkpoints/latest</a>。</p>
 <pre data-lang="终端"><code>if test -f logs/B93-checkpoint.txt
then
  cat logs/B93-checkpoint.txt
else
  echo checkpoints/latest
fi</code></pre>
 <p>先用 256 个环境减少初次试跑的显存需求。这是便于排错的短测，32 步不足以评估收敛。启动后会显示本次任务目录，名称以 <code>logs/b93-</code> 开头，包含日期、时间和进程号。后续输出会写入文件。</p>
 <pre data-lang="终端"><code>bash scripts/b93.sh resume --iterations 32 --envs 256</code></pre>
 <p>打开第二个终端，也切换到同一仓库。先确认 <code>logs/B93-current.txt</code> 指向刚才打印的目录，再看日志。</p>
 <pre data-lang="终端"><code>run="logs/$(cat logs/B93-current.txt)"
tail -n 30 -f "$run/train.log"</code></pre>
 <p>按 Ctrl+C 退出这个终端里的 <code>tail</code> 即可，训练在第一个终端继续。依次找三类输出。</p>
 <ol><li><code>Verified all 31 torque limits and PD gains</code> 表示模型编译后的执行器限制与增益已核对。</li>
 <li><code>References 23247 frames</code> 表示全部参考轨迹按顺序读入。</li>
 <li>第一次从随附权重启动应看到 <code>Restored step 482900, 258391 updates</code>。若步数不同，先看本地存档指针。等到 <code>Saved</code> 再确认写入的文件和步数。</li></ol>
 <h3>用日志判断是不是真的更新了</h3>
 <p>短测完成后，在第二个终端执行。每次启动会创建一个新目录，重新读取任务名能避免追踪旧日志。</p>
 <pre data-lang="终端"><code>run="logs/$(cat logs/B93-current.txt)"
cat "$run/exit-code.txt"
.venv/bin/python - "$run" &lt;&lt;'PY'
import json, pathlib, sys
p = pathlib.Path(sys.argv[1])
s = json.loads((p/"status.json").read_text())
for k in ["state", "step", "target", "updates",
          "samples_this_run", "peak_gpu_mib",
          "weight_max_delta", "losses"]:
    print(k, s[k])
for k in ["per_clip", "wm_frames", "policy_starts"]:
    print(k, s[k]["L01"])
print("saved", (p/"latest.pt").is_file())
PY</code></pre>
 <ol><li><b>先看进度。</b>从作者存档续 32 步，正常结束时退出码应为 0，状态为 finished，step 和 target 都是 482932。本次样本数应为 32 × 256 = 8192。这里按脚本推算，实际结果以你的日志为准。</li>
 <li><b>再看更新。</b>比较 <code>updates</code> 与起点 258391。前几步经验池还没有装满一个 8 行窗口，暂时不更新很正常。<code>weight_max_delta</code> 只监测 Actor、Critic、Dynamics 各自第一个二维参数与启动时的最大绝对差，能表明那些权重动过，不能证明走得更稳。</li>
 <li><b>最后看任务。</b><code>per_clip</code> 数 L01 的采集次数，<code>wm_frames</code> 数世界模型取出的帧，<code>policy_starts</code> 数策略想象的起点。经验回放会重复取样，后两者不能相加当新增数据。短测里某个动作没有被抽到很常见。</li></ol>
 <p>每个任务的 <code>history.jsonl</code> 按行保存历史快照，<code>status.json</code> 只保留最近一次。检查 <code>Loss/state</code>、<code>Policy/reward</code> 与 <code>Policy/value_function</code> 时先看是否有限，再看相同步数区间的趋势。想象回报升高但实测恶化，回到<a href="#sm-5">第 5 课</a>检查滚动误差。</p>
 <h3>选择续训或从头训练</h3>
 <h4>接着当前存档改进</h4>
 <p>确认短测结果能重载后，按显存调整环境数。下面是项目提供的规模。在全新副本上直接运行，目标是 502900 步。若前面 32 步短测已保存，脚本会接着第 482932 步训练，目标变成 502932 步。</p>
 <pre data-lang="终端"><code>bash scripts/b93.sh resume --iterations 20000 --envs 1096</code></pre>
 <p>续训恢复世界模型、Actor、Critic、优化器和累计步数，重新填充经验池和采样器。<a href="${src}runners/rise_practice.py">起身课程</a>另读同目录 <code>rise_practice.json</code>。步数和动作列表对上，且课程版本为 fine-v1，才可接上原来的阶段。</p>
 <h4>从随机初始化观察学习过程</h4>
 <p>另选一个干净副本再执行下面这条，或确认上一个任务已经退出。start 从第 0 步开始，成功保存后会更新本地续训指针。若想同时保留两条实验线，给它们各自的仓库目录。</p>
 <pre data-lang="终端"><code>bash scripts/b93.sh start --iterations 20000 --envs 1096</code></pre>
 <details><summary>1,096 个环境如何分配更新量？</summary>
 <p>每个环境的经验池保留 512 行。一次联合更新先取 2 批世界模型数据，每批 1024 条、每条 8 行，合计 16,384 行。策略再取一批 1024 个起点。<a href="${src}runners/supermimic_runner.py">训练循环</a>把平均更新频率设为 1096 × 8 ÷ 16384 ≈ 0.535 次/环境步，其中 8 是回放比例。环境数小于 1024 时批量改为 256，因此减小环境数同时改变了更新节奏。</p>
 <p>起身专项占重置抽样的 5%，回旋踢专项占 6%。这些比例指重置机会。不同动作持续时长、提前结束的频次都会影响最后采集的帧数。</p></details>
 <details><summary>用 PowerShell 管理 WSL 训练</summary>
 <p><a href="${blob}B93.ps1">B93.ps1</a> 通过名为 Ubuntu 的 WSL 发行版启动训练。先完成同一仓库的 Linux 环境准备。如果要开实时画面，再按<a href="#sm-8">第 8 课</a>安装本地播放环境。下面两行在仓库根目录的 PowerShell 执行。它们是 Linux 命令的另一种入口，只需选一种。</p>
 <pre data-lang="PowerShell"><code>.\B93.ps1 resume -Iterations 20000 -Envs 1096 -Gui
.\B93.ps1 status</code></pre>
 <p>关闭预览后用 <code>.\B93.ps1 view</code> 重新打开，结束训练用 <code>.\B93.ps1 stop</code>。</p></details>
 <h3>停止训练并保留可复现的存档</h3>
 <p>Linux 中需要提前停止时，先确认下面打印的目录就是当前任务，且训练仍在执行。只在确认后执行第二段。</p>
 <pre data-lang="终端"><code>run="logs/$(cat logs/B93-current.txt)"
echo "$run"
tail -n 5 "$run/train.log"</code></pre>
 <pre data-lang="终端"><code>touch "$run/STOP"</code></pre>
 <p><a href="${src}runners/local_session.py">保存逻辑</a>在本次第 1、16、32 步和之后每 100 步等检查点读取停止标志。等到任务退出，再核对 <code>exit-code.txt</code>、<code>status.json</code> 和 Saved 日志。若本轮已有更新，脚本在第 32 步、每 1000 步、停止或到达预算时写存档。过早停止可能还没有新权重。</p>
 <p>一个目录的 <code>latest.pt</code> 会被后续存档替换。训练结束后保留整个任务目录，特别是 <code>latest.pt</code>、<code>config.json</code>、<code>rise_practice.json</code>、<code>control.csv</code> 和日志。若要可重复地比较两个预算，可以先训到第一个预算结束，再续训到第二个。这样有两份独立目录，但第二段的经验池会重新填充。</p>
 <h3>遇到错误，先看最后成功的一步</h3>
 <details><summary>终端只打印目录，随后没有动静</summary>
 <p>日志已重定向。查看本次 <code>train.log</code> 末尾。如果 <code>exit-code.txt</code> 已出现，先找退出前的第一处异常。如果报已有任务，检查正在运行的训练进程，不要删除文件锁来强行并发启动。</p></details>
 <details><summary>动作、控制配置或训练来源不一致</summary>
 <p>先区分读的是哪个目录。<code>B93-current.txt</code> 指向最近启动的任务，<code>B93-checkpoint.txt</code> 指向最近成功保存的任务。对照该目录的 config.json、模型、动作和控制配置。训练端要求来源一致才能恢复优化器。浏览器允许某些来源不同的策略试跑，续训仍遵循训练脚本的规则。</p></details>
 <details><summary>显存不足，或者训练没有写出 latest.pt</summary>
 <p>检查 <code>nvidia-smi</code> 和 <code>peak_gpu_mib</code>。后者表示进程使用 PyTorch 预留过的显存峰值。用较少环境重新试短测，确认 <code>updates</code> 增加。如果日志出现 <code>Nonfinite</code>，查看异常前几条损失记录，使用上一次正常存档排查，避免把故障结果当作新基线。</p></details>
 <h3>选一份值得继续测试的权重</h3>
 <p>先约定同一套 64 段动作、相同初态与同一引擎。举个教学例，A 有 58 段全程未越阈，B 有 62 段，A 在共同完成的动作上误差更小。把筛选门槛分别调到 90%、95%、97%，看看谁还能进下一轮。</p>
 ${slider('最低通过率（教学例）',80,100,95,1,'pick')}
 <p>门槛 95% 时，至少需要 61 段，因为 64 × 0.95 = 60.8，段数必须向上取整。先按这个条件筛选，再比较共同时间段的误差和失败动作的首次偏离帧。作者权重见过 V5，重跑它能检查回归。若要评价泛化，另备未参与训练的动作。</p>
 <p>在项目记录里写下运行目录名、起始与结束步数、累计更新次数、样本数、训练来源和选中理由。现在去<a href="replay.html?clip=L01">对比自己的 latest.pt</a>。</p>`,
 question:'本地已有成功保存的训练任务。运行 resume --iterations 20000 会从哪里开始？',
 options:['从第 0 步开始','从本地存档追加 20,000 步','固定从作者的第 482,900 步开始'],correct:1,why:'启动脚本优先查找本地已保存任务。iterations 是本次追加的预算。'
},
{
 title:'Sim2Sim 验收',summary:'先读回放误差，再用同一个文件对照本机和网页仿真，从第一处分叉检查输入、控制和接触。',
 html:String.raw`
 <h3>把回放对照和同权重复算分开</h3>
 <p>打开 <a href="replay.html?clip=L01">L01 策略对比</a>。先让 A 显示「参考动作」，B 显示「${label}」，看第 95 帧的左膝角和全段误差。</p>
 <ol><li>点「导入我的 .pt」，选择训练目录里的 <code>latest.pt</code>。在页面核对文件摘要，再拿同一份文件到本地播放器复算。课程仓库 <code>checkpoints/latest/latest.pt</code> 的步数和网页回放不同，复现实验要让两端读取同一文件。</li>
 <li>把 B 切到刚导入的文件。记录第 0、1、95 帧的左膝角，对照本地播放器的同一帧。第一帧就偏了，先查初始状态。触地后才出现差异，再查接触条件。</li>
 <li>比较两份自训权重时，分别导入文件并选到 A、B 两侧，让两边都使用浏览器引擎。再试 <a href="replay.html?clip=show-spin">助跑蓄力回旋踢</a> 和 <a href="replay.html?clip=rise-front">俯卧撑起</a>，分别检查快速位移和多点接触。</li></ol>
 <aside>「${label}」保存了 MuJoCo ${release.mujoco} 的仿真轨迹。浏览器复算使用 MuJoCo 4.2.0。相同权重在不同引擎版本下也可能出现接触差异。记录每侧的步数、摘要和引擎版本，再解释偏差。</aside>
 <h3>文件、参数和训练来源分别看什么</h3>
 <p>看到相同的文件名和训练步数时，按下面三层依次判断。</p>
 <ol><li><b>整份文件。</b>SHA-256 核对全部字节。网页「${label}」所用权重的摘要以 <code>${release.checkpoint.slice(0,12)}</code> 开头。优化器状态或其他元数据变化也会改变文件摘要。确认两个文件相同时，请核对完整摘要。</li>
 <li><b>推理参数。</b>要进一步判断两个文件能否给出相同指令，可在本机逐一比较用于动作预测的 32 个张量，包括编码器、解码器和归一化统计。文件摘要不同，推理参数仍可能一样。</li>
 <li><b>训练来源。</b><code>fingerprint</code> 来自 <a href="${src}scripts/train_b93.py">训练入口</a>对 <code>source</code> 的计算，覆盖机器人、关节表、训练设置、动作文件和控制参数。仅改变一份动作也会改变指纹。同一训练来源可以产生很多份不同步数的模型。</li></ol>
 <p>对个人文件，来源有差异时网页会提示核对。若任务和网络等检查通过，仍可用网页 B93 参数试跑。在核对结果中选择同目录的 <code>config.json</code> 查看具体差异。该文件用于诊断，网页不会自动替换本地训练时的模型或 PD。若关节语义或缩放不同，先恢复相同条件再给模型排名。</p>
 <details><summary>在本机核对文件摘要</summary>
 <p>在仓库根目录选用一条命令，计算随附文件的完整摘要。再把路径换成实际导入的文件，核对全部 64 个字符。十六进制字母不区分大小写。</p>
 <pre data-lang="PowerShell"><code>(Get-FileHash .\checkpoints\latest\latest.pt -Algorithm SHA256).Hash</code></pre>
 <pre data-lang="终端"><code>sha256sum checkpoints/latest/latest.pt</code></pre>
 <p>网页回放的权重摘要为 <code>${release.checkpoint}</code>。同名文件也可能来自不同训练任务，遇到来源不一致时，再检查 <code>config.json</code> 和所选权重是否来自同一目录。</p></details>
 <p>个人导入需要 <code>SuperMimic-GenCoord-XuanDun</code> 任务的原始 PyTorch ZIP 检查点，最大 48 MiB。层缺失、输入维度不对、包含 NaN 或无穷值时换一份正常的完整存档。训练端续训和桌面播放器另有各自的校验规则。</p>
 <h3>在本机重放第一步</h3>
 <p>在仓库根目录用 PowerShell 创建独立的 Python 3.10 播放环境。这个环境只负责 CPU 播放。依赖见 <a href="${blob}requirements-play.txt">requirements-play.txt</a>。</p>
 <pre data-lang="PowerShell"><code>py -3.10 -m venv .venv-play
.\.venv-play\Scripts\python.exe -m pip install -r requirements-play.txt
.\B93-play.cmd</code></pre>
 <p>左右键选动作，空格暂停，R 重播，F5 重载。<a href="${blob}B93-play-four.cmd">B93-play-four.cmd</a> 集中展示三个起身和回旋踢。播放器优先读本地已保存的任务。要明确指定仓库随附的训练快照，退出播放器，将以下内容保存为仓库根目录下的 <code>check_step.py</code>。</p>
 <pre data-lang="Python"><code>from pathlib import Path
from scripts.b93_play_policy import Simulator
s = Simulator(Path("checkpoints/latest"))
s.reset("L01")
print(s.actor.step, s.actor.hash)
print("a0", s.action()[3])
s.tick()
print("q1", s.d.qpos[10], "v1", s.d.qvel[9])</code></pre>
 <pre data-lang="PowerShell"><code>.\.venv-play\Scripts\python.exe check_step.py</code></pre>
 <p>用课程仓库随附的快照和配套依赖，预期首个左膝输出约 0.515524。执行一个控制周期后，左膝约 0.490753 rad、−0.403178 rad/s。换成自训策略时，应比较该策略在两个实现上的结果，不要求它也输出这些数值。</p>
 <h3>从第一处分叉开始排错</h3>
 <ol><li><b>首帧姿势已经不同。</b>对照 <a href="${play}">Simulator.reset</a>。从首帧读根位姿、关节角、世界系根线速度与关节速度，世界系根角速度要左乘 <span data-tex="R_0^\top"></span>。初始目标设为当前关节角，上一次动作清零。</li>
 <li><b>姿势相同，首个动作不同。</b>比较 31 个原始输出。按<a href="#sm-3">第 3 课</a>检查 103 和 710 两个输入，重点查四元数顺序、未来窗口和逐块展平。然后按<a href="#sm-4">第 4 课</a>核对归一化和隐藏层，先不要改摩擦。</li>
 <li><b>首个动作相同，走一步就不同。</b>把同样的原始动作分别换成目标角，检查 ctrl、关节映射和力矩限制。两边都要推进 8 × 2.5 ms 再取状态。若一边记录控制前、一边记录控制后，曲线会错开一帧。</li>
 <li><b>过了几步才在触地时分开。</b>各自闭环运行，记录第一个明显差异出现在哪只脚落地。检查摩擦、足底几何、求解器迭代数、接触参数和浮点精度。必要时将双方切回相同引擎版本复测。</li></ol>
 <h3>从三个点算出跟踪误差</h3>
 <p><a href="${blob}scripts/b93_play.py">桌面播放器</a>显示当前帧的 31 轴平均绝对误差，网页关节 RMSE 看整段。先用网页「${label}」的 L01 左膝练习。第 94–96 帧的带符号误差约为 ${errors.map(e=>e.toFixed(5)).join('、')} rad。</p>
 <ol><li>分别平方再相加，得 ${sumSquares.toFixed(7)} rad²。正负误差不会抵消。</li><li>除以 3，再开方得到 ${rms.toFixed(5)} rad。乘 180/π 得约 ${(rms*180/Math.PI).toFixed(2)}°。试着把第三帧的符号反过来，观察结果。</li></ol>
 ${slider('第三帧左膝误差（rad）',-.15,.15,errors[2],.00001,'rmse')}
 <p>推广到 N 帧、D 个关节，把每帧每个关节的平方差都加起来，除以 ND 再开方。</p>
 <p><span data-tex="\mathrm{RMSE}=\sqrt{\frac{1}{ND}\sum_{t,j}(q_{tj}-q^{ref}_{tj})^2}"></span></p>
 <p>根位置则先求每帧三维距离的平方，除以帧数 N 后开方。这里没有再除以 3。两个镜头各自拍到居中的机器人，也可能存在明显的世界坐标位移差。</p>
 <h3>检查第一次超限并写下结论</h3>
 <p>沿用 Play 的条件，根高度差超过 0.25 m，或基座竖轴对世界竖直方向的投影差超过 0.8，就记录首次超限。投影是夹角余弦，0.8 没有角度单位。对单位四元数 (w, x, y, z)，这个投影为 <span data-tex="1-2(x^2+y^2)"></span>。和同一时刻的参考投影相减取绝对值，才是要判定的量。</p>
 <p>「${label}」中，L01 的 ${walk.count} 帧关节 RMSE 为 ${walk.jointRMSE.toFixed(2)}°，根位置 RMSE 为 ${(walk.rootRMSE*100).toFixed(2)} cm。回旋踢${spin.stop==null?'全段未触发预警':'在第 '+spin.stop+' 帧触发预警'}，根位置误差为 ${(spin.rootRMSE*100).toFixed(2)} cm。${rises.length} 段起身中有 ${rises.length-riseWarnings.length} 段未触发预警。高度和倾斜只反映两类偏差，还要检查脚底滑移与落点。</p>
 <p>若导入的策略触发预警，点击超限帧，向前退 10 帧，观察支撑膝、足底或手腕是否已经偏离。越阈后仍保留后续帧。全段 RMSE 衡量最终效果，若要追查起因，另算双方首个超限之前的共同区间，并注明截断帧号。</p>
 <p>在跨仿真报告里写下两份存档的步数与摘要、动作、引擎、起点、误差、限矩比例、首次超限帧和下一轮只改的一个变量。仿真结果只用于评估此模型和环境。<a href="read.html?course=mujoco#closed-loop">继续检查 MuJoCo 闭环</a></p>`,
 question:'两端喂入完全相同的观测和目标，第一帧网络输出就不一致。应优先排查什么？',
 options:['模型版本、张量顺序和归一化','地面摩擦和接触刚度','第二秒的足滑'],correct:0,why:'固定输入后，物理求解器还没有参与第一次网络计算。先把推理接口对齐，再比较闭环。'
}
];

const calculators={
 clock:f=>`按 ${f} Hz 解释　总时长 ${(433/f).toFixed(2)} s　第 95 帧在 ${(95/f).toFixed(3)} s　中心差分速度 ${(.43696314*f/50).toFixed(5)} rad/s`,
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
  const err=Math.hypot(errors[0],errors[1],e)/Math.sqrt(3);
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
