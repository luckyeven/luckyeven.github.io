// Serve docs/ on port 8947 or pass another origin as the first argument.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function inspect(browser,width,height){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<760,hasTouch:width<760,
    reducedMotion:width===320?'reduce':'no-preference'});
  const errors=[];
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(r.url())});
  const at=s=>page.locator(s).first(),text=s=>at(s).innerText();
  const click=async s=>{
    await at(s).evaluate(el=>el.scrollIntoView({block:'center'}));
    await at(s).click();
  };
  const check=async()=>{
    assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  };
  if(width===320)await page.addInitScript(()=>localStorage.setItem('notes-theme-v1','dark'));
  await page.goto(base+'#asimov-time');
  await at('.asi-clock').waitFor();
  const select=async id=>{
    const nav='.asi-nav a[href="#asimov-'+id+'"]';
    await at(nav).click();
    await at(nav+'[aria-current]').waitFor();
    assert.ok(await page.evaluate(id=>document.querySelector('#asimov-'+id+' h3').getBoundingClientRect().top>=
      document.querySelector('.asi-nav').getBoundingClientRect().bottom-1,id));
    await check();
  };
  await at('.asi-nav [href="#asimov-time"][aria-current]').waitFor();
  await select('ankle');
  assert.match(await text('[data-aa=rt]'),/0\.000/);
  await click('.aa-switch button:last-child');
  assert.match(await text('[data-aa=rt]'),/6\.101/);
  await click('.aa-lab [data-step]');
  assert.equal(+await at('.aa-lab [name=pose]').inputValue(),-.05);
  await click('.aa-lab [data-reset]');
  await click('[data-choice=rmse]');
  assert.equal(await text('.asi-compare strong'),'0.055');
  await click('[data-choice=pitch]');
  assert.equal(await text('.asi-compare strong'),'0.101');
  await select('imu');
  assert.equal(await text('.asi-readings>div:last-child b'),'0.698');
  await click('[data-choice=torso]');
  assert.equal(await text('.asi-readings>div:last-child b'),'0.000');
  await click('[data-choice=pelvis]');
  await click('[data-turn]');assert.equal(await text('.asi-readings b'),'0.000');
  await click('.asi-sensor [data-play]');
  await page.waitForFunction(()=>Number(document.querySelector('.asi-sensor input[max="2"]').value)>.55);
  await select('time');
  assert.equal(await text('[data-at=out]'),'B');assert.equal(await text('[data-at=in]'),'A');
  await click('[data-at=step]');assert.match(await text('[data-at=elapsed]'),/25/);
  await click('[data-at=long]');assert.match(await text('[data-at=compare]'),/超出/);
  await click('[data-at=reset]');assert.match(await text('[data-at=n]'),/15 ms/);
  await select('policy');
  const gates=()=>page.locator('.asi-gate-values strong').allTextContents();
  assert.deepEqual(await gates(),['0.1200 · 开','0.0849 · 关']);
  await click('[data-still]');assert.ok((await gates()).every(s=>s.endsWith('关')));
  await click('[data-back]');assert.ok((await gates()).every(s=>s.endsWith('开')));
  await select('results');
  assert.match(await text('.asi-bars'),/0\.170 ± 0\.004/);
  await click('[data-choice="2"]');assert.match(await text('.asi-bars'),/0\.0213 ± 0\.0018/);
  assert.match(await text('.asi-box [data-result]'),/29\.1%/);
  await page.evaluate(()=>document.querySelectorAll('#asi-case details').forEach(d=>d.open=true));
  await check();
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#asi-case *')].filter(e=>
    e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.tagName)),[]);
  await page.goto(base+'#roadmap');await at('#roadmap').waitFor();
  await click('#course-nav a[href="#sim2real"]');
  await at('#asi-case').waitFor();
  assert.equal(await page.locator('.aa-lab').count(),1);
  await check();
  await page.goto(base+'?q=Cyclotron#index');
  const card='#results [data-result="2612.03747"]';
  await at(card+' a[href="#sim2real"]').waitFor();
  await click(card+' a[href*="paper=2612.03747"]');
  await at('#reader:visible').waitFor();
  assert.equal(await page.locator('#equations .equation-card').count(),2);
  assert.equal(await page.locator('.katex-error').count(),0);
  await check();
  await click('#readingMeta a[href*="repo=asimovinc"]');
  await at('#reader:visible').waitFor();
  assert.match(await text('#readerTitle'),/Cyclotron/);
  assert.equal(await page.locator('#upstream select[aria-label="选择源码文件"] option').count(),8);
  assert.equal(await page.locator('.katex-error').count(),0);
  await check();
  await click('#readingMeta a[href$="#sim2real"]');await at('.asi-clock').waitFor();
  await check();await page.close();
  console.log('PASS',width,height);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{for(const size of [[320,700],[390,844],[1280,920]])await inspect(browser,...size)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
