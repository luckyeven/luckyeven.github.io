import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {XzReadableStream} from '../docs/vendor/mujoco/xz-decompress.js';

const read=name=>readFileSync(new URL('../docs/vendor/mujoco/'+name,import.meta.url));
const pieces=prefix=>Array.from({length:6},(_,i)=>read(prefix+'-4.2.0-'+i+'.bin'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

test('紧凑引擎解压后与原始 MuJoCo 4.2.0 字节一致，含解码器节省至少 24% 传输量',async()=>{
  const xz=pieces('lite'),gzip=Buffer.concat(pieces('core'));
  assert.ok(xz.every(p=>p.length===217052));
  const compressed=Buffer.concat(xz);
  assert.equal(digest(compressed),'bdd8f2fd83eb1e8daed4cc9cdf45bdbb4a44ad42bb45c3f514250dca3b1d4c51');
  assert.ok(compressed.length+read('xz-decompress.js').length<gzip.length*.76);
  const stream=new XzReadableStream(new Blob(xz).stream());
  const wasm=Buffer.from(await new Response(stream).arrayBuffer());
  assert.equal(digest(wasm),'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
  assert.deepEqual(wasm,gunzipSync(gzip));
  assert.ok(WebAssembly.validate(wasm));
});
