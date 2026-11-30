import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { assertCatalog, coverage, traceability } from '../../client/src/vv/model.js';
import { ASSETS } from '../../client/src/components/assetRegistry.js';
import { evidenceDigest, sha256 as hash } from './evidence-hash.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const archive = 'artifacts/platform-phase-6/';
const browserData = 'client/src/vv/';
const options = process.argv.slice(2);
const commitOption = options.find((arg) => arg.startsWith('--revision='))?.slice(11);
const benchmarkOption = options.find((arg) => arg.startsWith('--benchmark-revision='))?.split('=')[1];
const verify = options.includes('--verify');
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 });
const bytes = (file) => readFileSync(resolve(root, file));
const json = (file) => JSON.parse(bytes(file));
const write = (file, data) => writeFileSync(resolve(root, file), JSON.stringify(data, null, 2) + '\n');
const pair = (en, tr) => ({ en, tr });
const normalize = (value) => value.split(sep).join('/');
const rev = (reference) => String(git('rev-parse', '--verify', '--end-of-options', reference + '^{commit}')).trim();
const src = 'client/src/components/';
const modelInputs = [src + 'UR10eRobot.js', src + 'KawasakiRobot.js', src + 'history/tcpModel.js',
  src + 'OtokarGantryRobot.js', src + 'otokarCableChain.js', 'client/src/pages/DigitalTwin.js'];
const makeRevision = (id, commit, branch, tag) => ({
  id, commit, branch, tag, lockSha256: hash(git('show', commit + ':client/package-lock.json')),
  modelSha256: hash(Buffer.concat([...modelInputs.map((file) => git('show', commit + ':' + file)),
    git('ls-tree', '-r', commit, '--', 'client/public/meshes/ur10e', 'client/public/meshes/bus-inspection',
      'client/public/meshes/kawasaki', 'client/src/meshes/Universal_Robots_ROS2_Description/urdf/ur_macro.xacro')])),
});
const phase51 = makeRevision('REV-PHASE51', rev('56b97c1'), 'platform/critical-performance-recovery', null);
const phase52 = makeRevision('REV-PHASE52', rev('phase-5.2-rc.1'), 'platform/critical-performance-recovery', 'phase-5.2-rc.1');
const phase3 = makeRevision('REV-PHASE3', rev('dd60883'), 'platform/historical-analytics', null);
const phase4 = makeRevision('REV-PHASE4', rev('2603f22'), 'platform/advanced-graphics-xr', null);
const phase5 = makeRevision('REV-PHASE5', rev('3b504ee'), 'platform/industrial-ai-intelligence', null);
const revisions = [phase3, phase4, phase5, phase51, phase52];
const initialPhase6 = makeRevision('REV-PHASE6-INITIAL', rev('939cf7e'), 'platform/verification-validation', null);
revisions.push(initialPhase6);
const implementation = commitOption ? makeRevision('REV-PHASE6', rev(commitOption), 'platform/verification-validation', null) : null;
if (implementation) revisions.push(implementation);
const benchmarked = benchmarkOption ? makeRevision('REV-PHASE6-BENCHMARK', rev(benchmarkOption), 'platform/verification-validation', null) : implementation;
if (benchmarkOption) revisions.push(benchmarked);
const assessedRevision = implementation?.id ?? phase52.id;
const assetIds = new Set(ASSETS.map(({ id }) => id));
const catalog = json(browserData + 'catalog.json');

