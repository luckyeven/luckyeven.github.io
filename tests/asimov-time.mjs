import test from 'node:test';
import assert from 'node:assert/strict';
import { timingFrame } from '../docs/asimov-time.js';

test('the measured onset and the delayed PD read have distinct endpoints', () => {
  const at = t => timingFrame(t, 13, 3);
  assert.equal(at(12).started, false);
  assert.equal(at(13).started, true);
  assert.equal(at(14).pd, '旧目标');
  assert.equal(at(15).pd, 'A');
  const b = at(20);
  assert.equal(b.policy, 'B');
  assert.equal(b.pd, 'A');
  assert.equal(b.due, 35);
  assert.equal(b.offset, 2);
  assert.equal(at(35).pd, 'B');
});

test('a physics step is 5 ms, each policy output lasts four steps, including under long lags', () => {
  for (let lag = 0; lag <= 12; lag++) {
    const queue = Array(lag).fill('旧目标');
    for (let tick = 0; tick <= 16; tick++) {
      queue.push('ABCDE'[Math.floor(tick / 4)]);
      const row = timingFrame(tick * 5, 13, lag);
      assert.equal(row.pd, queue.shift());
      assert.equal(row.lag, lag * 5);
      assert.equal(row.defaultStep, lag <= 5);
    }
  }
});

test('rounding a teaching example never silently clamps it to the training range', () => {
  for (let delay = 0; delay <= 60; delay++) {
    const row = timingFrame(20, delay, 0);
    assert.ok(Math.abs(row.nearest * 5 - delay) <= 2);
    assert.equal(row.covered, delay <= 25);
  }
  assert.equal(timingFrame(20, 35, 7).pd, '旧目标');
  assert.equal(timingFrame(20, 35, 7).due, 55);
  assert.equal(timingFrame(20, 0, 0).pd, 'B');
});
