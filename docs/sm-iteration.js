import {mountXuandun} from './sm-xuandun.js?v=2';
import {poseFromFrame,RAD} from './b93-model.js?v=8';

// One successful learning event, after replay warm-up. Code excerpts from
// luckyeven/supermimic, 23875f3, Apache-2.0. Common indentation removed.
// Copyright 2026 The SuperMimic Authors. See the license link in the player.
const base='https://github.com/luckyeven/supermimic/blob/23875f311aa9ce45a14c4616f986a43e614c99d6/';
const files=['runners/supermimic_runner','learners/wm_learner','learners/policy_learner','envs/world_model_env','learners/learner_utils'];
const stages=['采集','动力学','想象','反传','估值'];
const fmt=n=>n.toLocaleString('en-US');
const pad=n=>String(n).padStart(2,'0');
export function iteration(envs=1096){
 const B=envs>=1024?1024:256;
 const states=[],count=[0,0,0];
 // One readout per call, not a one-to-one trace of CUDA kernels.
 function add(stage,frame,title,tensor,flow,desc,file,ln,src,ms=3200,step=-1){
  if(step>=0)count[step]++;
  states.push({stage,frame,title,tensor,flow,desc,file:files[file]+'.py',ln,src,ms,step,count:[...count]});
 }
 add(0,95,'参考目标与关节指令',`actions  [${envs}, 31]`,['目标 + 观测','Actor','动作'],
  `L01 第 95 帧的左膝参考角为 37.35°。每个环境提供 710 维目标和 103 维观测。Actor 通过前向推理输出 31 个关节指令。`,0,463,'actions = self.policy_learner.actor(actor_td)');
 add(0,95,'仿真器前进 20 毫秒',`curr_states  [${envs}, 75]`,['动作','刚体仿真','下一状态'],
  '推进仿真前保存本次原始动作和上一次动作。推进后，用第 95 帧目标计算姿态跟踪奖励，再切换到下一帧目标。',0,330,'next_obs, rewards, dones, extras = self.env.step(actions)');
 add(0,96,'记录动作执行前的状态',`raw_actions  [${envs}, 31]`,['状态 + 动作','经验池','可抽样记录'],
  `这次写入 ${fmt(envs)} 条记录，每个环境增加一行。记录包括执行前的状态、动作和仿真条件。同一回合的下一行提供动作执行后的状态。随后用新样本更新归一化统计。`,0,347,'self.replay_buffer.insert(TensorDict(fields, batch_size=[self.env.num_envs]))');
 add(0,96,'学习调度与采样条件',`每拍平均学习 ${Number((envs/(2*B)).toFixed(4))} 次`,['重放比例','检查缓存','允许学习'],
  `按稳定期计算，${envs} × 8 ÷ (2 × ${B} × 8) ≈ ${Number((envs/(2*B)).toFixed(4))}。调度器根据累计比例分配学习次数，经验池不足 8 行时跳过本次学习。以下演示一次已满足调度与采样条件的迭代。`,0,538,'for _ in range(should_train(step)):\n  if self.replay_buffer.num_transitions < self.cfg.wm.horizon:\n    continue');
 add(1,80,'从经验池抽两个批次',`state  [2, ${B}, 8, 75]`,['经验池','连续 8 行','两批窗口'],
  `每批抽 ${fmt(B)} 段。每段来自同一环境，前七行不能出现回合结束。举例用 L01 的 80–87 帧和 88–95 帧，实际两批各自随机抽取。`,1,98,'batches = torch.stack([td.select("state", "action", "sim_ctx") for td in data])');
 for(let n=1;n<=2;n++){
  const start=72+n*8;
  for(let k=1;k<=7;k++){
   add(1,start+k,`第 ${n} 批 · 第 ${k} / 7 次预测`,`actions[:, ${k-1}]  [${B}, 31]`,['日志动作','动力学','预测状态'],
   k===1?'起点来自仿真日志。72 个状态量、31 个处理过的动作量和 35 个仿真条件拼成 138 列。网络输出 37 个速度增量，再积分得到姿态。':
   k===7?'第 8 行提供最后一个监督目标。执行第 8 行动作需要第 9 行作为对照，已超出窗口范围。每个窗口产生 7 次预测。':
   '状态输入来自上一次预测，动作输入来自采集日志。此阶段不调用 Actor。画面只标出窗口所在的参考帧。',1,156,'for k in range(actions.shape[1] - 1):\n  aux, rep_state = self.dynamics(rep_state, actions[:, k], aux, sim_ctx)',k===1||k===7?2700:460);
  }
  add(1,start+7,`第 ${n} 批 · 计算状态误差`,`pred_rep_states  [${B}, 7, 72]`,['模型预测','对照仿真','状态损失'],
  '把预测和日志中后七行的仿真状态逐项比较。位置、旋转和速度按各自尺度换算后，合计 74 个误差分量。此处的监督目标是仿真结果，图上的参考动作只标示时间。',1,183,'loss_state = (group_mse * weights * widths).sum() / widths.sum()');
  add(1,start+7,`动力学权重更新 ${n} / 2`,'loss_state  标量',['状态损失','反传','动力学'],
   n===1?'七次预测共用同一组动力学参数。对整批损失执行一次反向传播，裁剪梯度范数后写入新参数。第二批使用更新后的模型。':`两批共比较 ${fmt(2*B*7)} 次状态转移。随后固定动力学参数，通过预测轨迹计算策略梯度。`,1,129,'_optimize_step(self.optimizers, loss_state, self._all_params, max_norm=1.0)',3000,0);
 }
 add(2,95,'重新抽取想象起点',`start["state"]  [${B}, 75]`,['经验池','独立采样','起点'],
  `另抽 ${fmt(B)} 个起点。历史长度为 1，每个起点只需一行记录，与上一窗口独立采样。本例以第 95 帧为起点，在世界模型中推演。`,3,211,'if history_length == 1:\n  return buffer.sample(1, batch_size).squeeze(1)');
 for(let t=0;t<16;t++){
  const desc=t<4?'从本拍观测重新选动作。动力学网络预测下一状态，按跟踪误差和动作代价评分。图中为本次评分所用的参考姿态。':
   t<8?'每步奖励乘以时间折扣与此前累计的存活权重。终止概率参与求导，早期动作可通过该概率影响后续奖励的权重。':
   t<12?'保存 Critic 输入、奖励和终止概率的副本，并切断副本的梯度。用于优化 Actor 的回报保留原计算图。':
   '下一拍的观测由预测状态生成。连续 16 次推演对应 0.32 秒的运动。推演期间不调用刚体仿真器。';
  const [line,code]=t<4?[106,'with torch.autocast("cuda", torch.bfloat16, enabled=obs.is_cuda):\n  actions = self._rollout_actor(obs).float()\nnext_obs, reward, term_prob = self.wm_env.step(actions)']:t<8?[111,'ret = ret + cfg.gamma**t * survival * reward']:t<12?[110,'rollout.append(TensorDict(step, batch_size=reward.shape).detach())']:[115,'obs = next_obs'];
  add(2,95+t,`想象第 ${t+1} / 16 拍`,`reward  [${B}]  ·  γᵗ = ${(.99**t).toFixed(3)}`,['Actor','动力学','奖励 + 终止'],desc,2,line,code,t%4===0?2600:480);
 }
 add(3,111,'想象窗口的末端估值',`obs["critic"]  [${B}, 817]`,['末状态','Critic','末端估值'],
  '第 16 拍结束时，回合可能仍在继续。固定 Critic 参数，用末端状态估计后续回报。该估值乘以折扣和存活权重后计入总回报。',2,168,'self.critic.requires_grad_(False)\nvalue = self.critic(obs["critic"]).clamp(max=self._v_max).squeeze(-1)');
 add(3,111,'策略损失与平均回报',`ret  [${B}] → loss  标量`,['逐拍奖励','加末端估值','负回报'],
  '当前配置仅包含运动跟踪任务，辅助损失为零。策略损失等于各起点想象回报的负平均值。最小化损失等价于最大化平均回报。',2,116,'ret = ret + self._bootstrap(obs, survival, term_prob)\nloss = (-ret + aux_loss).mean()');
 for(let k=16;k>0;k--){
  add(3,94+k,`反向传播 · 回到第 ${k} 拍`,'loss.backward()  ·  参数未改',['损失梯度','动力学','Actor'],
   '动力学参数固定时，下一状态对动作的导数仍参与反向传播。所有时刻共用一组策略权重，调用一次 backward 即可累加各时刻对策略梯度的贡献。',4,49,'loss.backward()',k===16||k===1?2200:155);
 }
 add(3,95,'写入新的策略权重','Actor  ·  梯度裁剪 1.0 / 0.1',['累积梯度','裁剪','Actor'],
  '先把梯度总范数限制在 1.0，再把各元素限制在 ±0.1。优化器写回 Actor 参数。动力学和 Critic 的参数保持不变。',2,118,'grad_norm = _optimize_step(\n  self.actor_optimizers, loss, self.actor_params, 1.0, cfg.grad_clip_value\n)',3200,1);
 add(4,null,'固定想象记录，倒推价值目标',`steps["critic"]  [16, ${B}, 817]`,['想象副本','GAE','价值目标'],
  '按时间逆序计算 16 拍的优势，再分别加上对应时刻的旧估值。下一拍的贡献受终止概率影响。得到的价值目标在五轮拟合中保持不变。',2,54,'delta = rewards[t] + not_done * gamma * next_value - values[t]\nadvantage = delta + not_done * gamma * lam * advantage\nreturns[t] = advantage + values[t]');
 add(4,null,'样本展平与随机排列',`obs  [${16*B}, 817]`,['展平','随机排列','4 个小批'],
  `将时间维与起点维合并，打乱 ${fmt(16*B)} 行。分成四份，每份 ${fmt(4*B)} 行。Critic 重新允许求导。此时一个批次混有多个时刻，不再对应单个姿态。`,2,188,'obs, returns = steps["critic"].flatten(0, 1), returns.flatten(0, 1)\nperm = torch.randperm(len(returns) // 4 * 4, device=returns.device)\nself.critic.requires_grad_(True)');
 for(let i=0;i<20;i++){
  add(4,null,`价值拟合 · 第 ${1+Math.floor(i/4)} 轮第 ${i%4+1} 批`,`returns[idx]  [${4*B}, 1]`,['估值误差','反传','Critic'],
  '比较本批估值与固定目标，取误差平方的平均值，每个小批更新一次 Critic。五轮都复用同一排列，Actor 和动力学参数保持不动。',2,194,'loss = (returns[idx] - self.critic(obs[idx])).pow(2).mean()\n_optimize_step(\n  self.critic_optimizers, loss, self.critic.parameters(), max_norm=1.0\n)',i===0||i===19?2350:370,2);
 }
 add(4,null,'学习计数加一，回到采集','local.updates  +1',['动力学 ×2','策略 ×1','价值 ×20'],
  `这次学习共完成 23 次网络更新。下一次采集用新策略驱动 ${fmt(envs)} 台仿真机器人。对相同观测，新策略可能输出不同的动作。`,0,565,'local.updates += 1');
 return states;
}