const allowlist = [
  ['EV-BASE-REPORT', 'Phase 5.2 validation report', 'Faz 5.2 doğrulama raporu', 'browser', 'INCONCLUSIVE', 'artifacts/platform-phase-5.2/validation-report.md', phase52.id],
  ['EV-BASE-BROWSER', 'Phase 5.2 browser checks', 'Faz 5.2 tarayıcı denetimleri', 'browser', 'PASSED', 'artifacts/platform-phase-5.2/validation-report.md', phase52.id],
  ['EV-BASE-GPU', 'Phase 5.1 and 5.2 GPU measurements', 'Faz 5.1 ve 5.2 GPU ölçümleri', 'gpu', 'INCONCLUSIVE', archive + 'archived-performance.json', phase52.id],
  ['EV-CAD-ARCHIVE', 'Display mesh inventory', 'Görüntüleme ağı envanteri', 'cad', 'PASSED', 'artifacts/platform-phase-4/cad-visualization-inventory.json', phase4.id],
  ['EV-CHAIN-ARCHIVE', 'Static carriage-chain screen', 'Statik araba-zincir taraması', 'cad', 'FAILED', 'artifacts/platform-phase-4/cad-cell-collisions-threshold.txt', phase4.id],
  ['EV-HISTORY', 'Historical availability observation', 'Geçmiş veri erişim gözlemi', 'browser', 'INCONCLUSIVE', 'artifacts/platform-phase-3/mongodb-readonly.json', phase3.id],
  ['EV-COPILOT', 'Deterministic Copilot evaluation', 'Belirlenimci Copilot değerlendirmesi', 'software', 'PASSED', 'artifacts/platform-phase-5/evaluation-results.json', phase5.id],
  ['EV-XR', 'Archived IWER emulator results', 'Arşiv IWER emülatörü sonuçları', 'xr-emulator', 'PASSED', 'artifacts/platform-phase-5/webxr.json', phase5.id],
  ['EV-FAULT', 'Synthetic telemetry faults', 'Sentetik telemetri hataları', 'synthetic', 'PASSED', archive + 'synthetic-telemetry.json', 'REV-PHASE6'],
  ['EV-TCP', 'Offline TCP verification', 'Çevrimdışı TCP doğrulaması', 'model', 'PASSED', archive + 'kinematics.json', 'REV-PHASE6'],
  ['EV-CAD', 'Directional display-tier comparisons', 'Yönlü görüntüleme kademesi karşılaştırmaları', 'cad', 'PASSED', archive + 'mesh-fidelity.json', 'REV-PHASE6'],
  ['EV-CHAIN', 'Static and CPU-folded surface measurements', 'Statik ve CPU katlanmış yüzey ölçümleri', 'model', 'INCONCLUSIVE', archive + 'cable-chain.json', initialPhase6.id],
];
const candidateSources = [
  ['EV-TESTS-06', 'Automated regression execution', 'Otomatik regresyon yürütmesi', 'software', 'automated-results.json'],
  ['EV-BROWSER-06', 'Phase 6 desktop and mobile browser execution', 'Faz 6 masaüstü ve mobil tarayıcı yürütmesi', 'browser', 'browser-results.json'],
  ['EV-XR-06', 'Phase 6 XR emulator execution', 'Faz 6 XR emülatörü yürütmesi', 'xr-emulator', 'webxr-results.json'],
  ['EV-GPU-06', 'Phase 6 headed hardware comparisons', 'Faz 6 görünür tarayıcı donanım karşılaştırmaları', 'gpu', 'candidate-performance.json'],
  ['EV-CHAIN-GLSL', 'Per-pose chain intersection and authored GLSL comparison', 'Poz bazında zincir kesişimi ve üretim GLSL karşılaştırması',
    'model', 'cable-chain-classified.json'],
  ['EV-CHAIN-ANGLE', 'Authored chain GLSL comparison on the benchmark renderer', 'Ölçüm çizicisinde zincir GLSL karşılaştırması',
    'model', 'cable-chain-hardware.json'],
];
const executions = [
  ['FAULT', 'TELEMETRY', 'EV-FAULT', 'synthetic-telemetry.mjs', 'PASSED'],
  ['TCP', 'TRANSFORM', 'EV-TCP', 'kinematics.mjs', 'PASSED'],
  ['CAD', 'TRANSFORM', 'EV-CAD', 'mesh-fidelity.mjs', 'PASSED'],
  ['CHAIN', 'TRANSFORM', 'EV-CHAIN', 'cable-chain.mjs', 'INCONCLUSIVE'],
];
const preservedDependencies = {
  FAULT: ['client/src/vv/faults.js', src + 'telemetryQuality.js', src + 'telemetrySchema.js',
    src + 'history/historyAdapter.js', src + 'history/replay.js', src + 'history/recorder.js', src + 'history/recordingFile.js'],
  TCP: ['scripts/otokar/scene_inspection.mjs', ...modelInputs],
  CAD: ['scripts/otokar/glb_geometry.mjs', 'scripts/otokar/scene_inspection.mjs'],
};

function trustedBytes(file) {
  const resolved = realpathSync(resolve(root, file));
  if (normalize(relative(root, resolved)) !== file) throw new Error('Unexpected evidence location: ' + file);
  return readFileSync(resolved);
}

