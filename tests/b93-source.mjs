// node --test tests/b93-source.mjs
// Set B93_V5_DIR=/path/to/data/b93_all_v5 and B93_V5_PT=/path/to/latest.pt
// to also compare every original motion and the full author checkpoint.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {getSequence,getAuthor} from '../docs/motions/policy-source.js';
import {clips,release} from '../docs/motions/policy-index.js?v=1';
import {B93_TASK,B93_FINGERPRINT} from '../docs/b93-weights.js';

const {B93_V5_DIR:dir,B93_V5_PT:pt}=process.env;
const spin=clips.find(c=>c.id==='show-spin');
const raw='https://raw.githubusercontent.com/luckyeven/supermimic/'+release.revision+'/';
const cdn='https://cdn.jsdelivr.net/gh/luckyeven/supermimic@'+release.revision+'/';

test('an invalid clip or a mismatched local file never contacts a server',async t=>{
  const http=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected HTTP')});
  await assert.rejects(getSequence('../latest'),/未找到/);
  await assert.rejects(getSequence(spin,undefined,new Blob(['bad'])),/SHA-256/);
  await assert.rejects(getSequence(spin,undefined,new Uint8Array(1024*1024+1)),/过大|大小/);
  await assert.rejects(getAuthor(undefined,new Uint8Array([80,75]).buffer),/SHA-256/);
  assert.equal(http.mock.callCount(),0);
});

test('published hashes override caller metadata and protect both download paths',async t=>{
  const data='wrong',hash=createHash('sha256').update(data).digest('hex');
  const urls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    urls.push(url);
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.body,undefined);
    return new Response(data);
  });
  await assert.rejects(getSequence({...spin,npz:hash}),/SHA-256/);
  await assert.rejects(getAuthor(),/SHA-256/);
  assert.deepEqual(urls,['data/b93_all_v5/show-spin.npz','checkpoints/latest/latest.pt']
    .flatMap(path=>[raw+path,cdn+path]));
});

test('abort never triggers a retry',async t=>{
  const ctl=new AbortController();
  const http=t.mock.method(globalThis,'fetch',async (_,options)=>{
    ctl.abort();
    options.signal.throwIfAborted();
    return new Response('unexpected');
  });
  await assert.rejects(getSequence(spin,ctl.signal),{name:'AbortError'});
  await assert.rejects(getAuthor(ctl.signal),{name:'AbortError'});
  assert.equal(http.mock.callCount(),1);
});

test('all six fields match NumPy values in frame order, including Fortran-layout quaternions',
  {skip:!dir},async t=>{
    const http=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected HTTP')});
    const digest=createHash('sha256');
    assert.equal(clips.length,64);
    for(const id of clips.map(c=>c.id).sort()){
      const data=readFileSync(join(dir,id+'.npz'));
      const seq=await getSequence(id,undefined,data);
      assert.equal(seq.fps,50);
      assert.deepEqual(seq.joint_names,release.joints);
      const count=clips.find(c=>c.id===id).count;
      for(const [key,width] of Object.entries({
        root_pos_w:3,root_quat_w:4,root_lin_vel_w:3,root_ang_vel_w:3,joint_pos:31,joint_vel:31
      })){
        assert.equal(seq[key].length,count);
        for(const row of seq[key]){
          assert.equal(row.length,width);
          assert.ok(row instanceof Float32Array);
          digest.update(row);
        }
      }
    }
    // Python SHA-256 over np.ascontiguousarray(archive[key]).tobytes()
    // in the field order above, sorted by clip ID, at d7666ed.
    assert.equal(digest.digest('hex'),'77f13c8c2a83c52a4ffd7a5b3d48caaff666bb005657a962d857220a63d0ae7a');
    assert.equal(http.mock.callCount(),0);
  });

test('a corrupt response falls back to the same pinned clip on jsDelivr',{skip:!dir},async t=>{
  const data=readFileSync(join(dir,spin.id+'.npz'));
  const http=t.mock.method(globalThis,'fetch',async url=>new Response(url.startsWith(raw)?'bad':data));
  const seq=await getSequence(spin);
  assert.equal(http.mock.callCount(),2);
  assert.deepEqual(seq,await getSequence(spin,undefined,new Blob([data])));
  data[128]^=1;
  await assert.rejects(getSequence(spin,undefined,data),/SHA-256/);
  assert.equal(http.mock.callCount(),2);
});

test('all three rise references load from the site before either external source',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const parsed=new URL(url,import.meta.url);
    requests.push(parsed.pathname);
    assert.equal(options.credentials,'omit');
    return new Response(readFileSync(parsed));
  });
  for(const id of ['rise-front','rise-left','rise-right']){
    const url=new URL('../docs/motions/v5/'+id+'.npz',import.meta.url);
    const bytes=readFileSync(url);
    const c=clips.find(c=>c.id===id);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),c.npz);
    assert.deepEqual(await getSequence(c),await getSequence(c,undefined,bytes));
    assert.equal(requests.at(-1),url.pathname);
  }
  assert.equal(requests.length,3);
});

test('a stale rise mirror cannot override a pinned V5 reference',async t=>{
  const path='data/b93_all_v5/rise-front.npz';
  const local=new URL('../docs/motions/v5/rise-front.npz',import.meta.url);
  const bytes=readFileSync(local),urls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    urls.push(String(url));
    return new Response(String(url)===cdn+path?bytes:'wrong');
  });
  const seq=await getSequence('rise-front');
  assert.equal(urls[0].split('?')[0],local.href);
  assert.deepEqual(urls.slice(1),[raw+path,cdn+path]);
  assert.deepEqual(seq,await getSequence('rise-front',undefined,bytes));
});

test('the release checkpoint loads via HTTP fallback and as an offline Blob',{skip:!pt},async t=>{
  const bytes=readFileSync(pt);
  const http=t.mock.method(globalThis,'fetch',async url=>url.startsWith(raw)?
    new Response(null,{status:503}):new Response(bytes));
  const author=await getAuthor();
  assert.equal(author.step,release.step);
  assert.equal(author.task,B93_TASK);
  assert.equal(author.fingerprint,B93_FINGERPRINT);
  assert.equal(Object.keys(author.weights).length,32);
  assert.deepEqual(await getAuthor(undefined,new Blob([bytes])),author);
  assert.equal(http.mock.callCount(),2);
});
