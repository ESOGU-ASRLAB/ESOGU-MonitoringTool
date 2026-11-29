import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTHORIZED_SOURCES, buildAuthorizedIndex, isExcludedPath } from './build-copilot-index.mjs';

test('RAG documentation indexer strictly excludes credentials, env files, raw-cad, and binaries', () => {
  for (const forbidden of [
    '.env',
    'api/.env',
    'client/.env.local',
    'raw-cad/Otokar_Bus.stp',
    'raw-cad/robot.step',
    'client/public/meshes/bus-inspection/bus/hi/body.glb',
    'secrets/apikey.txt',
    '../outside.md',
    'visitor-log.json',
  ]) {
    assert.equal(isExcludedPath(forbidden), true, `Expected excluded: ${forbidden}`);
  }
  assert.equal(isExcludedPath('README.md'), false);
  assert.equal(isExcludedPath('docs/platform-phase-4.md'), false);
});

test('authorized documentation index includes required metadata, SHA-256 content hashes, and zero excluded paths', () => {
  const index = buildAuthorizedIndex();
  assert.equal(index.documentCount, AUTHORIZED_SOURCES.length);
  assert.ok(index.chunkCount >= 50);
  for (const doc of index.documents) {
    assert.equal(isExcludedPath(doc.sourcePath), false);
    assert.ok(doc.docId && doc.title && doc.revision && doc.language && doc.accessClassification);
    assert.match(doc.contentHash, /^[0-9a-f]{64}$/);
    assert.ok(!Number.isNaN(Date.parse(doc.indexedAt)));
  }
});