// L01 reference at 50 Hz. Extracted from motions/data/L01.bin, clips[0].frames[80:112].
// Each row stores 31 joint angles in degrees, pelvis offset in mm and RPY in degrees.
// Keep this short window with the lesson so stepping doesn't require the full motion pack.
const rows=[
 [-32.695777,7.454095,-0.74713,45.685291,-10.635093,-3.999828,22.468505,2.875811,1.055982,35.154434,-15.433605,-5.669599,4.064452,-1.283926,0.9,12.637338,9.361787,-11.436749,-26.999999,0,-2,0,-4.037338,-10.165231,14.563251,-32.210834,0,-2,0,0,-1.8,-28.648966,-87.185688,-36.091142,1.28467,2.399749,-2.270343],
 [-34.179786,7.514319,-0.54884,46.441444,-10.172853,-3.710632,22.659497,2.947144,1.32392,35.612282,-15.675984,-5.614866,4.584627,-1.241362,0.9,13.704362,9.192905,-11.236682,-26.999999,0,-2,0,-5.104362,-10.21477,14.763317,-32.877727,0,-2,0,0,-1.8,-27.269549,-86.13348,-37.234836,1.242081,2.399765,-2.564517],
 [-35.309015,7.537725,-0.293562,46.563835,-9.673075,-3.412849,22.861864,3.015862,1.590598,36.127842,-15.964242,-5.546759,5.102849,-1.188804,0.9,14.767383,9.027056,-11.037365,-26.999999,0,-2,0,-6.167382,-10.259115,14.962634,-33.542113,0,-2,0,0,-1.8,-25.545793,-84.889725,-38.555436,1.189492,2.399785,-2.857766],
 [-36.040835,7.523881,0.015259,46.068113,-9.146905,-3.113228,23.063126,3.081474,1.853365,36.682077,-16.2923,-5.465397,5.61258,-1.126674,0.9,15.812986,8.867248,-10.841315,-26.999999,0,-2,0,-7.212985,-10.29958,15.158684,-34.195615,0,-2,0,0,-1.8,-23.446927,-83.466172,-40.014439,1.127326,2.399807,-3.146392],
 [-36.365577,7.473495,0.368643,45.02054,-8.622713,-2.826675,23.25112,3.142456,2.109994,37.255332,-16.653046,-5.370168,6.107426,-1.055473,0.9,16.828053,8.71639,-10.65099,-26.999999,0,-2,0,-8.228053,-10.337463,15.349009,-34.830034,0,-2,0,0,-1.8,-20.953363,-81.863426,-41.568809,1.056084,2.39983,-3.426779],
 [-36.308801,7.389261,0.752901,43.535735,-8.098494,-2.568778,23.414385,3.196283,2.358782,37.828023,-17.038672,-5.25971,6.581352,-0.975773,0.9,17.800209,8.57717,-10.46871,-26.999999,0,-2,0,-9.200208,-10.373933,15.531288,-35.437631,0,-2,0,0,-1.8,-18.056193,-80.070347,-43.172412,0.976338,2.399855,-3.695514],
 [-35.930979,7.276971,1.150904,41.772184,-7.52356,-2.348756,23.542537,3.239579,2.59858,38.381203,-17.440849,-5.131996,7.02888,-0.888217,0.9,18.718215,8.451932,-10.296584,-26.999999,0,-2,0,-10.118216,-10.409918,15.703416,-36.011384,0,-2,0,0,-1.8,-14.75777,-78.065112,-44.777207,0.888732,2.39988,-3.949495],
 [-35.323624,7.146328,1.543778,39.923678,-6.839094,-2.166488,23.626587,3.268362,2.828759,38.896992,-17.850851,-4.984517,7.445244,-0.79351,0.9,19.572295,8.342552,-10.136445,-26.999999,0,-2,0,-10.972295,-10.445997,15.863555,-36.545183,0,-2,0,0,-1.8,-11.072653,-75.817429,-46.33563,0.79397,2.399904,-4.186021],
 [-34.600427,7.010651,1.912996,38.203178,-6.053802,-2.013663,23.659091,3.278338,3.04912,39.358873,-18.259729,-4.814509,7.826491,-0.692414,0.9,20.354341,8.250319,-9.989811,-26.999999,0,-2,0,-11.754341,-10.482285,16.010189,-37.033962,0,-2,0,0,-1.8,-7.027101,-73.291674,-47.80107,0.692815,2.399927,-4.402849],
 [-33.881707,6.884699,2.242889,36.814846,-5.290847,-1.876792,23.633998,3.26519,3.259781,39.751868,-18.658634,-4.619185,8.169536,-0.585743,0.9,21.058025,8.175808,-9.85787,-26.999999,0,-2,0,-12.458024,-10.518327,16.142129,-37.473765,0,-2,0,0,-1.8,-2.654793,-70.450328,-49.130015,0.586082,2.399948,-4.598225],
 [-33.272495,6.780317,2.523373,35.913544,-4.751568,-1.739971,23.546095,3.224831,3.461073,40.062567,-19.039408,-4.395925,8.472155,-0.474356,0.9,21.678778,8.118767,-9.741479,-26.999999,0,-2,0,-13.078778,-10.552978,16.258521,-37.861736,0,-2,0,0,-1.8,2.01225,-67.257404,-50.283127,0.474631,2.399966,-4.770878],
 [-32.839983,6.700957,2.752322,35.561404,-4.603048,-1.586786,23.390215,3.15356,3.653437,40.27894,-19.395205,-4.142393,8.732912,-0.35915,0.9,22.213665,8.07799,-9.641188,-26.999999,0,-2,0,-13.613666,-10.584293,16.358812,-38.19604,0,-2,0,0,-1.8,6.954872,-63.680902,-51.22643,0.359358,2.39998,-4.919985],
 [-32.60149,6.637565,2.936644,35.701371,-4.865874,-1.401623,23.160707,3.048083,3.83732,40.390184,-19.720831,-3.856554,8.951059,-0.241052,0.9,22.661145,8.0512,-9.557285,-26.999999,0,-2,0,-14.061145,-10.609417,16.442714,-38.475716,0,-2,0,0,-1.8,12.173617,-59.693594,-51.932626,0.241191,2.399991,-5.045104],
 [-32.524732,6.569867,3.09057,36.173706,-5.403118,-1.173293,22.851096,2.905562,4.01302,40.38641,-20.012816,-3.536737,9.126367,-0.121013,0.9,23.020753,8.035541,-9.489859,-26.999999,0,-2,0,-14.420754,-10.625075,16.510142,-38.70047,0,-2,0,0,-1.8,17.691423,-55.274095,-52.381568,0.121083,2.399998,-5.146093],
 [-32.51447,6.476688,3.229572,36.789776,-6.062801,-0.907487,22.452562,2.724089,4.18041,40.257856,-20.270145,-3.182132,9.258957,0,0.9,23.292731,8.030308,-9.438863,-26.999999,0,-2,0,-14.692731,-10.630307,16.561137,-38.870456,0,-2,0,0,-1.8,23.570475,-50.415795,-52.561097,0,2.4,-5.223001],
 [-32.449867,6.335533,3.369281,37.346054,-6.728208,-0.610353,21.955517,2.502163,4.338826,39.99504,-20.49281,-2.792331,9.349086,0.121013,0.9,23.477612,8.035541,-9.404197,-26.999999,0,-2,0,-14.877614,-10.625075,16.595802,-38.986006,0,-2,0,0,-1.8,29.88827,-45.117848,-52.467279,-0.121083,2.399998,-5.275958],
 [-32.299712,6.139079,3.513549,37.791222,-7.376144,-0.281842,21.35398,2.238074,4.486867,39.590054,-20.678726,-2.366809,9.396967,0.241052,0.9,23.575829,8.051199,-9.385782,-26.999999,0,-2,0,-14.97583,-10.609417,16.614218,-39.047392,0,-2,0,0,-1.8,36.678494,-39.371725,-52.104049,-0.241191,2.399991,-5.305064],
 [-32.064426,5.887862,3.660384,38.124429,-8.005057,0.0758,20.645546,1.933117,4.621256,39.036693,-20.823968,-1.908252,9.402573,0.35915,0.9,23.587329,8.077156,-9.383626,-26.999999,0,-2,0,-14.987329,-10.583459,16.616375,-39.054581,0,-2,0,0,-1.8,43.92817,-33.209808,-51.483922,-0.359358,2.39998,-5.310289],
 [-31.746641,5.586336,3.804955,38.343698,-8.609386,0.456251,19.831762,1.593215,4.736532,38.331489,-20.923383,-1.424117,9.365496,0.474356,0.9,23.511272,8.113203,-9.397886,-26.999999,0,-2,0,-14.911273,-10.547413,16.602113,-39.007043,0,-2,0,0,-1.8,51.576787,-26.72852,-50.626688,-0.474631,2.399966,-5.291386],
 [-31.351931,5.242665,3.939956,38.447811,-9.180748,0.849645,18.918535,1.228508,4.82567,37.47511,-20.971548,-0.925996,9.284829,0.585743,0.9,23.345803,8.159049,-9.428911,-26.999999,0,-2,0,-14.745803,-10.501567,16.571087,-38.903627,0,-2,0,0,-1.8,59.521132,-20.080237,-49.55893,-0.586082,2.399948,-5.247827],
 [-30.889029,4.86753,4.056663,38.438638,-9.710175,1.244157,17.915593,0.851762,4.881189,36.473265,-20.96413,-0.427737,9.159124,0.692414,0.9,23.087948,8.214324,-9.47726,-26.999999,0,-2,0,-14.487948,-10.446291,16.52274,-38.742465,0,-2,0,0,-1.8,67.63243,-13.448467,-48.31367,-0.692815,2.399927,-5.17878],
 [-30.369343,4.472327,4.146297,38.322842,-10.190605,1.628116,16.835125,0.476137,4.896324,35.336585,-20.899129,0.057021,8.986389,0.79351,0.9,22.733619,8.278585,-9.543696,-26.999999,0,-2,0,-14.133619,-10.38203,16.456303,-38.52101,0,-2,0,0,-1.8,75.779946,-7.015007,-46.928458,-0.79397,2.399904,-5.083105],
 [-29.805873,4.067197,4.201326,38.112473,-10.618905,1.992057,15.689822,0.112895,4.865903,34.079277,-20.777524,0.51726,8.764165,0.888217,0.9,22.277774,8.351315,-9.629167,-26.999999,0,-2,0,-13.677774,-10.309301,16.370833,-38.236109,0,-2,0,0,-1.8,83.85496,-0.927624,-45.44466,-0.888732,2.39988,-4.959403],
 [-29.211797,3.659415,4.216339,37.824324,-10.996943,2.330197,14.490782,-0.230311,4.786689,32.716893,-20.603168,0.946288,8.489663,0.975773,0.9,21.714693,8.431927,-9.734745,-26.999999,0,-2,0,-13.114692,-10.228689,16.265255,-37.884184,0,-2,0,0,-1.8,91.788874,4.723187,-43.906264,-0.976338,2.399855,-4.806084],
 [-28.599315,3.252739,4.18825,37.478372,-11.33135,2.640802,13.24604,-0.549952,4.657147,31.263958,-20.381945,1.342148,8.159963,1.055473,0.9,21.038386,8.519771,-9.861553,-26.999999,0,-2,0,-12.438385,-10.140844,16.138448,-37.461491,0,-2,0,0,-1.8,99.55901,9.910235,-42.358212,-1.056084,2.39983,-4.621492],
 [-27.980623,2.84852,4.115645,37.095208,-11.629825,2.925021,12.002183,-0.846558,4.477423,29.807919,-20.15498,1.704804,7.772265,1.126674,0.9,20.243108,8.614142,-10.010668,-26.999999,0,-2,0,-11.643108,-10.046474,15.989333,-36.964441,0,-2,0,0,-1.8,107.148216,14.649094,-40.845089,-1.127326,2.399806,-4.404034],
 [-27.371826,2.448219,3.997727,36.693682,-11.8945,3.184801,10.936733,-1.126561,4.251587,28.673868,-20.069339,2.021626,7.324176,1.188804,0.9,19.323949,8.714278,-10.18301,-26.999999,0,-2,0,-10.723949,-9.946337,15.81699,-36.389967,0,-2,0,0,-1.8,114.456908,18.959608,-39.409809,-1.189492,2.399785,-4.15235],
 [-26.791277,2.05347,3.834428,36.292227,-12.1249,3.422393,10.28194,-1.396226,3.987737,28.224695,-20.210229,2.258653,6.814015,1.241362,0.9,18.277467,8.818541,-10.379225,-26.999999,0,-2,0,-9.677466,-9.840406,15.620774,-35.735915,0,-2,0,0,-1.8,121.342139,22.86246,-38.092308,-1.242081,2.399765,-3.865485],
 [-26.261784,1.666467,3.626508,35.908155,-12.315015,3.640203,10.375451,-1.654961,3.699178,28.849541,-20.488884,2.368272,6.241121,1.283926,0.9,17.1023,8.923021,-10.599569,-26.999999,0,-2,0,-8.5023,-9.726465,15.400431,-35.001438,0,-2,0,0,-1.8,127.574579,26.373299,-36.928229,-1.28467,2.399749,-3.543058],
 [-25.800177,1.289476,3.375472,35.5604,-12.466414,3.839253,11.388613,-1.906359,3.399524,30.671842,-20.66003,2.330017,5.606128,1.316153,0.9,15.799749,9.02427,-10.843797,-26.999999,0,-2,0,-7.199749,-9.602825,15.156203,-34.187344,0,-2,0,0,-1.8,133.036495,29.497342,-35.948448,-1.316915,2.399736,-3.185419],
 [-25.413904,0.924862,3.083373,35.267945,-12.590111,4.01861,13.269984,-2.153579,3.095831,33.47949,-20.457426,2.162539,4.911194,1.337782,0.9,14.374244,9.11981,-11.111079,-26.999999,0,-2,0,-5.774244,-9.468817,14.888921,-33.296404,0,-2,0,0,-1.8,137.765439,32.224558,-35.177164,-1.338557,2.399727,-2.793783],
 [-25.102929,0.574744,2.752969,35.04721,-12.702163,4.176284,15.83236,-2.396925,2.787381,36.869884,-19.787418,1.914456,4.160162,1.348641,0.9,12.833665,9.208017,-11.399937,-26.999999,0,-2,0,-4.233665,-9.324666,14.600062,-32.333538,0,-2,0,0,-1.8,141.900585,34.538452,-34.632258,-1.349422,2.399723,-2.370313]
];
const knee=3; // left_knee_pitch in the B93 joint order
export function referencePose(frame){
 if(!Number.isFinite(frame)||frame<80||frame>111)throw RangeError('参考帧范围为 80–111');
 const whole=Math.floor(frame),t=frame-whole,i=whole-80,row=rows[i];
 // Adjacent RPY values stay well clear of the wrap boundary in this window.
 return poseFromFrame(t?row.map((v,j)=>v+t*(rows[i+1][j]-v)):row);
}
const x=frame=>28+(frame-80)*7;
const y=angle=>8+(47-angle)*3;
const path=rows.map((row,i)=>(i?'L':'M')+x(i+80)+' '+y(row[knee]).toFixed(2)).join(' ');
const trace=`<svg class="it-trace" viewBox="0 0 258 66" aria-hidden="true">
 <rect data-window x="${x(95)}" y="3" width="${x(110)-x(95)}" height="46" rx="4" fill="var(--nn-front)" opacity=".13"/>
 ${[47,35].map(v=>`<path d="M28 ${y(v)}H245" stroke="var(--rule)"/><text x="22" y="${y(v)+4}" text-anchor="end">${v}°</text>`).join('')}
 ${[80,95,111].map(f=>`<text x="${x(f)}" y="62" text-anchor="middle">${f}</text>`).join('')}
 <path d="${path}" fill="none" stroke="var(--nn-front)" stroke-width="2"/>
 <circle r="4.5" data-pin fill="var(--accent)" stroke="var(--book-bg)" stroke-width="1.5"/></svg>`;
