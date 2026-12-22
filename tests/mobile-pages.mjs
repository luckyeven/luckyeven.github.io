import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const source=name=>readFileSync(new URL('../docs/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
test('九个独立页面共用作者头像和主页链接，返回站点的入口独立可用',()=>{
  const portrait=source('index.html').match(/<a class="avatar-glass"[^>]*><img[^>]*><\/a>/)[0];
  assert.match(portrait,/<a class="avatar-glass" href="https:\/\/ca\.linkedin\.com\/in\/shfieng-song-487a47219\/zh-cn" target="_blank" rel="noopener noreferrer"[^>]*><img src="shifeng\.jpg"/);
  for(const name of ['index.html','read.html','derive.html','compare.html','motions.html','replay.html','physics.html','engineering.html','xuandun.html']){
    const header=source(name).match(/<header\b[\s\S]*?<\/header>/)[0];
    assert.equal(header.split(portrait).length,2,name);
    assert.match(header,/<a [^>]*href="\.\/"[^>]*>人形机器人笔记<\/a>|<a class="back" href="\.\/" aria-label="回到人形机器人笔记首页"/);
    if(!['index.html','read.html','derive.html','compare.html'].includes(name))assert.match(source(name),/<title>实验机 B93/);
  }
});
test('页面引用对应版本的样式和脚本，课程不预取三维资源',()=>{
  for(const [name,expected] of Object.entries({
    'index.html':['notebook.min.css','surface.min.css','notebook.min.js'],
    'derive.html':['notebook.min.css','surface.min.css'],
    'compare.html':['notebook.min.css','surface.min.css'],
    'read.html':['notebook.min.css','surface.min.css','reading.min.js'],
    'engineering.html':['surface.min.css'],'xuandun.html':['surface.min.css']
  })){
    const html=source(name);
    for(const file of expected){
      const digest=createHash('sha256').update(source(file)).digest('hex').slice(0,10);
      assert.ok(html.includes('"'+file+'?v='+digest+'"'),name+' → '+file);
    }
  }
  for(const page of ['index.html','read.html','derive.html','compare.html']){
    assert.doesNotMatch(source(page),/<link[^>]+(?:b93-data\.js|vendor\/three\/)/);
  }
  assert.match(source('surface.min.css'),/-webkit-backdrop-filter:/);
});