function performanceRecord(directory, filename, revision, label, source, conditions) {
  const meta = json(directory + '/browser.json');
  const sourceBytes = bytes(directory + '/' + filename);
  const raw = JSON.parse(gunzipSync(sourceBytes));
  const { browser, summary, memory, sampleWindowMs } = raw;
  const maximum = (key) => Math.max(...memory.map((row) => row[key]));
  const elapsedMs = sampleWindowMs[1] - sampleWindowMs[0];
  return { id: label, revision, source, sha256: hash(sourceBytes), classification: 'gpu', executedAt: raw.executedAt ?? null,
    conditions: { browser: meta.chrome, renderer: browser.renderer, backend: meta.gpu.auxAttributes.glImplementationParts,
      driver: meta.gpu.devices[0].driverVersion, viewport: browser.viewport, logicalDisplay: meta.display.screen,
      nativeDpr: browser.nativeDpr, renderDpr: browser.dpr, quality: browser.quality ?? 'balanced',
      path: raw.experiment, route: browser.route ?? '/', animation: browser.animation ?? null,
      durationMs: raw.requestedDurationMs ?? conditions ?? meta.durationMs,
      refreshHz: meta.display.refreshHzEstimate, powerSource: meta.powerSource ?? null,
      powerScheme: meta.power?.scheme ?? null, powerOverlay: meta.power?.overlay ?? null,
      hardwareAcceleration: meta.gpu.featureStatus?.webgl ?? null, buildSha256: meta.buildSha256 ?? null,
      charging: meta.power?.charge ?? null, batteryPercent: meta.power?.percent ?? null,
      background: meta.power?.background ?? [] },
    drawingBuffer: browser.drawingBuffer, averageFps: summary.averageFps, medianFps: summary.medianFps,
    p50: summary.ms.p50, p95: summary.ms.p95, p99: summary.ms.p99, longFrames: summary.over['100'],
    longFramesPerMinute: summary.over['100'] * 60000 / elapsedMs,
    drawCalls: summary.calls, shadowDrawCalls: summary.passes.shadow?.calls ?? null, gpuMedianMs: summary.gpuMs?.p50 ?? null,
    mainThreadLongTasks: raw.tasks?.length ?? null,
    geometries: maximum('geometries'), textures: maximum('textures'),
    resources: { first: memory[0], last: memory.at(-1) }, canvasCommits: raw.react.canvasCommits,
    sampledDurationMs: elapsedMs,
    activities: raw.activities?.map(({ name, passed, summary: result }) => ({ name, passed,
      averageFps: passed ? result?.averageFps : null, p95: passed ? result?.ms?.p95 : null })) ?? [],
    pageErrorCount: raw.errors?.length ?? 0,
    vvModuleLoaded: raw.marks?.some(({ name }) => name === 'matisse:vv-module') ?? false,
    validWorkflow: !raw.errors?.length && !raw.workflowError && !raw.activities?.some(({ passed }) => !passed),
  };
}

