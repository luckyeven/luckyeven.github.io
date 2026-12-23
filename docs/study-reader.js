import {stages,lessons,activity,record,browserStore,activityKey,lessonFor,stageHref,courseHref,stageQuizHref,nextExercise} from './study-path.js?v=guide2';

const node=(tag,label,cls)=>{
  const n=document.createElement(tag);
  if(label!==undefined)n.textContent=label;
  if(cls)n.className=cls;
  return n;
};
const anchor=(title,url,cls)=>{
  const a=node('a',title,cls);a.href=url;return a;
};
const num=index=>String(index).padStart(2,'0');

// Shortcuts stay local to the current course. The site audit resolves each section ID.
const practiceSteps={
  'book-math':[['gradient','偏导数'],['simulation','梯度实验'],['optimizer-ppo','优化器选型']],
  'robot-model':[['equations','角度换算'],['b93-contract','逐轴检查'],['calculation','编码器复算']],
  'book-modern-robotics':[['equations','阻尼逆解'],['simulation','双杆逆解'],['practical','工程实践']],
  'isaac-sim':[['urdf','导入模型'],['bench','单轴阶跃'],['practical','工程检查']],
  'dynamics':[['derive','质量矩阵'],['lab','双杆实验'],['algorithms','动力学算法']],
  'motor-sizing':[['inertia','惯量折算'],['lab','速比实验'],['heat','电流与铜损']],
  'actuator-sysid':[['equations','摩擦模型'],['simulation','参数辨识'],['walking-test','滞后复核']],
  'identification':[['theory','力矩标定'],['lab','惯量辨识'],['practice','残差分析']],
  'book-feedback':[['equations','二阶闭环'],['simulation','调节增益'],['calculation','带载复算']],
  'first-order':[['equation','误差方程'],['step','阶跃实验'],['filter','滤波实现']],
  'beyondmimic-pd':[['match','增益推导'],['lab','关节响应'],['transfer','带载实验']],
  'bode':[['joint','共振与带宽'],['bode-lab','扫频实验'],['sweep','延迟辨识']],
  'twin':[['model','目标延迟'],['lab','闭环回放'],['experiments','四组对照']],
  'book-rl':[['equations','优势推导'],['simulation','裁剪实验'],['calculation','截断复算']],
  'policy-io':[['tensor','历史堆叠'],['output','动作还原'],['debug','错位排查']],
  'rsl-rl':[['environment','环境接口'],['rollout','策略更新'],['checkpoint','保存回放']],
  'training-debug':[['theory','优势估计'],['lab','裁剪实验'],['practice','异常排查']],
  'book-underactuated':[['equations','倒立摆'],['simulation','支撑点实验'],['calculation','捕获点']],
  'balance':[['derive','支撑约束'],['lab','冲击实验'],['capture','落脚估计']],
  'isaac-lab':[['environment','环境单步'],['simulation','控制周期'],['your-humanoid','整机配置']],
  'train-gait':[['commands','指令采样'],['b93-phase','步态对照'],['evaluation','分组验收']],
  'retarget':[['theory','关节映射'],['lab','腿长对照'],['practice','源码对照']],
  'ppo-amp':[['equations','风格奖励'],['simulation','权重实验'],['frameworks','框架对照']],
  'export-policy':[['equations','误差界'],['simulation','动作还原'],['code','逐帧复算']],
  'mujoco':[['motor','单轴输入'],['trace','阶跃记录'],['closed-loop','策略闭环']],
  'parallel-ankle':[['geometry','几何推导'],['mechanism','双杆实验'],['deploy','接口校验']],
  'toolkit':[['can','总线占用'],['onnx','张量维数'],['ppo','更新曲线']],
  'humanoid-imu':[['imu-product','坐标变换'],['imu-rate','积分回放'],['imu-check','策略接入']],
  'book-estimation':[['equations','滤波公式'],['simulation','噪声对照'],['calculation','一维校正']],
  'estimation':[['theory','足底约束'],['lab','脚滑实验'],['practice','日志复核']],
  'microduck-bam':[['voltage','力矩推导'],['replay','换向回放'],['transfer','膝踝迁移']],
  'realtime':[['theory','采样时钟'],['lab','滞后实验'],['practice','周期对齐']],
  'real-runtime':[['equations','反馈时延'],['simulation','超时实验'],['walking-test','停步对齐']],
  'acceptance':[['method','选择工况'],['equations','跟踪误差'],['calculation','偏差复算']],
  'wbc':[['derive','零空间'],['lab','伸手实验'],['floating','浮动基座']],
  'world-model':[['theory','潜在状态'],['lab','梯度传播'],['practice','误差验证']],
};

