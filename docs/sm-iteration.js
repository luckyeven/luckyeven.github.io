// One successful learning event, after replay warm-up. Code excerpts from
// luckyeven/supermimic, d7666ed, Apache-2.0. Common indentation removed.
// Copyright 2026 The SuperMimic Authors. See the license link in the player.
const base='https://github.com/luckyeven/supermimic/blob/d7666ed23ac5bc009d5adeabf51d26eeb0d77ef0/';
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
  `L01 第 95 帧的左膝参考角为 37.35°。每个环境提供 710 维目标和 103 维观测。Actor 通过前向推理输出 31 个关节指令。`,0,466,'actions = self.policy_learner.actor(actor_td)');
 add(0,95,'仿真器前进 20 毫秒',`curr_states  [${envs}, 75]`,['动作','刚体仿真','下一状态'],
  '推进仿真前保存本次原始动作和上一次动作。推进后，用第 95 帧目标计算姿态跟踪奖励，再切换到下一帧目标。',0,333,'next_obs, rewards, dones, extras = self.env.step(actions)');
 add(0,96,'记录动作执行前的状态',`raw_actions  [${envs}, 31]`,['状态 + 动作','经验池','可抽样记录'],
  `这次写入 ${fmt(envs)} 条记录，每个环境增加一行。记录包括执行前的状态、动作和仿真条件。同一回合的下一行提供动作执行后的状态。随后用新样本更新归一化统计。`,0,350,'self.replay_buffer.insert(TensorDict(fields, batch_size=[self.env.num_envs]))');
 add(0,96,'学习调度与采样条件',`每拍平均学习 ${Number((envs/(2*B)).toFixed(4))} 次`,['重放比例','检查缓存','允许学习'],
  `按稳定期计算，${envs} × 8 ÷ (2 × ${B} × 8) ≈ ${Number((envs/(2*B)).toFixed(4))}。调度器根据累计比例分配学习次数，经验池不足 8 行时跳过本次学习。以下演示一次已满足调度与采样条件的迭代。`,0,541,'for _ in range(should_train(step)):\n  if self.replay_buffer.num_transitions < self.cfg.wm.horizon:\n    continue');
 add(1,80,'从经验池抽两个批次',`state  [2, ${B}, 8, 75]`,['经验池','连续 8 行','两批窗口'],
  `每批抽 ${fmt(B)} 段。每段来自同一环境，前七行不能出现回合结束。举例用 L01 的 80–87 帧和 88–95 帧，实际两批各自随机抽取。`,1,105,'batches = torch.stack([td.select("state", "action", "sim_ctx") for td in data])');
 for(let n=1;n<=2;n++){
  const start=72+n*8;
  for(let k=1;k<=7;k++){
   add(1,start+k,`第 ${n} 批 · 第 ${k} / 7 次预测`,`actions[:, ${k-1}]  [${B}, 31]`,['日志动作','动力学','预测状态'],
   k===1?'起点来自仿真日志。72 个状态量、31 个处理过的动作量和 35 个仿真条件拼成 138 列。网络输出 37 个速度增量，再积分得到姿态。':
   k===7?'第 8 行提供最后一个监督目标。执行第 8 行动作需要第 9 行作为对照，已超出窗口范围。每个窗口产生 7 次预测。':
   '状态输入来自上一次预测，动作输入来自采集日志。此阶段不调用 Actor。画面只标出窗口所在的参考帧。',1,163,'for k in range(actions.shape[1] - 1):\n  aux, rep_state = self.dynamics(rep_state, actions[:, k], aux, sim_ctx)',k===1||k===7?2700:460);
  }
  add(1,start+7,`第 ${n} 批 · 计算状态误差`,`pred_rep_states  [${B}, 7, 72]`,['模型预测','对照仿真','状态损失'],
  '把预测和日志中后七行的仿真状态逐项比较。位置、旋转和速度按各自尺度换算后，合计 74 个误差分量。此处的监督目标是仿真结果，图上的参考动作只标示时间。',1,190,'loss_state = (group_mse * weights * widths).sum() / widths.sum()');
  add(1,start+7,`动力学权重更新 ${n} / 2`,'loss_state  标量',['状态损失','反传','动力学'],
   n===1?'七次预测共用同一组动力学参数。对整批损失执行一次反向传播，裁剪梯度范数后写入新参数。第二批使用更新后的模型。':`两批共比较 ${fmt(2*B*7)} 次状态转移。随后固定动力学参数，通过预测轨迹计算策略梯度。`,1,136,'_optimize_step(self.optimizers, loss_state, self._all_params, max_norm=1.0)',3000,0);
 }
 add(2,95,'重新抽取想象起点',`start["state"]  [${B}, 75]`,['经验池','独立采样','起点'],
  `另抽 ${fmt(B)} 个起点。历史长度为 1，每个起点只需一行记录，与上一窗口独立采样。本例以第 95 帧为起点，在世界模型中推演。`,3,201,'if history_length == 1:\n  return buffer.sample(1, batch_size).squeeze(1)');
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
  `这次学习共完成 23 次网络更新。下一次采集用新策略驱动 ${fmt(envs)} 台仿真机器人。对相同观测，新策略可能输出不同的动作。`,0,568,'local.updates += 1');
 return states;
}

