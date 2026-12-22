// Serve docs/ as a static directory. Run with CHROMIUM=/path/to/chrome node tests/project-reader.cjs URL.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const host=process.argv[2]||'http://127.0.0.1:8947/';
async function walk(browser,width,height){
 const phone=width<821;
 const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
 page.setDefaultTimeout(10000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const at=selector=>page.locator(selector);
 const visible=selector=>at(selector).waitFor({state:'visible'});
 async function fits(){
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,page.url());
 }
 await page.goto(host);
 await visible('#smLand3');
 assert.equal(await at('#delay-lab').isVisible(),false);
 const seventh=at('.entry[data-lesson="6"]');
 for(const back of ['history','button']){
  await seventh.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
  const y=await page.evaluate(()=>scrollY);
  if(phone)await seventh.tap();else await seventh.click();
  await visible('#smReader .quiz');
  assert.equal(await at('dialog[open]').count(),0);
  assert.equal(await at('.site-dock').isVisible(),false);
  assert.equal(await at('.lesson-step').count(),9);
  assert.match(await at('#smTopic').innerText(),/训练、Play 与权重选择/);
  if(await at('[data-toc]').isVisible()){
   await at('[data-toc]').click();await at('#smPanel [data-to="3"]').click();
  }else await at('.chapter-list [data-to="3"]').click();
  await at('.chapter-list [data-to="3"][aria-current]').waitFor({state:'attached'});
  await page.waitForFunction(()=>document.querySelector('#sm-step-4').getBoundingClientRect().top<110);
  await fits();
  if(back==='history')await page.goBack();else await at('[data-back]').click();
  await visible('#smLand3');
  await page.waitForFunction(before=>Math.abs(scrollY-before)<3,y);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.ok(Math.abs(y-await page.evaluate(()=>scrollY))<3,'map position changed');
 }
 await page.goto(host+'#sm-7');
 await visible('[data-resume]');
 await at('button[data-font]').click();
 await at('.lesson-sheet button').last().click();
 for(let i=1;i<=8;i++){
  await page.goto(host+'#sm-'+i);
  await visible('#smReader[data-font="20"] .quiz');
  await page.evaluate(()=>document.querySelectorAll('.prose details').forEach(d=>d.open=true));
  assert.ok(await at('.lesson-step').count()>=5);
  assert.equal(await at('.prose [data-sm-calc]').count(),1);
  assert.equal(await at('.katex-error').count(),0);
  assert.equal(await at('.command pre').evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1).length),0);
  await fits();
 }
 await page.goto(host+'#delay-lab');
 await visible('#delaySteps');
 await at('#delaySteps').evaluate(el=>el.value='0');
 await at('#delaySteps').dispatchEvent('input');
 assert.match(await at('#delayMath').innerText(),/0\.0°/);
 await at('#delaySteps').evaluate(el=>el.value='2');
 await at('#delaySteps').dispatchEvent('input');
 assert.match(await at('#delayMath').innerText(),/14\.4°/);
 await fits();
 await page.goto(host+'#roadmap');
 await visible('#roadmap');
 assert.equal(await at('#smTrail').isVisible(),false);
 await fits();assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS · '+width+'×'+height+' · 8 lessons, map return, reader, delay and course routes');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-dev-shm-usage']});
 try{for(const [w,h] of [[390,844],[320,740],[844,390],[1366,920]])await walk(browser,w,h)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
