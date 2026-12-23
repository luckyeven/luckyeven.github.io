import test from 'node:test';
import assert from 'node:assert/strict';
import {policySample,commandGate} from '../docs/asimov.js';

const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-12);
test('only the code gate admits the style bonus into this sample reward',()=>{
 const run=(vx,w)=>policySample(commandGate(vx,0,w).styleCode,.5,0,.75);
 const slow=run(.06,.06),back=run(-.2,0);
 close(slow.angle,.04);
 close(slow.style,.75);
 close(slow.bonus,0);
 close(back.bonus,.0675);
 close(slow.delta,-.039);
 close(back.delta,.0285);
 close(back.reward-slow.reward,back.delta-slow.delta);
});
test('isolated changes in the three teaching sliders',()=>{
 const a=policySample(true,-.5,-1,.5);
 close(a.angle,-.04);
 close(a.bonus,0);
 close(policySample(true,.5,1,.5).bonus,.09);
 close(policySample(true,-.5,-1,.9).delta,a.delta-.4);
});
