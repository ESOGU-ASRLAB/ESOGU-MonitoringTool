import { assessment, catalog, releases, revision, summary } from './registry.js';

export const verificationTools = {
  list_requirements: ({ limit = 20 }) => assessment().slice(0, limit),
  get_requirement_status: ({ id }) => assessment().find((entry) => entry.id === id),
  get_traceability_summary: () => summary(),
  list_experiments: ({ limit = 20 }) => catalog.experiments.slice(0, limit),
  get_experiment_result: ({ id }) => {
    const experiment = catalog.experiments.find((item) => item.id === id);
    return experiment && { experiment, runs: releases.runs.filter(({ experimentId }) => experimentId === id) };
  },
  get_evidence_metadata: ({ id }) => releases.evidence.find((entry) => entry.id === id && entry.access === 'APPROVED_METADATA'),
  get_validation_limitations: () => catalog.limitations,
  get_release_verification_summary: () => ({ revision: revision(), coverage: summary(), manualAcceptance: 'NOT_RUN',
    performance: releases.performance.filter(({ revision: id }) => id === revision().id || id === 'REV-PHASE6-BENCHMARK') }),
};

export function answerVerification(question, raw, language, execute) {
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const calls = [];
  const lookup = (tool, args = {}) => {
    const result = execute(tool, args);
    calls.push({ tool, args, ok: result.ok });
    return result.data;
  };
  const cite = (...ids) => ids.map((id) => lookup('get_evidence_metadata', { id })).filter(Boolean).map((item) => ({
    sourcePath: item.reference, section: item.id, snippet: item.title[language] + ' · SHA-256 ' + item.sha256.slice(0, 12),
  }));
  const id = raw.match(/\b(?:REQ|EXP|EV)-[A-Z0-9-]+\b/i)?.[0].toUpperCase();
  let answer, classification, citations = [], limitations = [];
  if (id?.startsWith('REQ-')) {
    const item = lookup('get_requirement_status', { id });
    answer = item ? `${id} · ${item.title[language]} · ${t('verification', 'doğrulama')} ${item.verificationStatus ?? '—'} · ${t('validation', 'geçerleme')} ${item.validationStatus ?? '—'}`
      : t('This requirement is outside the approved registry.', 'Bu gereksinim onaylı kayıt dışında.');
    citations = item ? cite(...item.evidence) : [];
  } else if (id?.startsWith('EXP-')) {
    const item = lookup('get_experiment_result', { id });
    answer = item ? `${item.experiment.title[language]} · ${item.runs.map((run) => run.revision + ' ' + run.status).join(', ') || t('No execution record', 'Çalıştırma kaydı yok')}`
      : t('This experiment is outside the approved registry.', 'Bu deney onaylı kayıt dışında.');
    citations = item ? cite(...new Set(item.runs.flatMap(({ evidence }) => evidence))) : [];
  } else if (id?.startsWith('EV-')) {
    const item = lookup('get_evidence_metadata', { id });
    answer = item ? `${id} · ${item.title[language]} · ${item.classification} · ${item.revision} · ${item.status}`
      : t('This evidence ID is outside the approved registry.', 'Bu kanıt kimliği onaylı kayıt dışında.');
    citations = item ? cite(id) : [];
  } else if (/\b(historical|gecmis|tarihsel)\b/.test(question) && /\b(production|uretim)\b/.test(question)) {
    const limitation = lookup('get_validation_limitations').find((item) => item.id === 'LIM-HISTORY');
    answer = t('Production historical validation is blocked pending a verified timestamped production archive.',
      'Doğrulanmış zaman damgalı üretim arşivi sağlanana kadar geçmiş üretim verisinin geçerlemesi engellidir.');
    classification = 'UNAVAILABLE';
    limitations = [limitation.description[language]];
    citations = cite('EV-HISTORY');
  } else if (/source of (?:this|the) result|bu sonucun kaynagi/.test(question)) {
    answer = t('Include the evidence, requirement, or experiment ID to look up the source for that result.',
      'Sonucun kaynağını bulmak için kanıt, gereksinim veya deney kimliğini belirtin.');
  } else if (/\b(tcp|kinematic|kinematik)\b/.test(question)) {
    const item = lookup('get_requirement_status', { id: 'REQ-TCP' });
    citations = cite(...item.evidence);
    answer = t('The TCP check compares model transforms using a mounted hierarchy and independent scalar arithmetic. Physical TCP calibration is blocked pending authorized calibrated measurements.',
      'TCP denetimi, kurulu model hiyerarşisini bağımsız skaler hesapla karşılaştırır. Yetkili kalibre edilmiş ölçümler gelene kadar fiziksel TCP kalibrasyonu engellidir.');
    classification = 'UNVERIFIED';
    limitations = [catalog.limitations.find(({ id }) => id === 'LIM-TCP').description[language]];
  } else if (/\b(blocked|physical|limitations?|engelli|fiziksel|kisit\w*)\b/.test(question)) {
    const items = lookup('get_validation_limitations');
    limitations = items.filter(({ status }) => status === 'BLOCKED').map((item) => item.description[language]);
    answer = t('The registry lists the following blocked dependencies.', 'Kayıt aşağıdaki engelli bağımlılıkları listeler.');
    citations = cite('EV-HISTORY', 'EV-XR', 'EV-BASE-REPORT');
  } else if (/\b(fps|performance|benchmark|performans|kiyaslama)\b/.test(question)) {
    const release = lookup('get_release_verification_summary');
    const last = release.performance.findLast((entry) => entry.conditions.path === 'default')
      ?? releases.performance.findLast((entry) => entry.conditions.path === 'default');
    answer = last ? t(`${last.id} recorded ${last.averageFps} FPS at ${last.conditions.viewport.join('×')} and p95 ${last.p95} ms in ${last.conditions.quality}. Applies to ${last.revision}.`,
      `${last.id}, ${last.conditions.viewport.join('×')} ve ${last.conditions.quality} profilinde ${last.averageFps} FPS ile ${last.p95} ms p95 ölçtü. ${last.revision} için geçerli.`)
      : t('No approved hardware benchmark is available.', 'Onaylı donanım ölçümü yok.');
    citations = cite(['REV-PHASE6', 'REV-PHASE6-BENCHMARK'].includes(last?.revision) ? 'EV-GPU-06' : 'EV-BASE-GPU');
  } else if (/\b(experiments?|deney|deneyler|reproduce|reproducible)\b/.test(question)) {
    const items = lookup('list_experiments');
    answer = items.map((item) => item.id + ' · ' + item.title[language]).join('\n');
  } else if (/\b(difference|fark)\b/.test(question)) {
    answer = t('Verification checks the implementation against a defined requirement. Validation evaluates whether the digital representation is adequate for its intended use against relevant independent evidence.',
      'Doğrulama uygulamayı tanımlı gereksinime göre denetler. Geçerleme, dijital temsilin kullanım amacına uygunluğunu bağımsız kanıta göre değerlendirir.');
  } else if (/software tests|test(?:ler)?(?:i)? (?:gecti|basarili)|yazilim test/.test(question)) {
    const release = lookup('get_release_verification_summary');
    const run = releases.runs.findLast(({ caseId }) => caseId === 'CASE-INTEGRITY');
    answer = Number.isInteger(run?.testCount) ? t(`${run.testCount} automated tests passed for the recorded candidate run.`,
      `Kayıtlı aday koşusunda ${run.testCount} otomatik test geçti.`) : t('The Phase 5.2 baseline had 139 passing tests. Check the assessed revision for newer results.',
      'Faz 5.2 referansında 139 test geçti. Yeni sonuçları değerlendirilen revizyonda inceleyin.');
    citations = cite(run?.evidence[0] ?? 'EV-BASE-REPORT');
    if (!release.revision) citations = [];
  } else {
    const counts = lookup('get_traceability_summary');
    const passed = lookup('list_requirements').filter(({ verificationStatus }) => verificationStatus === 'PASSED');
    answer = t(`${counts.passed} of ${counts.mapped} mapped requirements passed software or model verification. ${counts.awaitingPhysical} still await physical validation.`,
      `Eşlenen ${counts.mapped} gereksinimden ${counts.passed} tanesi yazılım veya model doğrulamasını geçti. ${counts.awaitingPhysical} tanesi fiziksel geçerleme bekliyor.`)
      + (passed.length ? '\n' + passed.map((item) => item.id + ' · ' + item.title[language]).join('\n') : '');
    citations = cite(...new Set(passed.flatMap(({ evidence }) => evidence)));
  }
  return { answer, ...(classification && { classification }), dataSource: 'MATISSE V&V · ' + revision().commit.slice(0, 8),
    citations, limitations, toolCalls: calls, proposedAction: null, providerMode: 'offline', fallbackUsed: false };
}
