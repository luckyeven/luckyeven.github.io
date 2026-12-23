import {learningMaps} from './map-courses.js';
import {route as smRoute,stages as smStages} from './sm-route.js?v=1';
// The small, always-available index includes the learning map and 31 joint
// identifiers. The generated chapter table is only requested on the search page.
import {normalize,courseURL} from './engineering.js?v=atlas1';
import {jointLabel,jointNames} from './b93-names.js?v=guide3';
import {regionGuide} from './anatomy.js?v=atlas1';
import {clips as studioClips} from './motions/catalog.js?v=b9302';
import {clips as trainingClips} from './motions/verified-index.js?v=674200';
import {seriesNames as series} from './motions/series.js?v=674200';

// Intentionally narrow synonyms. A single-letter search must not turn into
// dozens of matches inside a long string of normalized TeX commands.
function key(s){
  return normalize(String(s??'').normalize('NFKC')
    .replace(/[ωΩ]/g,'omega').replace(/[ζΖ]/g,'zeta').replace(/[τΤ]/g,'tau')
    .replace(/[θΘ]/g,'theta').replace(/[πΠ]/g,'pi').replace(/√/g,'sqrt')
    .replace(/\\(?:mathrm|mathbf|operatorname|text|boxed|left|right)/g,'')
    .replace(/[\\{}^*×⋅、，,。:：()（）]/g,''))
    .replace(/雅克比|jacobian/g,'雅可比')
    .replace(/固有频率|naturalfrequency/g,'自然频率')
    .replace(/dampingratio/g,'阻尼比')
    .replace(/髋关节|胯关节|胯部/g,'髋')
    .replace(/(膝|肩|踝|肘|腕|腰|颈)关节/g,'$1')
    .replace(/膝盖/g,'膝').replace(/脚踝/g,'踝');
}
export function queryParts(q){
  const words=q.trim().replace(/bode\s+plot/gi,'bode').replace(/damping\s+ratio/gi,'阻尼比')
    .replace(/natural\s+frequency/gi,'自然频率').split(/\s+/).map(key).filter(Boolean);
  return [...new Set(words)];
}
const labels={
 'beyondmimic-pd#lab':'Kp Kd KpKd K_p K_d 刚度 阻尼比 角频率 位置增益 速度增益 阶跃响应 超调 过阻尼 临界阻尼 欠阻尼 ζ ωn 频率与阻尼 增益计算',
 'beyondmimic-pd#choice':'过阻尼 带载 阻尼比 ζ 下游惯量 负载 惯量变化 overdamped overdamping',
 'beyondmimic-pd#match':'临界阻尼 欠阻尼 过阻尼 固有频率 自然角频率 ζ ωn 二阶系统 特征根 首峰时间 超调量 underdamped critically damped Kp=Jωn² Kd=2ζJωn',
 'beyondmimic-pd#armature':'反射惯量 折算惯量 armature 转子惯量 Jref=N²Jr',
 'beyondmimic-pd#action':'action_scale 动作缩放 力矩限幅',
 'beyondmimic-pd#torque':'τ 力矩误差 PD 控制律',
 'beyondmimic-pd#transfer':'教学机器人左膝 负载 踝心附载',
 'estimation#theory':'卡尔曼滤波 卡尔曼 Kalman EKF KF 状态估计',
 'book-modern-robotics#simulation':'逆运动学 IK inverse kinematics',
 'book-feedback#equations':'PD 控制器 传递函数 闭环 稳定性 二阶系统',
 'dynamics#derive':'质量矩阵 科氏力 重力补偿 逆动力学',
 'balance#capture':'捕获点 capture point LIPM',
 'balance#derive':'支撑多边形 零力矩点 ZMP CoP',
 'parallel-ankle#jacobian':'并联踝 雅可比 Jacobian 力矩映射',
 'bode#bode-lab':'伯德图 Bode 频响 扫频',
 'humanoid-imu#quaternion':'四元数 Quaternion 姿态转换',
 'humanoid-imu#imu-slerp':'球面线性插值 slerp',
 'policy-io#tensor':'观测张量 关节历史 history 维度',
 'book-math#advantages':'GAE 优势函数',
 'toolkit#onnx':'观测 历史帧 输出 动作 维度 tensor shape',
 'train-gait#contact':'足底 接触 步态 相位 脚滑',
 'train-gait#rewards':'奖励函数 reward',
 'training-debug#lab':'PPO KL 散度 训练日志',
 'wbc#qp':'全身控制 二次规划 QP'
};
const movements={pitch:'屈伸 俯仰角',roll:'侧摆 外展 横滚角',yaw:'旋转 偏航角'};
export function bodyRows(names){
  return names.map(name=>{
    const g=regionGuide(name),label=jointLabel(name);
    if(g.name!==name||label===name)throw Error('关节名称不匹配 '+name);
    const [part,axis]=name.replace(/^(left|right)_/,'').split('_');
    const side=name.startsWith('left_')?'左':name.startsWith('right_')?'右':'';
    const bone={knee:'膝',ankle:'踝',shoulder:'肩',elbow:'肘',wrist:'腕',neck:'颈',hip:'髋',waist:'腰'}[part];
    return {href:g.viewer,title:label,desc:name,kind:'关节',joint:name,
      tags:[g.region,side+g.region,side+bone+'关节',part+' '+axis,part+axis[0],side+bone+axis,side+bone+axis[0],movements[axis],part==='elbow'?'弯肘 屈肘':'', '教学机器人'].join(' '),
      related:[['物理实验',g.physics],['工程参数',g.engineering],...g.lessons.map(l=>[l.title,l.href])]};
  });
}
const isCourse=href=>/^read\.html\?course=/.test(href);
const studio='motions.html';
const studioIds=new Set(studioClips.map(c=>c.id));
const clips=[...studioClips,...trainingClips.filter(c=>!studioIds.has(c.id))
  .map(({id,title,series})=>({id,title,series,group:id==='walk'?'locomotion':series}))];