if (options.includes('--capture-current')) {
  if (!implementation) throw new Error('Supply the tested implementation revision');
  const presetFolders = ['interleaved', 'extended-vv', 'extended-vv-repeat', 'vv-closed', 'vv-overview', 'vv-requirements', 'vv-traceability',
    'vv-evidence', 'vv-reports', 'vv-copilot', 'vv-workflows', 'interleaved-repeat', 'vv-workflows-repeat', 'extended-reference',
    'interleaved-engineering', 'interleaved-engineering-repeat'];
  const groups = [], captures = [];
  function collect(directory, key, revision, role) {
    if (!existsSync(resolve(root, directory, 'browser.json'))) return;
    for (const filename of readdirSync(resolve(root, directory))) {
      const match = /^(\d+x\d+)-[\w-]+-(\d+)\.json\.gz$/.exec(filename);
      if (!match) continue;
      const id = ['PERF', role, key.toUpperCase(), match[1].toUpperCase(), match[2]].join('-');
      const capture = performanceRecord(directory, filename, revision, id, (role === 'REF' ? 'Phase 5.2 ' : 'Phase 6 ') + key);
      if (['extended-reference', 'extended-vv-repeat'].includes(key)) {
        capture.reference = archive + 'perf-' + key + '-' + filename;
        writeFileSync(resolve(root, capture.reference), bytes(directory + '/' + filename));
      }
      captures.push(capture);
    }
  }
  const previousDesktop = '.tmp/phase6/perf-desktop';
  if (existsSync(resolve(root, previousDesktop, 'regression.json'))) {
    const report = json(previousDesktop + '/regression.json');
    groups.push({ preset: 'interrupted-desktop', scope: 'diagnostic',
      limitation: 'Battery power at approximately 15 percent was reported after this session. Sample-level power was not captured.',
      comparisons: Object.fromEntries(Object.entries(report.comparisons).map(([size, { status, regressions, breaches }]) =>
        [size, { status, regressions, breaches }])) });
    collect(previousDesktop, 'interrupted-desktop', initialPhase6.id, 'VV');
  }
  for (const preset of presetFolders) {
    const directory = '.tmp/phase6/ac-' + preset;
    if (!existsSync(resolve(root, directory, 'regression.json'))) continue;
    const report = json(directory + '/regression.json');
    groups.push({ preset, schedule: report.schedule, completeReferenceSequence: report.schedule?.some(({ role }) => role === 'reference')
      ? !report.failures.some(({ role }) => role === 'reference') : null,
      failures: report.failures.map(({ role, size, run, error }) => ({ role, size, run,
      reason: error?.split(/\r?\n/)[0] })),
      comparisons: Object.fromEntries(Object.entries(report.comparisons).map(([size, result]) =>
      [size, { status: result.status, regressions: result.regressions, breaches: result.breaches, references: result.references,
        growth: result.readings.map(({ growth }) => growth) }])) });
    collect(directory, preset, preset === 'extended-reference' ? phase52.id : benchmarked.id,
      preset === 'extended-reference' ? 'REF' : 'VV');
    if (preset.startsWith('interleaved')) collect(directory + '/reference', preset, phase52.id, 'REF');
  }
  const required = ['interleaved', 'vv-workflows'];
  const decided = required.map((preset) => groups.findLast((group) => [preset, preset + '-repeat'].includes(group.preset)));
  const matchedDesktop = decided.every((group) => ['1920x1080', '2250x958'].every((size) => group?.comparisons[size]?.status === 'pass'));
  const longRun = groups.findLast(({ preset }) => ['extended-vv', 'extended-vv-repeat'].includes(preset));
  const verified = matchedDesktop && longRun?.comparisons['1920x1080']?.status === 'pass';
  write(archive + 'candidate-performance.json', { schemaVersion: 1, executedAt: new Date().toISOString(), revision: benchmarked.commit,
    status: verified ? 'PASSED' : 'INCONCLUSIVE', conditions: { os: 'Windows', build: 'CRA production / headed Chrome' },
    matchedDesktop, groups, captures });
}

if (implementation) {
  for (const [id, en, tr, classification, filename] of candidateSources) {
    if (!existsSync(resolve(root, archive, filename))) continue;
    const observed = json(archive + filename);
    allowlist.push([id, en, tr, classification, observed.status, archive + filename, implementation.id]);
  }
}
if (options.includes('--capture-archive')) {
  const captures = [
    performanceRecord('artifacts/platform-phase-5.1/stage2', '1920x1080-default-2.json.gz', phase51.id, 'PERF-51-HD-2',
      'Phase 5.1 stage2 desktop run 2'),
  ];
  const desktop = '.tmp/phase52/repeat-desktop-set';
  for (const viewport of ['1920x1080', '2250x958']) {
    for (let index = 1; index <= 3; index++) {
      const name = viewport + '-default-' + index + '.json.gz';
      if (existsSync(resolve(root, desktop, name))) captures.push(performanceRecord(desktop, name, phase52.id,
        'PERF-52-' + viewport.toUpperCase() + '-' + index, 'Phase 5.2 desktop repeat'));
    }
  }
  const extended = '.tmp/phase52/final-extended';
  const extendedFile = '1920x1080-extended-1.json.gz';
  if (existsSync(resolve(root, extended, extendedFile))) captures.push(performanceRecord(extended, extendedFile,
    phase52.id, 'PERF-52-EXTENDED', 'Phase 5.2 ten-minute extended run', 600000));
  write(archive + 'archived-performance.json', { schemaVersion: 1, captures });
}

const evidence = allowlist.filter((entry) => entry[6] !== 'REV-PHASE6' || implementation)
  .map(([id, en, tr, classification, status, reference, revision]) => {
    const buffer = trustedBytes(reference);
    const createdAt = reference.startsWith(archive) && reference.endsWith('.json')
      ? JSON.parse(buffer).executedAt ?? null : null;
    return { id, title: pair(en, tr), classification, status, access: 'APPROVED_METADATA', reference,
      sha256: evidenceDigest(reference, buffer), createdAt, revision };
  });
