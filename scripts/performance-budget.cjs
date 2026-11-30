const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const budget = require('./performance-budget.json');

function rendererClass(renderer) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render|warp/i.test(renderer)) return 'software';
  if (/intel|nvidia|amd|radeon|apple|adreno|mali|powervr/i.test(renderer)) return 'hardware';
  return 'unknown';
}

function readReference(directory, experiment, size) {
  const names = fs.readdirSync(directory).filter((name) =>
    new RegExp('^' + size + '-' + experiment + '-[1-9][0-9]*\\.json\\.gz$').test(name));
  if (!names.length) return [];
  const metadata = JSON.parse(fs.readFileSync(path.join(directory, 'browser.json'), 'utf8'));
  return names.map((name) => ({
    report: JSON.parse(gunzipSync(fs.readFileSync(path.join(directory, name)))),
    metadata,
    source: path.relative(path.resolve(__dirname, '..'), path.join(directory, name)).split(path.sep).join('/'),
  }));
}

function conditions(report, metadata) {
  const browser = report.browser;
  return {
    rendererClass: rendererClass(browser.renderer),
    renderer: browser.renderer,
    driverRenderer: metadata.gpu?.auxAttributes?.glRenderer,
    browser: metadata.chrome,
    display: [metadata.display?.nativeDpr, metadata.display?.screen, metadata.display?.refreshHzEstimate],
    viewport: browser.viewport,
    nativeDpr: browser.nativeDpr,
    quality: browser.quality ?? (report.experiment === 'performance' ? 'performance' : 'balanced'),
    route: browser.route ?? '/',
    frameloop: browser.frameloop ?? 'always',
    animation: browser.animation ?? 'normal',
    seconds: report.requestedDurationMs ?? (report.experiment === 'extended' ? 600000 : metadata.durationMs),
    experiment: report.experiment,
    ...(report.scheduled && { fixture: metadata.benchmark?.fixtureSha256, lightweight: report.lightweight }),
    recorded: Boolean(metadata.record),
    traced: Boolean(report.traced),
    disabled: report.disabled,
  };
}

function valid(report) {
  return report.summary?.calls?.max > 0 && report.browser.visible && !report.errors?.length
    && !report.workflowError && !report.visibility?.some(([, state]) => state !== 'visible')
    && !report.activities?.some(({ passed, start, end }) =>
      !passed || start < report.sampleWindowMs[0] || end > report.sampleWindowMs[1])
    && report.browser.viewport.every((dimension, axis) => dimension === report.browser.canvasCss[axis]);
}

function metrics(report) {
  const { summary, browser, memory, sampleWindowMs, react } = report;
  const peak = (key) => Math.max(...memory.map((entry) => entry[key]).filter(Number.isFinite));
  const pixels = (key) => Math.max(...[browser, ...memory].map((entry) =>
    entry[key] ? entry[key][0] * entry[key][1] : 0));
  const intervals = report.frames.slice(1);
  const longFrames = intervals.filter(({ ms }) => ms > budget.longFrameMs);
  const sessionMs = sampleWindowMs[1] - sampleWindowMs[0];
  const high = report.activities?.find(({ name }) => name === 'quality-high');
  const expensiveStart = high?.heldBalanced ? null : report.activities?.find(({ name }) => name === 'tour')?.end;
  const expensiveEnd = report.activities?.find(({ name }) => name === 'quality-balanced')?.start;
  const includesQualityCycle = Number.isFinite(expensiveStart) && Number.isFinite(expensiveEnd) && expensiveEnd > expensiveStart;
  const longFramesOutsideQualityCycle = includesQualityCycle ? longFrames.filter(({ at }) =>
    at + sampleWindowMs[0] < expensiveStart || at + sampleWindowMs[0] > expensiveEnd).length : longFrames.length;
  const timeOutsideQualityCycle = includesQualityCycle ? sessionMs - (expensiveEnd - expensiveStart) : sessionMs;
  return {
    averageFps: summary.averageFps,
    medianFps: summary.medianFps,
    frameP50Ms: summary.ms.p50,
    frameP95Ms: summary.ms.p95,
    frameP99Ms: summary.ms.p99,
    longFrames: longFrames.length,
    longFramesPerMinute: longFrames.length * 60000 / sessionMs,
    longFramesOutsideQualityCycle,
    longFramesOutsideQualityCyclePerMinute: longFramesOutsideQualityCycle * 60000 / timeOutsideQualityCycle,
    drawCallsMedian: summary.calls.p50,
    drawCallsMean: summary.calls.average,
    drawCallsMax: summary.calls.max,
    shadowCallsP95: summary.passes.shadow?.calls?.p95 ?? 0,
    gpuMedianMs: summary.gpuMs?.p50 ?? null,
    geometries: peak('geometries'),
    textures: peak('textures'),
    drawingBufferPixels: pixels('drawingBuffer'),
    composerPixels: report.experiment !== 'extended' || report.dynamicComposerSampling ? pixels('composerBuffer') : null,
    canvasCommits: react.canvasCommits,
    mainThreadLongTasks: report.tasks?.length ?? 0,
    ...report.complexity,
  };
}

