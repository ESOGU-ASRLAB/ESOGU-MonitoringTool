'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { toJointState, advanceJointState } = require('./jointState');

const timestamp = Date.parse('2026-11-28T09:00:00.000Z');
const pose = [1.23456, Math.PI / 2, -Math.PI, 0, 0, 0, 0];

test('preserves the source time, converts radians to degrees and keeps rails in metres', () => {
  for (const ts of [timestamp, new Date(timestamp), new Date(timestamp).toISOString()]) {
    assert.deepEqual(toJointState({ ts, ur10e: pose, kawasaki: [0, ...pose.slice(1)] }, timestamp), {
      timestamp, ur10e: [90, -180, 0, 0, 0, 0], ur10eRail: 1.2346,
      kawasaki: [90, -180, 0, 0, 0, 0], agvRail: 0,
    });
  }
});

test('retains a valid robot when its peer is invalid', () => {
  const malformed = pose.map((value, index) => index === 2 ? '0' : value);
  const state = toJointState({ ts: timestamp, ur10e: malformed, kawasaki: pose }, timestamp);
  assert.equal(state.ur10e, null);
  assert.equal(state.ur10eRail, null);
  assert.deepEqual(state.kawasaki, [90, -180, 0, 0, 0, 0]);
});

test('rejects bad source times, incomplete samples, nonfinite values and sparse arrays', () => {
  for (const ts of [undefined, '12', -1, Infinity, timestamp + 0.5, timestamp + 5001]) {
    assert.equal(toJointState({ ts, ur10e: pose }, timestamp), null);
  }
  const sparse = [...pose];
  delete sparse[6];
  for (const ur10e of [pose.slice(0, 6), [Infinity, ...pose.slice(1)], sparse]) {
    assert.equal(toJointState({ ts: timestamp, ur10e }, timestamp), null);
  }
});

test('keeps monotonic source time and fills a missing peer at the same timestamp', () => {
  const first = toJointState({ ts: timestamp, ur10e: pose }, timestamp);
  const peer = toJointState({ ts: timestamp, kawasaki: pose }, timestamp);
  const earlier = toJointState({ ts: timestamp - 1, kawasaki: pose }, timestamp);
  assert.equal(advanceJointState(null, first), first);
  assert.equal(advanceJointState(first, first), first);
  assert.equal(advanceJointState(first, earlier), first);
  assert.equal(advanceJointState(first, null), first);
  const merged = advanceJointState(first, peer);
  assert.deepEqual(merged.kawasaki, peer.kawasaki);
  assert.deepEqual(merged.ur10e, first.ur10e);
  assert.equal(advanceJointState(merged, peer), merged);
});