function courseOverview(lesson,hero){
  const i=lessons.indexOf(lesson),previous=lessons[i-1],next=lessons[i+1];
  const stage=stages[lesson.stage-1],store=browserStore();
  const label=anchor('阶段 '+num(stage.number)+' · '+stage.title,stageHref(stage.number));
  const line=node('div',undefined,'study-trail');
  line.id='eyebrow';
  line.append(label,node('span','约 '+lesson.minutes+' 分钟'));
  let requirement=previous;
  // Some advanced courses can be read directly after a foundational one.
  const bases={
    'robot-model':'book-math','dynamics':'book-modern-robotics','book-feedback':'dynamics',
    'book-rl':'book-math','retarget':'book-modern-robotics','humanoid-imu':'robot-model',
    'realtime':'policy-io','wbc':'balance','world-model':'train-gait','export-policy':'policy-io',
    'beyondmimic-pd':'book-feedback','actuator-sysid':'motor-sizing','balance':'dynamics',
    'book-estimation':'book-math','train-gait':'isaac-lab','microduck-bam':'actuator-sysid',
    'parallel-ankle':'book-modern-robotics','isaac-lab':'book-rl','mujoco':'robot-model',
    'bode':'first-order','rsl-rl':'book-rl','ppo-amp':'retarget','toolkit':'robot-model',
    'real-runtime':'realtime','acceptance':'export-policy'
  };
  if(bases[lesson.id])requirement=lessonFor(bases[lesson.id]);
  const prerequisite=requirement?anchor(requirement.title,courseHref(requirement.id)):node('span','Python 与基础代数');
  hero.querySelector('.reading-eyebrow').replaceWith(line);
  const practice=node('details',undefined,'study-practice');
  const summary=node('summary');
  practice.setAttribute('name','study-actions');
  practice.append(summary);
  for(const [title,text] of [['任务',lesson.exercise],['自查',lesson.goal]]){
    const p=node('p');p.append(node('b',title),node('span',text));practice.append(p);
  }
  if(practiceSteps[lesson.id]){
    const steps=node('nav',undefined,'practice-steps');
    steps.setAttribute('aria-label','本课练习步骤');
    for(const [id,title] of practiceSteps[lesson.id]){
      steps.append(anchor(title,'#'+id));
    }
    practice.append(steps);
  }
  const flag=node('input');flag.type='checkbox';
  const confirm=node('label');
  confirm.append(flag,'已完成本课练习');
  const feedback=node('small','');feedback.setAttribute('role','status');
  const onward=anchor('',stageHref(stage.number),'practice-next');
  practice.append(confirm,feedback,onward);hero.querySelector('.study-actions').prepend(practice);
  const update=()=>{
    const {marked}=activity(store);
    flag.checked=marked.has(lesson.id);
    summary.textContent=flag.checked?'练习已完成':'本课练习';
    practice.classList.toggle('done',flag.checked);
    const remaining=nextExercise(stage,marked);
    onward.textContent=remaining?'本阶段待练 · '+remaining.title+' →':'本阶段练习完成 · 进入自测 →';
    onward.href=remaining?courseHref(remaining.id):stageQuizHref(stage.number);
    onward.hidden=remaining===lesson;
  };
  update();
  flag.onchange=()=>{
    feedback.textContent=record(store,lesson.id,flag.checked)?'':'无法保存进度，请检查浏览器的本地存储设置。';
    update();
  };
  window.addEventListener('storage',e=>{if(!e.key||e.key===activityKey)update();});
  window.addEventListener('pageshow',update);
  const nav=node('nav',undefined,'study-next');
  nav.setAttribute('aria-label','按学习路线导航');
  if(previous)nav.append(anchor('← '+previous.title,courseHref(previous.id)));
  nav.append(anchor('返回阶段 '+num(lesson.stage),stageHref(lesson.stage)));
  if(lesson===stage.lessons.at(-1))nav.append(anchor('本阶段自测',stageQuizHref(stage.number),'study-test'));
  if(next)nav.append(anchor(next.title+' →',courseHref(next.id)));
  const previousNav=document.getElementById('lessons');
  if(previousNav)previousNav.replaceChildren(node('h2','课程导航'),nav);
  else hero.closest('#reader').append(nav);
  return prerequisite;
}

