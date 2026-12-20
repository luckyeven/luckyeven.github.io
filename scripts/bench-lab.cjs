'use strict';
// node scripts/bench-lab.cjs [runs=3] [phone|desktop|both|slow] [joint|contact] [docs path]
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),zlib=require('node:zlib');
const assert=require('node:assert/strict'), {createHash}=require('node:crypto');
const {chromium}=require('playwright-core');
const [repeats='3',device='both',mode='joint',source]=process.argv.slice(2);
const dir=source?path.resolve(source):path.resolve(__dirname,'../docs');
const out=process.env.BENCH_REPORT;
const profiles={
 phone:{width:390,height:844,dpr:2,mobile:true,slowdown:4,mbps:1.6,latency:150},
 slow:{width:390,height:844,dpr:2,mobile:true,slowdown:4,mbps:.2,latency:150},
 desktop:{width:1366,height:900,dpr:1,mobile:false,slowdown:1,mbps:8,latency:60}
};
const mime={js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',webp:'image/webp',woff2:'font/woff2',xml:'application/xml',wasm:'application/wasm',jpg:'image/jpeg',svg:'image/svg+xml',png:'image/png'};
const clock=()=>performance.now();
const round=t=>Math.round(t);
const readings=[];
function coldServer(p){
 const packets=[],records=[];
 const speed=p.mbps*125; // shared application bytes per millisecond, not per connection
 let time=0,last=clock(),free=0;
 const timer=setInterval(()=>{
   const now=clock(),ready=packets.filter(x=>x.available<=now&&!x.res.destroyed);
   const delay=now-last; last=now;
   if(!ready.length){free=0;return;}
   free+=speed*delay;
   const budget=Math.max(0,Math.floor(free/ready.length));
   for(const t of ready){
     const chunk=t.body.subarray(t.entry.sent,t.entry.sent+budget);
     free-=chunk.length;
     t.entry.sent+=chunk.length;
     if(t.entry.sent>=t.body.length){
       t.entry.doneMs=round(now-time);t.res.end(chunk); packets.splice(packets.indexOf(t),1);
     }else t.res.write(chunk);
   }
 },7);
 const server=http.createServer((req,res)=>{
    const full=new URL(req.url,'http://localhost/');
    const name=decodeURIComponent(full.pathname).slice(1);
    const f=path.resolve(dir,name);
    if(!f.startsWith(dir+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}
    if(time===0)time=clock();
    const ext=path.extname(f).slice(1);
    const src=/^(html|css|js|json|svg|xml)$/.test(ext)?Buffer.from(fs.readFileSync(f,"utf8").replace(/\r\n/g,"\n")):fs.readFileSync(f);
    const compress=/(^|\s|,)gzip(\s|,|$)/.test(req.headers['accept-encoding']||'')&&/^(html|css|js|json|svg|xml)$/.test(ext);
    const body=compress?zlib.gzipSync(src,{level:6}):src;
    const entry={url:req.url,startMs:round(clock()-time),payload:body.length,sent:0,bytes:src.length,sha256:createHash('sha256').update(src).digest('hex')};
    records.push(entry);
    res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','Content-Length':body.length,...(compress?{'Content-Encoding':'gzip'}:{})});
    packets.push({res,entry,body,available:clock()+p.latency});
 });
 return {records,listen:()=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port+'/'))),
  close(){clearInterval(timer);server.closeAllConnections();server.close();}};
}
async function once(browser,key,num){
 const p=profiles[key],s=coldServer(p);
 const base=await s.listen(),errors=[];
 const ctx=await browser.newContext({viewport:{width:p.width,height:p.height},deviceScaleFactor:p.dpr,isMobile:p.mobile,hasTouch:p.mobile,locale:'zh-CN',
 ...(p.mobile?{userAgent:'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'}:{})});
 const page=await ctx.newPage();
 const cdp=await ctx.newCDPSession(page);
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:p.slowdown});
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});
 page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push('Request '+r.failure()?.errorText+' '+r.url())});
 await page.addInitScript(()=>{
   const m=window.labBench={cold:!navigator.serviceWorker?.controller,states:[]};
   const ms=()=>Math.round(performance.now()),$=id=>document.getElementById(id);
   window.addEventListener('b93-draw',e=>{if(e.target?.closest?.('#scene')&&!m.webgl)m.webgl=ms();},true);
   const test=()=>{
     if(!m.projection&&document.querySelector('#scene svg polygon'))m.projection=ms();
     if(!m.canvas&&document.querySelector('#scene canvas'))m.canvas=ms();
     if(!m.controls){
       const r=document.querySelector('#inputs input[type=range]:not(:disabled)');
       if(r&&r.offsetWidth>0&&r.oninput&&$('reset')?.onclick)m.controls=ms();
     }
     const stat=$('stat');
     if(stat&&stat.textContent!==m.states.at(-1)?.[1])m.states.push([ms(),stat.textContent]);
     const result=$('comparison-note')?.textContent??'';
     const chartReady=$('chart')?.querySelectorAll('path[d]').length>=2&&/\d/.test(result)&&(/末绝对误差|峰值滑速/.test(result))&&$('readings')?.querySelectorAll('b')?.length>=3;
     if(!m.play&&$('play')&&!$('play').disabled)m.play=ms();
     if(chartReady&&$('play')&&!$('play').disabled){
       if(!m.firstCurve){m.firstCurve=ms();m.initialResult=result;m.initialStatus=stat.textContent;}
       if(stat?.dataset.ok==='true'&&/MuJoCo\s+4\./.test(stat?.textContent)&&!m.live){
         m.live=ms();m.text=result;m.status=stat.textContent;
       }
     }
   };
   new MutationObserver(test).observe(document,{attributes:true,childList:true,subtree:true,characterData:true});
   window.addEventListener('DOMContentLoaded',test);
 });
 try{
   await page.goto(base+'physics.html'+(mode==='contact'?'?mode=contact':''),{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.labBench.live&&window.labBench.webgl,null,{timeout:key==='slow'?180000:60000});
   await page.waitForTimeout(350);
   const m=await page.evaluate(()=>({...window.labBench,fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
   const network=s.records.reduce((acc,r)=>acc+r.sent,0);
   assert(m.cold);
   assert(m.controls&&m.webgl&&m.live);
   assert.equal(m.overflow,0);
   assert.deepEqual(errors,[]);
   const record={num,device:key,...m,network,requests:s.records};
   assert.ok(record.requests.filter(x=>/vendor\/mujoco\/(?:lite|core)-[\d.]+-\d\.bin/.test(x.url)).length>=6,'cold six engine chunks');
   assert.ok(record.requests.some(x=>x.url.includes('vendor/three/core.js')),'cold GPU runtime');
   assert.equal(record.initialResult,record.text,'first display vs final display');
   readings.push(record);
   const {requests,states,...small}=record;
   console.log(JSON.stringify(small));
   if(out)fs.writeFileSync(out,JSON.stringify({mode,profiles,edge:browser.version(),readings},null,2));
 }catch(e){
   console.error('FAIL',await page.evaluate(()=>({p:window.labBench,html:document.getElementById('stat')?.textContent})),errors);
   throw e;
 }finally{await ctx.close();s.close();}
}
async function run(){
 const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge',args:['--use-angle=d3d11','--enable-gpu','--no-first-run','--disable-http2']});
 const list=device==='both'?['phone','desktop']:[device];
 try{
   for(let i=1;i<=Number(repeats);i++)for(const key of list)await once(browser,key,i);
   for(const key of list){
     const r=readings.filter(e=>e.device===key);
     const median=k=>r.map(e=>e[k]).sort((a,b)=>a-b)[Math.floor(r.length/2)];
     console.log(key,...['controls','fcp','play','firstCurve','live','webgl','network'].map(k=>k+'='+median(k)));
   }
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
