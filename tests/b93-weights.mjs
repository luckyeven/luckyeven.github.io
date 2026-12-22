// node --test tests/b93-weights.mjs
// Optional full release check: B93_V5_PT=/path/to/checkpoints/latest/latest.pt
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inspectLocalB93,sameMotionPolicy,diagnoseB93,readB93,B93_PT_LIMIT,B93_TASK,B93_FINGERPRINT} from '../docs/b93-weights.js';

function crc(bytes){
 let x=-1;
 for(const b of bytes){
  x^=b;
  for(let i=0;i<8;i++)x=(x>>>1)^((x&1)?0xedb88320:0);
 }
 return (~x)>>>0;
}

// Small ZIP_STORED writer so malformed records can be tested with valid CRCs.
// The test is self-contained. No checkpoint or PyTorch installation needed.
function archive(entries){
 const local=[],central=[];
 let offset=0;
 for(const [key,bytes] of entries){
  const name=Buffer.from('latest/'+key);
  const h=Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt32LE(crc(bytes),14);
  h.writeUInt32LE(bytes.length,18);h.writeUInt32LE(bytes.length,22);h.writeUInt16LE(name.length,26);
  const d=Buffer.alloc(46);
  d.writeUInt32LE(0x02014b50);h.copy(d,6,4,30);d.writeUInt32LE(offset,42);
  local.push(h,name,bytes);central.push(d,name);offset+=30+name.length+bytes.length;
 }
 const e=Buffer.alloc(22),dir=Buffer.concat(central);
 e.writeUInt32LE(0x06054b50);e.writeUInt16LE(entries.length,8);e.writeUInt16LE(entries.length,10);
 e.writeUInt32LE(dir.length,12);e.writeUInt32LE(offset,16);
 return Uint8Array.from(Buffer.concat([...local,dir,e])).buffer;
}
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
const str=s=>Buffer.concat([Buffer.from('X'),u32(s.length),Buffer.from(s)]);
const tuple=xs=>Buffer.concat([Buffer.from('('),...xs.map(n=>Buffer.concat([Buffer.from('J'),u32(n)])),Buffer.from('t')]);
const one=s=>Buffer.from(s,'latin1');
function fixture({fingerprint=B93_FINGERPRINT,task=B93_TASK,change=()=>{}}={}){
 const files=[['byteorder',one('little')],['version',one('3\n')]];
 const p=[one('\x80\x02}('),str('task_id'),str(task),str('fingerprint'),str(fingerprint),str('step'),one('K9'),str('actor'),one('}(')];
 let id=0;
 function tensor(name,shape){
  const data=Buffer.alloc(shape.reduce((a,b)=>a*b,shape.length?4:8));
  if(name.endsWith('._var')||name.endsWith('._std'))for(let k=0;k<data.length;k+=4)data.writeFloatLE(1,k);
  const rec={data,shape,type:shape.length?'Float':'Long'};
  change(name,rec);
  files.push(['data/'+id,data]);
  p.push(str(name),one('ctorch._utils\n_rebuild_tensor_v2\n(('),str('storage'),
    one('ctorch\n'+rec.type+'Storage\n'),str(String(id++)),str('cpu'),one('J'),u32(data.length/(rec.type==='Float'?4:8)),
    one('tQK\0'),tuple(rec.shape),tuple(shape.length===2?[shape[1],1]:shape.map(()=>1)),
    one('\x89ccollections\nOrderedDict\n)RtR'));
 }
 for(const [prefix,n] of [['obs_normalizer',103],['goal_normalizers.motion',710],['goal_normalizers.velocity',3]]){
  for(const s of ['_mean','_std','_var'])tensor(prefix+'.'+s,[1,n]);
  tensor(prefix+'.count',[]);
 }
 for(const [prefix,n,z] of [['encoders.motion',710,32],['encoders.velocity',3,32],['decoder',135,31]]){
  const dims=[n,512,256,128,z];
  for(const i of [0,1,2,3]){
   const out=dims[i+1];
   tensor(prefix+'.'+i*3+'.weight',[out,dims[i]]);
   tensor(prefix+'.'+i*3+'.bias',[out]);
   if(i<3)for(const s of ['weight','bias'])tensor(prefix+'.'+(i*3+1)+'.'+s,[out]);
  }
 }
 p.push(one('uu.'));
 return archive([['data.pkl',Buffer.concat(p)],...files]);
}

