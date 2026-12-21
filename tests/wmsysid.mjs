import test from 'node:test';
import assert from 'node:assert/strict';
import {truth,evaluate,identify} from '../docs/wmsysid-lab.js';

const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);

test('WMsysID · 恒定力矩时恒速不含惯量信息',()=>{
  for(const j of [0,.2,.5,.85,1]){
    const z=[j,truth[1]], f=evaluate(z,0);
    assert.ok(f.v.every(x=>x===1));
    near(f.loss,0);
    near(f.curvature[0],0);
    near(f.full[0],.4/Math.sqrt(12));
  }
  const f=identify(0).frames.at(-1);
  assert.ok(f.rmse<1e-6&&Math.abs(f.J-.18)>.2);
  near(f.b,.6,1e-6);
});

test('WMsysID · 强激励的首拍、换向拍、参数域与辨识结果',()=>{
  const {frames,obs}=identify(1.5);
  assert.equal(obs.length,61);
  assert.equal(frames.length,201);
  near(obs[1],1+.02*1.5/.18);
  near(obs[11],obs[10]+.02*(-.9-.6*obs[10])/.18);
  near(frames[0].J,.3);near(frames[0].b,.8);
  const f=frames.at(-1);
  near(f.J,.18,1e-5);near(f.b,.6,1e-5);
  assert.ok(f.rmse<1e-5&&f.full[0]<.005);
  for(const a of [-.2,2.01,Infinity,NaN])assert.throws(()=>identify(a),RangeError);
});

test('WMsysID · 归一化参数上的多步损失梯度和 GN 矩阵与中心差分一致',()=>{
  for(const A of [0,.05,1.5,2]){
    const z=[.37,.65],f=evaluate(z,A),eps=1e-6;
    const columns=z.map((_,i)=>{
      const move=t=>evaluate(z.map((v,j)=>i===j?v+t:v),A);
      const p=move(eps),m=move(-eps);
      near(f.grad[i],(p.loss-m.loss)/(2*eps),1e-7);
      return p.v.map((v,k)=>(v-m.v[k])/(2*eps*.1));
    });
    for(const [k,[i,j]] of [[0,0],[0,1],[1,1]].entries()){
      const h=columns[i].reduce((sum,x,t)=>sum+x*columns[j][t],0);
      near(f.curvature[k],h,1e-4);
    }
  }
});

test('WMsysID · 全部滑块取值下的迭代与曲率有限、完整标准差不低于对角近似',()=>{
  for(let i=0;i<=40;i++){
    for(const f of identify(i/20).frames){
      assert.ok(f.z.every(x=>x>0&&x<1));
      assert.ok([f.loss,f.rmse,...f.v,...f.full,...f.diagonal].every(Number.isFinite));
      f.full.forEach((s,j)=>assert.ok(s+1e-12>=f.diagonal[j]));
    }
  }
});

test('WMsysID · 正文 Python 和网页在三个预设上给出相同结果',async()=>{
  const {readFileSync}=await import('node:fs');
  const {execFileSync}=await import('node:child_process');
  const [lesson]=JSON.parse(readFileSync(new URL('../docs/lessons/wmsysid.json',import.meta.url),'utf8'));
  const lines=execFileSync('python3',['-I','-c',lesson.code.sample],{encoding:'utf8'}).trim().split('\n').slice(1);
  const rows=lines.map(line=>line.trim().split(/\s+/).map(Number));
  assert.deepEqual(rows.map(row=>row[0]),[0,.05,1.5]);
  for(const [A,J,b,loss,rmse] of rows){
    const frame=identify(A).frames.at(-1);
    near(J,frame.J);near(b,frame.b);
    near(loss,frame.loss,1e-14);near(rmse,frame.rmse,1e-12);
  }
});
