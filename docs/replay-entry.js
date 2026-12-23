import {frameworks,replayRoute,selectionURL} from './replay-frameworks.js?v=674200';

const $=id=>document.getElementById(id);
const url=new URL(location.href);
const route=replayRoute(url);
const clipID=url.searchParams.get('clip')?.toLowerCase();

function showPicker(){
 const list=$('frameworkCards');
 if(route.unknown)$('unknownFramework').hidden=false;
 for(const item of frameworks){
  const link=$('frameworkCard').content.firstElementChild.cloneNode(true);
  const find=key=>link.querySelector('[data-'+key+']');
  const clip=item.clips.find(c=>c.id.toLowerCase()===clipID);
  const target=selectionURL(url,item);
  if(clip){
   target.searchParams.set('clip',clip.id);
   $('studio').href='motions.html?clip='+encodeURIComponent(clip.id);
   find('motion').textContent='已选动作 · '+clip.title;
  }else{
   target.searchParams.delete('clip');
   find('motion').textContent=clipID?'当前动作不可用，将打开默认动作':'内置回放 · 支持本机 '+item.format+' 权重';
  }
  link.href=target.href;
  link.dataset.framework=item.id;
  find('name').textContent=item.name;
  find('spec').textContent=[item.robot,item.joints+' 个关节',item.clips.length+' 段动作'].join('  ·  ');
  find('description').textContent=item.description;
  find('image').src=item.image;
  list.append(link);
 }
 $('frameworkPicker').hidden=false;
}

async function openPlayer(){
 const lab=route.kind==='lab';
 const swap=$('frameworkSwitch');
 swap.href=selectionURL(url).href;
 swap.hidden=lab;
 if(lab){
  $('mode').href=swap.href;
  $('bootText').textContent='正在打开动作跟踪实验…';
 }else{
  $('frameworkName').textContent=route.framework.name;
  $('bootText').textContent='正在打开 '+route.framework.name+'…';
 }
 $('replayBoot').hidden=false;
 try{
  // The viewer measures its parent during initialization. Reveal it before starting playback.
  const player=lab?await import('./replay.js?v=674200'):await route.framework.load();
  $('replayBoot').hidden=true;
  $('replayApp').hidden=false;
  await player.startReplay();
 }catch(error){
  console.error(error);
  $('replayApp').hidden=true;
  $('replayBoot').hidden=false;
  $('bootText').textContent='播放器加载失败，请检查网络后重试。';
  $('bootRetry').href=url.href;
  $('bootRetry').hidden=false;
 }
}

if(route.kind==='picker')showPicker();
else openPlayer();
