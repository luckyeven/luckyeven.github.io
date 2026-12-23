# 人形机器人笔记

[阅读笔记](https://luckyeven.github.io/) · [学习地图](https://luckyeven.github.io/#home)

本站在本仓库维护。GitHub Pages 从 `main` 分支的 `docs/` 目录发布。修改后提交到 `main` 即会更新网站。

首页是 SuperMimic 项目地图。[基础课程](https://luckyeven.github.io/#roadmap) 按知识点分组，[控制延迟实验](https://luckyeven.github.io/#delay-lab) 可调节延迟拍数。入口和基础课程在 `docs/index.html`、`docs/roadmap.js`。论文与开源项目笔记在 `docs/lessons/`，教材和部署课程在 `docs/book-notes.json` 和 `docs/deployment-course.json`。交互实验在 `docs/labs.js`。

- 在首页按 `/` 打开[全站搜索](https://luckyeven.github.io/#search)。可以搜课程小节、公式、资料、故障现象和关节名。用上下方向键选择结果，回车打开，Esc 回首页。最近五次搜索只保留在当前标签页的会话中，可手动清除。
- 课程进度和 20 道阶段自测的作答记录保存在当前浏览器。分享阶段或自测链接不会传递个人进度。
- 更新课程标题、小节或公式后运行 `node scripts/pack-search.cjs`，提交生成的 `docs/search-index.json`。用 `node scripts/pack-search.cjs --check` 检查索引是否与正文一致。`node --test tests/search.mjs tests/study-stages.mjs` 覆盖搜索与学习路线，安装 jsdom 后用 `node tests/catalog-filters.cjs` 检查资料库。

## SuperMimic 学习地图与策略对比

- [浮岛地图](https://luckyeven.github.io/#home) 的四个阶段共十二课。课程对照 [训练仓库](https://github.com/luckyeven/supermimic/tree/23875f311aa9ce45a14c4616f986a43e614c99d6)，依次学习参考动作、关节与 PD、观测和奖励、[回报与 GAE](https://luckyeven.github.io/#sm-rl)、[PPO 双网络](https://luckyeven.github.io/#sm-actor)、[策略梯度与裁剪](https://luckyeven.github.io/#sm-ppo)、[AMP 判别器](https://luckyeven.github.io/#sm-amp)、B93 策略、可微世界模型、想象轨迹与反传、玄盾训练和 Sim2Sim。PPO 与 AMP 供对照学习，玄盾按训练库里的世界模型路径更新策略。自测进度和四份实验笔记按项目保存在本机。每课有独立地址，手机端可从目录跳节、调整字号和继续阅读。地图顺序和旧地址的映射见 `docs/sm-route.js`，调整课序时保留原有路由与存储键。正文由 `docs/sm-course.js` 组装，新增章节见 `docs/sm-foundations.js`、`docs/sm-amp.js` 和 `docs/sm-internals.js`。交互实验见 `docs/sm-visual.js`、`docs/sm-experiments.js` 和 AMP 章节。
- [策略对比](https://luckyeven.github.io/replay.html?clip=L01) 默认展示参考动作与第 674,200 步的原始回放。导入完整的 B93 V5 `.pt` 后，左侧保留回放，右侧用导入的权重在浏览器中运行 MuJoCo 4.2.0。原始回放由 MuJoCo 3.3.3 生成。两边采用相同的碰撞体、31 轴 Kp、Kd 和限矩，求解器版本与浮点精度仍可能影响多点接触动作。参考动作按段从本站读取并校验 SHA-256，失败时回退到训练仓库和镜像，网络受限时可手选同版本 NPZ。
- [文件说明](https://luckyeven.github.io/replay.html#formats) 仅支持该任务的 PyTorch ZIP 检查点，最多 48 MiB。按数据解析，不执行 Python。作者基线固定文件摘要和训练指纹。本机检查任务、归一化和 Actor 参数后，分别比较文件摘要、推理张量和训练来源。来源差异单独提示，可选配套 `config.json` 定位配置差异。仅凭指纹无法判断两份权重是否相同。个人模型只在本页内存中处理。通过兼容性检查后仍需观察跟踪误差、首次偏离和限矩比例。复杂接触状态容易受积分器版本和浮点误差影响。
- [小策略实验](https://luckyeven.github.io/replay.html?clip=L01&mode=lab) 用简化的教学模型练习监督拟合、PD 和 8 步想象。这里的练习权重只在本实验中使用。完整 SuperMimic 训练请按 [第十一课](https://luckyeven.github.io/#sm-7) 在本地训练环境执行。

## 训练到真机与公共推导

- [训练到真机](docs/index.html#training-chain) 按建模、控制、训练、部署、进阶、开源方案分组。分组锚点由 `docs/portal.js` 中的章节链接生成。导航与阅读页沿用站点主题和本地 KaTeX，无需服务端。
- [关节动力学推导](docs/derive.html) 用三帧差分、定轴动能、双连杆速度乘积和单轴 PD 阶跃串起前置知识。正文与锚点在 `docs/derive.html`。搜索词在 `docs/search-engine.js`，课程跳转在 `docs/reader.js` 和各实验中。`docs/step-plot.js` 和增益课程共用 `docs/pd-math.js` 的解析解。
- 修改论文公式、推导步骤、论文索引或步态专题路由后，先运行 `node scripts/pack-derivations.cjs`，再运行 `node scripts/pack-notes.cjs`。前者可加 `--check`。仅当公式和有序步骤完全一致时，生成器才会把重复推导链接到组内 ID 最小的条目。推导来源页是站内讲解的存放位置，原论文仍见各自的来源区。原始笔记保持独立。
- 安装 jsdom 后，执行 `NODE_PATH=/tmp/notes-dom/node_modules node tests/shared-derivations.cjs` 逐个核对公式和跳转目标。执行 `NODE_PATH=/tmp/notes-dom/node_modules node tests/derivation-labs.cjs` 复算阶跃、带载、辨识、GAE、PPO、AMP 和策略子步。站内链接审计用 `tests/site-audit.cjs`，不包含外部资料的内容核查。

## 阅读、核验与实验

- [论文核验记录](https://luckyeven.github.io/?view=papers&review=reviewed#index) 按已对照原文的项目筛选。展开论文顶部的“部分核验”查看原文版本、图表及适用工况。编辑记录在 `docs/evidence.js`，不沿用全文可得性或已读状态推断核验程度。前两轮记录 61 篇，[本轮另校订 326 篇](https://luckyeven.github.io/?view=papers&review=r3#index)，覆盖现有 387 篇笔记。每条记录只说明已对照的内容。重点是实验设计、指标定义与适用范围，未对论文进行独立复现实验。
- [带载阶跃实验](https://luckyeven.github.io/derive.html#experiment) 在同一个目标下切换四组惯量与增益。打开“叠加离散控制与传动误差”比较延迟、力矩上限、噪声和简化间隙。可分享参数、游标和缩放。离散模型是单轴教学算例。
- [训练与部署逐帧对照](https://luckyeven.github.io/compare.html?fault=swap&frame=7) 使用 23 关节、5 帧、380 维合成 Actor。浏览器按已导出权重复算，并与 64 帧 PyTorch 和 ONNX Runtime 录制输出比较。安装 `docs/examples/verify_actor.py` 列出的依赖后可运行 `node tests/compare-export.mjs --generate` 更新对照数据。此实验只检查数值流程，不验证机器人稳定性。
- 阅读页点公式，或通过底部的“章节”查看推导。选中一段文字后点“批注选段”可保留摘录并高亮所在段落。“工具”提供专注阅读、中英术语、批注和备份。个人学习数据保存在当前浏览器，清理站点数据前请导出 JSON。导入先预览，确认后按记录合并。
- [训练到真机](https://luckyeven.github.io/#training-chain) 下的“学习备份与离线阅读”可下载阅读包。下载时逐个校验静态文件，全部通过才切换版本。在线访问优先取网络版本，离线包支持读文、搜索、公式和两个独立实验。3D、视频、物理引擎及外部内容不在包内。每次更新站点后，在其他打包步骤完成后运行 `node scripts/pack-offline.cjs` 并提交 `docs/offline-list.json`，用 `--check` 校验清单。注册的 Service Worker 仍为 `docs/atlas-cache.js`。

## 实验机动作室

[打开动作室](https://luckyeven.github.io/motions.html) 查看第 674,200 步的 Play 原始回放，共 12 类、71 段、24,700 帧，采样率 50 Hz。三种起身动作都完成了站立。70 段回放未触发 Play 预警。[F07](https://luckyeven.github.io/replay.html?framework=supermimic&clip=F07) 末跳在第 212 帧检出转体不足，首次触地前净转 3.73°。判断动作质量还需结合逐帧姿态和跟踪误差，结果仅用于仿真。

参考动作来自 [SuperMimic 的 V5 数据集](https://github.com/luckyeven/supermimic/tree/23875f311aa9ce45a14c4616f986a43e614c99d6/data/b93_all_v5)。本站按段加载压缩的仿真结果、索引和骨架预览，不分发训练权重。切到[原动作演示](https://luckyeven.github.io/motions.html?source=studio) 可查看全部 71 段参考动作与双机对练。网站不提供动作文件或视频导出入口。

重建回放需要上述版本的源码、MuJoCo 3.3.3、PyTorch 2.5.1 CPU、NumPy 和 SciPy。将 `RUN` 指向保留了本次训练 `config.json` 和 `latest.pt` 的快照目录。生成器会核对步数和权重 SHA-256，遇到其他检查点即退出。课程的 L01 左膝曲线取自同一份参考 NPZ 和仿真回放，动作误差直接读取 `verified-index.js`。

以下命令只核对文件。需要重建时，依次去掉打包命令的 `--check`，再刷新页面缓存版本并运行 `node scripts/pack-offline.cjs`。

```sh
RUN=../supermimic/checkpoints/latest
python scripts/pack-b93-play.py ../supermimic --run "$RUN" --check
python scripts/pack-b93-control.py ../supermimic --check
python scripts/pack-motion-lesson.py ../supermimic --check
python scripts/pack-sm-lab.py ../supermimic --check
for pack in cycle layers source world-pair; do python scripts/pack-sm-$pack.py ../supermimic --check; done
B93_PROJECT_DIR=../supermimic B93_V5_DIR=../supermimic/data/b93_all_v5 node --test tests/*.mjs
```

在另一个终端执行 `node tests/motions.cjs http://127.0.0.1:8080/`。需要 playwright-core 和 Edge，也可用环境变量 CHROMIUM 传入 Chromium 可执行文件路径。旧版演示仍由 `scripts/pack-motions.cjs`、`scripts/pack-rises.py` 和 `scripts/pack-approved.py` 维护，`scripts/pack-motion-previews.py` 可重建其预览。

## 手机布局和加载

- `docs/frost.css` 管理毛玻璃和移动端控件，`docs/study-reader.css` 管理章节、公式列表与正文。浏览器选择减少透明度时，浮层使用实色背景。
- 首页、普通课程和学习路线无需预取整份论文目录。搜索和资料库在首次打开时共用一次目录请求。资料量改变时同步更新 `docs/index.html` 中的三项数量，运行 `node tests/site-dom.cjs` 核对。
- 手机的整机 3D 和工程中心先加载轻量显示模型，点「高清」再载入七个细节文件。显示精度切换不修改关节、姿态或控制参数。播放时，低性能设备可临时使用轻量网格。

用 Node 22 和 esbuild 0.25.11 生成发布资源。修改原始样式或入口脚本后，随源码提交生成的四个 `.min.*` 文件和对应 HTML。共享毛玻璃样式还用在物理实验室中。

```sh
node scripts/pack-notes.cjs
node scripts/pack-lab.cjs
node scripts/pack-notes.cjs --check
node scripts/pack-lab.cjs --check
node --test tests/*.mjs
```

安装 playwright-core 和 Edge 后，运行 `node scripts/bench-notes.cjs 3` 复测首页、学习路线第六阶段和关节增益课。第二个参数可指定旧版 docs 目录。浏览器模拟 390 × 844 触屏、4 Mbps 下行、1 Mbps 上行和 100 ms 延迟。每次开新页面，禁用缓存和服务工作线程，统计压缩后响应体总量、首个内容绘制时间及最大内容绘制时间。结果用于同机比较，公网速度会受线路影响。

## 公式讲解

课程、仓库导读、项目地图和推导专页共用 `docs/proof.js`。读者点公式可以查看推导和符号，连续公式可展开整组。论文解读保留各自的原文与批注。

- 常规公式卡直接读卡片的符号表、推导和算例。自定义课程由 `docs/proof-*.js` 提供分组，区间从 1 开始，包含首尾。正文和动态算例用连续文本片段定位。
- 调整公式内容或顺序后，核对受影响课程的分组，再运行 `node tests/proof-reader.cjs --record` 更新顺序校验文件，然后不带参数复查。测试与下方的阅读页检查共用 jsdom。

## 三维选课和实验

- 首页按八个身体区域选课。[整机 3D](https://luckyeven.github.io/xuandun.html?joint=left_knee_pitch&mode=axes)支持透视、关节轴、质心投影和足端轨迹。重力补偿与足底静力分配采用页面列出的假设。行走、慢跑为步态回放。
- [学习地图](https://luckyeven.github.io/#home)用 `study-path.js` 管理 10 个阶段的 37 门课。阅读、练习和阶段自查分别保存在当前浏览器。公式索引支持跳转，关节增益、反馈、现代机器人学、动力学、模型和电机选型六门课的重点符号可打开独立的实验机算例。代码定位按同名标识符匹配。
- [物理实验室](https://luckyeven.github.io/physics.html)在浏览器工作线程运行 MuJoCo 4.2.0，可比较 31 个关节的单轴响应及双足接触。求解器保留训练模型的碰撞体，去掉显示网格。背景、边界条件和 CSV 列含义见实验页。引擎来源与复现方法见 [运行库说明](docs/vendor/mujoco/README.md)。
- [工程中心](https://luckyeven.github.io/engineering.html#parallel)提供关节编号、驱动表、四组连杆几何、两版模型记录和 [MJCF 模型包](https://luckyeven.github.io/model/xuandun_b93_mjcf.zip)。分解视图按运动树展开 32 个刚体。并联计算采用零位分支，单独核对杆长和雅可比，训练模型仍使用等效输出坐标。仿真记录无法证明实物能完成相同动作。
- `python scripts/pack-engineering.py` 从仓库文件核对运动树并重打 URDF 和 MJCF 两个模型包。更新项目数据时追加 B93 原始导出目录参数，脚本只选取公开的工程字段。执行 `node --test tests/*.mjs` 检查模型、课程和计算。优先从缓存读取的资源仅包括 `docs/atlas-cache.js` 中按地址和 SHA-256 核对的模型与引擎资源。更新这些分片时用提交版本的字节重算摘要。缓存写入失败时浏览器仍能直接加载资源。

## 物理实验室首次加载

默认单轴实验先在浏览器里按锁轴惯量、重力和软限位实时速算。超出速算范围时等待完整引擎。双足实验只为默认参数提供已记录的 20 ms 间隔回放。切换工况后隐藏过期轨迹。完整 MuJoCo 在后台启动，复算最新设置，保留播放位置并开放 CSV。三维模型到达之前显示随关节运动的 B93 碰撞体投影。

`scripts/physics-page.html`、`docs/physics.css`、`docs/physics.js` 和 `docs/physics-worker.js` 是可编辑源文件。更新后重新打包，避免直接编辑生成的 `docs/physics.html` 和 `docs/physics-engine.js`。使用 Node 22、esbuild 0.25.11。更换引擎时另见 [压缩与校验说明](docs/vendor/mujoco/README.md)。

```sh
node scripts/pack-axis.mjs
node scripts/pack-lab.cjs
node scripts/pack-lab.cjs --check
node --test tests/*.mjs
```

冷启动复测需要 playwright-core 和 Edge。运行 `node scripts/bench-lab.cjs 3 both joint`，第四个参数可以指定旧版 docs 目录。将第二个参数换成 slow 可测 0.2 Mbps。限速服务覆盖工作线程里的下载。手机模拟为 390×844、1.6 Mbps、每请求延迟 150 ms、主线程 4 倍降速。对照提交 `8e852bf` 的三次冷启动中位数，首次可播放从 13.37 s 降到 1.07 s，完整 MuJoCo 首次结果从 13.37 s 降到 9.93 s。公网和实体手机耗时因环境而异。

## BeyondMimic 关节增益

[增益双向计算与同步动画](https://luckyeven.github.io/read.html?course=beyondmimic-pd#lab)可以直接调节一对参数，另一对随之换算。[过阻尼与负载](https://luckyeven.github.io/read.html?course=beyondmimic-pd#choice)在固定两组增益的条件下改变下游惯量，计算见 `docs/pd-load.js`。


[独立课程与动画](https://luckyeven.github.io/read.html?course=beyondmimic-pd)对应 `docs/pd-course.js`。官方 G1 分组、反射惯量、动作尺度和解析阶跃在 `pd-math.js`，交互演示在 `pd-labs.js`。实验机 B93 带载对照在 `pd-transfer.js`，URDF 提供连杆惯量，驱动惯量为单独的教学假设。测试见 `tests/pd-*.mjs`。

## 实验机 B93

[三维关节实验](https://luckyeven.github.io/xuandun.html) · [URDF 与 STL](https://luckyeven.github.io/model/xuandun_b93.zip) · [关节参数](https://luckyeven.github.io/engineering.html#drives)

`docs/model/xuandun_b93.urdf` 是三维页、首页、参数表与仿真课共用的 V4 仿真模型。为研究四点支撑起身，左右髋屈曲方向分别放宽至 −134° 和 +134°，双膝上限为 135°，双踝俯仰下限为 −46°，腰俯仰上限为 +24°。动作中双膝最大屈曲 134°，超过约 94.7° 的膝部外壳干涉起点。并联几何与历史验证记录保留原版数据，不能据此推断实机可达范围。下载建议使用 ZIP，单个 XML 需要相邻的 `meshes/`。网格已为浏览器轻量化，运动链、质量、惯量与碰撞几何保持 B93 仿真模型原值。31 轴为本体等效输出坐标，不含手指。运动学回放不运行控制器，也不验证自碰撞、动态稳定性或实机安全。23 / 29 轴台架只通过 `b93-transfer.js` 映射主轴作对照，保留原台架数据。关节参数、命名和图形显示分别在 `b93-model.js`、`b93-names.js`、`b93-stage.js`。

- `model/preview-*.bin` 是按 URDF visual 顺序分片并行读取的 gzip 显示缓存。顶点位置保留 float32，硬边拆点，三角索引用差分编码。分片格式见 `b93-buffers.js`，测试逐三角形与 STL 比对。页面用本地 Three.js 0.180.0 与 OrbitControls（MIT，见 `vendor/three/LICENSE`），需要 WebGL 2 和 DecompressionStream。加载失败时显示同模型静态图。
- `motion.json` 为实验机动作周期采样，依次为 31 项关节角（度）、根部位移（毫米）与 XYZ 欧拉角（度），每步原地重放。不要把这些预览帧直接发到电机。
- 更新模型需同步刷新显示缓存、ZIP 与动作数据。修改显示网格或限位后重新运行 `python scripts/pack-engineering.py`、`python scripts/pack-rises.py` 和下列打包流程，刷新物理实验的轴数据及引擎。浏览器启动时使用 `b93-data.js` 内置的 URDF、步态和轻量外形，随后在后台细化。点击行走或慢跑无需再请求动作文件。修改 `docs/model/motion.bin`、`docs/model/xuandun_b93.urdf` 或 `docs/motion.json` 后先运行 `node scripts/pack-b93.mjs` 重新打包，再复跑 `node --test tests/xuandun.mjs`。MuJoCo 离线复查见 [练习说明](docs/examples/sim_workshop/README.md)。

## 实验机联动课程

[联动课程目录](https://luckyeven.github.io/#xuandun)由 `docs/b93-path.js` 维护，站内搜索和课程卡片从同一份清单生成。进入课程后可跳到 `#b93-live`，展开当前姿态时参数保存在网址片段里。涉及 G1、MicroDuck、23 轴及 29 轴策略的案例保留案例本身的模型和假设。

- `b93-fk.js` 根据 URDF 的父子变换、局部轴、各连杆的质量及惯性原点计算世界姿态、质心和碰撞盒顶点。坐标为米和弧度。左膝弯曲 30° 的脚部位移对应 MuJoCo 练习中的固定基座对照。
- `b93-lesson.js` 接收课程的一帧状态，加载视口内的轻量模型。显示限幅不回写教学数据。WebGL 不可用时按同一组坐标投影运动链。碰撞盒高度、理想接触时序和实测足底力是不同量。
- `b93-exercises.js` 和 `b93-practice.js` 提供关节表、按实际旋转轴求解的左腿 IK、动作采样和跨课程练习。动力学实验的假设及计算见 `mechanics-b93.js`。教学模型不能直接下发给实机。

## 工程实验与维护

- [虚拟机器人](https://luckyeven.github.io/read.html?course=twin#lab)采用固定骨盆、简化惯量和手设策略。可直接切换响应延迟、查看各时刻的控制量，也可导出单轴曲线。
- [实验室](https://luckyeven.github.io/#labs)与[工具箱](https://luckyeven.github.io/#tools)的索引在 `docs/engineering.js`。入口、搜索和恢复阅读位置分别见 `portal.js`、`catalog-ui.js`、`study-state.js`。新增论文时，在 `paper-labs.js` 核对公式与动画是否匹配。无匹配演示且有符号表时，普通论文页提供符号练习。
- 电机与控制、进阶课程、虚拟机器人和工具箱分别见 `docs/` 下的 `mechanics`、`advanced`、`twin` 与 `toolkit` 模块。总线占用、张量维数、策略更新和扫频实验均使用内置示例。
- 首页的继续学习会恢复上次阅读的章节及部分实验设置。虚拟机器人还会重算上次的回放帧。文件、模型和日志不写入学习记录。

## 本地预览与复算

在仓库根目录执行 `python3 -m http.server 8080 --directory docs`，访问 `http://localhost:8080/`。以下命令使用 Node.js 24、Python 3.12 和 NumPy。DOM 测试使用独立目录内的 jsdom，只检查页面结构、公式和交互逻辑。

```sh
node --test tests/*.mjs
python3 docs/tests/test_bode_cross.py
python3 tests/test_policy_trace.py
python3 tests/test_verify_actor.py
npm install --prefix /tmp/notes-dom jsdom@26.1.0
NODE_PATH=/tmp/notes-dom/node_modules node tests/site-dom.cjs
NODE_PATH=/tmp/notes-dom/node_modules node tests/proof-reader.cjs
NODE_PATH=/tmp/notes-dom/node_modules node tests/site-audit.cjs
NODE_PATH=/tmp/notes-dom/node_modules node tests/b93-signals.cjs
```

按 `docs/examples/verify_actor.py` 文件开头的说明安装 PyTorch 和 ONNX 相关依赖后，用 `VERIFY_ACTOR_EXPORT=1 python3 tests/test_verify_actor.py` 验证 64 帧合成观测的导出结果。`tests/imu-scipy.py` 需要 SciPy，`tests/test_ankle_loop.py` 与 `tests/ankle-cross.py` 需要 MuJoCo。所有测试均可离线运行，无需连接机器人。
