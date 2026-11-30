import { queryCopilot } from '../components/copilot/copilotEngine';
import { createToolRegistry } from '../components/copilot/toolRegistry';
import { verificationTools } from './copilot';
import { makeReport, reportMarkdown, reportTypes, traceCsv } from './reports';
import { assessment, matchedPerformance, releases } from './registry';

test('deterministic reports preserve revision, evidence and limitations in both languages', () => {
  for (const type of Object.keys(reportTypes)) {
    const report = makeReport(type, { language: 'tr' });
    expect(report).toEqual(makeReport(type, { language: 'tr' }));
    expect(report.softwareRevision.commit).toMatch(/^[a-f0-9]{40}$/);
    expect(report.evidence.length).toBeGreaterThan(0);
    expect(reportMarkdown(report, 'tr')).toContain('## Belirsizlik');
  }
  expect(traceCsv(assessment(), 'en')).toContain('"assessed_revision"');
  expect(traceCsv([{ ...assessment()[0], title: { en: '=1+1' } }], 'en')).toContain("'=1+1");
});

test('performance comparisons isolate mismatched viewport, backend and profiles', () => {
  const baseline = releases.performance[0];
  expect(matchedPerformance(baseline, { ...baseline })).toBe(true);
  for (const conditions of [{ viewport: [10, 10] }, { quality: 'high' }, { backend: 'swiftshader' }, { powerSource: 'battery' }]) {
    expect(matchedPerformance(baseline, { ...baseline, conditions: { ...baseline.conditions, ...conditions } })).toBe(false);
  }
});

test('V&V Copilot uses schema-validated offline tools and keeps physical TCP blocked', async () => {
  const remote = jest.fn();
  const response = await queryCopilot('Has physical TCP calibration been completed?', {
    providerStatus: { configured: true }, fetchImpl: remote,
  });
  expect(remote).not.toHaveBeenCalled();
  expect(response.answer).toMatch(/physical TCP calibration is blocked/i);
  expect(response.proposedAction).toBeNull();
  const tool = createToolRegistry({ getRuntimeState: () => ({ verification: verificationTools }) });
  expect(tool.execute('get_evidence_metadata', { id: 'EV-BASE-GPU' }).ok).toBe(true);
  expect(tool.execute('get_evidence_metadata', { id: '../.env' }).ok).toBe(false);
  expect(tool.execute('get_evidence_metadata', { id: 'EV-BASE-GPU', path: 'outside' }).ok).toBe(false);
  expect(tool.execute('__proto__').ok).toBe(false);
});
