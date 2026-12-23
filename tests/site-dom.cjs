// Offline navigation & lesson integration. See README for the development-only dependency.
const {JSDOM}=require('jsdom');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../docs');
const katex=require('../docs/vendor/katex/katex.min.js');
const byId=id=>document.getElementById(id);
const all=selector=>[...document.querySelectorAll(selector)];
const wait=ms=>new Promise(done=>setTimeout(done,ms));
async function until(fn){
  for(let i=0;i<120;i++){if(fn())return;await wait(10);}
  assert.fail('等待超时 '+location.href+' '+byId('loading')?.textContent);
}
function install(page,query=''){
  const dom=new JSDOM(readFileSync(path.join(root,page),'utf8'),{
    url:'https://luckyeven.github.io/'+page+query,pretendToBeVisual:true
  });
  const w=dom.window;
  Object.assign(globalThis,{window:w,document:w.document,location:w.location,history:w.history,
    localStorage:w.localStorage,sessionStorage:w.sessionStorage,addEventListener:w.addEventListener.bind(w),
    innerHeight:800,innerWidth:1280,scrollY:0,Option:w.Option,DOMParser:w.DOMParser,
    Event:w.Event,CustomEvent:w.CustomEvent,HTMLElement:w.HTMLElement,HTMLInputElement:w.HTMLInputElement,
    requestAnimationFrame:w.requestAnimationFrame.bind(w),cancelAnimationFrame:w.cancelAnimationFrame.bind(w),
    ResizeObserver:class{observe(){}disconnect(){}},IntersectionObserver:class{observe(){}disconnect(){}unobserve(){}},
    setInterval:()=>0
  });
  w.matchMedia=globalThis.matchMedia=()=>({matches:false,addEventListener(){}});
  w.HTMLElement.prototype.scrollIntoView=w.scrollTo=()=>{};
  w.HTMLCanvasElement.prototype.getContext=()=>null; // jsdom does not paint.
  w.katex=globalThis.katex=katex;
  const append=w.document.head.append.bind(w.document.head);
  w.document.head.append=(...nodes)=>{
    append(...nodes);
    for(const n of nodes)if(n.tagName==='LINK')queueMicrotask(()=>n.onload?.());
  };
  globalThis.fetch=async url=>{
    const p=new URL(url,w.location);
    if(p.origin!==w.location.origin)return new Response('',{status:503});
    try{return new Response(readFileSync(path.join(root,p.pathname.slice(1))));}
    catch{return new Response('',{status:404});}
  };
  return w;
}
function unique(){
  const ids=all('[id]').map(x=>x.id);
  assert.deepEqual(ids.filter((id,i)=>ids.indexOf(id)!==i),[],location.href);
}
async function main(){
  const {courses,experiments,tools,topics}=await import('../docs/engineering.js');
  const {lessonsB93}=await import('../docs/b93-path.js');
  const w=install('index.html');
  const catalogFiles=['communities.json','lessons/index.json','papers.json','repos.json'];
  const requests=[],read=globalThis.fetch;
  globalThis.fetch=(url,options)=>{
    const file=new URL(url,location).pathname.slice(1);
    if(catalogFiles.includes(file))requests.push(file);
    return read(url,options);
  };
  await import('../docs/roadmap.js');
  await import('../docs/portal.js');
  await import('../docs/sm-map.js');
  await import('../docs/catalog-ui.js');
  await until(()=>byId('sketch').querySelector('svg'));
  const route=(url)=>{history.replaceState(null,'',url); w.dispatchEvent(new Event('popstate'));};
  assert.equal(byId('maps').hidden,false);
  assert.equal(byId('home').hidden,true);
  assert.equal(all('#maps .lm-card').length,7);
  route('/#home');
  for(const host of ['#smTrail .railInner','#smTrail .mapintro','#lab-nav']){
    assert.equal(all(host+' a[href="xuandun.html"]').length,1,host);
  }
  unique();
  const stored={href:'read.html?course=motor-sizing#inertia',id:'course:motor-sizing',title:'选型',section:'惯量'};
  localStorage.setItem('notes-recent-v2',JSON.stringify(stored));
  w.dispatchEvent(new w.StorageEvent('storage',{key:'notes-recent-v2'}));
  const resume=byId('lastStudy').querySelector('a');
  assert.equal(resume.target,'');
  assert.ok(resume.href.endsWith('read.html?course=motor-sizing&resume=1#inertia'));
  for(const [id,file] of [['paperCount','papers'],['repoCount','repos'],['communityCount','communities']]){
    assert.equal(+byId(id).textContent,require('../docs/'+file+'.json').length,id);
  }
  assert.ok(!byId('home').hidden);
  for(const page of ['roadmap','tools','labs','home'])route('/#'+page);
  assert.deepEqual(requests,[]);
  for(const [q,href] of [['教学机器人 URDF','xuandun.html'],['Kp/Kd','beyondmimic-pd#lab'],['BeyondMimic','course=beyondmimic-pd'],['Muon','book-math#muon'],['伯德图','bode#bode-lab'],['四元素','humanoid-imu#quaternion'],['ONNX','toolkit#onnx'],['2402.18380','paper=2402.18380'],['WMsysID','paper=2612.25700'],['世界模型 系统辨识','paper=2612.25700']]){
    byId('quickQuery').value=q;
    byId('quickForm').requestSubmit();
    assert.equal(location.hash,'#search');
    await until(()=>all('#searchItems a').some(a=>a.href.endsWith(href)));
  }
  for(const [hash,id,items] of [['labs','labList',experiments],['tools','toolList',tools]]){
    route('/#'+hash);assert.ok(!byId(hash).hidden);assert.equal(byId(id).querySelectorAll('.portal-card').length,items.length);
  }
  route('/#cases');
  assert.equal(location.hash,'#tools');
  assert.ok(!byId('tools').hidden);
  assert.equal(all('#cases,a[href$="#cases"],a[href*="course=faults"]').length,0);
  route('/#xuandun');
  assert.equal(all('#b93Cards .portal-card').length,lessonsB93.length);
  all('#b93Groups button')[1].click();
  assert.ok(all('#b93Cards .portal-card').length<lessonsB93.length);
  route('/#papers');assert.ok(!byId('library').hidden);
  for(const [view,id] of [['papers','2508.08241'],['repos','HybridRobotics/whole_body_tracking']]){
    route('/?view='+view+'&q=BeyondMimic&focus='+encodeURIComponent(id)+'#index');
    assert.ok(document.querySelector('#results [data-result="'+id+'"] a[href="read.html?course=beyondmimic-pd"]'),view);
  }
  route('/?view=papers&q=WMsysID#index');
  assert.ok(document.querySelector('#results [data-result="2612.25700"] a[href="read.html?paper=2612.25700"]'));
  route('/?view=papers&q=2402.18380#index');
  assert.equal(byId('query').value,'2402.18380');
  assert.ok(document.querySelector('#results [data-result="2402.18380"] .lesson-link'));
  assert.deepEqual(requests.sort(),catalogFiles);
  console.log('PASS · 首页、搜索、旧链接和研究目录');
  w.close();

  const pages=new Map();
  for(const {href} of [...courses,...experiments,...tools,...topics]){
    if(/^(derive|engineering|physics)\.html/.test(href)){
      const target=new URL(href,'https://luckyeven.github.io/');
      const demo=install(target.pathname.slice(1),target.search);
      if(target.hash)assert.ok(byId(target.hash.slice(1)),href);
      assert.ok(document.querySelector('main'),href);
      demo.close();continue;
    }
    if(href==='xuandun.html'){
      const lab=install(href);
      for(const page of ['engineering','physics']){
        assert.ok(document.querySelector('.lab-header nav a[href="'+page+'.html"]'));
      }
      for(const id of ['stage','regions','reset','sliders','time','play'])assert.ok(byId(id));
      assert.ok(document.querySelector('a[download][href="model/xuandun_b93.zip"]'));
      lab.close();continue;
    }
    const [key,hash]=href.split('?')[1].split('#');
    if(!pages.has(key))pages.set(key,new Set());
    pages.get(key).add(hash);
  }
  for(const {key} of lessonsB93){
    const name='course='+key;
    if(!pages.has(name))pages.set(name,new Set());
    pages.get(name).add('b93-live');
  }
  pages.set('course=acceptance',['method','equations','calculation']);
  pages.set('paper=2612.25700',['equations','simulation','hardware','code','evidence','sources']);
  pages.set('paper=2402.18380',['simulation']);
  pages.set('paper=2612.06297',['equations','simulation']);
  pages.set('paper=closing-the-loop',['deploy','mechanism']);
  let i=0;
  for(const [query,anchors] of pages){
    const reader=install('read.html','?'+query+(query==='course=acceptance'?'#simulation':''));
    await import('../docs/reader.js?case='+i++);
    await until(()=>!byId('reader').hidden||byId('loading').querySelector('h2'));
    assert.ok(!byId('reader').hidden,query+' '+byId('loading').textContent);
    unique();
    for(const id of anchors)assert.ok(byId(id),query+'#'+id);
    const errors=all('.katex-error').map(n=>n.textContent);
    assert.deepEqual(errors,[],query);
    assert.ok(all('.katex').length>0||!all('[data-tex]').length,'公式 '+query);
    if(query==='course=motor-sizing'){
      all('#inertia button').at(-1).click();
      assert.equal(all('#inertia b')[0].textContent,'0.187272');
      const prefs=JSON.parse(localStorage.getItem('notes-sliders-v1:course:motor-sizing'));
      assert.deepEqual(Object.values(prefs),[51]);
      byId('lab').getBoundingClientRect=()=>({top:-500,bottom:112});
      byId('inertia').getBoundingClientRect=()=>({top:112,bottom:851});
      for(const section of [...byId('article').children].slice(2))section.getBoundingClientRect=()=>({top:900,bottom:1300});
      reader.dispatchEvent(new Event('scroll'));
      await wait(320);
      byId('inertia').getBoundingClientRect=()=>({top:340,bottom:1051});
      reader.dispatchEvent(new Event('scroll'));
      all('#inertia button').at(-1).click();
      await wait(320);
      byId('inertia').getBoundingClientRect=()=>({top:718,bottom:1460});
      reader.dispatchEvent(new Event('scroll'));
      reader.dispatchEvent(new Event('pagehide'));
      assert.equal(JSON.parse(localStorage.getItem('notes-recent-v2')).href,stored.href);
      reader.dispatchEvent(new Event('wheel'));
      reader.dispatchEvent(new Event('scroll'));
      await wait(320);
      assert.ok(JSON.parse(localStorage.getItem('notes-recent-v2')).href.endsWith('#lab'));
      const ratio=all('#inertia input')[0];
      ratio.value=0;ratio.dispatchEvent(new Event('input'));
      assert.equal(all('#inertia b')[0].textContent,'—');
    }
    if(query==='paper=2612.25700'){
      assert.equal(all('#hardware table').length,2);
      assert.equal(all('#equations .equation-card').length,5);
      assert.ok(byId('code').textContent.includes('def identify(A)'));
      const press=label=>all('.wm-lab button').find(b=>b.textContent===label).click();
      const inertia=()=>Number(document.querySelector('.wm-metric strong').textContent);
      press('匀速');press('看第 200 步');assert.equal(inertia(),.43566);
      press('交替加减速');press('看第 200 步');assert.equal(inertia(),.18);
      press('回到起点');assert.equal(inertia(),.3);
    }
    if(['course=identification','course=world-model','course=actuator-sysid'].includes(query)){
      assert.ok(document.querySelector('#readingMeta a[href$="read.html?paper=2612.25700"]'));
    }
    assert.equal(all('#article input[type="file"]').length,0,query+' 不应依赖上传文件');
    assert.equal(all('#article a[href*="toolkit#model"],#article a[href*="acceptance#simulation"]').length,0,query);
    if(query==='course=acceptance'){
      assert.equal(location.hash,'#calculation');
      assert.ok(!byId('simulation'));
      assert.match(byId('calculation').textContent,/0\.1414/);
    }
    if(query==='course=toolkit'){
      assert.ok(!byId('model'));
      assert.ok(!all('#article textarea').length);
      for(const id of ['can','onnx','ppo'])assert.ok(byId(id).querySelector('input,button'),id);
    }
    if(query==='paper=2612.06297'){
      const inputs=all('.symbol-choice select');
      assert.ok(inputs.length>=2);
      inputs.forEach((n,i)=>{n.value=String(i);n.dispatchEvent(new Event('change'));});
      assert.match(byId('simulation').textContent,/全部答对/);
    }
    console.log('PASS · '+query+' · '+[...anchors].join(', '));
    reader.close();
  }
  console.log('PASS · '+pages.size+' 个阅读入口');
}
module.exports={install,until,byId,all,root};
if(require.main===module)main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
