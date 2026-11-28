import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { latestJointStates, readFeedTraces, readRobotFeed, subscribeJointStates, useTelemetryStream } from './telemetryStream';

test('classifies transport and physical data independently and retains only valid new poses', () => {
  const previousAct = global.IS_REACT_ACT_ENVIRONMENT;
  const previousEventSource = window.EventSource;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-28T09:00:00Z'));
  const start = Date.now();
  const ur10e = [15, 2, 3, 4, 5, 6];
  const kawasaki = [31, 32, 33, 34, 35, 36];
  let stream;
  window.EventSource = class extends EventTarget {
    constructor() { super(); stream = this; this.close = jest.fn(); }
  };
  const node = document.createElement('div');
  const root = createRoot(node);
  const observer = jest.fn();
  const unsubscribe = subscribeJointStates(observer);
  const event = (type) => act(() => stream.dispatchEvent(new Event(type)));
  const send = (value) => act(() => stream.dispatchEvent(new MessageEvent('joint_states', { data: JSON.stringify(value) })));
  const expectBadge = (status) => expect(node.textContent).toBe(status);

  function Indicator() {
    return <output>{useTelemetryStream(250)}</output>;
  }

  try {
    act(() => root.render(<Indicator />));
    expectBadge('connecting');
    event('open');
    expectBadge('unavailable');
    send({ timestamp: start - 20000, ur10e, ur10eRail: 1.2 });
    expectBadge('stale');
    expect(readRobotFeed('kawasaki').status).toBe('unavailable');
    send({ timestamp: start, ur10e, ur10eRail: '1.4', kawasaki: [0, 0, 0, 0, 0, null] });
    expectBadge('live');
    expect(readRobotFeed('ur10e')).toMatchObject({ status: 'live', rail: null, ageMs: 0 });
    expect(readFeedTraces('ur10e')[0]).toEqual([15]);
    expect(readFeedTraces('kawasaki')).toBeUndefined();
    send({ timestamp: start, ur10e: kawasaki, kawasaki, agvRail: 0 });
    send({ timestamp: start - 1, ur10e: kawasaki });
    send({ timestamp: start + 6000, ur10e: kawasaki });
    expect(observer).toHaveBeenCalledTimes(3);
    expect(latestJointStates()).toMatchObject({ timestamp: start, ur10e, kawasaki, agvRail: 0 });
    expect(readRobotFeed('kawasaki')).toMatchObject({ status: 'live', rail: 0 });
    act(() => jest.advanceTimersByTime(250));
    send({ timestamp: Date.now(), ur10e: [16, ...ur10e.slice(1)], ur10eRail: 1.25 });
    expect(readRobotFeed('ur10e')).toMatchObject({ cadenceMs: 250, rail: 1.25 });
    expect(readFeedTraces('ur10e')[0]).toEqual([15, 16]);
    act(() => jest.advanceTimersByTime(11000));
    expectBadge('stale');
    event('error');
    event('open');
    expectBadge('stale');
    expect(readRobotFeed('ur10e')).toMatchObject({ joints: [16, ...ur10e.slice(1)], status: 'stale' });
    send({ timestamp: Date.now(), kawasaki });
    expectBadge('live');
    expect(readRobotFeed('ur10e').status).toBe('stale');
  } finally {
    unsubscribe();
    act(() => root.unmount());
    jest.useRealTimers();
    window.EventSource = previousEventSource;
    global.IS_REACT_ACT_ENVIRONMENT = previousAct;
  }
  expect(stream.close).toHaveBeenCalledTimes(1);
});
