// Serve docs/ on port 8947 or pass the site root as the first argument.
const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const root=process.argv[2]||'http://127.0.0.1:8947/';
async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:830},reducedMotion:width===320?'reduce':'no-preference'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 if(width===320)await page.addInitScript(()=>localStorage.setItem('notes-theme-v1','dark'));
 page.setDefaultTimeout(6500);
 const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
  [...document.querySelectorAll('.sx-zoom,.wl-motion,.wl-meters>div')].every(el=>el.scrollWidth<=el.clientWidth+1));
 await page.goto(root+'#sm-4');
 const sx=page.locator('.sx[data-demo=network]');
 await sx.locator('.sx-probe').waitFor();
 for(let i=0;i<4;i++){
  await sx.locator('[data-choice="'+i+'"]').click();
  const out=()=>sx.locator('.sx-probe strong').textContent();
  const drive=sx.locator('[data-param=drive]');
  await drive.fill('-0.5');
  const left=await out();
  await drive.fill('0.5');
  assert.notEqual(left,await out());
  const expected=await out();
  const frames=await sx.evaluate(el=>{
   const seek=el.querySelector('[data-seek]'),results=[];
   for(let i=0;i<=+seek.max;i++){
    seek.value=i;seek.dispatchEvent(new Event('input'));
    const svg=el.querySelector('.sx-plot svg');
    results.push([el.querySelector('.sx-probe strong').textContent,el.querySelector('.sx-current span').textContent,
     [...svg.querySelectorAll('text')].every(t=>{const r=t.getBBox();return r.x>=-1&&r.x+r.width<=329})]);
   }
   return results;
  });
  assert.ok(frames.every(([out,phase,inside])=>out===expected&&phase&&inside));
  assert.equal(frames.at(-1)[1],'验算');
  await sx.locator('[data-sx-prev]').click();
  assert.match(await sx.locator('.sx-insight').innerText(),/权重梯度/);
  assert.ok(await fits());
 }
 await sx.locator('[data-reset]').click();
 assert.equal(await sx.locator('[data-seek]').inputValue(),'0');
 assert.equal(await sx.locator('[data-param=drive]').inputValue(),'0.5');
 if(width===320)assert.equal(await sx.locator('.sx-travel').first().evaluate(el=>getComputedStyle(el).animationName),'none');
 for(const name of ['ppo','amp','5']){
  await page.goto(root+'#sm-'+name);
  await page.locator('[data-go-update]').click();
  const lab=page.locator('[data-weight-lab]'),play=lab.locator('[data-wl-play]');
  await play.click();
  assert.equal(await play.innerText(),'暂停');
  if(name==='ppo')await lab.locator('[data-phase="1"][aria-pressed=true]').waitFor();
  await lab.locator('[data-phase]').last().click();
  assert.equal(await play.innerText(),'重播');
  const position=()=>lab.locator('.wl-meters em').last().evaluate(el=>parseFloat(el.style.left));
  const after=await position();
  await lab.locator('input').fill(name==='5'?'-0.01':'0');
  assert.ok((after-50)*((await position())-50)<0);
  assert.ok(await fits());
  await lab.locator('[data-restart]').click();
  assert.equal(await position(),50);
 }
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS',width);
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{for(const w of [320,390,1280])await check(b,w)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