// Modes describe the current operation, not whether old gradients remain in .grad.
export function modes({stage,ln,step}){
 const rest='待机';
 if(stage===0)return [rest,ln===466?'推理':rest,rest];
 if(stage===1)return [step===0?'更新':ln===163?'预测':ln===190?'算损失':'准备',rest,rest];
 if(stage===2)return ['冻结',ln===201?'准备':'选动作',rest];
 if(stage===3)return ['冻结',step===1?'更新':ln===49?'求梯度':'算回报',ln===168?'估值 · 冻结':'冻结'];
 return [rest,rest,step===2?'更新':ln===54?'算目标':ln===188?'准备':rest];
}
const glyph=`<svg viewBox="0 0 44 26" aria-hidden="true">
 <path d="M4 6L21 4L4 20L21 13L4 6L21 22L4 20M21 4L39 13L21 22M21 13H39" stroke="currentColor" stroke-width="1.3" fill="none" opacity=".6"/>
 <g fill="currentColor">${[[6,20],[4,13,22],[13]].map((nodes,i)=>nodes.map(y=>`<circle r="3" cx="${4+i*17.5}" cy="${y}"/>`).join('')).join('')}</g>
 </svg>`;
export function mount(root,{signal,go,option}){
 const el=document.createElement('section');
 el.className='it-b93';root.append(el);
 const q=s=>el.querySelector(s);
 el.innerHTML=`<div class="it-setup"><div>以左膝为例，逐帧查看常规训练的 16 步推演。翻腾专项将推演延长至 32 步。</div>
  <label>并行环境 <select data-env aria-label="并行环境数"><option value="1096">1,096 · 常规配置</option><option value="256">256 · 试跑配置</option></select></label></div>
 <div class="card it-deck">
 <div class="it-tabs" aria-label="跳到训练阶段">${stages.map((s,i)=>`<button type="button" data-stage="${i}"><small>0${i+1}</small>${s}</button>`).join('')}</div>
 <div class="it-stick"><div class="it-timeline"><input type="range" aria-label="训练步骤" min="1" step="1"><output></output></div>
 <div class="it-ctrl"><button data-prev>上一步</button><button class="primary" data-play>播放</button><button data-next>下一步</button><select data-speed aria-label="播放速度"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select><button data-again>重置</button></div></div>
 <div class="it-main">
 <figure><div class="it-body"></div>
 <figcaption><div class="it-reading"><b data-frame></b><span>左膝参考角 <strong data-angle></strong></span></div>
 ${trace}
 <label class="it-browse" hidden>查看第 95–110 帧的参考姿态<input type="range" min="95" max="110" step="1" value="95" aria-label="浏览估值窗口的参考帧"></label>
 </figcaption></figure>
 <div class="it-desc"><h3 data-title></h3>
 <div class="it-flow"></div>
 <div class="it-score" role="group" aria-label="网络状态和累计更新次数">${['动力学','Actor','Critic'].map((name,i)=>`<div><span>${name}</span><b></b><div class="it-tick">${'<i></i>'.repeat([2,1,20][i])}</div><div class="it-mode">${glyph}<span></span></div></div>`).join('')}</div>
 <p data-notes></p>
 <div class="it-python"><code data-shape></code><pre></pre><a data-line target="_blank" rel="noopener"></a></div>
 </div></div>
 <div class="it-end"><p>玄盾 B93 的 URDF 模型按 L01 第 80–111 帧的参考姿态运动。曲线表示左膝参考角，每帧相隔 20 毫秒。抽样顺序为教学示例，未运行训练或记录预测轨迹。分段条统计各网络的更新次数。</p>
 <button data-source>对照训练源码 ↗</button></div>
 </div>
 <div class="it-credit"><a href="${base}data/b93_all_v5/L01.npz">L01 数据</a> · <a href="${base}src/supermimic/scripts/train_b93.py#L223-L246">训练配置</a> · 源码节选省略公共缩进 © 2026 The SuperMimic Authors · <a href="${base}LICENSE">Apache 2.0</a></div>`;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const env=q('[data-env]'),slider=q('.it-timeline input'),speed=q('[data-speed]'),play=q('[data-play]');
 const tabs=[...el.querySelectorAll('[data-stage]')],counts=[...el.querySelectorAll('.it-score>div')];
 let states=iteration(+env.value),idx=0,playing=false,timer,raf,last;
 slider.max=states.length;
 if(option==='256'){env.value='256';states=iteration(256)}
 const showPose=mountXuandun(q('.it-body'),signal);
 const browse=q('.it-browse input'),pin=q('[data-pin]'),angle=q('[data-angle]'),label=q('[data-frame]');
 function setPose(frame,animate=false){
  cancelAnimationFrame(raf);
  // Critic batches mix time steps. Browsing the reference window never changes a batch.
  const mixed=frame==null;
  q('.it-browse').hidden=!mixed;
  frame=mixed?Number(browse.value):frame;
  const start=last??frame,begin=performance.now();
  if(last===frame)return;
  const duration=animate&&!reduced.matches&&!mixed&&Math.abs(frame-start)===1?
   Math.min(230,states[idx].ms/Number(speed.value)):0;
  function draw(now){
   const t=duration?Math.max(0,Math.min(1,(now-begin)/duration)):1;
   const f=t===1?frame:start+(frame-start)*t,pose=referencePose(f),degrees=pose.q[knee]/RAD;
   last=f;
   showPose(pose);
   label.textContent=t===1?'L01 · 第 '+frame+' 帧':'L01 · '+start+' → '+frame+' 帧';
   angle.textContent=degrees.toFixed(2)+'°';
   pin.setAttribute('cx',x(f));pin.setAttribute('cy',y(degrees));
   if(t<1)raf=requestAnimationFrame(draw);
  }
  draw(begin);
 }
 browse.oninput=()=>setPose(null);
 function draw(i,animate=false){
  idx=Math.max(0,Math.min(states.length-1,i));const state=states[idx];
  if(idx===states.length-1)playing=false;
  const {stage,title,flow,tensor,frame,src,file,ln,step,count}=state;
  tabs.forEach((tab,j)=>tab.setAttribute('aria-pressed',stage===j));
  el.dataset.phase=stage;
  el.dataset.op=step>=0?'write':stage===3&&ln===49?'back':'forward';
  q('[data-title]').textContent=title;
  q('.it-flow').innerHTML=flow.map(x=>`<b>${x}</b>`).join('<i></i>');
  q('[data-notes]').textContent=state.desc;
  const status=modes(state);
  counts.forEach((box,j)=>{
   box.querySelector('.it-mode span').textContent=status[j];
   box.classList.toggle('it-quiet',status[j]==='待机');
   box.classList.toggle('it-frozen',status[j].includes('冻结'));
   box.classList.toggle('it-change',step===j);
   box.querySelector('b').textContent=count[j]+' / '+[2,1,20][j];
   box.querySelectorAll('i').forEach((tick,n)=>tick.classList.toggle('it-lit',n<count[j]));
  });
  q('[data-shape]').textContent=tensor;
  const end=ln+src.split('\n').length-1;
  q('[data-line]').href=base+'src/supermimic/'+file+'#L'+ln+(ln===end?'':'-L'+end);
  q('[data-line]').textContent=file.split('/').pop()+' · L'+ln+' ↗';
  q('pre').textContent=src;
  q('pre').setAttribute('aria-label','源码，第 '+ln+' 行起');
  q('output').textContent=pad(idx+1)+' / '+states.length;
  slider.value=idx+1;slider.setAttribute('aria-valuetext',`第 ${idx+1} 步，${title}`);
  q('[data-prev]').disabled=!idx;q('[data-next]').disabled=idx===states.length-1;
  setPose(frame,animate);schedule();
 }
 function schedule(){
  clearTimeout(timer);
  el.classList.toggle('it-play',playing);
  play.textContent=playing?'暂停':idx===states.length-1?'重播':'播放';
  if(playing)timer=setTimeout(()=>draw(idx+1,true),states[idx].ms/+speed.value);
 }
 function seek(i){playing=false;draw(i)}
 play.onclick=()=>{playing=!playing;if(idx===states.length-1)draw(0);else schedule()};
 q('[data-again]').onclick=()=>seek(0);
 q('[data-next]').onclick=()=>seek(idx+1);
 q('[data-prev]').onclick=()=>seek(idx-1);
 tabs.forEach((tab,j)=>tab.onclick=()=>seek(states.findIndex(s=>s.stage===j)));
 slider.oninput=()=>seek(+slider.value-1);speed.onchange=schedule;
 env.onchange=()=>{states=iteration(+env.value);seek(idx)};
 q('[data-source]').onclick=()=>{playing=false;schedule();go('source','b93')};
 document.addEventListener('visibilitychange',()=>{if(document.hidden){playing=false;schedule()}},{signal});
 signal.addEventListener('abort',()=>{clearTimeout(timer);cancelAnimationFrame(raf)},{once:true});
 draw(0);
}
