import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {guide,predictions} from '../docs/sm-flow-guide.js';
import {sequence} from '../docs/sm-flow-steps.js';
import {rolloutExample} from '../docs/sm-flow-rollout.js';
import {actorUpdate,targets,squared} from '../docs/sm-flow-lab.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);

test('each experiment has an instruction, a formula and a definition',()=>{
 assert.equal(guide.length,23);
 for(const [i,row] of sequence.entries()){
  assert.ok(guide[i].length===3&&guide[i].every(t=>t.trim().length>0));
  assert.doesNotMatch([row.title,row.body,row.caption,row.detail,...guide[i]].join(' '),/[?？]/);
 }
 for(const [title,options,index,reason] of Object.values(predictions)){
  assert.ok(title&&options[index]&&reason);
 }
 const docs=new URL('../docs/',import.meta.url);
 for(const name of readdirSync(docs).filter(name=>/^sm-.*\.js$/.test(name)||name==='proof-project.js')){
  assert.doesNotMatch(readFileSync(new URL(name,docs),'utf8'),/？/,name);
 }
});
test('soft termination affects only following rewards and the remaining value',()=>{
 for(const p of [0,.2,.4,1]){
  const {weights,survival,tail,total}=rolloutExample(p);
  assert.equal(weights.length,16);
  near(survival,.9*(1-p));
  near(weights[0],1);
  near(weights[1],.99*.9);
  near(weights[2],.99**2*.9*(1-p));
  near(tail,.99**16*survival*2.8);
  // Independent backwards recursion without explicit survival products.
  let v=2.8;
  for(let i=15;i>=0;i--)v=(i===15?.028:.04)+.99*(i===0?.9:i===1?1-p:1)*v;
  near(v,total);
  near(rolloutExample(p,3.4).total,rolloutExample(p,3).total);
 }
});
test('norm and component clipping precede the bias-corrected first Adam step',()=>{
 const {raw,norm,unit,clipped,initial,updated}=actorUpdate();
 near(Math.hypot(...unit),1);
 for(let j=0;j<2;j++){
  near(unit[j],raw[j]/norm);
  near(Math.max(-.1,Math.min(.1,unit[j])),clipped[j]);
  near(Math.abs(updated[j]-initial[j]),.0002);
 }
 assert.ok(updated[0]<initial[0]&&updated[1]>initial[1]);
});
test('the frozen target connects GAE to the value loss and its derivative',()=>{
 const [prior,last]=targets();
 near(last.y,2.8);near(last.advantage,.5);
 near(prior.advantage,.04+.99*2.3-2.2+.99*.95*.5);
 near(squared(2.3).loss,.25);near(squared(2.3).grad,-1);
 for(const x of [2.1,2.3,2.8,3.5]){
  const h=1e-5;
  near(squared(x).grad,(squared(x+h).loss-squared(x-h).loss)/(2*h));
 }
});
