const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { evaluate, readReference, rendererClass } = require('./performance-budget.cjs');

const archive = (folder) => path.join(__dirname, '../artifacts/platform-phase-5.1', folder);
const references = readReference(archive('stage2'), 'default', '1920x1080');
const { metadata } = references[0];
const reports = references.map(({ report }) => report);
const compare = (samples, options = {}) => evaluate({ reports: samples, references, metadata, compare: true, ...options });

test('the Phase 5.1 reference runs pass despite their different p99 and long-frame results', () => {
  const result = compare(reports);
  assert.equal(result.status, 'pass');
  assert.equal(result.readings[1].metrics.averageFps, 55.96);
  assert.equal(result.readings[1].metrics.drawCallsMax, 957);
  assert.equal(result.readings[1].metrics.shadowCallsP95, 275);
  assert.equal(result.references[1].length, 2);
});

test('one slow capture is provisional and repeated slow captures fail the budget', () => {
  const slow = (report) => ({ ...report, summary: { ...report.summary, averageFps: 46 } });
  assert.equal(compare([slow(reports[0]), reports[1]]).status, 'provisional');
  const result = compare(reports.map(slow));
  assert.equal(result.status, 'regression');
  assert.deepEqual(result.regressions, ['averageFps']);
  assert.equal(compare(reports.map(slow), { references: references.slice(0, 1) }).status, 'provisional');
});

test('renderer class, refresh, duration and route must match for a comparison', () => {
  assert.equal(rendererClass('ANGLE (Google, Vulkan SwiftShader Device)'), 'software');
  assert.equal(rendererClass('WebKit WebGL'), 'unknown');
  const modified = [
    { ...reports[0], browser: { ...reports[0].browser, renderer: 'SwiftShader Device' } },
    { ...reports[0], requestedDurationMs: 8000 },
    { ...reports[0], browser: { ...reports[0].browser, route: '/?lod=vr' } },
  ];
  for (const report of modified) assert.equal(compare([report]).status, 'unmatched');
  assert.equal(compare(reports, { metadata: { ...metadata, display: { ...metadata.display, refreshHzEstimate: 120 } } }).status, 'unmatched');
});

test('the V&V workload can vary only the explicitly declared scenario condition', () => {
  const captures = reports.map((report) => ({ ...report, experiment: 'vv-workflows', browser: { ...report.browser, quality: 'balanced' } }));
  assert.equal(compare(captures).status, 'unmatched');
  assert.equal(compare(captures, { compareAgainst: 'default' }).status, 'pass');
  assert.equal(compare(captures.map((report) => ({ ...report, requestedDurationMs: 20000 })),
    { compareAgainst: 'default' }).status, 'unmatched');
});

test('a recorded power source and Windows power scheme both constrain matching', () => {
  const ac = { ...metadata, powerSource: 'ac', power: { scheme: 'balanced', overlay: 'balanced' } };
  const baselines = references.map((entry) => ({ ...entry, metadata: ac }));
  assert.equal(compare(reports, { references: baselines, metadata: ac }).status, 'pass');
  assert.equal(compare(reports, { metadata: { ...ac, requirePower: true } }).status, 'unmatched');
  assert.equal(compare(reports, { references: baselines, metadata: { ...ac, powerSource: 'battery' } }).status, 'unmatched');
  assert.equal(compare(reports, { references: baselines, metadata: {
    ...ac, power: { ...ac.power, overlay: 'performance' },
  } }).status, 'unmatched');
});

test('structural breaches fail a smoke test and a background tab invalidates the capture', () => {
  const report = { ...reports[0], complexity: { pointLights: 7, monitorMipmappedTextures: 1, monitorTextureCount: 0 } };
  const result = compare([report], { compare: false });
  assert.equal(result.status, 'regression');
  assert.deepEqual(result.regressions, ['monitorTextureCount', 'pointLights', 'monitorMipmappedTextures']);
  assert.equal(compare([{ ...report, visibility: [[300, 'hidden'], [400, 'visible']] }]).status, 'invalid');
  assert.equal(compare(reports, { expectedRuns: 3 }).status, 'invalid');
});

test('extended stability compares three post-workload floors without mistaking lazy uploads for leaks', () => {
  const reference = readReference(archive('stage2-extended'), 'extended', '1920x1080')[0];
  const report = reference.report;
  const options = { metadata: reference.metadata, references: [reference] };
  const reading = compare([report], options).readings[0];
  assert.equal(reading.growth.textures.sustained, false);
  assert.equal(reading.metrics.composerPixels, null);
  assert(compare([{ ...report, dynamicComposerSampling: true }], options).readings[0].metrics.composerPixels > 0);
  const growing = { ...report, memory: report.memory.map((sample) => ({
    ...sample, textures: sample.textures + Math.max(0, Math.floor((sample.at - 450000) / 4000)),
  })) };
  const result = compare([growing], options);
  assert.equal(result.status, 'provisional');
  assert.equal(result.readings[0].growth.textures.sustained, true);
  assert.equal(result.breaches[0][0].key, 'texturesGrowth');
});
