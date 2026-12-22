import {tutorialListings} from './sim-listings.js?v=inline1';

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
const getKit='mkdir -p "$HOME/robot-course" && cd "$HOME/robot-course"\ngit clone --depth 1 --filter=blob:none --sparse https://github.com/luckyeven/luckyeven.github.io.git notes\ngit -C notes sparse-checkout set --no-cone /docs/examples/sim_workshop/ /docs/examples/sim_basics/ /docs/model/xuandun_b93.urdf /docs/model/meshes/\nexport W="$HOME/robot-course/notes/docs/examples/sim_workshop"';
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
  const {add,ready}=tutorialListings(link);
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
  function refs(s,entries){const bar=node('div',undefined,'related-cards');for(const [name,url] of entries)bar.append(link(name,url));s.append(bar);return bar;}
  const start=section('workshop',mj?'MuJoCo 版本与练习文件':'选择 Isaac Sim 与 Lab 版本');
  const label=node('label',mj?'MuJoCo 版本':'Isaac Sim / Isaac Lab');
  const select=node('select');select.id='sim-version';label.htmlFor=select.id;
  for(const [id,item] of Object.entries(versions))select.add(new Option(mj?'MuJoCo '+id:'Sim '+item.sim+' · Lab '+id,id));
  select.value=version;
  select.onchange=()=>{const url=new URL(location.href);url.searchParams.set('version',select.value);url.hash='workshop';location.assign(url);};
  const picker=node('div',undefined,'amp-picker');picker.append(label,select);start.append(picker);
  p(start,mj?mjVersions[version]:'本页命令使用 Linux x86_64、Python '+v.py+'、Isaac Sim '+v.sim+' 和 Isaac Lab v'+version+'。有现成工程时，以工程使用的 Lab Git 标签选择版本。');
  const focus=mj?['用 MuJoCo 验证屈膝','#mj-install']:key==='isaac-sim'?['导出教学机器人 USD','#urdf']:['配置教学机器人 AMP 任务','#your-humanoid'];
  const model=node('div',undefined,'amp-lab');
  h(model,'教学机器人 · 31 轴整机');
  p(model,'将三维模型的左膝从 0° 弯到 30°，记录足端位移，再用同一份 URDF 在本地核对。');
  const actions=refs(model,[['查看教学机器人左膝','./xuandun.html?joint=left_knee_pitch'],focus]);
  const urdf=link('下载 URDF 与网格（ZIP）','model/xuandun_b93.zip');
  urdf.download='xuandun_b93.zip';
  const kit=link('下载练习代码与台架策略（ZIP）','examples/sim_workshop.zip');
  kit.download='sim_workshop.zip';
  actions.append(urdf,kit);
  start.append(model);
  p(start,'安装章节的 Git 命令会取回模型和练习源码。也可以把模型包和练习包解压到同一目录，让 xuandun_b93 和 sim_workshop 并排，设置 W 为 sim_workshop 的绝对路径。两关节台架单独用于阶跃和策略对照。');
  refs(start,[['查看练习源码',src],['URDF 与 Isaac Sim',course('isaac-sim','workshop',mj?null:version)],['Isaac Lab 训练',course('isaac-lab','workshop',mj?null:version)],['MuJoCo 复现',course('mujoco','workshop',mj?version:null)]]);
  const cli=three?'uv run --extra isaacsim --extra skrl isaaclab':'./isaaclab.sh -p scripts/reinforcement_learning/skrl/';
  const python=three?'uv run --extra isaacsim --extra skrl python':'./isaaclab.sh -p';
  const silent=three?'--viz none':'--headless';
  const convertB93='export B93="$W/../../model/xuandun_b93.urdf"\n[ -f "$B93" ] || export B93="$W/../xuandun_b93/xuandun_b93.urdf"\nmkdir -p "$W/build"\n'+python+' scripts/tools/convert_urdf.py "$B93" "'+(three?'$W/build/usd':'$W/build/xuandun_b93.usd')+'" --joint-target-type position '+silent;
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
    p(install,'在同一个终端取回课程源码和教学机器人模型。已解压两个 ZIP 的读者设置好 W 后，从设置 LAB 的命令开始。保留 URDF 旁边的 meshes 目录和文件名大小写，导入器会按相对路径寻找外形。');
    code(install,getKit+'\n'+checkout);
    if(three){
      p(install,'3.0 从源码仓库用 uv 建独立环境。显式选择 isaacsim 和 skrl，这样使用的是下面课程要求的 Isaac Sim PhysX 与训练库。首次安装前需具备 uv、匹配的 NVIDIA 驱动并完成 Isaac Sim 的许可流程。');
      code(install,'uv sync --python 3.12 --extra isaacsim --extra skrl\nuv run --extra isaacsim --extra skrl isaaclab list_envs --keyword Humanoid');
    }else{
      p(install,'使用能运行 nvidia-smi 的 NVIDIA 主机和 Conda 终端。不同 Lab 标签分别建环境。安装完先运行空场景，看到窗口持续刷新后关掉窗口，再进行模型导入。首次启动按 Isaac Sim 的提示处理许可与扩展缓存。');
      code(install,'conda create -n leglab-'+version+' python='+v.py+' -y\nconda activate leglab-'+version+'\npython -m pip install --upgrade pip\npython -m pip install "isaacsim[all,extscache]=='+v.sim+'" --extra-index-url https://pypi.nvidia.com\npython -m pip install torch=='+v.wheel+' --index-url https://download.pytorch.org/whl/'+v.cuda+'\n./isaaclab.sh -i skrl\n./isaaclab.sh -p scripts/tutorials/00_sim/create_empty.py');
    }
    refs(install,[['对应版本的安装要求',book+(three?'isaaclab/installation.html':'setup/installation/pip_installation.html')],['官方关节示例',gh+'scripts/tutorials/01_assets/run_articulation.py']]);
    const asset=section('urdf','从教学机器人的 URDF 导出 USD');
    p(asset,'从骨盆 BASE_S 沿左腿向下读。left_knee_pitch 连接 L_HIP_Y_S 和 L_SHANK，仿真模型的转动范围为 0 到 3π/4 rad。关节轴在局部坐标中约为 (−0.10453, 0.99452, 0)，弯膝时左脚也会沿横向移动。');
    code(asset,convertB93);
    p(asset,'保留浮动基座和位置驱动，打开转换器输出的主 USD，检查 31 个转轴和左右脚。'+(three?'3.0 的输出参数是目录，主文件以终端显示的路径为准。':'2.x 的主文件是 build/xuandun_b93.usd。')+'查看左膝时，确认限位是 0° 到 135°，再检查脚部的简化碰撞体是否随小腿转动。深屈膝时外壳会干涉，放宽的限位只用于仿真研究。');
    refs(asset,[['在模型上选中左膝','./xuandun.html?joint=left_knee_pitch'],['在 Lab 使用整机 USD',course('isaac-lab','your-humanoid',version)],['用 MuJoCo 核对脚部位移',course('mujoco','mj-install')]]);
    h(asset,'对照实验 · 固定基座的双关节台架');
    p(asset,'下面的 bench_leg.urdf 只含髋、膝和三段刚体，外形和碰撞均用基本几何体。单独导出台架 USD，接下来用它复现两轴阶跃。');
    p(asset,'沿 base → hip_pitch → thigh → knee_pitch → shin 读 XML。thigh 长 0.30 m，质心在自身坐标 (0, 0, −0.15) m，质量 0.8 kg。沿 y 正方向转动悬垂的大腿时，脚端向 −x 偏。可以先用右手定则预测方向，再去视窗拖动髋关节验证。');
    p(asset,'visual 定义显示几何，collision 定义碰撞几何，inertial 提供质量、质心和惯量张量。给定力矩下的加速度还受其他连杆和接触约束影响。惯量单位是 kg·m²，转动限位和策略角度用 rad。换成带网格的 URDF 后，先把 xacro 展开成 URDF，并确认每个 mesh 路径从导入器所在的环境可读。检查尺寸时把 0.30 m 的大腿作为标尺。');
    add(asset,'读一个关节的四个字段','bench_leg.urdf','<joint name="hip_pitch"','</joint>',
      '以下四行定义了 base 和 thigh 之间的髋关节，包括连接对象、转轴和转角范围。',
      'origin 的 −0.05 m 是髋关节相对 base 的安装位置。axis 在关节局部坐标中表示方向。lower 和 upper 以 rad 给出可动范围，effort 以 N·m 给出力矩上限。把 axis 反号会翻转正转方向，改 origin 则会移动转动中心。');
    code(asset,'mkdir -p "$W/build"\n'+python+' scripts/tools/convert_urdf.py "$W/bench_leg.urdf" "'+(three?'$W/build/usd':'$W/build/bench_leg.usd')+'" --fix-base --joint-target-type none '+silent);
    p(asset,three?'3.0 的第二个参数是目录。转换器按 URDF 的 robot name 生成资产层，使用终端 Generated USD file 给出的主文件。这份 bench_leg 应位于 build/usd/bench_leg/bench_leg.usda。':'2.x 的第二个参数是完整的输出文件名。确认 build/bench_leg.usd 已生成；若转换器还生成材质或子层，保留整个目录。');
    p(asset,'在 Isaac Sim 通过 File → Open 打开生成的主 USD，展开 Stage 找刚体和 revolute joint，检查髋、膝的轴、上下限和 collision 显示。台架固定在世界坐标，允许腿悬空。导入走路的人形时去掉 --fix-base，增加地面，并把基座设在脚底刚好接近地面的高度。');
    add(asset,'在 Isaac Sim 里查导入后的转轴','inspect_joints.py',null,null,
      '先打开刚生成的主 USD。在 Isaac Sim 的 Window → Script Editor 粘贴整段并运行。它从当前 Stage 找出旋转关节，输出两端刚体、局部轴和角度限位。',
      '在输出中找髋和膝。台架髋的 ±0.9 rad 换算后约为 ±51.57°。USD 的 axis 枚举表示关节坐标系的轴，导入器还可能旋转该坐标系；检查方向时结合关节局部姿态和实际运动。',{standalone:true});
    refs(asset,[['URDF 转换脚本',gh+'scripts/tools/convert_urdf.py'],['台架 URDF',pkg+'bench_leg.urdf'],['USD 转轴和角度限位','https://openusd.org/release/api/class_usd_physics_revolute_joint.html']]);
    const step=section('bench','做单轴阶跃并读输出');
    add(step,'让两个关节接受外部力矩','isaac_leg.py','config = ArticulationCfg(','robot = Articulation(config)',
      '下面这段在 workshop() 中运行。每个 /World/Rig… 父节点下都生成同一条腿。UsdFileCfg 指定资产，actuators 描述这组关节怎样接收命令。',
      'stiffness 和 damping 为零，让本例手写的 PD 负责计算驱动力矩。替换自己的 USD 时，先看 prim_path 是否能匹配每个环境，再检查 robot.joint_names。');
    add(step,'当前版本的物理场景启动流程','isaac_leg.py',
      three?'from isaaclab.app import launch_simulation':'from isaaclab.app import AppLauncher',
      three?'workshop(args, cfg)':'app.close()',
      three?'这是 Lab 3.0 的启动分支。先配置 PhysX、设备和步长，再在 launch_simulation 的上下文中创建资产和仿真实例。':'这是 Lab 2.x 的启动分支。先创建 AppLauncher，再导入依赖 Kit 的仿真模块。程序退出时关闭 app。',
      'DT 来自 contract.py，值为 0.005 秒。这里建立 200 Hz 的物理时钟，下一段的控制循环才决定多久更换一次目标角。',{after:'if __name__ == "__main__":'});
    code(step,rig('step','--envs 1')+'\nhead -n 3 "$W/build/IsaacLeg_step.csv"');
    p(step,'第 25 个控制步将髋目标从 0 切到 +0.20 rad，膝目标保持 0.45 rad。CSV 每一行先记当前状态和即将施加的目标，下一行才是响应。若 target_hip 变化但 q_knee 先出现大幅运动，先查关节索引；两个关节间也存在真实动力学耦合，一点跟随运动属于正常现象。');
    p(step,'本例在每个 5 ms 物理步重新算外部 PD，四步内保持同一目标。USD drive 的 stiffness、damping 均设为零。以髋角 0、角速度 0 为例，阶跃瞬间 18 × 0.20 = 3.6 N·m，低于该轴 12 N·m 上限。若响应失真，依次检查方向、反馈单位、力矩限制和重复施加的驱动。');
    add(step,'从 CSV 对齐目标和反馈的时刻','training.py','for i in range(250):','phase += PERIOD * OMEGA',
      '先找 log.writerow，再找 env.step。代码在本步施力前记一行，所以目标刚跳变的那一行仍然是旧反馈。desired 用 rad，q 和 dq 分别用 rad、rad/s。',
      '把步号 25 乘以 0.02 s，目标应在 t=0.50 s 变成 0.20 rad。从下一行观察髋角和髋角速度。若要练习延迟同一个目标，把 25 改成 50，再用相同初态重跑，跳变应移到 1.00 s。');
    refs(step,[['在 Lab 单独运行四步力矩实验',course('isaac-lab','first-pulse',version)],['下一步：给这条腿写 PPO 与 AMP',course('isaac-lab','environment',version)],['用 MuJoCo 对照阶跃',course('mujoco','trace')]]);
  }else if(key==='isaac-lab'){
    p(start,'本章沿用上一章的 $W、$LAB 和 USD。若换了终端，重新设置目录并激活同一环境。教学机器人整机、NVIDIA 的 Walk 和双关节台架各自使用对应的观测、动作与检查点。');
    code(start,'export W="${W:-$HOME/robot-course/notes/docs/examples/sim_workshop}"\n[ -d "$W" ] || export W="$HOME/robot-course/sim_workshop"\nexport LAB="$HOME/robot-course/IsaacLab-'+version+'"\ncd "$LAB"'+(three?'':'\nconda activate leglab-'+version));
    const pulse=section('first-pulse','用一个 Python 文件推进四个物理步');
    p(pulse,'准备好上一章生成的固定基座 bench_leg USD 后，从页首完整源码中选 lab_pulse.py。使用 Git 取课程的读者已有该文件。手动复制时，将它放到与台架目录并列的 sim_basics 目录。在髋关节施加 1 N·m，逐步打印反馈。');
    code(pulse,''+python+' "$W/../sim_basics/lab_pulse.py" --usd "'+pathUsd+'"'+ext+' '+silent);
    add(pulse,'从创建关节系统到读回髋角','lab_pulse.py','def pulse(cfg, usd, lab3):','print(f"t=',
      'cfg 来自脚本末尾的启动入口，usd 是刚转换的主资产。sim.reset() 建立运行时句柄，随后按名字找髋关节，只在这一列写入力矩。点击文件名可以读到启动入口和参数处理。',
      '终端应依次打印 t=0.005、0.010、0.015、0.020 s。将 effort[0, hip] 改为 0 再从相同初态运行，对比四行髋角；保持资产、重力与步长相同，就能单独观察这次输入的影响。',{standalone:true});
    const env=section('environment','写出一次环境步');
    p(env,'在 isaac_leg.py 中先为每个并行环境创建一个 Xform 父节点，让同一个 USD 实例化在不同位置。每个并行环境的髋、膝顺序固定为 [hip_pitch, knee_pitch]。用资产给出的 joint_names 查索引，读状态时排成策略顺序，写力矩时排回资产顺序。');
    add(env,'先复位，再按策略顺序读状态','isaac_leg.py','def reset(self):','return pos[:, self.ids], vel[:, self.ids]',
      '类的构造函数已经用 JOINTS 的名字生成 self.ids。reset() 按这些列把髋、膝设回 0 和 0.45 rad，并把速度清零。批量张量第一维始终是环境编号。',
      three?'当前版本走 if self.lab3 分支：位置和速度分别写入仿真；tensors() 读取 joint_pos.torch 和 joint_vel.torch。调用 robot.reset() 后再开始下一段。':'当前版本走 else 分支：write_joint_state_to_sim(pos, vel) 一次写入两组状态，tensors() 直接返回张量。若复位姿态对调，先打印 JOINTS 和 self.ids。');
    add(env,'写完整的四个物理子步','isaac_leg.py','def step(self, targets):','return self.state()',
      'targets 是 [B,2] 的目标角。一个策略周期内保持 targets，循环里每 5 ms 刷新 q 和 dq。effort[:, self.ids] 把按策略顺序算出的两列力矩放回仿真器的关节槽。',
      (three?'当前版本用 set_effort_index。':'当前版本用 set_joint_effort_target。')+'接下来三行分别写缓冲、推进物理、刷新关节状态。试算 q髋=0、dq髋=0、目标=0.2 rad 的第一个子步，髋力矩为 3.6 N·m；第二个子步要用新的反馈再算。');
    p(env,'策略输出两个有界动作 a。目标角等于 [0, 0.45] + [0.55, 0.50] × a。外部 PD 根据当前 q、dq 得到力矩，分别限幅到 ±12 和 ±8 N·m。写入目标后依次 write_data_to_sim()、sim.step()、robot.update(dt)，执行四次才重新取策略动作。');
    p(env,'在 training.py 的 observe() 先写出 [q髋−0, q膝−0.45, dq髋/5, dq膝/5, sin φ, cos φ]。最后两项指明目标摆动的相位。因此 Actor 输入 [B,6]、输出 [B,2]；Critic 用同一观测输出 [B,1]。先在 B=1 时打印，再改成 B=16。');
    add(env,'用两个环境验证观测和动作的形状','lab_shapes.py',null,null,
      '把整段存为 lab_shapes.py，用已安装 PyTorch 的 Python 运行即可。第一行状态是静止台架，第二行有非零关节速度。逐列对应上文的六个观测量。',
      '第一行应为 [0,0,0,0,0,1]，批量形状 [2,6]。第二个动作 [0.2,−0.2] 变成目标角 [0.11,0.35] rad。把最后一个动作改成 0，再运行，膝目标应回到 0.45 rad。',{standalone:true});
    refs(env,[['Isaac 环境与版本分支',pkg+'isaac_leg.py'],['单位、轴序、力矩和周期',pkg+'contract.py']]);
    const ppo=section('ppo-training','把第一次 rollout 写进 PPO');
    code(ppo,rig('train','--envs 16 --iterations 60 --style 0 --policy "$W/build/ppo.pt"'));
    p(ppo,'打开 training.py 的 train()。每步从高斯分布采样 raw，存下 raw、旧 log_prob、观测、价值和奖励，再把 tanh(raw) 送给台架。更新时对保存的同一个 raw 求新概率；若拿下发给 PD 的目标关节角求概率，动作变换和单位都变了。');
    p(ppo,'每个环境收集 32 步。16 个环境合计 512 个样本，打散后每 128 个样本更新一次，重复 3 轮。先用 r = exp(−15‖q−q参考‖²) 学角度跟踪。循环末尾用最后状态的价值引导估值，从后往前计算 GAE；浮动人形若因摔倒真实终止，末端价值要置零。');
    add(ppo,'在策略分布采样，把实际动作交给环境','training.py','obs = observe(q, dq, phase)','z = torch.cat((before, frame(q, dq)), dim=-1)',
      '看 raw、raw.tanh() 和 target() 三个数值的区别。raw 用来计算本次采样的概率，tanh 后的动作进入 [−1,1]，target() 再换成关节目标角。env.step 返回运动后的 q、dq。',
      'z 先放步前的一帧，再放步后的一帧。若把 before 的计算移到 env.step 后，两帧会相同；这样的输入很难区分抬脚和落脚。');
    add(ppo,'倒过来计算每一步的优势','training.py','next_value = value(observe(q, dq, phase))','advantages = (adv.flatten()',
      '32 个时间步收集完整之后，r、v 和 adv 都是 [32,B]。从最后一帧起逐环境向前递推，最后才展平。末端估值来自这段台架轨迹真实到达的状态。',
      'returns 是给 Critic 的回归目标，advantages 是标准化后给 Actor 的权重。若在有跌倒终止的任务中沿用这几行，需要为真实终止屏蔽 bootstrap，并在回合边界切断 GAE 递推。');
    code(ppo,'δₜ = rₜ + γ V(sₜ₊₁) − V(sₜ)\nAₜ = δₜ + γλ Aₜ₊₁\nρ = exp(log π新(raw|s) − log π旧(raw|s))\nL_actor = −mean(min(ρ A, clip(ρ, 0.8, 1.2) A))');
    p(ppo,'假设优势为 +0.5，概率比升到 1.4，裁剪后用于目标的是 1.2 × 0.5 = 0.6。继续把这次动作的概率推高，裁剪项不再增加收益。Critic 单独拟合 A + V旧。');
    add(ppo,'对同一批旧动作更新 Actor 和 Critic','training.py','for _ in range(3):','ppo.step()',
      '每个 ids 是一个随机小批。分子用当前网络重新评价 raw[ids]，分母用 rollout 保存的 old_logp。sum(−1) 将髋和膝的对数概率合成一次动作的对数概率。',
      '第一次参数更新前，同一批样本的 ratio 应接近 1。发现 ratio 形状是 [B,B] 时，查旧概率和新概率是否一个是列向量、另一个是一维张量。');
    const amp=section('amp-training','为同一个环境接上 AMP');
    code(amp,rig('train','--envs 16 --iterations 60 --style 0.3 --policy "$W/build/amp.pt"')+'\n'+rig('play','--policy "$W/build/amp.pt"'));
    p(amp,'Expert.sample() 读取 100 Hz 的 demo.npz，按名字取关节角与角速度。专家一对样本取 t 和 t+0.02 秒，各按文件时间线插值。策略侧在一次 env.step 前后各取一帧。两侧都按 [髋角偏差, 膝角偏差, 两轴速度/5] 排列，拼起来是 [B,8]。相位只进 Actor 和 Critic，D 看不到它。');
    add(amp,'按相同物理间隔取两帧专家动作','training.py','def sample(self, count):','return torch.cat((at(times)',
      '构造函数里 offset=fps×PERIOD，单位是数据帧。100 Hz 动作库配 0.02 s 控制周期时，offset=2。times 可以是小数，at() 对两帧之间的角度和速度特征做线性插值。',
      '假设 times=10.5，第一帧取第 10、11 帧的中点，第二帧取第 12、13 帧的中点。拼接后的 [B,8] 要和策略侧的 z 完全同序。这里处理两根铰链的标量角度；推广到三维姿态时还需选合适的旋转插值。');
    add(amp,'先把风格分记进这一批奖励','training.py','task = torch.exp(-15','reward = (1 - args.style)',
      'q、ref 是 [B,2] 的实际角与参考角。先沿关节维平方求和得到每个环境的跟踪误差，再把判别器输出转换为风格分，逐环境混合。',
      '给定任务分 0.6、判别器输出 0、风格权重 0.3，传给 GAE 的 reward 应为 0.645。比较两次训练时要单独记录 task，不能直接拿 mixed 当作跟踪精度。');
    code(amp,'L_D = ½ mean((D专家 − 1)²) + ½ mean((D策略 + 1)²) + 2 mean(‖∇专家 D‖²)\nr_style = max(0, 1 − (D策略 − 1)² / 4)\nr_PPO = 0.7 r_task + 0.3 r_style');
    p(amp,'先在 no_grad 下打分、混合奖励并算 GAE，再用真实专家窗口与已采集的策略窗口更新 D。若 D=0，风格项是 0.75；任务奖励是 0.6 时，传给 PPO 的数是 0.645。导出的 amp.pt 只含确定性 Actor 和 tanh，部署侧继续使用相同特征、动作缩放与 PD。');
    add(amp,'分开更新判别器的参数','training.py','if expert is not None:','adversary.step()',
      'positive 从专家片段采样，z[ids] 来自在环境里实际发生的运动。回归目标分别为 +1 和 −1。autograd.grad 对专家输入求斜率，create_graph=True 保留这项惩罚对判别器权重的梯度。',
      '只改 --style 0，代码就跳过这一组判别器更新；PPO 仍然只用任务分训练。若两边特征的单位或轴序不同，D 可能很快学会区别两条数据管线，先用同一参考片段逐列核对。');
    refs(amp,[['可直接运行的 PPO＋AMP 实现',pkg+'training.py'],['比较天工、智元等四种实现','read.html?course=ppo-amp#frameworks']]);
    const full=section('nvidia','复现 NVIDIA 人形 Walk');
    p(full,'先运行注册好的普通人形 PPO 任务熟悉训练入口，再运行另一项官方 AMP Walk。两者使用各自的任务和奖励，这里用它们检查安装与数据路径；算法消融应在上面的同一台架或下方同一人形任务里做。首次获取官方资产和动作需要可访问对应的资源。');
    code(full,taskCommand('train',three?'Isaac-Humanoid-Direct':'Isaac-Humanoid-Direct-v0','PPO','--num_envs 64 --max_iterations 3 '+silent)+'\n'+taskCommand('train',official,'AMP','--num_envs 64 '+silent)+'\n'+taskCommand('play',official,'AMP','--num_envs 1'+(three?' --viz kit':'')+' --checkpoint /绝对路径/agent.pt'));
    p(full,'第一条短跑只检验能否完成更新。第二条会根据 Walk 的 YAML 写训练日志与 checkpoint；回放前把命令里的路径换成这次运行实际生成的 .pt。沿 __init__.py 的任务名进入环境，再看 _get_observations、collect_reference_motions 和 Walk 的 YAML。');
    p(full,'官方人形有 28 个动作。一帧由 28 个关节角、28 个角速度、根高度 1、根朝向 6、根线速度 3、根角速度 3、四个末端相对根的位置 12 组成，共 81 维。两帧送 D 是 162 维。物理步为 1/60 秒，decimation=2，策略为 30 Hz。');
    p(full,three?'3.0 的 Walk YAML 使用 task_reward_scale=0、style_reward_scale=2。环境返回常数任务奖励，训练信号由动作先验提供。机器人要响应速度指令时，需要定义有区分度的任务奖励并设置其权重。':'该标签的 Walk YAML 使用 task_reward_weight=0、style_reward_weight=1，并另设 discriminator_reward_scale。环境的 _get_rewards() 返回常数 1。复现自然步态后，若想跟踪速度，需要同时改环境奖励与 YAML 中的任务权重。');
    refs(full,[['任务注册',gh+taskPath+'__init__.py'],['环境和参考动作采样',gh+taskPath+'humanoid_amp_env.py'],['Walk 的 skrl 配置',gh+taskPath+'agents/skrl_walk_amp_cfg.yaml']]);
    const custom=section('your-humanoid','为教学机器人配置浮动人形任务');
    p(custom,'练习包的 robot.example.json 已填入教学机器人的根和末端名称。先把行走动作重定向到教学机器人的 31 个关节，再用正运动学计算刚体状态，保存为 $W/walk_retargeted.npz。这份专家动作需自行准备。随包的台架示例只有两个关节。');
    p(custom,'如果上一章已经导出了教学机器人 USD，直接执行最后一行，复制一份可编辑的清单。换其他人形时，用对应的 URDF 重新导出浮动基座和位置驱动。');
    code(custom,convertB93+'\ncp -n "$W/robot.example.json" "$W/robot.json"');
    p(custom,'编辑 robot.json。通过 ZIP 安装时把 urdf 改成 ../xuandun_b93/xuandun_b93.urdf。usd 填转换器打印的主文件。教学机器人的根为 BASE_S，四个末端依次取右腕 R_WRIST_Y_S、左腕 L_WRIST_Y_S、右脚 R_FOOT、左脚 L_FOOT。核对导入后保留的刚体名和动作文件中的名称。');
    p(custom,'模板中的增益、复位抬高量、跌倒高度和参考速度仅展示字段。按模型和控制周期设置 kp、kd，可用标量或逐关节正则映射。分轴检查限位和初始姿态后再启动训练。');
    code(custom,'fps                     标量，Hz\ndof_names / body_names  Unicode 名字数组\ndof_positions           [T,J]，rad\ndof_velocities          [T,J]，rad/s\nbody_positions          [T,B,3]，m，世界系\nbody_rotations          [T,B,4]，单位四元数\nbody_linear_velocities  [T,B,3]，m/s，世界系\nbody_angular_velocities [T,B,3]，rad/s，世界系');
    p(custom,three?'此路线要求提交给 Lab 3.0 的四元数为 xyzw，robot.json 中同样填写 xyzw。单位姿态是 [0,0,0,1]。转换 wxyz 数据要真实重排数组最后一维，不能只改清单。':'此路线要求提交给 Lab 2.x 的四元数为 wxyz，robot.json 也填 wxyz。单位姿态是 [1,0,0,0]。先用已知绕 z 轴转 90° 的姿态检查方向；四元数单位长度正确仍可能表示错误朝向。');
    code(custom,python+' "$W/humanoid_task.py" "$LAB" "$W/robot.json"\n'+taskCommand('train','Notes-Humanoid-AMP-v0','AMP','--num_envs 16 --max_iterations 3 '+silent)+'\n'+taskCommand('train','Notes-Humanoid-AMP-v0','AMP','--num_envs 256 '+silent));
    p(custom,'生成器从当前标签的 NVIDIA 源码派生 notes_amp 目录。__init__.py 负责注册；humanoid_amp_env_cfg.py 绑定资产、维数和跌倒高度；humanoid_amp_env.py 将速度奖励设为 exp(−4(vx−v目标)²)，把关节目标限制到软限位，并按控制周期取专家历史；walk.yaml 将任务和风格权重设为 0.6、0.4。速度取世界 x，适用于固定朝向前行的第一课。');
    p(custom,'教学机器人有 31 个独立转轴，四个末端下每帧为 2×31+25=87 维，两帧为 174 维。先用一个环境回放专家、检查脚底高度、躯干朝向和左右摆臂，再看 16 个环境能否重置和完成更新。要继续做全向行走，把 vx、vy、yaw 命令送入 Actor，同时在机体坐标系计算跟踪误差，并补上横移、原地转向和停走的专家片段。');
    add(custom,'在启动大批量训练前检查动作文件','humanoid_task.py','for name, shape in (','raise ValueError("参考四元数必须为单位四元数")',
      'checked_motion() 已取得总帧数 t、关节名 joints 和刚体名 bnames。这里逐项验证 NPZ 的形状和数值；body_rotations 的最后一维是 4，body_positions 的最后一维是 3。',
      '记录全部 32 个连杆、300 帧时，教学机器人的 dof_positions 应为 [300,31]，body_positions 应为 [300,32,3]。左右脚即便互换也可能通过形状检查，所以还要用已知的抬左脚片段回放。');
    refs(custom,[['人形任务生成器',pkg+'humanoid_task.py'],['教学机器人清单示例',pkg+'robot.example.json'],['用 MuJoCo 核对左右脚',course('mujoco','mj-install')]]);
  }else{
    await renderMujoco();
  }
  await ready();
  async function renderTrace(s){
    const {traceLab}=await import('./sim-trace.js?v=2');
    await traceLab(s,version);
  }
  async function renderMujoco(){
    const install=section('mj-install','在 MuJoCo 中验证教学机器人');
    p(install,'在独立的 Python 3.12 环境安装 MuJoCo。计算脚部位置只需要 CPU，使用 --viewer 观察整机时需要图形桌面。');
    code(install,'python3.12 -m venv ".venv-mj-'+version+'"\nsource ".venv-mj-'+version+'/bin/activate"\npython -m pip install "mujoco=='+version+'"');
    p(install,'已经解压两个 ZIP 的读者设置好 W，从 cd "$W" 开始。模型放在其他目录时，给 xuandun.py 加上 --urdf 和 URDF 文件的完整路径。');
    code(install,getKit+'\ncd "$W"\npython -m pip install numpy\npython xuandun.py\npython xuandun.py --side right --degrees 30\n# 有图形桌面时可选\npython xuandun.py --viewer');
    add(install,'固定骨盆，只转动一个膝关节','xuandun.py','def feet(','return np.stack(',
      '脚本按名称查找膝关节的 qpos 地址。把关节角从度换成弧度后写入，再调用 mj_forward 更新连杆位置。np.stack 将两脚在这一刻的坐标复制出来，便于和下一次计算比较。',
      '零位时固定 BASE_S。左膝弯曲 30° 后，L_FOOT 坐标原点相对零位移动约 (−267.1, −28.1, +75.5) mm，右脚保持不动。改为右膝，观察横向位移的符号。这里计算的是脚部坐标原点的位移，脚底离地高度还取决于碰撞体和地面。');
    refs(install,[['在三维模型里核对左膝','./xuandun.html?joint=left_knee_pitch'],['查看完整练习',pkg+'xuandun.py']]);
    h(install,'台架对照 · 从 URDF 建 MJCF');
    p(install,'以下练习用 bench_leg.urdf 复现双关节阶跃、PPO 和 AMP。prepare 只需要 MuJoCo 和 NumPy，做阶跃、训练与回放时再安装 PyTorch。');
    add(install,'用单个脚本推进四个物理步','mj_first_step.py',null,null,
      '在这个环境中，将下面整段存为 mj_first_step.py，执行 python mj_first_step.py。模型写在 Python 字符串里，这一步不需要网格、URDF、PyTorch 或实验包。',
      '本例关掉重力，给减速比为 1 的髋电机持续 1 N·m。在三个课程版本中，四步输出均为 t=0.020 s、q=0.009644 rad、dq=0.771542 rad/s。把 1.0 改为 −1.0，重新从初态运行，时间相同、方向反转。',{standalone:true});
    code(install,'cd "$W"\npython mujoco_leg.py prepare --out build\npython -m pip install torch --index-url https://download.pytorch.org/whl/cpu');
    p(install,'prepare() 先用 MjModel.from_xml_path 读同一份 bench_leg.urdf，然后用 mj_saveLastXML 写 MJCF，在 worldbody 之外增加两个 motor 并设置 0.005 秒步长。输出是 build/bench_leg.xml 和用于 AMP 的 demo.npz。打开 XML 查 thigh 的质量 0.8、髋轴 0 1 0、股骨长 0.30 m。');
    add(install,'把 URDF 编译成 MJCF，再创建两个 motor','mujoco_leg.py','model = mujoco.MjModel.from_xml_path(str(HERE','tree.write(path,',
      '先由编译器将 URDF 转换为 MJCF，再向 MJCF 添加 timestep 和 actuator。每个 motor 的 joint 是关节名，name 是写控制时要查的执行器名，两者用途不同。',
      '打开 build/bench_leg.xml，搜索 hip_pitch_motor，检查它绑定 hip_pitch、gear=1、控制范围为 −12 到 +12。若模型可以加载但写 ctrl 后没反应，先打印 model.nu；本台架应有两个执行器。');
    refs(install,[['本版本 Python 手册','https://mujoco.readthedocs.io/en/'+version+'/python.html'],['本版本 XML 参考','https://mujoco.readthedocs.io/en/'+version+'/XMLreference.html'],['转换与控制源码',pkg+'mujoco_leg.py']]);
    const drive=section('motor','髋关节的单轴输入试验');
    p(drive,'MjModel 保存结构、索引与参数，MjData 保存每个世界此刻的状态。本例用两个 hinge 和两个 gear=1 的 motor。通过 joint(name).qposadr、joint(name).dofadr 找角度和速度，通过 actuator(name).id 写 ctrl；actuator 顺序可以和关节顺序不同。手工写入 qpos 后调用 mj_forward()，再读取派生的刚体位置和传感器。');
    add(drive,'从名字查地址，复位后刷新派生量','mujoco_leg.py','self.model = mujoco.MjModel.from_xml_path(str(xml))','return self.state()',
      '一个 MjModel 可供多个独立的 MjData 使用。qadr 指向 qpos，vadr 指向 qvel，motors 指向 ctrl。按名字建立三张表，导入顺序改变后仍能写对轴。',
      'reset 先清空状态，再按 qadr 写入 REST。mj_forward 用这套新姿态重算派生量，时间仍是零。浮动基座占 7 个位置量和 6 个速度量，移植到人形时尤其要分开两套地址。');
    add(drive,'把目标角变成 MuJoCo 的力矩输入','mujoco_leg.py','def step(self, targets):','return self.state()',
      '外层逐个取环境，内层在同一目标上做四次反馈控制。np.clip 用每根轴各自的上限，mj_step 消耗的 ctrl 是这次物理步的命令。',
      '用同一个静止髋状态试算目标 1 rad：未经限幅得到 18 N·m，写进髋 motor 的是 12 N·m。这个结果可和 Isaac 页的力矩子步逐项对照。');
    code(drive,'python mujoco_leg.py step --out build\nhead -n 4 build/MujocoLeg_step.csv\n# 有桌面时可打开观察窗\npython mujoco_leg.py step --out build --viewer');
    p(drive,'程序起始髋为 0、膝为 0.45 rad，0.50 秒将髋目标升至 0.20 rad。每个物理步按当前反馈重新算 τ=Kp(q目标−q)−Kd·dq，再把有限力矩写入 motor.ctrl。若选 XML 的 position 执行器，ctrl 的输入是位置目标；两种路径只选一条。');
    const trace=section('trace','拖动双关节台架的阶跃记录');
    p(trace,'示例取自 MuJoCo 双关节台架仿真，每 20 ms 记录一次。先看 0.50 s 的髋关节。目标角已经跳到 0.20 rad，反馈角仍接近 −0.010 rad，因为这一帧记录在施力之前。点「下一帧」，观察反馈角和角速度的变化。');
    await renderTrace(trace);
    p(trace,'切到膝关节，再比较阶跃时刻和下一帧。膝目标角始终为 0.45 rad，反馈角却从约 0.430 rad 降到 0.408 rad。两段连杆相连，髋部加速会带动小腿，关节之间存在动力学耦合。');
    const sim=section('closed-loop','导入 Actor，做闭环对照');
    p(sim,'在 Isaac Lab 完成台架训练后，将那次导出的 amp.pt 放在 build 目录。play 加载确定性 Actor，使用相同六维输入和相位初值，用同一份 REST、SCALE 和 PD 生成关节目标。NVIDIA 全身 skrl checkpoint 包含模型和预处理器，需要用它自身的加载器导出策略；本命令读取课程台架的 TorchScript Actor。');
    p(sim,'如果手头还没有 Isaac 检查点，可以先用包里的 mj_reference_actor.pt 熟悉回放。它来自 3.3.7 的 8 个并行台架、60 轮 PPO＋AMP 训练。');
    add(sim,'从策略输出追到 CSV 里的一行','training.py','for i in range(250):','phase += PERIOD * OMEGA',
      'play 入口已经通过 torch.jit.load 加载课程 Actor，并在 inference_mode 中运行。每次先构造 obs，再由 Actor 得到有界动作；target() 用相同的 REST、SCALE 转成关节角。',
      '导出的 Actor 末层已经有 tanh，回放时再次 tanh 会缩小动作。在两台仿真器使用同一检查点时，先比较 t=0 的 target_hip 和 target_knee，再比较动力学响应。');
    code(sim,'python mujoco_leg.py play --out build --policy mj_reference_actor.pt\n# 换成 Isaac Lab 导出的台架策略\npython mujoco_leg.py play --out build --policy build/amp.pt\nhead -n 4 build/MujocoLeg_play.csv');
    p(sim,'只有 CPU 也可以完整运行这一课。以下两次训练从同一随机种子起步，各自保存模型。用同一个评估初始态回放，比较关节跟踪误差、风格项对混合奖励的贡献以及力矩饱和。');
    code(sim,'python mujoco_leg.py train --out build --envs 8 --style 0 --iterations 60 --policy build/mj_ppo.pt\npython mujoco_leg.py train --out build --envs 8 --style 0.3 --iterations 60 --policy build/mj_amp.pt\npython mujoco_leg.py play --out build --policy build/mj_amp.pt');
    p(sim,'种子 7、8 个环境、60 轮的 3.3.7 CPU 实验中，纯 PPO 最后一批的任务奖励均值为 0.8282；PPO＋AMP 为 0.8069，风格贡献为 0.2262，混合奖励为 0.7910。两组应先比相同的任务指标，再观察风格差异。一次种子的末批数值只用来核对计算。');
    p(sim,'比较两个仿真器时，先把关节设到同一初态，给两边施加相同的阶跃指令。首帧目标角不同，先核对动作顺序和缩放。目标相同但响应不同，再查惯量、阻尼和力矩限制。阶跃响应一致后，再比较策略闭环运行的首帧目标和前五秒轨迹。');
    const biped=section('free-base','换浮动基座并检查落地');
    p(biped,'全身仿真把机器人挂在 worldbody 下可移动的根 body，根内放 freejoint，并在 worldbody 下单独放地面 plane。若 URDF 编译时已将固定根融合进世界，先保留或重建承载根惯量的 body，再挂 freejoint 和子树。台架示例只为固定根写了驱动，直接给其中一个腿关节加 freejoint 会改变拓扑。');
    code(biped,'<worldbody>\n  <geom name="floor" type="plane" size="4 4 0.1"/>\n  <body name="pelvis" pos="0 0 0.85">\n    <freejoint name="base_free"/>\n    <!-- 在这里放入真实骨盆的惯量、碰撞体和腿部子树 -->\n  </body>\n</worldbody>');
    p(biped,'这是一段结构示意。freejoint 的 qpos 是 xyz 和 wxyz 共 7 个数，qvel 是平移与转动共 6 个数。脚踝的 qpos 下标不能照搬给 qvel。模型初始脚底应在地面上方很小的间隙，每个控制步记录 data.ncon、接触的 geom 名、脚底是否穿地和基座高度。需要接触力时对有效接触索引调用 mj_contactForce，并注明结果所在的接触坐标系。');
    p(biped,'从静置落地、零动作站立、逐轴阶跃开始，再读取同一姿态构造策略观测，最后才启动全身闭环。关节反馈用 rad 和 rad/s；若 Actor 需要机体系重力和角速度，明确旋转方向，用直立与绕单轴 90° 两个姿态比对。');
    h(biped,'落地接触试验');
    code(biped,'python free_contact.py --out build\n# 使用自己已经带地面的浮动 MJCF 时，替换根关节名\npython free_contact.py --xml /绝对路径/humanoid.xml --root-joint base_free --seconds 0.6');
    p(biped,'课程脚本保留根 body 的质量，再加自由关节和地面。两关节台架现在 nq=9、nv=8。三个版本的无驱动落地试验都在 0.135 s 首次检测到地面与小腿承力接触。脚本打印的是单接触点的峰值法向力；估算整足载荷时，还需把各接触力转到同一坐标系后求和。');
    add(biped,'找第一次真正承力的接触','free_contact.py','wrench = np.zeros(6)','mujoco.mj_step(model, d)',
      '每个物理步先用同一时刻的位姿算接触，再遍历 ncon。mj_contactForce 写入接触坐标系里的六维力和力矩。wrench[0] 是法向力，代码只记录超过阈值的第一个接触，以及单点峰值。',
      '把 first 中的两个 geom 名和时间一起读出来。接触点存在与接触点承力是两件事。自己的模型可能先发生自碰撞；要统计足底对地载荷，应按 geom 对筛选，并统一坐标系。');
    refs(biped,[['自由基座和接触力代码',pkg+'free_contact.py'],['官方仿真循环','https://mujoco.readthedocs.io/en/'+version+'/programming/simulation.html'],['策略导出与输入对齐','read.html?course=export-policy'],['训练自己的浮动人形',course('isaac-lab','your-humanoid')]]);
  }
}
