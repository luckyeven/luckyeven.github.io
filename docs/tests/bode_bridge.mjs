// Node 18+; import exact browser module via data URL (works without package.json).
import fs from 'node:fs';
const asModule=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const load=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=load('response-math.js').replace(/\.\/csv\.js(?:\?v=[\w-]+)?/,asModule(load('csv.js')));
const m=await import(asModule(source));
const job=JSON.parse(fs.readFileSync(0,'utf8'));
try{
  if(job.op==='synthetic')console.log(JSON.stringify({csv:m.synthetic(...job.args)}));
  else if(job.op==='margins'){
    const r=m.margins(...job.args);console.log(JSON.stringify({pm:r.pm,gm:Number.isFinite(r.gm)?r.gm:null,fc:Number.isFinite(r.fc)?r.fc:null,k:r.k}));
  }else console.log(JSON.stringify({result:m.analyze(job.csv,job.options)}));
}catch(e){console.log(JSON.stringify({error:e.message}));}
