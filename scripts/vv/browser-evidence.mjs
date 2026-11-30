import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const resolveAt = (path) => resolve(root, path);
const runDir = '.tmp/phase6/';
const output = 'artifacts/platform-phase-6/';
const read = (name) => readFileSync(resolveAt(runDir + name), 'utf8');
const store = (name, value) => writeFileSync(resolveAt(output + name), JSON.stringify(value, null, 2) + '\n');
const browserStatus = read('resumed-browser-status.txt').split(/\r?\n/).filter(Boolean);
const select = (suite) => {
  const result = browserStatus.findLast((line) => line.startsWith(suite + ' '));
  return result ? Number(result.split(' ')[1]) : null;
};
const statusFor = (suite) => select(suite) === null ? 'INCONCLUSIVE' : select(suite) === 0 ? 'PASSED' : 'FAILED';
const vvLog = existsSync(resolveAt(runDir + 'vv-browser-recheck.json')) ? JSON.parse(read('vv-browser-recheck.json')) : null;
const build = /Compiled successfully\./i.test(read('resumed-build.log'));
const now = new Date().toISOString();

const existing = ['desktop', 'mobile'].map((suite) => ({
  suite, status: statusFor(suite), exitCode: select(suite), fixture: 'browser integration',
}));
const results = [...existing, { suite: 'vv', status: vvLog?.status ?? statusFor('vv'), exitCode: select('vv'), checks: vvLog?.checked ?? [] }];
const status = results.every(({ status: result }) => result === 'PASSED') ? 'PASSED'
  : results.some(({ status: result }) => result === 'FAILED') ? 'FAILED' : 'INCONCLUSIVE';
store('browser-results.json', { schemaVersion: 1, executedAt: now, status,
  environment: { os: process.platform, build: 'CRA production', chrome: vvLog?.chrome ?? null },
  productionBuild: build ? 'PASSED' : 'FAILED', results,
  previousRuns: [{ suite: 'vv', status: 'FAILED', revision: '939cf7e',
    observation: 'Offline assistant did not reach the deterministic V&V reply.' }] });

const xr = JSON.parse(read('e2e/webxr.json'));
const xrStatus = select('xr') === 0 && xr.consoleErrors.length === 0 ? 'PASSED' : 'FAILED';
store('webxr-results.json', { schemaVersion: 1, executedAt: now, status: xrStatus,
  environment: { os: process.platform, build: 'CRA production', device: 'Meta Quest 3 IWER emulator' },
  scope: 'xr-emulator', restored: { xray: xr.xrayRestored, clipping: xr.sectionRestored },
  shadowResolution: xr.shadowResolution, afterExit: xr.afterExit,
  physicalValidation: 'BLOCKED' });

if (vvLog?.status === 'PASSED') {
  for (const name of ['desktop.png', 'mobile.png', 'example-verification.md', 'example-verification.json', 'copilot-examples.json']) {
    copyFileSync(resolveAt(runDir + 'vv-browser-recheck/' + name), resolveAt(output + name));
  }
}