const archived = (id, caseId, experimentId) => ({
  id: 'RUN-ARCH-' + caseId, caseId: 'CASE-' + caseId, experimentId: 'EXP-' + experimentId,
  revision: phase52.id, classification: 'browser', status: 'PASSED', evidence: [id],
  archived: true, executedAt: null, fixtureSha256: evidence.find((item) => item.id === id).sha256,
  command: 'See Phase 5.2 validation report', environment: { os: 'Windows', build: 'CRA production' }, repetitions: 1,
  limitation: 'Archived report retains scope and manual acceptance limitations.',
});
const runs = [
  ...['ASSET', 'CAMERA', 'ENGINEERING'].map((key) => archived('EV-BASE-BROWSER', key, 'INTERACTION')),
  archived('EV-BASE-BROWSER', 'QUALITY', 'RENDER'),
  archived('EV-BASE-BROWSER', 'HISTORY', 'REPLAY'),
];
if (implementation) {
  for (const [caseKey, experiment, id, script, status] of executions) {
    const item = evidence.find((entry) => entry.id === id);
    const observed = json(item.reference);
    if (status === 'PASSED' && (observed.cases?.some((entry) => entry.status !== 'PASSED')
      || observed.robots?.some((entry) => !Number.isFinite(entry.maximumErrorMm) || entry.maximumErrorMm > observed.toleranceMm))) {
      throw new Error('Failed evidence cannot be published as passed');
    }
    if (preservedDependencies[caseKey]) {
      const dependencies = ['scripts/vv/' + script, ...preservedDependencies[caseKey]];
      const unchanged = dependencies.every((file) =>
        hash(git('show', initialPhase6.commit + ':' + file)) === hash(git('show', implementation.commit + ':' + file)));
      const sameAssets = caseKey === 'FAULT' || initialPhase6.modelSha256 === implementation.modelSha256;
      if (!unchanged || !sameAssets) throw new Error('Re-execute changed model or fixture: ' + caseKey);
    }
    runs.push({ id: 'RUN-06-' + caseKey, caseId: 'CASE-' + caseKey, experimentId: 'EXP-' + experiment,
      status, evidence: [id], revision: item.revision, classification: item.classification,
      originRevision: initialPhase6.id, carriedForward: item.revision !== initialPhase6.id,
      executedAt: observed.executedAt, fixtureSha256: hash(git('show', initialPhase6.commit + ':scripts/vv/' + script)),
      command: 'node scripts/vv/' + script, environment: { os: 'win32', build: 'offline Node.js v24.17.0' },
      repetitions: 1, limitation: observed.scope ?? observed.note ?? 'Versioned approved fixture or display model.' });
  }
  const outcomes = [
    ['EV-TESTS-06', ['INTEGRITY', 'COPILOT', 'ACTIONS'], ['AUDIT', 'RETRIEVAL', 'RETRIEVAL'], 'node scripts/vv/verify.mjs'],
    ['EV-BROWSER-06', ['ASSET', 'CAMERA', 'ENGINEERING', 'QUALITY', 'HISTORY', 'VV-BROWSER'],
      ['INTERACTION', 'INTERACTION', 'INTERACTION', 'RENDER', 'REPLAY', 'INTERACTION'], 'Existing browser suites and node scripts/vv/browser.cjs'],
    ['EV-XR-06', ['XR'], ['XR'], 'node scripts/platform-browser-check.cjs xr spatial phase5'],
  ];
  for (const [id, keys, experiments, command] of outcomes) {
    const item = evidence.find((entry) => entry.id === id);
    if (!item) continue;
    const actual = json(item.reference);
    keys.forEach((key, index) => runs.push({
      id: 'RUN-06-' + key, caseId: 'CASE-' + key, experimentId: 'EXP-' + experiments[index], status: item.status,
      evidence: [id], revision: implementation.id, classification: item.classification, executedAt: actual.executedAt,
      fixtureSha256: item.sha256, command, environment: actual.environment ?? actual.conditions,
      repetitions: id === 'EV-GPU-06' ? 2 : 1, ...(actual.testCount != null && { testCount: actual.testCount }),
    }));
  }
  const gpuEvidence = evidence.find(({ id }) => id === 'EV-GPU-06');
  if (gpuEvidence) {
    const actual = json(gpuEvidence.reference);
    runs.push({ id: 'RUN-06-GPU', caseId: 'CASE-GPU', experimentId: 'EXP-RENDER', status: gpuEvidence.status,
      evidence: [gpuEvidence.id], revision: implementation.id, classification: gpuEvidence.classification,
      originRevision: benchmarked.id, executedAt: actual.executedAt, fixtureSha256: gpuEvidence.sha256,
      command: 'node scripts/profile-runtime.cjs --preset desktop / vv-workflows / extended-vv',
      environment: actual.conditions, repetitions: 2 });
  }
  for (const [evidenceId, runId, flag] of [['EV-CHAIN-GLSL', 'RUN-06-CHAIN-GLSL', '--shader'],
    ['EV-CHAIN-ANGLE', 'RUN-06-CHAIN-ANGLE', '--shader-hardware']]) {
    const item = evidence.find(({ id }) => id === evidenceId);
    if (!item) continue;
    const observed = json(item.reference);
    runs.push({ id: runId, caseId: 'CASE-CHAIN', experimentId: 'EXP-TRANSFORM',
      status: item.status, evidence: [item.id], revision: implementation.id, classification: 'model',
      executedAt: observed.executedAt, fixtureSha256: item.sha256, supersedes: 'RUN-06-CHAIN',
      command: 'node scripts/vv/cable-chain.mjs ' + flag, repetitions: 1,
      environment: { os: 'win32', build: 'offline Node.js and Chrome WebGL2', renderer: observed.shaderEquivalence?.renderer ?? null } });
  }
}
const classifiedChain = implementation && evidence.find(({ id }) => id === 'EV-CHAIN-GLSL');
const hardwareChain = implementation && evidence.find(({ id }) => id === 'EV-CHAIN-ANGLE');
const modelResults = implementation ? {
  kinematics: json(archive + 'kinematics.json').robots.map(({ id, maximumErrorMm, axes, runs }) =>
    ({ asset: id, maximumErrorMm, axes, poses: runs.length, evidence: 'EV-TCP' })),
  fidelity: { sourceCadStatus: 'BLOCKED', evidence: 'EV-CAD', chainEvidence: classifiedChain?.id ?? 'EV-CHAIN',
    chainHardwareEvidence: hardwareChain?.id ?? null,
    pairs: json(archive + 'mesh-fidelity.json').pairs.map(({ reference, derived, referenceToDerived, derivedToReference }) =>
      ({ reference: reference.identity, derived: derived.identity, referenceToDerived, derivedToReference })),
    chain: ((info) => ({ staticBelowThreshold: info.staticBelowThreshold, foldedBelowThreshold: info.foldedBelowThreshold,
      thresholdMm: info.thresholdMm, status: info.status, shaderEquivalence: info.shaderEquivalence ?? null }))(
      json(classifiedChain?.reference ?? archive + 'cable-chain.json')),
  },
} : null;
const recent = implementation && existsSync(resolve(root, archive, 'candidate-performance.json'))
  ? json(archive + 'candidate-performance.json').captures : [];
