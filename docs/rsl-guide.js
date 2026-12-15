const versions = {
  '3.1.2': {lab: '2.3.2', label: 'Isaac Lab 2.3.2', mae: '0.0554'},
  '2.3.1': {lab: '2.1.0', label: 'Isaac Lab 2.1.0', mae: '0.0563'},
  '2.3.3': {lab: '2.2.0', label: 'Isaac Lab 2.2.0', mae: '0.0563'},
  '5.5.1': {lab: '3.0.0', label: 'Isaac Lab 3.0.0', mae: '0.0549'},
  '5.5.2': {label: 'mjlab 的训练实现', mae: '0.0549'},
  '6.1.0': {label: '上游 PPO 接口', mae: '0.0549'},
};
const defaultVersion = '3.1.2';
const github = 'https://github.com/';
const labRepo = github + 'isaac-sim/IsaacLab/blob/v';
const unitree = github + 'unitreerobotics/unitree_rl_lab/blob/4960b84732b0c2ec593dccbfe963fda1bcd7b1e3/';
const beyond = github + 'HybridRobotics/whole_body_tracking/blob/9db915838b17785c6fec90c91fe80b95b147e1bd/';
const mjlab = github + 'mujocolab/mjlab/blob/447b0edb93844cc6ea25ff1a0aab8dd8ee173730/';

function examplesFor(version, major) {
  const extras = major === 2;
  const sample = 'action = torch.zeros(env.num_envs, env.num_actions, device=env.device)';
  const probe = extras
    ? ['obs, extras = env.get_observations()', 'print(obs.shape, extras["observations"]["critic"].shape)', sample,
       'next_obs, reward, done, extras = env.step(action)', 'print(next_obs.shape, reward.shape, done.shape)']
    : ['obs = env.get_observations()', 'print(obs.batch_size, obs["policy"].shape)', sample,
       'next_obs, reward, done, extras = env.step(action)', 'print(next_obs["policy"].shape, reward.shape, done.shape)'];
  let config;
  if (major < 5) {
    config = ['cfg["policy"] = {"class_name": "ActorCritic", "actor_hidden_dims": [32, 32],',
      '                 "critic_hidden_dims": [32, 32], "activation": "elu", "init_noise_std": 0.6}',
      extras ? 'cfg["empirical_normalization"] = False' : 'cfg["obs_groups"] = {"policy": ["policy"], "critic": ["policy"]}'];
  } else {
    config = ['cfg["obs_groups"] = {"actor": ["policy"], "critic": ["policy"]}',
      'cfg["actor"] = {"class_name": "MLPModel", "hidden_dims": [32, 32],',
      '                "distribution_cfg": {"class_name": "GaussianDistribution", "init_std": 0.6}}',
      'cfg["critic"] = {"class_name": "MLPModel", "hidden_dims": [32, 32]}'];
  }
  const command = 'python rsl_joint.py --version ' + version;
  return {
    install: ['python3 -m venv .venv-rsl-' + version, 'source .venv-rsl-' + version + '/bin/activate',
      'python -m pip install torch --index-url https://download.pytorch.org/whl/cpu',
      'python -m pip install "rsl-rl-lib==' + version + '"',
      'python -c "from importlib.metadata import version; import rsl_rl; print(version(\'rsl-rl-lib\'), rsl_rl.__file__)"'],
    run: [command + ' --iterations 40', 'tensorboard --logdir runs/joint/' + version],
    probe: ['import torch', 'env = runner.env', ...probe],
    config,
    runner: ['from pathlib import Path', 'from rsl_rl.runners import OnPolicyRunner',
      'from rsl_joint import ' + (extras ? 'ExtraJoint' : 'GroupedJoint') + ', training_config', '',
      'env = ' + (extras ? 'ExtraJoint' : 'GroupedJoint') + '(num_envs=64)',
      'cfg = training_config(' + major + ')', 'out = Path("runs/first-update/' + version + '")',
      'out.mkdir(parents=True, exist_ok=True)',
      'runner = OnPolicyRunner(env, cfg, log_dir=str(out), device="cpu")',
      'runner.learn(num_learning_iterations=1)', 'runner.save(str(out / "first.pt"))'],
    restore: ['CKPT=runs/joint/' + version + '/joint.pt', command + ' --resume "$CKPT" --iterations 0',
      command + ' --resume "$CKPT" --iterations 10 --out runs/continued'],
    inference: ['import torch', 'env = runner.env', 'policy = runner.get_inference_policy(device="cpu")',
      'with torch.inference_mode():', extras ? '    obs, _ = env.get_observations()' : '    obs = env.get_observations()',
      '    action = policy(obs)', '    obs, reward, done, extras = env.step(action)'],
  };
}

