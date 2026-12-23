// Set B93_V5_PT to the original 482900-step latest.pt for independent finite differences.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {layersFor} from '../docs/sm-layers-data.js';
import {cycle} from '../docs/sm-cycle.js';
import {compileB93} from '../docs/b93-policy.js';
import {inspectLocalB93} from '../docs/b93-weights.js';

const deltas=[-.1,0,.1],base=layersFor();
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,a+' differs from '+b);

test('L01 Actor display keeps full channel counts and source-major, binned edges',()=>{
 for(const delta of deltas)for(const [n,[forward,back]] of layersFor(delta).entries()){
  assert.deepEqual(forward.map(l=>l.dim),n?[135,512,256,128,31]:[710,512,256,128,32]);
  assert.deepEqual(forward.map(l=>l.nodes.length),n?[20,24,20,16,31]:[20,24,20,16,12]);
  for(const [j,layer] of forward.entries()){
   const {rep,dim,weights,dWeights}=layer;
   assert.deepEqual(rep.map(r=>r.index),base[n][0][j].rep.map(r=>r.index));
   assert.equal(rep.length,layer.nodes.length);
   assert.equal(rep.at(-1).last,dim-1);
   assert.deepEqual(rep,back[j].rep);
   for(const [i,r] of rep.entries()){
    assert.equal(r.first,i?rep[i-1].last+1:0);
    assert.ok(r.first<=r.index&&r.index<=r.last);
    assert.ok(Object.values(r).every(Number.isFinite));
    if(!j)continue;
    for(const [k,src] of forward[j-1].rep.entries()){
     assert.ok(Number.isFinite(weights[k][i]));
     assert.equal(dWeights[k][i],Math.fround(src.value*r.dlinear));
    }
    if(j===4){
     if(n){
      assert.equal(r.value,r.linear);
      assert.equal(r.grad,i===3?1:0);
     }else{
      close(r.value,Math.tanh(r.linear));
      close(r.dlinear,r.grad*(1-r.value*r.value));
     }
    }else assert.ok(Number.isFinite(r.norm));
   }
   for(const mode of [forward,back]){
    const {nodes,edges,m,pv,peak}=mode[j];
    assert.ok(peak>=0&&peak<dim&&m<=pv);
    close(nodes.reduce((sum,v,i)=>sum+v*(rep[i].last-rep[i].first+1),0)/dim,m);
    if(!j)continue;
    assert.equal(edges.length,mode[j-1].rep.length);
    assert.ok(edges.every(row=>row.length===rep.length));
    assert.ok(edges.flat().every(v=>Number.isInteger(v)&&v>=0&&v<=1000));
    assert.equal(Math.max(...edges.flat()),1000);
   }
  }
 }
});

test('only the observed knee changes at the normalized decoder input',()=>{
 const actions=[.55058223,.51552379,.53212112];
 close(base[1][0][4].rep[3].value,cycle.play.action[3]);
 close(base[0][1][4].m,.089133203);
 close(base[1][1][0].m,.058421284);
 assert.equal(base[1][1][0].peak,33);
 assert.throws(()=>layersFor(.17),RangeError);
 for(const [i,delta] of deltas.entries()){
  const [enc,[dec]]=layersFor(delta);
  assert.deepEqual(enc[0].map(l=>l.nodes),base[0][0].map(l=>l.nodes));
  assert.equal(dec[0].rep[5].index,45);
  for(const [k,r] of dec[0].rep.entries()){
   const change=r.value-base[1][0][0].rep[k].value;
   if(r.index===45)close(change,delta*1.683487);
   else assert.equal(change,0);
  }
  close(dec[4].rep[3].value,actions[i]);
  for(const [k,r] of dec[3].rep.entries())assert.equal(r.grad,dec[4].weights[k][3]);
 }
});

if(process.env.B93_V5_PT)test('Play reproduces the traced outputs, sampled weights and gradients on both branches',async()=>{
 const bytes=Uint8Array.from(readFileSync(process.env.B93_V5_PT)).buffer;
 const {hash,weights}=await inspectLocalB93(bytes);
 assert.equal(hash,cycle.sha256);
 const {v,goal,frames}=cycle.inputs,seq={},prev=new Float32Array(31);
 for(const [key,rows] of Object.entries(goal)){
  seq[key]=[];
  frames.forEach((t,j)=>{seq[key][t]=rows[j]});
 }
 const infer=compileB93(weights);
 for(const delta of deltas){
  const q=cycle.play.states[0].slice();q[7+3]+=delta;
  const trace=layersFor(delta);
  const act=()=>infer(q,v,seq,0,prev);
  const full=act();
  trace[1][0][4].rep.forEach(r=>close(r.value,full[r.index],1e-5));
  for(const [n,[net]] of trace.entries())for(let j=1;j<net.length;j++){
   const layer=net[j],key=(n?'decoder.':'encoders.motion.')+3*(j-1);
   const W=weights[key+'.weight'],bias=weights[key+'.bias'];
   let best=0,offset=0;
   for(const [k,dst] of layer.rep.entries()){
    assert.equal(dst.bias,bias[dst.index]);
    for(const [i,src] of net[j-1].rep.entries()){
     const p=dst.index*net[j-1].dim+src.index;
     assert.equal(W[p],layer.weights[i][k]);
     const g=layer.dWeights[i][k];
     if(Math.abs(g)>Math.abs(best)){best=g;offset=p}
    }
   }
   const saved=W[offset],eps=0.0008;
   W[offset]=saved+eps;const plus=act()[3],high=W[offset];
   W[offset]=saved-eps;const minus=act()[3],low=W[offset];
   W[offset]=saved;
   close(best,(plus-minus)/(high-low),.00025+.002*Math.abs(best));
  }
 }
});
