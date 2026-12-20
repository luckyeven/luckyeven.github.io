// Run with the same jsdom installation as tests/site-dom.cjs.
// Collect the actual rendered course IDs and headings, including sections
// owned by interactive labs. No article text or personal state is exported.
const {install,until,byId,all,root}=require('../tests/site-dom.cjs');
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const trim=s=>s.replace(/\s+/g,' ').trim();
function label(node){
  const copy=node.cloneNode(true);
  for(const el of copy.querySelectorAll('button,output,.katex-html,.katex-mathml,svg'))el.remove();
  return trim(copy.textContent);
}
const distinct=list=>[...new Set(list.filter(Boolean))].join('|');
async function build(){
  const {lessons}=await import('../docs/study-path.js');
  const index={};
  let sectionCount=0,equations=0;
  for(const {id} of lessons){
    const w=install('read.html','?course='+encodeURIComponent(id));
    try{
      await import('../docs/reader.js?search='+id);
      await until(()=>!byId('reader').hidden||byId('loading').querySelector('h2'));
      assert.ok(!byId('reader').hidden,id);
      const sections=all('#article > section[id]').map(section=>{
        const heading=label(section.querySelector('h2'));
        assert.ok(heading&&section.id&&byId(section.id)===section,id+'#'+section.id);
        const headings=distinct([...section.querySelectorAll('h3,h4,summary')].map(label));
        // Index KaTeX's TeX source without shipping all the formulas twice.
        const terms=distinct([...section.querySelectorAll('[data-tex]')].map(node=>{
          equations++;
          return node.dataset.tex
            .replace(/\\(?:begin|end)\{\w+\}|\\(?:quad|qquad|left|right|rm|boxed|mathrm|operatorname|mathbf|mathcal|text|!|,|;|:)/g,'')
            .replace(/[{}^_\s&\\]/g,'');
        }));
        sectionCount++;
        const row=[section.id,heading,headings,terms];
        while(!row.at(-1))row.pop();
        return row;
      });
      assert.ok(sections.length,id);
      index[id]=[label(byId('readerTitle')),sections];
    }finally{w.close();}
  }
  const {model}=await import('../tests/helpers/b93.mjs');
  const data=JSON.stringify({joints:model.joints.map(j=>j.name),courses:index})+'\n';
  const file=join(root,'search-index.json');
  if(process.argv.includes('--check'))assert.ok(readFileSync(file,'utf8').trim()===data.trim(),'Rebuild docs/search-index.json with node scripts/pack-search.cjs');
  else writeFileSync(file,data);
  console.log(lessons.length,'courses',sectionCount,'sections',equations,'formula elements');
}
build().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
