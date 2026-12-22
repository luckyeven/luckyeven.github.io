// node --test tests/toolkit.mjs  (Node.js 22.7+)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {jointLabel} from '../docs/b93-names.js';
import {frame,bus,inspectModel,parseModel,inspectOnnx,sampleOnnx,policyCheck,samplePpo,readPpo,ppoStats} from '../docs/toolkit-math.js';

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

// Only the DOM surface used by inspectModel. The browser's DOMParser owns syntax checks.
const tag=(localName,attrs={},...children)=>({localName,children,getAttribute:k=>attrs[k]??null,
  getElementsByTagName:k=>children.flatMap(n=>[...(n.localName===k?[n]:[]),...n.getElementsByTagName(k)])});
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
test('URDF 读取关节参数，仅在所有连杆质量有效时汇总',()=>{
  const link=(name,value)=>tag('link',{name},tag('inertial',{},tag('mass',{value})));
  const knee=tag('joint',{name:'left_knee_pitch',type:'revolute'},
    tag('parent',{link:'L_HIP_Y_S'}),tag('child',{link:'L_SHANK'}),
    tag('axis',{xyz:'-0.104528463041 0.994521895392 0'}),
    tag('limit',{lower:'0',upper:'1.57079632679',velocity:'6.28318530718',effort:'60'}));
  const pair=value=>inspectModel(tag('robot',{name:'knee_test'},link('L_HIP_Y_S','1.2'),link('L_SHANK',value),knee));
  const r=pair('2.3'),j=r.joints[0];
  assert.equal(r.name,'knee_test');
  assert.equal(r.linkCount,2);
  assert.equal(r.mass,3.5);
  assert.deepEqual(r.warnings,[]);
  assert.deepEqual(j.notes,[]);
  assert.deepEqual([j.parent,j.child],['L_HIP_Y_S','L_SHANK']);
  assert.deepEqual(j.bounds,[0,1.57079632679]);
  assert.equal(j.velocity,6.28318530718);
  assert.equal(j.effort,60);
  for(const bad of [undefined,'-0.1','1e999','NaN'])assert.equal(pair(bad).mass,null);
});
test('URDF 排除 transmission，区别 continuous / revolute，检查轴、名称和区间',()=>{
  const joint=(type,name,xyz,lower,upper)=>tag('joint',{name,type},tag('parent',{link:'a'}),tag('child',{link:'b'}),
    tag('axis',{xyz}),tag('limit',{lower,upper,velocity:'8',effort:'10'}));
  const r=inspectModel(tag('robot',{},tag('link',{name:'a'}),tag('link',{name:'b'}),
    tag('transmission',{},tag('joint',{name:'a'})),joint('continuous','a','1 0 0'),
    joint('revolute','a','0 0 0','1','-1'),joint('revolute','b','0 1 0','-1','1')));
  assert.equal(r.joints.length,3);
  assert.equal(r.joints[0].notes.length,0);
  assert.equal(r.joints[1].notes.length,3);
  assert.deepEqual(r.joints[2].bounds,[-1,1]);
  assert.throws(()=>parseModel('<!DOCTYPE robot><robot/>'),/DTD/);
});
test('MJCF 仅计 worldbody 下关节，处理角度、关闭限位和自由关节',()=>{
  const r=inspectModel(tag('mujoco',{},tag('default',{},tag('joint')),tag('worldbody',{},tag('body',{},
    tag('freejoint',{name:'root'}),tag('joint',{name:'x',range:'-90 90'}),
    tag('joint',{type:'slide',name:'z',range:'0 1'}),
    tag('joint',{name:'r',range:'0 1',limited:'false'})))));
  assert.equal(r.joints.length,4);
  assert.equal(r.mass,null);
  assert.equal(r.linkCount,null);
  assert.equal(r.joints[1].velocity,null);
  assert.equal(r.warnings.length,1);
  assert.deepEqual(r.joints[1].bounds,[-Math.PI/2,Math.PI/2]);
  assert.deepEqual(r.joints[2].bounds,[0,1]);
  assert.match(r.joints[3].notes[0],/limited=false/);
});
test('ONNX 动态批次、类型与输入输出宽度',()=>{
  const m=inspectOnnx(sampleOnnx());
  assert.equal(m.ir,8);
  assert.deepEqual(m.opsets,[['ai.onnx',13]]);
  assert.deepEqual(m.inputs,[{name:'obs',dtype:'float32',shape:['batch',380],initialized:false}]);
  assert.deepEqual(m.outputs[0].shape,['batch',23]);
  assert.equal(policyCheck(m,380,23).length,0);
  assert.equal(policyCheck(m,768,29).length,2);
  m.inputs.push({name:'override',initialized:true});
  assert.equal(policyCheck(m,380,23).length,0);
  m.outputs[0].shape=['batch',null];assert.equal(policyCheck(m,380,23).length,1);
});
test('ONNX 拒绝越界、截断与非法字段',()=>{
  const b=sampleOnnx();
  for(const raw of [[],[0],[8,8,58,255,127],[8,...Array(12).fill(255)],b.slice(0,-1),b.slice(0,50)])
    assert.throws(()=>inspectOnnx(Uint8Array.from(raw)));
});
test('PPO 波形按记录定位首个 KL 异常与价值损失峰值',()=>{
  const s=ppoStats(readPpo(samplePpo()).points,.015);
  assert.equal(s.first,46);assert.equal(s.count,7);assert.equal(s.peak.step,49);
  assert.equal(ppoStats(readPpo(samplePpo(false)).points,.015).count,0);
  const {points,flip}=readPpo('\ufeff"step","train/entropy_loss",train/value_loss,train/approx_kl\r\n1,-2.5,1,0.01\r\n3,-1.5,.2,0.02');
  assert.ok(flip);assert.equal(points[0].entropy,2.5);
  assert.equal(ppoStats(points,.01).trends[1].delta,-1);
});
test('PPO 拒绝缺测、重复步数、同义列和非有限值',()=>{
  for(const bad of ['1,.1,3,0','2,1,,0','2,NaN,4,1','2,1,2,1e999','2,1,0'])
    assert.throws(()=>readPpo('step,kl,entropy,value_loss\n1,0,1,2\n'+bad));
  assert.throws(()=>readPpo('step,kl,entropy,value_loss,approx_kl\n1,0,1,2,3\n2,0,1,2,4'),/同义列/);
  assert.throws(()=>ppoStats(readPpo(samplePpo()).points,0));
});
