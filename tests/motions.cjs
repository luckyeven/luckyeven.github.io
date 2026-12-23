// Run against a local docs/ server, or supply a deployed site as the first argument.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8947/';
const entry=new URL('motions.html',base);
async function ready(page,id){
  await page.waitForFunction(expected=>window.studio?.clip?.id===expected&&document.querySelector('#loading').hidden,id);
}
async function playback(browser){
  const page=await browser.newPage({viewport:{width:1366,height:824},acceptDownloads:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await page.goto(new URL('#home',base).href);
  await page.locator('a[href="motions.html"]:visible').first().click();
  await ready(page,'show-spin');
  await page.waitForFunction(()=>studio.frame>0);
  assert.equal(await page.locator('[data-clip]').count(),71);
  assert.equal(await page.locator('#series option').count(),13);
  assert.equal(await page.locator('a[download],#save,#movie,[href$=".mp4"]').count(),0);
  assert.equal(await page.locator('#repo').getAttribute('href'),'https://github.com/luckyeven/supermimic');
  const run=await page.evaluate(async()=>{
    const s=window.studio,stats={n:0,alerts:[]};
    for(const [i,c] of s.data.clips.entries()){
      await s.select(i,false);
      if(s.clip!==c||c.fps!==50||c.frames.length!==c.count||c.rootWxyz.length!==c.count||
        !c.frames.every(f=>f.length===37&&f.every(Number.isFinite)))throw Error(c.id);
      s.show(c.count-1);
      stats.n+=c.count;
      if(c.stop!=null)stats.alerts.push([c.id,c.stop]);
    }
    await s.select(0,false);return stats;
  });
  assert.match(await page.textContent('#provenance'),/674200/);
  assert.deepEqual(run,{n:24700,alerts:[['F07',212]]});
  await page.click('#switch');
  await ready(page,'show-spin');
  await page.click('#sfx');
  await page.waitForFunction(()=>document.querySelector('#audio').currentTime>0);
  await page.click('#sfx');
  const ids=await page.locator('[data-clip]').evaluateAll(rows=>rows.map(row=>row.dataset.clip));
  assert.equal(new Set(ids).size,71);
  assert.equal(ids.length,71);
  assert.equal(await page.locator('#series option').count(),13);
  assert.equal(await page.locator('[data-series=fight] [data-clip]').count(),12);
  assert.equal(await page.inputValue('#mode'),'group');
  let hits=0;
  for(const [i,id] of ids.entries()){
    await page.locator('[data-clip="'+id+'"]').click();
    await ready(page,id);
    const result=await page.evaluate(()=>{
      const s=studio,c=s.clip;
      s.play(false);
      if(c.batch==='B93-02'){
        if(c.frames.length!==c.rootWxyz.length||!c.events.length)throw Error(c.id);
        s.show(80.5);
        const actor=s.engine.scene.getObjectByName('xuandun-attacker');
        if(Math.abs(actor.quaternion.length()-1)>1e-6||!Number.isFinite(actor.position.z))throw Error(c.id);
      }
      for(const hit of c.fx?.hits||[])s.present(hit.frame);
      s.show(c.frames.length-1);
      return {other:s.engine.scene.getObjectByName('xuandun-defender').visible,hits:c.fx?.hits.length||0};
    });
    assert.equal(result.other,i<12,id);hits+=result.hits;
  }
  assert.equal(hits,44);
  await page.locator('[data-series=fight] h3 button').click();
  await ready(page,ids[0]);
  await page.click('#prev');
  await ready(page,ids[11]);
  await page.evaluate(()=>{studio.show(studio.clip.frames.length-2);studio.play(true)});
  await ready(page,ids[0]);
  const rises=await page.evaluate(()=>studio.data.clips.filter(c=>c.group==='rise')
    .map(c=>[c.id,c.fps,c.frames.length,c.look.length,c.period]));
  assert.deepEqual(rises,[
    ['rise-front',50,386,386,7.7],['rise-right',50,534,534,10.66],['rise-left',50,534,534,10.66]
  ]);
  for(const [dive,rise] of [['dive-front','rise-front'],['dive-turn','rise-front'],
    ['dive-back','rise-right'],['dive-back','rise-left']]){
    await page.locator('[data-clip='+dive+']').click();
    await ready(page,dive);
    await page.click('#linkup');
    if(dive==='dive-back')await page.selectOption('#roll',rise);
    const linked=await page.evaluate(()=>{
      studio.play(false);
      const c=studio.clip,rig=studio.engine.scene.getObjectByName('xuandun-attacker');
      let q,maxTurn=0;
      for(let i=c.joinFrame;i<=c.joinFrame+c.fps;i++){
        studio.engine.pose(c,i);
        if(q)maxTurn=Math.max(maxTurn,q.angleTo(rig.quaternion));
        q=rig.quaternion.clone();
      }
      studio.show(c.frames.length-1);
      return [c.recovery.id,c.look.length===c.frames.length,maxTurn<.1,
        Math.abs((c.frames.length-1-c.joinFrame)/c.fps-c.recovery.period)<1/c.fps,
        document.querySelector('#name').textContent===c.recovery.title];
    });
    assert.deepEqual(linked,[rise,true,true,true,true],dive);
  }
  await page.locator('[data-clip=boxing-straight]').click();
  await ready(page,'boxing-straight');
  assert.deepEqual(errors,[]);
  assert.equal(await page.locator('a[download],#save,#movie,[href$=".mp4"]').count(),0);
  console.log('71 B93 V5 policy clips and',ids.length,'studio clips,',hits,'contacts, loop, recovery and sound verified');
  await page.close();
}
async function phone(browser){
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const fetched=[];
  p.on('request',r=>fetched.push(new URL(r.url()).pathname));
  await p.goto(entry+'?source=studio&clip=show-body&paused=1');
  await ready(p,'show-body');
  assert.equal(await p.inputValue('#mode'),'once');
  assert(!fetched.some(f=>f.includes('preview-')||f.endsWith('fight.mp4')));
  assert.equal(fetched.filter(f=>f.endsWith('.bin')).length,2);
  await p.tap('#impact');
  await p.setViewportSize({width:844,height:390});
  assert(await p.evaluate(()=>document.querySelector('#play').getBoundingClientRect().bottom<=innerHeight));
  for(const w of [320,375,390,430,768]){
    await p.setViewportSize({width:w,height:820});
    assert.ok(await p.locator('header .avatar-glass img').isVisible(),'portrait '+w);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#full').getBoundingClientRect().right<=innerWidth),String(w));
  }
  await p.tap('#hd');
  await p.waitForFunction(()=>document.querySelector('#hd').getAttribute('aria-pressed')==='true');
  await p.tap('[data-series=fight] h3 button');
  await ready(p,'show-spin');
  assert.equal(await p.inputValue('#mode'),'group');
  fetched.length=0;
  await p.goto(entry+'?source=studio&clip=rise-front&paused=1');
  await ready(p,'rise-front');
  assert.deepEqual(fetched.filter(f=>f.endsWith('.bin')).map(f=>f.split('/').pop()).sort(),['index.bin','rise-front.bin']);
  assert(await p.isVisible('#study'));
  await p.evaluate(()=>studio.show(176));
  assert.equal(await p.textContent('#cue'),'四点停稳');
  await p.tap('[data-clip=dive-back]');
  await ready(p,'dive-back');
  assert(await p.isHidden('#study'));
  await p.tap('#linkup');
  assert(await p.isVisible('#study'));
  await p.selectOption('#roll','rise-left');
  assert.equal(await p.evaluate(()=>studio.clip.recovery.id),'rise-left');
  console.log('Mobile direct clip, deferred assets, five widths and HD passed');
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']}:{channel:'msedge',args:['--enable-gpu','--use-angle=d3d11']})});
  try{
    await phone(browser);await playback(browser);
    const slow=await browser.newPage({viewport:{width:1200,height:800}});
    const meshes=[];
    slow.on('request',r=>{if(r.url().includes('/model/preview-'))meshes.push(r.url())});
    await slow.route('**/motions/data/rise-front.bin*',async route=>{
      await new Promise(resolve=>setTimeout(resolve,6100));
      await route.continue();
    });
    await slow.goto(entry+'?source=studio&clip=rise-front&paused=1');
    await ready(slow,'rise-front');
    await slow.click('[data-clip=dive-front]');
    await ready(slow,'dive-front');
    await slow.click('#linkup');
    assert.equal(await slow.evaluate(()=>studio.clip.recovery.id),'rise-front');
    assert.deepEqual(meshes,[]);
    assert(await slow.isEnabled('#hd'));
    await slow.close();
    console.log('Slow desktop connection prioritizes the next clip over HD');
  }
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