const manifest = { schemaVersion: 1, assessedRevision, revisions, evidence, runs, models: modelResults,
  performance: [...json(archive + 'archived-performance.json').captures, ...recent] };
assertCatalog(catalog, manifest, assetIds);
if (verify) {
  const stored = json(browserData + 'approved.json');
  if (JSON.stringify(stored) !== JSON.stringify(manifest)) throw new Error('Approved manifest differs from the reviewed inputs');
  const browserResults = evidence.find(({ id }) => id === 'EV-BROWSER-06');
  for (const { reference, sha256 } of [...(browserResults ? json(browserResults.reference).captures ?? [] : []),
    ...recent.filter((capture) => capture.reference)]) {
    if (!reference.startsWith(archive) || evidenceDigest(reference, trustedBytes(reference)) !== sha256) {
      throw new Error('Supplementary capture integrity mismatch: ' + reference);
    }
  }
} else {
  mkdirSync(resolve(root, archive), { recursive: true });
  write(browserData + 'approved.json', manifest);
  write(archive + 'evidence-inventory.json', { schemaVersion: 1, evidence });
  write(archive + 'experiment-runs.json', { schemaVersion: 1, assessedRevision, revisions, runs });
  const rows = traceability(catalog, manifest);
  write(archive + 'traceability.json', { schemaVersion: 1, assessedRevision, coverage: coverage(rows),
    requirements: rows.map(({ id, title, origin, component, assets, verificationStatus, validationStatus, missingEvidence, outcomes }) => ({
      id, title, origin, component, assets, verificationStatus, validationStatus, missingEvidence,
      cases: outcomes.map(({ id: caseId, classification, status, latest, history }) => ({
        caseId, classification, status, evidence: latest?.evidence ?? [], runs: history.map(({ id: runId, revision }) => ({ runId, revision })),
      })),
    })) });
}
