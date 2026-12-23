import {mountWeightLabs} from './sm-weight-labs.js?v=4';
import {foundations} from './sm-foundations.js?v=674200';
import {amp} from './sm-amp.js?v=674200';
import {internals} from './sm-internals.js?v=674200';
export {lessonAt} from './sm-route.js?v=2';
// Web replay measurements and the local training exercise use the same reference motion.
import {clips} from './motions/verified-index.js?v=674200';
import {study} from './sm-lab-data.js?v=674200';
const walk=clips.find(c=>c.id==='L01'),spin=clips.find(c=>c.id==='show-spin');
const flip=clips.find(c=>c.id==='F07');
const rises=clips.filter(c=>c.series==='rise'),riseWarnings=rises.filter(c=>c.stop!=null);
const knee=study.knee[95],toDeg=n=>n*180/(1e6*Math.PI);
const errors=study.knee.slice(94,97).map(([ref,actual])=>+((actual-ref)/1e6).toFixed(5));
const sumSquares=errors.reduce((sum,e)=>sum+e*e,0),rms=Math.sqrt(sumSquares/errors.length);
const sampleSeconds=(walk.count-1)/50;
const repo='https://github.com/luckyeven/supermimic';
const revision='23875f311aa9ce45a14c4616f986a43e614c99d6';
const blob=repo+'/blob/'+revision+'/',tree=repo+'/tree/'+revision+'/';
const src=blob+'src/supermimic/',assets=blob+'assets/xuandun_b93_v4/';
const play=blob+'scripts/b93_play_policy.py',config=blob+'checkpoints/latest/config.json';
const policyCheck=String.raw`from pathlib import Path
import numpy as np
from scripts.b93_play_policy import Simulator, default_run

runs = [Path('checkpoints/latest'), default_run()]
clips = ['L01', 'rise-front', 'rise-right', 'rise-left', 'show-spin']
for folder in dict.fromkeys(p.resolve() for p in runs):
    s = Simulator(folder)
    print(folder, s.actor.step, s.actor.hash[:12])
    print('clip  root_cm  joint_deg  first_alert_s')
    for key in clips:
        s.reset(key)
        ref = s.seq['ref']
        frames = [s.d.qpos.copy()]
        for _ in range(len(ref) - 1):
            frames.append(s.tick())
        q = np.stack(frames)
        assert q.shape == ref.shape and np.isfinite(q).all()
        d = q - ref
        cm = 100 * np.sqrt(np.mean(np.sum(d[:, :3]**2, axis=1)))
        deg = np.degrees(np.sqrt(np.mean(d[:, 7:]**2)))
        tilt = 2 * np.sum(q[:, 4:6]**2 - ref[:, 4:6]**2, axis=1)
        bad = np.flatnonzero((abs(d[:, 2]) > .25) | (abs(tilt) > .8))
        first = format(bad[0] * s.cfg['dt'], '.2f') if bad.size else '-'
        print(key, format(cm, '.2f'), format(deg, '.2f'), first)`;
const slider=(label,min,max,value,step,kind)=>`<aside data-sm-calc="${kind}"><label style="display:block"><b>${label}</b><input style="display:block;width:100%;margin:10px 0;min-height:28px;accent-color:var(--nn-front)" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label><output aria-live="polite"></output></aside>`;

const gmr='https://github.com/YanjieZe/GMR';
const upstream=gmr+'/blob/25f56db79ac411258b377b6d4ccba0c8ff3372ac/';
export function motionExample({id='L01',frame=95,joint='left_knee_pitch'}={}){
 return `import numpy as np

with np.load("data/b93_all_v5/${id}.npz", allow_pickle=False) as m:
    for name in m.files:
        print(name, m[name].shape, m[name].dtype)
    i = ${frame}
    j = m["joint_names"].tolist().index("${joint}")
    fps = float(m["fps"].item())
    q = m["joint_pos"][:, j].astype(float)
    print("t (s)", i / fps, "column", j)
    print("angle (rad, deg)", q[i], np.degrees(q[i]))
    print("speed (rad/s)", m["joint_vel"][i, j])
    print("root (m)", m["root_pos_w"][i])`;
}

