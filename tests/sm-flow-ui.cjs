// Serve docs/ on port 8947 or pass the server origin as the first argument.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:8947/';
async function inspect(browser,width,height){
 const page=await browser.newPage({viewport:{width,height},isMobile:width<760,hasTouch:width<760,reducedMotion:width===320?'reduce':'no-preference'});
 const errors=[];
 if(width===320)await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:get.call(this,kind,...args)};
 });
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
 await at('.fl-robot .xd-pin:visible').waitFor();
 assert.match(await at('.fl-robot canvas').getAttribute('aria-label'),/玄盾 B93.*0.4994/);
 if(width===320)assert.equal(await at('.fl-robot').getAttribute('data-renderer'),'cpu');
 await click('[data-close]');assert.equal(await at('[data-close]').innerText(),'全身视角');
 await click('[data-close]');
 await assert.equal(await at('.sf-plate').isVisible(),false);
 await click('[data-view="1"]');
 await at('.sf-diagram').waitFor();
 if(width===320)await click('.theme-toggle');
 await click('[data-fn="m"]');assert.match(await at('.sf-inspect').innerText(),/速度/);
 await click('.sf-inspect button');
 await click('[data-view="2"]');
 const seek=at('.sf-track input');
 const seen=new Set();
 for(let n=1;n<=23;n++){
  await seek.fill(String(n));
  assert.equal(await page.locator('.sf-node').count(),9);
  assert.ok((await at('.sf-ref mark').textContent()).trim(),n);
  assert.equal(await page.locator('.sf-formula .katex-error').count(),0);
  assert.ok((await at('.sf-ref code').innerText()).length>15);
  assert.match(await at('.sf-ref a').getAttribute('href'),/\.py#L\d+/);
  seen.add(await at('.sf-copy h2').textContent());
  assert.doesNotMatch(await at('.sf-board').innerText(),/undefined|NaN/);
  await ok();
 }
 assert.equal(seen.size,23);
 assert.deepEqual(await page.locator('.sf-counts b').allTextContents(),['2 次','1 次','20 次']);
 await click('[data-view="0"]');await click('[data-freset]');
 const lab=async k=>click('[data-fl="'+k+'"]');
 const wm=async k=>click('[data-swm="'+k+'"]');
 const choose=async n=>click('[data-sr-choice="'+n+'"]');
 const fill=async (s,n)=>at(s).fill(String(n));
 const counts=async(m,a,v)=>assert.deepEqual(await page.locator('.sf-counts b').allTextContents(),[m,a,v].map(n=>n+' 次'));
 const note=async pattern=>assert.match(await at('.sf-evidence').innerText(),pattern);
 const step=async n=>{
  await click('[data-fnext]');
  assert.equal(await seek.inputValue(),String(n));
  assert.doesNotMatch(await at('.sf-board').innerText(),/？|undefined|NaN/);
  await ok();
 };
 await click('[data-input="1"]');
 assert.ok(await at('[data-action]').isDisabled());
 await click('[data-input="0"]');await click('[data-action]');
 await note(/0.503364.*0.39534/);
 if(process.env.B93_V5_PT && width===1280){
  const buffer=require('node:fs').readFileSync(process.env.B93_V5_PT);
  const network=[];page.on('request',r=>{if(r.method()!=='GET'||r.url().includes('latest'))network.push(r.url())});
  const input=at('.fl-local input');
  await input.setInputFiles({name:'latest 2.pt',mimeType:'application/octet-stream',buffer});
  await page.waitForFunction(()=>document.querySelector('.fl-local [role=status]').textContent.includes('课程权重相同'));
  // The displayed browser and Torch results can round in opposite directions.
  const knee=Number((await at('.fl-local p').innerText()).match(/a\[3\] = ([\d.]+)/)?.[1]);
  assert.ok(Math.abs(knee-0.503363609)<1e-6);
  await input.setInputFiles({name:'latest.pt',mimeType:'application/octet-stream',buffer:Buffer.from('wrong')});
  await page.waitForFunction(()=>!document.querySelector('[data-import]').disabled);
  assert.equal(await at('.fl-local p').isVisible(),false);
  assert.deepEqual(network,[]);
 }
 assert.equal(await at('.fl-channels select').inputValue(),'3');
 await at('.fl-channels select').selectOption('4');assert.match(await at('.fl-channels p').innerText(),/0.15662/);
 await step(2);await click('[data-answer="1"]');
 await fill('.fl-clock input',10);
 assert.match(await at('.fl-robot canvas').getAttribute('aria-label'),/0.4933/);
 assert.equal(await seek.inputValue(),'2');
 await fill('.fl-clock input',20);await note(/0.487627/);await counts(0,0,0);
 await click('[data-view="2"]');await click('[data-view="0"]');
 assert.equal(await at('.fl-clock input').inputValue(),'20');
 await step(3);await wm('reset');await note(/切断/);await wm('continue');
 await step(4);await wm('eight');await wm('on');await note(/8 行/);
 await step(5);await click('[data-lab-single]');for(let i=0;i<7;i++)await wm('once');await note(/0.63/);
 await step(6);await click('.swm-col[data-index="6"]');await note(/第 7 行/);
 await click('.swm-col[data-index="7"]');await note(/0.01/);
 await step(7);await wm('back');await counts(0,0,0);
 await step(8);await counts(0,0,0);await wm('write');await wm('again');await counts(1,0,0);
 await step(9);await wm('predict');await wm('back');await counts(1,0,0);await wm('write');await counts(2,0,0);
 await step(10);await click('.sr-sample button');
 await step(11);await choose(1);await choose(0);
 await step(12);await click('[data-answer="1"]');await fill('[data-sr-slider="p2"]',.4);await note(/60%/);
 await step(13);await click('[data-skip]');await choose(1);await choose(0);
 await step(14);await choose(1);await choose(0);assert.match(await at('.sr-lab').innerText(),/0.40/);
 await step(15);await choose(2);await note(/截平/);
 await step(16);await click('[data-answer="0"]');await choose(1);
 assert.match(await at('[data-sr="note"]').innerText(),/贡献为 0/);
 await choose(0);assert.match(await at('[data-sr="note"]').innerText(),/0.60/);
 await fill('[data-sr-slider="upstream"]',-2);assert.match(await at('[data-sr="note"]').innerText(),/−0.60/);
 await step(17);await click('[data-sr-beat="0"]');await note(/16 项/);await counts(2,0,0);
 await step(18);await lab('cut');await lab('cut');await counts(2,0,0);await lab('cut');await counts(2,1,0);
 await step(19);await lab('gae');await lab('gae');await note(/2.80/);
 await step(20);await click('[data-batch="0"]');await note(/−0.50/);
 await step(21);await click('[data-answer="0"]');await lab('descend');
 assert.equal(await at('[data-grad]').textContent(),'−0.90');
 await fill('.fl-slider input',2.8);assert.ok(await at('[data-fl="descend"]').isDisabled());
 await step(22);await counts(2,1,0);await lab('one');await counts(2,1,1);
 await lab('run');await page.waitForFunction(()=>document.querySelector('[data-steps]').textContent==='20 / 20',null,{timeout:12000});
 await counts(2,1,20);await step(23);await lab('compare');assert.equal(await at('[data-new]').innerText(),'0.503564');await lab('compare');await note(/新记录/);
 await click('[data-fnext]');await click('[data-test="1"]');
 assert.match(await at('.sf-summary [role=status]').innerText(),/反向传播/);
 await click('[data-start]');await counts(0,0,0);
 await click('[data-menu]');await click('[data-goto="15"]');
 assert.equal(await seek.inputValue(),'16');
 await click('[data-freset]');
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
 if(await at('.sf-studio-toggle').isVisible())await click('.sf-studio-toggle');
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
