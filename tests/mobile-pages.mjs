import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const source=name=>readFileSync(new URL('../docs/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
test('首页、阅读页的头像和站名分别链接到原主页和本站',()=>{
  for(const name of ['index.html','read.html']){
    const header=source(name).match(/<header\b[\s\S]*?<\/header>/)[0];
    assert.match(header,/<a class="avatar-glass" href="https:\/\/ca\.linkedin\.com\/in\/shfieng-song-487a47219\/zh-cn" target="_blank" rel="noopener noreferrer"[^>]*><img src="shifeng\.jpg"/);
    assert.match(header,/<a class="brand-title" href="\.\/">人形机器人笔记<\/a>/);
  }
});
test('页面引用对应版本的样式和脚本，课程不预取三维资源',()=>{
  for(const [name,expected] of Object.entries({
    'index.html':['notebook.min.css','surface.min.css','notebook.min.js'],
    'read.html':['notebook.min.css','surface.min.css','reading.min.js'],
    'engineering.html':['surface.min.css'],'xuandun.html':['surface.min.css']
  })){
    const html=source(name);
    for(const file of expected){
      const digest=createHash('sha256').update(source(file)).digest('hex').slice(0,10);
      assert.ok(html.includes('"'+file+'?v='+digest+'"'),name+' → '+file);
    }
  }
  for(const page of ['index.html','read.html']){
    assert.doesNotMatch(source(page),/<link[^>]+(?:b93-data\.js|vendor\/three\/)/);
  }
  assert.match(source('surface.min.css'),/-webkit-backdrop-filter:/);
});
