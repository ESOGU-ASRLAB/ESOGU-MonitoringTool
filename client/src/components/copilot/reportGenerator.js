import { ASSETS, ASSET_CELLS, assetName } from '../assetRegistry.js';
import {
  DATA_CLASSIFICATIONS,
  KNOWN_LIMITATIONS,
  PHASE4_PERFORMANCE_SUMMARY,
  VALIDATION_EVIDENCE,
} from './knowledgeGraph.js';
import { analyzeTelemetryIntelligence } from './telemetryIntelligence.js';

export const REPORT_CATEGORIES = Object.freeze([
  { id: 'asset-inventory', en: 'Asset inventory report', tr: 'Varlık envanter raporu' },
  { id: 'telemetry-session', en: 'Telemetry session report', tr: 'Telemetri oturum raporu' },
  { id: 'historical-replay', en: 'Historical replay report', tr: 'Geçmiş tekrar oynatma raporu' },
  { id: 'data-quality', en: 'Data-quality report', tr: 'Veri kalitesi raporu' },
  { id: 'rendering-performance', en: 'Rendering performance report', tr: 'Render performans raporu' },
  { id: 'software-validation', en: 'Software validation report', tr: 'Yazılım doğrulama raporu' },
  { id: 'research-limitations', en: 'Research limitations report', tr: 'Araştırma sınırları raporu' },
]);

let reportCounter = 0;

/**
 * Generates a deterministic, evidence-based local engineering report.
 * Measured numbers come strictly from deterministic application state & verified artifacts.
 */