test('extract only the motion policy from typed tensor records',async()=>{
 const x=await readB93(fixture());
 assert.equal(x.sourceMatch,true);
 assert.equal(x.step,57);assert.equal(x.task,B93_TASK);assert.equal(x.fingerprint,B93_FINGERPRINT);
 assert.equal(Object.keys(x.weights).length,32);
 assert.ok(Object.values(x.weights).every(a=>a instanceof Float32Array));
 assert.equal(x.weights['decoder.0.weight'].length,512*135);
 assert.equal(x.weights['goal_normalizers.motion._std'][709],1);
 assert.equal(x.weights['obs_normalizer._std'].length,103);
 assert.equal(x.weights['encoders.velocity.0.weight'],undefined);
});

test('reject corrupt, compressed, duplicate, oversized or untrusted archives',async()=>{
 await assert.rejects(readB93(new ArrayBuffer(B93_PT_LIMIT+1)),/48 MiB/);
 await assert.rejects(readB93(new ArrayBuffer(12)),/PyTorch/);
 const p=[['data.pkl',one('xx')],['byteorder',one('little')],['version',one('3\n')]];
 const b=archive(p);
 await assert.rejects(readB93(b.slice(0,-5)));
 new Uint8Array(b)[45]^=1;
 await assert.rejects(readB93(b),/校验失败/);
 await assert.rejects(readB93(archive([...p,p[0]])),/重复/);
 await assert.rejects(readB93(archive([...p,['../fake',one('a')]])),/未知/);
 const compressed=archive(p);
 new DataView(compressed).setUint16(Buffer.from(compressed).indexOf('PK\x01\x02')+10,8,true);
 await assert.rejects(readB93(compressed),/压缩/);
});
test('unsupported pickle operations or types never instantiate objects',async()=>{
 const stream=s=>archive([['data.pkl',one('\x80\x02'+s)],['byteorder',one('little')],['version',one('3\n')]]);
 await assert.rejects(readB93(stream('cunknown\nforeign\n)R.')),/非标准对象/);
 await assert.rejects(readB93(stream('\x81.')),/不支持/);
 await assert.rejects(readB93(stream('('.repeat(70)+'.')));
 await assert.rejects(readB93(stream('h\x01.')));
});
test('allow foreign training data with the same task and architecture, without certifying file identity',async t=>{
 const net=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected HTTP')});
 const changed=fixture({fingerprint:'0'.repeat(64)}),a=await inspectLocalB93(changed),b=await inspectLocalB93(fixture());
 assert.equal(a.sourceMatch,false);
 assert.equal(b.sourceMatch,true);
 assert.equal(a.exact,false);assert.equal(b.exact,false);
 assert.notEqual(a.hash,b.hash);
 assert.equal(a.hash,createHash('sha256').update(Buffer.from(changed)).digest('hex'));
 assert.ok(sameMotionPolicy(a.weights,b.weights));
 b.weights['decoder.9.bias'][3]=.25;
 assert.equal(sameMotionPolicy(a.weights,b.weights),false);
 await assert.rejects(readB93(changed,{published:true}),/默认权重/);
 await assert.rejects(readB93(fixture(),{published:true}),/默认权重/);
 assert.equal(net.mock.callCount(),0);
});
test('reject mismatched task, malformed provenance, layer shape and corrupt tensors',async()=>{
 await assert.rejects(readB93(fixture({task:'G1'})),/任务不匹配/);
 await assert.rejects(readB93(fixture({fingerprint:'not-a-source-digest'})),/指纹/);
 await assert.rejects(readB93(fixture({fingerprint:'0'.repeat(64),change:(key,v)=>{if(key==='decoder.9.bias')v.shape=[30]}})),/维度/);
 const bad=(name,f)=>fixture({change:(key,v)=>{if(key===name)f(v)}});
 await assert.rejects(readB93(bad('decoder.9.bias',v=>v.shape=[30])),/维度/);
 await assert.rejects(readB93(bad('decoder.9.weight',v=>v.data.writeFloatLE(Infinity))),/无穷大/);
 await assert.rejects(readB93(bad('obs_normalizer._mean',v=>v.data.writeFloatLE(NaN))),/NaN/);
 await assert.rejects(readB93(bad('goal_normalizers.motion._std',v=>v.data.writeFloatLE(-1))),/标准差/);
 await assert.rejects(readB93(bad('obs_normalizer._var',v=>v.data.writeFloatLE(.25))),/标准差/);
});

