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
 const cards=at('#maps .lm-card a.lm-primary');
 const superMimic='#maps .lm-card a.lm-primary[href="#home"]';
 await visible(superMimic);
 assert.equal(await cards.count(),7);
 assert.equal(await at('#smTrail').isVisible(),false);
 await fits();
 await at(superMimic).click();
 await visible('#smMapsBar select');
 assert.equal(await at('#smMapsBar select').inputValue(),'#home');
 assert.equal(await at('#smMapsBar option').count(),7);
 await at('#smMapsBar select').selectOption('#map-ppo');
 await visible('#mapRoute #lm-stage-0');
 assert.equal(await at('#mapRoute .lm-stage').count(),4);
 assert.equal(await at('#mapRoute [data-step]').count(),12);
 await fits();
 await at('#mapRoute select').selectOption('#home');
 await visible('#smLand3');
 assert.equal(await page.evaluate(()=>location.hash),'#home');
 assert.equal(await at('#delay-lab').isVisible(),false);
 assert.equal(await at('#smTrail .plaque').count(),4);
 assert.equal(await at('#smTrail .plaque button').count(),12);
 assert.equal(await at('#smTrail [data-pick]').count(),0);
 assert.equal(await at('#site-co-create').isVisible(),true);
 const coCreate=at('#site-co-create a:visible');
 const issue='https://github.com/luckyeven/luckyeven.github.io/issues/new';
 assert.equal(await coCreate.count(),1);
 assert.equal(await coCreate.getAttribute('href'),issue);
 assert.ok((await coCreate.boundingBox()).height>=44);
 assert.match(await page.title(),/人形机器人笔记/);
 assert.equal(await at('#smTrail [data-award],#smTrail [data-lesson="-1"]').count(),0);
 assert.equal(await at('#smTrail .end').getAttribute('href'),'replay.html');
 const paper=at('#smTrail .paper-links:visible a');
 assert.equal(await paper.count(),2);
 const source=require('../docs/papers.json').find(p=>p.id==='2610.28480');
 assert.equal(await paper.first().getAttribute('href'),source.url);
 assert.equal(await paper.first().getAttribute('target'),'_blank');
 assert.equal(await paper.last().getAttribute('href'),'read.html?paper='+source.id);
 const modelBox=await at('#smTrail .model-link:visible').boundingBox();
 assert.ok((await paper.first().boundingBox()).y>=modelBox.y+modelBox.height+4);
 const training=at('.entry[data-lesson="10"]');
 for(const back of ['history','button']){
  await training.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
  const y=await page.evaluate(()=>scrollY);
  if(phone)await training.tap();else await training.click();
  await visible('#smReader .quiz');
  assert.match(await page.title(),/人形机器人笔记/);
  assert.equal(await at('dialog[open]').count(),0);
  assert.equal(await at('.site-dock').isVisible(),false);
  assert.equal(await at('.lesson-step').count(),11);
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
 for(const i of [1,2,3,'rl','actor','ppo','amp',4,5,6,7,8]){
  await page.goto(host+'#sm-'+i);
  await visible('#smReader[data-font="20"] .quiz');
  await page.evaluate(()=>document.querySelectorAll('.prose details').forEach(d=>d.open=true));
  assert.ok(await at('.lesson-step').count()>=5);
  if(typeof i==='number')assert.equal(await at('.prose [data-sm-calc]').count(),1);
  if(['rl','actor','ppo',4,5,6].includes(i)){
    const demo=at('.sx');
    await demo.locator('[data-step]').click();
    if(await demo.locator('[data-choice="1"]').count())await demo.locator('[data-choice="1"]').click();
    await demo.locator('[data-play]').click();
    await page.waitForTimeout(140);
    await demo.locator('[data-reset]').click();
    assert.doesNotMatch(await demo.innerText(),/NaN|undefined|Infinity/);
  }
  if(i===1){
    const current=at('[data-motion-current]');
    assert.match(await current.innerText(),/95/);
    await at('[data-motion-frame="216"]').click();
    assert.match(await current.innerText(),/216/);
    await at('[data-motion-clip]').selectOption('D01');
    assert.equal(await at('[data-motion-frame]').count(),3);
    await at('[data-motion-clip]').selectOption('L01');
    await at('[data-motion-frame="95"]').click();
    assert.match(await at('[data-motion-example] code').innerText(),/i = 95/);
    await at('[data-core-quiz]').click();
    await page.waitForFunction(()=>document.querySelector('.quiz').getBoundingClientRect().top<innerHeight);
  }
  if(['ppo','amp',5,6].includes(i)){
    const panel=at('[data-weight-lab]');
    await at('[data-go-update]').click();
    assert.ok(await panel.evaluate(el=>el===document.activeElement && el.getBoundingClientRect().top<innerHeight));
    const text=()=>panel.innerText();
    const initial=await text();
    await panel.locator('[data-advance]').click();
    if(i===6){
      await panel.locator('input').fill('23');
      assert.match(await text(),/20 \/ 20/);
    }else{
      const current=()=>panel.locator('[role=row] [role=cell]:last-child').allTextContents();
      const before=await current();
      await panel.locator('[data-advance]').click();
      assert.notDeepEqual(await current(),before);
      await panel.locator('[data-phase]').last().click();
      assert.match(await text(),i==='ppo'?/1\.22/:i==='amp'?/0\.2075/:/0\.399800092/);
      assert.ok(await panel.locator('[role=cell]').evaluateAll(els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)));
      await panel.locator('input').fill(i==='ppo'?'0.6':i==='amp'?'0.65':'0');
      await panel.locator('[data-prev]').click();
    }
    assert.doesNotMatch(await text(),/undefined|NaN|Infinity/);
    await panel.locator('[data-restart]').click();
    assert.equal(await text(),initial);
  }
  if(i==='amp'){
    await at('.amp-demo [data-once]').click();
    assert.match(await at('.amp-demo [data-sd]').innerText(),/0\.18/);
  }
  await page.waitForFunction(()=>[...document.querySelectorAll('.prose [data-tex]')].every(el=>el.querySelector('.katex')&&el.classList.contains('proof-ready')));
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
 assert.equal(await at('#smTrail .entry.now').getAttribute('data-lesson'),'3');
 await at('.entry.now').click();
 await visible('.sx[data-demo="rl"]');
 await at('.lesson-page [data-next]').click();
 await visible('.sx[data-demo="actor"]');
 await at('[data-back]').click();
 await visible('#smTrail');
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
 await pin.uncheck();
 assert.equal(await at('#smTrail site-feedback a:visible').count(),0); // roadmap is visible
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
 await page.goto(host+'#maps');
 await visible(superMimic);
 // Check the switch row before Playwright can scroll the next link into view.
 const primary=await at('#navLinks').isVisible()?'#navLinks':'.site-dock';
 for(const [nav,ids] of [['#course-nav',['roadmap','training-chain','book-shelf','sim2real']],['#lab-nav',['labs','xuandun']]]){
  for(const id of ids){
   await at((id===ids[0]?primary:nav)+' a[href="#'+id+'"]').click();
   await visible('#'+id);
   assert.equal(await page.evaluate(()=>scrollY),0,page.url());
   assert.ok(await at(nav).evaluate(row=>{
    if(row.getBoundingClientRect().top<document.querySelector('.header').getBoundingClientRect().bottom)return false;
    return [...row.querySelectorAll('a')].every(a=>{
     const {x,y,width,height}=a.getBoundingClientRect();
     return a.contains(document.elementFromPoint(x+width/2,y+height/2));
    });
   }),page.url());
  }
  await at(primary+' a[href="#maps"]').click();
  await visible(superMimic);
 }
 await fits();assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS · '+width+'×'+height+' · 7 maps, 12 SuperMimic lessons, map return, reader, delay and course routes');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-dev-shm-usage']});
 try{for(const [w,h] of [[390,844],[320,740],[844,390],[1366,920]])await walk(browser,w,h)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