export function generateEngineeringReport(category, runtime = {}, { language = 'en', revision = '2603f22' } = {}) {
  const meta = REPORT_CATEGORIES.find((c) => c.id === category);
  if (!meta) throw new Error(`Unsupported report category: ${String(category)}`);
  const tr = language === 'tr';
  const createdAt = new Date().toISOString();
  const reportId = `MATISSE-RPT-${category.toUpperCase()}-${createdAt.slice(0, 10).replace(/-/g, '')}-${String(++reportCounter).padStart(3, '0')}`;

  const intel = analyzeTelemetryIntelligence({
    feeds: runtime.feeds,
    history: runtime.history,
    samples: runtime.samples,
  });

  const limitations = KNOWN_LIMITATIONS.map((item) => (tr ? item.tr : item.en));
  const confidentialityNotice = tr
    ? 'Bu rapor yalnızca yerel olarak oluşturulmuştur ve dışarı gönderilmez. Gizli kaynak CAD veya kısıtlı proje görüntülerini yetkisiz paylaşmayın.'
    : 'Generated locally only; no automatic upload or transmission occurs. Do not share confidential CAD or restricted project views without authorization.';

  let dataSource = 'MATISSE Registry & Local Evidence';
  let dataClassification = DATA_CLASSIFICATIONS.DOCUMENTATION;
  let reportingPeriod = `Snapshot at ${createdAt}`;
  let metrics = {};
  let evidence = [];

  switch (category) {
    case 'asset-inventory':
      dataSource = 'client/src/components/assetRegistry.js + knowledgeGraph.js';
      dataClassification = DATA_CLASSIFICATIONS.DOCUMENTATION;
      metrics = {
        workcellCount: ASSET_CELLS.length,
        registeredAssetCount: ASSETS.length,
        physicalTelemetryAssets: ASSETS.filter((a) => a.source === 'physical').length,
        simulatedAssets: ASSETS.filter((a) => a.source === 'simulation').length,
        workcells: ASSET_CELLS.map((cell) => ({
          id: cell.id,
          label: tr ? cell.tr : cell.label,
          assetCount: cell.assets.length,
          assets: cell.assets.map((a) => ({ id: a.id, name: assetName(a, language), kind: a.kind, source: a.source })),
        })),
      };
      evidence = [
        { sourcePath: 'client/src/components/assetRegistry.js', note: '6 workcells, 24 registered assets' },
        { sourcePath: 'docs/platform-engineering.md', note: 'Phase 1 baseline & registry inventory' },
      ];
      break;

    case 'telemetry-session':
      dataSource = 'Browser Telemetry Store (MongoDB Atlas via SSE)';
      dataClassification = intel.robots.ur10e.status === 'live' || intel.robots.kawasaki.status === 'live'
        ? DATA_CLASSIFICATIONS.LIVE_TELEMETRY
        : intel.robots.ur10e.status === 'stale' || intel.robots.kawasaki.status === 'stale'
          ? DATA_CLASSIFICATIONS.STALE_TELEMETRY
          : DATA_CLASSIFICATIONS.UNAVAILABLE;
      metrics = {
        robots: intel.robots,
        observations: intel.observations,
        communicationCaveat: tr ? intel.communicationCaveat.tr : intel.communicationCaveat.en,
      };
      evidence = [
        { sourcePath: 'client/src/components/telemetryStream.js', note: 'Live SSE client state snapshot' },
        { sourcePath: 'artifacts/platform-phase-3/mongodb-readonly.json', note: 'Atlas singleton latest-document probe' },
      ];
      break;

    case 'historical-replay': {
      const ds = runtime.history?.dataset || null;
      dataSource = ds === 'live-session'
        ? 'Local browser SSE session recording'
        : ds === 'imported'
          ? 'Imported JSON recording (declared provenance)'
          : ds === 'synthetic-demo'
            ? 'Labeled synthetic demonstration recording'
            : 'No recording dataset loaded (production archive unavailable)';
      dataClassification = ds === 'live-session'
        ? DATA_CLASSIFICATIONS.RECORDED_SESSION
        : ds === 'imported'
          ? DATA_CLASSIFICATIONS.IMPORTED_RECORDING
          : ds === 'synthetic-demo'
            ? DATA_CLASSIFICATIONS.SIMULATION
            : DATA_CLASSIFICATIONS.UNAVAILABLE;
      const range = runtime.history?.range;
      reportingPeriod = range
        ? `${new Date(range.start).toISOString()} .. ${new Date(range.end).toISOString()}`
        : `No active replay window (${createdAt})`;
      metrics = {
        activeMode: runtime.history?.mode ?? runtime.dataMode ?? 'unavailable',
        datasetKind: ds,
        sampleCount: intel.sampleCount,
        replayCursorUtc: Number.isFinite(runtime.history?.replayTimestamp)
          ? new Date(runtime.history.replayTimestamp).toISOString()
          : null,
        deterministicAnalysis: intel.deterministicAnalysis,
        exploratoryDeviations: intel.exploratoryDeviations,
      };
      evidence = [
        { sourcePath: 'docs/platform-phase-3.md', note: 'Independent replay clock & TCP calculation specification' },
        { sourcePath: 'artifacts/platform-phase-3/mongodb-readonly.json', note: 'Production archive blocked evidence' },
      ];
      break;
    }

    case 'data-quality':
      dataSource = 'Session Telemetry Observations & Recording Quality Counters';
      dataClassification = intel.recordingQuality ? DATA_CLASSIFICATIONS.RECORDED_SESSION : DATA_CLASSIFICATIONS.UNAVAILABLE;
      metrics = {
        recordingQuality: intel.recordingQuality ?? {
          note: tr ? 'Bu oturumda kayıt gözlemi henüz başlatılmadı.' : 'No recording observations captured in this session yet.',
        },
        robots: intel.robots,
        deterministicGaps: intel.deterministicAnalysis?.gaps ?? null,
        frequencyDistributionHz: intel.deterministicAnalysis?.frequency ?? null,
      };
      evidence = [
        { sourcePath: 'client/src/components/history/recorder.js', note: 'Accepted/rejected/duplicate/out-of-order/gap accounting' },
        { sourcePath: 'docs/platform-phase-3.md', note: 'Phase 3 data-quality definitions' },
      ];
      break;

    case 'rendering-performance':
      dataSource = 'artifacts/platform-phase-4/benchmark-summary.json';
      dataClassification = DATA_CLASSIFICATIONS.DOCUMENTATION;
      reportingPeriod = 'Phase 4 Repeatable Benchmark Suite (5x Intel Arc 140V + 3x SwiftShader)';
      metrics = {
        ...PHASE4_PERFORMANCE_SUMMARY,
        activeClientQuality: runtime.quality || 'balanced',
      };
      evidence = [
        { sourcePath: 'artifacts/platform-phase-4/benchmark-summary.json', note: 'Median/min/max hardware GPU and separate SwiftShader runs' },
        { sourcePath: 'docs/platform-phase-4.md', note: 'Draw-call, geometry, VRAM, and progressive-loading analysis' },
      ];
      break;

    case 'software-validation':
      dataSource = 'artifacts/platform-phase-4/test-results.txt & CAD/WebXR artifacts';
      dataClassification = DATA_CLASSIFICATIONS.DOCUMENTATION;
      metrics = {
        verifiedEvidence: VALIDATION_EVIDENCE.map((ev) => ({
          id: ev.id,
          phase: ev.phase,
          status: ev.status,
          summary: tr ? ev.summaryTr : ev.summaryEn,
          sourcePath: ev.sourcePath,
        })),
      };
      evidence = VALIDATION_EVIDENCE.map((ev) => ({ sourcePath: ev.sourcePath, note: ev.status }));
      break;

    case 'research-limitations':
      dataSource = 'MATISSE Phase 1–5 Research Integrity Register';
      dataClassification = DATA_CLASSIFICATIONS.UNVERIFIED;
      metrics = {
        limitationCount: KNOWN_LIMITATIONS.length,
        items: KNOWN_LIMITATIONS.map((item) => ({ id: item.id, description: tr ? item.tr : item.en })),
      };
      evidence = [
        { sourcePath: 'docs/platform-phase-3.md', note: 'Atlas singleton document & TCP calibration limits' },
        { sourcePath: 'docs/platform-phase-4.md', note: 'Single-laptop GPU, emulator-only XR, and static CAD chain limits' },
      ];
      break;

    default:
      break;
  }

  return {
    reportId,
    title: tr ? meta.tr : meta.en,
    category,
    language,
    createdAt,
    projectRevision: revision,
    dataSource,
    reportingPeriod,
    dataClassification,
    metrics,
    evidence,
    limitations,
    confidentialityNotice,
  };
}

