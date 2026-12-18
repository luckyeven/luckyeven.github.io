// Node 22+ and Python 3 with NumPy. Run: node --test tests/policy-math.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {
  names, q0, start, observe, frames, span, offset, locate, encode, forward, tick
} from '../docs/policy-math.js';

const oracle = fileURLToPath(new URL('../docs/examples/policy_trace.py', import.meta.url));
const groups = [['omega',3], ['gravity',3], ['command',3], ['pos',29], ['vel',29], ['last',29]];
const close = (x, y, eps = 1e-12) => assert.ok(Math.abs(x - y) <= eps, `${x} ≠ ${y}`);

for (const H of [3, 8]) {
  test(`${H} 帧 · 六项逐列编码、反查、最新左膝和历史命令`, () => {
    assert.equal(names[9], '左膝');
    // Tag each individual scalar with its expected input column.
    const rows = Array.from({length:H}, () => ({}));
    let i = 0;
    for (const [k, [key, n]] of groups.entries()) {
      assert.equal(span(k, H), i);
      for (const [t, row] of rows.entries()) {
        const lag = H - 1 - t;
        row[key] = Array.from({length:n}, (_, j) => {
          assert.equal(offset(k, H, j, lag), i);
          assert.deepEqual(locate(i, H), {k, j, lag});
          return i++;
        });
      }
    }
    assert.equal(i, 96 * H);
    assert.deepEqual(encode(rows), Array.from({length:i}, (_, k) => k));
    assert.deepEqual([3,4,5].map(k => offset(k, H, 9)),
      H === 8 ? [284,516,748] : [94,181,268]);
    assert.equal(offset(2,H,0), H === 8 ? 69 : 24);
    assert.equal(offset(2,H,0,1), offset(2,H,0)-3);
  });

  test(`${H} 帧 · 初始填充、预览不入队、逐拍移位和复位`, () => {
    const state = start(), first = tick(state, [], H);
    assert.equal(first.rows.length, H);
    for (const row of first.rows) assert.deepEqual(row, first.now);
    close(first.now.pos[9], 0.2);
    close(first.now.vel[9], -0.5);
    assert.ok(first.now.last.every(x => x === 0));
    const next = first.next;
    next.command[0] = 1.2;
    const past = [first.now];
    const preview = tick(next, past, H);
    next.command[0] = -0.2;
    const updated = tick(next, past, H);
    assert.equal(past.length, 1);
    assert.equal(preview.now.command[0], 1.2);
    assert.equal(updated.now.command[0], -0.2);
    for (let lag = 1; lag < H; lag++) assert.equal(updated.x[offset(2,H,0,lag)], 0.8);
    for (let t = 0; t < H+3; t++) {
      next.command[0] = t;
      const now = observe(next);
      const rows = frames(past, now, H);
      assert.equal(rows.length, H);
      if (t >= H-1) assert.deepEqual(rows.map(v => v.command[0]), Array.from({length:H}, (_, k) => t-H+1+k));
      past.push(now);
    }
    const reset = tick(start(), [], H);
    assert.deepEqual(reset.x, first.x);
    assert.deepEqual(reset.action, first.action);
  });

  test(`${H} 帧 · 12 拍逐层核对 Python / NumPy 的所有元素`, t => {
    const count = 12;
    const reference = JSON.parse(execFileSync(process.env.PYTHON || 'python3',
      [oracle, '--history', String(H), '--steps', String(count), '--json'],
      {encoding:'utf8', maxBuffer:8*1024*1024, env:{...process.env, OPENBLAS_NUM_THREADS:'1'}}));
    assert.equal(reference.length, count);
    const dims = {x:96*H, z:512, h1:512, h2:256, h3:128, raw:29,
                  action:29, target:29, tau:29, q_next:29, dq_next:29};
    const peak = {};
    let state = start(), past = [], comparisons = 0;
    for (const [time, expected] of reference.entries()) {
      const actual = tick(state, past, H);
      for (const [key, n] of Object.entries(dims)) {
        assert.equal(actual[key].length, n);
        assert.equal(expected[key].length, n);
        for (let i = 0; i < n; i++) {
          const error = Math.abs(actual[key][i] - expected[key][i]);
          assert.ok(error < 1e-11, `H=${H} t=${time} ${key}[${i}] |Δ|=${error}`);
          peak[key] = Math.max(peak[key] ?? 0, error);
          comparisons++;
        }
      }
      past = [...past, actual.now].slice(-(H-1));
      state = actual.next;
    }
    const report = Object.entries(peak).map(([k,v]) => k+'='+v.toExponential(3));
    t.diagnostic(`${comparisons} scalars, max |Δ| per vector: ${report.join(' ')}`);
  });
}

