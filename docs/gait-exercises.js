export const exercises = {
  phase: ['在一段离散记录里找换脚',
    '把承重编码为 1，摆动编码为 0。逐帧将两脚相加得 0、1、2，分别表示腾空、单支撑和双支撑。要知道是不是一直靠同一只脚支撑，还得保留是哪只脚。',
    `left  = [1,1,1,1,0,0,0,1]
right = [0,0,1,1,1,1,0,1]
count = [l+r for l,r in zip(left, right)]
print([count.count(n) / len(count) for n in (0,1,2)])
print([i for i in range(1, len(left)) if left[i] and not left[i-1]])`,
    '腾空占 12.5%，单支撑占 50%，双支撑占 37.5%。左脚在第 7 号样本重新触地。第 0 帧已在地面，缺少前一帧时不能把它算作一次新落脚。'],
  route: ['统计命令分组有没有交叠',
    '在日志里同时保留原命令和最后生效的模式。先用死区重建期望工况，逐帧和实际模式对比。若有模式切换的滞回，还应读取上一帧状态。',
    `from math import hypot
commands = [(0,0,0), (0,0,-.4), (0,.2,0), (.3,0,.2)]
for x,y,w in commands:
    move = hypot(x,y) >= .05
    turn = abs(w) >= .1
    flags = [not move and not turn, not move and turn,
             move and not turn, move and turn]
    assert sum(flags) == 1
    print(["站立","原地转","平移","边走边转"][flags.index(True)])`,
    '四个样本各进一个分组。把第二个命令的负号去掉，结果仍是原地转。若算法用 w < 0.1 取代绝对值，所有负方向转弯都会被误判。'],
  goal: ['在 ±180° 附近检查航向误差',
    '到点任务常把最终方向和位置一起考核。角度绕一整圈后姿态相同。直接相减会在角度记录跳变时把一次小修正算成整圈转身。',
    `from math import atan2, cos, sin, radians, degrees, hypot
angle = radians(-179 - 179)
delta = atan2(sin(angle), cos(angle))
chord = 2 * .2 * abs(sin(delta/2))
print(round(degrees(delta), 2), round(hypot(.03, chord), 4))`,
    '从 179° 到 −179° 只需沿正向转 2°。取标记半径 0.2 m、平移差 3 cm，合成误差约为 0.0308 m。统计到点次数前，把连续满足条件的样本合并成一次到达。'],
  delay: ['判断一条命令何时生效',
    '旧目标在新命令抵达之前一直保持。拿到发送和接收时间后，按到达顺序回放。例子假设只能在物理步边界读取邮箱，恰好在边界收到的命令可以立即使用。',
    `from bisect import bisect_right
arrival_ms = [0, 13, 33]
targets = [0, .1, .2]
for tick in range(0, 41, 5):
    j = bisect_right(arrival_ms, tick) - 1
    print(tick, targets[j])`,
    '指令分别在第 15 和 35 ms 生效。如果只在 20 ms 策略边界换目标，就会变成 20 和 40 ms。测出发送延迟后还要看接收端多久读一次。'],
  estimate: ['把一个整体误差拆到换脚时刻',
    '先在同一套时间戳上把估计值减去参考值。换脚附近只有几帧，把误差混到整段平均里容易看漏。示例用布尔标记直接选帧。',
    `from math import sqrt
err = [.02, -.02, .18, -.14, .02, -.02]
switch = [0,0,1,1,0,0]
for tag in [0,1,None]:
    a = [e for e,m in zip(err,switch) if tag is None or m==tag]
    print(tag, round(sqrt(sum(e*e for e in a)/len(a)),4))`,
    '普通帧约 0.0200 m/s，换脚帧约 0.1612 m/s，整段约 0.0945 m/s。看见尖峰后再把同一段估计整体前移一帧，检查是否只是时间没有对齐。'],
  smooth: ['把策略放大与动作采样噪声拆开',
    '测试时取策略分布的均值。固定一帧，只改变一个标准化输入。下面用有饱和区的单输入模型说明同样的噪声为什么在不同姿态下产生不同幅度的抖动。',
    `from math import tanh
def policy(x):
    return tanh(4*x)
for x in (0., 1.):
    eps = .01
    gain = (policy(x+eps)-policy(x-eps))/(2*eps)
    print(x, round(gain,4))`,
    '两个位置的增益分别约为 3.998 和 0.0054。饱和区的局部响应小，可能也意味着动作已接近极限。一起检查限幅率和需要快速抬腿时的动作幅度。'],
  style: ['把任务下降和风格上升记在两列',
    '用同一组权重给两个检查点重新计分。这里用最小二乘判别器给出的原始分数，专家目标是 +1、策略目标是 −1。若自己的实现输出概率，需要换回对应的奖励函数。',
    `for name, task, d in [("A", .8, -.6), ("B", .7, .6)]:
    style = max(0, 1 - (d-1)**2/4)
    for w in [.1, .5]:
        score = (1-w)*task + w*style
        print(name, w, round(style,3), round(score,3))`,
    'A、B 的风格分是 0.36 和 0.96。权重 0.1 时 A 以 0.756 对 0.726 领先，权重 0.5 时 B 以 0.83 对 0.58 领先。实际走得好不好，仍要比较同一指令下的速度误差和摔倒次数。'],
  tracking: ['局部姿态相似时，谁沿路线走偏了',
    '把根和手的位置写在一维数轴上。先求手相对根的位置，再跟参考比较。实际三维动作还要将二者旋转到统一的朝向系。仅消除根平移已经可以看出两种误差的差别。',
    `ref_root, ref_hand = 1.0, 1.4
for root, hand in [(1.2, 1.6), (1., 1.6)]:
    local = (hand-root) - (ref_hand-ref_root)
    print(round(hand-ref_hand,2), round(local,2), round(root-ref_root,2))`,
    '两次手的世界误差都是 0.2 m。第一次来自根多走了 0.2 m，第二次来自手多伸了 0.2 m。导航和动作跟踪要分别设指标，才能定位该修哪条指令。'],
  clock: ['从落地事件恢复步频',
    '选相邻两次左脚落地为一个周期，计算右脚落地在其中的位置。时间间隔用实测秒数。若同一周期内有多个右脚落地事件，先排查接触抖动或连续小碎步。',
    `left = [0., .8, 1.8]
right = [.38, 1.35]
for a,b in zip(left,left[1:]):
    r, = [t for t in right if a <= t < b]
    print(round(2/(b-a),2), round((r-a)/(b-a),3))`,
    '两个周期的步频分别是每秒 2.5 和 2 步，右脚触地相位为 0.475 和 0.55。相位接近一半只说明时序接近对称，还要比较左右步长和负重。'],
  optimization: ['一个训练批次能见到多少次命令切换',
    '假设重采样周期固定为 10 秒，采样窗口的起点在周期内均匀分布。短于 10 秒的窗口包含一次切换的概率，等于窗口长度除以命令周期。',
    `for envs, steps in [(2048,24),(1024,48)]:
    seconds = steps / 50
    p = seconds / 10
    print(envs*steps, seconds, round(100*p,2), round(envs*p,2))`,
    '两组样本总量一致，含切换的轨迹占 4.8% 与 9.6%，期望条数都约 98.3。若所有环境同时复位、时钟同步，均匀起点假设失效。此时直接在日志中统计命令变化。'],
  accel: ['把姿态偏差换算成虚假速度',
    'IMU 的水平加速度要扣除投影到该轴的重力。俯仰有一个小偏差时，即使静止也会留下一部分重力分量。例子假设偏差恒定且积分期间没有外部校正。',
    `from math import radians, sin
bias = 9.81*sin(radians(.5))
for t in [.2, 1, 3]:
    print(t, round(bias*t,4))`,
    '0.5° 对应约 0.0856 m/s²，3 秒后的速度偏差约 0.257 m/s，已大于很多慢走命令。先检查静止日志，再对比启动段与稳态段，分开评估积分漂移和实际跟踪。'],
  push: ['给踝部调节估一个时间上限',
    '在线性倒立摆的固定支点近似下，发散量按指数增长。把允许偏移除以初始偏移，取自然对数再除以增长率，就是触及边界的时间。例子只看前后一个方向。',
    `from math import sqrt, log
w = sqrt(9.81/.80)
edge = .10
for v in [.12,.30,.45]:
    start = abs(v)/w
    t = log(edge/start)/w if 0 < start < edge else 0.
    print(v, round(start,3), round(1000*t))`,
    '从 0.12 增至 0.30 m/s 后，可用时间从约 306 ms 缩短到 44 ms。0.45 m/s 对应的初始发散量已经越界。支点能移动、髋部能发力时结果会变化，不能拿它当真实控制器的硬切换阈值。'],
  energy: ['避免正负关节功抵消',
    '在同一控制帧内，膝可能做正功而髋吸收能量。先按关节分正负，再对时间积分。只拿总力矩乘平均速度，或先把各关节功率相加再截断，都会改变结果。',
    `dt = .02
powers = [[30,-20], [-10,25]]
positive = sum(max(p,0) for frame in powers for p in frame)*dt
net = sum(map(sum,powers))*dt
print(positive, net)`,
    '两帧的正功合计 1.1 J，净机械功 0.5 J。再除以相同重量与行进距离才能比较运输成本。不同储能或回馈能力的驱动器要另测电池端能量。'],
  kinematics: ['对一根转轴做有限差分',
    '从轴心向正下方伸出 0.4 m 的连杆，向前转为正。用两个邻近角度计算端点移动，再和解析导数比较。换进实际模型后，把函数换成正运动学读取到的脚尖坐标。',
    `from math import sin, cos
def foot(q):
    return .4*sin(q), -.4*cos(q)
q, h = .3, 1e-4
a, b = foot(q+h), foot(q-h)
print([(x-y)/(2*h) for x,y in zip(a,b)])
print([.4*cos(q), .4*sin(q)])`,
    '导数约为 [0.3821, 0.1182] m/rad。正向加 0.01 rad，脚尖约前移 3.82 mm、上抬 1.18 mm。若两轴同时反号，先核对转轴正方向。'],
  load: ['比较左右负载下的静态余量',
    '以两脚中点为原点，横向向左为正。总质心是各物体位置按质量加权的平均值。只改变负载离身体的距离，就能看到为什么同样重量的物体，贴身拿更容易维持站姿。',
    `body, load = 48, 6
for offset in [.1,.5,-.5]:
    com = load*offset/(body+load)
    print(round(com*100,2), round((.09-abs(com))*100,2))`,
    '假设支撑区半宽 9 cm，负载从 10 cm 移到 50 cm，剩余几何余量从 7.89 cm 降至 3.44 cm。左右互换时偏移应反号。行走中的支撑区会切换，不能直接套用静止结果。'],
  world: ['检验模型给出的更新方向',
    '比较短、长预测窗口。对相同起点和动作，分别向正负方向扰动一个分量，记录两次物理回放的回报。以下数据专门构造了一个长窗口方向翻转的例子。',
    `for horizon, plus, minus, model in [(2,.51,.49,.8),(12,.42,.48,.7)]:
    slope = (plus-minus)/.02
    print(horizon, round(slope,2), model*slope > 0)`,
    '短窗口物理斜率是 +1，长窗口是 −3，模型都建议增大动作。如果只在长窗口反号，先对齐首次触地时刻，再检验踏空或碰撞是否改变了物理轨迹。'],
  terrain: ['上一帧的边缘现在应该在哪里',
    '先假设机器人只向前移动。旧图中的边缘位置减去实际前进距离，才是当前机体系里的预测。比较直接沿用旧图和补偿后的误差。',
    `old, now = .40, .29
dt = .15
for estimated_speed in [0,.6,.8]:
    predicted = old-estimated_speed*dt
    print(round(predicted,3), round((predicted-now)*100,2))`,
    '完全不补偿会多估 11 cm。用 0.6 和 0.8 m/s 补偿，残差分别为 +2 和 −1 cm。若同时转向，要先将旧点变换到世界系，再用当前位姿转回。'],
  support: ['转脚之后，踏面还够宽吗',
    '把脚掌投影近似为长方形。脚尖朝前时横向占用等于脚宽，偏航后脚长也会贡献横向投影。中心不变时，两侧总余量需要减去新的投影宽度。',
    `from math import radians, sin, cos
length, width, ledge = 24, 10, 18
for yaw in [0,15,30]:
    a = radians(yaw)
    span = length*abs(sin(a)) + width*abs(cos(a))
    print(yaw, round((ledge-span)/2,2))`,
    '居中时的单侧余量从 4 cm 下降至约 1.06 cm，30° 时变为 −1.33 cm。负值表示脚底无法完整放在踏面上。是否还能站稳取决于真实承力区域。'],
  timing: ['找出偶尔晚到的一帧',
    '记录采样时刻和执行器实际换入动作的时刻，在同一时钟上做差。示例中计算时间很稳定，偶发的一次等待只出现在动作接收端。',
    `sample = [0,20,40,60,80]
applied = [12,32,55,93,95]
age = [b-a for a,b in zip(sample,applied)]
print(sum(age)/len(age), max(age))
print([i for i,x in enumerate(age) if x>20])`,
    '平均 17.4 ms，最大 33 ms。第 3 号样本超过 20 ms 的策略周期，下一条指令 2 ms 后就生效了。继续对齐该帧的排队与保持时间，检查延迟与接触事件是否同步。'],
  risk: ['零失败的可信范围',
    '给定真实失败概率 f，独立试验 n 次全成功的概率是 (1−f)ⁿ。让这个概率等于 0.05，就能反解零失败时失败率的单侧 95% 精确置信上限。',
    `for n in [10,30,100,300]:
    upper = 1 - .05**(1/n)
    print(n, round(100*upper,2))`,
    '10 次全成功时上限仍为 25.89%，100 次时约为 2.95%。这个计算要求独立且同分布。换一种地面或更重的负载，应另外统计。出现失败时也不能再沿用零失败公式。'],
  slip: ['区分净位移和往返滑动',
    '测量承力点沿同一切向的相对速度。先取绝对值再积分得到累计滑距，保留符号积分得到净位移。摆动脚的高速不能参与两项统计。',
    `contact = [1,1,0,1]
speed = [.1,-.2,.8,.1]
v = [x for x,c in zip(speed, contact) if c]
print(round(sum(v)*.02,4), round(sum(map(abs,v))*.02,4))`,
    '脚回到了原位，累计仍滑动 8 mm。若跑步机皮带在动，先从脚底速度中扣除皮带速度，再按接触状态筛选。'],
  diversity: ['按事件统计参考库覆盖',
    '一段很长的前进视频会贡献大量相似窗口。先均匀抽动作片段，再从片段里抽窗口，与直接按所有窗口抽样会产生不同的工况比例。',
    `lengths = {"walk":1000,"turn":80,"back":20}
for name, n in lengths.items():
    p = n / sum(lengths.values())
    print(name, round(p,3), round((1-p)**32,3))`,
    '后退窗口只占约 1.8%，每批抽 32 次，整批没有后退的概率约为 55.6%。提高后退的抽样比例时，保留独立测试集，并报告真实命令频率下的总体表现。'],
  residual: ['看残差有多少真正到达关节',
    '网络输出的修正加到底稿后，还要经过关节限位。对比限幅前的请求量和限幅后的实际修正，可以区分策略不愿改和执行端没有余量。',
    `for base in [.2,.5,.59]:
    request = .25 * .8
    sent = min(.6, max(-.6, base+request))
    print(base, round((sent-base)/request,2))`,
    '相同的 0.2 rad 请求，三种姿态分别实现了 100%、50% 和 5%。在动作日志里同时画底稿、网络修正和最终目标，检查限幅是否集中在摆动末期。']
};
