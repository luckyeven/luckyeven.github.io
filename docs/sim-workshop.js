const labVersions = {
  '2.1.0': {sim:'4.5.0',py:'3.10',wheel:'2.5.1 torchvision==0.20.1',cuda:'cu121'},
  '2.2.0': {sim:'5.0.0',py:'3.11',wheel:'2.7.0 torchvision==0.22.0',cuda:'cu128'},
  '2.3.2': {sim:'5.1.0',py:'3.11',wheel:'2.7.0 torchvision==0.22.0',cuda:'cu128'},
  '3.0.0': {sim:'6.2.0',py:'3.12'}
};
const mjVersions = {
  '3.2.5':'复现已有的 3.2.5 模型时，先用旧环境导出阶跃 CSV。3.2.5 的浮动关节也占 7 个位置量、6 个速度量；按名字和地址取数据的代码可直接沿用。',
  '3.3.7':'本课用 3.3.7 训练两关节台架的对照策略。先用这个版本复现结果，再换后端；每次实验只改变一项。',
  '4.1.0':'4.x 已移除 Python 3.10 支持。这里单独建 Python 3.12 环境，将同一份 URDF 重新编译，重跑阶跃，并加载 3.3.7 导出的同一个 Actor 检查闭环。'
};
const pkg='examples/sim_workshop/';
const src='https://github.com/luckyeven/luckyeven.github.io/tree/main/docs/'+pkg;
const download='https://luckyeven.github.io/examples/sim_workshop.zip';
const getKit='mkdir -p ~/robot-course && cd ~/robot-course\ncurl -fLO '+download+'\nunzip -n sim_workshop.zip\nexport W="$PWD/sim_workshop"';
function node(tag,s,cls) {
  const e=document.createElement(tag);
  if(s!==undefined)e.textContent=s;
  if(cls)e.className=cls;
  return e;
}
function code(s,text){s.append(node('pre',text,'rsl-code sim-code'));}
function p(s,text){s.append(node('p',text));}
function h(s,text){s.append(node('h3',text));}

