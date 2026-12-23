import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const read=p=>readFileSync(new URL('../docs/'+p,import.meta.url));
const list=JSON.parse(read('offline-list.json'));
test('离线包只包含站内静态内容，下载清单与实际内容一致',()=>{
 const seen=new Set();let bytes=0;
 for(const [path,sha] of list.files){
   assert.ok(!seen.has(path)&&!path.includes('..')&&!/[?#:]|^\/|\.bin$|\.mp4$|^model\//.test(path),path);
   seen.add(path);const raw=read(path);bytes+=raw.length;
   assert.equal(createHash('sha256').update(raw).digest('hex'),sha,path);
 }
 assert.equal(bytes,list.bytes);
 for(const p of ['co-create.js','co-create.css'])assert.ok(seen.has(p),p);
 for(const p of ['motions/verified-index.js','motions/series.js','sm-motion-picker.js','sm-motion-picker.css','sm-motion-data.js','examples/retarget_teaching.py','examples/gmr_to_motion.py','index.html','read.html','compare.html','derive.html','reading.min.js','lessons/index.json','desk.js','compare-weights.js'])assert.ok(seen.has(p));
});
test('在线优先读取新内容，断网时带锚点、查询参数的课程从已完成的包中恢复',async()=>{
 const root='https://example.org/',handlers={};let online=true;
 const scope={registration:{scope:root},addEventListener:(k,fn)=>handlers[k]=fn};
 const paths=new Set(list.files.map(([file])=>root+file));
 const cache={match:async (url,{cacheName})=>{
   if(url===root+'offline-ready')return {json:async()=>({slot:'notebook-reading-/-test'})};
   assert.equal(cacheName,'notebook-reading-/-test');
   return paths.has(url)?url:undefined;
 }};
 runInNewContext(read('atlas-cache.js').toString(),{self:scope,caches:cache,URL,TextEncoder,crypto:webcrypto,fetch:async()=>{if(online)return 'network';throw Error('offline')}});
 function visit(path,method='GET'){
   let result;
   handlers.fetch({request:{url:new URL(path,root).href,method,headers:new Headers()},respondWith:r=>result=r});
   return result;
 }
 assert.equal(await visit('read.html?paper=2404.05695'),'network');
 online=false;
 assert.equal(await visit('#map-ppo/2'),root+'index.html');
 assert.equal(await visit('maps/ppo.js?v=1'),root+'maps/ppo.js');
 assert.equal(await visit('maps/amp-mini.webp'),root+'maps/amp-mini.webp');
 assert.equal(await visit('maps/sonic.webp'),root+'maps/sonic.webp');
 assert.equal(await visit('sm-studio.html?from=map-ppo%2F12#projects/2'),root+'sm-studio.html');
 assert.equal(await visit('#training-chain'),root+'index.html');
 assert.equal(await visit('derive.html#roots'),root+'derive.html');
 assert.equal(await visit('compare.html?fault=swap&frame=7'),root+'compare.html');
 assert.equal(await visit('read.html?course=bode#joint'),root+'read.html');
 assert.equal(await visit('lessons/papers-0.json?v=study3'),root+'lessons/papers-0.json');
 assert.equal(visit('https://example.net/index.html'),undefined);
 assert.equal(visit('read.html','POST'),undefined);
 assert.equal(visit('other-project/index.html'),undefined);
});
