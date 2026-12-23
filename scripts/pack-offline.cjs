// Public reading assets. Do not include user logs, repositories, models or arbitrary new directories.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../docs');
const files=[],names=new Set();let bytes=0;
const extra=new Set(['read.html','index.html','sm-studio.html','derive.html','compare.html','shifeng.jpg','trailbot.webp','islands.webp','b93.webp','notes.webmanifest','notes-192.png','notes-512.png','humanoid.svg']);
function collect(dir=''){
 for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
   const file=dir+e.name;
   if(e.isDirectory()){
     if(['motions','maps','lessons','examples','examples/sim_basics','examples/sim_workshop','vendor','vendor/katex','vendor/katex/fonts','vendor/three'].includes(file))collect(file+'/');
     continue;
   }
   if(!e.isFile())continue;
   if(!dir&&!extra.has(file)&&(!/\.(?:css|js|svg|json)$/.test(file)||/^(?:replay(?:-|\.)|physics(?:-|\.)|workbench|motion\.|atlas-cache|offline-list|axis-data|engineering-math|xuandun\.)/.test(file)))continue;
   if(dir&&file!=='motions/verified-index.js'&&file!=='motions/series.js'&&!/^(?:vendor\/katex\/(?:katex\.min\.(?:js|css)|fonts\/[\w-]+\.woff2)|vendor\/three\/core\.js|examples\/(?:sim_basics\/|sim_workshop\/)?[\w.-]+\.(?:py|md|json|urdf)|maps\/[a-z0-9-]+\.(?:js|webp)|lessons\/[\w.-]+\.json)$/.test(file))continue;
   const data=fs.readFileSync(path.join(root,file));
   names.add(file);files.push([file,crypto.createHash('sha256').update(data).digest('hex')]);bytes+=data.length;
 }
}
collect();
for(const file of [...extra,'motions/verified-index.js','compare-weights.js','vendor/three/core.js','sim-traces.json','desk.js','reading.min.js','notebook.min.js','lessons/index.json']){
 if(!names.has(file))throw Error('Missing offline resource '+file);
}
const output=JSON.stringify({bytes,files:files.sort()})+'\n';
const target=path.join(root,'offline-list.json');
if(process.argv.includes('--check')){if(output!==fs.readFileSync(target,'utf8'))throw Error('Rebuild offline-list.json')}
else fs.writeFileSync(target,output);
console.log(files.length+' offline resources · '+bytes+' bytes');
