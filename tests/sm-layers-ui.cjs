// Run with docs/ served on port 8947, or pass the site's root URL.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const base=new URL('sm-studio.html',process.argv[2]||'http://127.0.0.1:8947/');
async function check(browser,width){
 const reduce=width===320;
 const page=await browser.newPage({viewport:{width,height:850},isMobile:width<700,hasTouch:width<700,reducedMotion:reduce?'reduce':'no-preference'});
 page.setDefaultTimeout(10000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 const at=s=>page.locator(s).first(),click=s=>at(s).click();
 const go=h=>page.goto(base.href+'#'+h);
 const dims=async expected=>{
  await at('.ml-draw canvas').waitFor();
  assert.deepEqual(await page.locator('.ml-labels b').allTextContents(),expected.map(String));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  assert.deepEqual(errors,[]);
 };
 await go('graph/b93');
 if(reduce)await click('.theme-toggle');
 await dims([135,512,256,128,31]);
 await click('.ml-inspector summary');
 await at('[data-ml-unit] option[value="3"]').waitFor({state:'attached'});
 assert.equal(await at('[data-ml-unit]').inputValue(),'3');
 assert.match(await at('.ml-numbers').innerText(),/0\.51552/);
 await at('[data-ml-layer]').selectOption('3');
 await at('[data-ml-unit]').selectOption('5');
 await at('[data-ml-from]').selectOption('2');
 assert.match(await at('.ml-link').innerText(),/∂a\[3\]\/∂W/);
 for(const [amount,value] of [[1,'0.532121'],[-1,'0.550582'],[0,'0.515524']]){
  await at('.ml-input input').fill(String(amount));
  assert.equal(await at('.ml-input>div b').innerText(),value);
  assert.equal(await at('[data-ml-from]').inputValue(),'2');
 }
 await click('[data-ml-net="0"]');await dims([710,512,256,128,32]);
 await click('[data-ml-mode="1"]');
 assert.equal(await at('.ng-stack').getAttribute('data-ml-phase'),'back');
 await click('[data-ml-play]');
 if(!reduce)assert.match(await at('[data-ml-play]').textContent(),/继续/);
 await click('[data-ml-zoom="1"]');await click('[data-ml-zoom="0"]');
 await click('[data-mode=amp]');await dims([160,1024,512,1]);
 assert.match(await at('.ml-source').textContent(),/教学权重/);
 await click('[data-mode=ppo]');await dims([813,256,128,31]);
 await click('.ng-pick [data-net=v]');await dims([813,256,128,1]);
 await click('[data-mode=b93]');await click('.ng-pick [data-net=w]');
 await dims([138,512,512,256,37]);
 await go('neural');await click('[data-expand]');
 await dims([2,2,1]);
 const result=await at('.ml-reading span').textContent();
 await click('[data-ml-width="512"]');await dims([2,512,1]);
 await click('[data-ml-col="2"]');
 assert.equal(await at('.ml-reading span').textContent(),result);
 await click('[data-small]');await click('[data-nphase="2"]');await click('[data-expand]');
 assert.equal(await at('.nn-large').getAttribute('data-ml-phase'),'back');
 await click('[data-ml-mode="0"]');
 assert.equal(await at('.nn-area').getAttribute('data-phase'),'0');
 await go('flow/collect');
 await at('.fl-robot .xd-pin:visible').waitFor();
 await click('[data-input="0"]');await click('[data-input="1"]');
 await click('[data-action]');
 if(!reduce){
  await dims([710,512,256,128,32]);
  await at('[data-ml-net="1"][aria-pressed=true]').waitFor();
  await dims([135,512,256,128,31]);
  await at('.fl-robot:visible').waitFor();
 }else{
  await dims([135,512,256,128,31]);
  await click('[data-ml-robot]');
 }
 await click('[data-close]');
 const joint=at('.fl-channels select');
 assert.equal(await joint.inputValue(),'3');
 await joint.selectOption('4');
 assert.equal(await joint.inputValue(),'4');
 assert.equal(await at('[data-close]').getAttribute('aria-pressed'),'false');
 assert.match(await at('.xd-pin b').textContent(),/左踝俯仰/);
 await click('[data-ml-actor]');await click('.ml-inspector summary');
 await at('[data-ml-unit]').selectOption('9');
 assert.equal(await joint.inputValue(),'9');
 await click('[data-ml-robot]');
 assert.match(await at('.xd-pin b').textContent(),/右膝俯仰/);
 await go('flow/5');
 await at('[data-wp=wm] canvas').waitFor();
 await dims([138,512,512,256,37]);
 for(const phase of ['back','update','forward']){
  await click('[data-wp=step]');
  assert.equal(await at('.ml-mini').getAttribute('data-ml-phase'),phase);
 }
 assert.match(await at('[data-wp=loss]').textContent(),/0\.0053354.*0\.0052955/);
 assert.match(await at('.sf-evidence').innerText(),/37 个输出偏置/);
 await click('[data-wp=reset]');await at('[data-wp=frame]').fill('0');
 assert.match(await at('[data-wp=error]').textContent(),/重合/);
 await go('flow/18');await dims([710,32,135,31]);
 for(let i=0;i<3;i++)await click('[data-fl=cut]');
 assert.equal(await at('.ml-mini').getAttribute('data-ml-phase'),'update');
 assert.deepEqual(errors,[]);
 await page.close();console.log('PASS multilayer',width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{for(const width of [1280,390,320])await check(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