if(process.env.B93_V5_PT)test('The course snapshot matches PyTorch CPU float32 tensors byte-for-byte',async()=>{
 const hash=buf=>createHash('sha256').update(buf).digest('hex');
 const file=readFileSync(process.env.B93_V5_PT);
 assert.equal(hash(file),'d800d2f4654cb050169152f69f6b0f8544775708bc663ef80ab1378c3d878586');
 const {weights,step,exact,sourceMatch}=await inspectLocalB93(Uint8Array.from(file).buffer);
 assert.equal(exact,false);assert.equal(sourceMatch,true);
 assert.equal(step,482900);
 const tensors=Object.fromEntries(Object.keys(weights).sort().map(k=>[k,hash(weights[k])]));
 assert.equal(hash(JSON.stringify(tensors)),'7b3f2cf1c8ff3875b4ee2c9935cbfb1aba2ed482379e57901ab6908f181cedf7');
});

if(process.env.B93_VERIFIED_PT)test('default recording matches the local checkpoint without uploading it',async t=>{
 const net=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected HTTP')});
 const file=readFileSync(process.env.B93_VERIFIED_PT);
 const model=await inspectLocalB93(Uint8Array.from(file).buffer);
 assert.ok(model.exact&&model.sourceMatch);
 assert.equal(model.step,492900);
 assert.equal(net.mock.callCount(),0);
});

if(process.env.B93_PROJECT_DIR)test('pair config.json with this training source before diagnosing a control or reference difference',async()=>{
 const raw=readFileSync(process.env.B93_PROJECT_DIR+'/checkpoints/latest/config.json','utf8');
 const m={task:B93_TASK,fingerprint:B93_FINGERPRINT,sourceMatch:true};
 assert.deepEqual(await diagnoseB93(raw,m),{issues:[],changes:[]});
 await assert.rejects(diagnoseB93(raw,{...m,fingerprint:'f'.repeat(64)}),/日志目录/);
 await assert.rejects(diagnoseB93(raw,{...m,task:'G1'}),/任务/);
 await assert.rejects(diagnoseB93('!',m),/无法解析/);
 await assert.rejects(diagnoseB93(' '.repeat(512*1024+1),m),/512/);
 // These fields are outside config.source. Check them separately.
 const swapped=raw.replace('"joints": [','"joints": ["extra",').replace('"history_length": 1,','"history_length": 2,').replace('"dt": 0.02','"dt": 0.01');
 const {issues}=await diagnoseB93(swapped,m);
 assert.ok(issues.some(i=>i.includes('关节顺序')));
 assert.ok(issues.some(i=>i.includes('观测')));
 assert.ok(issues.some(i=>i.includes('20 ms')));
 // SHA-256 of the changed config.source calculated by train_b93.fingerprint().
 const changed=raw.replace(/"L01": "[a-f0-9]{64}"/,'"L01": "'+'9'.repeat(64)+'"');
 const onlyData=await diagnoseB93(changed,{...m,sourceMatch:false,fingerprint:'30485823dab81fd38e8c5710766907d2296e1c809019f259eea16f461892a710'});
 assert.equal(onlyData.issues.length,0);assert.match(onlyData.changes.join(),/L01/);
 const gains=changed.replace('"stiffness": 25.58111523237732','"stiffness": 25.681115232377323');
 const changedPD=await diagnoseB93(gains,{...m,sourceMatch:false,fingerprint:'2aa720daf12b9775de7a18d6a403251bbf7d1ce53630bb8cdf363902e959dc2a'});
 assert.match(changedPD.issues.join(),/left_ankle_pitch/);
});