// Orthographic joint centres from L01.npz, frames 80–111. Forward kinematics
// using xuandun_b93.xml joint axes and offsets. First field is L knee in degrees.
// Torso shells, toe and head markers stylize the linkage, not collision geometry.
const pose=
[[45.69,[141.5,56.2],[140.0,43.5],[141.8,92.2],[126.8,84.3],[126.2,115.1],[115.6,142.6],[125.9,131.2],[108.8,166.7],[117.4,229.8],[104.7,237.6],[158.5,80.4],[167.5,110.2],[154.8,131.4],[149.3,130.6],[140.0,169.3],[149.8,232.5],[136.8,239.0]],[46.44,[141.3,56.4],[139.8,43.7],[141.5,92.4],[126.6,84.4],[126.6,115.2],[116.4,142.8],[125.5,131.2],[107.7,166.1],[115.9,229.4],[103.2,237.1],[158.2,80.6],[166.7,110.3],[153.3,131.0],[149.2,130.8],[139.8,169.3],[149.8,232.5],[136.8,239.0]],[46.56,[141.1,56.5],[139.5,43.8],[141.3,92.5],[126.4,84.6],[127.0,115.2],[117.1,143.0],[125.1,131.2],[106.9,165.7],[114.4,229.2],[101.6,236.8],[157.8,80.7],[165.9,110.4],[151.8,130.5],[149.0,130.9],[139.5,169.4],[149.8,232.5],[136.8,239.0]],[46.07,[140.8,56.7],[139.2,44.0],[141.0,92.7],[126.2,84.7],[127.3,115.2],[117.8,143.2],[124.7,131.2],[106.2,165.5],[112.9,229.3],[100.0,236.6],[157.5,80.9],[165.0,110.6],[150.3,130.1],[148.7,131.0],[139.2,169.5],[149.8,232.5],[136.8,239.0]],[45.02,[140.4,56.9],[138.8,44.2],[140.6,92.9],[125.9,84.9],[127.5,115.2],[118.4,143.4],[124.2,131.4],[105.8,165.5],[111.4,229.5],[98.5,236.6],[157.0,81.1],[164.1,110.7],[148.7,129.6],[148.4,131.2],[138.8,169.6],[149.8,232.5],[136.8,239.0]],[43.54,[140.0,57.1],[138.4,44.3],[140.2,93.1],[125.6,85.1],[127.7,115.2],[118.9,143.6],[123.8,131.6],[105.6,165.7],[110.1,229.9],[97.1,236.7],[156.5,81.3],[163.2,110.8],[147.2,129.2],[148.1,131.3],[138.5,169.7],[149.8,232.5],[136.8,239.0]],[41.77,[139.5,57.2],[137.9,44.5],[139.7,93.2],[125.1,85.3],[127.8,115.2],[119.3,143.7],[123.4,131.8],[105.4,166.1],[109.0,230.5],[95.9,237.0],[156.0,81.5],[162.2,110.9],[145.6,128.8],[147.7,131.5],[138.1,169.8],[149.8,232.5],[136.8,239.0]],[39.92,[139.0,57.4],[137.4,44.7],[139.2,93.4],[124.7,85.4],[127.7,115.3],[119.6,143.9],[123.0,132.1],[105.4,166.7],[108.1,231.1],[94.9,237.4],[155.4,81.7],[161.2,111.0],[144.1,128.4],[147.3,131.6],[137.7,169.9],[149.8,232.5],[136.8,239.0]],[38.2,[138.4,57.6],[136.8,44.9],[138.6,93.6],[124.1,85.6],[127.6,115.3],[119.7,144.0],[122.5,132.4],[105.4,167.2],[107.4,231.7],[94.2,238.0],[154.8,81.8],[160.2,111.1],[142.7,128.0],[146.8,131.7],[137.2,170.0],[149.8,232.5],[136.8,239.0]],[36.81,[137.8,57.7],[136.2,45.0],[137.9,93.7],[123.5,85.7],[127.4,115.3],[119.8,144.1],[122.0,132.7],[105.4,167.8],[106.9,232.3],[93.7,238.6],[154.1,82.0],[159.2,111.2],[141.2,127.7],[146.2,131.9],[136.8,170.2],[149.8,232.5],[136.8,239.0]],[35.91,[137.0,57.9],[135.5,45.2],[137.2,93.9],[122.9,85.9],[127.0,115.3],[119.6,144.2],[121.4,132.9],[105.2,168.2],[106.6,232.8],[93.5,239.1],[153.3,82.1],[158.1,111.2],[139.8,127.4],[145.6,132.0],[136.3,170.3],[149.8,232.5],[136.8,239.0]],[35.56,[136.3,58.0],[134.7,45.3],[136.5,94.0],[122.2,86.0],[126.6,115.2],[119.4,144.2],[120.7,133.1],[104.8,168.6],[106.5,233.1],[93.4,239.6],[152.5,82.2],[157.1,111.3],[138.5,127.1],[145.0,132.1],[135.9,170.4],[149.8,232.5],[136.8,239.0]],[35.7,[135.5,58.0],[133.9,45.3],[135.6,94.1],[121.4,86.1],[126.0,115.2],[119.0,144.2],[120.0,133.2],[104.3,168.8],[106.4,233.3],[93.4,239.8],[151.7,82.3],[156.0,111.3],[137.2,126.8],[144.3,132.1],[135.4,170.5],[149.8,232.5],[136.8,239.0]],[36.17,[134.6,58.1],[133.0,45.4],[134.8,94.1],[120.5,86.1],[125.3,115.2],[118.5,144.2],[119.1,133.3],[103.6,168.9],[106.4,233.4],[93.4,239.9],[150.8,82.4],[155.0,111.3],[135.9,126.6],[143.5,132.2],[134.9,170.6],[149.8,232.5],[136.8,239.0]],[36.79,[133.6,58.1],[132.0,45.4],[133.8,94.1],[119.6,86.1],[124.5,115.1],[117.8,144.2],[118.2,133.3],[102.8,169.0],[106.4,233.4],[93.4,239.9],[149.8,82.4],[153.9,111.3],[134.7,126.4],[142.7,132.2],[134.5,170.7],[149.8,232.5],[136.8,239.0]],[37.35,[132.6,58.1],[131.0,45.4],[132.8,94.1],[118.6,86.1],[123.6,115.1],[116.9,144.2],[117.3,133.4],[102.0,169.0],[106.4,233.4],[93.4,239.9],[148.7,82.4],[152.7,111.3],[133.5,126.3],[141.8,132.2],[134.0,170.8],[149.8,232.5],[136.8,239.0]],[37.79,[131.5,58.1],[129.9,45.4],[131.7,94.1],[117.5,86.1],[122.6,115.0],[115.9,144.1],[116.3,133.4],[101.2,169.1],[106.4,233.4],[93.4,239.9],[147.6,82.3],[151.6,111.3],[132.2,126.2],[140.9,132.2],[133.6,170.9],[149.8,232.5],[136.8,239.0]],[38.12,[130.3,58.0],[128.7,45.3],[130.5,94.0],[116.3,86.0],[121.4,114.9],[114.7,144.0],[115.2,133.4],[100.5,169.1],[106.4,233.4],[93.4,239.9],[146.5,82.3],[150.4,111.2],[131.1,126.2],[139.9,132.1],[133.1,171.0],[149.8,232.5],[136.8,239.0]],[38.34,[129.1,57.9],[127.4,45.2],[129.3,93.9],[115.1,85.9],[120.1,114.8],[113.4,143.9],[114.0,133.3],[99.7,169.2],[106.4,233.4],[93.4,239.9],[145.2,82.2],[149.2,111.1],[129.9,126.1],[138.8,132.0],[132.7,171.1],[149.8,232.5],[136.8,239.0]],[38.45,[127.8,57.8],[126.1,45.1],[128.0,93.8],[113.8,85.8],[118.7,114.7],[112.0,143.8],[112.9,133.3],[98.9,169.3],[106.4,233.4],[93.4,239.9],[144.0,82.0],[148.0,111.0],[128.8,126.2],[137.7,131.9],[132.2,171.2],[149.8,232.5],[136.8,239.0]],[38.44,[126.5,57.6],[124.8,44.9],[126.7,93.6],[112.5,85.6],[117.3,114.6],[110.4,143.7],[111.7,133.2],[98.2,169.4],[106.4,233.4],[93.4,239.9],[142.7,81.9],[146.9,110.9],[127.8,126.2],[136.6,131.8],[131.9,171.2],[149.8,232.5],[136.8,239.0]],[38.32,[125.2,57.4],[123.6,44.7],[125.4,93.5],[111.2,85.5],[115.8,114.5],[108.8,143.5],[110.6,133.1],[97.5,169.5],[106.4,233.4],[93.4,239.9],[141.5,81.7],[145.8,110.8],[126.9,126.3],[135.5,131.7],[131.5,171.3],[149.8,232.5],[136.8,239.0]],[38.11,[124.0,57.3],[122.3,44.6],[124.2,93.3],[109.9,85.3],[114.3,114.4],[107.1,143.4],[109.5,133.0],[96.9,169.6],[106.4,233.4],[93.4,239.9],[140.3,81.5],[144.8,110.7],[126.1,126.5],[134.5,131.6],[131.3,171.3],[149.8,232.5],[136.8,239.0]],[37.82,[122.8,57.1],[121.1,44.4],[123.0,93.1],[108.7,85.1],[112.8,114.4],[105.4,143.3],[108.5,132.9],[96.3,169.7],[106.4,233.4],[93.4,239.9],[139.1,81.3],[143.9,110.6],[125.6,126.8],[133.5,131.4],[131.1,171.3],[149.8,232.5],[136.8,239.0]],[37.48,[121.6,56.9],[120.0,44.2],[121.9,92.9],[107.5,84.9],[111.2,114.3],[103.6,143.1],[107.5,132.8],[95.8,169.7],[106.4,233.4],[93.4,239.9],[138.0,81.1],[143.1,110.5],[125.2,127.1],[132.5,131.3],[130.9,171.3],[149.8,232.5],[136.8,239.0]],[37.1,[120.6,56.7],[118.9,44.0],[120.8,92.7],[106.4,84.7],[109.7,114.3],[101.8,143.0],[106.5,132.7],[95.4,169.8],[106.4,233.4],[93.4,239.9],[137.0,80.9],[142.5,110.4],[125.0,127.5],[131.6,131.1],[130.8,171.3],[149.8,232.5],[136.8,239.0]],[36.69,[119.5,56.5],[117.9,43.8],[119.8,92.5],[105.3,84.5],[108.2,114.3],[99.9,142.9],[105.7,132.6],[95.0,169.9],[106.4,233.4],[93.4,239.9],[136.1,80.7],[141.9,110.3],[125.0,127.9],[130.8,131.0],[130.6,171.2],[149.8,232.4],[136.8,238.9]],[36.29,[118.6,56.3],[117.0,43.6],[118.9,92.3],[104.3,84.3],[106.6,114.3],[98.0,142.8],[104.9,132.5],[94.6,170.0],[106.4,233.4],[93.4,239.9],[135.2,80.6],[141.5,110.2],[125.2,128.5],[129.9,130.8],[130.2,171.0],[149.8,232.1],[136.8,238.7]],[35.91,[117.7,56.2],[116.1,43.5],[118.0,92.2],[103.3,84.2],[105.1,114.4],[96.1,142.6],[104.2,132.4],[94.3,170.0],[106.4,233.4],[93.4,239.9],[134.4,80.4],[141.3,110.1],[125.7,129.1],[129.0,130.6],[129.3,170.8],[149.5,231.7],[136.5,238.3]],[35.56,[117.0,56.0],[115.4,43.3],[117.3,92.1],[102.5,84.1],[103.6,114.5],[94.1,142.5],[103.6,132.4],[94.1,170.1],[106.4,233.4],[93.4,239.9],[133.8,80.3],[141.2,110.1],[126.4,129.8],[128.0,130.4],[128.0,170.5],[148.8,231.1],[135.9,237.9]],[35.27,[116.3,55.9],[114.7,43.2],[116.7,91.9],[101.7,84.0],[102.2,114.6],[92.2,142.4],[103.0,132.3],[93.9,170.1],[106.4,233.4],[93.4,239.9],[133.2,80.2],[141.3,110.1],[127.4,130.5],[127.0,130.2],[126.1,170.0],[147.7,230.3],[134.9,237.4]],[35.05,[115.8,55.9],[114.2,43.1],[116.1,91.9],[101.1,83.9],[100.7,114.7],[90.3,142.3],[102.6,132.3],[93.7,170.1],[106.4,233.4],[93.4,239.9],[132.8,80.1],[141.5,110.1],[128.6,131.3],[125.9,129.9],[123.8,169.4],[145.9,229.4],[133.4,237.0]]];
function body(p,caption=true){
 const [,neck,head,waist,ls,le,lw,lh,lk,la,lt,rs,re,rw,rh,rk,ra,rt]=p;
 const ink='#17365f',joint='#52769b',metal='#d9e9ff',blue='#387be9',mint='#20c3aa';
 const seg=(a,b,w,c)=>`<path d="M${a}L${b}" stroke-width="${w}" stroke="${c}" stroke-linecap="round"/>`;
 const dot=([x,y],r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
 const limb=(a,b,w,c)=>seg(a,b,w+2,ink)+seg(a,b,w,c)+dot(a,w*.52,ink)+dot(a,w*.29,joint);
 const leg=(h,k,a,t,c)=>limb(h,k,16,c)+limb(k,a,13,c)+limb(a,t,9,ink);
 const arm=(s,e,w,c)=>limb(s,e,12,c)+limb(e,w,10,c)+dot(w,6,ink);
 const mid=[(lh[0]+rh[0])/2,(lh[1]+rh[1])/2];
 return leg(rh,rk,ra,rt,joint)+arm(rs,re,rw,joint)+seg(waist,mid,20,ink)+seg(lh,rh,20,ink)+leg(lh,lk,la,lt,metal)+
  seg(neck,head,10,ink)+seg(neck,waist,18,ink)+seg(rs,ls,29,ink)+seg(rs,ls,26,blue)+
  seg([head[0]-4,head[1]],[head[0]+3,head[1]],20,ink)+seg([head[0]-4,head[1]],[head[0]+3,head[1]],17,metal)+
  seg([head[0]-11,head[1]],[head[0],head[1]],8,ink)+seg([head[0]-10,head[1]],[head[0]-4,head[1]],2,'#7df7f7')+
  arm(ls,le,lw,metal)+dot(lk,6,mint)+dot(lk,2.5,ink)+
  (caption?`<path d="M${lk} l18 -17 H216" stroke="${mint}" stroke-width="1.5" fill="none"/>
  <text x="218" y="${lk[1]-22}" fill="currentColor" font-size="14" font-weight="700" text-anchor="end">${p[0].toFixed(2)}°</text>`:'');
}
const path=pose.map(([v],i)=>(i?'L':'M')+(i*7+16)+' '+(290-(v-34)*1.8)).join(' ');
const robot=`<svg viewBox="0 0 250 302" aria-hidden="true">
 <g stroke="currentColor" stroke-opacity=".09" fill="none"><path d="M10 242H240 M24 225H226 M24 259H226 M26 223L88 261 M96 223L158 261 M166 223L228 261 M228 223L166 261 M158 223L96 261 M88 223L26 261"/>
 <path d="M125 16V242 M26 68H224 M26 125H224 M26 182H224" stroke-dasharray="3 5"/></g>
 <g data-pose></g><path d="${path}" fill="none" stroke="currentColor" stroke-width="2" opacity=".5"/><circle r="5" data-pin fill="#20c3aa" stroke="currentColor"/></svg>`;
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
 el.innerHTML=`<div class="it-setup"><div>以第 95 帧的左膝动作为例，追踪一次完整的训练迭代。</div>
  <label>并行环境 <select data-env aria-label="并行环境数"><option value="1096">1,096 · 随附配置</option><option value="256">256 · 试跑配置</option></select></label></div>
 <div class="card it-deck">
 <div class="it-tabs" aria-label="跳到训练阶段">${stages.map((s,i)=>`<button type="button" data-stage="${i}"><small>0${i+1}</small>${s}</button>`).join('')}</div>
 <div class="it-stick"><div class="it-timeline"><input type="range" aria-label="训练步骤" min="1" step="1"><output></output></div>
 <div class="it-ctrl"><button data-prev>上一步</button><button class="primary" data-play>播放</button><button data-next>下一步</button><select data-speed aria-label="播放速度"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select><button data-again>重置</button></div></div>
 <div class="it-main">
 <figure><div class="it-body">${robot}</div>
 <figcaption><b data-frame></b><span>左膝参考角 · L01</span><strong data-angle></strong></figcaption></figure>
 <div class="it-desc"><h3 data-title></h3>
 <div class="it-flow"></div>
 <div class="it-score" role="group" aria-label="网络状态和累计更新次数">${['动力学','Actor','Critic'].map((name,i)=>`<div><span>${name}</span><b></b><div class="it-tick">${'<i></i>'.repeat([2,1,20][i])}</div><div class="it-mode">${glyph}<span></span></div></div>`).join('')}</div>
 <p data-notes></p>
 <div class="it-python"><code data-shape></code><pre></pre><a data-line target="_blank" rel="noopener"></a></div>
 </div></div>
 <div class="it-end"><p>骨架与曲线来自 L01 第 80–111 帧，显示动作目标。抽样顺序为教学示例，未运行训练或记录预测轨迹。网络旁的分段条统计本次更新次数。</p>
 <button data-source>对照训练源码 ↗</button></div>
 </div>
 <div class="it-credit"><a href="${base}data/b93_all_v5/L01.npz">L01 数据</a> · <a href="${base}src/supermimic/scripts/train_b93.py#L146-L166">训练配置</a> · 源码节选省略公共缩进 © 2026 The SuperMimic Authors · <a href="${base}LICENSE">Apache 2.0</a></div>`;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const env=q('[data-env]'),slider=q('input'),speed=q('[data-speed]'),play=q('[data-play]');
 const tabs=[...el.querySelectorAll('[data-stage]')],counts=[...el.querySelectorAll('.it-score>div')];
 let states=iteration(+env.value),idx=0,playing=false,timer,raf,last=95;
 slider.max=states.length;
 if(option==='256'){env.value='256';states=iteration(256)}
 function setPose(frame,animate){
  cancelAnimationFrame(raf);
  q('[data-angle]').textContent=frame==null?'':pose[frame-80][0].toFixed(2)+'°';
  q('[data-frame]').textContent=frame==null?'跨时刻抽样':'参考帧 '+frame;
  q('[data-pin]').style.display=frame==null?'none':'';
  if(frame==null){
   q('[data-pose]').innerHTML=[111,103,95].map((i,k)=>`<g transform="translate(${(1-k)*52+21} 37) scale(.84)" opacity="${(k+1)/3}">${body(pose[i-80],false)}</g>`).join('');
   last=null;return;
  }
  const end=pose[frame-80],start=last!=null&&Math.abs(frame-last)===1&&animate&&!reduced.matches?pose[last-80]:null;
  const begin=performance.now();last=frame;
  function draw(now){
   const t=start?Math.min(1,(now-begin)/Math.min(230,states[idx].ms/(+speed.value))):1;
   const pos=t>=1?end:end.map((v,i)=>i?v.map((x,j)=>start[i][j]+t*(x-start[i][j])):start[0]+t*(v-start[0]));
   q('[data-pose]').innerHTML=body(pos);
   q('[data-pin]').setAttribute('cx',16+(frame-80)*7);q('[data-pin]').setAttribute('cy',290-(end[0]-34)*1.8);
   if(t<1)raf=requestAnimationFrame(draw);
  }
  draw(begin);
 }
 function draw(i,animate=false){
  idx=Math.max(0,Math.min(states.length-1,i));const state=states[idx];
  if(idx===states.length-1)playing=false;
  const {stage,title,flow,tensor,frame,src,file,ln,step,count}=state;
  tabs.forEach((tab,j)=>tab.setAttribute('aria-pressed',stage===j));
  el.dataset.phase=stage;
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
