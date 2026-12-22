// Same jsdom setup as tests/site-dom.cjs. Verify the actual rendered anchors.
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {install,until,byId,all}=require('./site-dom.cjs');
const {papers}=require('../docs/lessons/index.json');
const {sharedDerivations:links}=require('../docs/shared-derivations.js');
const entry=id=>require('../docs/lessons/'+papers[id].file).find(x=>x.id===id);

async function check(id){
  const w=install('read.html','?paper='+id);
  try{
    await import('../docs/reader.js?proof='+id);
    await until(()=>!byId('reader').hidden||byId('loading').querySelector('h2'));
    assert.ok(!byId('reader').hidden,id+' '+byId('loading').textContent);
    const cards=all('#equations > .equation-card'),eqs=entry(id).equations;
    assert.equal(cards.length,eqs.length,id);
    for(const [i,card] of cards.entries()){
      const eq=eqs[i],number=i+1,shared=links[id+'/'+number];
      assert.equal(card.querySelector('[data-tex]').dataset.tex,eq.tex);
      assert.equal(card.querySelectorAll('tbody tr').length,eq.symbols?.length||0);
      if(eq.example)assert.equal(card.querySelector('.worked-example p').textContent,eq.example);
      if(eq.caution)assert.equal(card.querySelector('.source-note').textContent,eq.caution);
      const a=card.querySelector('.derivation-link');
      if(shared){
        const [owner,n]=shared;
        assert.equal(a.getAttribute('href').split('/').pop(),'read.html?paper='+owner+'#proof-'+n);
        assert.ok(!card.querySelector('.formula-details'));
      }else{
        assert.equal(a,null);
        const proof=byId('proof-'+number);
        assert.ok(proof?.open&&card.contains(proof),id+'#proof-'+number);
        assert.deepEqual([...proof.querySelectorAll('li')].map(li=>li.textContent),eq.steps||[]);
      }
      if(eq.tex===String.raw`\tau=K_p(q_d-q)+K_d(\dot q_d-\dot q)`){
        assert.ok(card.querySelector('a[href$="derive.html#pd"]'));
        assert.ok(card.textContent.includes('目标速度为零'));
      }
    }
  }finally{w.close();}
}
async function main(){
  const args=process.argv.slice(2);
  if(args.length){for(const id of args)await check(id);return;}
  const ids=new Set();
  for(const [key,[owner,n]] of Object.entries(links)){
    const [id,i]=key.split('/');
    assert.ok(!links[owner+'/'+n],'Redirect chain at '+key);
    const a=entry(id).equations[i-1],b=entry(owner).equations[n-1];
    assert.equal(a.tex,b.tex);assert.deepEqual(a.steps,b.steps);
    assert.ok(a.tex.trim()&&a.steps.length>=2);
    ids.add(id);ids.add(owner);
  }
  // Release the previous batch of DOMs before importing more reader modules.
  const list=[...ids];
  for(let i=0;i<list.length;i+=35){
    const result=spawnSync(process.execPath,[__filename,...list.slice(i,i+35)],{encoding:'utf8'});
    if(result.status!==0)throw Error(result.stderr||'Failed at '+i);
  }
  console.log(ids.size,'paper pages,',Object.keys(links).length,'direct derivation links verified');
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
