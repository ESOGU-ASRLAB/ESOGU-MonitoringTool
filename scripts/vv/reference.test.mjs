import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ASSETS } from '../../client/src/components/assetRegistry.js';
import { appendRun, assertCatalog, canTransition, coverage, filterTraceability, selectEvidence, traceability } from '../../client/src/vv/model.js';
import { faultCases, runFault } from '../../client/src/vv/faults.js';
import { compareMeasurements, syntheticComparison } from '../../client/src/vv/comparison.js';
import { appendLocalRun, readLocalRuns, sha256 } from '../../client/src/vv/localRuns.js';
import { evidenceDigest } from './evidence-hash.mjs';

const base = new URL('../..', import.meta.url);
const read = (file) => readFileSync(new URL(file, base));
const catalog = JSON.parse(read('client/src/vv/catalog.json'));
const approved = JSON.parse(read('client/src/vv/approved.json'));
const assets = new Set(ASSETS.map(({ id }) => id));

test('catalog validates unique IDs, registered assets, case mappings and evidence', () => {
  assert(assertCatalog(catalog, approved, assets));
  const invalid = structuredClone(catalog);
  invalid.requirements[1].id = invalid.requirements[0].id;
  assert.throws(() => assertCatalog(invalid, approved, assets), /duplicate/);
  const badAsset = structuredClone(catalog);
  badAsset.requirements[0].assets.push('unknown');
  assert.throws(() => assertCatalog(badAsset, approved, assets), /requirement/);
});

test('traceability counts mapped, executed, passed and physical evidence separately', () => {
  const rows = traceability(catalog, approved);
  const counts = coverage(rows);
  assert.equal(counts.requirements, 12);
  assert.equal(counts.sufficientlyValidated, 0);
  assert.equal(counts.awaitingPhysical, 3);
  assert.equal(filterTraceability(rows, { query: 'tcp', status: 'BLOCKED' })[0].id, 'REQ-TCP');
  assert(filterTraceability(rows, { missing: true }).some(({ id }) => id === 'REQ-SSE'));
  const wrongRevision = { ...approved, assessedRevision: 'REV-UNKNOWN' };
  assert.equal(coverage(traceability(catalog, wrongRevision)).passed, 0);
});

test('requires class-matched evidence to claim a pass and disallows unsafe reference paths', () => {
  const bad = structuredClone(approved);
  bad.runs[0].classification = 'physical-robot';
  assert.throws(() => assertCatalog(catalog, bad, assets), /run/);
  const leak = structuredClone(approved);
  leak.evidence[0].reference = 'artifacts/platform-phase-6/../../api/.env';
  assert.throws(() => assertCatalog(catalog, leak, assets), /evidence/);
  assert.deepEqual(selectEvidence(approved, { classification: 'physical-robot' }), []);
  assert.equal(selectEvidence(approved, { query: 'EV-BASE-GPU' })[0].classification, 'gpu');
});

test('approved hashes match the local artifacts and retain revision and fixture IDs', () => {
  for (const item of approved.evidence) {
    const actual = evidenceDigest(item.reference, read(item.reference));
    assert.equal(actual, item.sha256, item.id);
  }
  assert(approved.runs.every(({ revision, fixtureSha256 }) => revision && /^[a-f0-9]{64}$/.test(fixtureSha256)));
  assert.equal(evidenceDigest('sample.md', Buffer.from('first\r\nsecond\r\n')),
    evidenceDigest('sample.md', Buffer.from('first\nsecond\n')));
  const bad = structuredClone(catalog);
  bad.experiments[0].design = 'unsupported';
  assert.throws(() => assertCatalog(bad, approved, assets), /experiment/);
});

test('synthetic runner needs explicit activation and exercises all recorded faults deterministically', async () => {
  await assert.rejects(runFault('GAP', { enabled: false }), /Explicit/);
  await assert.rejects(runFault('GAP', { enabled: true, gapMs: 10 }), /registered scenario/);
  for (const [id] of faultCases) {
    const result = await runFault(id, { enabled: true, delayMs: 15000, gapMs: 25000 });
    assert.equal(result.status, 'PASSED', id);
    assert.equal(result.classification, 'synthetic');
  }
});

test('physical comparison validates units and time and leaves missing pairs out of error statistics', () => {
  const doc = structuredClone(syntheticComparison);
  const result = compareMeasurements(doc, assets);
  assert.equal(result.meanAbsoluteError, 1.5);
  assert.equal(result.rmse, Math.sqrt(2.5));
  assert.equal(result.maximumError, 2);
  assert.equal(result.meanAlignmentMs, 7.5);
  assert.equal(result.sampleCoverage, 2 / 3);
  assert.equal(result.physicalStatus, 'BLOCKED');
  doc.samples[0].model = null;
  assert.equal(compareMeasurements(doc, assets).matched, 1);
  assert.equal(compareMeasurements({ ...doc, samples: [] }, assets).rmse, null);
  assert.throws(() => compareMeasurements({ ...doc, unit: 'unsupported' }, assets), /schema/);
  doc.samples[0].measuredAt = '2025-02-31T00:00:00.000Z';
  assert.throws(() => compareMeasurements(doc, assets), /sample/);
});

test('local attempts are append-only, and edited payloads fail digest verification', async () => {
  const map = new Map();
  const storage = { get length() { return map.size; }, key: (i) => [...map.keys()][i],
    getItem: (key) => map.get(key), setItem: (key, value) => map.set(key, value) };
  const result = await runFault('STALE', { enabled: true });
  const setup = { revision: approved.revisions.at(-1).commit, environment: { os: 'test' },
    modelSha256: approved.revisions.at(-1).modelSha256, lockSha256: approved.revisions.at(-1).lockSha256 };
  const first = await appendLocalRun({ ...result, status: 'FAILED' }, setup, storage);
  const second = await appendLocalRun(result, setup, storage);
  assert.equal((await readLocalRuns(storage)).length, 2);
  assert(!canTransition('FAILED', 'PASSED'));
  assert.throws(() => appendRun([first], first), /history/);
  const key = [...map.keys()].find((item) => item.endsWith(second.id));
  map.set(key, JSON.stringify({ ...JSON.parse(map.get(key)), payload: '{}' }));
  assert.equal((await readLocalRuns(storage))[0].status, 'FAILED');
  assert.equal(await sha256('abc'), createHash('sha256').update('abc').digest('hex'));
  assert(webcrypto.subtle);
});
