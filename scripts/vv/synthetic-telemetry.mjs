import { faultCases, runFault, SYNTHETIC } from '../../client/src/vv/faults.js';

const cases = [];
for (const [id] of faultCases) cases.push(await runFault(id, { enabled: true }));
console.log(JSON.stringify({ schemaVersion: 1, executedAt: new Date().toISOString(), label: SYNTHETIC, cases }, null, 2));
process.exitCode = Number(cases.some(({ status }) => status !== 'PASSED'));
