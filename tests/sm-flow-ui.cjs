// Serve docs/ on port 8947 or pass the server origin as the first argument.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function inspect(browser,width,height){
 const page=await browser.newPage({viewport:{width,height},isMobile:width<760,hasTouch:width<760,reducedMotion:width===320?'reduce':'no-preference'});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('response',res=>{if(res.status()>=400)errors.push(res.url())});
 page.setDefaultTimeout(6500);
 const at=x=>page.locator(x).first(),click=x=>at(x).click();
 async function ok(){
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
 }
 await page.goto(base+'#home');
 await click('.sm-studios:visible a[href$="#flow"]');
 await at('.sf-diagram').waitFor();
 if(width===320)await click('.theme-toggle');
 await click('[data-fn="m"]');assert.match(await at('.sf-inspect').innerText(),/速度/);
 await click('.sf-inspect button');
 await click('.sf-ref summary');
 const seek=at('.sf-track input');
 const seen=new Set();
 for(let n=1;n<=23;n++){
  await seek.fill(String(n));
  assert.equal(await page.locator('.sf-node').count(),9);
  assert.ok((await at('.sf-ref code').innerText()).length>15);
  assert.match(await at('.sf-ref a').getAttribute('href'),/\.py#L\d+/);
  seen.add(await at('.sf-copy h2').textContent());
  assert.doesNotMatch(await at('.sf-board').innerText(),/undefined|NaN/);
  await ok();
 }
 assert.equal(seen.size,23);
 assert.deepEqual(await page.locator('.sf-counts b').allTextContents(),['2 次','1 次','20 次']);
 await click('.sf-ref summary');await click('[data-freset]');
 await at('.sf-keys select').selectOption('4');
 await click('[data-fplay]');
 await page.waitForFunction(()=>Number(document.querySelector('.sf-track input').value)>1);
 await click('[data-fplay]');
 await click('[data-fp="back"]');await click('[data-fnext]');
 assert.equal(new URL(page.url()).hash,'#flow/16');
 await page.reload();await at('.sf-copy h2').waitFor();
 assert.match(await at('.sf-copy h2').innerText(),/冻结/);
 await click('.sf-credit-link');
 const sum=await at('[data-cr-sum]').innerText();
 await click('[data-cr-tail]');
 assert.notEqual(await at('[data-cr-sum]').innerText(),sum);
 await click('[data-cr-play]');await click('[data-fplay]');
 assert.equal(await at('[data-fplay]').innerText(),'暂停');
 assert.notEqual(await at('[data-cr-play]').innerText(),'暂停');
 await click('#st-nav a[href="#graph"]');
 await at('.ng-board').waitFor();await ok();
 await page.goto(base+'#sm-4');
 await at('.sx [data-dir="1"]').waitFor();
 assert.match(await at('#smTopic').innerText(),/动作跟踪/);
 await page.waitForFunction(()=>document.querySelectorAll('.prose [data-tex].proof-ready').length===12);
 assert.equal(await page.locator('.katex-error').count(),0);
 for(let i=0;i<4;i++){
  await click('.sx [data-choice="'+i+'"]');
  await click('.sx [data-dir="1"]');
  assert.match(await at('.sx-readout').innerText(),/损失/);
  await click('.sx [data-layer="1"]');await ok();
 }
 await click('[data-al-tab="14"]');
 assert.match(await at('.al-weights').innerText(),/梯度/);
 await at('[data-al="g"]').fill('0.15');await ok();
 await click('.sd-links a[href*="#flow"]');await at('.sf-track').waitFor();
 assert.match(await at('#st-back').getAttribute('href'),/#sm-4/);
 await ok();
 await page.close();
 console.log('PASS',width,height);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{for(const size of [[320,700],[390,844],[1280,920]])await inspect(browser,...size)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
