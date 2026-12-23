// Serve docs/ locally and pass the site URL as the first argument.
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function check(browser,width,height){
 const page=await browser.newPage({viewport:{width,height},isMobile:width<800,hasTouch:width<800,reducedMotion:'reduce'});
 page.setDefaultTimeout(6000);
 const at=q=>page.locator(q);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const ok=async label=>{
  const diff=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert.equal(diff,0,label);
  assert.equal(await at('.katex-error').count(),0,label);
  assert.deepEqual(errors,[],label);
 };
 const click=async q=>at(q).first().click();
 const tab=async (id,el)=>{await click('#st-nav a[href="#'+id+'"]');await at(el).first().waitFor();await ok(id)};
 await page.goto(base+'#sm-ppo');
 await at('.sd-depth').waitFor();
 for(const mode of [1,2,3,0]){
  await click('[data-depth="'+mode+'"]');
  await ok('depth '+mode);
  if(mode===1){
   assert.equal(await at('.sd-brief:visible').count(),9);
   await click('.sd-brief button');assert.ok(await at('.sd-expanded').count());
  }
 }
 await at('#sm-step-5').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
 for(const mode of [1,2,3,0]){
  // An automatic scrollIntoView on a sticky button changes the page before
  // a click. Tap its visible coordinates directly, as a reader would.
  const b=await at('[data-depth="'+mode+'"]').boundingBox();
  if(width<800)await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  else await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  await page.waitForFunction(n=>document.querySelector('#smReader').dataset.depth===String(n),mode);
  const y=await at('#sm-step-5').evaluate(el=>el.getBoundingClientRect().top);
  assert.ok(Math.abs(y-104)<12,'reading position '+mode+' '+y);
 }
 await click('.sd-terms');await at('.sd-search').fill('bootstrap');
 assert.equal(await at('.sd-list>div').count(),1);
 await click('#smPanel [data-close]');
 await click('.sd-word:visible');
 await at('.sd-meaning').waitFor();
 await page.keyboard.press('Escape');await at('.sd-meaning').waitFor({state:'hidden'});
 await click('.sd-links a[href*="graph/ppo"]');
 await at('.ng-board').waitFor();await ok('graph');
 assert.match(await at('#st-back').getAttribute('href'),/#sm-ppo/);
 await click('[data-mode=amp]');await click('.ng-pick [data-net=d]');
 await click('[data-mode=b93]');await click('[data-phase="1"]');
 await click('[data-cut="1"]');assert.match(await at('.ng-answer').innerText(),/detach/);
 await click('.theme-toggle');
 await tab('neural','.nn-canvas svg');
 const weight=at('[data-param="0"] b');
 assert.equal(await weight.innerText(),'0.6');
 await click('[data-nphase="2"]');assert.notEqual(await weight.innerText(),'0.6');
 await click('[data-nphase="3"]');assert.match(await at('.nn-desc').innerText(),/第 1 次/);
 await click('[data-reset]');await at('.nn-edit select').first().selectOption({index:1});
 await at('.nn-edit select').last().selectOption('0.5');
 for(const [i,val] of ['1','-1','-1'].entries())await at('[data-input="'+i+'"]').fill(val);
 for(let i=0;i<10;i++)await click('[data-again]');
 assert.match(await at('.nn-desc').innerText(),/暂停更新/);assert.doesNotMatch(await at('.nn-area').innerText(),/Infinity|NaN/);
 await ok('neural large');
 await tab('iteration','.it-score');
 await at('[data-env]').selectOption('256');
 await at('#st-root input').first().fill('82');
 assert.match(await at('.it-score').innerText(),/20\s*\/\s*20/);
 await click('[data-prev]');await click('[data-source]');
 await at('.sc-lines button').first().waitFor();
 for(const key of ['ppo','amp','b93']){
  await click('[data-program='+key+']');
  await at('.sc-grid').waitFor();
  for(const stage of await at('.sc-steps button').all()){
   await stage.click();
   await ok('source '+key);
   assert.ok(await at('.sc-lines [aria-pressed=true]').evaluate(el=>{
    const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect();
    return a.bottom<=b.bottom+1&&a.top>=b.top-1;
   }));
   await click('.sc-lines button');
  }
 }
 await tab('faults','.fl-plot');
 for(let i=0;i<8;i++){
  if(await at('.fl-select select').isVisible())await at('.fl-select select').selectOption({index:i});
  else await at('[data-fault]').nth(i).click();
  await at('.fl-panel .seg button').last().click();await ok('fault '+i);
 }
 // Readers coming back from the earlier exercises already have notes and checks.
 await page.evaluate(()=>{
  localStorage.setItem('sm-capstone-notes0','初始 1/16');
  localStorage.setItem('sm-capstone-0-0','1');
 });
 await tab('projects','.cp-main [data-dial]');
 const notes=at('.cp-side textarea'),dial=at('.cp-main [data-dial]'),out=at('.cp-main [data-out]');
 const openCode=async()=>{
  await click('.cp-files > summary');
  await at('.cp-files [data-copy]:enabled').waitFor();
 };
 const examples=[[0,3.65,'90'],[0,16,'0.400'],[.3,0,'0.8589'],[95,100,'2.58']];
 assert.equal(await at('.cp-tabs [data-work]').count(),examples.length);
 assert.equal(await notes.inputValue(),'初始 1/16');
 for(const [i,[initial,preset,value]] of examples.entries()){
  await click('.cp-tabs [data-work="'+i+'"]');
  assert.equal(new URL(page.url()).hash,'#projects/'+(i+1));
  assert.equal(Number(await dial.inputValue()),initial);
  assert.equal(await at('.cp-files').evaluate(el=>el.open),false);
  if(i===1||i===3){
   const play='.cp-main [data-play]';
   await click(play);
   assert.match(await at(play).innerText(),/暂停/);
   await page.waitForFunction(n=>Number(document.querySelector('.cp-main [data-dial]').value)!==n,initial);
   await click(play);
   assert.doesNotMatch(await at(play).innerText(),/暂停/);
   await dial.fill(String(initial));
  }
  const before=await out.innerText();
  await click('.cp-main [data-preset="'+preset+'"]');
  assert.equal(Number(await dial.inputValue()),preset);
  assert.ok((await out.innerText()).includes(value),'preset '+i);
  assert.notEqual(await out.innerText(),before);
  await dial.fill(String(initial));
  assert.equal(await out.innerText(),before);
  await ok('exercise '+i);
  await openCode();
  const code=at('.cp-files pre code').first();
  const full=await code.innerText();
  assert.ok(full.length>600);
  assert.doesNotMatch(full,/# TODO/);
  await click('[data-example="0"]');assert.match(await code.innerText(),/# TODO/);
  await click('[data-example="1"]');assert.equal(await code.innerText(),full);
  await click('.cp-files .cp-checks > summary');
  if(i===0)assert.ok(await at('[data-task="0"]').isChecked());
  if(i===3){
   assert.equal(await notes.inputValue(),'');
   await at('[data-task="0"]').check();
   await notes.fill('复测第 95 帧');
  }
  await ok('code '+i);
 }
 await page.reload();await notes.waitFor();
 assert.equal(new URL(page.url()).hash,'#projects/4');
 assert.equal(await notes.inputValue(),'复测第 95 帧');
 await openCode();await click('.cp-files .cp-checks > summary');
 assert.ok(await at('[data-task="0"]').isChecked());
 await click('.cp-tabs [data-work="0"]');
 assert.equal(await notes.inputValue(),'初始 1/16');
 await ok('exercise progress restored');
 await page.close();console.log('PASS',width,height);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM, args:['--no-sandbox']});
 try{for(const size of [[320,700],[390,844],[1300,880]])await check(browser,...size)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
