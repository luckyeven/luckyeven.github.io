import {table,listing,cards} from './gait.js?v=edit1';
import {selfTest} from './response-labs.js?v=edit1';
import {mountPolicy} from './policy-lab.js?v=7';
const tex=String.raw;

export function renderPolicy({section,link,el,meta}){
  const chapters=(id,title)=>{
    const a=section(id,title);a.classList.add('pt-chapter');return a;
  };
  const p=(s,...lines)=>s.append(...lines.map(t=>el('p',t)));
  const h=(s,t)=>s.append(el('h3',t));
  function eq(s,...lines){
    for(const text of lines){const d=el('div',text,'math-display');d.dataset.tex=text;s.append(d);}
  }
  const widget=s=>{const block=el('div',undefined,'pt-widget');s.append(block);return block;};
  meta.append(link('播放一拍','#flow'),link('改速度命令','#inputs'),link('逐列查输入','#tensor'),link('看 29 个输出','#output'),link('故意拼错一次','#debug'));
  const flow=chapters('flow','一个策略周期的信号流');
  const canvas=el('div');flow.append(canvas);
  p(flow,'点「播放一拍」，从左膝开始。橙点是当前跟踪的关节，虚线表示把关节摆到目标角时的几何姿态。图中每行色块从旧到新，深浅表示所选分量的绝对值。点一行可追踪它的输入列。策略图每层选取五个节点。正值用实线圈，负值用虚线圈，零值为空心圈。中间连线帮助定位，同号节点仍与整层相连。',
    '「屈膝回放」会复位，把左膝弯到 1.18 rad 后从侧面连播 8 拍。「命令阶跃」则从静止命令开始，在 40 ms 把前进目标改为 0.8 m/s。速度命令一行中，新值从右侧进入，旧样本依次左移。按「下一步」可以拆开每个 5 ms 子步。选 3 帧会换成另一套输入宽度和教学权重，并从第 0 拍重来。',
    '本课采用 Isaac Lab 的观测项和 RSL-RL 的策略接口，搭一套 29 关节示例。模型权重、初始姿态、PD 参数和读数都为演示构造。图中固定基座，分别积分关节，不含地面、耦合、重力力矩和延迟。该模型只用于复算信号传递过程，无法预测真实步态。下文手算均从 8 帧复位状态开始。');
  cards(flow,link,[['拆开每一列','#tensor'],['跟着一条指令做乘法','#network'],['直接读复算代码','#replay']]);

  const input=chapters('inputs','目标命令与实测反馈');
  p(input,'假设机器人正在起步，摇杆给出向前 0.8 m/s、向左 0.1 m/s、向左转 0.3 rad/s。陀螺仪只测到绕机身 z 轴 0.12 rad/s。左膝弯了 0.60 rad，正以 −0.50 rad/s 伸直。这些量都进入策略，但来源、单位和用途各不相同。');
  const inputs=widget(input);
  p(input,'先按「零命令」。陀螺仪、膝盖和重力投影都没有随它立即归零。再按「原地左转」，观察前两个速度指令都为零时，第三项仍有值。滑块只改这一拍的预览，按「推进一拍」才会把样本写入历史。所有实验共用这组数据。');
  h(input,'训练与部署的命令来源');
  p(input,'训练时，命令管理器可以给每个并行环境独立采样一个目标速度，并保持一段时间。部署时，同一位置可以接规划器输出或经过死区、限幅与平滑的摇杆指令。送入模型的是转换好的三个连续浮点数。字符串名称只在取数据时用，策略靠列号识别语义。');
  eq(input,tex`c_t=[v_x^*,v_y^*,\omega_z^*]=[0.8,\ 0.1,\ 0.3]`);
  p(input,'这里约定 x 向前、y 向左、z 向上，绕 +z 正转是左转。平面速度在随航向转动的坐标里表示。若规划器给的是世界系速度，先转回航向系。朝世界 +y 时，世界速度 [0, 0.8] 应变成向前 [0.8, 0]。若输入已经在航向系，再旋一次就错了。');
  eq(input,tex`\begin{bmatrix}v_x^*\\v_y^*\end{bmatrix}=
  \begin{bmatrix}\cos\psi&\sin\psi\\-\sin\psi&\cos\psi\end{bmatrix}
  \begin{bmatrix}v_X^W\\v_Y^W\end{bmatrix}`);
  p(input,'有些任务先采样目标航向。假设当前 179°、目标 −179°，绕短边只差 +2°。可把误差折回 [−π,π)，乘航向增益再限幅，得到第三项角速度命令。直接发偏航角速度的任务跳过这一步。倾斜时机身陀螺仪的 z 分量与欧拉偏航角的时间导数也未必相等。');
  eq(input,tex`e_\psi=\operatorname{wrap}_{[-\pi,\pi)}(\psi^*-\psi),\quad \omega_z^*=\operatorname{clip}(k_\psi e_\psi,-\omega_{\max},\omega_{\max})`);
  h(input,'用连续速度表示运动目标');
  p(input,'这套速度跟踪策略把目标当作连续条件。0.4 和 0.8 的差别直接进入第一层乘法。训练奖励再根据实际运动和命令的差距，偏向更能完成任务的动作。例如平移奖励可写成下式，σ 的单位为 m/s。转向另算一项。');
  eq(input,tex`r_{xy}=\exp\!\left(-\frac{\|v_{xy}^{\rm actual}-v_{xy}^*\|^2}{\sigma_v^2}\right)`);
  p(input,'三列命令只定义了接口。若训练时只采样前进命令，策略未必能侧移和原地转向。排查时对照采样范围、站立判据和命令直方图。若仅凭平移速度为零就清空全部命令，纯转向指令也会丢失。');

  const a=chapters('sensors','把传感器读数变成 96 个浮点数');
  p(a,'先看单个环境的一拍。下面的区间从 0 开始，含左端、不含右端。表格第二列是没有历史时的逻辑位置，第三列才是实际 8 帧张量的范围。');
  table(a,[['观测项','单帧列','8 帧输入列','最新一组的例子'],
    ['base_ang_vel','[0, 3)','[0, 24)','机身角速度 [0.04, −0.08, 0.12] rad/s'],
    ['projected_gravity','[3, 6)','[24, 48)','向下单位向量 [0.17365, 0, −0.98481]'],
    ['velocity_commands','[6, 9)','[48, 72)','目标 [0.8, 0.1, 0.3]，m/s、m/s、rad/s'],
    ['joint_pos_rel','[9, 38)','[72, 304)','29 个 q − q₀，左膝 0.20 rad'],
    ['joint_vel_rel','[38, 67)','[304, 536)','29 个 dq − dq₀，左膝 −0.50 rad/s'],
    ['last_action','[67, 96)','[536, 768)','上一拍送给环境的 29 个动作，复位清零']]);
  h(a,'IMU 角速度与重力投影的用途');
  p(a,'角速度告诉策略机身转得多快。传感器坐标系记为 S，机体系为 B。若测量值还在传感器轴上，先处理陀螺零偏，再乘固定的安装旋转。仿真若直接提供机体系角速度，就用现成值。');
  eq(a,tex`\omega^B=R_{BS}\,(\omega^S-b_\omega)`);
  p(a,'重力投影告诉策略机身相对竖直方向歪了多少。设四元数对应的 R_WB 将机体系向量旋到世界系。世界向下的单位向量已知，用转置转回机体。只改偏航角，这个向量不变，所以它不含绝对朝向。加速度计还受运动影响，不能把原始三个通道直接填到此处。');
  eq(a,tex`g^B=R_{WB}^{\mathsf T}[0,0,-1]^{\mathsf T}
    =[\sin\theta,-\sin\phi\cos\theta,-\cos\phi\cos\theta]^{\mathsf T}`);
  p(a,'上式采用 ZYX，φ 是横滚，θ 是俯仰。把两个角都调到 0 应看到 [0, 0, −1]。只把俯仰改为 +10°，x 分量变成 +0.17365。检查数组里的 w 是放开头还是末尾、旋转方向、安装外参、投影模长，任何一步错了都可能使策略一直以为正在倾倒。');
  cards(a,link,[['动手旋转 IMU，核对四元数与重力','read.html?course=humanoid-imu']]);
  h(a,'左膝在总线与网络输入中的索引');
  p(a,'这套例子的左膝在策略序号 9。假定采集端按整条左腿、整条右腿排列，左膝是序号 3。先把编码器读数校准成关节单位，再按名称 gather 到策略顺序。若传感器给的是电机轴量，还要按传动关系换到输出轴。驱动已经换算过就不要重复除减速比。');
  listing(a,'Python · 用三个关节核对输入与输出的排列方向',`import numpy as np

bus = ["left_knee", "right_knee", "waist"]
policy = ["waist", "left_knee", "right_knee"]
assert len(bus) == len(set(bus)) == len(policy) == len(set(policy))
assert set(bus) == set(policy)
idx = [bus.index(name) for name in policy]  # [2, 0, 1]
q_bus = np.array([0.60, 0.42, 0.03])
q_policy = q_bus[idx]                       # [0.03, 0.60, 0.42]
target_bus = np.empty_like(q_bus)
target_bus[idx] = np.array([0.02, 0.53, 0.41])
np.testing.assert_allclose(target_bus, [0.53, 0.41, 0.02])`);
  p(a,'位置减去训练的默认姿态，关节在参考位时就得到 0。左膝的 0.20 是相对默认姿态的偏移，和稍后 PD 使用的目标减实测是两件事。此例默认速度全为 0，所以相对速度与实测相同。观测轴、动作轴、驱动轴若各有一份列表，就分别建映射。');
  eq(a,tex`q^{rel}_9=0.60-0.40=0.20\ \mathrm{rad},\qquad \dot q^{rel}_9=-0.50-0=-0.50\ \mathrm{rad/s}`);
  h(a,'上一时刻动作提供的延迟信息');
  p(a,'假设两台机器人现在膝角和膝速完全一样，一台刚接到弯腿目标，另一台刚接到伸腿目标。如果执行器有延迟，下一拍可能走向不同方向。上次动作和历史给策略提供区分线索，但它们不能测出真实队列里每条命令的状态。');
  p(a,'本例记录送入环境的无量纲动作。若输出 0.52，先限到 [−1,1] 后仍为 0.52。在下一拍 last_action 里写 0.52。乘 0.25 得到的 0.13 rad 是位置偏移，加上 0.40 后的 0.53 rad 是位置目标，两者都不填到这一列。');

  const b=chapters('tensor','从单帧 96 维到八帧 768 维');
  p(b,'色块从左上角开始，逐行编号，每行 24 列。颜色区分字段，深浅随绝对值变化，斜纹代表负数。点击一格或用方向键移动，再往下看它在第一层的乘积。');
  const trace=widget(b);
  h(b,'按帧拼接与按观测项拼接的差异');
  p(b,'暂时只保留两个字段，每个字段只有一个数。旧一拍为 [位置 1, 速度 10]，新一拍为 [位置 2, 速度 20]。先堆字段得到 [1, 2, 10, 20]。先堆整帧得到 [1, 10, 2, 20]。两种方式的长度都为 4，但第二列从新位置换成了旧速度。网络不会主动识别这次交换。');
  p(b,'在下面的约定中，B 是独立环境数，H 为历史长度，d 是该项宽度。每个字段先得到 [B,H,d]，时间从旧到新。把最后两轴展开成 [B,Hd]，最后沿特征轴拼接。每个环境只有一行，每一行可以独立送入同一个网络。');
  eq(b,tex`D=3+3+3+29+29+29=96,\quad X_t\in\mathbb R^{B\times 96H}`,
    tex`i(k,\ell,j)=H\sum_{s<k}d_s+(H-1-\ell)d_k+j`);
  p(b,'k 表示字段，ℓ 是往回数的拍数，当前为 0，j 是字段内部的分量。先跳过前面所有字段，再跳过同一字段的旧帧，最后选分量。左膝位置前面有三个三维字段，位置每拍宽 29。');
  eq(b,tex`i_q=8(3+3+3)+7\times29+9=284,\quad i_{q,t-1}=284-29=255`);
  table(b,[['列号从 0 开始','8 帧','3 帧'],['模型输入','[B,768]','[B,288]'],['最新速度命令','69、70、71','24、25、26'],['左膝位置 / 速度 / 上次动作','284 / 516 / 748','94 / 181 / 268'],['首末样本相隔','7 × 20 = 140 ms','2 × 20 = 40 ms']]);
  h(b,'首次读数、滚动与并行复位');
  p(b,'第 0 拍没有七个更早的样本。这里把首帧重复到所有时间槽，并把上一动作置零。第 1 拍移除最旧槽，右边写新值。第 7 拍以后，8 个时间槽才都来自独立采样时刻。若 4096 个环境只有第 23 号摔倒，重填那一行即可。全批清空会破坏其余 4095 条轨迹。');
  listing(b,'PyTorch · 一次策略采样后更新历史，frame 的各项均为 [B, d]',`import torch

def push(history, frame, reset, H):
    # reset 是 [B] 的 bool 张量。调用前把重置行的 last 置 0。
    order = ("omega", "gravity", "command", "pos", "vel", "last")
    new = {}
    for key in order:
        value = frame[key].unsqueeze(1)         # [B, 1, d]
        pad = value.expand(-1, H, -1)
        if history is None:
            new[key] = pad.clone()
        else:
            shifted = torch.cat((history[key][:, 1:], value), dim=1)
            new[key] = torch.where(reset[:, None, None], pad, shifted)
    x = torch.cat([new[key].flatten(1) for key in order], dim=-1)
    assert x.shape == (reset.numel(), H * 96)
    return new, x`);
  p(b,'对同一拍反复打印输入时只读缓存。日志函数若再次调用 push()，历史窗口会多滚动一帧。环境管理器若已经扁平化好，推理网络直接读结果即可。');
  h(b,'与优化器课程中 380 维示例的区别');
  p(b,'优化器课用 5 × 76 个合成特征比较训练更新，那里并未定义这 76 项的物理含义。若把本课六项直接套到 23 关节，单帧是 9 + 3 × 23 = 78，五帧应为 390。还要基座线速度就变成 81 维一帧。拿到 380 的旧模型，必须找回对应配置、导出说明或一条带字段名的样本，不能靠删两列凑数。');

  const prep=chapters('preprocess','缩放、限幅与归一化的顺序');
  p(prep,'编码首先决定每一列的含义。普通 MLP 可以直接接收连续数值。关节名、时间戳、单位和配置名留在接口说明里，送进 Linear 的只有按约定排列的数。输入通常是 float32 的 [B,D]，训练时放在对应设备上。为方便小数复算，本页和配套脚本使用 float64。');
  table(prep,[['处理','作用位置','数值例子或检查点'],
    ['单位和参考位','生成观测项前或项内','30° 转成 π/6 rad。位置再减默认角'],
    ['训练扰动','选定字段','对位置、角速度等测量加噪。做一致性检查时关闭'],
    ['字段限幅和比例','每个观测项','假设速度 12，限到 ±10 后乘 0.05，结果是 0.5。反过来做得到 0.6'],
    ['历史与拼接','环境输出','按项做 [B,H,d] → [B,Hd]，沿最后一轴连接'],
    ['经验归一化','Actor 输入端，可选','用训练保存的统计量。导出图已包含时，外部不再做一次']]);
  eq(prep,tex`u=s\cdot\operatorname{clip}(v+\xi,l,h),\quad
    \hat x_i=\frac{x_i-m_i}{\sigma_i+\epsilon}`);
  p(prep,'左式说明 Isaac Lab 2.3.2 中一项的常见处理顺序，若有 modifier 先应用它。右式举一个按列标准化的例子。实际工程要核实 ε 的位置、统计量和额外裁剪。举例，x = 0.2、均值 0.1、标准差 0.05，忽略 ε 第一次约为 2。错误地做第二次就会变成 38。');
  p(prep,'本课交互图不加噪声，观测比例为 1，无观测限幅，Actor 输入归一化关闭。这样可以在 x[284] 直接读到 0.2。动作限幅是稍后的另一道处理。');

  const n=chapters('network','前进指令对左膝输出的影响');
  p(n,'把训练好的第一层想成 512 行系数。每行都可以读取全部 768 列。第一行没有被指定为“前进”，编号 9 的行也没有天然的膝盖含义。为了能用手核验，本示例专门给部分连接较大的已知系数。所有其余连接也按可复算的公式生成。');
  eq(n,tex`Z_1=XW_1^\mathsf T+\mathbf 1 b_1^\mathsf T,\qquad H_1=\operatorname{ELU}(Z_1)`,
    tex`z_{1,9}=b_{1,9}+\sum_{i=0}^{767}W_1[9,i]\,x_i,\quad \operatorname{ELU}(z)=\begin{cases}z&z\ge 0\\e^z-1&z<0\end{cases}`);
  p(n,'回到 8 帧复位状态，x[69] 是最新前进命令，给编号 9 的神经元贡献 0.61104 × 0.8 = 0.488832。x[284] 是左膝相对位置，贡献 −1.206 × 0.2 = −0.2412。符号相反，两项会部分抵消。旧帧、重力、关节速度和偏置也参与求和。');
  const neuron=widget(n);
  p(n,'横条显示每一组所有时间槽的乘积之和，向左为负，向右为正。上面的单个乘积已经包含在对应横条里。试着选另一个神经元，观察同一个输入如何被不同的权重读取。条形长度只在当前这一行里共用刻度。');
  table(n,[['线性层','权重形状（输出 × 输入）','含偏置参数量','复位时通道 9 的输出'],
    ['输入 → 隐藏 1','512 × 768','393,728','ELU 后 0.487846'],
    ['隐藏 1 → 隐藏 2','256 × 512','131,328','ELU 后 0.506572'],
    ['隐藏 2 → 隐藏 3','128 × 256','32,896','ELU 后 0.513023'],
    ['隐藏 3 → 动作均值','29 × 128','3,741','线性输出 0.517160']]);
  eq(n,tex`H_2=\operatorname{ELU}(H_1 W_2^\mathsf T+b_2),\qquad H_3=\operatorname{ELU}(H_2 W_3^\mathsf T+b_3)`,
    tex`\mu_j=b_{4,j}+\sum_{i=0}^{127}W_4[j,i]\,h_{3,i}`);
  p(n,'四个线性层合计 561,693 个参数。加法里的偏置按批次广播。若中间没有激活函数，连乘仍能合成一层仿射映射。ELU 让相同的命令变化在不同的关节状态下有不同效果。末层用 128 个特征算出左膝均值，另外 28 行同时算出其他关节。');
  h(n,'用雅可比矩阵计算单列输入的影响');
  p(n,'只改最新的前进命令，保持其他输入不变。它能先改变 512 个神经元，再沿后续权重传给全部输出。对单个样本采用列向量记法，下面这个雅可比矩阵是 29 × 768。按从 0 开始的下标取 J[9,69]，得到当前位置左膝均值对前进命令的局部敏感度。');
  eq(n,tex`J=W_4D_3W_3D_2W_2D_1W_1,\qquad D_k=\operatorname{diag}(\operatorname{ELU}'(z_k))`);
  listing(n,'PyTorch · 对现有可微的确定性 Actor 做单列检查',`import torch

def sensitivity(actor, obs, i=69, j=9):
    # obs 是已完成预处理的一行 [1, 768]，actor 返回动作均值。
    actor.eval()
    x = obs.detach().clone().requires_grad_(True)
    y = actor(x)[0, j]
    grad, = torch.autograd.grad(y, x)
    with torch.no_grad():
        d = torch.zeros_like(x)
        d[0, i] = 1e-3
        fd = (actor(x + d)[0, j] - actor(x - d)[0, j]) / 2e-3
    return grad[0, i].item(), fd.item()`);
  p(n,'这个检查放在动作限幅之前，且只扰动一列。它和“把摇杆推到前面并保持半秒”是不同问题。半秒中历史会逐步换掉，状态、触地和上一动作也在变。若在首帧调滑块，填充规则还会把该值复制到所有时间槽。');

  const tr=chapters('training','训练时还有 Critic、奖励和 AMP，部署时谁留下来');
  p(tr,'一次前向只读当前的网络参数。训练时还要决定怎样探索以及什么动作值得以后更常出现。这里按对角高斯策略说明。Actor 给出均值 μ，训练另有标准差 σ，可能来自可学习的 log_std。每个环境采一个 29 维动作。');
  eq(tr,tex`a^{sample}_t=\mu_\theta(x_t)+\sigma\odot\epsilon_t,\qquad \epsilon_t\sim\mathcal N(0,I)`);
  table(tr,[['模块','输入','输出用途'],
    ['Actor','带命令的观测历史','输出 29 个均值。训练可采样，确定性回放取均值'],
    ['Critic','价值网络配置的观测，可额外看到仿真基座线速度','每个环境输出一个状态价值，用于回报和优势估计'],
    ['任务奖励','实际速度、目标速度、接触、功耗等','评价状态转移，与命令一起决定行为偏好'],
    ['AMP 判别器','专家片段与策略产生的动作特征序列','训练时提供风格信号，特征定义和历史长度可与 Actor 不同'],
    ['PPO 更新','旧动作、旧对数概率、优势、回报等','累计 rollout 后反向传播，优化器改写网络权重']]);
  p(tr,'以 4096 个环境、每轮采集 24 拍为例。每拍输入 [4096,768]，动作均值 [4096,29]。若按时间优先存储，策略输入缓存是 [24,4096,768]。最前面的 24 是训练收集的时间步，768 里面已经含有 8 帧短历史。展平前两轴得到 98,304 条样本，再洗牌分小批。');
  p(tr,'RSL-RL 3.1.2 的 ActorCritic 从 TensorDict 中选 obs_groups 指定的组，再经过 Actor 的归一化器。act() 更新分布并采样，act_inference() 取均值路径。比较 ONNX 时选后者，固定同一个样本。若用的是带 RNN 的策略，还要管理隐藏状态与复位掩码，本例只用前馈 MLP。');
  p(tr,'连续动作的 log_prob 表示对数概率密度。同一条观测下，这个对角高斯策略的 29 个动作分量条件独立，所以联合密度是 29 项相乘。取对数后改为相加，代码里是 log_prob(action).sum(-1)，把 [4096,29] 变成 [4096]。每个环境对应一个整组动作的比值。');
  p(tr,'例如只改两个关节的分布，其余 27 项新旧对数密度相同。对同一组采样动作，两项新减旧分别为 +0.4 和 −0.1，联合差为 0.3。新旧密度比 r = exp(0.3) ≈ 1.35。若 ε = 0.2，正优势样本的裁剪目标已到平台。把优势改为负数，平台就换到另一边。');
  cards(tr,link,[['复算三步 GAE 和 PPO 裁剪','read.html?course=book-rl#simulation'],['RSL-RL · 对动作维求和','https://github.com/leggedrobotics/rsl_rl/blob/v3.1.2/rsl_rl/modules/actor_critic.py#L175-L176']]);
  p(tr,'记录 PPO 对数概率时保留当时采样的动作和对应分布。环境外层若另有限幅，要分清未裁剪样本和真正发给环境的动作。直接用裁剪后的值代替原样本去重算普通高斯概率，越界时两者不再对应。');
  cards(tr,link,[['跟踪 RSL-RL 3.1.2 的调用链','read.html?course=rsl-rl&version=3.1.2'],['PPO 与 AMP 的更新顺序','read.html?course=ppo-amp#code'],['优化器更新权重矩阵','read.html?course=book-math#optimizer-ppo']]);

  const o=chapters('output','29 维动作到位置目标和关节力矩的映射');
  p(o,'这里是位置目标策略。选择左膝，当前 μ₉ = 0.517160 没有单位。将动作限到 ±1，乘 0.25 rad，再加上 0.40 rad 的默认角，得到 0.529290 rad。注意这一步用默认角作基准。若改用实测角作基准，首步目标会变成 0.60 + 0.25 × 0.517160 ≈ 0.729290 rad。该差值会随实测角变化。');
  eq(o,tex`a_t=\operatorname{clip}(\mu_t,-1,1),\qquad q^{des}=q_0+s\odot a_t`,
    tex`\tau=\operatorname{clip}\left[K_p(q^{des}-q)+K_d(\dot q^{des}-\dot q),-\tau_{\max},\tau_{\max}\right]`);
  p(o,'本例的期望速度为 0。第一步比例项约为 80 × (0.529290 − 0.60) = −5.6568 N·m，阻尼项为 3 × (0 − (−0.5)) = +1.5 N·m，两项合起来约 −4.1568 N·m。正的网络输出仍会产生负力矩，因为膝盖实际弯得比目标更多。');
  const output=widget(o);
  h(o,'每个策略周期内的四次 PD 更新');
  p(o,'仿真频率 200 Hz，每 5 ms 走一步。策略频率 50 Hz，每 20 ms 才换一次目标。这四步中保持同一目标，每个子步都用最新位置和速度重新算力矩。本例用独立转动惯量 J = 0.25 kg·m²、限幅 20 N·m，按半隐式欧拉积分。');
  eq(o,tex`\dot q_{k+1}=\dot q_k+\Delta t\ \tau_k/J,\quad q_{k+1}=q_k+\Delta t\ \dot q_{k+1}`);
  p(o,'先核对前 5 ms。忽略其他力矩后，角加速度为 −4.1568 / 0.25 ≈ −16.6272 rad/s²。乘 0.005 s，角速度变化约 −0.083136 rad/s。原速度为 −0.5 rad/s，因此步末速度约 −0.583136 rad/s。');
  p(o,'半隐式欧拉把这一步算出的新速度代回位置式，得到 0.60 + 0.005 × (−0.583136) ≈ 0.597084 rad。若误用步初速度，会算出 0.597500 rad。第一步只差约 0.000416 rad，但下一步 PD 已读到不同的位置。');
  table(o,[['步末时刻','步初力矩 N·m','步末速度 rad/s','步末角度 rad'],
    ['5 ms','−4.156795','−0.583136','0.597084'],
    ['10 ms','−3.674133','−0.656619','0.593801'],
    ['15 ms','−3.191037','−0.720439','0.590199'],
    ['20 ms','−2.711399','−0.774667','0.586326']]);
  cards(o,link,[['从位置变化到角速度与角加速度','derive.html#velocity'],['转动惯量的来源','derive.html#inertia'],['从力矩平衡到 PD 方程','derive.html#pd']]);
  p(o,'四步后左膝约为 0.586326 rad。下一拍的位置列变为 0.186326，速度列约为 −0.774667，上次动作列写 0.517160。此时才能开始下一次前向。真实多刚体还受其他关节、地面反力和重力影响，隐式驱动器的力矩也未必等于这条显式 PD 公式。');
  h(o,'动作限幅和位置限位不能互相替代');
  p(o,'例如网络给 1.4，先做本例的动作限幅，左膝目标为 0.65 rad。若不做动作限幅而只对最终角度限到 0.70 rad，先得到 0.75 再截为 0.70。两种处理写回的 last_action 也可能不同。Isaac Lab 的 JointAction 先做 scale 与 offset，再应用该动作项的 clip。外层包装器还可以单独裁原始动作。逐项缩放与限位应读取该次训练和导出的配置。');
  h(o,'再把执行器延迟放回来');
  p(o,'若延迟缓存每个物理步更新一次，25、40、60 ms 分别对应 5、8、12 个物理步，也就是 1.25、2、3 个策略周期。25 ms 的命令会在第二个策略周期中途到达。若把队列只放在 50 Hz 的推理入口，取整到一个周期会少 5 ms，取成两个周期又会多 15 ms。');
  p(o,'本图为了让读数可以手算，使用零延迟。要核对延迟模型，把动作发出时刻、目标开始生效时刻和反馈变化时刻分别记录。历史里的上一动作通常代表上一次发出的输入，当前执行的可能是更早的目标。');
  cards(o,link,[['伯德图与延迟辨识','read.html?course=bode'],['跟踪同一动作的 MuJoCo 回放','read.html?course=mujoco#workshop']]);

  const d=chapters('debug','768 维输入一致性排查');
  p(d,'给同一个 Actor 一份正确输入，再给一份只改动一条编码规则的输入。两份都来自上面的状态，权重保持相同。先选「把时间倒过来」，观察首拍，再向前推 3 拍。');
  const debug=widget(d);
  h(d,'查 Sim2Sim 偏差时，从第一个不同的数查起');
  table(d,[['对比项','偏差排查'],
    ['采样时刻和原始状态','关节名、时间戳、编码器零位、减速比、单位和正负方向'],
    ['单帧六项','姿态旋转方向、重力模长、命令坐标系、默认关节角、last_action 的取值点'],
    ['完整策略输入','每项范围、历史方向、首帧补齐、哪个时钟推动队列、额外缩放与重复归一化'],
    ['确定性网络输出','同一权重、输入名、批次轴、dtype、推理模式。先把同一份 x 直接喂给两端'],
    ['动作后的目标与力矩','按名称重排、动作比例、目标偏置、原始动作裁剪、关节限幅、PD 与延迟']]);
  listing(d,'NumPy · 在两端分别保存同一拍后，定位第一个不一致的元素',`import numpy as np

def compare(a, b, rtol=1e-5, atol=1e-6):
    a, b = np.asarray(a), np.asarray(b)
    assert a.shape == b.shape, (a.shape, b.shape)
    assert np.isfinite(a).all() and np.isfinite(b).all()
    bad = np.argwhere(~np.isclose(a, b, rtol=rtol, atol=atol))
    if len(bad):
        i = tuple(bad[0])
        return i, a[i], b[i], np.max(np.abs(a - b))
    return "在本次设定的容差内一致"`);
  p(d,'这组容差只用于演示。复算时记录设备、精度和算子实现，分别给输入、均值和物理量设符合单位的容差。两端第一拍相同也要继续回放，至少覆盖历史填满、命令突变、角度接近限位和单个环境复位。');

  const code=chapters('replay','离线复算整条路径');
  p(code,'先用 8 帧跑两拍，核对第 0 拍的输入、均值、目标角、力矩，再查第 1 拍的上一动作。脚本只依赖 NumPy，另装有 PyTorch 时可以逐层比对 Linear 和 ELU。默认随机性关闭，命令和 IMU 恒定。');
  listing(code,'终端 · 从保存脚本的目录运行',`python3 policy_trace.py --history 8 --steps 2
python3 policy_trace.py --history 3 --steps 12
python3 policy_trace.py --history 8 --steps 12 --check-torch
python3 policy_trace.py --history 8 --steps 2 --json > trace.json`);
  const py=link('阅读 policy_trace.py','examples/policy_trace.py?v=obs1');py.download='policy_trace.py';code.append(py);
  h(code,'对照训练库的源码顺序');
  p(code,'以下链接固定到 Isaac Lab 2.3.2 与 RSL-RL 3.1.2。源码展示公共接口。这里的六项布局、帧数和网络参数是配套练习的选择，其他任务可以覆盖它们。');
  const lab='https://github.com/isaac-sim/IsaacLab/blob/v2.3.2/source/isaaclab/isaaclab/';
  const actor='https://github.com/leggedrobotics/rsl_rl/blob/v3.1.2/rsl_rl/modules/actor_critic.py';
  cards(code,link,[['① 角速度、重力与相对关节量',lab+'envs/mdp/observations.py#L64-L85'],['② 命令和上次动作的读取接口',lab+'envs/mdp/observations.py#L657-L685'],['③ 处理、展平、拼接各观测项',lab+'managers/observation_manager.py#L389-L434'],['④ 首帧填充和时间顺序',lab+'utils/buffers/circular_buffer.py#L80-L141'],['⑤ 训练采样与推理均值',actor+'#L148-L173'],['⑥ 缩放、偏置与位置裁剪',lab+'envs/mdp/actions/joint_actions.py#L169-L188'],['⑦ 环境步内的四次物理更新',lab+'envs/manager_based_rl_env.py#L173-L239']]);
  const quiz=chapters('quiz','合上图，自己排一拍');
  selfTest(quiz,[
    ['转向命令为 0.3 rad/s，陀螺仪 z 轴读数为 0.12 rad/s。按 8 帧示例，依次选出最新命令和测量值的列号。',['71 和 23','23 和 71','69 和 21'],0,'最新命令从 69 开始，第三项是 71。角速度块占 [0,24)，最后一列是 23。'],
    ['左膝最新位置的列号为 284。选择前一策略时刻同一关节位置的列号。',['188','283','255'],2,'位置项每帧 29 维。沿时间往回走一格就是 284 − 29。'],
    ['仿真频率为 200 Hz，策略频率为 50 Hz。计算连续八帧策略观测首末时刻的间隔。',['40 ms','140 ms','160 ms'],1,'八个样本只有七段时间间隔，每段 20 ms。'],
    ['左膝默认角 0.4 rad，实测 0.6 rad，动作 0.52，比例 0.25。依次计算下一拍的 last_action 和本拍的目标角。',['0.52 和 0.53','0.13 和 0.73','0.53 和 0.52'],0,'写回无量纲动作 0.52。位置参考为 0.4 + 0.25 × 0.52。'],
    ['复位首拍两份输入一致，下一拍出现差异。选择优先检查项。',['增大 PD','检查历史滚动与动作写回','加大训练批次'],1,'首帧复制可能掩盖时间倒序。先逐项比较第二拍的新旧槽，再比较上一动作。']
  ]);
  mountPolicy({flow:canvas,inputs,trace,neuron,output,debug});
}
