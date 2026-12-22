// Each entry has a live viewer linked to the teaching variables, not just a model URL.
export const pathsB93=[
 ['模型与运动学',[
  ['robot-model','关节映射','单轴转动与足端位移'],
  ['book-modern-robotics','左腿逆运动学','指定左踝落点，求髋角和膝角'],
  ['dynamics','机器人动力学','对比双连杆与教学机器人的髋、膝力矩'],
  ['motor-sizing','电机与减速器','用左膝负载惯量检查选型'],
  ['parallel-ankle','并联踝','把 G1 算例的脚板姿态映射到教学机器人'],
  ['retarget','动作重定向','比较腿长变化后的踝部滑移']
 ]],
 ['平衡与步态',[
  ['train-gait','步态训练','对照行走、慢跑的脚底高度与质心'],
  ['balance','接触与平衡','用零位参数重算捕获点'],
  ['book-underactuated','欠驱动机器人','比较脚底投影与理想支撑点'],
  ['wbc','全身控制','手部可达范围与压力中心'],
  ['twin','虚拟机器人','把台架的动作映射到 31 轴模型']
 ]],
 ['感知与控制',[
  ['humanoid-imu','IMU 与姿态','旋转整机，观察重力方向'],
  ['estimation','状态估计','对照积分、滤波和参考轨迹'],
  ['book-estimation','卡尔曼增益','膝角估计中预测值和测量值的权重'],
  ['book-feedback','反馈控制','在膝关节回放 PD 阶跃'],
  ['beyondmimic-pd','BeyondMimic 的 Kp 和 Kd','保持增益不变，比较教学机器人左膝带载前后的响应'],
  ['first-order','一阶响应','比较目标膝角和反馈的滞后'],
  ['bode','伯德图与扫频','观察膝关节的幅值与相位差'],
  ['identification','执行器辨识','在肩轴观察回差'],
  ['actuator-sysid','激励设计','对照恒速与变速运动']
 ]],
 ['仿真与策略',[
  ['isaac-sim','Isaac Sim','导入教学机器人的 URDF，观察关节阶跃响应'],
  ['mujoco','MuJoCo','计算屈膝时的足端位移'],
  ['isaac-lab','Isaac Lab','观察物理子步和策略采样率'],
  ['policy-io','策略输入输出','逐拍检查动作和关节方向'],
  ['rsl-rl','RSL-RL','改变采样间隔，计算膝关节角速度'],
  ['ppo-amp','PPO 与 AMP','比较相邻两帧的示范姿态'],
  ['book-math','机器学习数学','分清策略均值与已采样动作'],
  ['world-model','世界模型','观察多步预测中的误差累积']
 ]],
 ['部署与排查',[
  ['export-policy','策略导出','检查动作缩放与髋关节目标'],
  ['realtime','实时通信','对照总线时序与膝关节误差'],
  ['real-runtime','运行时保护','反馈超时前后的关节角'],
  ['acceptance','双日志对照','按关节名对照命令和反馈'],
  ['faults','故障回放','在模型上核对原设置与对照组']
 ]]
];
export const lessonsB93=pathsB93.flatMap(([group,items])=>items.map(([key,title,desc])=>({
  title,desc,key,category:group,kind:'教学机器人',tags:'教学机器人 URDF 三维 运动链 '+group+' '+key,
  href:'read.html?course='+key+'#b93-live'
})));
