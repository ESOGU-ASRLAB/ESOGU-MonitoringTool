import { assessment, catalog, releases, revision, summary } from './registry.js';

export const reportTypes = {
  verification: ['Verification summary', 'Doğrulama özeti'],
  traceability: ['Requirements traceability', 'Gereksinim izlenebilirliği'],
  software: ['Software tests', 'Yazılım testleri'],
  fidelity: ['Model fidelity', 'Model sadakati'],
  telemetry: ['Telemetry verification', 'Telemetri doğrulaması'],
  experiments: ['Experiments', 'Deneyler'],
  performance: ['Performance comparison', 'Performans karşılaştırması'],
  limitations: ['Research limitations', 'Araştırma kısıtları'],
  release: ['Release assessment', 'Sürüm değerlendirmesi'],
};

export function makeReport(type, { language = 'en', comparison = null } = {}) {
  if (!Object.hasOwn(reportTypes, type)) throw new TypeError('Unknown report');
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const assessed = revision();
  const data = {
    verification: () => summary(),
    traceability: () => assessment(),
    software: () => releases.runs.filter(({ classification }) => ['software', 'browser', 'xr-emulator'].includes(classification)),
    fidelity: () => ({ models: releases.models?.fidelity ?? null,
      findings: catalog.findings.filter(({ id }) => id === 'FIND-CHAIN') }),
    telemetry: () => releases.runs.filter(({ classification }) => classification === 'synthetic'),
    experiments: () => ({ experiments: catalog.experiments, runs: releases.runs }),
    performance: () => ({ archived: releases.performance, selectedComparison: comparison }),
    limitations: () => catalog.limitations,
    release: () => ({ coverage: summary(), manualAcceptance: 'NOT_RUN',
      physical: assessment().filter(({ awaitingPhysical }) => awaitingPhysical).map(({ id }) => id) }),
  };
  return {
    schemaVersion: 1, id: 'REPORT-' + type.toUpperCase() + '-' + assessed.commit.slice(0, 8),
    title: reportTypes[type][tr ? 1 : 0], softwareRevision: assessed,
    scope: t('MATISSE verification records and explicitly marked validation dependencies.', 'MATISSE doğrulama kayıtları ve açıkça işaretlenen geçerleme bağımlılıkları.'),
    methods: t('Versioned case mappings, explicit evidence classes and revision matching.', 'Sürümlü vaka eşlemeleri, açık kanıt sınıfları ve revizyon eşleştirmesi.'),
    inputs: t('Approved registry and artifact metadata.', 'Onaylı kayıt ve kanıt üstverisi.'),
    results: data[type](),
    evidence: releases.evidence.map(({ id, sha256, revision, classification }) => ({ id, sha256, revision, classification })),
    environments: releases.runs.map(({ id, environment }) => ({ id, ...environment })),
    uncertainty: t('Results have the scope of their recorded inputs. No statistical significance is inferred.',
      'Sonuçlar kayıtlı girdilerle sınırlıdır. İstatistiksel anlamlılık çıkarılmaz.'),
    limitations: catalog.limitations.map(({ id, status, description }) => ({ id, status, description: description[language] })),
    conclusion: t('Software and model checks support their declared scope. Physical and manual evidence is pending.',
      'Yazılım ve model denetimleri belirtilen kapsamı destekler. Fiziksel kanıt ve kullanıcı kabulü bekliyor.'),
  };
}

export function reportMarkdown({ title, id, softwareRevision, scope, methods, inputs, results, evidence, environments, uncertainty, limitations, conclusion }, language) {
  const headings = language === 'tr' ? ['Kapsam', 'Yöntem', 'Girdiler', 'Sonuçlar', 'Kanıt', 'Ortam', 'Belirsizlik', 'Kısıtlar', 'Sonuç']
    : ['Scope', 'Methods', 'Inputs', 'Results', 'Evidence', 'Environment', 'Uncertainty', 'Limitations', 'Conclusion'];
  const payloads = [scope, methods, inputs, results, evidence, environments, uncertainty, limitations, conclusion];
  return '# ' + title + '\n\n' + id + '\n\nGit `' + softwareRevision.commit + '`\n\n'
    + headings.map((heading, index) => '## ' + heading + '\n\n' + (typeof payloads[index] === 'string'
      ? payloads[index] : '```json\n' + JSON.stringify(payloads[index], null, 2) + '\n```')).join('\n\n') + '\n';
}

export function traceCsv(rows, language) {
  const clean = (input) => {
    const value = String(input ?? '');
    return '"' + (/^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"';
  };
  return [
    ['id', 'title', 'origin', 'verification', 'validation', 'cases', 'component', 'assets', 'evidence', 'assessed_revision'],
    ...rows.map((row) => [row.id, row.title[language], row.origin, row.verificationStatus, row.validationStatus,
      row.cases.join(' '), row.component, row.assets.join(' '), row.evidence.join(' '), revision().commit]),
  ].map((row) => row.map(clean).join(',')).join('\r\n');
}

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
