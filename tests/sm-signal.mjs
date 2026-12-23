import {test} from 'node:test';
import assert from 'node:assert/strict';
import {signalTrace,signalFrame} from '../docs/sm-signal.js';
import {layerWalk,networks} from '../docs/sm-experiments.js';
import {weightPicture} from '../docs/sm-weight-labs.js';

test('all animation frames share one forward trace and a correct reverse derivative',()=>{
 for(const [c,net] of networks.entries()){
  const h=1e-5;
  for(let j=-10;j<=20;j++){
   const x=j*.05,{layers,z}=signalTrace(c,x);
   assert.equal(layers.length,net.widths.length);
   const numerical=(signalTrace(c,x+h).z-signalTrace(c,x-h).z)/(2*h);
   assert.ok(Math.abs(numerical-layers[0].dh[0])<1e-7);
   const reversed=signalTrace(c,x,-1).layers;
   for(let k=1;k<layers.length;k++){
    const layer=layers[k];
    assert.deepEqual(layer.dx,layers[k-1].dh);
    if(k>1)assert.deepEqual(layer.x,layers[k-1].out);
    layer.dx.forEach((v,l)=>assert.ok(Math.abs(v+reversed[k].dx[l])<1e-10));
   }
   for(const op of layerWalk(c)){
    const frame=signalFrame(c,op,x);
    assert.equal(frame.z,z);
    assert.ok(frame.phase&&frame.body&&frame.title);
    assert.doesNotMatch(frame.svg+frame.body,/NaN|undefined|Infinity/);
   }
  }
 }
});
test('the curves and meters move on the correct optimizer or prediction step',()=>{
 for(const x of [0,.6,1.2]){
  const first=weightPicture('ppo',x,1),actor=weightPicture('ppo',x,2),critic=weightPicture('ppo',x,3);
  assert.equal(first.mu,.2);
  assert.equal(actor.metrics[0].now,.6);
  assert.equal(actor.mu,critic.mu);
  assert.equal(Math.sign(actor.mu-.2),Math.sign(x-.6));
  assert.equal(Math.sign(critic.metrics[0].now-.6),Math.sign(x-.6));
 }
 for(const task of [0,.65,1]){
  const image=i=>weightPicture('amp',task,i);
  assert.deepEqual(image(1).metrics.map(m=>m.now),[.1,0,.2]);
  assert.ok(image(2).metrics[0].now>.1&&image(2).metrics[1].now<0);
  assert.equal(image(4).metrics[2].now,.2);
  assert.equal(Math.sign(image(5).metrics[2].now-.2),Math.sign(task-.65));
  assert.equal(image(0).caption.split(' · ')[0],image(5).caption.split(' · ')[0]);
 }
 for(const e of [-.02,0,.02]){
  const metrics=i=>weightPicture('wm',e,i).metrics;
  assert.equal(metrics(1)[0].now,0);
  assert.equal(metrics(2)[1].now,0);
  assert.equal(Math.sign(metrics(3)[1].now),Math.sign(-e)||0);
  assert.ok(Math.abs(metrics(3)[1].now-metrics(2)[0].now*.005625)<1e-10);
 }
});
