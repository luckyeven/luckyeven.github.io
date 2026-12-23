// Serve docs/ and pass its root URL as the first argument.
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:840},reducedMotion:width===320?'reduce':'no-preference'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(6000);
 if(width===320)await page.addInitScript(()=>localStorage.setItem('notes-theme-v1','dark'));
 await page.goto(base+'#sm-4');
 const at=s=>page.locator('.al-lab '+s).first();
 const pose=()=>at('[data-pos=q]').textContent();
 const count=at('[data-al-count]'),many=at('[data-al-many]');
 const go=i=>at('[data-al-frame]').fill(String(i));
 await at('.al-joint').waitFor();
 assert.equal(await pose(),'−0.184');
 await at('[data-al=o]').fill('-0.4');
 assert.equal(await pose(),'−0.104');
 await at('[data-al-reset]').click();
 for(let i=1;i<=13;i++){
  await go(i);
  assert.equal(await pose(),'−0.184');
  if([1,2,3,4,12,13].includes(i))assert.equal(await at('.al-vector').locator('b').count(),3);
  if(i===7)assert.equal(await at('[data-needle=q]').evaluate(el=>getComputedStyle(el).animationName),width===320?'none':'al-move');
 }
 await at('[data-al-tab="14"]').click();
 assert.equal(await pose(),'−0.164');
 await many.click();
 await page.waitForFunction(()=>+document.querySelector('[data-al-count]').value>=3);
 await many.click();
 const paused=await count.inputValue();
 await page.waitForTimeout(300);
 assert.equal(await count.inputValue(),paused);
 await count.fill('30');
 assert.equal(await pose(),'0.272');
 assert.match(await at('.al-formula').innerText(),/0.30708 → 0.05381/);
 assert.equal(await at('.al-weights').locator('tbody tr').count(),4);
 assert.deepEqual(await at('.al-stage').evaluate(el=>Array.from(el.closest('.al-lab').querySelectorAll('*'))
    .filter(n=>n instanceof HTMLElement&&n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.className)),[]);
 await count.fill('0');
 assert.equal(await pose(),'−0.184');
 assert.equal(await at('.al-weights').innerText(),'');
 await at('[data-al-play]').click();
 await at('[data-al-play]').click();
 assert.equal(await at('[data-al-frame]').inputValue(),'0');
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS actor motion',width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{for(const width of [320,768,1280])await check(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
