import test from 'node:test';
import assert from 'node:assert/strict';
import {q0,base,simulate,sensor,sole,presets,axis,csv,order23,response,inertia,drag} from '../docs/twin-math.js';
import {readLog,compare} from '../docs/diagnose-math.js';

function near(a,b,tol=1e-10){
  assert.ok(Math.abs(a-b)<tol,a+' != '+b);
}
const run=simulate();

test('策略与物理时钟、延迟队列、初始算例、单步积分',()=>{
  const {rows,R,D,c}=run;
  assert.equal(rows.length,801);assert.equal(D,5);assert.equal(R,4);
  const first=rows[0].decision;
  assert.equal(first.X.length,98);
  near(first.a[9],Math.tanh(.776));
  near(first.desired[9],.4+.25*Math.tanh(.776));
  near(rows[0].feet[0].normal,14.4);
  for(let k=0;k<rows.length-1;k++){
    const r=rows[k],next=rows[k+1];
    assert.equal(r.tick,k-k%4);assert.equal(r.decision,rows[r.tick].decision);
    assert.equal(r.target,k<D?q0:rows[k-D].decision.desired);
    const j=9,requested=c.kp*(r.target[j]-r.q[j])-c.kd*r.dq[j];
    near(r.tau[j],Math.max(-c.cap,Math.min(c.cap,requested)));
    near(next.dq[j],r.dq[j]+(r.tau[j]+r.contact[j]-drag*r.dq[j])/inertia/c.hz);
    near(next.q[j],r.q[j]+next.dq[j]/c.hz);
    if(k%R===0&&k>0){
      near(r.decision.X[11+j],r.q[j]-q0[j]);near(r.decision.X[11+29+j],r.dq[j]);
      near(r.decision.X[11+58+j],rows[k-R].decision.a[j]);
    }
  }
});

test('23 轴按腿腰臂重排，腕固定，逆向映射保留相同的左膝轨迹',()=>{
  const sim=simulate({dof:23});
  assert.equal(new Set(order23).size,23);assert.equal(order23[3],9);
  for(const r of sim.rows){
    assert.equal(r.decision.X.length,80);
    assert.deepEqual(r.q.slice(23),Array(6).fill(0));
    near(r.q[9],run.rows[r.k].q[9]);
  }
  assert.throws(()=>csv(sim,26));assert.equal(axis[order23[3]],'L_KNEE_P');
});

test('四角运动雅可比与有限差分一致，接触做功等价且摩擦耗散',()=>{
  const q=q0.map((x,i)=>x+.014*Math.sin(3*i));
  const dq=q.map((_,i)=>Math.sin(i+.65)),e=1e-6,mu=.4;
  let load=0;
  for(const side of [0,1]){
    const foot=sole(q,dq,side,mu);
    const [prev,after]=[-1,1].map(sign=>sole(q.map((v,j)=>v+sign*e*dq[j]),dq,side,mu).pads);
    let power=0;
    foot.pads.forEach(({v,F},j)=>{
      load+=F[2];
      assert.ok(F[2]>=0&&Math.hypot(F[0],F[1])<=mu*F[2]+1e-12);
      assert.ok(F[0]*v[0]+F[1]*v[1]<=1e-12);
      for(let a=0;a<3;a++){
        near(v[a],(after[j].p[a]-prev[j].p[a])/(2*e),1e-8);
        power+=F[a]*v[a];
      }
    });
    near(power,foot.indexes.reduce((s,j,t)=>s+dq[j]*foot.torque[t],0));
    assert.equal(sole(q,dq,side,mu,false).normal,0);
  }
  assert.ok(load>0);
});

test('惯导、延迟与力矩故障可以分别复现，两份日志可用验收课直接读取',()=>{
  const delayed=simulate({delay:60}),limit=simulate({cap:4}),fault=simulate({bias:12,vx:0});
  near(fault.rows[0].decision.X[3],Math.sin(Math.PI/15));
  assert.ok(fault.rows[0].decision.a[13]<0);
  for(const r of run.rows)near(Math.hypot(...sensor(r.q,r.dq,8).g),1);
  assert.equal(limit.rows[5].sat[9],1);near(limit.rows[5].tau[9],4);
  near(delayed.rows[5].q[9],run.rows[5].q[9]);
  assert.notEqual(delayed.rows[6].q[9],run.rows[6].q[9]);
  const [a,b]=[run,delayed].map(s=>readLog(csv(s,9)));
  assert.equal(a.axis,'L_KNEE_P');assert.equal(b.rows[0].delay,60);
  const diff=compare(a,b,{cmdTolerance:.01,threshold:.0001});
  assert.equal(diff.pairs.length,801);assert.equal(diff.first,6);
  assert.equal(diff.pairs.find(p=>Math.abs(p.a.value-p.b.value)>.0001).a.seq,6);
});

test('离散频响和独立正弦稳态积分一致，延迟只影响线性模型的相位',()=>{
  for(const f of [1,5,20,50]){
    const c=base,h=1/c.hz,w=2*Math.PI*f*h,D=c.delay*c.hz/1000;
    let v=0,q=0,re=0,im=0;
    for(let k=0;k<8*c.hz;k++){
      if(k>=6*c.hz){re+=q*Math.cos(k*w)/c.hz;im-=q*Math.sin(k*w)/c.hz;}
      v+=h*(c.kp*(Math.cos((k-D)*w)-q)-(c.kd+drag)*v)/inertia;q+=h*v;
    }
    const H=response(c,f);
    near(20*Math.log10(Math.hypot(re,im)),H.db,1e-7);
    near(Math.sin(Math.atan2(im,re)-H.phase*Math.PI/180),0,1e-7);
  }
  const a=response(base,5),b=response({...base,delay:60},5);
  near(a.db,b.db);near(b.phase-a.phase,-63);
  assert.throws(()=>response(base,100));
});

test('时钟和预设覆盖，极限参数有限，异常输入被拒绝',()=>{
  const cases=[...presets.map(p=>p[1]),{policy:25,hz:400,delay:5,ground:false},
    {policy:100,kp:200,kd:1,scale:.5,delay:60,cap:45,mu:1,bias:-15,vx:1.2,vy:.6,yaw:1.5}];
  for(const p of cases){
    const {R,D,c,rows}=simulate(p);
    near(R/c.hz,1/c.policy);near(D/c.hz,c.delay*.001);
    for(const r of rows){
      assert.ok(r.q.every(Number.isFinite)&&r.dq.every(Number.isFinite));
      assert.ok(r.tau.every(v=>Math.abs(v)<=c.cap));
    }
  }
  for(const bad of [{bias:NaN},{scale:Infinity},{delay:7},{dof:27},{hz:50},{policy:-2}])assert.throws(()=>simulate(bad));
});

test('并联踝试算区分曲柄有解与机械止挡，降低缩放能恢复这一帧',async()=>{
  const {pose}=await import('../docs/ankle-math.js');
  const c=presets.find(([n])=>n==='踝端越界')[1];
  const probe=r=>pose(r.target[13],r.target[17]);
  const run=simulate(c),first=run.rows.find(r=>!probe(r).valid);
  assert.equal(first.k,37);near(first.time,.185);
  assert.equal(probe(first).reachable,true);assert.equal(probe(first).stop,false);
  assert.equal(probe(simulate({...c,scale:.25}).rows[37]).valid,true);
});
