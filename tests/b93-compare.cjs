// Run against a local docs server. B93_VERIFIED_PT is optional and stays local.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:8947/';
const checkpoint=process.env.B93_VERIFIED_PT;
const ids=['rise-front','rise-right','rise-left'];

async function compare(browser,width){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
    if(r.method()!=='GET'||r.url().endsWith('.pt'))errors.push(r.method()+' '+r.url());
  });
  const ready=async(id,side)=>{
    await page.waitForFunction(([id,side])=>{
      const $=s=>document.getElementById(s);
      return $('clip').value===id&&!$('play').disabled&&$('process').hidden&&
        ($('message').className==='error'||$('lb').textContent.includes(side));
    },[id,side],{timeout:60000});
    assert.notEqual(await page.getAttribute('#message','class'),'error',await page.textContent('#message'));
    assert.doesNotMatch(await page.textContent('#message'),/正在读取|正在仿真/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  await page.goto(new URL('replay.html?clip=rise-front',base).href);
  await ready(ids[0],'492900');
  assert.equal(await page.inputValue('#right'),'windows');
  assert.match(await page.textContent('#gains'),/Kp 513\.966 .*Kd 32\.720 .*±300/);
  await page.selectOption('#joint','1');
  assert.match(await page.textContent('#gains'),/Kp 476\.805 .*Kd 30\.354 .*±300/);
  await page.selectOption('#joint','3');
  await page.selectOption('#right','author');
  await ready(ids[0],'482900');
  assert.match(await page.innerText('#metrics'),/216/);
  await page.selectOption('#right','windows');
  await ready(ids[0],'492900');
  await page.selectOption('#left','author');
  await page.waitForURL(/compare=482900/);
  await page.reload();
  await ready(ids[0],'492900');
  assert.equal(await page.inputValue('#left'),'author');
  assert.match(await page.innerText('#metrics'),/216/);
  await page.selectOption('#left','ref');
  assert.ok(!new URL(page.url()).searchParams.has('compare'));
  if(checkpoint)await page.setInputFiles('#input',checkpoint);
  for(const id of ids){
    if(id!==ids[0])await page.selectOption('#clip',id);
    await ready(id,checkpoint?'网页':'492900');
    if(checkpoint){
      assert.match(await page.textContent('#checks'),/与 Windows 回放权重完全相同/);
      assert.equal(await page.inputValue('#left'),'windows');
      assert.match(await page.textContent('#lb'),/492900/);
    }
    assert.equal(await page.locator('#metrics button').count(),0);
    await page.locator('#seek').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input'))});
    assert.equal(await page.inputValue('#seek'),await page.getAttribute('#seek','max'));
    console.log(width,id,await page.textContent('#metrics'));
  }
  if(checkpoint){
    await page.click('#clear');
    await ready(ids[2],'492900');
    assert.equal(await page.inputValue('#right'),'windows');
    assert.equal(await page.inputValue('#left'),'ref');
  }
  assert.deepEqual(errors,[]);
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM?
    {executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']}:
    {channel:'msedge',args:['--enable-gpu','--use-angle=d3d11']})});
  try{for(const width of [1366,390])await compare(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
