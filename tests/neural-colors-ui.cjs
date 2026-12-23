// Run against docs/ on port 8947 or pass the root URL. Check real SVG and
// Canvas output, including the case where no animation frame is scheduled.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:8947/';
const light={forward:'#185de0',back:'#ba491d',update:'#08785c',ink:'#192d4d'};
const dark={forward:'#7aebc4',back:'#ffbd78',update:'#b5a9ff',ink:'#f1f4f5'};
const channels=hex=>hex.slice(1).match(/../g).map(n=>parseInt(n,16));
async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:880},colorScheme:'light',isMobile:width<700,hasTouch:width<700});
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const at=s=>page.locator(s).first(), click=s=>at(s).click();
 const go=async path=>{await page.goto(new URL(path,base).href,{waitUntil:'domcontentloaded'})};
 async function toggle(){
  const before=await page.evaluate(()=>document.documentElement.dataset.theme);
  await click('.theme-toggle');
  await page.waitForFunction(value=>document.documentElement.dataset.theme!==value,before);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
 }
 async function matches(sel,property,hex){
  await at(sel).waitFor({state:'attached'});
  const expected='rgb('+channels(hex).join(', ')+')';
  const value=await at(sel).evaluate((e,k)=>getComputedStyle(e)[k],property);
  assert.equal(value,expected,sel+' '+property);
 }
 async function network(phase,hex){
  const root=at('.ml[data-ml-phase]');
  await root.locator('canvas').waitFor();
  assert.equal(await root.getAttribute('data-ml-phase'),phase);
  assert.equal(await root.evaluate(e=>getComputedStyle(e).getPropertyValue('--beam').trim()),hex);
  const found=await root.locator('canvas').evaluate((el,[r,g,b])=>{
   const {data}=el.getContext('2d').getImageData(0,0,el.width,el.height);
   for(let i=0;i<data.length;i+=4){
    if(data[i+3]>200&&Math.abs(data[i]-r)<17&&Math.abs(data[i+1]-g)<17&&Math.abs(data[i+2]-b)<17)return true;
   }
   return false;
  },channels(hex));
  assert.ok(found,'No '+hex+' pixels in '+phase+' canvas');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
 }
 await go('sm-studio.html#graph/b93');
 await click('.ml-inspector summary');
 await at('[data-ml-layer]').selectOption('3');
 await at('[data-ml-unit]').selectOption('5');
 await at('[data-ml-from]').selectOption('2');
 await at('.ml-input input').fill('1');
 await network('forward',light.forward);
 await toggle();
 await network('forward',dark.forward);
 assert.equal(await at('.ml-input>div b').innerText(),'0.532121');
 for(const [key,value] of [['layer','3'],['unit','5'],['from','2']]){
  assert.equal(await at('[data-ml-'+key+']').inputValue(),value);
 }
 await click('[data-ml-mode="1"]');
 await click('[data-ml-play]');
 await network('back',dark.back);
 const before=await at('.ml-reading').innerText();
 await toggle();
 await network('back',light.back);
 assert.match(await at('[data-ml-play]').innerText(),/继续/);
 assert.equal(await at('.ml-reading').innerText(),before);
 await go('sm-studio.html#flow/5');
 await click('[data-wp=step]');await click('[data-wp=step]');
 await network('update',light.update);
 await toggle();await network('update',dark.update);
 await go('read.html?course=policy-io#flow');
 await matches('.pt-actor .pt-wire','stroke',dark.forward);
 await matches('.pt-sum .pt-track i','backgroundColor',dark.forward);
 await toggle();await matches('.pt-actor .pt-wire','stroke',light.forward);
 await go('read.html?course=book-math');
 await matches('.mml-chain .is-current','color',light.forward);
 await at('.nn-example input[aria-label="计算步骤"]').fill('5');
 await matches('.mml-chain .is-current','color',light.back);
 await toggle();
 await matches('.mml-chain .is-current','color',dark.back);
 await matches('.nn-example[data-phase=back] .response-plot path','stroke',dark.forward);
 await matches('.opt-lab','color',dark.ink);
 await matches('.opt-gradients button i','backgroundColor',dark.back);
 await matches('.opt-footprint:last-child','color',dark.update);
 await go('read.html?course=world-model');
 await matches('.ad-network .ad-view path[stroke="var(--ad-b)"]','stroke',dark.forward);
 await toggle();
 await matches('.ad-network .ad-view path[stroke="var(--ad-b)"]','stroke',light.forward);
 await go('#asimov-policy');
 await matches('.asi-flow .ap-on','color',light.forward);
 await click('[data-ap-step="4"]');
 await matches('.asi-flow.ap-write div.ap-on','color',light.update);
 await toggle();await matches('.asi-flow.ap-write div.ap-on','color',dark.update);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS neural colours',width);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{for(const width of [390,1280])await check(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