export const lessons=[
{
 title:'选动作与重定向',summary:'以 L01 的第 95 帧为例，读取左膝参考角，比较参考轨迹与策略回放。两者的差值反映该时刻的跟踪误差。',
 html:String.raw`
 <h3>左膝参考角的读取与换算</h3>
 <p>动作重定向将人体步态转换为机器人各关节的参考轨迹。选择「算例 95」，读取 <code>left_knee_pitch</code> 的数值。第 95 帧的左膝参考角约为 <b>0.651812 rad，合 37.35°</b>。</p>
 <p>支撑脚打滑时，维持平衡需要根据实际姿态调整关节指令。<b>从观测到动作的映射称为策略</b>。本例中，策略网络（Actor）每隔 20 ms 读取身体观测和参考目标，输出 31 个关节的控制指令。仿真环境通过奖励评估控制效果。训练算法根据这些反馈调整网络中的权重和偏置等参数。</p>
 <p>打开「策略对比」。参考侧按文件中的各帧姿态播放。策略侧通过仿真计算重力、驱动力和接触力共同作用下的运动。后续各课以同一左膝为例，分析从策略输出到足部着地的计算过程。</p>
 <p>展开「查看 NPZ 的 8 个字段和当前帧数据」，依次定位关节名、角度和角速度。表里的 <code>[3]</code> 表示从 0 开始数的第四个关节。<a href="${tree}data/b93_all_v5/">动作库</a>用 NPZ 文件把几组有名字的数组存进一个压缩包。设全段有 T 帧，取第 i 帧时，所有时序数组都取第 i 行。后缀 <code>_w</code> 表示世界坐标系。</p>
 <details><summary>NPZ 文件的 8 个字段</summary>
 <p>基座在这里指骨盆附近、跟着机器人一起移动的坐标系。世界坐标系固定在场地上。角度用弧度（rad）表示，π rad 是半圈。</p>
 <dl class="motion-keys">
 <div><dt>fps <small>标量</small></dt><dd>每秒采样次数。库中均为 50 Hz，帧号从 0 开始，第 i 帧的时间是 i ÷ 50 秒。</dd></div>
 <div><dt>root_pos_w <small>T × 3</small></dt><dd>基座在世界中的 x、y、z 位置，单位 m。看起身时的高度变化，读第 3 列 z。</dd></div>
 <div><dt>root_quat_w <small>T × 4</small></dt><dd>基座相对世界的姿态，四元数按 w、x、y、z 排列。模长接近 1 仍可能排错顺序。<a href="read.html?course=humanoid-imu#quaternion">旋转四元数演示</a></dd></div>
 <div><dt>root_lin_vel_w <small>T × 3</small></dt><dd>基座沿世界三个轴的线速度，单位 m/s。转身后朝前走，世界 x 方向的速度可能为负。</dd></div>
 <div><dt>root_ang_vel_w <small>T × 3</small></dt><dd>基座绕世界三个轴的角速度，单位 rad/s。机器人绕竖直轴转身时看 z 分量。</dd></div>
 <div><dt>joint_names <small>31</small></dt><dd>关节列名，全段共用。先定位列号 j，后面两张表都按这个顺序读。</dd></div>
 <div><dt>joint_pos <small>T × 31</small></dt><dd>各轴转角，单位 rad。把第 i 行第 j 列乘 180/π，就能和回放的角度值对比。</dd></div>
 <div><dt>joint_vel <small>T × 31</small></dt><dd>同一关节沿模型正方向的角速度，单位 rad/s。角度为正时，关节也可能正在回收，速度为负。</dd></div>
 </dl></details>
 <h3>参考轨迹与策略回放的角度差</h3>
 <details><summary>用 Python 读取上方选中的帧</summary>
 <p>从<a href="${repo}">课程仓库</a>根目录运行下方代码，需要 NumPy。选择器切换动作、采样帧或关节后，代码中的路径、行号和关节名会一起更新。只下载了单个 NPZ 时，把路径换成它在本机的位置。</p>
 <div data-motion-example><h4 data-motion-current>L01.npz · 第 95 帧</h4>
 <pre data-lang="Python"><code>${motionExample()}</code></pre></div>
 <p>选择起身动作，比较首帧和末帧的基座高度，记录中间帧的双膝屈曲角。打开回放，观察双脚离地的先后顺序。两腿承受的载荷还与接触状态和运动加速度有关，无法仅由关节角确定。</p>
 </details>
 <p>以下固定使用<a href="replay.html?clip=L01">前行动作</a>，方便接着做第 2 课。50 Hz 下，${walk.count} 帧之间有 ${walk.count-1} 个间隔，全程 ${sampleSeconds.toFixed(2)} s。第 95 帧在 1.90 s，左膝参考角度约 ${toDeg(knee[0]).toFixed(2)}°，策略回放约 ${toDeg(knee[1]).toFixed(2)}°。</p>
 <div data-knee-example class="visual-lab"></div>
 <p>蓝线是动作文件里的参考角，橙线是网页默认策略在仿真中走出的角度。第 95 帧仿真角比参考角大约 ${toDeg(knee[1]-knee[0]).toFixed(2)}°。下一课沿用这份权重，看看此刻控制器怎样让左膝减速。</p>
 <details><summary>用前后两帧验算角速度</summary>
 <p>左膝在第 94 和 96 帧的角度分别为 0.6421027 和 0.6595812 rad。这两帧相隔 0.04 秒，用角度之差除以这段时间，得到中间第 95 帧的角速度约 0.43696 rad/s。它与文件里的数值一致。<a href="derive.html#velocity">中心差分的推导</a></p>
 ${slider('改变读取频率，保持原来的帧序列（Hz）',25,100,50,5,'clock')}
 <p>把 50 改成 60，播放时长缩短，速度放大 20%。要保持原动作节奏，需按时间插值并重算速度。</p></details>
 <aside>用现成的 L01 就能学完后面的课。<button type="button" data-core-quiz>做本课自测 →</button>　<a href="#sm-2">去算左膝力矩 →</a></aside>
 <h3>GMR 实作 · 准备人体动作（选修）</h3>
 <p>想换成自己录的动作时，就要做重定向。人的腿长和关节结构与机器人不同。给定手、脚和躯干要去的位置和方向，反过来求一组关节角，这就是逆运动学。这里用 GMR（General Motion Retargeting）来求解。</p>
 <p>下面用 <a href="${upstream}assets/xsens_bvh_test/251021_04_boxing_120Hz_cm_3DsMax.bvh">GMR 自带的 Xsens 拳击样例</a>。片段里右脚支撑，左脚向前迈，双臂抬起。人体来源和机器人目标分别对应这两份文件。</p>
 <ol>
 <li><b>人体动作</b>　BVH 记录骨骼层级、骨段偏移和每帧的旋转。示例以厘米记录位移，约 120 Hz。<a href="read.html?course=retarget#theory">骨骼层级与世界坐标变换</a></li>
 <li><b>目标机型</b>　使用<a href="${assets}xuandun_b93.xml">教学机器人 MJCF</a>及同目录网格。关节地址、旋转轴和角度范围都从模型读取。用<a href="${assets}joint_parameters.csv">关节表</a>核对名字和速度限制。</li>
 </ol>
 <h4>准备运行目录</h4>
 <p>在一个新目录中打开终端，准备 Git 和独立的 Python 3.10 或 3.11 环境。把两个仓库放在同一级目录，用同一个 Python 安装依赖并执行后续命令。已有仓库时可直接进入 supermimic 目录。</p>
 <pre data-lang="终端"><code>git clone --depth 1 https://github.com/YanjieZe/GMR.git
git clone --depth 1 https://github.com/luckyeven/supermimic.git
cd supermimic
python -m pip install -e ../GMR daqp "scipy&gt;=1.14"</code></pre>
 <p>将下面两个脚本下载到 <code>supermimic</code> 根目录，与 <code>assets</code>、<code>data</code> 并列。第一个负责求解机器人姿态，第二个负责对齐训练格式。保留 GMR 目录里的样例文件。</p>
 <div class="motion-files">
 <a href="examples/retarget_teaching.py" download><b>01　下载重定向脚本</b><small>retarget_teaching.py</small></a>
 <a href="examples/gmr_to_motion.py" download><b>02　下载 NPZ 转换脚本</b><small>gmr_to_motion.py</small></a>
 </div>
 <details><summary>环境核对与源码入口</summary>
 <p>可用下方命令核对导入路径。若系统提示找不到可选的 XRobotStreamer，离线 BVH 求解仍可继续。加载模型时报网格缺失，检查是否复制了整个模型目录。</p>
 <pre data-lang="终端"><code>python -c "import general_motion_retargeting as g, daqp, mujoco; print(g.ASSET_ROOT)"</code></pre>
 <p><a href="${gmr}">GMR 安装说明</a> · <a href="${upstream}general_motion_retargeting/params.py">机型注册表</a> · <a href="${upstream}general_motion_retargeting/motion_retarget.py">求解器实现</a> · <a href="read.html?course=retarget#practice">按步骤读 GMR 源码</a></p></details>
 <h3>建立人体到机器人的映射</h3>
 <p>GMR 的预设列表中没有这台教学机器人。重定向脚本在运行时把模型和任务表注册为 <code>teaching</code>，只在当前进程生效。原仓库的预设文件和训练清单保持原样。</p>
 <ol>
 <li><b>统一坐标。</b>用 BVH 通道顺序 YXZ 读局部旋转，再由父骨骼递推到世界系。这个样例零姿的前、左、上分别是 +Z、+X、+Y，因此位置按 (z, x, y) ÷ 100 转为米。旋转用同一组换轴矩阵计算，整段再统一减去初始偏航，保留后续转身。</li>
 <li><b>根据机身尺寸定目标。</b>先让 MuJoCo 计算机器人零姿，量出相邻刚体原点间的向量。每帧把这条向量按人体父段的转动旋转，再加到父目标的位置上。骨盆行程按双方腿长比换算。这样抬手时，目标腕点和肘点的距离取自机器人自己的臂长。</li>
 <li><b>匹配刚体。</b>脚本开头的 <code>TASKS</code> 给每块人体骨骼指定机器人刚体、父目标、位置权重和旋转权重。下表列出左侧示例。右侧用对应的右侧刚体。</li>
 </ol>
 <div class="motion-match">
 <div><b>Hips → BASE_S</b><span>骨盆带动整机平移和转身</span></div>
 <div><b>Chest4 → WAIST_P_S</b><span>用胸腔朝向控制腰部转动</span></div>
 <div><b>LeftKnee → L_SHANK</b><span>小腿刚体的原点位于膝轴</span></div>
 <div><b>LeftAnkle → L_FOOT</b><span>同时约束踝点位置与足部朝向</span></div>
 <div><b>LeftWrist → L_WRIST_Y_S</b><span>手腕位置优先，允许朝向有些偏差</span></div>
 </div>
 <p>例如左踝的两项权重为 45 和 6。提高位置权重，会让求解器更努力地保持踝点位置，其他部位的误差可能增大。这两个数分别作用于米和旋转误差，不能当成关节刚度或电机力矩。</p>
 <details><summary>换成自己的动捕文件时，先检查零姿</summary>
 <p>本例按双臂下垂的源骨架零姿设计。机器人局部轴的补偿来自 MJCF 零姿。若新骨架是平举双臂的 T 姿，需要让人和机器人先摆出对应姿态，对每个目标求旋转偏置 <span data-tex="R_{off}=R_{human}^{-1}R_{robot}"></span>。正常帧再算 <span data-tex="R_{target}=R_{human}(t)R_{off}"></span>。用于递推位置的骨段向量也要在同一标定姿态下表达。</p>
 <p>同规格的 BVH 可以追加 <code>--bvh my_motion.bvh</code>，根据实际帧数改起点和长度。换成其他通道顺序、单位、骨名或 SMPL-X 时，先更换读取器、核对左右映射和关节坐标，再构建任务表。<a href="${upstream}scripts/smplx_to_robot.py">SMPL-X 的官方输入示例</a></p></details>
 <h3>对比右脚支撑前后的轨迹</h3>
 <p>从第 720 帧开始，读取连续 98 帧。第一遍只跟随人体动作。第二遍使用同一段数据，额外告诉求解器右脚在这段时间内应该踩稳。</p>
 <pre data-lang="终端"><code>python retarget_teaching.py free.npz --start 720 --frames 98
python retarget_teaching.py raw.npz --start 720 --frames 98 --support right</code></pre>
 <p>两次都对第一帧预先求解，让机器人从动作起点开始。之后用上一帧的姿态初始化下一帧。脚本按首帧最低点对整段做一次高度对齐，后续出现的穿地会保留在检查结果里。</p>
 <div class="motion-compare" role="group" aria-label="右脚接触盒中心相对首帧的最大水平位移">
 <div><span>只跟随人体</span><b>54.4 mm</b></div>
 <div><span>指定右脚支撑</span><b>0.1 mm</b></div>
 </div>
 <p>这是示例 98 帧的实测结果。逐帧计算右脚前掌、后跟两个碰撞盒中心到各自起点的水平距离，取其中的最大值。指定支撑后，右踝的位置目标固定，脚底保持水平并保留首帧偏航。两项权重提高到 220 和 40。双脚最低点从约 −4.9 mm 改善到 −0.2 mm，仍有轻微穿地。不同求解器和依赖版本的数值可能略有差异。</p>
 <aside>左脚在迈步，位移大很正常。遇到换脚、腾空或转身，按实际接触时段切换支撑，切换处逐渐调整权重。把一只脚固定整段会妨碍迈步。<a href="read.html?course=retarget#lab">在交互实验里观察脚底滑移</a></aside>
 <h3>转成 50 Hz 并回放</h3>
 <p>上一步得到的 <code>raw.npz</code> 是中间轨迹。运行下方命令生成新文件。要看机器人逐帧摆出这些姿态，在命令末尾加 <code>--preview</code>，需要图形桌面。两个脚本都拒绝覆盖旧文件，重跑时请换一个输出文件名。</p>
 <pre data-lang="终端"><code>python gmr_to_motion.py raw.npz demo.npz</code></pre>
 <ol>
 <li><b>检查顺序。</b>MuJoCo 的 38 个位置分量包含 3 个基座坐标、4 个姿态分量和 31 个关节角。中间轨迹沿用 GMR 存盘的 xyzw，写出时转回 wxyz。关节按名称和模型地址对齐，缺列或超出角度限位会停止转换。</li>
 <li><b>先重采样，再求速度。</b>基座位置和关节角按时间线性插值，姿态沿旋转球面插值，避免四元数突变。世界角速度取相邻时刻之间的相对旋转，关节速度用角度差分计算。超过关节表速度会单独提示。</li>
 <li><b>核对输出。</b>98 帧之间有 97 个采样间隔。按文件头的 0.008333 s 计算，时长约 0.8083 s。50 Hz 的最后一个完整采样点落在 0.80 s，连同第 0 帧共 41 帧。</li>
 </ol>
 <pre data-lang="Python"><code>import numpy as np

with np.load("demo.npz", allow_pickle=False) as m:
    assert m["fps"].item() == 50
    assert m["joint_pos"].shape == m["joint_vel"].shape == (41, 31)
    assert len(set(m["joint_names"].tolist())) == 31
    norm = np.linalg.norm(m["root_quat_w"], axis=1)
    assert np.allclose(norm, 1, atol=1e-5)
    print(m.files)</code></pre>
 <p>例子里的 41 只对应这段截取范围。换成自己的动作后，按首末采样点重新算行数。检查手脚是否反向、支撑脚是否打滑、脚底高度和关节速度是否合理。预览只显示参考姿态，能否在重力和接触作用下跟住动作，仍需用策略回放验证。</p>
 <p>先把新文件留在独立目录。<a href="${src}scripts/train_b93.py">现有训练入口</a>会校验动作数、文件摘要和采样清单。新增动作时须同步更新清单与读取校验，再核对关节顺序和采样权重。<a href="#sm-2">下一课学习关节映射</a>，<a href="#sm-7">第 11 课说明训练与评测</a>。</p>`,
 question:'动作文件中左膝的参考角为 37.35°，策略回放中的实际角度为 40.83°。选择对这一差异的正确解释。',
 options:['NPZ 还存了每个电机应该输出的力矩','参考给出期望姿势，仿真角度取决于指令和运动过程','训练好以后，每一帧的两个角度都必然相等'],correct:1,why:'该帧的跟踪误差约为 +3.48°。评估策略时还应检查支撑稳定性与后续各帧的跟踪误差。'
},
{
 title:'关节映射与 PD',summary:'将左膝指令从约 0.83 调至 1.00，保持角度和角速度不变。分别计算两次 PD 控制力矩，比较其大小与方向。',
 html:String.raw`
 <h3>左膝的关节索引与控制地址</h3>
 <p>沿用第 1 课的<a href="${config}">随附策略</a>。仍然看 L01 的第 95 帧，参考角是 37.35°，这份策略走出了 40.83°。仿真器用不同的表存位置、速度和控制量。按关节名找左膝，四张表里它的编号会不同。</p>
 <ol><li>动作文件中索引 3 对应的关节是 <code>left_knee_pitch</code>。在<a href="${assets}xuandun_b93.xml">仿真模型</a>中搜索这个名字，确认它同时出现在关节和驱动器定义里。</li>
 <li>自由基座的位置有 3 个分量，四元数有 4 个分量，所以左膝位置地址是 <code>qpos[7+3]</code>。基座的线速度和角速度各 3 维，左膝速度地址是 <code>qvel[6+3]</code>。四元数有单位长度约束，描述其转动只需要 3 个角速度分量。</li>
 <li>自由基座没有独立驱动。教学机器人的 31 个执行器恰好按关节顺序排列，左膝指令写入 <code>ctrl[3]</code>。其他机器人可能使用耦合传动，需要重新查执行器与关节的对应表。</li></ol>
 <details><summary>在本机核对关节地址和传动</summary>
 <p>按<a href="#sm-7">第 11 课</a>准备本地播放环境，在项目根目录运行以下代码。最后一行核对执行器连接的实际关节。</p>
 <pre data-lang="Python"><code>from pathlib import Path
from scripts.b93_play_policy import Simulator
sim = Simulator(Path("checkpoints/latest"))
name = "left_knee_pitch"
j = sim.m.joint(name)
a = sim.m.actuator(name)
print(j.qposadr[0], j.dofadr[0], a.id)
assert sim.m.actuator_trnid[a.id, 0] == j.id</code></pre>
 <p>应得到 <code>10 9 3</code>。如果第一处不同，检查模型中的关节数量及排列顺序。如果最后一项不同，核对驱动器顺序。</p></details>
 <h3>从单位和正方向开始</h3>
 <p>不同机器人可能采用不同的关节零位与转动正方向。用 qᵣ 表示动作文件里的角度，qₘ 表示仿真模型里的角度。若两边的零位相差 b，正方向相同取 s = +1，相反取 s = −1，换算式为 <span data-tex="q_m=sq_r+b"></span>。对时间求导，常量 b 消失，所以 <span data-tex="\dot q_m=s\dot q_r"></span>。例如源角 0.30 rad、s = −1、b = 0.10 rad，模型应填 −0.20 rad。源角继续增大时，模型角度应减小。</p>
 <p>在<a href="xuandun.html">教学机器人模型</a>中分别转动左右膝，观察屈曲方向，再对照<a href="${assets}joint_parameters.csv">关节表</a>检查上下限。镜像动作时，轴方向和零位决定是否需要变号。课程参考动作已使用模型坐标，无需再次翻转。</p>
 <h3>把策略输出换成目标角</h3>
 <p>控制器逐轴计算 <span data-tex="q^*=q_{home}+s_a a"></span>。这里 <span data-tex="s_a"></span> 是每单位输出对应的弧度，和前面的方向符号不同。在<a href="${assets}config/training.json">控制参数表</a>中查看 <code>policy_radians_per_unit</code>。左膝零位为 0，缩放为 π/4。</p>
 <ol><li>策略输出 a 没有单位。第 95 帧它给左膝的值是 0.826497，乘以 π/4 得到目标角 0.649129 rad。</li><li>当前角度为 0.712559 rad，控制器要消除的角度差是 −0.063430 rad。</li><li>此时参考角为 0.651812 rad。策略还要协调支撑和下一步运动，发给电机的目标角可以和参考角不同。</li></ol>
 <h3>角度误差为 −0.063430 rad 时的控制力矩</h3>
 <p>比例微分控制（PD）的输出由两项组成。比例项 P 与目标角和实际角之差成正比。微分项 D 与目标角速度和实际角速度之差成正比。本例的目标角速度为零，因此微分项产生与当前转动方向相反的阻尼力矩。</p>
 <p>仿真器里，左膝的两个系数分别是 513.97 和 32.72。第一个乘角度差，第二个乘当前角速度。代进去算，<b>513.97 × (−0.063430) − 32.72 × 0.269671 ≈ −41.42 N·m</b>。比例项约 −32.60 N·m，阻尼项约 −8.82 N·m，两者都在给正在屈曲的左膝减速。</p>
 <details><summary>由等效转动惯量推导 PD 增益</summary>
 <p>设关节角为 q，对时间求一阶导数得到角速度，求二阶导数得到角加速度。自然角频率 ωₙ 决定理想系统响应的时间尺度，阻尼比 ζ 影响系统的振荡与衰减特性。</p>
 <p>先把身体简化成一个转动惯量为 J 的关节。相同力矩下，惯量越大，角加速度越小。暂忽略重力、接触和其他轴的运动，固定目标角，并给转速加一个反向阻尼。</p>
 <p><span data-tex="J\ddot q=K_p(q^*-q)-K_d\dot q"></span></p>
 <p>令 <span data-tex="e=q-q^*"></span>。目标固定时 <span data-tex="\dot e=\dot q"></span>，<span data-tex="\ddot e=\ddot q"></span>。把右边两项移到左边再除以 J。</p>
 <p><span data-tex="\ddot e+(K_d/J)\dot e+(K_p/J)e=0"></span></p>
 <p>对照标准二阶方程，速度项系数为 <span data-tex="2\zeta\omega_n"></span>，位置项系数为 <span data-tex="\omega_n^2"></span>，所以 <span data-tex="K_p=J\omega_n^2"></span>，<span data-tex="K_d=2\zeta J\omega_n"></span>。频率从 Hz 换到 rad/s 要乘 2π。</p>
 <p><a href="${src}b93_control.py">仿真配置</a>取 10 Hz、阻尼比 2。左膝自由轴等效惯量约 0.130189 kg·m²，代入得到 513.97 N·m/rad 和 32.72 N·m·s/rad。双侧髋外展轴有例外，各自复用同侧髋俯仰增益。设计频率与实际闭环带宽要分开测量。</p>
 <details><summary>自由轴等效惯量的计算条件</summary>
 <p>零位时先忽略速度和重力项，写成 <span data-tex="M\ddot q=\tau"></span>。只对第 j 轴施加单位力矩，其余轴自由，解得该轴加速度为 <span data-tex="(M^{-1})_{jj}"></span>。由力矩除以角加速度得到 <span data-tex="J_j=1/(M^{-1})_{jj}"></span>。其他轴锁住时边界条件已改变。这里把它用作调参近似，重复加到模型的转子惯量上会改变被控对象。</p>
 <p><a href="derive.html#inertia">从动能推导惯量</a> · <a href="derive.html#pd">闭环方程</a> · <a href="derive.html#roots">二次方程的根</a></p></details></details>
 <h3>力矩的方向与饱和限制</h3>
 <p>试着把 a 调到 1.00。目标角升到约 0.785 rad，比当前的 0.713 rad 大。比例项超过阻尼项，力矩变为正值。这个滑块只改变这一拍的指令，策略网络里的权重始终没变。</p>
 ${slider('改变左膝策略输出 a',0,2,.826497,.000001,'pd')}
 <p>当 a = 2 时，计算出的力矩超过 +300 N·m，仿真执行器把输出限制在上限。这个数是仿真限值，实际电机可持续输出的力矩还受转速和散热条件限制。</p>
 <p><a href="${play}">播放脚本</a>把电机设为隐式位置伺服，写进 ctrl 的是目标角。指令每 20 ms 更新一次，期间保持 8 个 2.5 ms 物理步。状态每个子步都在变，滑块算的是当前瞬间。下一帧左膝实际变为 0.716026 rad，负力矩让屈曲速度下降，膝角仍在增大。整机还受重力、接触和多关节耦合影响。</p>
 <p>在<a href="derive.html#experiment">单轴响应实验</a>中先增大惯量，记录达到目标角所需的时间。再让两个增益与惯量按同一比例增大，比较响应时间。</p>`,
 question:'已知 qₘ = −qᵣ + 0.1 rad，参考角速度为 +0.4 rad/s。计算模型坐标系下的关节角速度。',
 options:['−0.4 rad/s','−0.3 rad/s','+0.4 rad/s'],correct:0,why:'对时间求导时，固定偏置的导数为零，方向的负号保留。'
},
{
 title:'观测与奖励',summary:'第 95 帧，策略根据当前观测与参考目标输出左膝指令 0.826497。沿一个 20 ms 控制周期追踪观测、动作、状态转移与奖励。',
 html:String.raw`
 <h3>分清当前状态、下一步目标和奖励</h3>
 <p>用示例权重重放前行动作，观察第 95 帧到第 96 帧。策略在起点读入观测和目标，输出控制指令。仿真推进 20 ms 后，才能评价这次决策。</p>
 <ol><li><b>观测</b>记录当前身体状态。左膝角为 0.712559 rad。</li>
 <li><b>目标</b>描述接下来的参考动作。下一帧左膝参考角为 0.659581 rad。</li>
 <li><b>动作</b>由策略计算。左膝收到的 0.826497 经<a href="#sm-2">第 2 课</a>的换算，得到目标角 0.649129 rad。</li>
 <li><b>转移和反馈</b>由仿真或世界模型给出。第 96 帧实际角为 0.716026 rad。跟踪、速度、身体姿态和代价共同决定这一动作的收益。</li></ol>
 <p>从 95 到 96，左膝实际多弯了约 0.00347 rad，参考多弯了约 0.00777 rad。到第 96 帧，实际角减参考角为 0.716026 − 0.659581 ≈ +0.05644 rad。单帧误差减小，整段回报仍可能下降。例如，为了追上参考角而提前抬起支撑脚，机器人可能失去平衡，后续多帧都会受影响。</p>
 <h3>103 维身体观测的排列顺序</h3>
 <p>把一台机器人的读数排成一行，103 维就是有 103 列。64 台一起算，就有一张 64 行、103 列的表，代码把它的形状写成 <code>[64, 103]</code>。这样的多维数组在 PyTorch 里叫张量。</p>
 <p><a href="${config}">训练配置</a>采用 <code>actor_obs = rep_state</code>，历史长度 1。<a href="${play}">Actor.__call__</a> 先拼 72 维状态，再接 31 维上一拍动作。列索引从 0 开始。以下区间沿用 Python 切片，包含左端，排除右端。</p>
 <ol><li><code>[0:4]</code> 是高度和基座系的世界向下方向。实测约为 [0.9918, 0.0369, −0.0038, −0.9993]。高度单位 m，方向向量无量纲。</li>
 <li><code>[4:10]</code> 是基座系线速度与角速度，各 3 项。</li>
 <li><code>[10:41]</code> 放 31 个绝对关节角，<code>[41:72]</code> 放 31 个角速度。左膝角度和角速度的列索引分别是 13 和 44。</li>
 <li><code>[72:103]</code> 放上一拍原始动作。左膝上一次的输出是 0.835929，列索引是 75。若填成了 0.826497，就把尚未计算的本拍结果提前给了模型。第 0 帧用零向量。</li></ol>
 <details><summary>把世界速度换到身体坐标系</summary>
 <p>设机器人面向世界系 +Y，沿面朝方向前进，世界速度为 [0, 1, 0] m/s。在身体坐标系中，这个速度指向 +X。令 R 表示从身体坐标系到世界坐标系的旋转，反向变换时列向量左乘 <span data-tex="R^\top"></span>，行向量右乘 R。</p>
 <p>本帧世界线速度 [0.29034, 0.24565, 0.02289] 经过 <code>v[:3] @ R</code> 得 [0.26424, 0.27266, 0.03164] m/s。重力方向 [0, 0, −1] 右乘 R 就是 <code>-R[2]</code>。自由关节的角速度已经在基座系，不能再转一次。</p></details>
 <h3>把未来十个时刻编码成 710 维目标</h3>
 <p>未来的参考姿态和速度可以从动作文件中预先读取，机器人的实际轨迹由后续控制和环境响应共同决定。同一膝角可能出现在蹬地和收腿两个阶段，未来多帧的参考姿态与速度有助于区分这两种运动趋势。</p>
 <p>播放器在第 95 帧从 96 开始，每隔 5 帧取样，依次为 96、101、106、111、116、121、126、131、136、141。窗口覆盖未来 0.02 到 0.92 秒，超出片尾的索引重复最后一帧。把 t 改成 430，十个索引中只有第一个是 431，其余全是 433。</p>
 <p>在<a href="#sm-7">本地播放环境</a>运行下面的示例，重放到第 95 帧，再依照训练时的排列顺序生成目标向量。</p>
 <pre data-lang="Python"><code>from pathlib import Path
import numpy as np
from scripts.b93_play_policy import Simulator, rot
sim = Simulator(Path("checkpoints/latest"))
sim.reset("L01")
for _ in range(95):
    sim.tick()
t, seq, q = sim.t, sim.seq, sim.d.qpos
R = rot(q[3:7])
idx = np.minimum(t + 1 + 5*np.arange(10), len(seq["ref"])-1)
angles = seq["angles"][idx]
pos = (seq["ref"][idx, :3] - q[:3]) @ R
ori = (R.T @ seq["R"][idx])[:, :, :2]
goal = np.concatenate([
    angles.ravel(), pos.ravel(), ori.ravel()
])
print(goal.shape, goal[3], goal[34])
print(goal[620:623], goal[650:656])</code></pre>
 <p>索引最多取到末帧，换动作时也适用。第一项应输出 <code>(710,)</code>，按下面三段核对列值。</p>
 <ol><li>每帧先放 31 个角和 31 个速度，10 × 62 = 620。从 0 开始编号，索引 3 应为 0.659581，索引 34 应为 0.339630。</li>
 <li>再放相对当前基座的根位置，10 × 3 = 30。第 620–622 列约为 [−0.00936, −0.01639, 0.01085] m。</li>
 <li>最后放相对旋转矩阵的前两列，按行展平，10 × 6 = 60。第 650–655 列约为 [0.99998, −0.00414, 0.00410, 0.99996, −0.00496, −0.00814]。检查相邻两项是否来自同一行。</li></ol>
 <details><summary>对齐训练与播放时的首个目标</summary>
 <p><a href="${src}representations.py">训练代码</a>把命令管理器提供的 <code>motion_times</code> 当作首个目标索引，再加 0、5、10 等偏移。播放器里的 t 是当前仿真帧号，首个目标取 t + 1。移植时同时记录当前帧号与首个目标索引，防止重复加 1 导致轨迹错开 20 ms。</p></details>
 <p>按角度和速度、位置、朝向分三块拼接。假如改成每帧各放一组完整数据，维度仍为 710，但索引 62 就从第二帧的关节角变成了第一帧的位置。检查分段边界才能发现这类错误。</p>
 <h3>把位置误差换成奖励</h3>
 <p>以骨盆的位置误差为例，计算单项跟踪奖励。第 95 帧骨盆离参考位置约 0.0294 m。暂时把它当成唯一的误差 e，取 0.10 m 为评分尺度。先除以尺度消去单位，再平方，最后用 <span data-tex="r=\exp[-(e/0.10)^2]"></span> 变成得分。exp 表示以自然常数为底的指数函数。完全重合时得 1 分，偏离 0.0294 m 时，指数是 −0.294² ≈ −0.08644，得约 0.9172 分。该数值评价第 95 帧的姿态。第 95 帧发出的指令要到仿真推进至第 96 帧后才能评价。</p>
 ${slider('改变根位置误差（m）',0,.25,.0294,.0001,'reward')}
 <p>调到 0.10 和 0.20 m。前者得 0.368，后者只剩 0.018。误差很大时，继续偏离对得分的影响很小。若从未接近过正确姿势，要检查重置采样是否给过足够的成功机会。</p>
 <p><a href="${src}utils/tracking_reward.py">训练奖励</a>给不同项设置独立权重与尺度。全局根位置测世界坐标偏差，身体相对项把参考姿态按当前平面位置和朝向重新对齐。因此步形可以很像，走过的路径却已经偏了。另有动作变化和越限代价。</p>
 <h3>参考帧错位对奖励的影响</h3>
 <p><a href="${src}envs/world_model_env.py">想象环境</a>的 <code>step</code> 先推进身体，再用当前保存的参考评估奖励和终止条件，随后推进命令。网页回放按相同时间戳比较轨迹。核对训练奖励时，还要检查参考帧的更新时间。</p>
 <p>打开<a href="replay.html?clip=show-spin">助跑回旋踢</a>，分别停在第 71、95 和 150 帧。第 71–81 帧强化蹬地，第 82–117 帧主要在腾空，第 150 帧起才增加足部平面速度与倾斜约束。若全程惩罚足部移动，就会妨碍起跳。</p>
 <p>奖励衡量一次转移的结果，回报是从当前时刻起未来奖励的折扣和。奖励每推迟一个控制周期，权重就多乘一次折扣因子 γ。由此得到递推式 <span data-tex="G_t=r_{t+1}+\gamma G_{t+1}"></span>。例如后两步奖励为 1 和 2，随后回合结束。折扣取 0.99，从末步倒推，回报为 1 + 0.99 × 2 = 2.98。<a href="read.html?course=policy-io#tensor">练习核对张量顺序</a></p>
 <p>评价一个动作时，需要将实际回报 2.98 与当前策略从相同状态出发的期望回报比较。<a href="#sm-rl">第 4 课通过连续三次落脚计算这一差值</a>。</p>`,
 question:'在第 95 帧生成动作。根据目标窗口的采样间隔与长度，确定窗口的首帧和末帧。',
 options:['95 和 104','96 和 146','96 和 141'],correct:2,why:'第一帧是 95 + 1，取 10 帧只跨 9 个间隔。末帧是 96 + 9 × 5。'
},
...foundations,
amp,
{
 title:'动作跟踪中的策略与价值',summary:'策略网络根据身体观测与参考目标生成动作。价值网络估计当前策略从给定状态出发的期望回报。本课沿两条计算路径分析输入、输出与梯度。',
 html:String.raw`
 <h3>动作选择与价值估计</h3>
 <p>机器人迈上台阶时，参考动作要求下一拍抬起左脚。若测得的左膝屈曲角已大于参考值，直接按参考角发出指令可能导致脚尖碰到台阶。策略需要同时利用<b>参考目标</b>和<b>当前身体观测</b>。</p>
 <p>把参考目标记作 g，能读到的身体观测记作 o。策略网络（Actor）用参数 θ 把两者变成动作向量 a。价值网络（Critic）用另一组参数 φ，估计从当前状态出发、后续按该策略行动时的期望折扣回报。下面用 x 表示估值所用的信息，它还可以包括训练时才知道的环境条件。</p>
 <p><span data-tex="a_t=\pi_\theta(o_t,g_t),\qquad V_\phi(x_t)\approx\mathbb E_\pi\!\left[\sum_{j=0}^{\infty}\gamma^j r_{t+j+1}\mid x_t\right]"></span></p>
 <p>求和式中，第一拍奖励的权重为 1，随后每拍的权重依次乘以折扣因子 γ。若只走两拍就结束，奖励是 1 和 2，γ = 0.9，实际回报是 1 + 0.9 × 2 = 2.8。相同起点下的多次试验可能得到不同回报。Critic 对这些回报的条件期望进行估计。<a href="#sm-rl">回看第 4 课的回报和价值</a></p>
 <p><b>受控关节数决定动作维度。</b> 如果每个受控关节给一个指令，23 轴机器人就要 23 个动作输出，31 轴就要 31 个。Critic 仍给整台机器人一个估值。假设两者都用 10 个基座量、关节角、关节速度和上一拍动作，观测长度就是 10 + 3n，分别为 79 和 103。实际项目先核对传感器、关节顺序和历史帧数。后面用开源库中的 B93 作为算例。</p>
 <details><summary>三种训练方法的奖励与策略梯度</summary>
 <p>假设支撑脚着地后滑移了 3 cm。对照下表，比较三种方法对这次状态转移的评价方式及其更新策略所需的信息。</p>
 <table><thead><tr><th>方法</th><th>奖励的计算依据</th><th>Actor 的梯度来源</th></tr></thead>
 <tbody><tr><th><a href="#sm-ppo">PPO</a></th><td>由任务给奖励，结合价值估计计算优势。</td><td>用优势加权新旧策略的概率密度比，给有利方向的收益设上限。</td></tr>
 <tr><th><a href="#sm-amp">PPO + AMP</a></th><td>判别器为运动特征打分，风格奖励混入任务奖励。</td><td>仍可使用 PPO。此时打分影响优势，更新 Actor 不用对脚底接触求导。</td></tr>
 <tr><th>玄盾 SuperMimic</th><td>在预测的状态上计算参考跟踪奖励、代价和终止概率。</td><td>将多步回报通过可微动力学反向传播到动作，再传给策略。</td></tr></tbody></table>
 <p>这里的 PPO 是一种更新策略的算法，AMP 提供一种从示范学习奖励的办法。<a href="https://arxiv.org/abs/2610.28480v3">SuperMimic</a> 通过可微动力学模型预测动作引起的状态变化。<b>玄盾训练库直接训练跟踪策略和世界模型，不需要先跑 PPO 或训练 AMP 判别器。</b></p></details>
 <p>以开源库的前行动作 L01 为例。<a href="#sm-actor">第 5 课的练习</a>把身体和目标拼成 813 列，一起送进网络。玄盾把未来目标先压到 32 列，身体观测仍保留 103 列。保持躯干位姿和参考窗口不变，只改左膝角度，目标编码保持不变，解码器仍能根据身体读数调整输出。<b>编码器和解码器合起来才是这里的 Actor。</b></p>
 <h3>输入归一化的作用</h3>
 <p>比如，一个角度用弧度写成 0.62，另一列速度可能是 6。直接送进加权和，初始权重相近时，较大的那一列更容易主导输出。减去均值把常见取值移到零附近，再除以波动尺度，让网络更容易比较各列的变化。</p>
 <p><a href="#sm-3">第 3 课</a>的观测向量在索引 13 处记录左膝角，示例值为 0.712559 rad。不同输入的数值范围可能相差很大。归一化时，每一列都减去训练时的均值，再按这一列的标准差缩放。</p>
 <p>示例权重记录的均值约为 0.906826，标准差约为 0.580319。计算时给分母加 0.01，减小标准差过小时的放大效应。</p>
 <p><span data-tex="\frac{0.712559-0.906826}{0.580319+0.01}\approx -0.32909"></span></p>
 <p>负号只表示低于训练均值。观测用 <code>obs_normalizer</code>，目标用 <code>goal_normalizers.motion</code>。一次只播放一个环境也要沿用训练统计。若用单个样本重算均值，每一列都会被减成零。</p>
 <h3>单个神经元的加权求和与激活</h3>
 <p>多层感知机（MLP）交替使用线性变换和非线性激活。以<a href="${src}models.py">目标编码器</a>的第一层为例，跟踪第 95 帧第一个数值的变化。</p>
 <p>先看两个输入。若 x = (2, −1)，权重 w = (0.3, 0.4)，偏置 b = 0.1，这个单元先算 0.3 × 2 + 0.4 × (−1) + 0.1 = 0.3。换一行权重就能从同一组输入里提取另一种组合。把每一行叠起来，就是矩阵 W。</p>
 <p><span data-tex="u_i=\sum_j W_{ij}x_j+b_i,\qquad u=Wx+b"></span></p>
 <p>如果后面传回的损失梯度是 ∂L/∂u = 0.5，每个权重收到的梯度就是 0.5 乘它对应的输入，分别为 1 和 −0.5。偏置收到 0.5。此时只是算出了斜率，优化器执行更新才会改写这些数。</p>
 <ol><li><b>Linear。</b>710 个输入乘上一个 [512, 710] 权重矩阵，再加 512 个偏置。第一行有 710 项乘积，求和再加该行偏置，得到第一个隐藏值。第 95 帧实测约 −3.14530。</li>
 <li><b>LayerNorm。</b>在这一条样本的 512 个输出上算均值和方差，减均值、除以带稳定项的标准差，再乘每个通道学习到的增益、加偏置。第一项变成 −0.90172。它用的是当前层内的统计，与输入端不同。</li>
 <li><b>GELU。</b>把 u 乘以一个介于 0 和 1 之间的数，即标准正态随机数不超过 u 的概率 <span data-tex="\Phi(u)"></span>。代入上一步的 −0.90172，乘数约为 0.184，第一项变成 −0.16556。若把所有非线性与归一化都去掉，多层线性变换可以合并成一次，表达能力会受限。</li></ol>
 <p>首个线性层有 512 个神经元，每个神经元有 710 个权重和 1 个偏置，共 364,032 个参数。LayerNorm 的 512 个增益和 512 个偏置另计。</p>
 <h3>目标编码与身体观测的拼接</h3>
 <p>在简化网络中，先固定目标，仅改变身体观测，再固定身体观测，仅改变目标。分别记录编码值和动作输出。切换到反向传播，沿连接逐层检查动作误差对各层权重的梯度。</p>
 <div class="visual-lab" data-shapes="3"></div>
 <p><a href="${config}">示例配置</a>只训练动作跟踪任务。编码器把未来动作压缩成 32 个数，再交给解码器与当前身体状态一起处理。</p>
 <ol><li>目标编码器依次为 710 → 512 → 256 → 128 → 32。末层线性输出再过 tanh 得到 z。第 95 帧第一项从 −0.548123 变为 −0.499112。</li>
 <li>把 z 放前面，拼入 103 维归一化观测，共 135 维。左膝的列索引从 13 变成 45（从 0 开始）。135 → 512 → 256 → 128 → 31 是解码器宽度。输出最后一层是线性层，末尾没有额外的 tanh。</li>
 <li>左膝对应第 4 个输出（索引 3），约 0.826497。回到<a href="#sm-2">第 2 课</a>换算成 0.649129 rad。使用 64 个并行环境时每行对应一个环境，输出形状为 [64, 31]，关节顺序不变。</li></ol>
 <details><summary>复算归一化数值和策略输出</summary>
 <p>在<a href="#sm-7">本地播放环境</a>中连续推进 95 个控制周期，保留模拟过程产生的状态和上一拍动作。直接填入参考姿势会改变这些输入。</p>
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
 <p>依次输出约 −0.32909、0.835929、0.826497。归一化结果偏离时，检查角度单位与统计量。若仅上一拍动作偏离，从前一帧开始回查。</p></details>
 <h3>非对称 Actor–Critic 的输入与标量估值</h3>
 <p>两次抬脚的关节角度可以一样，脚下却可能分别是橡胶垫和光滑瓷砖。即使策略给出同一个动作，后面几步摔倒的可能性也不同。仿真器能提供摩擦系数，真机往往没法直接测得。把这类额外信息交给训练时的 Critic，部署时只运行 Actor，这种安排叫非对称 Actor–Critic。</p>
 <p>假设某个状态的固定价值目标为 2.8，Critic 只给出 2.3。用单个样本的平方误差求导，损失是 0.25，输出上的梯度是 −1。若最后一层某个输入是 0.4，与它相连的权重梯度就是 −0.4。沿负梯度走一小步，权重增加，估值也会升高。批量训练还要把所有样本的贡献取平均。</p>
 <p><span data-tex="L_V=(V-y)^2,\qquad \frac{\partial L_V}{\partial w}=2(V-y)h"></span></p>
 <p>上式中 h 是进入最后一层的特征，y 是算好后固定的目标。<a href="sm-studio.html?from=4#flow/critic">价值目标的计算过程</a>。在 SuperMimic 中，Critic 还负责估计预测窗口结束后的回报。计算策略梯度时固定 Critic 的权重，单独拟合价值时再以估值误差更新这些权重。</p>
 <p><a href="${src}envs/world_model_env.py">想象环境</a>拼接 72 维状态、710 维目标和 35 维<a href="${src}sim_context.py">仿真上下文</a>。上下文有足底摩擦 1 维、基座质心偏移 3 维和 31 维关节编码器偏差（传感器读数的偏移，与前面的神经网络编码器无关）。Critic 的宽度为 817 → 256 → 128 → 1。末端只有一个数，表示当前状态的价值。CPU 播放只执行 Actor。</p>
 ${internals[0]}
 <h3>左膝动作扰动与策略更新</h3>
 <p>将左膝指令由 0.826497 增至 0.827497，对应的目标角增加约 0.000785 rad。实际关节角及支撑状态的变化还取决于足部接触、重力和多关节耦合。</p>
 <p><a href="sm-studio.html?from=4#flow">播放一次完整的训练过程</a>，区分仿真记录中的动作和策略重新计算的动作。</p>
 <p>PPO 根据采样轨迹估计动作的优势。优势为正时，未触发裁剪的策略目标倾向于提高该动作在相同观测下的概率密度。此过程无需对仿真器求导。<a href="#sm-ppo">回看一次 PPO 更新</a></p>
 <details><summary>复算正、负优势的裁剪结果</summary>
 <p>令 ρ 为新旧策略对这次动作的密度比。假设完整回报为 2.98，旧估值为 0.98，直接相减得到优势 A = 2。取 0.2 的裁剪范围。</p>
 <p><span data-tex="L=\min(\rho A,\mathrm{clip}(\rho,0.8,1.2)A)"></span></p>
 ${slider('调节新旧策略概率比 ρ',.4,1.6,1.4,.05,'ppo')}
 <p>当 ρ = 1.4 且 A = 2，未裁剪得 2.8，裁剪后取 2.4。若 A = −2，取更小的 −2.8。将 ρ 调至 0.6，比较两条目标曲线的斜率。这里限制的是优化目标的收益，仍可能出现超出区间的概率比。</p>
 </details>
 <h3>损失对左膝动作的导数</h3>
 <p>前述编码器算例假定损失对左膝指令的导数为 −0.2。按一阶近似，若仅将该指令增大 0.01，损失将降低约 0.002。SuperMimic 利用可微动力学模型计算这一导数。</p>
 <p>单次仿真记录只包含已执行动作的结果，不能直接给出动作扰动对损失的影响。SuperMimic 先用仿真记录训练动力学网络，再对网络预测的状态转移求导。</p>
 <p>再让策略在模型里连续走 16 步。每一步都根据预测姿态打分，最后由 Critic 估计后续收益。<a href="${src}learners/policy_learner.py#L105-L125">训练代码</a>把这段收益取负，连同辅助项一起求平均。反传时，第一拍的左膝指令既会收到当前评分传来的梯度，也会收到它通过后续姿态影响整段收益的梯度。</p>
 <p><a href="#sm-5">第 9 课</a>用左膝角度预测误差训练动力学网络。<a href="#sm-6">第 10 课</a>把动力学参数固定下来，再沿着预测过程求出策略的梯度。</p>
 <p>在<a href="compare.html?fault=swap&amp;frame=7">关节错位实验</a>里交换两列。矩阵形状不变，计算依然能完成，但控制信号可能传到错误的关节。可沿教学机器人的左膝信号核对观测索引 13、解码器输入索引 45 和输出索引 3。</p>`,
 question:'PPO 和 SuperMimic 均可使用 Critic。选择符合 SuperMimic 策略梯度计算过程的描述。',
 options:['给每个关节拟合独立价值','沿可微动力学反传想象回报','裁剪新旧策略概率比'],correct:1,why:'SuperMimic 沿模型预测的多步状态转移求导。Critic 负责补上展开窗口以后的回报。'
},
{
 title:'世界模型的输入输出',summary:'世界模型根据当前状态和动作预测下一时刻的运动。以左膝角预测偏大 0.01 rad 为例，沿积分公式反向求导，计算一次权重更新。',
 html:String.raw`
 <h3>左膝运动方向与单步预测误差</h3>
 <p>给定相同的身体状态、仿真条件和控制指令，分别由刚体仿真器和世界模型推进一个控制周期。<b>模型的监督信号来自仿真记录。</b>即使机器人在仿真中失去平衡，只要预测状态接近仿真结果，模型损失仍可很小。</p>
 <p><a href="#sm-2">第 2 课</a>中，左膝角速度为正、控制力矩为负，20 ms 后膝角仍在增大。世界模型要结合全身状态、接触条件与控制指令，预测这种变化。</p>
 <p>先假定速度不变，把第 95 帧的角速度乘以 0.02 s，再加到当前角度，得到约 0.717952 rad。实际第 96 帧为 0.716026 rad。匀速预测偏大约 0.00193 rad，因为这一拍中左膝正在减速。</p>
 <p><a href="${src}runners/supermimic_runner.py">采样程序</a>把最近一批记录存起来，随后可以反复抽取。这块存储叫经验池。每行记录仿真推进前的身体状态、动作、上一拍动作、目标帧号、仿真上下文和回合边界。下一行若仍在同一回合，就能用它核对预测结果。</p>
 <h3>区分身体状态和运动参考</h3>
 <div class="visual-lab" data-shapes="4"></div>
 <p><a href="${src}models.py">Dynamics.forward</a> 先把 31 维原始动作换成目标角，再把目标角和 72 维状态分别归一化，最后拼入 35 维仿真上下文。网络依次为 138 → 512 → 512 → 256 → 37。</p>
 <ol><li><a href="#sm-3">第 3 课</a>的 710 维目标用于策略选动作。只要已经知道发出的目标角，动力学模型就能学习执行它的后果。它也可以学习执行错误指令后摔倒的后果。</li>
 <li>如果两次试验只改足底摩擦，身体和目标角可能完全相同，下一时刻的滑移却不同。把摩擦、质心偏移和编码器偏差作为条件，能让模型区分这些试验。</li>
 <li>输出的前 3 项是基座系线速度增量，接着 3 项是角速度增量，余下 31 项是关节角速度增量。左膝对应索引 6 + 3 = 9。关节角速度增量的单位是 rad/s，已包含一个控制周期的变化量。若再乘一次 0.02，速度变化就会缩小 50 倍。</li></ol>
 <h3>半隐式积分中系数 9/16 的推导</h3>
 <p>记当前关节速度为 v，一个周期的速度增量为 Δv。周期末速度为 <span data-tex="v'=v+\Delta v"></span>。半隐式积分在每个子步先更新速度，再用更新后的速度计算位置。</p>
 <ol><li>用均匀加速度做近似。先更新速度，第 i 个子步末是 <span data-tex="v_i=v+i\Delta v/8"></span>，i 从 1 到 8。</li>
 <li>每个子步用刚更新的速度推进位置，时间间隔为 0.02/8 秒。速度 v 的贡献出现 8 次，增量的系数则从 1/8 一直加到 8/8。</li>
 <li>因为 1 + 2 + … + 8 = 36，平均系数为 36/64 = 9/16。于是得到</li></ol>
 <p><span data-tex="q'=q+0.02(v+9\Delta v/16)"></span></p>
 <p>把 8 改成 n，一般形式是 <span data-tex="(n+1)/(2n)"></span>。当 n 很大时才趋近 1/2。<a href="${src}representations.py">积分程序</a>还单独记录基座的位置和四元数。它用基座速度更新位姿，再把速度和重力方向转到新的基座系。</p>
 <h3>比较不同积分近似的误差</h3>
 <p>使用第 95、96 帧记录的真实速度，暂时去掉网络预测误差，单独比较不同积分近似。</p>
 <pre data-lang="Python"><code>q0, q1 = 0.712558855, 0.716025583
v0, v1 = 0.269670751, 0.141906192
for c in [0, 0.5, 9/16, 1]:
    pred = q0 + 0.02*(v0 + c*(v1-v0))
    print(c, round(pred, 6), round(pred-q1, 6))</code></pre>
 <p>9/16 这一项得到 0.716515 rad，误差约 +0.000489 rad。即使知道准确的终点速度，接触和力矩也可能让中间的加速度变化，积分近似仍有残差。这个数不能写成世界模型的预测误差。</p>
 <details><summary>末速度偏高 0.1 rad/s 对角度的影响</summary>
 <p>把上面程序的 v1 改成 0.241906192。初始角度、初始速度和实测终点保持不变。式子中只有 Δv 增加 0.1，于是预测角度增加 0.02 × 9/16 × 0.1 = 0.001125 rad。9/16 那一行现在应显示约 0.717640 rad，误差约 +0.001614 rad。</p>
 <p>用新误差减去原先的 +0.000489 rad，恰好得到速度偏差带来的那一部分。只比较一次预测和实测，会把积分近似和速度预测的影响混在一起。连续滚动时误差还会改变下一步的输入，不能每一步都直接加 0.001125。</p></details>
 <p>换成 L01 的参考数组复算。第 95 帧角度为 0.651812，速度从 0.436963 变到 0.339630 rad/s。代入得 0.659456 rad，与文件的 0.659581 rad 相差约 0.000125 rad。参考轨迹与策略仿真是两组不同的序列，不能混用初值和终值。</p>
 <h3>把一次预测延伸到七步</h3>
 <p><code>wm.horizon = 8</code>。<a href="${src}replay_buffer.py">经验池</a>从同一个环境的同一回合抽连续 8 行。假设抽到了第 95 到 102 帧。初态取 95，用日志中第 95 个动作预测第 96 帧。保留预测状态，配上日志中第 96 个动作，继续预测 97。最后对齐 102，合计 7 次转移，覆盖 0.14 秒。第 102 个动作没有对应的下一行可打分。</p>
 <p>如果第 98 帧结束了这个回合，下一行可能重置到另一种姿态。这个窗口必须丢弃。日志一旦出现 <code>no valid sequences</code>，检查回合是否反复在 8 行以内结束、初始姿态和终止条件是否正常。</p>
 <p><a href="${src}learners/wm_learner.py">模型损失</a>把各组均方误差除以各自名义误差的平方，再按通道数加权。关节位置组尺度为 0.10 rad。这里假设误差逐拍累积，每走一步就在上一步的偏差上再加 0.01 rad。第 1 步偏 0.01，第 2 步偏 0.02。拖动滑块算第 j 步这一项。</p>
 ${slider('连续预测步数 j',1,7,7,1,'wm')}
 <p>第 7 步的 0.49 只对应一个通道、一个时刻。<code>Loss/state</code> 还包含其他时刻、关节速度和根位姿。拿总损失开方直接解释成角度会混淆单位。</p>
 ${internals[1]}
 <h3>定位从触地开始的漂移</h3>
 <ol><li>从未参与拟合的仿真日志中选一段跨过换脚的窗口。固定动作和上下文，每一步都从记录里的真实状态开始，只预测下一步。</li>
 <li>对同一窗口只在第一行初始化，后面都接预测状态。仍用记录动作。把两次试验的左膝误差、根高度误差和误差开始变大的帧号并排记录。</li>
 <li>若第一轮也在触地时跳变，优先检查接触样本、摩擦与时间对齐。若第一轮误差很小、第二轮误差持续增大，检查速度偏置和姿态积分。若两轮误差都很小，仅在闭环控制下性能下降，则按下一课的方法分析策略与动力学模型之间的反馈。</li></ol>
 <p><a href="read.html?course=world-model#lab">模型偏差实验</a>可以继续比较单步与连续预测。记录结果时，注明输入速度来自实测记录还是上一步预测。</p>`,
 question:'从同一回合抽取连续 8 行数据训练世界模型。计算可用于监督的相邻状态转移次数。',
 options:['7 次','8 次','16 次'],correct:0,why:'首行提供初态，后面 7 行提供对照。第 8 行的动作缺少下一行状态，训练时不展开。'
},
{
 title:'想象轨迹与 BPTT',summary:'固定世界模型参数，比较常规训练的 16 步和翻腾专项的 32 步推演。沿时间倒序计算各拍奖励与末端估值对早期动作的梯度。',
 html:String.raw`
 <h3>预测状态下的闭环动作选择</h3>
 <p>利用训练得到的模型代替刚体仿真器推演未来状态，称为“想象”。每一拍调用同一组策略参数和动力学参数。将损失沿这些计算依赖按时间倒序求导，称为随时间反向传播（BPTT）。</p>
 <p>在<a href="#sm-5">第 9 课</a>中，每一步都使用日志里的动作。训练策略时，先从经验池取出初始状态和仿真上下文。Actor 选择动作，世界模型预测下一状态，Actor 再根据预测结果调整下一步落点。这样得到的状态序列称为想象轨迹。</p>
 <p>常规训练取 <code>policy.horizon = 16</code>，每步 20 ms，共想象 0.32 秒。对照<a href="#sm-5">第 9 课</a>，那里 8 行数据只能监督 7 次转移。这里的 16 指循环实际执行的次数。</p>
 <p><a href="${src}scripts/train_b93.py#L237-L246">翻腾专项</a>把推演窗口延长到 32 步，即 0.64 秒。F07 末跳腾空约 28 步，16 步的窗口若从离地开始，梯度就无法直接经过这次落地。32 步能覆盖这段飞行，但还需要把起点采在合适的时刻。</p>
 <p>在<a href="${src}learners/policy_learner.py">策略更新循环</a>中，<code>wm_env.step</code> 在内部推进预测状态，返回下一拍的观测、奖励和终止概率。第一步动作改变下一步观测，影响会沿着后续决策一直传递到窗口末尾。</p>
 <h3>用终止概率调整后续奖励</h3>
 <p>如果直接把预测的所有奖励相加，模型可能在已经失衡的姿态上继续得分。这里把失衡的程度换成 0 到 1 之间的终止概率。公式中的 σ 是把实数压进这个区间的 S 形函数 Sigmoid。高度差和倾斜差各除以对应阈值，取较大者 u，再算 <span data-tex="\hat d=\sigma((u-1)/0.05)"></span>。恰好到阈值时概率是 0.5，超过阈值越多越接近 1。</p>
 <p>令存活权重 <span data-tex="c_0=1"></span>，每一步结束后更新 <span data-tex="c_{t+1}=c_t(1-\hat d_{t+1})"></span>。若最初两步的终止概率分别为 0.1 和 0.2，第三次奖励之前只剩 0.9 × 0.8 = 0.72。再乘折扣 0.99²，第三次奖励对总和的系数约为 0.706。</p>
 <p><span data-tex="\hat J=\sum_{t=0}^{H-1}\gamma^t c_t\hat r_{t+1}+\gamma^Hc_HV_H"></span></p>
 <p>如果恢复站立发生在窗口外，末端 Critic 的估计 <span data-tex="V_H"></span> 仍能给当前动作反馈。式中的 V_H 已经取过上限。这个上限是单步奖励上界除以 (1 − γ)。由等比级数可知，假设未来每一步都拿到相同的最高奖励，即使一直存活也超不过这个和。</p>
 <h3>手算两步反向传播</h3>
 <p>为了看清每一步的导数，把身体误差缩成一个数 x，初值 1。动作是 <span data-tex="a=-kx"></span>，动力学为 <span data-tex="x'=x+0.5a"></span>。本例只最小化末端平方误差。两个时刻共享同一个反馈系数 k。</p>
 <ol><li>设 b = 1 − 0.5k。第一步得到 x₁ = b，第二步得到 x₂ = bx₁ = b²。</li>
 <li>对第二步用乘积法则。<span data-tex="dx_2/dk=(-0.5)x_1+b(-0.5)"></span>。前项来自第二次决策，后项来自第一次动作改变了第二次的输入。两项相加得到 −b。</li>
 <li>损失为 <span data-tex="L=\tfrac12 x_2^2"></span>。由链式法则，<span data-tex="dL/dk=x_2(-b)=-b^3"></span>。取 k = 0.4，得到 x₁ = 0.8、x₂ = 0.64、损失 0.2048、梯度 −0.512。</li></ol>
 <p>先用最简单的梯度下降来核对方向。学习率取 0.1，更新后 k = 0.4 − 0.1 × (−0.512) = 0.4512。稍后换成训练库里的裁剪和 Adam，步幅会不同。用有限差分复核时，分别令 k 增加和减少 0.0001，用两次损失之差除以 0.0002。滑块同时显示解析梯度和数值估计。</p>
 ${slider('反馈系数 k',0,2,.4,.05,'bptt')}
 <details><summary>截断第一步后，梯度减半</summary>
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
 <h3>预测窗口末端的价值估计与 Critic 训练</h3>
 <p>策略更新后，用刚才想象时留下的奖励、终止概率和状态来训练 Critic。先预测各时刻的价值，再倒序计算时间差分误差与广义优势估计（GAE）。这里 γ = 0.99、λ = 0.95，窗口末端的优势置零。</p>
 <p><span data-tex="\delta_t=r_{t+1}+\gamma(1-d_{t+1})V_{t+1}-V_t"></span></p>
 <p><span data-tex="A_t=\delta_t+\gamma\lambda(1-d_{t+1})A_{t+1}"></span></p>
 <ol><li>两步示例的奖励为 1 和 2。当前估值 V₀ = 2、V₁ = 1.5。第一步继续，第二步结束。末步 <span data-tex="A_1=\delta_1=2-1.5=0.5"></span>。</li>
 <li>前一步的误差为 1 + 0.99 × 1.5 − 2 = 0.485。还有下一步的影响，所以 A₀ = 0.485 + 0.99 × 0.95 × 0.5 = 0.95525。</li>
 <li>把 V 和 A 相加，得到两个监督目标 2.95525 和 2。先应用上限，再把目标固定。打乱样本，分为 4 个小批次，连续训练 5 轮，最小化估值与目标之间的均方误差。</li></ol>
 <p>这里的 GAE 用于构造价值目标。Actor 的更新沿预测轨迹反传，无需计算 PPO 的新旧概率比。</p>
 ${internals[2]}
 <h3>梯度范数与闭环性能的诊断</h3>
 <p>日志里的 <a href="${src}learners/learner_utils.py#L39-L58"><code>Policy/grad_norm</code></a> 是裁剪前的整体梯度长度。因此，日志值为 5 与裁剪上限为 1 可以同时成立。单个权重的实际变化量需要通过两份存档逐项比较。</p>
 <p>若梯度长期接近零，先检查终止概率对后半段奖励权重的影响，再查预测状态是否被意外分离。若想象回报在升、实际回放却更容易摔，找出第一次预测偏差明显的触地时刻，先用同一组记录动作复查模型，再换回策略闭环。</p>
 <p>将 k 分别设为 0.4 和 1，核对两种算法算出的梯度。再截断第一步的导数，比较前向损失和反向梯度各自的变化。<a href="read.html?paper=2610.28480#simulation">对照论文实验</a></p>`,
 question:'更新 Actor 时，选择能保留动作梯度的世界模型设置。',
 options:['把预测状态全部 detach','将模型计算放入 no_grad','冻结模型参数，保留输入梯度'],correct:2,why:'策略产生动作，动作影响未来状态和回报。这条计算路径需要保留，即使当前步骤不更新世界模型参数。'
},
{
 title:'训练与选权重',summary:'续训 32 步，分别核对动力学、策略和价值网络的参数变化。用同一组动作复测训练前后的策略，按任务标准选择权重。',
 html:String.raw`
 <h3>克隆仓库，准备播放环境</h3>
 <p>从 <a href="${repo}">SuperMimic 仓库</a>获取教学机器人、${clips.length} 段参考动作和<a href="${tree}checkpoints/latest/">配套权重</a>。先做 CPU 回放，有 NVIDIA 显卡再进行训练。已有代码的读者先在项目根目录用 <code>git rev-parse HEAD</code> 核对版本。下面的克隆命令适用于新目录。</p>
 <pre data-lang="PowerShell / Bash"><code>git clone https://github.com/luckyeven/supermimic.git
cd supermimic
git switch --detach ${revision}</code></pre>
 <p>上面的命令把新克隆的仓库固定在本课的代码版本。网页默认回放和课程算例使用同一份随附权重。把它保留为基线，再用同样的动作复测训练后的策略。</p>
 <p><b>Windows</b> 安装 Git 和 Python 3.10，打开 PowerShell。下面的环境专供 Play 使用，只需安装一次。</p>
 <pre data-lang="PowerShell"><code>py -3.10 -m venv .venv-play
.\.venv-play\Scripts\python.exe -m pip install -r requirements-play.txt</code></pre>
 <details><summary>Ubuntu 上用 CPU 复测</summary><p>在 Ubuntu 内安装 Git 和 uv，在仓库根目录运行以下命令。图形播放器使用 Windows 字体，Linux 可用页首的 Ubuntu 命令和第 7 节的无窗口复测。</p>
 <pre data-lang="Bash"><code>uv venv --python 3.10 .venv-play
uv pip install --python .venv-play/bin/python -r requirements-play.txt</code></pre>
 <p>如果在 Windows 播放、WSL 训练，只需在 Windows 安装播放环境。两个系统共用同一份仓库时，不要重复创建同名环境。</p></details>
 <h3>先用 Play 记下基线</h3>
 <p>Play 每帧根据机器人状态和参考目标算出控制指令，再由 MuJoCo 推进仿真。先固定用仓库自带的权重，避免把以前的本地存档当成起点。</p>
 <pre data-lang="PowerShell · 循环播放后空翻"><code>.\B93-play.cmd checkpoints/latest --motion F04 --loop</code></pre>
 <p><code>--motion</code> 后面填动作编号。将 <code>F04</code> 换成 <code>rise-front</code>、<code>rise-right</code>、<code>rise-left</code> 或 <code>show-spin</code>，分别复测三种起身和助跑回旋踢。空格暂停，句点键单步，R 重播，L 循环。检查手离地时双脚的支撑状态和踢腿落地后的平衡恢复情况。记下窗口里的步数和第一次失稳的时间。</p>
 <pre data-lang="PowerShell · 全部动作"><code>.\B93-play.cmd checkpoints/latest</code></pre>
 <p>用左右键切换动作，补测行走 <code>L01</code>。只想先了解跟踪误差，可以打开<a href="replay.html?clip=L01&amp;mode=lab">网页动作跟踪实验</a>。下面的训练与选权重都在本机完成。</p>
 <details><summary>窗口没打开时，在终端查看报错</summary>
 <pre data-lang="PowerShell"><code>.\.venv-play\Scripts\python.exe scripts/b93_play.py checkpoints/latest --motion F04 --loop</code></pre>
 <p>如果提示来源校验失败，检查动作、模型、控制参数和存档是否配套。<a href="${play}">加载器</a>会核对来源与关节顺序，保留这些校验。</p></details>
 <h3>准备 Ubuntu 训练环境</h3>
 <p>训练用 Python 3.13、uv 和支持 CUDA 的 NVIDIA 显卡。原生 Ubuntu 在仓库根目录操作。Windows 用户在刚才的 PowerShell 里进入名为 Ubuntu 的 WSL 发行版，确认目录下能看到 <code>pyproject.toml</code> 和 <code>scripts/</code>。</p>
 <pre data-lang="PowerShell · 进入 WSL"><code>wsl.exe -d Ubuntu</code></pre>
 <p>以下命令在 Ubuntu 里运行。uv 按锁文件安装到 <code>.venv</code>。最后一行应打印显卡名称。如果 CUDA 不可用，先检查系统驱动和 WSL 能否识别显卡。</p>
 <pre data-lang="Bash"><code>uv sync --locked --no-dev
.venv/bin/python -c "import torch; assert torch.cuda.is_available(); print(torch.cuda.get_device_name(0))"</code></pre>
 <p>可以留在 Ubuntu 运行 Bash 命令，或输入 <code>exit</code> 回到 PowerShell，用<a href="${blob}B93.ps1">启动脚本</a>调用 WSL。下文两种终端的训练命令任选一组，同一仓库一次只开一个训练进程。</p>
 <h3>续训 32 步，检查第一次更新</h3>
 <p>第一次练习用 <b>resume</b>。没有本地训练记录时，它读取仓库权重。已有存档时，先看第 6 节确认起点。脚本会恢复网络、优化器和累计步数，再从头填充经验池和初始化采样器。因此这里的 Adam 已有过去的梯度记录，不能照搬第 9 课的首步简式。</p>
 <pre data-lang="Bash · 续训"><code>bash scripts/b93.sh resume --iterations 32 --envs 256</code></pre>
 <pre data-lang="PowerShell · 续训"><code>.\B93.ps1 resume -Iterations 32 -Envs 256</code></pre>
 <p><code>iterations</code> 是这次追加的控制步数，<code>envs</code> 是并行环境数。每步每个环境采一条转移。控制频率为 50 Hz，32 步只覆盖每个环境的 0.64 秒，适合查流程。显存不足时，先把环境数降到 128 或 64。</p>
 ${slider('32 步试跑的并行环境数',64,2048,256,64,'samples')}
 <details><summary>从零训练用 start，单独保留实验目录</summary>
 <p>研究随机初始化的学习过程时，在另一份干净的仓库运行下面一条命令。<b>start</b> 首次保存后，默认续训入口也会切换到这次实验。32 步用于核对启动和采样，训练出稳定步态需要更长时间。</p>
 <pre data-lang="Bash · 从头训练"><code>bash scripts/b93.sh start --iterations 32 --envs 256</code></pre>
 <pre data-lang="PowerShell · 从头训练"><code>.\B93.ps1 start -Iterations 32 -Envs 256</code></pre></details>
 <h3>看进度，确认权重写入</h3>
 <p><a href="${blob}scripts/b93.sh">训练脚本</a>会把输出写进本次运行目录。另开一个终端，进入同一仓库查看状态。</p>
 <pre data-lang="PowerShell"><code>.\B93.ps1 status</code></pre>
 <pre data-lang="Bash"><code>run="logs/$(cat logs/B93-current.txt)"
tail -n 20 "$run/train.log"
cat "$run/status.json"</code></pre>
 <ul><li><b>采到数据</b>　<code>samples_this_run</code> 只计本轮。完整试跑应得到 256 × 32 = 8192 条转移。<code>per_clip</code> 记录各动作的样本数。</li>
 <li><b>发生更新</b>　<code>step</code> 和 <code>updates</code> 都含续训前的计数。计算相对起点的更新次数增量，并检查 <code>weight_max_delta</code> 里的策略参数变化。<a href="${src}runners/local_session.py#L164-L197">训练脚本</a>对每张网只看遇到的第一块二维参数，记录它相对本轮起点的最大绝对变化。这里的零只说明这一块没变，不能推出整张网都没变。</li>
 <li><b>存档可读</b>　确认 <code>state</code> 为 <code>finished</code> 或 <code>stopped</code>，退出码为 0。再重开 Play 核对保存步数。如果没有产生更新，查看日志和采样分布，适当延长试跑。</li></ul>
 <p>从随库权重开始，在<a href="${config}">配置文件</a>中记下 <code>step</code> 和 <code>updates</code>。完整追加 32 步后，前者应比起点多 32。后者若增加了 1，就对应<a href="#sm-6">上一课</a>里 2 批动力学、1 批策略和 20 批价值更新。先等运行结束，再读存档复查。</p>
 <details><summary>用 PyTorch 对比两份存档，找出改动最大的权重</summary>
 <p>在 Ubuntu 的仓库根目录执行。下面比较随库权重和最近一次成功保存的权重。若本轮从别的目录续训，把 <code>before</code> 改成那份起点文件。如果本轮没有保存成功，最近存档可能仍指向旧目录，先核对打印的目录和步数。</p>
 <pre data-lang="Bash · 比较更新前后"><code>.venv/bin/python - &lt;&lt;'PY'
from pathlib import Path
import torch

before = Path('checkpoints/latest/latest.pt')
logs = Path('logs')
after = logs / (logs / 'B93-checkpoint.txt').read_text().strip() / 'latest.pt'

def read(path):
    ckpt = torch.load(path, map_location='cpu', weights_only=True)
    print(path, ckpt['step'], ckpt['updates'])
    return {'Actor': ckpt['actor'], 'Critic': ckpt['critic'],
            'Dynamics': ckpt['world_model']['dynamics']}

old, new = read(before), read(after)
for name, net in old.items():
    other = new[name]
    keys = [k for k in net if k.endswith(('.weight', '.bias'))]
    assert keys and net.keys() == other.keys(), name
    deltas = {}
    for k in keys:
        assert net[k].shape == other[k].shape, k
        diff = (other[k] - net[k]).abs()
        assert torch.isfinite(diff).all(), k
        deltas[k] = diff.max().item()
    key = max(deltas, key=deltas.get)
    print(name, key, deltas[key], 'changed tensors',
          sum(v &gt; 0 for v in deltas.values()), '/', len(keys))
PY</code></pre>
 <p>每行依次给出网络名、改动最大的张量名、其中最大的绝对差，以及发生变化的张量个数。程序只比较名字以 <code>.weight</code> 或 <code>.bias</code> 结尾的参数，略过观测统计和优化器状态。把 <code>after</code> 暂时设为 <code>before</code>，三行都应为零。换回新存档后，若只有部分层变化，核对任务启用状态及对应的样本数量，再查优化器的参数分组。</p>
 <p>存档差异只能证明参数发生了变化。评估控制性能还需按第 7 节的流程复测两份策略。</p></details>
 <details><summary>核对起身动作的采样与更新记录</summary>
 <p>在 Ubuntu 终端对照本次任务与最近存档，再读正面起身的计数。等首次状态写出后运行。</p>
 <pre data-lang="Bash"><code>.venv/bin/python - &lt;&lt;'PY'
import json
from pathlib import Path
logs = Path('logs')
run = (logs / 'B93-current.txt').read_text().strip()
saved = logs / 'B93-checkpoint.txt'
print('current:', run)
print('saved:', saved.read_text().strip() if saved.exists() else '-')
s = json.loads((logs / run / 'status.json').read_text())
print(s['step'], s['updates'], s['samples_this_run'], s['weight_max_delta'])
for k in ('per_clip', 'wm_frames', 'policy_starts'):
    print(k, s[k]['rise-front'])
PY</code></pre>
 <p><code>per_clip</code> 是环境实际采到的数量。<code>wm_frames</code> 统计世界模型使用的帧，<code>policy_starts</code> 统计策略训练用的起点，后两项包含重复抽样。已采到正面起身但策略起点一直为零时，先检查经验池预热和<a href="${src}runners/rise_practice.py">起身采样安排</a>。</p></details>
 <details><summary>训练画面、TensorBoard 与安全停止</summary>
 <p>在较长的 PowerShell 训练命令末尾加 <code>-Gui</code> 可查看采样。关闭画面后可用下面的命令重开。</p>
 <pre data-lang="PowerShell · 重开训练画面"><code>.\B93.ps1 view</code></pre>
 <p>想看曲线，可在另一窗口启动 TensorBoard，用终端给出的网址访问。</p>
 <pre data-lang="PowerShell"><code>.\.venv-play\Scripts\python.exe scripts/b93_tensorboard.py</code></pre>
 <p>需要提前停止时，按所在终端选择一种方式。等待进程退出和存档写完再续训。</p>
 <pre data-lang="PowerShell · 仅在需要停止时运行"><code>.\B93.ps1 stop</code></pre>
 <pre data-lang="Bash · 仅在需要停止时运行"><code>run="logs/$(cat logs/B93-current.txt)"
test -f "$run/train.log" &amp;&amp; touch "$run/STOP"</code></pre></details>
 <h3>分段保存，指定目录回放</h3>
 <p><b>每次启动有独立目录，同一次运行会覆盖自己的 latest.pt。</b>按<a href="${src}runners/local_session.py">保存逻辑</a>，本轮有更新后，会在本轮第 32 步、每 1000 步、正常结束或响应停止时保存。程序不会按动作表现自动选出最佳权重。</p>
 <p>在页首选「续训」，把步数改为 2000。跑完一段，记下目录和步数，再接着训练下一段。保留两次运行的完整目录，便能随时比较。每次重新启动都会重新采集经验，和不中断长训的学习过程有差异。</p>
 <pre data-lang="PowerShell · 查最近保存的目录并回放"><code>$run = Get-Content .\logs\B93-checkpoint.txt -Raw
$folder = Join-Path .\logs $run.Trim()
Write-Output $folder
.\B93-play.cmd "$folder" --motion F04 --loop</code></pre>
 <p>要比较两段，在第一段结束后执行上面的命令并保留这个窗口。第二段完成后，另开一个 Play 窗口。旧窗口锁定第一段，新窗口读最近存档。用同一按键切换到相同动作，按 R 从头看。</p>
 <pre data-lang="PowerShell · 最近存档"><code>.\B93-play.cmd --motion F04 --loop</code></pre>
 <ul><li><code>current</code> 指向最近启动的任务，<code>checkpoint</code> 指向最近成功存档的任务。新训练刚启动时，两者可能不同。</li>
 <li>指定 Play 时传入含 <code>latest.pt</code> 和 <a href="${config}">config.json</a> 的<b>目录</b>。保留对应的起身课程状态。默认 Play 找不到完整的本地目录时会回到仓库权重，先看窗口步数。</li>
 <li>F5 重载同一来源中兼容且步数不低于当前的权重。回看较早存档要指定原目录重开。选择 Play 目录不会改变下次 <code>resume</code> 的起点。本地存档记录指向残缺目录时，续训会报错，应先恢复配套文件。</li></ul>
 <h3>用同一组动作复测两份权重</h3>
 <p>下面的命令调用 <a href="${play}">Play 的 CPU 仿真器</a>。它从每段动作的同一个参考初态出发，运行到末帧，打印目录、累计步数、权重摘要和五项结果。首次运行只有仓库权重时，只输出一组。</p>
 <details><summary>PowerShell · 复制整段运行</summary>
 <pre data-lang="PowerShell"><code>@'
${policyCheck}
'@ | .\.venv-play\Scripts\python.exe -</code></pre></details>
 <details><summary>Ubuntu · 复制整段运行</summary>
 <pre data-lang="Bash"><code>.venv-play/bin/python - &lt;&lt;'PY'
${policyCheck}
PY</code></pre></details>
 <p>默认比较仓库权重与最近存档。比较两个训练目录时，把 <code>runs</code> 那行的两个元素分别改成 <code>Path('logs/目录名')</code>，填入各自记录的实际路径。两次测试使用相同的模型、动作、增益和控制周期。</p>
 <p><b>随仓库权重的 CPU 实测</b>　根部列为三维位置的均方根误差，关节列为 31 个关节在全段的角度均方根误差。末列记录首次触发播放器高度或倾斜警报的时刻。不同仿真环境的数值可能略有变化。</p>
 <table class="run-results"><thead><tr><th>动作</th><th>根部<br>cm</th><th>关节<br>°</th><th>首警<br>s</th></tr></thead><tbody>
 <tr><th scope="row">L01</th><td>2.52</td><td>2.26</td><td>—</td></tr>
 <tr><th scope="row">rise-front</th><td>5.66</td><td>4.71</td><td>—</td></tr>
 <tr><th scope="row">rise-right</th><td>7.32</td><td>8.28</td><td>—</td></tr>
 <tr><th scope="row">rise-left</th><td>7.46</td><td>9.81</td><td>—</td></tr>
 <tr><th scope="row">show-spin</th><td>50.02</td><td>11.72</td><td>—</td></tr>
 </tbody></table>
 <details><summary>检查 CPU 计算环境对结果的影响</summary>
 <p>在同一台电脑上，用 PyTorch 2.5.1、MuJoCo 3.3.3 和 NumPy 1.26.4 分别按默认设置和 <code>MKL_CBWR=COMPATIBLE</code> 运行上面的例子。两次测得 L01 根位置误差均约 2.515156 cm，回旋踢为 50.015049 cm 和 50.015009 cm。两次都没有触发高度或倾斜预警。</p>
 <p>显示到厘米的小数点后两位时，两组结果看起来一样。比较精细差别时，保留更多小数，记录计算环境、模型和初态。不同硬件上，数值误差可能改变接触时序。</p></details>
 <p>五段动作都没报警，回旋踢的根位置误差却达 50.02 cm。回到<a href="replay.html?clip=show-spin">回旋踢对比</a>，检查助跑和落地时两条轨迹的水平距离。上表只检查高度差是否超过 0.25 m 或躯干竖直投影差是否超过 0.8。<a href="${blob}scripts/b93_play.py">Play 窗口</a>另显示单帧关节平均绝对误差，和上表的全段均方根误差口径不同。</p>
 <h3>单独检查翻腾和落地</h3>
 <p>用 <code>F04</code> 检查后空翻，再用 <code>F07</code> 检查三连前空翻接转体。后者要分清连续翻转、末跳离地和首次触地三个阶段。从头完整播放，观察落地前是否已经转满一周。</p>
 <pre data-lang="PowerShell"><code>.\B93-play.cmd checkpoints/latest --motion F07 --loop</code></pre>
 <p><a href="motions.html?clip=F07">回看末跳</a>。随附权重在第 ${flip.stop} 帧（${(flip.stop/50).toFixed(2)} s）触发转体预警。双脚离地至首次触地，骨盆绕竖直轴的净转角只有 ${flip.turn.air_yaw_deg.toFixed(2)}°。前三次向前翻转绕的是另一条轴，不能计入末跳的 360°。<a href="${blob}scripts/b93_turn.py">转体判定</a>按每个物理子步检查触地与方向变化，脚落地后补转的角度也不计入。页首选择 Ubuntu 和 F07 可打印完整记录。</p>
 <p>需要增加翻腾练习时，在续训命令后加 <code>--flips</code>，PowerShell 对应 <code>-Flips</code>。仍然训练全部动作。<a href="${src}runners/rise_practice.py#L88-L111">重置分配</a>将 36% 的机会给 F07 专项，15% 给其他翻腾动作。专项练习会从片段中途起步，验收时要从首帧重新测试。每次继续专项训练都要传入这个选项。</p>
 <p>随附权重的<a href="${config}">训练配置</a>使用 1096 个并行环境。翻腾专项中，动力学批量为 1024，策略批量为 768。启动时<a href="${src}runners/rise_practice.py#L485-L495">课程逻辑</a>会把策略优化器的学习率调到 0.00005。用 256 个环境做常规试跑时，两种批量都降为 256，策略推演也回到每次 16 步。</p>
 <h3>按任务选权重</h3>
 <ol><li><b>先定必须完成的动作。</b>例如要求走完全程、三种起身都能站稳、回旋踢落地不倒。任一项失败就记录原因。若两份都失败，保留原基线继续改进。</li>
 <li><b>再比较质量。</b>对完成动作的候选，在相同时间段比较根部轨迹、关节误差和支撑脚滑移。按动作类别分别看结果，避免大量行走片段掩盖少数起身退步。</li>
 <li><b>最后扩大复测。</b>去掉 <code>--motion F04 --loop</code> 检查其余动作。用固定初态重复播放只能检查能否复现。要评价泛化能力，还要另外安排训练未见过的动作或初态。</li></ol>
 <aside><b>一次取舍</b>　假设前一段通过所有必测动作，后一段行走更准，但左侧起身重新倒地。展示用前一段。若要从前一段继续训练，先确认训练入口确实指向它。默认续训会读取后一次成功写盘的目录。</aside>
 <details><summary>从较早的存档另开一段训练</summary>
 <p>等当前训练结束，确认选中的目录和步数。用 Ubuntu 在仓库根目录运行下方命令，按提示输入 <code>logs/</code> 下的目录名。保留那次运行的完整目录，包含优化器与起身课程状态。</p>
 <pre data-lang="Bash · 指定起点"><code>read -r -p "Run name: " name
if [[ "$name" =~ ^b93-[0-9-]+$ &amp;&amp; -s "logs/$name/latest.pt" &amp;&amp; -s "logs/$name/config.json" ]]; then
    bash scripts/b93.sh start --resume "logs/$name/latest.pt" --iterations 2000 --envs 256
else
    echo "Check run name and checkpoint"
fi</code></pre>
 <p>这里的 <code>start</code> 让外层脚本跳过自动选档，<code>--resume</code> 把指定存档交给<a href="${src}scripts/train_b93.py">训练程序</a>。先从日志核对恢复步数。新任务会写入新目录，首次存档后，后续默认续训将跟随它。</p></details>
 <h3>沿训练循环定位一次更新</h3>
 <p>在 <a href="${src}runners/supermimic_runner.py#L512-L566">SuperMimicRunner._train</a> 中找 <code>self.step()</code>。每走一拍，外层循环推进一次。内层是否更新由 <code>should_train(step)</code> 和经验池的数据量共同决定。续训时旧优化器能恢复，新的经验池仍要等出足够长的同回合序列。</p>
 <pre data-lang="Python · supermimic_runner.py L553–561"><code>data = local.count_batches(data, policy=False)
starts = local.count_batches(starts, policy=True)
start_wm_time = time.time()
wm_logs = self.world_model_learner.update(data)
wm_learn_time += time.time() - start_wm_time

start_policy_time = time.time()
policy_logs = self.policy_learner.update(starts)
policy_learn_time += time.time() - start_policy_time</code></pre>
 <p>上面是训练库源码节选，省略公共缩进。© 2026 The SuperMimic Authors · <a href="${blob}LICENSE">Apache 2.0</a>。其中 <code>self.policy_learner.update(starts)</code> 用刚更新的模型想象轨迹。</p>
 <ol><li><b>看采样。</b><code>per_clip</code> 记录收集时碰到的动作。比如某次试跑采到了左侧起身，仍可能只采到很短的一段。</li>
 <li><b>看动力学训练。</b><code>wm_frames</code> 按抽到的连续序列统计。回放能重复抽样，不能拿它和采样总数直接相减。</li>
 <li><b>看策略训练。</b><code>policy_starts</code> 统计想象轨迹的起点。起点落在一段动作的中间，不能证明策略能从第 0 帧做完整段。</li></ol>
 <details><summary>半跪起身成功而完整起身失败时的采样检查</summary>
 <p>在 <a href="${src}runners/rise_practice.py#L68-L91">重置分配</a>中，随库权重常规续训使用起身强化分布。分阶段起身占 3%，完整起身占 5.5%，发力前起步占 3.5%。回旋踢占 5%，均匀抽样占 20%，整段起点占 33%，剩下 30% 自适应采样。这些是重置机会的比例。不同回合长短不同，记录里的帧数占比自然会变。</p>
 <p><a href="${src}runners/rise_practice.py#L405-L424">起身课程</a>从动作后半段练起。当前等级至少有 64 次有效尝试，完成率达到 80% 且尚未到上限时才推进。例如 64 次中完成 51 次约为 79.7%，还差一次。起身方向分别统计，邻级试探不计入本级。验收时分别从正面、右侧和左侧的第 0 帧回放，逐段检查翻身、支撑和伸膝，定位首次失败的阶段。</p></details>
 <h3>留下可复查的选择记录</h3>
 <p>每次保留存档目录、步数、摘要、动作名、首次异常时间和取舍理由。具体到接触顺序，例如「左侧起身，手先离地，左脚还在滑」。下次修改采样分配后，先复测这个动作，再回测行走。</p>
 <p>进入<a href="#sm-8">下一课</a>前先选定同一份策略。跨仿真器对比时，保持权重与参考轨迹不变，便于定位控制和接触差异。</p>`,
 question:'第一段续训得到的策略能完成全部必测动作。第二段策略的行走误差更小，但左侧起身失败。为演示全部动作，选择合适的 Play 启动方式。',
 options:['直接默认启动，使用最新存档','指定第一段的完整目录，复核步数并播放全部动作','只看第二段的行走误差'],correct:1,why:'左侧起身是必测项。应保留第一段作为演示候选，指定它的目录并去掉 --motion F04 --loop。默认 Play 会优先读取第二段。'
},
{
 title:'Sim2Sim 验收',summary:'将同一策略部署到两个仿真环境，从第一帧开始对照输入、输出与状态轨迹，区分动作跟踪误差和跨仿真差异。',
 html:String.raw`
 <h3>L01 的跟踪误差与跨仿真差异</h3>
 <p>第 11 课在同一环境下比较训练前后的策略。本课固定策略权重，改换仿真环境。Sim2Sim 是把同一策略放到另一套仿真环境里复测。本练习用本地 MuJoCo 和浏览器版 MuJoCo。两端都只运行 Actor 和输入归一化，动力学由各自的物理引擎计算。训练时的世界模型和 Critic 都不用随策略加载到控制循环里。</p>
 <p>例如第 95 帧参考角是 37.35°。假设两端都走到 40.83°，各自的跟踪误差是 +3.48°，两端差值却为 0°。它们在这一帧上彼此吻合，也都超过了参考角。要查仿真差异，用两端的实际角相减。</p>
 <p>打开<a href="replay.html?clip=L01">前行动作对比</a>，选择训练框架 SuperMimic。参考动作和默认策略回放的差值衡量跟踪误差。检验跨仿真一致性时，两端应从同一初态出发，执行同一份权重，再比较各自产生的轨迹。</p>
 <ol><li>导入训练目录中的 <code>latest.pt</code>，在本地播放器加载同一份文件。核对文件摘要和参考动作，避免把不同策略的差异归到仿真器上。</li>
 <li>在网页选择刚导入的策略。分别记录第 0、1、95 帧的左膝角，与本地同一帧比较。初始角度不同，先查重置过程。落脚时才出现差异，重点查接触参数。</li>
 <li>再试<a href="replay.html?clip=show-spin">助跑回旋踢</a>和<a href="replay.html?clip=rise-front">俯卧撑起</a>。前者观察腾空和落点，后者观察手脚同时接触地面时的支撑转换。</li></ol>
 <aside>比较两份策略时，分别导入它们，放在网页两侧，统一使用浏览器引擎。这样可以固定仿真环境，只改变策略。比较同一策略时，把课程随附的权重导入浏览器，与默认回放逐帧比较。默认回放由本地 Play 生成，导入侧使用浏览器物理引擎。</aside>
 <h3>核对文件、推理参数和训练来源</h3>
 <p>同名文件可能来自不同任务。按以下顺序检查，能区分文件变化、网络变化和训练条件变化。</p>
 <ol><li><b>整份文件。</b>核对 SHA-256 完整摘要。即使网络参数没有变化，优化器状态或其他元数据变化也会改变文件摘要。</li>
 <li><b>推理参数。</b>教学机器人的策略使用 32 个张量，包含编码器、解码器与归一化统计。若文件摘要不同，可在本机逐一对照这些张量，再检查相同输入下的网络输出。</li>
 <li><b>训练来源。</b><a href="${src}scripts/train_b93.py">训练程序</a>根据机器人模型、关节表、训练设置、动作和控制参数等生成 <code>fingerprint</code>。同一来源可以训练出多份参数不同的权重。</li></ol>
 <p>导入后若提示来源差异，选择训练目录里的 <code>config.json</code> 核对。网页用它列出参数差异，仿真仍沿用教学机器人的模型和 PD 增益。若关节次序或动作缩放不同，先统一设置再比较误差。</p>
 <details><summary>在本机核对文件摘要</summary>
 <p>在项目根目录按所用终端选择一条命令，把文件路径换成实际导入的权重。核对全部 64 个字符，十六进制字母不区分大小写。</p>
 <pre data-lang="PowerShell"><code>(Get-FileHash .\checkpoints\latest\latest.pt -Algorithm SHA256).Hash</code></pre>
 <pre data-lang="终端"><code>sha256sum checkpoints/latest/latest.pt</code></pre>
 <p>若摘要一致但配置有差异，检查 <code>config.json</code> 是否来自同一训练目录，尤其留意重命名或复制过的文件。</p></details>
 <p>网页接受与教学机器人任务匹配的完整 PyTorch ZIP 检查点，最大 48 MiB。文件缺层、维度不符或包含非有限值时，先回到保存目录检查导出是否完成。</p>
 <h3>在本机复算第一个控制周期</h3>
 <p>在项目根目录用 PowerShell 建立独立的播放环境。按<a href="${blob}requirements-play.txt">播放依赖清单</a>安装，再启动播放器。</p>
 <pre data-lang="PowerShell"><code>py -3.10 -m venv .venv-play
.\.venv-play\Scripts\python.exe -m pip install -r requirements-play.txt
.\B93-play.cmd</code></pre>
 <p>用左右键切换动作，空格暂停，R 重播，F5 重载。播放器优先读取已有训练任务。要指定权重目录，把下面的程序保存为 <code>check_step.py</code>，将 <code>checkpoints/latest</code> 替换为权重和配置所在的目录。</p>
 <pre data-lang="Python"><code>from pathlib import Path
from scripts.b93_play_policy import Simulator
s = Simulator(Path("checkpoints/latest"))
s.reset("L01")
print(s.actor.hash)
print("a0", s.action()[3])
for frame in range(96):
    if frame in (0, 1, 95):
        print(frame, "angle (rad)", s.d.qpos[10],
              "speed (rad/s)", s.d.qvel[9])
    if frame &lt; 95:
        s.tick()</code></pre>
 <pre data-lang="PowerShell"><code>.\.venv-play\Scripts\python.exe check_step.py</code></pre>
 <pre data-lang="Bash · Ubuntu 播放环境"><code>.venv-play/bin/python check_step.py</code></pre>
 <p>用训练库随附权重复算时，左膝首个动作约为 0.503364。经过一个控制周期，角度约为 0.487627 rad，角速度约为 −0.571768 rad/s。换成自训策略后，以同一文件在两端的输出为准。</p>
 <h3>从第一帧偏差定位原因</h3>
 <ol><li><b>首帧姿势已经不同。</b>对照 <a href="${play}">Simulator.reset</a>。从首帧读根位姿、关节角、世界系根线速度与关节速度，世界系根角速度要左乘 <span data-tex="R_0^\top"></span>。初始目标设为当前关节角，上一次动作清零。</li>
 <li><b>姿势相同，首个动作不同。</b>比较 31 个原始输出。按<a href="#sm-3">第 3 课</a>检查 103 和 710 两个输入，重点查四元数顺序、未来窗口和逐块展平。再按<a href="#sm-4">第 8 课</a>核对归一化和隐藏层。</li>
 <li><b>首个动作相同，走一步就不同。</b>把同样的原始动作分别换成目标角，检查 ctrl、关节映射和力矩限制。两边都要推进 8 × 2.5 ms 再取状态。若一边记录控制前、一边记录控制后，曲线会错开一帧。</li>
 <li><b>过了几步才在触地时分开。</b>各自闭环运行，记录首次明显偏差的时间和对应的触地脚。检查摩擦、足底几何、求解器迭代数、接触参数和浮点精度。必要时将双方切回相同引擎版本复测。</li></ol>
 <h3>从三个点算出跟踪误差</h3>
 <p><a href="${blob}scripts/b93_play.py">桌面播放器</a>显示当前帧 31 个关节的平均绝对误差。网页上的均方根误差（RMSE）覆盖整段动作。以下用第 1 课的网页默认策略回放演算，换了自训权重就要用自己的数值。先取前行回放中左膝第 94–96 帧的误差，分别约为 ${errors.map(e=>e.toFixed(5)).join('、')} rad。</p>
 <ol><li>分别平方再相加，得 ${sumSquares.toFixed(7)} rad²。正负误差不会抵消。</li><li>除以 3，再开方得到 ${rms.toFixed(5)} rad。乘 180/π 得约 ${(rms*180/Math.PI).toFixed(2)}°。试着把第三帧的符号反过来，观察结果。</li></ol>
 ${slider('第三帧左膝误差（rad）',-.15,.15,errors[2],.00001,'rmse')}
 <p>推广到 N 帧、D 个关节，把每帧每个关节的平方差都加起来，除以 ND 再开方。</p>
 <p><span data-tex="\mathrm{RMSE}=\sqrt{\frac{1}{ND}\sum_{t,j}(q_{tj}-q^{ref}_{tj})^2}"></span></p>
 <p>根位置则先求每帧三维距离的平方，除以帧数 N 后开方。这里没有再除以 3。两个镜头各自拍到居中的机器人，也可能存在明显的世界坐标位移差。</p>
 <h3>结合落点和首次超限判断结果</h3>
 <p>当基座高度误差超过 0.25 m，或基座竖轴在世界竖直方向上的投影与参考相差超过 0.8 时，记录首次超限帧。这个投影是方向余弦。对单位四元数 (w, x, y, z)，它等于 <span data-tex="1-2(x^2+y^2)"></span>。分别计算当前姿态和参考姿态的投影，再取两者差的绝对值。</p>
 <p>前行动作共 ${walk.count} 帧，关节 RMSE 为 ${walk.jointRMSE.toFixed(2)}°，根位置 RMSE 为 ${(walk.rootRMSE*100).toFixed(2)} cm。回旋踢${spin.stop==null?'全段未触发预警':'在第 '+spin.stop+' 帧触发预警'}，根位置误差为 ${(spin.rootRMSE*100).toFixed(2)} cm。${rises.length} 段起身中有 ${rises.length-riseWarnings.length} 段未触发预警。高度和倾斜只反映两类偏差，还要检查脚底滑移与落点。</p>
 <p>若策略触发预警，从超限点回退 10 帧，检查支撑膝、足底或手腕的偏差。用全段 RMSE 描述整体跟踪表现。排查原因时，再单独统计两条轨迹首次超限前的共同区间，注明截断帧号。</p>
 <p>第 1 课的参考轨迹给出期望姿态。Actor 结合当前状态决定目标角，PD 控制器根据角度和速度计算力矩。若两端指令相同，膝角差异始于着地时刻，应固定策略权重，优先核对两端的接触条件。<a href="read.html?course=mujoco#closed-loop">练习检查闭环仿真</a></p>`,
 question:'两端的观测与参考目标完全相同，第一帧网络输出就出现差异。选择优先排查的项目。',
 options:['模型版本、张量顺序和归一化','地面摩擦和接触刚度','第二秒的足滑'],correct:0,why:'固定输入后，物理求解器还没有参与第一次网络计算。先把推理接口对齐，再比较闭环。'
}
];

