import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';

const asset=p=>new URL('../docs/'+p,import.meta.url);
test('静态缓存只收录指定版本的公共模型和仿真资源，逐项核对内容',()=>{
  const source=readFileSync(asset('atlas-cache.js'),'utf8');
  const entries=JSON.parse(source.match(/const assets = (\{[^;]+\});/)[1]);
  assert.equal(Object.keys(entries).length,23);
  for(const [key,sha] of Object.entries(entries)){
    assert.match(key,/^(b93-data\.js\?v=7|vendor\/three\/core\.js|vendor\/mujoco\/(mujoco\.js|xz-decompress\.js|(?:lite|core)-4\.2\.0-[0-5]\.bin)|model\/preview-(?:0\.bin\?v=brace1|[1-6]\.bin))$/);
    const file=asset(key);
    const raw=readFileSync(file);
    const bytes=file.pathname.endsWith('.js')?raw.toString('utf8').replace(/\r\n/g,'\n'):raw;
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha,key);
  }
});
test('公开页面不加载旧留言组件和受限后台',()=>{
  for(const p of ['index.html','read.html','engineering.html','physics.html','xuandun.html']){
    const page=readFileSync(asset(p),'utf8');
    assert.doesNotMatch(page,/danmaku|chatgpt\.site/i);
    assert.match(page,/theme\.js\?v=guide2/);
  }
  for(const p of ['danmaku.js','danmaku.css'])assert.equal(existsSync(asset(p)),false);
});