function labExample(lab) {
  if (lab === '3.0.0') return [
    'uv run isaaclab train --rl_library rsl_rl --task Isaac-Velocity-Flat-G1 --num_envs 64 --max_iterations 2 physics=isaacsim_physx',
    'uv run isaaclab play --rl_library rsl_rl --task Isaac-Velocity-Flat-G1 --num_envs 4 --checkpoint latest physics=isaacsim_physx',
  ];
  return ['./isaaclab.sh -i rsl_rl',
    './isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/train.py \\',
    '  --task Isaac-Velocity-Flat-G1-v0 --num_envs 64 --headless --max_iterations 2 --run_name g1_smoke',
    './isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/play.py \\',
    '  --task Isaac-Velocity-Flat-G1-Play-v0 --num_envs 4 --load_run ".*g1_smoke"'];
}

function external(anchor, href) {
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
}

function addProjects(parent, lab, modern, isMjlab) {
  const train = modern ? 'source/isaaclab_rl/isaaclab_rl/entrypoints/backends/train_rsl_rl.py' : 'scripts/reinforcement_learning/rsl_rl/train.py';
  const isaac = ['Isaac Lab · G1 平地速度跟踪', '任务注册表把环境配置和 PPO 配置绑到同一个任务名。训练入口取得向量环境和 agent 配置，创建 runner，再调用 learn()。沿三处文件读一遍，就能找到改奖励与改学习率的不同位置。',
    [['训练入口', labRepo + lab + '/' + train], ['版本依赖', labRepo + lab + '/' + (modern ? 'pyproject.toml' : 'source/isaaclab_rl/setup.py')]]];
  const g1 = ['Unitree RL Lab · G1 全身步态', '打开训练脚本，依次找 RslRlVecEnvWrapper、OnPolicyRunner 和 runner.learn()。项目直接用 RSL-RL 更新策略，机器人及速度任务由 Unitree 的任务包提供。脚本对分布式训练检查 2.3.1 这个最低版本；这是条件检查，不能用来推断任意新版都兼容。',
    [['G1 任务与命令', unitree + 'README.md#L70-L86'], ['创建 runner', unitree + 'scripts/rsl_rl/train.py#L179-L204']]];
  const mimic = ['BeyondMimic · G1 动作跟踪', '同为 PPO，输入目标已从期望速度变成参考动作。MotionOnPolicyRunner 继承上游 OnPolicyRunner，重写 save()，先保存训练状态，再按项目条件导出带动作信息的策略。要改跟踪奖励，继续看任务配置；要改导出的内容，才读这个子类。仓库文档标注 Isaac Lab 2.1.0。',
    [['训练入口', beyond + 'scripts/rsl_rl/train.py#L125-L155'], ['MotionOnPolicyRunner.save()', beyond + 'source/whole_body_tracking/whole_body_tracking/utils/my_on_policy_runner.py#L24-L41']]];
  const mujoco = ['mjlab · 对照 MuJoCo 训练入口', 'mjlab 在这里锁定 rsl-rl-lib 5.5.2。它把 MuJoCo 环境包成相同的向量接口，再由 MjlabOnPolicyRunner 训练。两个仿真后端都能返回同形状的观测，但比较策略前仍要核对每列所代表的物理量。',
    [['固定依赖', mjlab + 'pyproject.toml#L49'], ['调用 learn()', mjlab + 'src/mjlab/scripts/train.py#L145-L179'], ['Runner 子类', mjlab + 'src/mjlab/rl/runner.py']]];
  for (const [title, body, refs] of (isMjlab ? [mujoco, isaac, g1, mimic] : [isaac, g1, mimic])) {
    const card = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = title;
    const description = document.createElement('p');
    description.textContent = body;
    const links = document.createElement('div');
    links.className = 'related-cards';
    for (const [label, url] of refs) {
      const a = document.createElement('a');
      a.textContent = label;
      external(a, url);
      links.append(a);
    }
    card.append(heading, description, links);
    parent.append(card);
  }
}

