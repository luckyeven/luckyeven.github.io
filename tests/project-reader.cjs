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
 assert.equal(await at('#smTrail .plaque').count(),4);
 assert.equal(await at('#smTrail .plaque button').count(),8);
 assert.equal(await at('#smTrail [data-pick]').count(),0);
 assert.equal(await at('#site-co-create').isVisible(),false);
 const coCreate=at('#smTrail site-feedback a:visible');
 const issue='https://github.com/luckyeven/luckyeven.github.io/issues/new';
 assert.equal(await coCreate.count(),1);
 assert.equal(await coCreate.getAttribute('href'),issue);
 assert.ok((await coCreate.boundingBox()).height>=44);
 assert.match(await page.title(),/人形机器人笔记/);
 assert.equal(await at('#smTrail [data-award],#smTrail [data-lesson="-1"]').count(),0);
 assert.equal(await at('#smTrail .end').getAttribute('href'),'replay.html');
 const seventh=at('.entry[data-lesson="6"]');
 for(const back of ['history','button']){
  await seventh.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
  const y=await page.evaluate(()=>scrollY);
  if(phone)await seventh.tap();else await seventh.click();
  await visible('#smReader .quiz');
  assert.match(await page.title(),/人形机器人笔记/);
  assert.equal(await at('dialog[open]').count(),0);
  assert.equal(await at('.site-dock').isVisible(),false);
  assert.equal(await at('.lesson-step').count(),9);
  assert.match(await at('#smTopic').innerText(),/训练与选权重/);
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
 // Notes from earlier releases are still available, without a worksheet step on the map.
 await page.evaluate(()=>{
  const key='b93-supermimic-map-v1';
  const old=JSON.parse(localStorage.getItem(key));
  for(let i=0;i<8;i++)old['pass'+i]=true;
  old.n00='L01 参考帧';old.n32='足滑记录';localStorage.setItem(key,JSON.stringify(old));
 });
 await page.reload();
 await visible('#smReader .quiz');
 await at('#smReader [data-note-open]:visible').first().click();
 assert.equal(await at('#smPanel [data-note="n32"]').inputValue(),'足滑记录');
 await at('#smPanel [data-all-notes]').click();
 await at('#smPanel [data-notebook="0"]').click();
 assert.equal(await at('#smPanel [data-note="n00"]').inputValue(),'L01 参考帧');
 await at('#smPanel [data-all-notes]').click();
 const download=page.waitForEvent('download');
 await at('#smPanel [data-export]').click();
 const md=require('node:fs').readFileSync(await (await download).path(),'utf8');
 assert.ok(md.includes('L01 参考帧')&&md.includes('足滑记录'));
 await at('#smPanel .smtop [data-close]').click();
 await at('#smReader .smnav [data-next]').evaluate(e=>e.scrollIntoView({block:'center'}));
 await at('#smReader .smnav [data-next]').click();
 await visible('#smTrail');
 assert.equal(await at('#smTrail .entry.done').count(),8);
 assert.equal(await at('#smTrail [data-lesson="-1"]').count(),0);
 assert.equal(await at('dialog[open]').count(),0);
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
 const records=at('.path-records input');
 assert.equal(await records.count(),10);
 assert.equal(await records.first().isVisible(),false);
 await at('.path-history summary').click();
 await records.first().check();
 await page.reload();
 await visible('.path-history summary');
 await at('.path-history summary').click();
 assert.ok(await records.first().isChecked());
 await at('.desk-menu').click();
 const pin=at('.desk-drawer site-feedback input');
 assert.equal(await at('.desk-drawer site-feedback a').getAttribute('href'),issue);
 await pin.check();
 await at('.desk-close').click();
 await visible('#site-co-create');
 await page.reload();
 await visible('#site-co-create');
 assert.equal(await at('#site-co-create a').getAttribute('href'),issue);
 await at('.desk-menu').click();
 await pin.uncheck();
 await at('.desk-close').click();
 assert.equal(await at('#site-co-create').isVisible(),false);
 await page.goto(host+'#index');
 await at('.card .paper-source').first().waitFor();
 assert.equal(await at('#filterFields').isVisible(),false);
 await at('#filterToggle').click();
 await at('#reviewFilter').selectOption('r3');
 await visible('.library-clear');
 await at('#filterToggle').click();
 assert.equal(await at('#filterToggle').getAttribute('aria-expanded'),'false');
 await at('.library-clear').click();
 assert.equal(await at('#reviewFilter').inputValue(),'');
 await fits();
 await at('[data-view="communities"]').click();
 await visible('#communityCount');
 await at('#filterToggle').click();
 await visible('#kind');
 assert.equal(await at('#reviewFilter').isVisible(),false);
 await fits();assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS · '+width+'×'+height+' · 8 lessons, map return, reader, delay and course routes');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-dev-shm-usage']});
 try{for(const [w,h] of [[390,844],[320,740],[844,390],[1366,920]])await walk(browser,w,h)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
