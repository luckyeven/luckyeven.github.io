// Node 18+; import exact browser module via data URL (works without package.json).
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../response-math.js',import.meta.url),'utf8');
const m=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const job=JSON.parse(fs.readFileSync(0,'utf8'));
try{
  if(job.op==='synthetic')console.log(JSON.stringify({csv:m.synthetic(...job.args)}));
  else if(job.op==='margins'){
    const r=m.margins(...job.args);console.log(JSON.stringify({pm:r.pm,gm:Number.isFinite(r.gm)?r.gm:null,fc:Number.isFinite(r.fc)?r.fc:null,k:r.k}));
  }else console.log(JSON.stringify({result:m.analyze(job.csv,job.options)}));
}catch(e){console.log(JSON.stringify({error:e.message}));}