function bindBatch(form) {
  const selects = [...form.querySelectorAll('select')];
  function update() {
    const [n, t, m, e] = selects.map(select => Number(select.value));
    const batch = n * t;
    const bar = form.querySelector('.rsl-samples');
    bar.replaceChildren(...Array.from({length: m}, () => document.createElement('i')));
    form.querySelector('output').textContent = '每轮采集 ' + n + ' × ' + t + ' = ' + batch.toLocaleString('zh-CN') +
      ' 条转移。每个小批次 ' + batch / m + ' 条，共执行 ' + m + ' × ' + e + ' = ' + m * e + ' 次优化器更新。';
  }
  selects.forEach(select => select.addEventListener('change', update));
  update();
}

export async function renderRslGuide({section, link}) {
  const requested = new URLSearchParams(location.search).get('version');
  const version = Object.hasOwn(versions, requested) ? requested : defaultVersion;
  const {lab, label, mae} = versions[version];
  const major = Number(version[0]);
  const labVersion = lab || '2.3.2';
  const modern = labVersion === '3.0.0';
  const origin = github + 'leggedrobotics/rsl_rl/blob/v' + version + '/';
  const g1 = modern ? 'source/isaaclab_tasks/isaaclab_tasks/core/velocity/config/g1/' :
    'source/isaaclab_tasks/isaaclab_tasks/manager_based/locomotion/velocity/config/g1/';
  const repo = labRepo + labVersion + '/';
  const refs = {labInstall: modern ? repo + 'README.md' : 'https://isaac-sim.github.io/IsaacLab/v' + labVersion + '/source/setup/installation/index.html',
    labG1: repo + g1 + '__init__.py', labPPO: repo + g1 + 'agents/rsl_rl_ppo_cfg.py',
    labWrapper: repo + 'source/isaaclab_rl/isaaclab_rl/rsl_rl/vecenv_wrapper.py'};
  const paths = {env:'rsl_rl/env/vec_env.py', runner:'rsl_rl/runners/on_policy_runner.py', ppo:'rsl_rl/algorithms/ppo.py',
    storage:'rsl_rl/storage/rollout_storage.py', model:major <= 3 ? 'rsl_rl/modules/actor_critic.py' : 'rsl_rl/models/mlp_model.py',
    example:major === 2 ? 'config/dummy_config.yaml' : major === 3 ? 'config/example_config.yaml' : 'tests/runners/test_on_policy_runner.py'};
  const data = {
    match: lab ? '当前组合：Isaac Lab ' + lab + ' 的依赖文件指定 rsl-rl-lib==' + version + '。下面的任务名、命令和源码来自这一版。' :
      (version === '5.5.2' ? '5.5.2 是下文 mjlab 案例锁定的版本。' : '6.1.0 是本讲义收录的上游版本，PPO 的 update() 分别返回损失和统计量。') +
      '单关节练习可独立使用这个版本。运行 Isaac Lab 的 G1 示例，请按项目的依赖选择对应讲义。',
    result: '这版脚本在 CPU 上以种子 7 跑了 40 轮，误差从 0.6502 rad 降到 ' + mae + ' rad。换种子或 PyTorch 版本，数值会有波动。',
    envTitle: major === 2 ? '2.x 的额外观测放在哪里' : '用 TensorDict 给一组观测起名',
    envNote: major === 2 ? 'get_observations() 返回 (obs, extras)。Actor 输入是第一个张量；本例把 Critic 的输入放在 extras["observations"]["critic"]。step() 返回四项，第一项是下一帧 Actor 观测，最后一项是新的 extras。' :
      'get_observations() 直接返回 TensorDict。policy 是环境提供的一组特征，而 batch_size 是并行环境数。step() 返回下一帧 TensorDict、奖励、结束标志和 extras。若加一组仿真真值，可以单独命名 privileged，只在 Critic 的分组中引用。',
    cfgTitle: major <= 3 ? '一个 ActorCritic，两套网络参数' : '分别配置 actor 和 critic',
    cfgNote: major === 2 ? 'policy 字典描述 ActorCritic，actor_hidden_dims 和 critic_hidden_dims 分开指定两张网络。empirical_normalization 位于 runner 顶层。如果训练时打开它，回放要经 runner 取策略，才能带上 Actor 的归一化。' :
      major === 3 ? 'obs_groups 左侧 policy、critic 是网络要读的集合，右侧列表是环境提供的观测组。两个集合都读 policy，所以这个练习不依赖特权信息。网络仍由一个 ActorCritic 配置描述；归一化可分别由 actor_obs_normalization、critic_obs_normalization 控制。' :
      'obs_groups 左侧写 actor 和 critic，右侧 policy 是环境给出的张量名。Actor 的 distribution_cfg 给出高斯探索分布，init_std 指定起始标准差。Critic 只回归一个数。把旧版的 policy 配置整段复制过来，会缺少构造这两张网络所需的字段。',
    updateNote: major === 6 ? '在 6.1.0，PPO.update() 返回 (loss_dict, stats_dict)。自定义训练日志或回调时分别读取两项。PPO 走 OnPolicyRunner；本版的 OffPolicyRunner 服务于另一类算法，不能直接拿 PPO 的 rollout 配置替换。' :
      '本版 PPO.update() 返回损失字典。读日志时先把价值误差与策略目标分开，再看平均回合回报和固定轨迹误差。单次 surrogate loss 的正负不足以判断机器人走得好坏。',
    exportNote: major >= 5 ? '需要导出时，本版 OnPolicyRunner 提供 export_policy_to_jit() 和 export_policy_to_onnx()。先保存 Python 回放的一帧输入与动作，再送入导出模型逐维比较。' :
      '此版本的检查点用于 Python 训练和回放。要交给机器人运行时，使用与环境适配器匹配的导出函数。先在仿真中保存一帧观测和策略输出，用它核对导出的模型。',
    projectNote: '下面的链接指向具体版本或提交。任务注册、环境适配、更新策略和导出检查点各有入口；读源码时从你要改变的那一步开始。',
  };
  const response = await fetch('rsl-guide.html?v=inline1', {signal: AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('RSL-RL 讲义暂时无法载入');
  const template = document.createElement('template');
  template.innerHTML = await response.text();
  const chapters = template.content;
  const code = examplesFor(version, major);
  code.isaac = labExample(labVersion);
  chapters.querySelectorAll('[data-fill]').forEach(node => { node.textContent = data[node.dataset.fill]; });
  chapters.querySelectorAll('[data-code]').forEach(pre => {
    const snippet = document.createElement('code');
    snippet.textContent = code[pre.dataset.code].join('\n');
    pre.append(snippet);
    pre.className = 'rsl-code';
  });
  chapters.querySelectorAll('[data-src]').forEach(a => external(a, origin + paths[a.dataset.src]));
  chapters.querySelectorAll('[data-ref]').forEach(a => external(a, refs[a.dataset.ref]));
  chapters.querySelector('.rsl-combination').textContent = 'Isaac Lab ' + labVersion + ' ＋ RSL-RL ' + (lab ? version : defaultVersion);
  if (!lab) {
    const replacement = document.createElement('p');
    replacement.append(link('打开 Isaac Lab 2.3.2 ＋ RSL-RL 3.1.2 的 G1 训练与回放命令', 'read.html?course=rsl-rl&version=3.1.2#isaac-entry'));
    chapters.querySelector('.rsl-lab-entry').replaceWith(replacement);
  }
  addProjects(chapters.querySelector('.rsl-projects'), labVersion, modern, version === '5.5.2');
  bindBatch(chapters.querySelector('.rsl-batch'));
  document.title = 'RSL-RL ' + version + ' 入门 · 具身智能笔记';
  document.querySelector('#back').href = './#training-chain';
  document.querySelector('#eyebrow').textContent = '常用训练库 · 强化学习';
  document.querySelector('#readerTitle').textContent = '用 RSL-RL 训练第一个控制策略';
  document.querySelector('#originalTitle').textContent = 'Isaac Lab 中的 PPO';
  const selector = document.createElement('select');
  selector.id = 'rsl-version';
  for (const [number, info] of Object.entries(versions)) selector.add(new Option(number + ' · ' + info.label, number));
  selector.value = version;
  const caption = document.createElement('label');
  caption.htmlFor = selector.id;
  caption.textContent = 'RSL-RL 版本';
  document.querySelector('#readingMeta').append(caption, selector, link('本版源码', github + 'leggedrobotics/rsl_rl/tree/v' + version));
  selector.addEventListener('change', () => {
    const next = new URL(location.href);
    next.searchParams.set('version', selector.value);
    next.hash = '';
    location.assign(next.href);
  });
  document.querySelector('#lead').textContent = (requested && requested !== version ? '此版本尚未收录，当前显示 ' + version + '。' : '') +
    '从 G1 的训练入口出发，用一个可以在 CPU 上跑完的关节任务看清观测、采样、更新和回放。当前讲义适配 ' + label + '。';
  for (const chapter of [...chapters.children]) {
    const heading = chapter.querySelector('h2');
    const destination = section(chapter.id, heading.textContent);
    heading.remove();
    destination.append(...chapter.childNodes);
  }
}
