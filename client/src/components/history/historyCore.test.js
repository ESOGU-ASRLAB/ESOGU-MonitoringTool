import { Group, Vector3 } from 'three';
import { normalizeSample, SCHEMA_VERSION } from '../telemetrySchema';
import { createHistoryPresentation, monitoringPose } from '../historyPresentation';
import { createFixtureHistory, createMemoryHistory, orderedSamples } from './historyAdapter';
import { createReplayController, dataIntervals, PLAYBACK_SPEEDS } from './replay';
import { createRecorder, eventLabel, MAX_EVENTS } from './recorder';
import { analyze, chartPoints, timeAtFraction } from './analytics';
import { exportRecording, importRecording, MAX_FILE_BYTES } from './recordingFile';
import { createTcpProjector, trajectoryData } from './tcpModel';
import { demonstration } from './demoRecording';

const start = Date.UTC(2026, 0, 1);
const fixture = (ms, fields) => ({
  schemaVersion: SCHEMA_VERSION, sourceId: 'test-fixture', classification: 'test-fixture',
  robotId: 'ur10e', sourceTimestamp: start + ms, joints: [1, 2, 3, 4, 5, 6], ...fields,
});
const normalized = (ms, fields) => normalizeSample(fixture(ms, fields));
const local = (ms) => normalized(ms, { sourceId: 'mongo-sse', classification: 'live-source', receivedAt: start + ms + 30 });
const fakeFile = (text, size = text.length) => ({ size, text: async () => text });
const encoding = (samples, fields) => JSON.stringify({ format: 'matisse-recording', schemaVersion: 1, samples, ...fields });

test.each([
  { schemaVersion: 2 }, { sourceId: '__proto__' }, { classification: 'live-source' }, { robotId: 'unknown' },
  { sourceTimestamp: 0 }, { sourceTimestamp: 8640000000000001 }, { sourceTimestamp: '2026-01-01' },
  { receivedAt: start - 5001 }, { joints: [1, 2, 3] }, { joints: [1, 2, 3, 4, undefined, 6] },
  { joints: [1, 2, 3, 4, Infinity, 6] }, { rail: '0' }, { sequence: -1 },
])('rejects invalid normalized input %p', (fields) => {
  expect(normalized(0, fields)).toBeNull();
});

test('keeps absent values absent, preserves zero, and annotates the source clock', () => {
  const missing = normalized(0);
  expect(missing).not.toHaveProperty('rail');
  expect(missing).not.toHaveProperty('receivedAt');
  expect(missing).not.toHaveProperty('sequence');
  expect(missing.quality).toBe('source-time-only');
  expect(normalized(0, { rail: 0, sequence: 0, receivedAt: start - 50 })).toMatchObject({ rail: 0, sequence: 0, quality: 'clock-skew' });
  expect(normalized(0, { receivedAt: start + 10000 }).quality).toBe('stale-at-reception');
});

test('orders and deduplicates independent robots at each source time', () => {
  const a = normalized(0);
  const b = normalized(200);
  const other = normalized(0, { robotId: 'kawasaki' });
  expect(orderedSamples([b, a, { ...a, rail: 7 }, other])).toEqual([a, other, b]);
});

test('discovers ranges, queries inclusively and pages across a stable stride', async () => {
  const rows = Array.from({ length: 9 }, (_, index) => normalized(index * 100));
  const source = createFixtureHistory([normalized(100, { robotId: 'kawasaki' }), ...rows.reverse()]);
  expect(await source.available({ robotId: 'ur10e' })).toEqual([{ robotId: 'ur10e', start, end: start + 800, count: 9 }]);
  const args = { robotId: 'ur10e', start: start + 100, end: start + 700, limit: 2, stride: 2 };
  const first = await source.query(args);
  const second = await source.query({ ...args, cursor: first.nextCursor });
  expect([...first.samples, ...second.samples].map((sample) => sample.sourceTimestamp - start)).toEqual([100, 300, 500, 700]);
  expect(second.nextCursor).toBeNull();
  first.samples[0].joints[0] = 999;
  expect((await source.query(args)).samples[0].joints[0]).toBe(1);
  await expect(source.query({ ...args, limit: 0 })).rejects.toThrow('query');
  expect(() => createFixtureHistory([local(10)])).toThrow('fixture provenance');
  expect(() => createMemoryHistory([{ invalid: true }])).toThrow('sample');
});

