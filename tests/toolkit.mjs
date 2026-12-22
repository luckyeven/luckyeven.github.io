// node --test tests/toolkit.mjs  (Node.js 22.7+)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {jointLabel} from '../docs/b93-names.js';
import {frame,bus,samplePpo,ppoStats} from '../docs/toolkit-math.js';

const conf={mode:'brs',idBits:11,nominal:1000,data:5000,stuff:'min',txCount:6,rxCount:6,txBytes:8,rxBytes:8,hz:1000};
test('CAN 的经典帧与 ISO FD 线时，含三位间歇',()=>{
  const cc={...conf,mode:'cc'};
  assert.equal(frame(cc,8).bits,111);
  assert.equal(frame({...cc,idBits:29},8).bits,131);
  assert.equal(frame({...cc,stuff:'max'},8).bits,135);
  assert.equal(bus(cc).used,1332);
  assert.equal(frame(conf,0).bits,62);
  assert.equal(frame(conf,8).fastUs,96/5);
  assert.equal(frame(conf,8).slowUs,30);
  assert.equal(frame({...conf,mode:'fd'},8).us,126);
  assert.equal(frame({...conf,idBits:29},8).bits,145);
  assert.equal(frame(conf,64).bits,579);
  assert.equal(frame(conf,64).us,30+549/5);
  assert.equal(frame({...conf,stuff:'max'},64).bits,579+Math.floor(533/4));
});
test('DLC 取整、CRC 分界、仲裁速率与输入保护',()=>{
  assert.equal(frame(conf,9).wireBytes,12);
  assert.equal(frame(conf,9).dlc,9);
  assert.equal(frame(conf,16).crc,17);
  assert.equal(frame(conf,17).crc,21);
  assert.equal(frame(conf,17).wireBytes,20);
  assert.equal(frame(conf,49).dlc,15);
  assert.throws(()=>frame({...conf,mode:'cc'},9));
  assert.throws(()=>frame({...conf,data:500},9));
  for(const bad of [{txCount:-1},{rxCount:1.5},{hz:0},{nominal:NaN},{rxBytes:65}])assert.throws(()=>bus({...conf,...bad}));
  for(let bytes=0;bytes<=64;bytes++){
    const [a,b,c]=['min','typical','max'].map(stuff=>frame({...conf,stuff},bytes).us);
    assert.ok(a<=b&&b<=c);
  }
});

test('实验机 B93 的公开 URDF 含 31 个可按中文查找的转动关节',()=>{
  const xml=readFileSync(new URL('../docs/model/xuandun_b93.urdf',import.meta.url),'utf8');
  const names=Array.from(xml.matchAll(/<joint\b[^>]*\bname="([^"]+)"/g),m=>m[1]);
  assert.equal(names.length,31);
  assert.equal(new Set(names.map(jointLabel)).size,31);
  for(const name of names)assert.match(jointLabel(name),/^[左右腰颈].+(?:俯仰|偏航|横滚)$/);
  assert.equal(jointLabel('left_knee_pitch'),'左膝俯仰');
  assert.equal(jointLabel('custom_axis'),'custom_axis');
  assert.equal(xml.match(/<joint\b[^>]*\btype="revolute"/g).length,31);
  assert.equal(xml.match(/<link\b/g).length,32);
});
test('PPO 波形按记录定位首个 KL 异常与价值损失峰值',()=>{
  const s=ppoStats(samplePpo(),.015);
  assert.equal(s.first,46);assert.equal(s.count,7);assert.equal(s.peak.step,49);
  assert.equal(ppoStats(samplePpo(false),.015).count,0);
  for(const spike of [true,false]){
    const points=samplePpo(spike);
    assert.equal(points.length,75);
    assert.ok(points.every((p,i)=>p.step===i+1&&[p.kl,p.entropy,p.loss].every(Number.isFinite)));
  }
  assert.throws(()=>ppoStats(samplePpo(),0));
});
