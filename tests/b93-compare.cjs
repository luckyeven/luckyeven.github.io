// Run against a local docs server. B93_VERIFIED_PT is optional and stays local.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:8947/';
const checkpoint=process.env.B93_VERIFIED_PT;
const ids=['rise-front','rise-right','rise-left'];

async function compare(browser,width){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
    requests.push(new URL(r.url()).pathname);
    if(r.method()!=='GET'||/\.pt(?:$|\?)|\/482900\/|policy-(?:index|thumbs)\.js/.test(r.url()))errors.push(r.method()+' '+r.url());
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
  await page.goto(new URL('replay.html?clip=rise-front&compare=482900',base).href);
  const framework=page.locator('#frameworkCards [data-framework="supermimic"]');
  await framework.waitFor({state:'visible'});
  assert.equal(await page.locator('#player').isVisible(),false);
  assert.match(await framework.innerText(),/俯卧撑起/);
  assert.deepEqual(requests.filter(path=>/replay\.js|replay-engine|b93-model|b93-data|\.wasm$|\.bin$|\.npz$|three\//.test(path)),[]);
  await framework.press('Enter');
  await ready(ids[0],'674200');
  assert.equal(new URL(page.url()).searchParams.get('framework'),'supermimic');
  const picker=page.locator('#clipPicker'),search=page.locator('#clipSearch');
  assert.match(await page.locator('#clip').innerText(),/俯卧撑起/);
  await page.getByRole('button',{name:/选择动作/}).click();
  assert.equal(await picker.locator('#clipResults [value]').count(),71);
  assert.equal(await picker.locator('[aria-current=true]').getAttribute('value'),ids[0]);
  assert.equal(await picker.locator('#clipResults button').first().getAttribute('value'),ids[0]);
  assert.equal(await picker.locator('#clipResults').evaluate(el=>el.scrollTop),0);
  await search.fill('f07');
  assert.equal(await picker.locator('#clipResults [value]:visible').count(),1);
  assert.match(await picker.locator('#clipResults [value]:visible').innerText(),/三连前空翻/);
  await search.fill('no-such-motion');
  await picker.locator('#clipReset').click();
  assert.equal(await picker.locator('#clipResults [value]:visible').count(),71);
  await page.keyboard.press('Escape');
  assert.equal(await picker.isVisible(),false);
  assert.equal(await page.getAttribute('#clip','value'),ids[0]);
  assert.equal(await page.inputValue('#right'),'default');
  assert.match(await page.textContent('#gains'),/Kp 513\.966 .*Kd 32\.720 .*±300/);
  await page.selectOption('#joint','1');
  assert.match(await page.textContent('#gains'),/Kp 476\.805 .*Kd 30\.354 .*±300/);
  await page.selectOption('#joint','3');
  for(const side of ['left','right']){
    const labels=await page.locator('#'+side+' option').allTextContents();
    assert.deepEqual(labels,['参考动作','默认策略']);
  }
  assert.doesNotMatch(await page.textContent('body'),/Windows|482,?900|公开权重|作者权重/);
  assert.equal(await page.textContent('#lb'),'674200 步');
  assert.equal(await page.locator('#metrics .score').count(),1);
  assert.match(await page.textContent('#metrics'),/默认策略 · 训练 674200 步/);
  assert.doesNotMatch(await page.textContent('#metrics'),/限矩 —|不计作策略结果/);
  assert.equal(await page.locator('#joint option:checked').innerText(),'左膝俯仰');
  assert.equal(await page.locator('#gains').isVisible(),false);
  await page.click('#real summary');
  assert.ok(await page.locator('#gains').isVisible());
  assert.match(await page.textContent('#gains'),/left_knee_pitch/);
  await page.click('#real summary');
  await page.selectOption('#left','default');
  await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('同一条轨迹'));
  assert.equal(await page.inputValue('#right'),'default');
  assert.equal(await page.locator('#metrics .score').count(),1);
  await page.selectOption('#left','ref');
  await ready(ids[0],'674200');
  assert.ok(!new URL(page.url()).searchParams.has('compare'));
  if(checkpoint)await page.setInputFiles('#input',checkpoint);
  for(const id of ids){
    if(id!==ids[0]){
      await page.click('#clip');
      if(id===ids[1]){
        await picker.locator('#clipGroups button').filter({hasText:'起身'}).click();
        assert.equal(await picker.locator('#clipResults [value]:visible').count(),3);
        await picker.locator('button[value="rise-right"]').click();
      }else{
        await search.fill('左翻起身');
        await search.press('Enter');
      }
      assert.equal(await picker.isVisible(),false);
      assert.equal(new URL(page.url()).searchParams.get('clip'),id);
    }
    await ready(id,checkpoint?'网页':'674200');
    if(checkpoint){
      assert.match(await page.textContent('#checks'),/与默认权重文件一致/);
      assert.equal(await page.inputValue('#left'),'default');
      assert.match(await page.textContent('#lb'),/674200/);
    }
    const back=new URL(await page.locator('#frameworkSwitch').getAttribute('href'),base);
    assert.equal(back.searchParams.get('clip'),id);
    assert.equal(back.searchParams.has('framework'),false);
    assert.equal(await page.locator('#metrics button').count(),0);
    await page.locator('#seek').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input'))});
    assert.equal(await page.inputValue('#seek'),await page.getAttribute('#seek','max'));
    console.log(width,id,await page.textContent('#metrics'));
  }
  if(checkpoint){
    await page.click('#clear');
    await ready(ids[2],'674200');
    assert.equal(await page.inputValue('#right'),'default');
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
