// Cold mobile navigation. Usage: node scripts/bench-notes.cjs [repeats] [docs directory]
const {chromium}=require('playwright-core');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {gzipSync}=require('node:zlib');
const assert=require('node:assert/strict');
const runs=Number(process.argv[2]||3);
assert.ok(Number.isSafeInteger(runs)&&runs>0);
const dir=path.resolve(process.argv[3]||path.join(__dirname,'../docs'));
const mime={svg:'image/svg+xml',js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',jpg:'image/jpeg',webp:'image/webp',woff2:'font/woff2'};
const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(dir,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(dir+path.sep)){res.writeHead(403);res.end();return;}
  fs.readFile(file,(error,data)=>{
    if(error){res.writeHead(404);res.end();return;}
    const ext=path.extname(file).slice(1);
    if(['html','json','js','css','svg'].includes(ext)){
      data=gzipSync(data,{level:6});res.setHeader('Content-Encoding','gzip');
    }
    res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','Content-Length':data.length});
    res.end(data);
  });
});
const screens=[
  ['home','','#stage.is-ready canvas'],
  ['route','?stage=6#roadmap','.path-panel:visible .path-next'],
  ['lesson','read.html?course=beyondmimic-pd','#article #choice']
];
async function measure(browser,base,[tag,file,selector]){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block'});
  try{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    const session=await page.context().newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.setCacheDisabled',{cacheDisabled:true});
    await session.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:500000,uploadThroughput:125000,connectionType:'cellular4g'});
    await page.addInitScript(()=>{
      window.metrics={lcp:0,cls:0};
      new PerformanceObserver(list=>{for(const e of list.getEntries())metrics.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
      new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)metrics.cls+=e.value}).observe({type:'layout-shift',buffered:true});
    });
    await page.goto(base+file,{waitUntil:'commit'});
    await page.waitForSelector(selector,{state:'attached',timeout:23000});
    const ready=Math.round(await page.evaluate(()=>performance.now()));
    await page.waitForLoadState('networkidle');
    const data=await page.evaluate(()=>{
      const files=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')];
      return {
        fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
        lcp:Math.round(metrics.lcp),cls:+metrics.cls.toFixed(3),requests:files.length,
        KiB:Math.round(files.reduce((n,r)=>n+r.encodedBodySize,0)/1024)
      };
    });
    assert.deepEqual(errors,[]);
    return {tag,...data,ready};
  }finally{await page.close()}
}
async function run(){
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--use-angle=d3d11','--enable-gpu','--no-first-run','--disable-http2']});
  const base='http://127.0.0.1:'+server.address().port+'/';
  try{
    const results=[];
    for(let i=0;i<runs;i++)for(const screen of screens){
      const data=await measure(browser,base,screen);
      console.log(i+1,data);results.push(data);
    }
    if(process.env.BENCH_REPORT)fs.writeFileSync(process.env.BENCH_REPORT,JSON.stringify(results,null,2)+'\n');
  }finally{await browser.close()}
}
server.listen(0,'127.0.0.1',()=>run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close()));