const motionTags={boxing:'拳击',kick:'飞踢',flow:'拳击 组合拳',show:'特技演出',rise:'倒地起身 四点撑起 仿真动作',
  dance:'舞步 跳舞',locomotion:'全向步态 走路 移动',traffic:'交通指挥 交警手势',
  reception:'迎宾 引路',coordination:'巡逻 安保',work:'操作演示',flip:'翻腾 翻跟头 体操'};
const clipTags={'show-spin':'助跑飞踢 助跑回旋踢','show-body':'腹勾拳','show-charge':'连续冲撞'};
export function catalogIndex(entries,chapters={},names=jointNames){
  const map=new Map();
  function add(row){
    const {href,title,desc='',kind,tags='',headings='',formula=''}=row;
    const [page,hash='']=href.split('#'),course=isCourse(href);
    const id=course?page.split('=')[1]:'';
    const courseTitle=course?chapters[id]?.[0]||'':'';
    const tag=labels[id+'#'+hash]||'';
    const words=[title,headings,tags,desc,kind,tag,courseTitle,id].map(key).join('|');
    const existing=map.get(href);
    if(existing){
      existing.words+='|'+words;
      if(kind==='章节'){
        existing.heading=title;
        existing.parts=key(headings);
        existing.expression=key(formula);
        existing.kinds.add(kind);
        if(!existing.desc||existing.desc===existing.title)existing.desc=title;
      }
      return;
    }
    map.set(href,{...row,page:course?page:row.page||href,courseTitle,words,kinds:new Set([kind]),needle:key(title),
      heading:kind==='章节'?title:'',parts:key(headings),expression:key(formula),alias:key(tag),term:key(row.joint)});
  }
  entries.forEach(add);
  add({href:'./#maps',kind:'课程',title:'全部学习地图',desc:'算法基础、全身控制与世界模型',tags:'地图 首页'});
  for(const c of learningMaps){
    if(c.sm)continue;
    add({href:'./'+c.hash,kind:'课程',title:c.name+' 学习地图',desc:c.subtitle,tags:c.type+' '+c.tag});
    for(const l of c.lessons)add({href:'./'+l.hash,kind:'课程',title:c.name+' · '+l.title,
      desc:'第 '+(l.index+1)+' 课 · '+c.units[l.stage].title,tags:l.task});
  }
  add({href:'./#home',kind:'课程',title:'SuperMimic 学习地图',desc:`玄盾动作跟踪 · ${smStages.length} 阶段 ${smRoute.length} 课`,tags:'浮岛 训练项目 参考动作 强化学习 世界模型'});
  add({href:'./#delay-lab',kind:'实验',title:'控制延迟与跟踪误差',desc:'拖动滑块，比较左膝目标与延后 0–5 拍的轨迹',tags:'40 ms 40毫秒 两拍 相位滞后 左膝延迟 50Hz'});
  add({href:'./#sim2real',kind:'课程',title:'Sim2Real · 自研机器人的行走',desc:'Asimov 1 并联踝、IMU、时延动画与域随机化实验',tags:'What Matters for Sim-to-Real Locomotion on Your Newly Built Humanoid Asimov 1 Cyclotron 并联踝 运动控制 硬件 13ms PPO AMP 增益'});
  add({href:'./#roadmap',kind:'课程',title:'机器人基础课程',desc:'按知识点选择课程、练习和阶段自测',tags:'学习路线 通用课程 数学 控制 强化学习'});
  add({href:'replay.html?clip=L01&mode=lab',kind:'实验',title:'动作跟踪实验',desc:'同一动作训练 20 轮和 80 轮，比较指令拟合与仿真误差',tags:'小策略实验 MuJoCo 监督拟合 世界模型 PD 训练轮数 动作回放 闭环'});
  add({href:'replay.html',kind:'实验',title:'教学机器人策略对比',desc:'选择训练框架 · 对照参考动作与策略回放',tags:'B93 策略对比 SuperMimic 训练框架 选择框架 切换框架 策略回放 权重对比 .pt MuJoCo 闭环验证 跟踪误差 双机 策略 权重 对比 同步回放 来源指纹不符 权重检查 config.json latest.pt 训练来源指纹'});
  for(const {hash,stage,title,tags,position} of smRoute){
    add({href:'./'+hash,kind:'课程',title,desc:'SuperMimic · 第 '+(position+1)+' 课 · '+smStages[stage],tags});
  }
  add({href:'compare.html?fault=swap&frame=7',kind:'实验',title:'训练与部署逐帧对照',
    desc:'定位第一处差异 · 23 关节 / 380 维 / 64 帧',tags:'输入错位 历史倒序 左右膝对调 动作缩放 默认角 IMU 关节顺序 PyTorch ONNX Runtime 逐帧找偏差'});
  add({href:'derive.html?sim=1&kp=80&kd=4#experiment',kind:'实验',title:'离散控制与传动误差',
    desc:'从带载阶跃检查驱动力矩',tags:'40 ms 延迟 力矩饱和 摩擦 回程间隙 测量噪声 零阶保持 采样率'});
  for(const [id,title,tags] of [
    ['velocity','角速度与角加速度','中心差分 编码器 三帧 位移 速度求导 匀加速'],
    ['inertia','转动惯量与平行轴定理','动能 URDF 转轴 转子 惯性张量'],
    ['power','转矩与机械功率','扭矩 力矩 角速度 做功'],
    ['gear','减速比与折算惯量','反射惯量 平方 armature 电机'],
    ['quadratic','速度二次项','科氏力 离心 双连杆 拉格朗日 速度乘积'],
    ['pd','单轴 PD 误差方程','惯量 阻尼比 自然频率 Kp Kd'],
    ['roots','二次方程求根','二阶微分方程 特征根 配方法 判别式 临界阻尼 极点'],
    ['response','阶跃首峰与超调量','峰值时间 二阶响应 欠阻尼'],
    ['experiment','带载阶跃实验','负载 惯量加倍 速度增益']
  ])add({kind:id==='experiment'?'实验':'章节',title,desc:'关节动力学 · 公式推导',tags,href:'derive.html#'+id});
  add({href:studio,title:'教学机器人动作室 · 格斗系列',kind:'教学机器人',tags:'双机对练 B93 动作库 玄盾 实验机',
    desc:`格斗 ${clips.filter(c=>c.series==='fight').length} 段 · 共 ${clips.length} 段动作 · 参考动作与策略回放`});
  for(const {id,title,group,series:category} of clips){
    add({href:studio+'?clip='+encodeURIComponent(id),page:studio,kind:'教学机器人',title,motionId:key(id),
      desc:'教学机器人动作室 · '+series[category]+(/^[A-Z]\d{2}$/.test(id)?' · '+id:''),
      tags:[id,motionTags[group],clipTags[id]].join(' ')});
  }
  for(const [id,[title,sections]] of Object.entries(chapters)){
    add({href:courseURL(id),title,kind:'课程'});
    for(const [hash,t,headings,formula] of sections){
      add({href:courseURL(id,hash),title:t,headings,formula,kind:'章节'});
    }
  }
  bodyRows(names).forEach(add);
  return [...map.values()];
}
function rank(row,parts,whole){
  if(!parts.length)return -1;
  const matches=w=>row.words.includes(w)||(w.length>1&&row.expression.includes(w));
  if(!parts.every(matches)&&!(parts.length>1&&matches(whole)))return -1;
  const text=row.needle,heading=key(row.heading);
  let score=0;
  if(row.motionId===whole||row.term===whole||text===whole||heading===whole)score+=300;
  else if(text.startsWith(whole)||heading.startsWith(whole))score+=140;
  else if(text.includes(whole)||heading.includes(whole))score+=102;
  else if(row.term.includes(whole))score+=96;
  else if(row.parts.includes(whole))score+=84;
  else if(row.alias.includes(whole))score+=70;
  else if(whole.length>2&&row.expression.includes(whole))score+=60;
  score+=parts.filter(p=>text.includes(p)).length*12;
  if(row.joint)score+=parts.some(w=>row.term.includes(w)||text.includes(w))?60:0;
  if(row.kind==='工具'||row.kind==='实验')score+=10;
  if(row.kind==='课程')score+=4;
  if(whole==='超调'&&row.href.endsWith('beyondmimic-pd#lab'))score+=40;
  return score;
}
export function findGroups(index,q){
  const parts=queryParts(q),whole=key(q);
  if(!parts.length)return [];
  const matches=[];
  for(const row of index){
    const score=rank(row,parts,whole);
    if(score>=0)matches.push({row,score});
  }
  matches.sort((a,b)=>b.score-a.score);
  const groups=new Map();
  for(const {row} of matches){
    let result=groups.get(row.page);
    if(!result){
      result={href:row.page,match:row,kinds:new Set(),others:[]};
      groups.set(row.page,result);
      if(isCourse(row.page))result.kinds.add('课程');
    }else result.others.push(row);
    for(const kind of row.kinds)result.kinds.add(kind);
  }
  return [...groups.values()];
}
