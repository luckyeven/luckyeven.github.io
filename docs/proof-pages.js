// Secondary explanations stay off the critical rendering path.
const key=location.pathname.split('/').at(-1).replace(/\.html$/,'')||'index';
const root=key==='index'?document.querySelector('#labs'):document.body;
function prepare(){
 if(!root)return;
 import('./proof.js?v=674200').then(m=>m.install(root,key));
}
if(key!=='index'||location.hash==='#labs'){
 if('requestIdleCallback' in window)requestIdleCallback(prepare,{timeout:900});
 else setTimeout(prepare,0);
}else{
 const show=()=>{
  if(location.hash==='#labs'){
   removeEventListener('hashchange',show);prepare();
  }
 };
 addEventListener('hashchange',show);
}