export function formatReportJson(report) {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function formatReportMarkdown(report) {
  const tr = report.language === 'tr';
  const lines = [
    `# ${report.title}`,
    '',
    `- **${tr ? 'Rapor Kimliği' : 'Report ID'}:** \`${report.reportId}\``,
    `- **${tr ? 'Oluşturulma Zamanı (UTC)' : 'Created At (UTC)'}:** \`${report.createdAt}\``,
    `- **${tr ? 'Proje Sürümü' : 'Project Revision'}:** \`${report.projectRevision}\``,
    `- **${tr ? 'Veri Kaynağı' : 'Data Source'}:** ${report.dataSource}`,
    `- **${tr ? 'Raporlama Dönemi' : 'Reporting Period'}:** ${report.reportingPeriod}`,
    `- **${tr ? 'Veri Sınıflandırması' : 'Data Classification'}:** \`${report.dataClassification}\``,
    '',
    `## ${tr ? 'Hesaplanan Ölçütler' : 'Calculated Metrics'}`,
    '',
    '```json',
    JSON.stringify(report.metrics, null, 2),
    '```',
    '',
    `## ${tr ? 'Destekleyici Kanıtlar' : 'Supporting Evidence'}`,
    '',
    ...report.evidence.map((e) => `- \`${e.sourcePath}\` — ${e.note}`),
    '',
    `## ${tr ? 'Bilinen Araştırma Sınırları' : 'Known Research Limitations'}`,
    '',
    ...report.limitations.map((item) => `- ${item}`),
    '',
    `> ${report.confidentialityNotice}`,
    '',
  ];
  return lines.join('\n');
}

export function downloadReportFile(report, format = 'md') {
  const isJson = format === 'json';
  const content = isJson ? formatReportJson(report) : formatReportMarkdown(report);
  const mime = isJson ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8';
  const ext = isJson ? 'json' : 'md';
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${report.reportId.toLowerCase()}.${ext}`;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
