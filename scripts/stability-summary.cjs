const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const raw = path.join(root, '.tmp', 'phase61');
const output = path.join(root, 'artifacts', 'platform-phase-6.1');
const previous = path.join(root, 'artifacts', 'platform-phase-6');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readCapture = (file) => {
  const bytes = fs.readFileSync(file);
  return { report: JSON.parse(gunzipSync(bytes)), sha256: sha256(bytes) };
};
const write = (file, data) => fs.writeFileSync(path.join(output, file), JSON.stringify(data, null, 2) + '\n');
const round = (n) => Number(n.toFixed(2));
const sorted = (values) => values.filter(Number.isFinite).sort((a, b) => a - b);
const percentile = (ordered, fraction) => ordered[Math.ceil(ordered.length * fraction) - 1] ?? null;
const mean = (values) => values.length ? round(values.reduce((sum, n) => sum + n, 0) / values.length) : null;
const divide = (n, ms) => ms > 0 ? round(n * 1000 / ms) : null;

function windowMetrics(frames, ms) {
  const intervals = sorted(frames.map((frame) => frame.ms));
  const median = percentile(intervals, .5);
  const slowest = intervals.slice(intervals.length - Math.ceil(intervals.length * .01));
  const timing = (fraction) => intervals.length ? round(percentile(intervals, fraction)) : null;
  return { durationMs: round(ms), frames: frames.length, fps: divide(frames.length, ms), medianFps: median ? divide(1, median) : null,
    p50: timing(.5), p95: timing(.95), p99: timing(.99), onePercentLow: slowest.length ? divide(1, mean(slowest)) : null,
    over50: intervals.filter((n) => n > 50).length, over100: intervals.filter((n) => n > 100).length,
    cpuSubmissionMs: mean(frames.map(({ cpuMs }) => cpuMs).filter(Number.isFinite)),
    drawCalls: percentile(sorted(frames.map(({ calls }) => calls)), .5),
    shadowCalls: percentile(sorted(frames.map(({ passes }) => passes?.shadow?.calls ?? 0)), .95),
    triangles: percentile(sorted(frames.map(({ triangles: count }) => count)), .5) };
}

function series(report) {
  const [start, finish] = report.sampleWindowMs;
  const length = finish - start;
  const firstActivity = report.activities?.[0];
  const firstSetup = (firstActivity?.setupStart ?? firstActivity?.start ?? start + 25000) - start;
  const phase = (at) => {
    for (const activity of report.activities ?? []) {
      if (at + start >= activity.start && at + start < activity.end) return [activity.name, 'steady'];
      if (at + start >= activity.setupStart && at + start < activity.cleanupEnd) return [activity.name, 'transition'];
    }
    return ['idle', at < firstSetup ? 'pre-workflow' : 'inter-workflow'];
  };
  const count = Math.ceil(length / 1000);
  const bin = (items, at) => {
    const bins = Array.from({ length: count }, () => []);
    for (const item of items) bins[Math.floor(at(item) / 1000)]?.push(item);
    return bins;
  };
  const frames = bin(report.frames, (item) => item.at);
  const gpu = bin(report.timedGpu ?? [], (item) => item.at);
  const tasks = bin(report.tasks ?? [], (item) => item.start - start);
  const host = bin(report.hardware ?? [], (item) => item.at);
  const memory = bin(report.memory ?? [], (item) => item.at);
  let lastSample;
  return frames.map((data, second) => {
    lastSample = memory[second].at(-1) ?? lastSample;
    const [workflow, phaseKind] = phase(second * 1000 + 500);
    const { dpr, drawingBuffer, composerBuffer, camera, cameraPosition, quality, geometries, textures, programs,
      jsHeap, frameSubscribers, commits, canvasCommits, postPasses, fixtureSseEvents } = lastSample ?? {};
    return { second, workflow, phase: phaseKind, ...windowMetrics(data, Math.min(1000, length - second * 1000)),
      gpuMs: percentile(sorted(gpu[second].map(({ ms }) => ms)), .5), longTasks: tasks[second].length,
      cpuHostPercent: host[second].at(-1)?.cpuPercent, hostFreeBytes: host[second].at(-1)?.freeBytes,
      dpr, drawingBuffer, composerBuffer, camera, cameraPosition, quality, geometries, textures, programs,
      jsHeap, frameSubscribers, commits, canvasCommits, postPasses, fixtureSseEvents };
  });
}

function alignedOnset(reference, candidate) {
  let start = null;
  let count = 0;
  for (const row of candidate) {
    const control = reference[row.second];
    if (row.durationMs < 999 || !control || row.workflow !== control.workflow || row.phase !== control.phase
      || row.p95 == null || control.p95 == null || row.fps >= control.fps * .9 || row.p95 <= control.p95 * 1.15) {
      start = null;
      count = 0;
      continue;
    }
    if (start == null) start = row.second;
    if (++count === 5) return { second: start, confirmationSecond: row.second, workflow: candidate[start].workflow,
      phase: candidate[start].phase, referenceFps: mean(reference.slice(start, row.second + 1).map(({ fps }) => fps)),
      candidateFps: mean(candidate.slice(start, row.second + 1).map(({ fps }) => fps)) };
  }
  return null;
}

