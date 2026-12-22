import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,cases,sample,simulate,encode,decode,play} from '../docs/step-model.js';
import {values} from '../docs/step-plot.js';

const near=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
test('四组响应 · 首峰、超调、初始力矩与加倍负载',()=>{
  for(const [id,peakMs,overshoot,effort] of [
    ['reset',181.38,16.303,8],['load',237.48,30.501,8],
    ['ratio',256.51,16.303,8],['both',181.38,16.303,16]
  ]){
    const c=cases[id],m=values(c.j,c.kd,c.kp);
    near(m.peak*1000,peakMs,.005);
    near(m.overshoot,overshoot,.001);
    near(sample(c,m.peak*1000).v,0);
    near(sample(c,0).tau,effort);
  }
  for(let ms=0;ms<=1000;ms++){
    const a=sample(cases.reset,ms),b=sample(cases.both,ms);
    near(a.q,b.q);near(a.v,b.v);near(2*a.tau,b.tau);
  }
});

test('实验链接 · 临界点与半阻尼比保留精度，非法值回退到默认值',()=>{
  for(const c of [...Object.values(cases),{j:.26,kp:40,kd:2*Math.sqrt(.26*40)}, {j:.26,kp:40,kd:6.45}]){
    const s={...initial,...c,sim:1,delay:25,lag:20,gap:30,drag:.3,limit:7,hz:1000,noise:7,plot:'tau',zoom:4,ms:891};
    assert.deepEqual(decode(encode(s)),s);
  }
  assert.deepEqual(decode('?sim=3&kd=Infinity&kp=0&j=NaN&delay=-1&hz=750&zoom=1.5&plot=raw&ms=3500'),initial);
});
test('采样 · 三种频率的延迟与首个保持区间可手算',()=>{
  for(const hz of [50,200,1000]){
    const c={...initial,hz,delay:26,limit:5},period=1000/hz;
    const {points,arrival}=simulate(c);
    assert.equal(arrival,{50:40,200:30,1000:26}[hz]);
    near(points[arrival-1].tau,0);
    near(points[arrival].raw,8);
    for(let i=0;i<period;i++){
      const p=points[arrival+i];
      near(p.tau,5);
      near(p.v,25*i/1000);
      near(p.q,.5*25*(i/1000)**2);
    }
    const y=points[arrival+period];
    near(y.raw,40*(.20-y.q)-2*y.v);
  }
  assert.equal(simulate({...initial,...cases.both}).clippedMs,25);
});
test('摩擦精确积分、反馈延迟、换向间隙、测角噪声',()=>{
  const c={...initial,delay:0,lag:20,drag:.4,hz:1000};
  const {points}=simulate(c);
  const x=points[20],a=c.drag/c.j;
  near(x.v,8/c.drag*(1-Math.exp(-a*.020)));
  near(x.q,8/c.drag*(.020-(1-Math.exp(-a*.020))/a));
  near(x.tau,8);
  near(points[21].tau,40*(.2-points[1].q)-2*points[1].v);
  near(play(0,.02,.01),.015);near(play(.015,.011,.01),.015);near(play(.015,.005,.01),.01);
  const noisy={...c,noise:5,gap:10},p=simulate(noisy).points;
  assert.deepEqual(p,simulate(noisy).points);
  assert.ok(p.some(y=>Math.abs(y.measured-y.shaft)>.004));
  assert.ok(p.every(y=>Math.abs(y.measured-y.shaft)<=.005000001&&Math.abs(y.q-y.shaft)<=.005000001));
});
test('离散实验 · 边界参数的数值与限幅',()=>{
  for(const hz of [50,200,1000])for(const lag of [0,60])for(const kd of [0,14])for(const drag of [0,2]){
    const c={...initial,j:.05,kp:120,hz,kd,lag,drag,limit:50,gap:30,noise:10};
    const {points,clippedMs}=simulate(c);
    assert.ok(points.every(p=>Object.values(p).every(Number.isFinite)&&Math.abs(p.tau)<=50));
    assert.ok(clippedMs>=0&&clippedMs<=1000);
  }
});
