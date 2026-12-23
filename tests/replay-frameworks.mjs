import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameworks, replayRoute, selectionURL} from '../docs/replay-frameworks.js';

const url=suffix=>new URL('https://example.org/replay.html'+suffix);

test('all comparison entries ask for a framework first, while the tracking lab is independent',()=>{
 for(const suffix of ['','?clip=L01','?compare=482900&clip=rise-left','#formats']){
  assert.deepEqual(replayRoute(url(suffix)),{kind:'picker',unknown:false});
 }
 assert.deepEqual(replayRoute(url('?framework=unsupported')),{kind:'picker',unknown:true});
 assert.equal(replayRoute(url('?mode=lab&framework=supermimic')).kind,'lab');
 assert.equal(new Set(frameworks.map(f=>f.id)).size,frameworks.length);
});

test('select and switch preserve each motion and the import help anchor',()=>{
 const sm=frameworks.find(f=>f.id==='supermimic');
 assert.equal(sm.clips.length,71);
 for(const {id} of sm.clips){
  const legacy=url('?clip='+id+'&compare=482900#formats');
  const chosen=selectionURL(legacy,sm);
  assert.equal(replayRoute(chosen).framework,sm);
  assert.ok(!chosen.searchParams.has('compare'));
  const picker=selectionURL(chosen);
  assert.equal(picker.href,url('?clip='+id+'#formats').href);
  assert.equal(replayRoute(picker).kind,'picker');
 }
 assert.equal(selectionURL(url('?clip=walk&mode=lab')).href,url('?clip=walk').href);
});
