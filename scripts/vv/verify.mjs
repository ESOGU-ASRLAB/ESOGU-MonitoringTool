import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../..', import.meta.url));
const logDir = resolve(root, process.env.VV_TEST_LOG_DIR || '.tmp/phase6/tests');
mkdirSync(logDir, { recursive: true });
const groups = [
  ['client', 'client', ['node_modules/react-scripts/bin/react-scripts.js', 'test', '--watchAll=false', '--runInBand']],
  ['api', 'api', ['--test']],
  ['scripts', '.', ['--test', 'scripts/guide.test.mjs', 'scripts/copilot.test.mjs',
    'scripts/otokar/cable_chain.test.mjs', 'scripts/otokar/motion.test.mjs', 'scripts/performance-budget.test.cjs', 'scripts/vv/reference.test.mjs']],
  ['layout', '.', ['scripts/otokar/verify_cell_fit.mjs']],
  ['palette', '.', ['scripts/otokar/verify_palette.mjs']],
];
const results = groups.map(([group, directory, args]) => {
  const run = spawnSync(process.execPath, args, { cwd: resolve(root, directory),
    env: { ...process.env, CI: 'true' }, encoding: 'utf8', timeout: 180000 });
  const log = (run.stdout || '') + (run.stderr || '');
  writeFileSync(resolve(logDir, group + '.log'), log);
  const countsExpected = ['client', 'api', 'scripts'].includes(group);
  const jestSummary = log.match(/^Tests:\s+(.+)$/m)?.[1] ?? '';
  const count = (jestWord, nodeWord = jestWord) => Number(jestSummary.match(new RegExp('(\\d+) ' + jestWord))?.[1]
    ?? log.match(new RegExp('(?:#|ℹ) ' + nodeWord + ' (\\d+)'))?.[1] ?? 0);
  const passed = count('passed', 'pass'), failed = count('failed', 'fail'), skipped = count('skipped');
  return { group, directory, command: ['node', ...args].join(' '),
    status: run.status === 0 && (!countsExpected || passed > 0) ? 'PASSED' : 'FAILED',
    passed: countsExpected ? passed : null, failed: countsExpected ? failed : null,
    skipped: countsExpected ? skipped : null, exitCode: run.status };
});
const summary = { schemaVersion: 1, executedAt: new Date().toISOString(), status: results.every(({ status }) => status === 'PASSED') ? 'PASSED' : 'FAILED',
  environment: { os: process.platform, node: process.version, build: 'CI test' }, results,
  testCount: results.reduce((total, result) => total + (result.passed ?? 0), 0),
  failed: results.reduce((total, result) => total + (result.failed ?? 0), 0),
  skipped: results.reduce((total, result) => total + (result.skipped ?? 0), 0) };
console.log(JSON.stringify(summary, null, 2));
process.exitCode = Number(summary.status === 'FAILED');
