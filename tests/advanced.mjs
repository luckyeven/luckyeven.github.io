// Run node --test tests/advanced.mjs from the repository root.
import test from 'node:test';
import assert from 'node:assert/strict';
import {velocity,ukf,stride,timing,identify,training,imagine,advantages} from '../docs/advanced-math.js';

const close=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);

test('IMU bias integrates for four seconds and slip rejection preserves the covariance prediction',()=>{
  const options={bias:.08,noise:.04,slip:.3};
  const naive=velocity({...options,guard:0}),safe=velocity({...options,guard:1});
  close(naive.at(-1).imu,.32);
  assert.equal(safe.filter(r=>r.slide).length,35);
  close(safe[226].P,safe[225].P+.000004);
  assert.ok(naive[226].P<safe[226].P);
  assert.ok(Math.abs(naive[226].hat-naive[226].truth)>.1);
  assert.ok(Math.abs(safe[226].hat-safe[226].truth)<.05);
  for(const r of safe)assert.ok(r.P>0&&r.gain>=0&&r.gain<1);
});

test('UKF integrates a cubic mean and quartic cross-moment exactly under its Gaussian prior',()=>{
  for(const prior of [0,4,9])for(const sigma of [.2,2,4]){
    const v=ukf({prior,sigma,noise:2,trueTorque:9});
    close(v.mean,2*prior+.02*(prior**3+3*prior*sigma**2));
    close(v.C,2*sigma**2+.06*(prior**2*sigma**2+sigma**4));
    close(v.sd**2,sigma**2-v.gain**2*v.S);
    assert.ok(v.sd<=sigma&&v.sd>0);
  }
});

test('sagittal IK keeps each leg segment fixed, switch frames do not add cross-foot travel',()=>{
  const run=(scale,lock,length=.8)=>stride({length,scale,lock});
  close(run(1,0).at(-1).total,136);
  close(run(.8,0).at(-1).total,0);
  close(run(1,1).at(-1).total,0);
  const rows=run(1.45,0,.6);
  assert.ok(rows.some(x=>x.miss>0));
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  for(const row of rows)for(const {robot:b,target} of row.legs){
    close(distance(b.hip,b.knee),.43*.6);
    close(distance(b.foot,b.knee),.43*.6);
    close(distance(b.foot,target),b.miss);
  }
});
test('feedback freshness tracks delivery rather than nominal tick rate',()=>{
  const x=timing({can:.72,ec:.25,spike:.36,drop:1});
  close(x[14].can,1.9);close(x[14].ec,.9);
  close(x[33].can,1.9);close(x[33].ec,1.9);
  for(const row of x)assert.notEqual(row.A.latest,33);
  const load=timing({can:1.1,ec:.25,spike:0,drop:0});
  assert.equal(load[0].can,null);assert.ok(load.at(-1).can>=5);
});
test('separate torque calibration and regression recover noise-free parameters',()=>{
  const x=identify({kt:.17,friction:.4,noise:0,gap:35});
  const fit=x[0];
  close(fit.K,.17);close(fit.offset,.03);close(fit.rmse,0);
  [ .4,.12,.046 ].forEach((v,i)=>close(fit.coeff[i],v));
  for(const q of x)assert.ok(Math.abs(q.follower-q.theta)<=.01750001);
});
test('GAE bootstraps correctly, negative advantages reverse the active clip branch',()=>{
  const [a,b]=advantages([.25,.55],[.3,.2,0]);
  close(b,.35);close(a,.25+.99*.2-.3+.99*.95*.35);
  const x=training({shift:.32,std:.36,clipSize:.2,valueError:.25});
  close(x[0].kl,0);close(x[0].entropy,.5*Math.log(.5*Math.PI*Math.E));
  assert.equal(x[0].out,0);assert.ok(x[50].out>x[50].blocked);
  assert.ok(x[50].A[0]<0&&x[50].r[0]<.8);
});
test('BPTT agrees with direct differentiation and central differences, including increasing errors',()=>{
  close(imagine({horizon:2,k:1,a:1})[0].grad,-.3984375);
  for(const a of [.92,1.12])for(const horizon of [2,10,24])for(const k of [-.25,.45,2]){
    const f=u=>imagine({horizon,k:u,a});
    const rows=f(k),dx=1e-6;
    const fd=(f(k+dx)[0].loss-f(k-dx)[0].loss)/(2*dx);
    close(rows[0].grad,fd,1e-6*Math.max(1,Math.abs(fd)));
    close(rows[horizon].grad,0);
    if(a===.92)for(const row of rows)close(row.x,row.truth);
  }
});