function resourceGrowth(report) {
  // Compare lower envelopes after warm-up so a single GC cycle or a lazy asset load
  // during the interactive part of the extended workflow does not look like a leak.
  const lastActivity = report.activities?.at(-1);
  const end = report.sampleWindowMs[1] - report.sampleWindowMs[0];
  const start = Math.max(end / 2, (lastActivity?.end ?? report.sampleWindowMs[0]) - report.sampleWindowMs[0]);
  const windowMs = (end - start) / 3;
  if (windowMs < budget.growth.minimumWindowMs) return null;
  const windows = [[], [], []];
  for (const sample of report.memory) {
    if (sample.at >= start) windows[Math.min(2, Math.floor((sample.at - start) / windowMs))].push(sample);
  }
  if (windows.some((window) => window.length < 3)) return null;
  const result = {};
  for (const key of ['geometries', 'textures', 'programs', 'jsHeap']) {
    const floors = windows.map((window) => Math.min(...window.map((entry) => entry[key]).filter(Number.isFinite)));
    if (!floors.every(Number.isFinite)) continue;
    const growth = floors[2] - floors[0];
    const limit = key === 'jsHeap' ? Math.max(budget.growth.heapBytes, floors[0] * budget.growth.heapFraction)
      : budget.growth[key];
    result[key] = { floors, growth, limit, sustained: floors[0] < floors[1] && floors[1] < floors[2] && growth > limit };
  }
  return result;
}

function evaluate({ reports, references, metadata, compare, compareAgainst, expectedRuns = reports.length }) {
  const usable = reports.filter(valid);
  const readings = usable.map((report) => ({
    conditions: conditions(report, metadata), metrics: metrics(report), growth: resourceGrowth(report),
  }));
  const referenceMatches = readings.map((reading) => references.filter(({ report, metadata: referenceMetadata }) =>
    valid(report) && !reading.conditions.recorded && !reading.conditions.traced
    && reading.conditions.rendererClass !== 'unknown' && reading.conditions.driverRenderer
    && (!referenceMetadata.machine || JSON.stringify(referenceMetadata.machine) === JSON.stringify(metadata.machine))
    && ((!metadata.requirePower && !referenceMetadata.powerSource) || referenceMetadata.powerSource === metadata.powerSource)
    && ((!metadata.requirePower && !referenceMetadata.power?.scheme) || referenceMetadata.power?.scheme === metadata.power?.scheme)
    && ((!metadata.requirePower && referenceMetadata.power?.overlay == null) || referenceMetadata.power?.overlay === metadata.power?.overlay)
    && JSON.stringify({ ...reading.conditions, experiment: compareAgainst ?? reading.conditions.experiment })
      === JSON.stringify(conditions(report, referenceMetadata))));
  const breaches = readings.map(({ metrics: values, growth }, index) => {
    const matched = referenceMatches[index].map(({ report }) => metrics(report));
    const warnings = [];
    if (readings[index].conditions.experiment !== 'engineering' && values.monitorTextureCount < budget.minimumMonitorTextures) {
      warnings.push({ key: 'monitorTextureCount', value: values.monitorTextureCount, minimum: budget.minimumMonitorTextures,
        structural: true });
    }
    for (const [key, limit] of Object.entries(budget.complexity)) {
      if (key === 'defaultClearcoatMaterials' && ['high', 'ultra'].includes(readings[index].conditions.quality)) continue;
      if (values[key] > limit) warnings.push({ key, value: values[key], limit, structural: true });
    }
    for (const [key, value] of Object.entries(growth ?? {})) {
      if (value.sustained) warnings.push({ key: key + 'Growth', value: value.growth, limit: value.limit });
    }
    if (compare && matched.length === 0 && values.longFramesOutsideQualityCycle >= budget.unmatchedLongFrames.minimumCount
        && values.longFramesOutsideQualityCyclePerMinute > budget.unmatchedLongFrames.perMinute) {
      warnings.push({ key: 'longFramesOutsideQualityCyclePerMinute',
        value: values.longFramesOutsideQualityCyclePerMinute, limit: budget.unmatchedLongFrames.perMinute });
    }
    for (const [key, threshold] of Object.entries({ ...budget.relative, ...budget.absolute })) {
      const valuesAtBaseline = matched.map((entry) => entry[key]).filter(Number.isFinite);
      if (!compare || !valuesAtBaseline.length || !Number.isFinite(values[key])) continue;
      const badLow = threshold < 0;
      const worst = badLow ? Math.min(...valuesAtBaseline) : Math.max(...valuesAtBaseline);
      const limit = Object.hasOwn(budget.relative, key) ? worst * (1 + threshold) : worst + threshold;
      if (badLow ? values[key] < limit : values[key] > limit) {
        warnings.push({ key, value: values[key], limit, baselineSamples: valuesAtBaseline.length,
          baselineRange: [Math.min(...valuesAtBaseline), Math.max(...valuesAtBaseline)] });
      }
    }
    return warnings;
  });
  const keys = [...new Set(breaches.flat().map(({ key }) => key))];
  const regressions = keys.filter((key) => {
    const exceeded = breaches.flatMap((entries) => entries.filter((entry) => entry.key === key));
    const supported = exceeded.filter(({ baselineSamples }) =>
      baselineSamples === undefined || baselineSamples >= budget.minimumMatchingRuns);
    return exceeded.some(({ structural }) => structural)
      || (supported.length >= budget.minimumMatchingRuns && supported.length > readings.length / 2);
  });
  const status = !usable.length || usable.length !== expectedRuns ? 'invalid'
    : regressions.length ? 'regression'
    : !compare ? 'smoke'
    : referenceMatches.some((matches) => !matches.length) ? 'unmatched'
    : keys.length || readings.length < budget.minimumMatchingRuns
      || readings.some(({ conditions, growth }) => ['extended', 'extended-vv', 'common-long', 'common-balanced'].includes(conditions.experiment) && !growth)
      || referenceMatches.some((matches) => matches.length < budget.minimumMatchingRuns) ? 'provisional'
    : 'pass';
  return { status, regressions, breaches, readings,
    references: referenceMatches.map((matches) => matches.map(({ source }) => source)) };
}

module.exports = { budget, evaluate, readReference, rendererClass };
