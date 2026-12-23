// Serve docs/ and pass the base URL as first argument.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:915},reducedMotion:width===320?'reduce':'no-preference'});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 if(width===320)await page.addInitScript(()=>localStorage.setItem('notes-theme-v1','dark'));
 page.setDefaultTimeout(5000);
 await page.goto(base+'#asimov-policy');
 const q=s=>page.locator('.asi-gate '+s).first();
 const node=k=>q('[data-ap-node="'+k+'"] b').textContent();
 await q('[data-ap-play]').waitFor();
 assert.equal(await node(2),'0.040 rad');
 assert.equal(await node(3),'关 0.0000');
 assert.equal(await node(7),'−0.0390');
 await q('[data-back]').click();
 assert.equal(await node(3),'开 0.0675');
 assert.equal(await node(7),'0.0285');
 await q('[data-ap=score]').fill('1');
 assert.equal(await node(3),'开 0.0900');
 await q('[data-ap=critic]').fill('0.95');
 assert.equal(await node(7),'−0.1490');
 await q('[data-ap=action]').fill('-0.5');
 assert.equal(await node(2),'-0.040 rad');
 await q('[data-ap-play]').click();
 assert.equal(await q('[data-ap-play]').innerText(),'暂停');
 await q('[data-ap-next]').click();
 assert.equal(await q('[data-ap-play]').innerText(),'播放');
 await q('[data-ap-step="4"]').click();
 assert.equal(await q('.asi-flow').locator('div.ap-on').count(),3);
 await q('[data-still]').click();
 assert.equal(await node(3),'关 0.0000');
 assert.equal(await q('.ap-block').innerText(),'×');
 assert.deepEqual(await q('.asi-flow').evaluate(el=>Array.from(el.closest('.asi-gate').querySelectorAll('*')).filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.className)),[]);
 assert.deepEqual(errors,[]);
 await page.close();console.log('PASS',width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{for(const width of [320,768,1280])await check(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
