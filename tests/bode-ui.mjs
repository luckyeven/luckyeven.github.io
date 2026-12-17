// Node 22+. Exercise the actual course modules without rendering a browser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderResponse} from '../docs/response-course.js';
import {synthetic} from '../docs/response-math.js';
let width=330,now=0,seq=0;
const frames=new Map(),blobs=[];
Object.assign(globalThis,{
  performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq;},
  cancelAnimationFrame:id=>frames.delete(id),ResizeObserver:class{observe(){}}
});
URL.createObjectURL=blob=>{blobs.push(blob);return 'blob:offline';};
URL.revokeObjectURL=()=>{};
globalThis.setTimeout=fn=>fn();
class E{
  constructor(tag,text='',cls=''){
    this.tag=tag;this.text=text;this.className=cls;this.dataset={};this.style={setProperty(){}};
    this.children=[];this.attrs={};this.events={};this.classList={add(){},toggle(){}};
  }
  append(...kids){for(const k of kids){k.parentElement=this;this.children.push(k);}}
  replaceChildren(...kids){this.text='';this.children=[];this.append(...kids);}
  add(k){this.append(k);if(!this.value)this.value=k.value;}
  get clientWidth(){return width;}
  get firstChild(){return this.text?{nodeValue:this.text}:this.children[0];}
  set value(v){this.val=String(v);}
  get value(){return this.val??'';}
  get valueAsNumber(){return +this.value;}
  set textContent(v){this.text=String(v);this.children=[];}
  get textContent(){return this.text+this.children.map(k=>k.textContent).join(' ');}
  setAttribute(k,v){assert.doesNotMatch(String(v),/NaN|Infinity/);this.attrs[k]=String(v);}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  dispatch(k){
    const e={target:this};
    for(let p=this;p;p=p.parentElement)for(const fn of p.events[k]??[])fn(e);
    return this['on'+k]?.(e);
  }
  click(){if(!this.disabled)this.dispatch('click');}
  fill(v){this.value=v;this.dispatch('input');}
  createTHead(){return this;} createTBody(){return this;}
  insertRow(){const e=new E('tr');this.append(e);return e;}
  insertCell(){const e=new E('td');this.append(e);return e;}
  *all(){yield this;for(const c of this.children)yield* c.all();}
  pick(fn,name){const e=[...this.all()].find(fn);assert.ok(e,'Not found: '+name);return e;}
  field(label){return this.pick(e=>e.attrs['aria-label']===label,label);}
  button(name){return this.pick(e=>e.tag==='button'&&e.textContent===name,name);}
  press(name){this.button(name).click();}
  stat(name){return this.pick(e=>e.tag==='dt'&&e.textContent===name,name).parentElement.children[1].textContent;}
}
const el=(...a)=>new E(...a);
globalThis.document=Object.assign(new E('document'),{createElement:el,createElementNS:(_,tag)=>el(tag)});
globalThis.Option=class extends E{constructor(title,value){super('option',title);this.value=value;}};
function course(key){
  const parts={};
  const section=(id,title)=>{assert.ok(!parts[id]);return parts[id]=el('section',title);};
  renderResponse(key,{section,el,link:(title,href)=>Object.assign(el('a',title),{href}),meta:el('div')});
  return parts;
}
const store=JSON.parse(readFileSync(new URL('../docs/deployment-course.json',import.meta.url),'utf8'));
assert.ok(store.some(c=>c.id==='bode'));
const first=course('first-order');assert.ok(first.filter&&first.step);
const parts=course('bode');
const lab=parts['phase-turn'],s=parts.sweep;
assert.equal(lab.stat('相差'),'360°');
assert.equal(lab.stat('模型 · 50 Hz'),'-1158.69°');
assert.equal(lab.stat('最近邻 · 50 Hz'),'-798.69°');
lab.press('慢放两条路径');
for(const w of [248,320,375,520,768,960]){
  width=w;now+=900;
  const queue=[...frames.values()];frames.clear();queue.forEach(cb=>cb(now));
}
assert.equal(frames.size,0);
lab.press('补测 45 Hz');assert.equal(lab.stat('相差'),'0°');
lab.press('只测两端');
for(const d of [5,25,40,60]){
  lab.press(d+' ms');assert.equal(lab.stat('相差'),d===60?'360°':'0°');
  s.press(d+' ms 合成');assert.equal(s.stat('等效延迟'),d+' ms');
  parts.margins.press(d+' ms');assert.equal(parts.margins.stat('相位裕度'),(45-3.6*d)+'°');
}
assert.equal(s.stat('展开 / 主值'),'-1158.69° / -78.69°');
s.press('仅主值');assert.equal(s.stat('展开 / 主值'),'— / -78.69°');
s.press('导出结果 CSV');
assert.equal((await blobs.at(-1).text()).trim().split('\n').at(-1).split(',')[3],'');
s.press('上界 76 ms');assert.match(s.textContent,/多个圈数可行/);
s.press('加密到 5 Hz');assert.equal(s.stat('展开 / 主值'),'-1158.69° / -78.69°');
s.press('导出诊断 JSON');
const result=JSON.parse(await blobs.at(-1).text());
assert.equal(result.rows.at(-1).phaseStatus,'bounded');
assert.equal(result.delay.ms,null);
s.field('指令源更新率 / Hz').fill(50);
assert.ok(s.button('导出结果 CSV').disabled);s.press('重新分析');
assert.match(s.textContent,/不足每周期 10/);assert.ok(s.button('导出诊断 JSON').disabled);
s.field('合成记录采样率 / Hz').fill(200);s.press('重新生成');assert.match(s.textContent,/需要至少 500 Hz/);
s.field('合成最高频率 / Hz').fill(20);s.press('重新生成');assert.equal(s.stat('最高频点'),'20 Hz');
s.press('导出当前输入 CSV');assert.match(await blobs.at(-1).text(),/t_s,f_hz,command,measured/);
const file=s.pick(e=>e.type==='file','file input');
async function load(text){file.files=[{name:'example.csv',size:5000,text}];return file.onchange();}
await load(async()=>synthetic(60));assert.equal(s.stat('等效延迟'),'未指定模型');
assert.equal(s.stat('闭环跟踪带宽'),'未确认平台');assert.match(s.textContent,/更新率未知/);
s.field('已验证参考一阶截止频率 / Hz').fill(10);s.press('重新分析');assert.equal(s.stat('等效延迟'),'60 ms');
await load(async()=>'bad header');assert.ok(s.button('导出结果 CSV').disabled);
assert.equal(s.stat('分析'),'未通过');
let finish;const slow=load(()=>new Promise(resolve=>{finish=resolve;}));
s.press('恢复 1 kHz 合成');s.press('25 ms 合成');finish('bad');await slow;
assert.equal(s.stat('等效延迟'),'25 ms');
console.log('PASS: course and first-order render, phase playback, dense/sparse sweep, margins, sampling, CSV import & race, invalidation and three exports (DOM simulation).');