const formulaTargets=new Set(['beyondmimic-pd','book-feedback','book-modern-robotics','dynamics','robot-model','motor-sizing']);
function preset(key,tex){
  if(['beyondmimic-pd','book-feedback'].includes(key)&&/(K_[pd]|\\tau_[PD]|\\omega_n|\\zeta)/.test(tex))return 'pd';
  if(key==='dynamics'&&/q|\\tau|\\theta/.test(tex))return 'dynamics';
  if(['robot-model','book-modern-robotics'].includes(key)&&/q/.test(tex))return 'pose';
  if(key==='motor-sizing'&&/(J_L|J_m|\\omega_o|\\tau_o|J_\\{\\rm ref)/.test(tex))return 'inertia';
  return '';
}
function formulaTitle(f){
  const card=f.closest('.equation-card');
  if(card)return card.querySelector('h3')?.textContent;
  const s=f.closest('section');
  if(!s)return '';
  const titles=[...s.querySelectorAll('h2,h3')].filter(h=>h.compareDocumentPosition(f)&4);
  return titles.at(-1)?.textContent||'公式';
}
function indexMath(key,article,rail){
  const formulas=[...article.querySelectorAll('[data-tex]')].filter(n=>n.dataset.tex?.trim());
  if(!formulas.length)return;
  const toc=document.getElementById('toc');
  const details=node('details',undefined,'study-index');
  const heading=node('summary','公式索引 · '+formulas.length);
  details.append(heading);
  const list=node('nav');list.setAttribute('aria-label','定位公式');
  details.append(list);
  rail.hidden=false;
  rail.append(details);
  const layout=article.closest('.reading-layout');
  layout.classList.add('with-index');
  let variablePanel;
  const activators=[];
  const anchors=new Map();
  const desktop=window.matchMedia('(min-width: 1260px)');
  const mobile=window.matchMedia('(max-width: 850px)');
  const narrow=()=>!desktop.matches;
  let current;
  const active=target=>{
    const next=anchors.get(target);
    if(next===current)return;
    current?.removeAttribute('aria-current');
    current=next;
    current?.setAttribute('aria-current','true');
  };
  const jump=(target)=>{
    for(let n=target.parentElement;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
    if(narrow())details.open=false;
    active(target);
    requestAnimationFrame(()=>target.scrollIntoView({block:'center'}));
  };
  // One live comparison per page. The model module is loaded only on demand.
  let activation=0;
  async function reveal(f,mode,name='',manual=true){
    const ticket=++activation;
    if(narrow()&&!manual)return;
    if(!variablePanel){
      if(!manual)return;
      const host=node('div',undefined,'study-axis');
      try{
        const {makePanel}=await import('./study-formula.js?v=atlas1');
        if(ticket!==activation)return;
        variablePanel=makePanel(host,mode);
      }catch(e){
        f.after(node('p','模型对照暂时不可用。刷新页面后可重试。','callout'));
        console.warn(e);return;
      }
    }
    const {host}=variablePanel;
    if(narrow()){
      const row=f.nextElementSibling;
      if(row?.classList.contains('study-symbols'))row.after(host);
      else f.after(host);
    }else if(host.parentElement!==rail)rail.prepend(host);
    host.hidden=false;
    variablePanel.select(name);
    active(f);
    for(const button of activators)button.setAttribute('aria-pressed',String(button.dataset.symbol===name));
    if(manual&&narrow())host.scrollIntoView({block:'nearest'});
  }
  const byMode={
    pd:[['Kp','位置增益'],['Kd','速度增益'],['τ','合力矩']],
    dynamics:[['q₁','左髋角'],['q₂','左膝角'],['G','重力矩']],
    pose:[['q','左膝角'],['Δx','足端位移']],
    inertia:[['J','膝下惯量'],['n','减速比']]
  };
  const relevant=[];
  formulas.forEach((f,i)=>{
    const mode=formulaTargets.has(key)&&preset(key,f.dataset.tex);
    if(!f.id)f.id='study-eq-'+(i+1);
    const a=anchor('', '#'+f.id);
    const title=formulaTitle(f);
    const badge=node('span',num(i+1));
    a.append(badge,node('span',title));
    a.title=f.dataset.tex;
    a.onclick=e=>{
      if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
      e.preventDefault();history.replaceState(null,'','#'+f.id);jump(f);
    };
    anchors.set(f,a);list.append(a);
    if(!mode)return;
    const symbols=byMode[mode];
    relevant.push({mode,f,symbols});
    // A single keyboard-accessible control row per article. Subsequent formulas
    // can reuse the panel via matching symbols, without another toolbar.
    if(activators.length||f.closest('section')?.id==='inertia')return;
    const picks=node('div',undefined,'study-symbols');
    picks.append(node('span','教学机器人对照'));
    for(const [id,title] of symbols){
      const b=node('button',id);
      b.type='button';b.title=title;b.setAttribute('aria-label',id+' · '+title);
      b.dataset.symbol=id;
      b.setAttribute('aria-pressed','false');
      b.onclick=()=>reveal(f,mode,id);
      picks.append(b);activators.push(b);
    }
    f.after(picks);
  });
  // Keep the hash targets available, but only duplicate KaTeX when the list opens.
  let previewsReady=false;
  function fillPreviews(){
    if(previewsReady||!details.open||!window.katex)return;
    previewsReady=true;
    for(const [f,a] of anchors){
      const preview=f.querySelector('.katex-html')?.cloneNode(true);
      if(!preview)continue;
      // Reuse the exact typesetting. Keep the preview out of the article
      // selector used by copy and code tools.
      const math=node('span',undefined,'study-formula-preview katex');
      math.append(preview);a.append(math);
    }
  }
  function wireMath(){
    fillPreviews();
    for(const {mode,f,symbols} of relevant){
      const all=f.querySelectorAll('.katex-html .mathnormal');
      for(const token of all){
        const index=token.textContent;
        const term=token.parentElement.textContent.replace(/[^a-zA-Z0-9τ]/g,'');
        let found;
        if(mode==='pd'){
          if(index==='K'&&/^K[pd]$/.test(term))found=symbols[term==='Kd'?1:0];
          if(index==='τ'&&/^τ[PD]$/.test(term))found=symbols[term==='τD'?1:0];
        }else if(mode==='dynamics'){
          if(index==='q'&&/^q[12]$/.test(term))found=symbols[term==='q2'?1:0];
          if(index==='G')found=symbols[2];
        }else if(mode==='inertia'){
          if(index==='J'&&term.startsWith('JL'))found=symbols[0];
          if(index==='n')found=symbols[1];
        }else if(index==='q'&&term==='qi')found=symbols[0];
        else if(index==='x'&&token.previousElementSibling?.textContent==='Δ')found=symbols[1];
        if(!found)continue;
        token.classList.add('study-term');
        token.title='教学机器人对照 · '+found[1];
        token.onclick=()=>reveal(f,mode,found[0]);
        token.onmouseenter=()=>{if(!narrow())reveal(f,mode,found[0],true);};
      }
    }
  }
  const outline=toc.closest('.reading-toc');
  heading.setAttribute('aria-label',heading.textContent);
  const showList=()=>{
    details.open=desktop.matches;
    heading.textContent=(mobile.matches?'公式 · ':'公式索引 · ')+formulas.length;
    rail.classList.toggle('glass',!mobile.matches);
    if(narrow()){
      if(variablePanel?.host.parentElement===rail)variablePanel.host.remove();
      if(mobile.matches)outline.append(rail);
      else outline.before(rail);
    }else{
      article.after(rail);
      if(variablePanel&&variablePanel.host.parentElement!==rail)rail.prepend(variablePanel.host);
    }
  };
  showList();
  wireMath();
  if(!window.katex)window.addEventListener('load',wireMath,{once:true});
  desktop.addEventListener('change',showList);
  mobile.addEventListener('change',showList);
  details.addEventListener('toggle',()=>{
    fillPreviews();
    if(!mobile.matches||!details.open)return;
    if(current)list.scrollTop=current.offsetTop;
    if(list.getBoundingClientRect().bottom>innerHeight)outline.scrollIntoView({block:'start'});
  });
  document.addEventListener('click',event=>{
    if(mobile.matches&&details.open&&!details.contains(event.target))details.open=false;
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&mobile.matches&&details.open){
      details.open=false;
      heading.focus({preventScroll:true});
    }
  });
  const requested=location.hash.slice(1);
  const target=formulas.find(f=>f.id===requested);
  if(target)jump(target);
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      // A long jump can bring several equations into view at once.
      const visible=entries.filter(entry=>entry.isIntersecting);
      const requested=visible.find(entry=>'#'+entry.target.id===location.hash);
      const distance=({boundingClientRect:r})=>Math.abs(r.top+r.height/2-innerHeight/2);
      const near=requested||visible.sort((a,b)=>distance(a)-distance(b))[0];
      if(near)active(near.target);
    },{rootMargin:'-25% 0px -30%'});
    for(const f of formulas)observer.observe(f);
  }
}