test('can cancel obsolete range and page requests', async () => {
  const source = createFixtureHistory([normalized(0)]);
  const controller = new AbortController();
  controller.abort();
  await expect(source.available({ signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  await expect(source.query({ robotId: 'ur10e', start, end: start, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
});

function engine(bridge = createHistoryPresentation()) {
  let now = 0;
  let frame;
  const onEvent = jest.fn();
  const cancel = jest.fn(() => { frame = undefined; });
  const replay = createReplayController({ clock: () => now, schedule: (callback) => {
    frame = callback;
    return 99;
  }, cancel, onEvent, onChange: (state) => bridge.write(state.sample) });
  return { replay, cancel, onEvent, pass(ms) { now += ms; frame?.(); } };
}

test('splits available intervals and holds an observed sample through a gap', () => {
  const samples = [normalized(0), normalized(300), normalized(10300), normalized(10800)];
  expect(dataIntervals(samples)).toEqual({ available: [{ start, end: start + 300 }, { start: start + 10300, end: start + 10800 }],
    gaps: [{ start: start + 300, end: start + 10300 }] });
  const { replay } = engine();
  replay.load('ur10e', samples);
  replay.seek(start + 7000);
  expect(replay.snapshot()).toMatchObject({ timestamp: start + 7000, sample: samples[1], quality: 'gap', index: 1 });
  replay.step(1);
  expect(replay.snapshot()).toMatchObject({ timestamp: start + 10300, quality: 'observed' });
  replay.step(-1);
  expect(replay.snapshot().timestamp).toBe(start + 300);
});

test.each(PLAYBACK_SPEEDS)('advances by wall-clock elapsed time at %p×', (speed) => {
  const { replay, pass } = engine();
  replay.load('ur10e', [normalized(0), normalized(240), normalized(870), normalized(2500)]);
  replay.speed(speed);
  replay.play();
  pass(300);
  expect(replay.snapshot().timestamp).toBe(start + Math.floor(speed * 300));
});

test('preserves elapsed time across pause, speed changes and seeks, then completes once', () => {
  const { replay, pass, onEvent, cancel } = engine();
  replay.load('ur10e', [normalized(0), normalized(9000)], 'dataset-a');
  replay.play();
  pass(300);
  replay.pause();
  pass(5000);
  expect(replay.snapshot().timestamp).toBe(start + 300);
  replay.play();
  pass(300);
  replay.speed(4);
  pass(200);
  expect(replay.snapshot()).toMatchObject({ datasetId: 'dataset-a', timestamp: start + 1400, status: 'playing' });
  replay.seek(start + 2000);
  pass(1800);
  expect(replay.snapshot()).toMatchObject({ status: 'completed', timestamp: start + 9000 });
  expect(onEvent.mock.calls.filter(([name]) => name === 'replay-completed')).toHaveLength(1);
  replay.stop();
  expect(replay.snapshot()).toMatchObject({ status: 'stopped', timestamp: start });
  replay.play();
  replay.dispose();
  expect(cancel).toHaveBeenLastCalledWith(99);
});

test('keeps replay poses out of live data and restores the current live pose', () => {
  const bridge = createHistoryPresentation();
  const listener = jest.fn();
  const unsubscribe = bridge.subscribe(listener);
  const { replay } = engine(bridge);
  const sample = normalized(0, { rail: 0 });
  const live = { joints: [2, 2, 2, 2, 2, 2], rail: 1 };
  replay.load('ur10e', [sample]);
  expect(monitoringPose('ur10e', live, bridge.read())).toEqual({ joints: sample.joints, rail: 0, visible: true });
  expect(monitoringPose('kawasaki', live, bridge.read()).visible).toBe(false);
  expect(monitoringPose('ur10e', live, normalized(5)).visible).toBe(false);
  live.rail = 2;
  replay.live();
  expect(monitoringPose('ur10e', live, bridge.read())).toEqual({ ...live, visible: true });
  unsubscribe();
  bridge.write(sample);
  expect(listener).toHaveBeenCalledTimes(2);
});

test('records only accepted live-source samples, stops at the cap and reports quality', () => {
  let now = start;
  const recorder = createRecorder({ now: () => now, sampleLimit: 2 });
  const add = (ms, overrides) => recorder.observe({ outcome: 'accepted', sample: local(ms), timestamp: start + ms + 30,
    robotId: 'ur10e', timestampAvailable: true, ...overrides });
  add(0);
  expect(recorder.snapshot()).toMatchObject({ active: false, count: 0 });
  recorder.start();
  add(1);
  add(2, { outcome: 'duplicate', sample: undefined });
  add(3, { outcome: 'rejected', sample: undefined, timestampAvailable: false });
  add(20, { sample: normalized(20) });
  now = start + 11000;
  add(11000, { interval: 10999 });
  expect(recorder.snapshot()).toMatchObject({ active: false, count: 2, duration: 11030, robots: ['ur10e'],
    recordingQuality: { received: 5, accepted: 3, duplicate: 1, rejected: 1, gaps: 1 } });
  expect(recorder.snapshot().latest.kind).toBe('live-session');
  expect(recorder.snapshot().events.map((entry) => entry.category)).toContain('recording-limit');
  recorder.clear();
  expect(recorder.snapshot()).toMatchObject({ active: false, count: 0, latest: null });
});

test('classifies connectivity and trims the event registry', () => {
  const recorder = createRecorder({ now: () => start });
  for (let index = 0; index < MAX_EVENTS + 4; index++) recorder.observe({ category: 'stream-disconnected', timestamp: start + index });
  const { events, observations } = recorder.snapshot();
  expect(events).toHaveLength(MAX_EVENTS);
  expect(events[0]).toMatchObject({ id: 5, severity: 'warning', source: 'mongo-sse', explanation: 'SSE stream disconnected' });
  expect(eventLabel(events[0], 'tr')).toMatch(/kesildi/);
  expect(observations.all.interruptions).toBe(MAX_EVENTS + 4);
});

test('calculates statistics without filling missing rail measurements or inferring the network latency', () => {
  const result = analyze([
    normalized(0, { receivedAt: start + 50, rail: 2 }), normalized(500, { receivedAt: start + 575 }),
    normalized(11000, { receivedAt: start + 11060, rail: 4 }),
  ]);
  expect(result.stats.rail).toEqual({ count: 2, min: 2, max: 4, mean: 3 });
  expect(result.stats.age).toMatchObject({ count: 3, min: 50, max: 75 });
  expect(result.series.receiveInterval.map(({ value }) => value)).toEqual([null, 525, 10485]);
  expect(result).toMatchObject({ gaps: 1, railMissing: 1, frequency: { from1To4: 1, below1: 0 } });
});

test('shares a millisecond cursor with the plot and limits display points', () => {
  const time = timeAtFraction(0.25, start, start + 12000);
  const { replay } = engine();
  replay.load('ur10e', [normalized(0), normalized(12000)]);
  replay.seek(time);
  expect(replay.snapshot().timestamp).toBe(start + 3000);
  const points = Array.from({ length: 1000 }, (_, index) => ({ time: start + index, value: index }));
  const displayed = chartPoints(points);
  expect(displayed).toHaveLength(360);
  expect(displayed.at(-1)).toBe(points.at(-1));
});

test('round-trips provenance and units and drops arbitrary metadata and visitor information', async () => {
  const dataset = { kind: 'live-session', samples: [{ ...local(0), privateVisitor: 'private-name' }], events: [] };
  const json = exportRecording(dataset, 'ur10e', { now: start });
  const parsed = JSON.parse(json);
  expect(parsed).toMatchObject({ schemaVersion: 1, robotId: 'ur10e', dataSources: ['mongo-sse'], recordingKind: 'live-session',
    units: { joints: 'deg', rail: 'm' }, sampleCount: 1, start, end: start });
  expect(json).not.toContain('private-name');
  expect(await importRecording(fakeFile(json))).toMatchObject({ kind: 'imported', samples: [local(0)] });
  const csv = exportRecording(dataset, 'ur10e', { csv: true, now: start });
  expect(csv).toMatch(/"j1_deg".+"rail_m"/);
  expect(csv).toContain('"mongo-sse","live-source"');
  expect(demonstration().samples.every((sample) => sample.classification === 'synthetic-demo')).toBe(true);
});

test('rejects unsafe file sizes, schemas, malformed records and unknown event types', async () => {
  await expect(importRecording(fakeFile('{}', MAX_FILE_BYTES + 1))).rejects.toThrow('file-size');
  await expect(importRecording(fakeFile('bad JSON'))).rejects.toThrow('format');
  await expect(importRecording(fakeFile(encoding([fixture(0)], { schemaVersion: 22 })))).rejects.toThrow('schema');
  await expect(importRecording(fakeFile(encoding([])))).rejects.toThrow('sample-count');
  await expect(importRecording(fakeFile(encoding([fixture(0, { joints: [] })])))).rejects.toThrow('sample');
  await expect(importRecording(fakeFile(encoding([fixture(0)], { events: [{ category: 'mechanical-fault' }] })))).rejects.toThrow('event');
});

test('orders and classifies quality of an imported series by robot', async () => {
  const imported = await importRecording(fakeFile(encoding([fixture(500), fixture(0, { robotId: 'kawasaki' }), fixture(0), fixture(0)])));
  expect(imported.importQuality).toMatchObject({ received: 4, accepted: 3, duplicate: 1, 'out-of-order': 2 });
});

test('projects the tool along the model chain without mutating the rendered joints', () => {
  const carriage = new Group();
  carriage.position.set(1, 0, -2);
  const joints = Array.from({ length: 6 }, () => new Group());
  joints.reduce((parent, joint) => { parent.add(joint); return joint; }, carriage);
  const tool = new Group();
  tool.position.set(1, 0, 0);
  joints.at(-1).add(tool);
  const project = createTcpProjector('ur10e', carriage, tool, joints);
  const sample = normalized(0, { rail: 2, joints: [90, 0, 0, 0, 0, 0] });
  const output = project(sample);
  expect(joints[0].rotation.z).toBe(0);
  joints[0].rotation.z = Math.PI / 2;
  expect(tool.getWorldPosition(new Vector3()).distanceTo(new Vector3(...output))).toBeLessThan(1e-9);
  expect(project(normalized(0))).toBeNull();
  expect(createTcpProjector('ur10e', new Group(), tool, joints)).toBeNull();
});

test('caps trajectory points and avoids drawing segments over missing rail or long time gaps', () => {
  const data = trajectoryData([normalized(0, { rail: 0 }), normalized(1), normalized(2, { rail: 2 }), normalized(11000, { rail: 3 })],
    ({ rail }) => rail == null ? null : [rail, 0, 0]);
  expect(data.points.map(({ time }) => time - start)).toEqual([0, 2, 11000]);
  expect(data.segments).toHaveLength(0);
  const many = Array.from({ length: 1000 }, (_, i) => normalized(i, { rail: i }));
  expect(trajectoryData(many, ({ rail }) => [rail, 0, 0]).points.length).toBeLessThanOrEqual(400);
});
