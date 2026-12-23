import {test} from 'node:test';
import assert from 'node:assert/strict';
import {networks} from '../docs/sm-graph.js';
import {pass} from '../docs/sm-neural.js';
import {exampleLayers} from '../docs/sm-layer-examples.js';

const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol,a+' differs from '+b);
const cases=[
 ['ppo',networks.ppo.a,3,.0477165114],
 ['critic',networks.ppo.v,0,.0281313909],
 ['amp',networks.amp.d,0,.0728985262],
 ['world',networks.b93.w,9,-.1090340644],
 ['value',networks.b93.v,0,.0529761501]
];

test('teaching networks follow the inspector widths, nonlinearities and selected output',()=>{
 for(const [model,net,target,expected] of cases){
  const [f,b]=exampleLayers(model);
  const blocks=net.groups[0];
  assert.deepEqual(f.map(l=>l.dim),[blocks[0].from,...blocks.map(l=>l.n)]);
  assert.equal(f.at(-1).target,target);
  assert.equal(f.at(-1).rep.length,f.at(-1).dim);
  close(f.at(-1).rep[target].value,expected,1e-8);
  assert.equal(b.at(-1).peak,target);
  for(const [j,l] of f.entries()){
   assert.deepEqual(l.rep,b[j].rep);
   if(j<f.length-1)assert.ok(l.rep.length<=24);
   for(const row of [l,b[j]]){
    assert.equal(row.nodes.length,l.rep.length);
    close(row.nodes.reduce((sum,x,k)=>sum+x*(l.rep[k].last-l.rep[k].first+1),0)/l.dim,row.m);
    if(!j)continue;
    assert.equal(row.edges.length,f[j-1].rep.length);
    assert.ok(row.edges.every(r=>r.length===l.rep.length));
    assert.ok(row.edges.flat().every(v=>v>=0&&v<=1000&&Number.isInteger(v)));
   }
   if(!j)continue;
   for(const [k,r] of l.rep.entries()){
    if(j===f.length-1){
     assert.equal(r.linear,r.value);assert.equal(r.grad,k===target?1:0);
    }else if(blocks[j-1].norm){
     const x=r.norm;
     close(r.value,x*.5*(1+Math.tanh(Math.sqrt(2/Math.PI)*(x+.044715*x*x*x))));
    }else if(model==='amp'){
     assert.equal(r.value,Math.max(0,r.linear));
     close(r.dlinear,r.linear>0?r.grad:0);
    }else{
     close(r.value,Math.tanh(r.linear));
     close(r.dlinear,r.grad*(1-r.value*r.value));
    }
    for(const [i,src] of f[j-1].rep.entries()){
     close(l.dWeights[i][k],src.value*r.dlinear);
     if(j===f.length-1&&k===target)close(src.grad,l.weights[i][k]);
    }
   }
  }
 }
 const actor=exampleLayers('ppo')[0],critic=exampleLayers('critic')[0];
 assert.deepEqual(actor[0].nodes,critic[0].nodes);
 assert.notEqual(actor[1].weights[0][0],critic[1].weights[0][0]);
});

test('fixed weights and representative indices survive the input perturbation; reverse sensitivities match central differences',()=>{
 const h=1e-5;
 for(const [model,,k] of cases){
  const f=exampleLayers(model)[0];
  const minus=exampleLayers(model,-h)[0],plus=exampleLayers(model,h)[0];
  close(plus[0].rep[0].value-f[0].rep[0].value,h);
  for(let j=1;j<f.length;j++){
   assert.deepEqual(minus[j].weights,plus[j].weights);
   assert.deepEqual(minus[j].rep.map(r=>r.index),f[j].rep.map(r=>r.index));
  }
  const slope=(plus.at(-1).rep[k].value-minus.at(-1).rep[k].value)/(2*h);
  close(slope,f[0].rep[0].grad,1e-7);
 }
});

test('widening the two-neuron layer preserves output, loss and input derivatives with either activation',()=>{
 const x=[.5,-.25],p=[.6,-.4,.1,-.7,.5,-.1,.8,-.6,.05],y=.2;
 for(const nl of [true,false]){
  const r=pass(p,x,y,nl);
  for(const width of [2,16,128,512]){
   const settings={x,p,y,nl,width};
   const [f]=exampleLayers('tiny',0,settings);
   const [input,hidden,output]=f;
   assert.equal(hidden.dim,width);
   close(output.rep[0].value,r.a);
   close(output.rep[0].grad,r.e);
   close(output.rep[0].dlinear,r.g[8]);
   close(.5*(output.rep[0].value-y)**2,r.loss);
   for(const [k,point] of hidden.rep.entries()){
    const copies=width/2,unit=point.index<copies?0:1;
    close(point.value,r.h[unit]);
    close(point.linear,r.z[unit]);
    close(output.weights[k][0],p[unit+6]/copies);
    close(output.dWeights[k][0],r.g[unit+6]);
    close(point.dlinear*copies,r.dz[unit]);
    for(let i=0;i<2;i++)close(hidden.dWeights[i][k]*copies,r.g[unit*3+i]);
   }
   for(let i=0;i<2;i++)close(input.rep[i].grad,r.dz[0]*p[i]+r.dz[1]*p[i+3]);
   const loss=d=>.5*(exampleLayers('tiny',d,settings)[0][2].rep[0].value-y)**2;
   close((loss(1e-5)-loss(-1e-5))/2e-5,input.rep[0].grad,1e-7);
  }
 }
 const a=pass(p,x,y).a;
 const [,zero]=exampleLayers('tiny',0,{x,p,y:a});
 assert.ok(zero.every(l=>l.m===0));
 assert.ok(zero.slice(1).every(l=>l.edges.flat().every(v=>v===0)));
 assert.throws(()=>exampleLayers('tiny',0,{width:3}),RangeError);
});
