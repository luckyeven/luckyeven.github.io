// Serve docs/ locally and pass its URL as the first argument.
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:850},reducedMotion:width===320?'reduce':'no-preference'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(4500);
 if(width===320)await page.addInitScript(()=>localStorage.setItem('notes-theme-v1','dark'));
 await page.goto(base+'sm-studio.html#graph/b93');
 const at=q=>page.locator(q);
 const next=at('[data-walk="1"]'),back=at('[data-walk="-1"]');
 await at('.ng-current').waitFor();
 assert.equal(await at('.ng-current').getAttribute('data-edge'),'oa');
 assert.equal(await at('.ng-dot').evaluate(el=>getComputedStyle(el).animationName),width===320?'none':'ng-travel');
 await next.click();
 assert.match(await at('.ng-signal b').innerText(),/Actor → 动力学/);
 await at('[data-phase="1"]').click();
 await back.click();
 assert.equal(await at('.ng-current').getAttribute('data-edge'),'tf');
 await next.click();
 assert.equal(await at('.ng-current').getAttribute('data-edge'),'fv');
 assert.equal(await at('.ng-locked').count(),2);
 await at('[data-phase="2"]').click();
 assert.equal(await at('.ng-step').getAttribute('data-port'),'a');
 assert.equal(await at('.ng-dot').count(),0);
 await back.click();
 assert.equal(await at('.ng-current').getAttribute('data-edge'),'ao');
 for(const mode of ['b93','ppo','amp']){
  await at('[data-mode="'+mode+'"]').click();
  const completed=await page.evaluate(()=>{
   const app=document.querySelector('.ng');
   const q=s=>app.querySelector(s);
   return [...app.querySelectorAll('[data-job]')].map(button=>{
    button.click();
    const edges=[];
    const next=q('[data-walk="1"]');
    for(let i=0;i<24;i++){
     const arrow=q('.ng-current');
     const note=q('.ng-signal span').textContent;
     const info=q('.ng-signal b').textContent;
     if(!note||!info||note.includes('undefined')||info.includes('undefined'))throw Error('Missing path explanation');
     if(document.documentElement.scrollWidth>window.innerWidth)throw Error('Overflow: '+info);
     if(arrow){
      const edge=arrow.dataset.edge;
      if(arrow.querySelector('title').textContent!==note)throw Error('Mismatched label '+edge);
      if(app.querySelectorAll('.ng-dot').length!==1)throw Error('Expected one moving edge');
      for(const id of edge)if(!q('[data-port="'+id+'"]').classList.contains('ng-on'))throw Error('Inactive endpoint');
      edges.push(edge);
     }
     if(next.disabled){
      if(button.dataset.job!=='0'&&app.querySelectorAll('.ng-step').length!==1)throw Error('Wrong update count');
      return edges.length;
     }
     next.click();
    }
    throw Error('No terminal state');
   });
  });
  assert.deepEqual(completed,({b93:[3,6,15,4],ppo:[6,4,4],amp:[9,4,4,4]})[mode]);
 }
 await at('[data-job="0"]').click();
 await at('.ng [data-play]').click();
 await at('.ng-current[data-edge="ae"]').waitFor();
 await at('.ng [data-play]').click();
 assert.ok(await at('.ng-paused').count());
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS',width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{for(const width of [320,1280])await check(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