export async function renderSimWorkshop(key,{section,link}) {
  const mj=key==='mujoco';
  const versions=mj?mjVersions:labVersions;
  const query=new URLSearchParams(location.search);
  const version=Object.hasOwn(versions,query.get('version'))?query.get('version'):(mj?'3.3.7':'2.3.2');
  const three=version==='3.0.0';
  const v=labVersions[version];
  const book='https://isaac-sim.github.io/IsaacLab/v'+version+'/source/';
  const gh='https://github.com/isaac-sim/IsaacLab/blob/v'+version+'/';
  const taskPath='source/isaaclab_tasks/isaaclab_tasks/'+(three?'contrib':'direct')+'/humanoid_amp/';
  const course=(id,hash,ver)=>'read.html?course='+id+(ver?'&version='+ver:'')+'#'+hash;
  function refs(s,entries){const bar=node('div',undefined,'related-cards');for(const [name,url] of entries)bar.append(link(name,url));s.append(bar);}
  const start=section('workshop',mj?'MuJoCo 版本与练习文件':'选择 Isaac Sim 与 Lab 版本');
  const label=node('label',mj?'MuJoCo 版本':'Isaac Sim / Isaac Lab');
  const select=node('select');select.id='sim-version';label.htmlFor=select.id;
  for(const [id,item] of Object.entries(versions))select.add(new Option(mj?'MuJoCo '+id:'Sim '+item.sim+' · Lab '+id,id));
  select.value=version;
  select.onchange=()=>{const url=new URL(location.href);url.searchParams.set('version',select.value);url.hash='workshop';location.assign(url);};
  const picker=node('div',undefined,'amp-picker');picker.append(label,select);start.append(picker);
  p(start,mj?mjVersions[version]:'本页命令使用 Linux x86_64、Python '+v.py+'、Isaac Sim '+v.sim+' 和 Isaac Lab v'+version+'。有现成工程时，以工程使用的 Lab Git 标签选择版本。');
  const kit=link('下载仿真实验包（ZIP）','examples/sim_workshop.zip');kit.download='sim_workshop.zip';start.append(kit);
  refs(start,[['查看练习源码',src],['URDF 与 Isaac Sim',course('isaac-sim','workshop',mj?null:version)],['Isaac Lab 训练',course('isaac-lab','workshop',mj?null:version)],['MuJoCo 复现',course('mujoco','workshop',mj?version:null)]]);
  const cli=three?'uv run --extra isaacsim --extra skrl isaaclab':'./isaaclab.sh -p scripts/reinforcement_learning/skrl/';
  const python=three?'uv run --extra isaacsim --extra skrl python':'./isaaclab.sh -p';
  const silent=three?'--viz none':'--headless';
  const ext=three?' --lab3':'';
  const pathUsd=three?'$W/build/usd/bench_leg/bench_leg.usda':'$W/build/bench_leg.usd';
  const rig=(mode,opts)=>python+' "$W/isaac_leg.py" '+mode+' --usd "'+pathUsd+'"'+ext+' --out "$W/build" '+opts+' '+silent;
  const checkout='export LAB="$HOME/robot-course/IsaacLab-'+version+'"\ngit clone --depth 1 --branch v'+version+' https://github.com/isaac-sim/IsaacLab.git "$LAB"\ncd "$LAB"';
  const taskCommand=(mode,id,agent,options)=>three?
    cli+' '+mode+' --rl_library skrl --task '+id+' --algorithm '+agent+' '+options+' physics=isaacsim_physx':
    cli+mode+'.py --task '+id+' --algorithm '+agent+' '+options;
  const official=three?'IsaacContrib-Humanoid-AMP-Walk-Direct':'Isaac-Humanoid-AMP-Walk-Direct-v0';
  if(key==='isaac-sim'){
    const install=section('install','安装、启动与目录');
    p(install,'下载后可以直接打开 bench_leg.urdf。它只有髋、膝两个转轴和三段刚体，外观和碰撞体都用基本几何体。先用这份没有外部网格依赖的模型确认整条工具链，再换成自己的机器人。下列命令在同一个终端执行。');
    code(install,getKit+'\n'+checkout);
    if(three){
      p(install,'3.0 从源码仓库用 uv 建独立环境。显式选择 isaacsim 和 skrl，这样使用的是下面课程要求的 Isaac Sim PhysX 与训练库。首次安装前需具备 uv、匹配的 NVIDIA 驱动并完成 Isaac Sim 的许可流程。');
      code(install,'uv sync --python 3.12 --extra isaacsim --extra skrl\nuv run --extra isaacsim --extra skrl isaaclab list_envs --keyword Humanoid');
    }else{
      p(install,'使用能运行 nvidia-smi 的 NVIDIA 主机和 Conda 终端。不同 Lab 标签分别建环境。安装完先运行空场景，看到窗口持续刷新后关掉窗口，再进行模型导入。首次启动按 Isaac Sim 的提示处理许可与扩展缓存。');
      code(install,'conda create -n leglab-'+version+' python='+v.py+' -y\nconda activate leglab-'+version+'\npython -m pip install --upgrade pip\npython -m pip install "isaacsim[all,extscache]=='+v.sim+'" --extra-index-url https://pypi.nvidia.com\npython -m pip install torch=='+v.wheel+' --index-url https://download.pytorch.org/whl/'+v.cuda+'\n./isaaclab.sh -i skrl\n./isaaclab.sh -p scripts/tutorials/00_sim/create_empty.py');
    }
    refs(install,[['对应版本的安装要求',book+(three?'isaaclab/installation.html':'setup/installation/pip_installation.html')],['官方关节示例',gh+'scripts/tutorials/01_assets/run_articulation.py']]);
    const asset=section('urdf','读 URDF，导出 USD');
    p(asset,'沿 base → hip_pitch → thigh → knee_pitch → shin 读 XML。thigh 长 0.30 m，质心在自身坐标 (0, 0, −0.15) m，质量 0.8 kg。沿 y 正方向转动悬垂的大腿时，脚端向 −x 偏。可以先用右手定则预测方向，再去视窗拖动髋关节验证。');
    p(asset,'visual 决定看到什么，collision 决定何处接触，inertial 决定给定力矩后怎样加速。惯量单位是 kg·m²，转动限位和策略角度用 rad。换成带网格的 URDF 后，先把 xacro 展开成 URDF，并确认每个 mesh 路径从导入器所在的环境可读。检查尺寸时把 0.30 m 的大腿作为标尺。');
    code(asset,'mkdir -p "$W/build"\n'+python+' scripts/tools/convert_urdf.py "$W/bench_leg.urdf" "'+(three?'$W/build/usd':'$W/build/bench_leg.usd')+'" --fix-base --joint-target-type none '+silent);
    p(asset,three?'3.0 的第二个参数是目录。转换器按 URDF 的 robot name 生成资产层，使用终端 Generated USD file 给出的主文件。这份 bench_leg 应位于 build/usd/bench_leg/bench_leg.usda。':'2.x 的第二个参数是完整的输出文件名。确认 build/bench_leg.usd 已生成；若转换器还生成材质或子层，保留整个目录。');
    p(asset,'在 Isaac Sim 通过 File → Open 打开生成的主 USD，展开 Stage 找刚体和 revolute joint，检查髋、膝的轴、上下限和 collision 显示。台架固定在世界坐标，允许腿悬空。导入走路的人形时去掉 --fix-base，增加地面，并把基座设在脚底刚好接近地面的高度。');
    refs(asset,[['URDF 转换脚本',gh+'scripts/tools/convert_urdf.py'],['台架 URDF',pkg+'bench_leg.urdf']]);
    const step=section('bench','做单轴阶跃并读输出');
    code(step,rig('step','--envs 1')+'\nhead -n 3 "$W/build/IsaacLeg_step.csv"');
    p(step,'第 25 个控制步将髋目标从 0 切到 +0.20 rad，膝目标保持 0.45 rad。CSV 每一行先记当前状态和即将施加的目标，下一行才是响应。若 target_hip 变化但 q_knee 先出现大幅运动，先查关节索引；两个关节间也存在真实动力学耦合，一点跟随运动属于正常现象。');
    p(step,'本例在每个 5 ms 物理步重新算外部 PD，四步内保持同一目标。USD drive 的 stiffness、damping 均设为零。以髋角 0、角速度 0 为例，阶跃瞬间 18 × 0.20 = 3.6 N·m，低于该轴 12 N·m 上限。若响应失真，依次检查方向、反馈单位、力矩限制和重复施加的驱动。');
    refs(step,[['下一步：给这条腿写 PPO 与 AMP',course('isaac-lab','environment',version)],['用 MuJoCo 对照阶跃',course('mujoco','trace')]]);
  }else if(key==='isaac-lab'){
    p(start,'本章沿用上一章的 $W、$LAB 和 USD。若换了终端，重新设置目录并激活同一环境。NVIDIA 的全身 Walk 和课程双关节台架各有自己的观测、动作与检查点。');
    code(start,'export W="$HOME/robot-course/sim_workshop"\nexport LAB="$HOME/robot-course/IsaacLab-'+version+'"\ncd "$LAB"'+(three?'':'\nconda activate leglab-'+version));
    const env=section('environment','写出一次环境步');
    p(env,'在 isaac_leg.py 中先为每个并行环境创建一个 Xform 父节点，让同一个 USD 实例化在不同位置。每个并行环境的髋、膝顺序固定为 [hip_pitch, knee_pitch]。用资产给出的 joint_names 查索引，读状态时排成策略顺序，写力矩时排回资产顺序。');
    code(env,three?'q = robot.data.joint_pos.torch[:, ids]\ndq = robot.data.joint_vel.torch[:, ids]\nrobot.actuators.target_command.set_effort_index(value=effort)':'q = robot.data.joint_pos[:, ids]\ndq = robot.data.joint_vel[:, ids]\nrobot.set_joint_effort_target(effort)');
    p(env,'策略输出两个有界动作 a。目标角等于 [0, 0.45] + [0.55, 0.50] × a。外部 PD 根据当前 q、dq 得到力矩，分别限幅到 ±12 和 ±8 N·m。写入目标后依次 write_data_to_sim()、sim.step()、robot.update(dt)，执行四次才重新取策略动作。');
    p(env,'在 training.py 的 observe() 先写出 [q髋−0, q膝−0.45, dq髋/5, dq膝/5, sin φ, cos φ]。最后两项指明目标摆动的相位。因此 Actor 输入 [B,6]、输出 [B,2]；Critic 用同一观测输出 [B,1]。先在 B=1 时打印，再改成 B=16。');
    refs(env,[['Isaac 环境与版本分支',pkg+'isaac_leg.py'],['单位、轴序、力矩和周期',pkg+'contract.py']]);
    const ppo=section('ppo-training','把第一次 rollout 写进 PPO');
    code(ppo,rig('train','--envs 16 --iterations 60 --style 0 --policy "$W/build/ppo.pt"'));
    p(ppo,'打开 training.py 的 train()。每步从高斯分布采样 raw，存下 raw、旧 log_prob、观测、价值和奖励，再把 tanh(raw) 送给台架。更新时对保存的同一个 raw 求新概率；若拿下发给 PD 的目标关节角求概率，动作变换和单位都变了。');
    p(ppo,'每个环境收集 32 步。16 个环境合计 512 个样本，打散后每 128 个样本更新一次，重复 3 轮。先用 r = exp(−15‖q−q参考‖²) 学角度跟踪。循环末尾用最后状态的价值引导估值，从后往前计算 GAE；浮动人形若因摔倒真实终止，末端价值要置零。');
    code(ppo,'δₜ = rₜ + γ V(sₜ₊₁) − V(sₜ)\nAₜ = δₜ + γλ Aₜ₊₁\nρ = exp(log π新(raw|s) − log π旧(raw|s))\nL_actor = −mean(min(ρ A, clip(ρ, 0.8, 1.2) A))');
    p(ppo,'假设优势为 +0.5，概率比升到 1.4，裁剪后用于目标的是 1.2 × 0.5 = 0.6。继续把这次动作的概率推高，裁剪项不再增加收益。Critic 单独拟合 A + V旧。');
    const amp=section('amp-training','为同一个环境接上 AMP');
    code(amp,rig('train','--envs 16 --iterations 60 --style 0.3 --policy "$W/build/amp.pt"')+'\n'+rig('play','--policy "$W/build/amp.pt"'));
    p(amp,'Expert.sample() 读取 100 Hz 的 demo.npz，按名字取关节角与角速度。专家一对样本取 t 和 t+0.02 秒，各按文件时间线插值。策略侧在一次 env.step 前后各取一帧。两侧都按 [髋角偏差, 膝角偏差, 两轴速度/5] 排列，拼起来是 [B,8]。相位只进 Actor 和 Critic，D 看不到它。');
    code(amp,'L_D = ½ mean((D专家 − 1)²) + ½ mean((D策略 + 1)²) + 2 mean(‖∇专家 D‖²)\nr_style = max(0, 1 − (D策略 − 1)² / 4)\nr_PPO = 0.7 r_task + 0.3 r_style');
    p(amp,'先在 no_grad 下打分、混合奖励并算 GAE，再用真实专家窗口与已采集的策略窗口更新 D。若 D=0，风格项是 0.75；任务奖励是 0.6 时，传给 PPO 的数是 0.645。导出的 amp.pt 只含确定性 Actor 和 tanh，部署侧继续使用相同特征、动作缩放与 PD。');
    refs(amp,[['可直接运行的 PPO＋AMP 实现',pkg+'training.py'],['比较天工、智元等四种实现','read.html?course=ppo-amp#frameworks']]);
    const full=section('nvidia','复现 NVIDIA 人形 Walk');
    p(full,'先运行注册好的普通人形 PPO 任务熟悉训练入口，再运行另一项官方 AMP Walk。两者使用各自的任务和奖励，这里用它们检查安装与数据路径；算法消融应在上面的同一台架或下方同一人形任务里做。首次获取官方资产和动作需要可访问对应的资源。');
    code(full,taskCommand('train',three?'Isaac-Humanoid-Direct':'Isaac-Humanoid-Direct-v0','PPO','--num_envs 64 --max_iterations 3 '+silent)+'\n'+taskCommand('train',official,'AMP','--num_envs 64 '+silent)+'\n'+taskCommand('play',official,'AMP','--num_envs 1'+(three?' --viz kit':'')+' --checkpoint /绝对路径/agent.pt'));
    p(full,'第一条短跑只检验能否完成更新。第二条会根据 Walk 的 YAML 写训练日志与 checkpoint；回放前把命令里的路径换成这次运行实际生成的 .pt。沿 __init__.py 的任务名进入环境，再看 _get_observations、collect_reference_motions 和 Walk 的 YAML。');
    p(full,'官方人形有 28 个动作。一帧由 28 个关节角、28 个角速度、根高度 1、根朝向 6、根线速度 3、根角速度 3、四个末端相对根的位置 12 组成，共 81 维。两帧送 D 是 162 维。物理步为 1/60 秒，decimation=2，策略为 30 Hz。');
    p(full,three?'3.0 的 Walk YAML 使用 task_reward_scale=0、style_reward_scale=2。环境返回常数任务奖励，训练信号由动作先验提供。机器人要响应速度指令时，需要定义有区分度的任务奖励并设置其权重。':'该标签的 Walk YAML 使用 task_reward_weight=0、style_reward_weight=1，并另设 discriminator_reward_scale。环境的 _get_rewards() 返回常数 1。复现自然步态后，若想跟踪速度，需要同时改环境奖励与 YAML 中的任务权重。');
    refs(full,[['任务注册',gh+taskPath+'__init__.py'],['环境和参考动作采样',gh+taskPath+'humanoid_amp_env.py'],['Walk 的 skrl 配置',gh+taskPath+'agents/skrl_walk_amp_cfg.yaml']]);
    const custom=section('your-humanoid','用自己的浮动人形注册新任务');
    p(custom,'先拿自己的 URDF 重新转换 USD。这次保留自由基座和位置驱动。把动作重定向到该机器人的骨架，用正运动学生成刚体状态；专家数据和 USD 必须描述同一套关节、根和末端。以下约定 $W/my_robot.urdf 与 $W/walk_retargeted.npz 是你准备的文件。');
    code(custom,python+' scripts/tools/convert_urdf.py "$W/my_robot.urdf" "'+(three?'$W/build/my_usd':'$W/build/my_robot.usd')+'" --joint-target-type position '+silent+'\ncp -n "$W/robot.example.json" "$W/robot.json"');
    p(custom,'编辑 robot.json。usd 填转换器打印的主文件，root 填实际浮动根 link，key_bodies 按右手、左手、右脚、左脚填四个保留的刚体。kp、kd 可用标量或逐关节正则映射；按关节辨识和目标控制周期填写。模板的限高、参考速度和增益仅用于展示字段。');
    code(custom,'fps                     标量，Hz\ndof_names / body_names  Unicode 名字数组\ndof_positions           [T,J]，rad\ndof_velocities          [T,J]，rad/s\nbody_positions          [T,B,3]，m，世界系\nbody_rotations          [T,B,4]，单位四元数\nbody_linear_velocities  [T,B,3]，m/s，世界系\nbody_angular_velocities [T,B,3]，rad/s，世界系');
    p(custom,three?'此路线要求提交给 Lab 3.0 的四元数为 xyzw，robot.json 中同样填写 xyzw。单位姿态是 [0,0,0,1]。转换 wxyz 数据要真实重排数组最后一维，不能只改清单。':'此路线要求提交给 Lab 2.x 的四元数为 wxyz，robot.json 也填 wxyz。单位姿态是 [1,0,0,0]。先用已知绕 z 轴转 90° 的姿态检查方向；四元数单位长度正确仍可能表示错误朝向。');
    code(custom,python+' "$W/humanoid_task.py" "$LAB" "$W/robot.json"\n'+taskCommand('train','Notes-Humanoid-AMP-v0','AMP','--num_envs 16 --max_iterations 3 '+silent)+'\n'+taskCommand('train','Notes-Humanoid-AMP-v0','AMP','--num_envs 256 '+silent));
    p(custom,'生成器从当前标签的 NVIDIA 源码派生 notes_amp 目录。__init__.py 负责注册；humanoid_amp_env_cfg.py 绑定资产、维数和跌倒高度；humanoid_amp_env.py 将速度奖励设为 exp(−4(vx−v目标)²)，把关节目标限制到软限位，并按控制周期取专家历史；walk.yaml 将任务和风格权重设为 0.6、0.4。速度取世界 x，适用于固定朝向前行的第一课。');
    p(custom,'若机器人有 23 个独立转轴，四个末端下每帧为 2×23+25=71 维，两帧为 142 维。先用一个环境回放专家、检查脚底高度、躯干朝向和左右摆臂，再看 16 个环境能否重置和完成更新。要继续做全向行走，把 vx、vy、yaw 命令送入 Actor，同时在机体坐标系计算跟踪误差，并补上横移、原地转向和停走的专家片段。');
    refs(custom,[['人形任务生成器',pkg+'humanoid_task.py'],['机器人清单示例',pkg+'robot.example.json'],['下一步：MuJoCo 对齐',course('mujoco','closed-loop')]]);
  }else{
    await renderMujoco();
  }
  async function renderTrace(s){
    const {traceLab}=await import('./sim-trace.js');
    await traceLab(s,version);
  }
  async function renderMujoco(){
    const install=section('mj-install','安装并从 URDF 建 MJCF');
    p(install,'MuJoCo 的 CPU 物理步进可以在没有显示器的 Linux 环境运行。这里用独立 Python 3.12 环境；已经下载课程包时直接进入 sim_workshop。第一条 prepare 命令只需 mujoco 和 NumPy，训练与策略推理再用 PyTorch。');
    code(install,getKit+'\ncd "$W"\npython3.12 -m venv ".venv-mj-'+version+'"\nsource ".venv-mj-'+version+'/bin/activate"\npython -m pip install "mujoco=='+version+'" numpy\npython mujoco_leg.py prepare --out build\npython -m pip install torch --index-url https://download.pytorch.org/whl/cpu');
    p(install,'prepare() 先用 MjModel.from_xml_path 读同一份 bench_leg.urdf，然后用 mj_saveLastXML 写 MJCF，在 worldbody 之外增加两个 motor 并设置 0.005 秒步长。输出是 build/bench_leg.xml 和用于 AMP 的 demo.npz。打开 XML 查 thigh 的质量 0.8、髋轴 0 1 0、股骨长 0.30 m。');
    refs(install,[['本版本 Python 手册','https://mujoco.readthedocs.io/en/'+version+'/python.html'],['本版本 XML 参考','https://mujoco.readthedocs.io/en/'+version+'/XMLreference.html'],['转换与控制源码',pkg+'mujoco_leg.py']]);
    const drive=section('motor','给髋关节一次可解释的输入');
    p(drive,'MjModel 保存结构、索引与参数，MjData 保存每个世界此刻的状态。本例用两个 hinge 和两个 gear=1 的 motor。通过 joint(name).qposadr、joint(name).dofadr 找角度和速度，通过 actuator(name).id 写 ctrl；actuator 顺序可以和关节顺序不同。手工写入 qpos 后调用 mj_forward()，再读取派生的刚体位置和传感器。');
    code(drive,'python mujoco_leg.py step --out build\nhead -n 4 build/MujocoLeg_step.csv\n# 有桌面时可打开观察窗\npython mujoco_leg.py step --out build --viewer');
    p(drive,'程序起始髋为 0、膝为 0.45 rad，0.50 秒将髋目标升至 0.20 rad。每个物理步按当前反馈重新算 τ=Kp(q目标−q)−Kd·dq，再把有限力矩写入 motor.ctrl。若选 XML 的 position 执行器，ctrl 的输入是位置目标；两种路径只选一条。');
    const trace=section('trace','拖动阶跃记录');
    p(trace,'曲线来自所选 MuJoCo 版本的真实 CPU 仿真。圆点标记当前采样时刻，角度、速度和右侧腿形对应 CSV 同一行。目标变化发生在步首，因此本行的关节角还来不及变化。');
    await renderTrace(trace);
    const sim=section('closed-loop','导入 Actor，做闭环对照');
    p(sim,'在 Isaac Lab 完成台架训练后，将那次导出的 amp.pt 放在 build 目录。play 加载确定性 Actor，使用相同六维输入和相位初值，用同一份 REST、SCALE 和 PD 生成关节目标。NVIDIA 全身 skrl checkpoint 包含模型和预处理器，需要用它自身的加载器导出策略；本命令读取课程台架的 TorchScript Actor。');
    p(sim,'如果手头还没有 Isaac 检查点，可以先用包里的 mj_reference_actor.pt 熟悉回放。它来自 3.3.7 的 8 个并行台架、60 轮 PPO＋AMP 训练。');
    code(sim,'python mujoco_leg.py play --out build --policy mj_reference_actor.pt\n# 换成 Isaac Lab 导出的台架策略\npython mujoco_leg.py play --out build --policy build/amp.pt\nhead -n 4 build/MujocoLeg_play.csv');
    p(sim,'只有 CPU 也可以完整运行这一课。以下两次训练从同一随机种子起步，各自保存模型。用同一个评估初始态回放，比较关节跟踪误差、风格项对混合奖励的贡献以及力矩饱和。');
    code(sim,'python mujoco_leg.py train --out build --envs 8 --style 0 --iterations 60 --policy build/mj_ppo.pt\npython mujoco_leg.py train --out build --envs 8 --style 0.3 --iterations 60 --policy build/mj_amp.pt\npython mujoco_leg.py play --out build --policy build/mj_amp.pt');
    p(sim,'种子 7、8 个环境、60 轮的 3.3.7 CPU 实验中，纯 PPO 最后一批的任务奖励均值为 0.8282；PPO＋AMP 为 0.8069，风格贡献为 0.2262，混合奖励为 0.7910。两组应先比相同的任务指标，再观察风格差异。一次种子的末批数值只用来核对计算。');
    p(sim,'核对 IsaacLeg_step.csv 和 MujocoLeg_step.csv 时，第一行的状态与目标应一致。第一帧目标不同先查动作顺序和缩放；目标相同但随后响应不同，查惯量、阻尼和力矩限制。两边阶跃都通过后，再对照 play 的第一行目标，最后比较五秒闭环趋势。两种积分器在接触时允许出现轨迹偏差。');
    const biped=section('free-base','换浮动基座并检查落地');
    p(biped,'全身仿真把机器人挂在 worldbody 下可移动的根 body，根内放 freejoint，并在 worldbody 下单独放地面 plane。若 URDF 编译时已将固定根融合进世界，先保留或重建承载根惯量的 body，再挂 freejoint 和子树。台架示例只为固定根写了驱动，直接给其中一个腿关节加 freejoint 会改变拓扑。');
    code(biped,'<worldbody>\n  <geom name="floor" type="plane" size="4 4 0.1"/>\n  <body name="pelvis" pos="0 0 0.85">\n    <freejoint name="base_free"/>\n    <!-- 在这里放入真实骨盆的惯量、碰撞体和腿部子树 -->\n  </body>\n</worldbody>');
    p(biped,'这是一段结构示意。freejoint 的 qpos 是 xyz 和 wxyz 共 7 个数，qvel 是平移与转动共 6 个数。脚踝的 qpos 下标不能照搬给 qvel。模型初始脚底应在地面上方很小的间隙，每个控制步记录 data.ncon、接触的 geom 名、脚底是否穿地和基座高度。需要接触力时对有效接触索引调用 mj_contactForce，并注明结果所在的接触坐标系。');
    p(biped,'从静置落地、零动作站立、逐轴阶跃开始，再读取同一姿态构造策略观测，最后才启动全身闭环。关节反馈用 rad 和 rad/s；若 Actor 需要机体系重力和角速度，明确旋转方向，用直立与绕单轴 90° 两个姿态比对。');
    h(biped,'实做一次落地接触试验');
    code(biped,'python free_contact.py --out build\n# 使用自己已经带地面的浮动 MJCF 时，替换根关节名\npython free_contact.py --xml /绝对路径/humanoid.xml --root-joint base_free --seconds 0.6');
    p(biped,'课程脚本保留根 body 的质量，再加自由关节和地面。两关节台架现在 nq=9、nv=8。三个版本的无驱动落地试验都在 0.135 s 首次检测到地面与小腿承力接触。脚本打印的是单接触点的峰值法向力；估算整足载荷时，还需把各接触力转到同一坐标系后求和。');
    refs(biped,[['自由基座和接触力代码',pkg+'free_contact.py'],['官方仿真循环','https://mujoco.readthedocs.io/en/'+version+'/programming/simulation.html'],['策略导出与输入对齐','read.html?course=export-policy'],['训练自己的浮动人形',course('isaac-lab','your-humanoid')]]);
  }
}
