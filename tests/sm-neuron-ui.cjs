// Serve docs/ and pass its root URL as the first argument.
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:840},reducedMotion:width===320?'reduce':'no-preference'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(4000);
 if(width===320)await page.addInitScript(()=>localStorage.setItem('notes-theme-v1','dark'));
 await page.goto(base+'sm-studio.html#neural');
 const at=q=>page.locator(q);
 const phase=i=>at('[data-nphase="'+i+'"]').click();
 await at('.nn-canvas svg').waitFor();
 const pulse=at('.nn-flow');
 assert.equal(await pulse.count(),2);
 assert.equal(await pulse.first().evaluate(el=>getComputedStyle(el).animationName),width===320?'none':'nn-signal');
 await at('[data-wire="3"] text').first().click();
 assert.equal(await at('[data-param="3"]').getAttribute('aria-pressed'),'true');
 await at(width===320?'.nn-mobile input':'.nn-label input').fill('0.125');
 assert.equal(await at('[data-param="3"] b').innerText(),'0.125');
 await phase(1);
 assert.equal(await pulse.count(),0);
 await phase(2);
 for(let i=0;i<9;i++){
  await at('[data-param="'+i+'"]').click();
  assert.equal(await at('.nn-tokens b').count(),[4,4,3,4,4,3,2,2,1][i]);
 }
 await at('[data-zero]').click();
 assert.equal(await at('[data-wire="6"]').getAttribute('data-blocked'),'true');
 assert.equal(await pulse.count(),0);
 assert.deepEqual(await at('.nn-weights b').allTextContents().then(all=>all.slice(0,3)),['0','0','0']);
 await phase(3);
 assert.match(await at('.nn-desc').innerText(),/更接近目标/);
 assert.ok(await at('.nn-before').isVisible());
 assert.equal(await at('[data-param="0"] b').innerText(),'0.6');
 await at('[data-reset]').click();
 await at('[data-auto]').click();
 await at('[data-auto]').click();
 assert.equal(await at('[data-auto]').innerText(),'继续');
 assert.ok(await at('.nn-area').evaluate(el=>el.classList.contains('nn-paused')));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
 assert.deepEqual(errors,[]);
 await page.close();console.log('PASS',width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{for(const width of [320,768,1280])await check(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
