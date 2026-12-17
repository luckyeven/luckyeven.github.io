// node --test tests/optimizer-math.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source = readFileSync(new URL('../docs/optimizer-math.js', import.meta.url));
const {trace, nsPath, singular2, polar2} = await import('data:text/javascript;base64,'+source.toString('base64'));

function near(a, b, tol=2e-12) {
  if (Array.isArray(b)) {
    assert.equal(a.length, b.length);
    b.forEach((v,i) => near(a[i], v, tol));
  } else assert.ok(Math.abs(a-b) <= tol, 'got '+a+', expected '+b);
}
const T = x => x[0].map((_,j) => x.map(row => row[j]));
const times = (x,k) => x.map(row => row.map(v => v*k));
const G = [[3,1],[0,1]], Z = [[0,0],[0,0]];
const grads = [[[-2,1]],[[1,-1]]];

test('SGD 与累积动量的第二步分开，参数和历史快照互不干扰', () => {
  const cfg = {initial:[[1,2]],lr:.1,momentum:.9};
  const before = JSON.stringify([cfg,grads]);
  const s = trace(grads, {...cfg,method:'sgd'});
  const m = trace(grads, {...cfg,method:'momentum'});
  near(s[0].w, [[1.2,1.9]]);
  near(s[1].w, [[1.1,2]]);
  near(m[0].w, s[0].w);
  near(m[1].dir, [[-.8,-.1]]);
  near(m[1].w, [[1.28,1.91]]);
  assert.equal(JSON.stringify([cfg,grads]), before);
});

test('Adam 逐项校正两个原始矩，梯度反号后动量仍有记忆', () => {
  const [a,b] = trace(grads);
  near(a.m, [[-.2,.1]]); near(a.v, [[.004,.001]]);
  near(a.mHat, [[-2,1]]); near(a.vHat, [[4,1]]);
  near(a.delta, [[.02/(2+1e-8),-.01/(1+1e-8)]]);
  near(b.m, [[-.08,-.01]]); near(b.v, [[.004996,.001999]]);
  near(b.mHat, [[-.08/.19,-.01/.19]]);
  near(b.vHat, [[.004996/.001999,1]]);
  assert.ok(b.delta[0][0]>0);
  near(trace([[[1e-8]]])[0].dir, [[.5]]);
});

test('零数据梯度下，Adam 的 L2 和 AdamW 的解耦衰减可分辨', () => {
  const cfg = {initial:[[2]],lr:.01,decay:.1};
  const [a] = trace([[[0]]], cfg);
  const [w] = trace([[[0]]], {...cfg,method:'adamw'});
  near(a.mHat, [[.2]]); near(a.vHat, [[.04]]);
  near(a.delta, [[-.01*.2/(.2+1e-8)]]);
  near(w.dir, [[0]]); near(w.w, [[1.998]]);
  near(trace(grads, {method:'adamw'})[1].w, trace(grads)[1].w);
});

test('紧 SVD 极因子处理反射、秩一、零矩阵和大幅值', () => {
  const ref = times([[4,1],[-1,4]], 1/Math.sqrt(17));
  near(polar2(G), ref);
  near(polar2(times(G,1e230)), ref);
  near(polar2(times(G,1e-230)), ref);
  near(polar2([[0,2],[3,0]]), [[0,1],[1,0]]);
  near(singular2([[0,2],[3,0]]), [3,2]);
  const rankOne = [[1,2],[2,4]];
  near(polar2(rankOne), times(rankOne,.2));
  near(singular2(rankOne), [5,0]);
  near(singular2(polar2(rankOne)), [1,0]);
  near(polar2(Z), Z);
});

test('Newton–Schulz 在归一化之后迭代，五次近似保留非单位奇异值', () => {
  const path = nsPath(G);
  assert.equal(path.length, 6);
  near(path[0], times(G, 1/Math.sqrt(11)));
  near(singular2(path[5]), [.9039184554635928,.7496316713517046]);
  near(nsPath([[1e-10]],0), [[[.001]]]);
  for (const x of nsPath(Z)) near(x, Z);
  const rect = [[1,2,3],[-2,1,0]];
  near(nsPath(T(rect)), nsPath(rect).map(T));
});

test('Muon 的矩形缩放、基础学习率衰减和 Nesterov 顺序', () => {
  const cfg = {method:'muon',lr:.02,initial:[[1],[2]],decay:.25,momentum:.9};
  const [a,b] = trace([[[1],[2]],[[0],[3]]],cfg);
  near(a.buffer, [[1],[2]]); near(a.pre, [[1.9],[3.8]]);
  near(b.buffer, [[.9],[4.8]]); near(b.pre, [[.81],[7.32]]);
  near(a.factor, Math.sqrt(2));
  near(a.dir, nsPath(a.pre)[5]);
  near(a.delta, a.dir.map(([d],i) => [-.02*Math.sqrt(2)*d-.005*(i+1)]));
  const [c] = trace([[[1],[2]]], {...cfg,nesterov:false,scale:'match_rms_adamw'});
  near(c.pre, c.buffer); near(c.factor, .2*Math.sqrt(2));
  near(trace([[[0],[0]]], cfg)[0].w, [[.995],[1.99]]);
});

test('拒绝非法矩阵、错位输入和无效超参数', () => {
  for (const bad of [[],[1,2],[[1],[2,3]],[[NaN]],[[Infinity]]]) assert.throws(() => nsPath(bad));
  assert.throws(() => polar2([[1]]));
  assert.throws(() => trace([G,[[1]]]));
  for (const cfg of [{initial:[[0]]},{beta1:1},{beta2:-.1},{lr:NaN},{eps:0},
                     {method:'muon',steps:-1},{method:'muon',scale:'bad'},{method:'unknown'}])
    assert.throws(() => trace([G],cfg));
});