// Preserve the original anchors and any version controls. Only one place
// decides which shortcuts appear in the header and how the rest are grouped.
function organizeLinks(meta,prerequisite){
 const selector=meta.querySelector('#rsl-version'),label=meta.querySelector('label[for="rsl-version"]');
 if(selector&&label){
   const group=node('div',undefined,'study-version');
   label.before(group);
   group.append(label,selector);
 }
 const links=[...meta.querySelectorAll(':scope > a')],targets=new Set();
 const local=a=>a.getAttribute('href')?.startsWith('#');
 const source=links.find(a=>/^(论文原文|作者原文|在线原书|GitHub 仓库|本版源码)$/.test(a.textContent));
 const primary=source||links.find(a=>local(a)&&a.hash!=='#b93-live')||links[0];
 for(const a of [primary,prerequisite])if(a?.href)targets.add(a.href);
 const here=[],related=[];
 for(const a of links){
   if(a===primary)continue;
   if(targets.has(a.href)){a.remove();continue}
   targets.add(a.href);
   (local(a)?here:related).push(a);
 }
 if(!prerequisite&&!here.length&&!related.length)return;
 if(!prerequisite&&here.length+related.length===1&&!meta.querySelector('.study-citation'))return;
 const more=node('details',undefined,'study-links');
 more.setAttribute('name','study-actions');
 more.append(node('summary','相关资料'));
 const group=(title,items)=>{
   if(!items.length)return;
   const row=node('div');
   row.append(node('strong',title),...items);
   more.append(row);
 };
 group('先修',prerequisite?[prerequisite]:[]);
 group('本页',here);
 group('延伸阅读',related);
 meta.append(more);
}

export function studyReader(type,key,article,rail){
  const lesson=type==='course'&&lessonFor(key);
  const hero=document.querySelector('.reading-hero');
  const prerequisite=lesson&&courseOverview(lesson,hero);
  organizeLinks(document.getElementById('readingMeta'),prerequisite);
  indexMath(type==='course'?key:'',article,rail);
}