test('机体系中的角速度、重力投影、命令各占独立的列', () => {
  const s = start();
  const a = tick(s);
  close(Math.hypot(...a.now.gravity), 1);
  close(a.now.gravity[0], Math.sin(Math.PI/18));
  close(a.now.gravity[2], -Math.cos(Math.PI/18));
  assert.equal(a.x[23], 0.12);
  assert.equal(a.x[71], 0.3);
  s.command = [0, 0, -0.6];
  s.roll = Math.PI/2;
  s.pitch = 0;
  const b = tick(s, [a.now]);
  close(b.now.gravity[1], -1);
  assert.equal(b.x[23], 0.12);
  assert.equal(b.x[71], -0.6);
  assert.equal(b.x[68], 0.3);
  assert.notDeepEqual(b.raw, a.raw);
});

test('动作先限幅后反馈，保持目标而每 5 ms 重新算 PD', () => {
  const s = start();
  s.q[9] = -1.4;
  s.q[10] = 1.8;
  const a = tick(s), b = tick(a.next, [a.now]);
  assert.ok(a.raw[9] > 1);
  assert.equal(a.action[9], 1);
  assert.equal(a.target[9], q0[9] + 0.25);
  assert.equal(b.x[748], 1);
  assert.equal(b.x[748-29], 0);
  assert.deepEqual(b.now.last, a.action);
  assert.equal(a.steps.length, 4);
  assert.equal(a.tau[9], 20);
  assert.equal(a.tau[10], -20);
  for (const [k, step] of a.steps.entries()) {
    for (let j = 0; j < names.length; j++) {
      close(step.q[j], k ? a.steps[k-1].afterQ[j] : s.q[j]);
      close(step.dq[j], k ? a.steps[k-1].afterDq[j] : s.dq[j]);
      close(step.demand[j], 80*(a.target[j]-step.q[j]) - 3*step.dq[j]);
      close(step.tau[j], Math.max(-20,Math.min(20,step.demand[j])));
      close(step.afterDq[j], step.dq[j] + 0.005*step.tau[j]/0.25);
      close(step.afterQ[j], step.q[j] + 0.005*step.afterDq[j]);
    }
  }
  close(b.x[284], a.steps[3].afterQ[9]-q0[9]);
  close(b.x[516], a.steps[3].afterDq[9]);
});

test('六种错误编码保留长度但改变值和动作，不能污染原始帧', () => {
  const a = tick(start()), b = tick(a.next, [a.now]);
  assert.deepEqual(encode(a.rows,'reverse'), a.x);
  const expected = {
    frame:[3, a.now.gravity[0]], reverse:[284, a.now.pos[9]],
    swap:[284, b.now.pos[10]], absolute:[284, a.q_next[9]],
    deg:[284, b.now.pos[9]*180/Math.PI], rate:[23, a.now.command[2]]
  };
  for (const [fault,[i,value]] of Object.entries(expected)) {
    const bad = encode(b.rows, fault);
    assert.equal(bad.length, b.x.length);
    close(bad[i], value);
    assert.notEqual(bad[i], b.x[i]);
    assert.notDeepEqual(forward(bad).raw, b.raw);
    assert.deepEqual(encode(b.rows), b.x);
  }
});

test('拒绝不支持的历史长度、越界列、缺失关节和非有限数值', () => {
  for (const i of [-1, 0.1, 768]) assert.throws(() => locate(i,8), RangeError);
  for (const args of [[1,8,3], [2,8,1,8], [3,8,29], [0,8,0,-1], [6,8,0]]) {
    assert.throws(() => offset(...args), RangeError);
  }
  assert.throws(() => forward(Array(380).fill(0)), RangeError);
  assert.throws(() => forward(Array(768).fill(NaN)), TypeError);
  assert.throws(() => observe({...start(), dq:[1,2]}), TypeError);
  assert.throws(() => observe({...start(), roll:Infinity}), TypeError);
});
