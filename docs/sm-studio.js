import {route} from './sm-route.js?v=2';
import {mapAt} from './map-courses.js';
const modules={
 flow:['训练全景','SuperMimic 训练全景',8,'M6 4l11 8-11 8zM21 5v14',()=>import('./sm-flow.js?v=674200')],
 graph:['网络图','网络与梯度',6,'M5 6l14 6-14 6M5 6v12 M2 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0m0 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0m14-6a3 3 0 1 0 6 0 3 3 0 1 0-6 0',()=>import('./sm-graph.js?v=674200')],
 neural:['神经元','九个参数的神经网络',5,'M3 19h18M12 3v18M2 16c6 0 7 0 10-6s5-5 10-5',()=>import('./sm-neural.js?v=674200')],
 iteration:['逐帧回放','训练迭代播放器',10,'M5 3v18l15-9z',()=>import('./sm-iteration.js?v=674200')],
 source:['读源码','源码与公式',8,'m7 6-5 6 5 6m10-12 5 6-5 6M14 3l-4 18',()=>import('./sm-source.js?v=674200')],
 faults:['查故障','训练故障诊断',12,'M2 12h5l3-8 4 16 3-8h5',()=>import('./sm-faults.js?v=3')],
 projects:['动手练习','动手练习',4,'M4 16 16 4l4 4L8 20H4zM13 7l4 4',()=>import('./sm-projects.js?v=674200')]
};
const keys=Object.keys(modules),q=s=>document.querySelector(s);
const from=new URLSearchParams(location.search).get('from');
const source=from?.startsWith('map-')?mapAt('#'+from):null;
const back=source?.lesson||route.find(r=>r.id===from);
if(back){
 const number=(back.index??back.position)+1;
 q('#st-back').href='index.html'+back.hash;
 q('#st-back span').textContent='返回第 '+number+' 课';
 if(source?.lesson){
  q('#st-back').setAttribute('aria-label','返回 '+source.course.name+' 第 '+number+' 课');
  q('footer a').href='index.html'+source.course.hash;
  q('footer a').textContent='返回 '+source.course.name+' 地图';
 }
}
q('#st-nav').innerHTML=keys.map(k=>`<a href="#${k}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${modules[k][3]}"/></svg>${modules[k][0]}</a>`).join('');
let active;
const go=(key,option='')=>location.hash='#'+key+(option?'/'+option:'');
async function show(){
 active?.abort();
 active=new AbortController();
 const {signal}=active;
 let [key,option='']=location.hash.slice(1).split('/');
 if(!keys.includes(key))key='graph';
 if(!/^[a-z0-9]{1,16}$/.test(option))option='';
 const [,title,lesson,,load]=modules[key],n=keys.indexOf(key);
 const next=keys[(n+1)%keys.length];
 for(const a of q('#st-nav').children){if(a.hash==='#'+key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
 document.title=title+' · SuperMimic 实验室';
 q('h1').textContent=title;
 function setLesson(lesson,variant){
 if(signal.aborted)return;
 if(variant&&location.hash!=='#'+key+'/'+variant)history.replaceState(history.state,'','#'+key+'/'+variant);
 q('#st-lesson').href='index.html'+route[lesson-1].hash;
 q('#st-lesson').innerHTML='第 '+lesson+' 课<span> · '+route[lesson-1].title+'</span> ↗';
 }
 setLesson(lesson);
 q('#st-next').href='#'+next;q('#st-next').textContent=modules[next][1]+' →';
 const root=document.createElement('div');
 root.id='st-root';q('#st-root').replaceWith(root);
 window.scrollTo(0,0);
 try{
  const mod=await load();
  if(!signal.aborted)await mod.mount(root,{signal,go,option,setLesson});
 }catch(error){
  if(signal.aborted)return;
  console.error(error);
  root.innerHTML='<p class="card">实验未载入，请检查连接。 <button type="button">重试</button></p>';
  root.querySelector('button').onclick=()=>location.reload();
 }
}
window.addEventListener('hashchange',show);
show();