function evidenceRecord(report) {
  const [start, end] = report.sampleWindowMs;
  const length = end - start;
  const intervals = { transition: [], steady: [] };
  for (const { setupStart, start: steadyStart, end: steadyEnd, cleanupEnd } of report.activities ?? []) {
    if (!Number.isFinite(setupStart) || !Number.isFinite(steadyStart)) continue;
    for (const [phase, left, right] of [['transition', setupStart, steadyStart],
      ['steady', steadyStart, steadyEnd], ['transition', steadyEnd, cleanupEnd]]) {
      intervals[phase].push([left - start, right - start]);
    }
  }
  const phaseMetrics = Object.fromEntries(Object.entries(intervals).filter(([, times]) => times.length).map(([phase, times]) => [
    phase, windowMetrics(report.frames.filter(({ at }) => times.some(([left, right]) => at >= left && at < right)),
      times.reduce((ms, [left, right]) => ms + right - left, 0)),
  ]));
  const startupMs = report.marks?.find(({ name }) => name === 'matisse:full-factory')?.startTime;
  return { ...windowMetrics(report.frames, end - start), recordedSummary: report.summary,
    phaseMetrics, startupMs: Number.isFinite(startupMs) ? round(startupMs) : null,
    startupMarks: report.marks?.filter(({ name }) => name.startsWith('matisse:')),
    gpuSamples: report.gpuMs?.length ?? 0, disjoint: report.disjoint, react: report.react, complexity: report.complexity,
    longTasks: report.tasks?.length, visible: report.browser.visible, visibility: report.visibility,
    browser: report.browser, resources: { first: report.memory[0], last: report.memory.at(-1) },
    workflowError: report.workflowError ?? null, errors: report.errors?.length ?? 0,
    activities: report.activities?.map(({ name, passed, heldBalanced, setupStart, setupEnd, start: steadyStart, end: steadyEnd, cleanupEnd, summary }) => ({
      heldBalanced,
      name, passed, setupStartMs: setupStart - start, setupEndMs: setupEnd - start, steadyStartMs: steadyStart - start,
      steadyEndMs: steadyEnd - start, cleanupEndMs: cleanupEnd - start, summary,
    })) ?? [] };
}

function toCsv(rows) {
  const keys = Object.keys(rows[0]);
  return keys.join(',') + '\n' + rows.map((row) => keys.map((key) =>
    Array.isArray(row[key]) ? row[key].join('x') : row[key] ?? '').join(',')).join('\n') + '\n';
}

function main() {
  fs.mkdirSync(output, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'stability-scenario.json'), path.join(output, 'scenario-manifest.json'));
  const groups = [];
  for (const name of fs.readdirSync(raw, { withFileTypes: true }).filter((dir) => dir.isDirectory()).map(({ name }) => name).sort()) {
    const directory = path.join(raw, name);
    if (!fs.existsSync(path.join(directory, 'schedule.json'))) continue;
    const verdict = fs.existsSync(path.join(directory, 'regression.json')) ? json(path.join(directory, 'regression.json')) : null;
    const cases = [], seriesFor = new Map();
    for (const row of json(path.join(directory, 'schedule.json'))) {
      const { role, size, run } = row;
      const roleDir = role === 'reference' ? path.join(directory, role) : directory;
      const build = json(path.join(roleDir, 'browser.json'));
      const experiment = build.benchmark.command[build.benchmark.command.indexOf('--preset') + 1];
      const file = path.join(roleDir, `${size}-${experiment}-${run}.json.gz`);
      if (!fs.existsSync(file)) {
        cases.push({ ...row, revision: build.buildRevision, completed: false });
        continue;
      }
      const { report, sha256: digest } = readCapture(file);
      const values = series(report);
      const csv = `${name}-${size}-${role}-${run}.csv`;
      fs.writeFileSync(path.join(output, csv), toCsv(values));
      seriesFor.set([size, run, role].join('/'), values);
      cases.push({ ...row, revision: build.buildRevision, buildSha256: build.buildSha256, rawSha256: digest, completed: true, csv,
        rawFile: path.relative(root, file).split(path.sep).join('/'), metrics: evidenceRecord(report) });
    }
    const onset = cases.filter(({ role, completed }) => role === 'candidate' && completed).map(({ size, run }) => {
      const reference = seriesFor.get([size, run, 'reference'].join('/'));
      return { size, run, firstFiveSeconds: reference
        ? alignedOnset(reference, seriesFor.get([size, run, 'candidate'].join('/'))) : null };
    });
    const { chrome, display, machine, benchmark, gpu } = json(path.join(directory, 'browser.json'));
    groups.push({ name, chrome, display, machine, benchmark,
      hardware: { featureStatus: gpu.featureStatus.webgl, renderer: gpu.auxAttributes.glRenderer, driver: gpu.devices[0].driverVersion },
      comparisons: verdict?.comparisons ?? null, failures: verdict?.failures.map(({ role, size, experiment, run, error }) =>
        ({ role, size, experiment, run, reason: error.split('\n')[0] })) ?? [], onset, cases });
  }
  const historical = [
    ['reference', 'perf-extended-reference-1920x1080-extended-1.json.gz'],
    ['candidate', 'perf-extended-vv-repeat-1920x1080-extended-vv-1.json.gz'],
  ].map(([role, file]) => {
    const { report, sha256: digest } = readCapture(path.join(previous, file));
    const metrics = evidenceRecord(report);
    const csv = 'phase6-original-' + role + '.csv';
    fs.writeFileSync(path.join(output, csv), toCsv(series(report)));
    return { role, csv, file: 'artifacts/platform-phase-6/' + file, sha256: digest, metrics };
  });
  write('measurements.json', { schemaVersion: 1, method: 'Callback count divided by actual elapsed wall time. Frame percentiles use nearest rank.',
    onsetMethod: 'First five consecutive aligned one-second buckets with >10% FPS loss and >15% p95 increase, same activity and phase.',
    historical, groups });
}

if (require.main === module) main();
module.exports = { windowMetrics, series, alignedOnset };