const calculators={
 clock:f=>`按 ${f} Hz 解释　总时长 ${(433/f).toFixed(2)} s　第 95 帧在 ${(95/f).toFixed(3)} s　中心差分速度 ${(.43696314*f/50).toFixed(5)} rad/s`,
 pd(a){
  const target=Math.PI*a/4;
  const torque=513.9656526150651*(target-.712558855)-32.720069677255815*.269670751;
  return `a = ${a.toFixed(6)}　目标角 ${target.toFixed(5)} rad　力矩 ${Math.max(-300,Math.min(300,torque)).toFixed(2)} N·m${Math.abs(torque)>300?'（已限幅）':''}`;
 },
 reward:e=>`e = ${e.toFixed(4)} m　单项得分 ${Math.exp(-((e/.1)**2)).toFixed(4)}`,
 ppo(r){
  const clip=Math.min(1.2,Math.max(.8,r));
  return `ρ = ${r.toFixed(2)}　A = 2 时取 ${(2*Math.min(r,clip)).toFixed(2)}　A = −2 时取 ${(-2*Math.max(r,clip)).toFixed(2)}`;
 },
 wm:j=>`第 ${j} 步　误差 ${(.01*j).toFixed(2)} rad　该步平方项 ${((j/10)**2).toFixed(2)}`,
 bptt(k){
  const h=1e-4, loss=v=>.5*(1-.5*v)**4;
  return `k = ${k.toFixed(2)}　解析梯度 ${(-((1-.5*k)**3)).toFixed(6)}　数值梯度 ${((loss(k+h)-loss(k-h))/(2*h)).toFixed(6)}`;
 },
 samples:n=>`${n} 个环境 × 32 步 = ${n*32} 条转移。每个环境推进 0.64 秒，重置会截断动作。`,
 rmse(e){
  const err=Math.hypot(errors[0],errors[1],e)/Math.sqrt(3);
  return `误差 ${e.toFixed(5)} rad　RMSE = ${err.toFixed(5)} rad ≈ ${(err*180/Math.PI).toFixed(2)}°`;
 }
};

export function mountLesson(root,i,signal){
 mountWeightLabs(root,signal);
 for(const box of root.querySelectorAll('[data-sm-calc]')){
  const input=box.querySelector('input'), output=box.querySelector('output');
  input.oninput=()=>{output.textContent=calculators[box.dataset.smCalc](+input.value)};
  input.oninput();
 }
}
