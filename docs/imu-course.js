import {attitudeLab,orderLab,interpLab,pairLab} from './imu-labs.js?v=edit1';
import {streamLab} from './imu-stream.js?v=edit1';
import {table,listing} from './gait.js?v=edit1';

const tex=String.raw;
export function renderQuaternion({section,link,el,meta}){
  function chapter(id,title){
    const s=section(id,title);s.classList.add('iq-section');return s;
  }
  function p(s,...lines){for(const line of lines)s.append(el('p',line));}
  function h(s,label){s.append(el('h3',label));}
  function eq(s,...formulas){
    for(const f of formulas){
      const e=el('div',f,'math-display');e.dataset.tex=f;s.append(e);
    }
  }
  function extra(s,title){
    const d=el('details');d.append(el('summary',title));s.append(d);return d;
  }
  meta.prepend(link('四元数姿态台','#quaternion'),link('姿态插值','#imu-slerp'),link('陀螺仪回放','#imu-rate'),link('安装与校验','#method'));
  const lab=chapter('quaternion','四元数与机身姿态');
  p(lab,'机身下俯 30° 时，IMU 返回四元数 [0, 0.2588, 0, 0.9659]。转换为策略观测前，需核对分量顺序、旋转方向和安装姿态。若消息按 ROS 的 x、y、z、w 排列，驱动给出传感器到世界的旋转，且传感器坐标轴与机身对齐，绕 +Y 转过的角度就是 2 × atan2(0.2588, 0.9659) ≈ 30°。');
  p(lab,'下图把右手坐标系 B 固定在实验机 B93 的骨盆上，X 指前、Y 指左、Z 指上。世界系 W 的 Z 向上。q_WB 把用 B 描述的向量转成 W 中的分量。下标从右往左读，向量按列写。');
  p(lab,'拖动滑块，观察三根机身轴和始终朝下的金色箭头。这里把实验机 URDF 的所有关节固定在零位，让整机围绕骨盆转动，只演示姿态变换，不计算落脚和平衡。');
  attitudeLab(lab);
  h(lab,'四元数中的半角公式');
  p(lab,'把四元数拆成一个实数 w 和一个三维向量 v。先取长度为 1 的旋转轴 u，再把角度 θ 的一半放进正弦和余弦。这样得到的四个数平方和正好等于 1。');
  eq(lab,tex`q=(w,\mathbf v)=\left(\cos\frac{\theta}{2},\ \mathbf u\sin\frac{\theta}{2}\right),\quad \|\mathbf u\|=1`);
  p(lab,'把向量 p 写成纯四元数 (0,p)，左边乘 q，右边乘它的逆。展开这两次乘法会出现 cos²(θ/2)−sin²(θ/2) 和 2sin(θ/2)cos(θ/2)，恰好给出完整的 cos θ 和 sin θ。得到的向量就是下面的罗德里格斯公式。');
  eq(lab,tex`(0,\mathbf p')=q\otimes(0,\mathbf p)\otimes q^{-1}`,
    tex`\mathbf p'=\mathbf p\cos\theta+(\mathbf u\times\mathbf p)\sin\theta+\mathbf u(\mathbf u^\mathsf T\mathbf p)(1-\cos\theta)`);
  p(lab,'例如绕 +Z 转 90°，令 p=[1,0,0]。它与转轴垂直，最后一项消失。cos 90° 为 0，只剩 Z×X=Y。点「偏航 90°」，在下面的输入区用默认向量复算一次。');
  h(lab,'转过 360° 后的四元数符号');
  p(lab,'转过 360° 时，半角只增加 180°，正弦与余弦同时变号。向量旋转时左右两个负号相消，q 和 −q 对同一个向量的作用完全相同。沿同一转轴连续转到 720°，四元数才回到原来的分量。对四个数直接做差，会把日志里的一次符号翻转误读为剧烈运动。');

  const a=chapter('imu-product','乘法、求逆与坐标系');
  h(a,'四元数的数值运算与姿态运算');
  eq(a,tex`\|q\|=\sqrt{w^2+x^2+y^2+z^2},\quad \hat q=\frac{q}{\|q\|},\quad q^*=(w,-x,-y,-z)`,
    tex`q^{-1}=\frac{q^*}{\|q\|^2},\qquad q\otimes q^{-1}=(1,0,0,0)`);
  p(a,'例如 q=(2,0,0,0)，共轭仍为 (2,0,0,0)，逆为 (0.5,0,0,0)。只有单位四元数才可直接用共轭代替逆。零四元数不能求逆或归一化。对接设备时先排除缺测、非有限数值和异常范数，再做单位化。');
  table(a,[['想做的事','算式或代码','注意点'],
    ['坐标顺序互换','[x,y,z,w] ↔ [w,x,y,z]','只移动位置，旋转方向不变'],
    ['点积','w₁w₂ + v₁·v₂','对单位四元数，用符号判断是否要换半球'],
    ['加减、数乘','逐分量相加、相减或乘标量','可用于加权，结果一般不在单位球面上'],
    ['撤销一次旋转','inverse(q)','只重排分量不能撤销旋转'],
    ['从 a 到 b 的局部增量','inverse(a) ⊗ b','右乘在 a 后面能还原 b'],
    ['从 a 到 b 的全局增量','b ⊗ inverse(a)','左乘在 a 前面能还原 b']]);
  h(a,'哈密顿积的叉乘项决定了顺序');
  eq(a,tex`\begin{aligned}a\otimes b=\big(&w_a w_b-\mathbf v_a^\mathsf{T}\mathbf v_b,\;\\
      &w_a\mathbf v_b+w_b\mathbf v_a+\mathbf v_a\times\mathbf v_b\big)\end{aligned}`);
  p(a,'对同一个列向量，R(a⊗b)p 等于 R(a)R(b)p，右边的 b 先作用。交换 a、b 会让叉乘项变号。最简单的例子是 i⊗j=k，而 j⊗i=−k。要观察物理姿态的不同，可以像下图一样组合两个 90° 转动。');
  orderLab(a);
  p(a,'设 c=√2/2，初始偏航 a=(c,0,0,c)，横滚增量 b=(c,c,0,0)。右乘 a⊗b 得 (0.5,0.5,0.5,0.5)。左乘 b⊗a 得 (0.5,0.5,−0.5,0.5)。它们只有一个分量的符号不同，无法靠整体反号对齐。');
  h(a,'用安装外参的逆恢复机身姿态');
  p(a,'S 是 IMU 传感器，B 是训练时定义的基座。若 q_BS 已把传感器轴转到机身轴，而驱动报告 q_WS，沿着 S → B → W 就能写出第一式。右边消掉安装旋转，得到第二式。');
  eq(a,tex`q_{WS}=q_{WB}\otimes q_{BS},\quad q_{WB}=q_{WS}\otimes q_{BS}^{-1}`,
    tex`\boldsymbol\omega_B=R(q_{BS})(\boldsymbol\omega_S-\mathbf b_S),\qquad \hat{\mathbf g}_B=R(q_{WB})^\mathsf{T}(0,0,-1)^\mathsf{T}`);
  p(a,'把 IMU 绕机身 +Z 安装 90°，传感器 +X 就指向机身 +Y。机身水平朝前时，驱动可能报出 90° 航向。乘上安装旋转的逆，基座姿态才回到单位四元数。角速度是向量，先在传感器系扣零偏，再正向乘 R_BS。若传感器安装在可动腰部上方，需按关节角更新外参，并从角速度中扣除相对转动。');
  h(a,'世界系与机身系换轴的乘法顺序');
  eq(a,tex`R_{\mathrm{ENU,FLU}}=R_{\mathrm{ENU,NED}}\,R_{\mathrm{NED,FRD}}\,R_{\mathrm{FRD,FLU}}`,
    tex`R_{\mathrm{ENU,NED}}=\begin{bmatrix}0&1&0\\1&0&0\\0&0&-1\end{bmatrix},\quad R_{\mathrm{FRD,FLU}}=\operatorname{diag}(1,-1,-1)`);
  p(a,'上式假设源世界系为北、东、下，机身轴为前、右、下。目标世界系为东、北、上，机身轴为前、左、上。世界换基左乘，机身换基右乘。若驱动已做过其中一步，就省去那一项。若启动航向来自设备上电方向，还要单独对齐航向零点。');

  const c=chapter('imu-convert','旋转表示互换');
  p(c,'把同一帧姿态写成旋转矩阵、欧拉角、轴角和旋转向量，分别适合做换轴、给人看、描述单次转动和计算小误差。可以在姿态台展开输入区，粘贴一组数据验证来回转换。');
  h(c,'四元数与旋转矩阵');
  eq(c,tex`R(q)=\begin{bmatrix}
1-2(y^2+z^2)&2(xy-wz)&2(xz+wy)\\
2(xy+wz)&1-2(x^2+z^2)&2(yz-wx)\\
2(xz-wy)&2(yz+wx)&1-2(x^2+y^2)
\end{bmatrix}`);
  p(c,'上式先将四元数归一化。矩阵的三列依次是机身 X、Y、Z 轴在世界坐标中的方向。若机身 +X 指向前方、世界 +Z 竖直向上，则第一列是机身前向，第三行取负后转为列向量就是机体系下的单位重力方向。反过来，输入矩阵要满足 RᵀR=I 且 det R=+1。镜像和缩放都不能当成姿态。');
  const branch=extra(c,'旋转接近 180° 时的矩阵转四元数算法');
  eq(branch,tex`w=\tfrac12\sqrt{1+\operatorname{tr}R},\qquad
      \mathbf v=\frac{(R_{32}-R_{23},R_{13}-R_{31},R_{21}-R_{12})}{4w}`);
  p(branch,'这里矩阵下标从 1 开始。转角靠近 180° 时，w 接近零，上式会放大误差。实现中先看迹，必要时选最大的对角项。假设 R₁₁ 最大，就先求 x，再用 4x 作分母。其余两种情况循环置换坐标。');
  eq(branch,tex`x=\tfrac12\sqrt{1+R_{11}-R_{22}-R_{33}},\quad
    (w,y,z)=\frac{(R_{32}-R_{23},R_{12}+R_{21},R_{13}+R_{31})}{4x}`);
  h(c,'欧拉角的顺序和奇异点');
  p(c,'横滚 φ 绕 X，俯仰 θ 绕 Y，偏航 ψ 绕 Z。这里把固定轴依次 X、Y、Z 的转动写成矩阵乘积，等价于内禀 Z、Y、X。不要把三个角度直接替换成陀螺仪的三个分量。');
  eq(c,tex`R=R_z(\psi)R_y(\theta)R_x(\phi),\quad q=q_z(\psi)\otimes q_y(\theta)\otimes q_x(\phi)`,
    tex`\begin{aligned}
    \phi&=\operatorname{atan2}(R_{32},R_{33})\\
    \theta&=\operatorname{atan2}(-R_{31},\sqrt{R_{11}^2+R_{21}^2})\\
    \psi&=\operatorname{atan2}(R_{21},R_{11})
    \end{aligned}`);
  p(c,'反解选取俯仰在 [−90°,90°] 的分支。俯仰恰好为 ±90° 时，横滚与偏航无法分别确定。点姿态台的「俯仰 90°」，输入 [25°,90°,60°]，反解会给 [0°,90°,35°]。两者对应的旋转矩阵相同。');
  h(c,'轴角、旋转向量与 Exp / Log');
  p(c,'单位轴 u 乘完整转角 θ 得到三维旋转向量 δ。这里 Exp 表示从这个三维向量得到单位四元数。Log 先在 q 与 −q 中选 w≥0 的代表，再返回最短的旋转向量。');
  eq(c,tex`\operatorname{Exp}(\boldsymbol\delta)=\left(\cos\frac{\theta}{2},\frac{\sin(\theta/2)}{\theta}\boldsymbol\delta\right),\quad\theta=\|\boldsymbol\delta\|`,
    tex`\operatorname{Log}(q)=2\operatorname{atan2}(\|\mathbf v\|,w)\frac{\mathbf v}{\|\mathbf v\|}`);
  p(c,'零角时 Exp 返回单位姿态，Log 返回零向量，转轴可任选。很小的 θ 可用 1/2−θ²/48 代替 sin(θ/2)/θ。恰好半圈时，沿相反的轴旋转同样长，单帧无法决定运动方向。');
  h(c,'两个方向向量之间的最短旋转');
  p(c,'把两个非零向量归一化为 a、b。两者不共线时，最短旋转的轴沿 a×b 方向，角度为 atan2(‖a×b‖,a·b)。同向时用单位姿态，反向时绕任意垂直于 a 的轴转半圈。');
  p(c,'举个静止初始化的例子。把测得的单位比力方向转到世界 +Z，就能定出倾角。再绕世界 Z 转任意角度仍满足这个观测，所以绝对航向还要靠另外的参考。');
  c.append(link('回到姿态台试算','#quaternion'));

  const d=chapter('imu-slerp','相对姿态与插值');
  h(d,'策略与参考动作的姿态角误差');
  p(d,'设当前姿态为 q₀，目标姿态为 q₁。求一个右乘在当前姿态后面的增量，再把它转成三维误差。这个向量的方向是当前机身坐标里的转轴，模长是应转过的最小角度。');
  eq(d,tex`\Delta q_B=q_0^{-1}\otimes q_1,\quad
    \mathbf e_B=\operatorname{Log}(\Delta q_B),\quad q_0\otimes\Delta q_B=q_1`,
    tex`d(q_0,q_1)=2\arccos\!\big(\min(1,|\hat q_0^\mathsf{T}\hat q_1|)\big)`);
  p(d,'取绝对值让 q 和 −q 的距离为 0。夹到 1 以内是为了避免浮点舍入把 arccos 的输入推到定义域外。小角度时也可从相对四元数用 atan2 求角度。若误差需要在世界系表达，改用 q₁⊗q₀⁻¹，或直接把 e_B 旋到世界系。');
  h(d,'从 +170° 转向 −170°');
  p(d,'从机顶往下看，圆盘右侧是世界 +X，逆时针为正。先把三条轨迹停在中点，再选「大角度插值」对比四分之一处的读数。');
  interpLab(d);
  h(d,'将 30 Hz 参考动作插值到 200 Hz');
  p(d,'取目标时刻前后的两帧，按真实时间算 t=(τ−τ₀)/(τ₁−τ₀)。比如 0 ms 和 33.33 ms 之间的 20 ms，t 约为 0.6。先把两个端点归一化。若端点点积为负，先把后一帧整体反号，再做插值。');
  eq(d,tex`q'_1=\begin{cases}-q_1,&q_0^\mathsf{T}q_1<0\\q_1,&\text{otherwise}\end{cases},
    \quad \Omega=\arccos\!\big(\operatorname{clip}(q_0^\mathsf{T}q'_1,0,1)\big)`,
    tex`\operatorname{SLERP}(t)=\frac{\sin((1-t)\Omega)}{\sin\Omega}q_0+
    \frac{\sin(t\Omega)}{\sin\Omega}q'_1`,
    tex`\operatorname{NLERP}(t)=\operatorname{normalize}\!\left((1-t)q_0+tq'_1\right)`);
  p(d,'Ω 是四维单位球面上的夹角，物理转角是 2Ω。SLERP 在这一段内沿最短弧匀速旋转。两帧几乎重合时用 NLERP 避免除以很小的 sin Ω。逐段 SLERP 的角速度在帧界可能跳变。若两次采样之间转过超过 180°，只凭两个姿态无法恢复真实圈数。');
  p(d,'离线重采样可以读取后一帧。在线策略拿不到未来姿态，需要留出缓存延迟，或用已经到达的陀螺仪数据做短时预测。遇到时间戳重复或倒退，应先处理时序问题。');
  pairLab(d);
  const mean=extra(d,'多帧姿态的平均值、去初始姿态与航向归零');
  p(mean,'若希望上电姿态作为新的参考，使用 q₀⁻¹⊗qₜ，初始横滚和俯仰也会被抵消。若只想重置初始朝向，先把初始机身 X 轴投到水平面，用 atan2 算出 ψ₀，再左乘 q_z(−ψ₀)。机身 X 轴接近竖直时，这种航向定义会失效。');
  eq(mean,tex`M=\sum_i w_i q_i q_i^\mathsf T,\qquad \bar q=\operatorname{eigvec}_{\max}(M)`);
  p(mean,'对带非负权重的单位四元数，可用上式取最大特征值对应的单位特征向量。前后两帧反号也不会破坏外积。若最大的两个特征值很接近，均值方向不稳，先看窗口里是否混进两个不同姿态。');

  const g=chapter('imu-rate','陀螺仪积分与回放');
  p(g,'从传感器收到的是角速度，单位 rad/s。若一小段内机身角速度恒定，转轴沿角速度方向，完整转角等于角速度模长乘采样间隔。这正好是 Exp 的输入。');
  eq(g,tex`\dot q_{WB}=\tfrac12 q_{WB}\otimes(0,\boldsymbol\omega_B)
      =\tfrac12(0,\boldsymbol\omega_W)\otimes q_{WB}`,
    tex`\begin{aligned}q_{k+1}&=q_k\otimes\operatorname{Exp}(\boldsymbol\omega_B\Delta t)\\
    &=\operatorname{Exp}(\boldsymbol\omega_W\Delta t)\otimes q_k,\qquad\boldsymbol\omega_W=R(q_k)\boldsymbol\omega_B\end{aligned}`);
  p(g,'以 200 Hz 的合成陀螺仪为例，单步 Δt 为 0.005 s。机身以 90°/s 横滚，每步转 0.45°。50 Hz 策略取一次观测时，已经累计了 4 步、共 1.8°。用真实日志时先核对采样时间戳，物理仿真频率和传感器输出频率可以不同。');
  streamLab(g);
  h(g,'反过来，从相邻姿态估计角速度');
  eq(g,tex`\boldsymbol\omega_{B,k}\simeq\frac{\operatorname{Log}(q_k^{-1}\otimes q_{k+1})}{t_{k+1}-t_k},\qquad
    \boldsymbol\omega_{W,k}\simeq\frac{\operatorname{Log}(q_{k+1}\otimes q_k^{-1})}{t_{k+1}-t_k}`);
  p(g,'这给出相邻两帧之间的等效角速度。先对齐时间、坐标系和单位，再和对应区间的去偏陀螺仪数据比较。时间差过小会放大测量噪声，长间隔又可能漏掉整圈。若姿态来自板载融合器，两条曲线还会包含滤波延迟和校正量。');
  h(g,'给预测姿态加一个倾角修正');
  p(g,'机身近似静止时，单位比力指向世界上方。设 q⁻ 是陀螺预测姿态。用它把测得的机身系单位比力转到世界系，求把这一方向对齐到 +Z 的最短转动。这个校正在世界系中表达，取其中一部分左乘回预测值。');
  eq(g,tex`\mathbf u_W=R(q^-)\frac{\mathbf f_B}{\|\mathbf f_B\|},\qquad
     \Delta q_W=\operatorname{fromTwoVectors}(\mathbf u_W,\mathbf e_z)`,
    tex`q^+=\operatorname{Exp}\!\left(\beta\operatorname{Log}(\Delta q_W)\right)\otimes q^-,\qquad
    \beta=1-e^{-\Delta t/T}`);
  p(g,'T 是校正的时间常数。比力接近零、落脚冲击、脚滑或持续线加速时，降低或暂时关闭这一修正。只靠模长接近 g 仍可能误判。重力方向只约束两个自由度，绕它的漂移需要独立的航向参考。');
  g.append(link('对照原来的比力与互补滤波实验','#simulation'));

  const deploy=chapter('imu-check','接入策略与自测');
  h(deploy,'把一条 ROS 2 消息变成一次有效观测');
  p(deploy,'读取 sensor_msgs/Imu 前先看消息定义。orientation_covariance[0] 为 −1 表示这一条没有姿态估计，不能拿默认四元数顶上。协方差全零表示协方差未知。检查时间戳、frame_id、坐标约定和角速度单位后，再处理下面这些量。');
  table(deploy,[['检查项','处理动作','最短验证'],
    ['分量顺序','ROS xyzw 在接口处重排成 wxyz','水平、零航向在内部为 [1,0,0,0]'],
    ['板载姿态方向','若实际给出 q_SW，先求逆得到 q_WS','正向旋转 90°，观察 X 轴落向哪里'],
    ['时间序列','当前帧与前一有效帧点积为负时取反','比较相邻帧的最短转角和反馈年龄'],
    ['机身角速度','传感器系扣除零偏，再转到基座','rad/s 与训练配置一致'],
    ['重力投影','单位下向量乘 R_WB 的转置','下俯 30° 时为 [0.5,0,−0.8660]'],
    ['策略抽样','用同一时刻的姿态、角速度和关节快照','单独记录传感器时间、推理时间和帧号']]);
  p(deploy,'下面用一帧带安装角的假数据复算。SciPy 在这里按默认的 xyzw 读入四元数，进入和离开消息接口时再按需要转换。');
  listing(deploy,'Python · 从安装角恢复机身姿态',`import numpy as np
from scipy.spatial.transform import Rotation as R

# 已核实方向、有效性和时钟。初始机身绕 +Z 偏航 90°。
q_ws_xyzw = [0, 0, 1, 0]
R_BS = R.from_euler("z", 90, degrees=True)
R_WB = R.from_quat(q_ws_xyzw) * R_BS.inv()
omega_B = R_BS.apply([0, -np.pi/2, 0])  # 已扣零偏
next_pose = R_WB * R.from_rotvec(omega_B * 0.005)
gravity_proj = next_pose.inv().apply([0, 0, -1])
print(np.round(gravity_proj, 6))  # [0, -0.007854, -0.999969]`);
  p(deploy,'完整脚本按时间戳逐步积分，检查断帧、安装角、反号、SLERP 和姿态误差。它和上面的 1 秒回放用同一组输入。安装 NumPy、SciPy 后可离线运行 python3 imu_quaternion.py。');
  const source=link('查看离线脚本','examples/imu_quaternion.py');
  source.download='imu_quaternion.py';deploy.append(source);
  const related=el('div',undefined,'related-cards');
  related.append(link('回到四元数姿态台','#quaternion'),link('对照训练的观测向量','read.html?course=train-gait#observations'),
    link('四元数运算源码','https://github.com/luckyeven/luckyeven.github.io/blob/main/docs/imu-math.js'));
  deploy.append(related);
  const quiz=el('div',undefined,'iq-card');deploy.append(quiz);
  h(quiz,'用四条日志判断问题');
  for(const [question,answers,index,why] of [
    ['选择机身水平、纯偏航转过 90° 后的单位重力投影。',['仍为 [0,0,−1]','转到 +Y','转到 +X'],0,'世界重力平行于偏航轴，投影保持不变。'],
    ['计算姿态 q 与 −q 的角距离。',['180°','360°','0°'],2,'两帧表示同一旋转。仅凭两帧也无法判断中间是否转过整圈。'],
    ['q_WB 表示机身到世界的旋转。选择机身系 B 下陀螺增量的更新公式。',['Δq ⊗ q_WB','q_WB ⊗ Δq'],1,'机身系用右乘。若要改用左乘，先把角速度旋到世界系。'],
    ['策略频率为 50 Hz，陀螺仪频率为 200 Hz。计算每个推理周期内的积分步数。',['1 步','4 步','20 步'],1,'20 ms 覆盖 4 个 5 ms 区间。真实回放按时间戳累积，不能默认每帧都完整。']
  ]){
    const field=el('fieldset',undefined,'iq-quiz');field.append(el('legend',question));
    const bar=el('div',undefined,'iq-actions'),feedback=el('div',undefined,'iq-feedback');
    feedback.setAttribute('role','status');
    const choices=answers.map((answer,i)=>{
      const option=el('button',answer);option.type='button';option.setAttribute('aria-pressed','false');
      option.onclick=()=>{
        choices.forEach((b,j)=>{b.setAttribute('aria-pressed',String(i===j));b.classList.toggle('iq-error',j===i&&i!==index);});
        feedback.textContent=(i===index?'答对了。':'再想一下。')+why;
      };
      return option;
    });
    bar.append(...choices);field.append(bar,feedback);quiz.append(field);
  }
}
