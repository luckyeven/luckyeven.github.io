// Full offline reading audit, separate from the fast lesson interaction suite.
// One process per chunk: each article imports modules bound to its own DOM.
const {install,until,byId,all,root}=require('./site-dom.cjs');
const {readFileSync,existsSync}=require('node:fs');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const read=n=>JSON.parse(readFileSync(path.join(root,n),'utf8'));
function pageKey(u){
  for(const type of ['paper','repo','course']){
    if(u.searchParams.has(type))return type+'='+u.searchParams.get(type);
  }
  return u.pathname;
}
function scan(){
  const url=new URL(location.href),ids=all('[id]').map(n=>n.id);
  const notes=[];
  const links=[];
  const siteName='人形机器人笔记';
  if(!document.title.includes(siteName))notes.push('page title missing site name');
  const home=document.querySelector('header a[href="./"]');
  if(!home?.textContent.includes(siteName))notes.push('home link missing site name');
  for(const footer of all('footer.wrap')){
    if(!footer.textContent.includes(siteName))notes.push('footer missing site name');
  }
  if(url.searchParams.has('course')){
    const targets=all('.study-practice .practice-steps a').map(a=>a.hash);
    if(targets.length!==3||new Set(targets).size!==3||targets.some(id=>!ids.includes(id.slice(1))))
      notes.push('missing or duplicate practice step');
  }
  for(const a of all('a[href]')){
    const u=new URL(a.href,location.href);
    if(url.origin!==u.origin)continue;
    const hash=decodeURIComponent(u.hash.slice(1));
    if(['/engineering.html','/physics.html','/derive.html'].includes(u.pathname))links.push([u.pathname,hash]);
    else if(!['/','/index.html','/read.html'].includes(u.pathname)){
      if(!existsSync(path.join(root,decodeURIComponent(u.pathname))))notes.push('file '+u.pathname);
    }else if(u.pathname==='/read.html')links.push([pageKey(u),hash]);
    else if(hash)links.push(['/index.html',hash]);
  }
  for(const tag of all('script[src],img[src],link[rel=stylesheet][href]')){
    const u=new URL(tag.src||tag.href,location.href);
    if(url.origin===u.origin&&!existsSync(path.join(root,decodeURIComponent(u.pathname))))notes.push('missing asset '+u.pathname);
  }
  for(const name of ids.filter((id,i)=>ids.indexOf(id)!==i))notes.push('duplicate #'+name);
  for(const e of all('.katex-error'))notes.push('formula '+e.textContent);
  for(const h of all('#article>section')){
    if(h.childElementCount<2&&h.textContent===h.firstElementChild?.textContent)notes.push('empty #'+h.id);
  }
  const questions=all('#readerTitle,#originalTitle,#lead,#article h2,#article h3,#article summary,#article p,.portal-card,.route-card').filter(x=>x.id!=='originalTitle'&&x.textContent.includes('？')).map(x=>x.textContent.slice(0,85));
  return {name:pageKey(url),ids,notes,links,questions};
}
async function chunk(keys){
  const out=[];
  for(const key of keys){
    const w=install('read.html','?'+key);
    try{
      await import('../docs/reader.js?audit='+out.length);
      await until(()=>!byId('reader').hidden||byId('loading').querySelector('h2'));
      const data=scan();
      if(byId('reader').hidden)data.notes.push('load '+byId('loading').textContent);
      out.push(data);
    }catch(e){out.push({name:key,ids:[],links:[],notes:[e.message],questions:[]});}
    finally{w.close();}
  }
  process.stdout.write(JSON.stringify(out),()=>process.exit(0));
}
async function audit(){
  const {courses}=await import('../docs/engineering.js');
  const idx=read('lessons/index.json'),issues=[],keys=[],files=new Map();
  for(const [kind,file] of [['paper','papers'],['repo','repos']]){
    const catalog=read(file+'.json').map(x=>x.id||x.repo);
    for(const [key,rec] of Object.entries(idx[file])){
      if(!files.has(rec.file))files.set(rec.file,read('lessons/'+rec.file));
      const hits=files.get(rec.file).filter(o=>(o.id||o.repo)===key);
      if(hits.length!==1||hits[0].titleZh!==rec.titleZh||!catalog.includes(key))issues.push('index '+key);
      keys.push(kind+'='+encodeURIComponent(key));
    }
    for(const id of catalog)if(!idx[file][id])issues.push('missing from index '+id);
  }
  for(const id of new Set([...courses,...read('deployment-course.json'),...read('book-notes.json')].map(x=>x.id).concat('rsl-rl','ppo-amp')))keys.push('course='+id);
  for(const [key,record] of Object.entries(read('gait-papers.json'))){
    if(record.title!==idx.papers[key]?.titleZh)issues.push('gait title '+key);
  }
  for(const record of read('lessons/repos.json')){
    const descriptions=record.files.map(f=>f.description).filter(Boolean);
    if(new Set(descriptions).size!==descriptions.length)issues.push('duplicate file description '+record.repo);
  }
  const w=install('index.html');
  await import('../docs/roadmap.js');await import('../docs/portal.js');await import('../docs/catalog-ui.js');
  await until(()=>Number(byId('paperCount').textContent)>0);
  const results=[scan()];w.close();
  // The catalog's tabs and map lessons are hash routes with dynamic contents.
  results[0].ids.push('papers','repos','communities');
  const {learningMaps}=await import('../docs/map-courses.js');
  for(const course of learningMaps){
    if(!course.sm)results[0].ids.push(course.hash.slice(1));
    for(const lesson of course.lessons){
      results[0].ids.push(lesson.hash.slice(1));
      // Supporting notes appear only after opening a lesson.
      if(lesson.resource.startsWith('read.html?')){
        const u=new URL(lesson.resource,'https://luckyeven.github.io/');
        results[0].links.push([pageKey(u),u.hash.slice(1)]);
      }
    }
  }
  for(const page of ['xuandun.html','engineering.html','physics.html','derive.html','compare.html']){
    const view=install(page);results.push(scan());view.close();
  }
  for(let i=0;i<keys.length;i+=45){
    const child=spawnSync(process.execPath,[__filename,...keys.slice(i,i+45)],{encoding:'utf8',maxBuffer:16e6});
    if(child.status!==0)throw new Error(child.stderr.slice(-1400));
    results.push(...JSON.parse(child.stdout));
  }
  const entries=new Map(results.map(r=>[r.name,r]));
  const questions=[];
  let count=0;
  for(const r of results){
    for(const warning of r.notes)issues.push(r.name+' '+warning);
    for(const question of r.questions)questions.push([r.name,question]);
    for(const [key,hash] of r.links){
      count++;
      if(!entries.has(key)||hash&&!entries.get(key).ids.includes(hash))issues.push(r.name+' → '+key+'#'+hash);
    }
  }
  console.log(results.length+' pages, '+count+' internal links, '+issues.length+' findings.');
  if(process.env.AUDIT_COPY)for(const row of questions)console.log('COPY',...row);
  for(const issue of new Set(issues))console.log('ISSUE',issue);
  process.exit(issues.length?1:0);
}
(process.argv.length>2?chunk(process.argv.slice(2)):audit()).catch(e=>{console.error(e);process.exit(1);});
