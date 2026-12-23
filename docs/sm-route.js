// Public keys remain stable across syllabus changes. Numbers in the UI are positions.
export const stages=['动作与控制','强化学习与模仿','可微世界模型','玄盾 B93 实训'];
export const objectives=[
 '读一帧动作，算出左膝力矩。',
 '从三步奖励算到一次策略更新。',
 '沿预测轨迹追踪策略梯度。',
 '训练、挑选权重，复测同一段动作。'
];
export const route=[
 ['1',0,'选动作与重定向','选动作 动作库 GitHub NPZ 参考动作 关节数据 帧率 训练数据 GMR BVH 重定向 逆运动学 IK Xsens 采样率 关节速度 四元数'],
 ['2',0,'关节映射与 PD','关节映射 增益 目标角 限矩'],
 ['3',0,'观测与奖励','强化学习 观测编码 奖励 103 710 跟踪误差'],
 ['rl',1,'回报、价值与 GAE','强化学习 RL MDP Bellman 贝尔曼 优势估计 时间差分 折扣 回报 终止 截断'],
 ['actor',1,'PPO 的两张网络','Actor Critic 策略网络 价值网络 MLP 正态分布 高斯策略 对数概率 log_prob 探索 标准差'],
 ['ppo',1,'策略梯度与裁剪','PPO 重要性采样 概率比 clip entropy 熵 优势 KL 散度 损失 优化器'],
 ['amp',1,'AMP 判别器','AMP 判别器 对抗模仿 风格奖励 梯度惩罚 运动先验 动作先验 adversarial motion priors'],
 ['4',2,'动作跟踪中的策略与价值','Actor Critic 动作跟踪 B93 SuperMimic 训练全景 策略网络 编码器 解码器 归一化 GELU LayerNorm 模型参数 价值网络 MLP'],
 ['5',2,'世界模型的输入输出','可微世界模型 world model 训练 动力学 Dynamics 积分 速度增量 预测误差 wm_learner'],
 ['6',2,'想象轨迹与 BPTT','梯度 反向传播 GAE 终止概率 policy_learner 想象回报'],
 ['7',3,'训练与选权重','玄盾 B93 GitHub 训练诊断 训练脚本 续训 start resume iterations envs 训练环境 日志 Play 回放 checkpoint latest.pt 32 步 显存 起身 权重选择 CPU 复测 CUDA WSL TensorBoard'],
 ['8',3,'Sim2Sim 验收','跨仿真验证 检查点 推理参数 指纹不符 跟踪误差 config.json']
].map(([id,stage,title,tags],i)=>({id,stage,title,tags,hash:'#sm-'+id,
 // The eight original lessons used zero-based numeric keys for storage and diagrams.
 key:/^\d+$/.test(id)?Number(id)-1:id,position:i}));
export const lessonAt=hash=>route.findIndex(row=>row.hash===hash);
export const groups=stages.map((_,i)=>route.filter(r=>r.stage===i).map(r=>r.position));
