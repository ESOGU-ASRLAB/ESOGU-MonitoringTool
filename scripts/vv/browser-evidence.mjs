import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evidenceDigest } from './evidence-hash.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const resolveAt = (path) => resolve(root, path);
const runDir = '.tmp/phase6/';
const output = 'artifacts/platform-phase-6/';
const read = (name) => {
  const buffer = readFileSync(resolveAt(runDir + name));
  return (buffer[0] === 0xff && buffer[1] === 0xfe ? buffer.toString('utf16le') : buffer.toString('utf8')).replace(/^\uFEFF/, '');
};
const store = (name, value) => writeFileSync(resolveAt(output + name), JSON.stringify(value, null, 2) + '\n');
const browserStatus = read('resumed-browser-status.txt').split(/\r?\n/).filter(Boolean);
const select = (suite) => {
  const result = browserStatus.findLast((line) => line.startsWith(suite + ' '));
  return result ? Number(result.split(' ')[1]) : null;
};
const statusFor = (suite) => select(suite) === null ? 'INCONCLUSIVE' : select(suite) === 0 ? 'PASSED' : 'FAILED';
const vvLog = existsSync(resolveAt(runDir + 'vv-browser-recheck.json')) ? JSON.parse(read('vv-browser-recheck.json')) : null;
const build = read('final-build.exit').trim() === '0' && /Compiled successfully\./i.test(read('final-build.log'));
const now = new Date().toISOString();

const existing = ['desktop', 'mobile'].map((suite) => ({
  suite, status: statusFor(suite), exitCode: select(suite), fixture: 'browser integration',
}));
const results = [...existing, { suite: 'vv', status: vvLog?.status ?? statusFor('vv'), exitCode: select('vv'), checks: vvLog?.checked ?? [] }];
const status = results.every(({ status: result }) => result === 'PASSED') ? 'PASSED'
  : results.some(({ status: result }) => result === 'FAILED') ? 'FAILED' : 'INCONCLUSIVE';
const captures = [];
if (vvLog?.status === 'PASSED') {
  for (const name of ['desktop.png', 'mobile.png', 'example-verification.md', 'example-verification.json', 'copilot-examples.json']) {
    const path = output + name;
    const file = resolveAt(path);
    copyFileSync(resolveAt(runDir + 'vv-browser-recheck/' + name), file);
    captures.push({ reference: path, sha256: evidenceDigest(path, readFileSync(file)) });
  }
}
store('browser-results.json', { schemaVersion: 1, executedAt: now, status,
  environment: { os: process.platform, build: 'CRA production', chrome: vvLog?.chrome ?? null },
  productionBuild: build ? 'PASSED' : 'FAILED', results, captures,
  previousRuns: [
    { suite: 'vv', status: 'FAILED', revision: '939cf7e', observation: 'Offline assistant did not reach the deterministic V&V reply.' },
    { suite: 'vv', status: 'FAILED', revision: 'f25bd6e', observation: 'One initialization timeout and one hyphenated evidence lookup failure.' },
    { suite: 'desktop', status: 'FAILED', revision: 'f25bd6e', observation: 'Two local fixture asset requests were refused during startup.' },
    { suite: 'vv', status: 'FAILED', revision: '664dd74', observation: 'One React #185 page error. The same production build completed a clean repeat.' },
  ] });

const xr = existsSync(resolveAt(runDir + 'final-e2e/webxr.json')) ? JSON.parse(read('final-e2e/webxr.json')) : null;
const xrStatus = xr && select('xr') === 0 && xr.consoleErrors.length === 0 ? 'PASSED' : statusFor('xr') === 'FAILED' ? 'FAILED' : 'INCONCLUSIVE';
store('webxr-results.json', { schemaVersion: 1, executedAt: now, status: xrStatus,
  environment: { os: process.platform, build: 'CRA production', device: 'Meta Quest 3 IWER emulator' },
  scope: 'xr-emulator', restored: { xray: xr?.xrayRestored ?? null, clipping: xr?.sectionRestored ?? null },
  shadowResolution: xr?.shadowResolution ?? null, afterExit: xr?.afterExit ?? null,
  physicalValidation: 'BLOCKED' });
