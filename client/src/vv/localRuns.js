import { appendRun } from './model.js';

const prefix = 'matisse-vv-run:';
export async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
}

// A key per attempt avoids lost updates when two tabs record at the same time.
// These records are local observations. Only curated files enter the approved registry.
export async function appendLocalRun(result, setup, storage = localStorage) {
  const executedAt = new Date().toISOString();
  const id = 'LOCAL-' + crypto.randomUUID().replaceAll('-', '').toUpperCase();
  const entry = { id, executedAt, classification: 'synthetic', status: result.status,
    evidence: [], experimentId: 'EXP-TELEMETRY', caseId: 'CASE-FAULT',
    revision: setup.revision, environment: setup.environment, modelSha256: setup.modelSha256, lockSha256: setup.lockSha256,
    repetitions: 1, seed: 0, command: 'V&V synthetic fixture ' + result.caseId,
    fixtureSha256: await sha256(JSON.stringify([result.caseId, result.parameters, result.expected])),
    events: ['NOT_RUN', 'RUNNING', result.status].map((status) => ({ at: executedAt, status })),
    result };
  appendRun([], entry);
  const payload = JSON.stringify(entry);
  storage.setItem(prefix + id, JSON.stringify({ payload, sha256: await sha256(payload) }));
  return entry;
}

export async function readLocalRuns(storage = localStorage) {
  const records = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    try {
      const { payload, sha256: digest } = JSON.parse(storage.getItem(key));
      if (typeof payload !== 'string' || payload.length > 16000 || await sha256(payload) !== digest) continue;
      const run = JSON.parse(payload);
      if (key !== prefix + run.id || run.classification !== 'synthetic' || run.experimentId !== 'EXP-TELEMETRY'
        || run.caseId !== 'CASE-FAULT' || run.result?.label !== 'SYNTHETIC TEST DATA') continue;
      records.push(...appendRun([], run));
    } catch { /* Corrupt or unrelated records remain outside the local view. */ }
  }
  return records.sort((a, b) => a.executedAt.localeCompare(b.executedAt));
}
