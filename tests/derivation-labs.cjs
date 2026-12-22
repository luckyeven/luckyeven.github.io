const {install,byId,until,all}=require('./site-dom.cjs');
const assert=require('node:assert/strict');

(async()=>{
const w0=install('derive.html');
const {drawResponse,values}=await import('../docs/step-plot.js');
for(const eq of all('.eq'))w0.katex.renderToString(eq.textContent,{displayMode:true,throwOnError:true});
assert.equal(all('.eq').length,40);
for(const a of all('.proof-nav a'))assert.ok(byId(a.hash.slice(1)),a.hash);
const check=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' versus '+y);
for(const [m,b] of [[.1,2],[.2,2],[.1,4],[.2,9],[.2,0]]){
  const {omega,zeta,overshoot,peak}=values(m,b);
  const wd=Math.sqrt(Math.max(0,40/m-(b/(2*m))**2));
  check(omega,Math.sqrt(40/m));check(zeta,b/(2*Math.sqrt(40*m)));
  if(wd>1e-6){
    check(peak,Math.PI/wd);
    check(overshoot,100*Math.exp(-b/(2*m)*Math.PI/wd));
  }else{assert.equal(peak,null);assert.equal(overshoot,0)}
  drawResponse(byId('stepPlot'),m,b);
  assert.doesNotMatch(byId('stepPlot').innerHTML,/NaN|Infinity/);
}
w0.close();
const {createLab}=await import('../docs/labs.js?v=rl2');
for(const id of ['book-rl','ppo-amp','policy-io']){
  const w=install('read.html','?course='+id);
  await import('../docs/reader.js?rlcheck='+id);
  await until(()=>!byId('reader').hidden||byId('loading').querySelector('h2'));
  if(byId('reader').hidden)throw Error(byId('loading').textContent);
  assert.equal(all('.katex-error').length,0);
  const [s1,s2]=all('#simulation .lab');
  if(id==='book-rl'){
    assert.ok(s1&&s2)
    const select=s1.querySelector('select'),lambda=s1.querySelector('input');
    function input(el,v){el.value=v;el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));}
    for(const [caseName,value] of [['continue','0.856'],['terminal','0.280'],['timeout','0.600']]){
      input(select,caseName);
      assert.ok(s1.querySelector('.lab-result strong').textContent.includes(value));
    }
    input(lambda,0);assert.ok(s1.querySelector('.lab-result strong').textContent.includes('1.000'));
    const [r,a,e]=s2.querySelectorAll('input'),read=()=>s2.querySelector('.lab-result strong').textContent;
    for(const [rv,av,value] of [[1.35,1,1.2],[1.35,-1,-1.35],[.65,-1,-.8],[.65,1,.65],[1.2,1,1.2],[.8,-1,-.8],[.1,0,0]]){
      input(r,rv);input(a,av);assert.ok(read().endsWith(value.toFixed(3)));
    }
    const pd=createLab('pd'),P=pd.querySelector('input');
    input(P,120);
    assert.match(pd.querySelector('.sample-steps').textContent,/0\.002000 rad/);
    const lab=createLab('sysid'),mode=lab.querySelector('select');
    const [inertia,friction]=lab.querySelectorAll('input');
    input(friction,.4);
    assert.match(lab.querySelector('.lab-result').textContent,/RMSE 0\.000/);
    input(mode,'dynamic');
    assert.match(lab.querySelector('.sample-steps').textContent,/0\.030 kg/);
    assert.doesNotMatch(lab.querySelector('.lab-result').textContent,/RMSE 0\.000/);
    input(inertia,.03);
    assert.match(lab.querySelector('.lab-result').textContent,/RMSE 0\.000/);
    const amp=createLab('amp'),[score,weight]=amp.querySelectorAll('input');
    for(const [d,value] of [[-2,.3],[-1,.3],[0,.675],[1,.8],[2,.675],[3,.3],[4,.3]]){
      input(score,d);assert.ok(amp.querySelector('.lab-result strong').textContent.endsWith(value.toFixed(4)));
    }
  }
  if(id==='policy-io'){
    const {tick,start,offset}=await import('../docs/policy-math.js');
    const sample=tick(start()),check=byId('output').textContent;
    for (let step of sample.steps)for(let k of ['tau','afterDq','afterQ'])assert.ok(check.includes(step[k][9].toFixed(6).replace('-','−')));
    for(const [h,joint] of [[8,[284,516,748]],[3,[94,181,268]]])assert.deepEqual([3,4,5].map(k=>offset(k,h,9)),joint);
  }
  console.log(id,'rendered',all('#article section').length,'sections',all('.katex').length,'KaTeX');
  w.close();
}
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
