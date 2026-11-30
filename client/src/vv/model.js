export const STATUSES = ['NOT_RUN', 'RUNNING', 'PASSED', 'FAILED', 'BLOCKED', 'NOT_APPLICABLE', 'INCONCLUSIVE'];
export const CLASSIFICATIONS = ['software', 'browser', 'synthetic', 'model', 'cad', 'gpu', 'xr-emulator', 'physical-headset',
  'physical-robot', 'expert'];

const transitions = {
  NOT_RUN: ['RUNNING', 'BLOCKED', 'NOT_APPLICABLE'],
  RUNNING: ['PASSED', 'FAILED', 'BLOCKED', 'INCONCLUSIVE'],
};
export const canTransition = (from, to) => transitions[from]?.includes(to) ?? false;
export const stableId = (value) => typeof value === 'string' && /^[A-Z][A-Z0-9-]{2,39}$/.test(value);
export const commitHash = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
export const contentHash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const utc = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const text = (value) => typeof value === 'string' && Boolean(value.trim());
const translated = (value) => text(value?.en) && text(value?.tr);
const unique = (entries) => new Set(entries.map(({ id }) => id)).size === entries.length && entries.every(({ id }) => stableId(id));

export function assertCatalog(catalog, releases, assetIds) {
  const { requirements, cases, experiments, limitations, findings } = catalog;
  const { evidence, runs, revisions } = releases;
  const groups = [requirements, cases, experiments, limitations, findings, evidence, runs, revisions];
  if (catalog.schemaVersion !== 1 || releases.schemaVersion !== 1 || !groups.every((group) => Array.isArray(group) && unique(group))
    || !unique(groups.flat())) throw new TypeError('registry schema or duplicate ID');
  const ids = (entries) => new Set(entries.map(({ id }) => id));
  const caseIds = ids(cases);
  const evidenceIds = ids(evidence);
  const limitationIds = ids(limitations);
  const experimentIds = ids(experiments);
  const revisionIds = ids(revisions);
  for (const item of requirements) {
    if (![item.title, item.description, item.acceptance].every(translated)
      || !['existing', 'proposed'].includes(item.origin)
      || ![item.category, item.source, item.priority, item.subsystem, item.component].every(text)
      || !item.cases.length || !item.cases.every((id) => caseIds.has(id))
      || !item.assets.every((id) => assetIds.has(id)) || !item.limitations.every((id) => limitationIds.has(id))) {
      throw new TypeError('requirement ' + item.id);
    }
  }
  for (const item of cases) {
    if (!translated(item.title) || !translated(item.expected) || !text(item.method) || !text(item.fixture)
      || !translated(item.preconditions) || !text(item.environment) || !translated(item.limitations)
      || !['verification', 'validation'].includes(item.scope) || !CLASSIFICATIONS.includes(item.classification)
      || !STATUSES.includes(item.initialStatus) || !item.assets.every((id) => assetIds.has(id))
      || item.initialStatus === 'PASSED') throw new TypeError('case ' + item.id);
  }
  for (const item of experiments) {
    if (![item.title, item.objective, item.question, item.acceptance, item.limitations].every(translated)
      || !['exploratory', 'confirmatory'].includes(item.design) || !item.cases.length
      || !item.cases.every((id) => caseIds.has(id)) || !text(item.dataset)
      || !['independent', 'dependent', 'controls'].every((key) => item[key].length && item[key].every(text))) {
      throw new TypeError('experiment ' + item.id);
    }
  }
  for (const item of limitations) {
    if (![item.description, item.impact, item.dependency, item.closure].every(translated) || !text(item.subsystem)
      || !['BLOCKED', 'NOT_RUN', 'INCONCLUSIVE'].includes(item.status)
      || !item.evidence.every((id) => evidenceIds.has(id))) throw new TypeError('limitation ' + item.id);
  }
  for (const item of evidence) {
    if (!translated(item.title) || !CLASSIFICATIONS.includes(item.classification) || !contentHash(item.sha256)
      || !STATUSES.includes(item.status) || (item.createdAt !== null && !utc(item.createdAt))
      || !revisionIds.has(item.revision) || item.access !== 'APPROVED_METADATA'
      || !/^artifacts\/platform-phase-[\d.]+\/[\w./-]+$/.test(item.reference) || item.reference.split('/').includes('..')) {
      throw new TypeError('evidence ' + item.id);
    }
  }
  for (const item of findings) {
    if (!translated(item.description) || !STATUSES.includes(item.status)
      || !item.evidence.every((id) => evidenceIds.has(id))) throw new TypeError('finding ' + item.id);
  }
  if (!revisions.every((revision) => commitHash(revision.commit) && contentHash(revision.lockSha256)
      && contentHash(revision.modelSha256))) throw new TypeError('revision');
  const seen = new Set();
  for (const run of runs) {
    const scenario = cases.find(({ id }) => run.caseId === id);
    if (!scenario || !experimentIds.has(run.experimentId) || !STATUSES.includes(run.status)
      || run.classification !== scenario.classification || !revisionIds.has(run.revision)
      || !contentHash(run.fixtureSha256) || (!utc(run.executedAt) && !(run.archived === true && run.executedAt === null)) || !text(run.command)
      || !text(run.environment?.os) || !text(run.environment?.build) || !Number.isInteger(run.repetitions) || run.repetitions < 1
      || !run.evidence.every((id) => evidenceIds.has(id))
      || (run.supersedes && !seen.has(run.supersedes))
      || (run.status === 'PASSED' && !run.evidence.some((id) =>
        evidence.some((entry) => entry.id === id && entry.classification === run.classification && entry.status === 'PASSED'
          && entry.revision === run.revision)))) {
      throw new TypeError('run ' + run.id);
    }
    seen.add(run.id);
  }
  return true;
}

export function traceability(catalog, releases) {
  return catalog.requirements.map((requirement) => {
    const cases = catalog.cases.filter(({ id }) => requirement.cases.includes(id));
    const outcomes = cases.map((item) => {
      const history = releases.runs.filter(({ caseId }) => caseId === item.id);
      const applicable = history.filter(({ revision }) => revision === releases.assessedRevision);
      const latest = applicable.at(-1);
      return { ...item, status: latest?.status ?? item.initialStatus, latest, history };
    });
    const verification = outcomes.filter(({ scope }) => scope === 'verification');
    const validation = outcomes.filter(({ scope }) => scope === 'validation');
    const statusFor = (items) => {
      const applicable = items.filter(({ status }) => status !== 'NOT_APPLICABLE');
      if (!items.length) return null;
      if (!applicable.length) return 'NOT_APPLICABLE';
      return ['FAILED', 'BLOCKED', 'RUNNING', 'INCONCLUSIVE', 'NOT_RUN', 'PASSED']
        .find((status) => applicable.some((item) => item.status === status));
    };
    return {
      ...requirement, verificationStatus: statusFor(verification), validationStatus: statusFor(validation), outcomes,
      testMapped: verification.length > 0,
      executed: verification.some(({ latest }) => ['PASSED', 'FAILED', 'INCONCLUSIVE'].includes(latest?.status)),
      missingEvidence: outcomes.some(({ status, latest }) => !latest?.evidence.length && status !== 'NOT_APPLICABLE'),
      evidence: [...new Set(outcomes.flatMap(({ latest }) => latest?.evidence ?? []))],
      awaitingPhysical: validation.some(({ classification, status }) => classification.startsWith('physical-')
        && !['PASSED', 'NOT_APPLICABLE'].includes(status)),
    };
  });
}

export function coverage(rows) {
  return {
    requirements: rows.length,
    mapped: rows.filter(({ testMapped }) => testMapped).length,
    executed: rows.filter(({ executed }) => executed).length,
    passed: rows.filter(({ verificationStatus }) => verificationStatus === 'PASSED').length,
    validationApplicable: rows.filter(({ validationStatus }) => validationStatus && validationStatus !== 'NOT_APPLICABLE').length,
    sufficientlyValidated: rows.filter(({ validationStatus }) => validationStatus === 'PASSED').length,
    awaitingPhysical: rows.filter(({ awaitingPhysical }) => awaitingPhysical).length,
  };
}

export function filterTraceability(rows, { query = '', status = '', missing = false, language = 'en' } = {}) {
  const search = query.trim().toLocaleLowerCase(language);
  return rows.filter((item) => (!status || [item.verificationStatus, item.validationStatus].includes(status))
    && (!missing || item.missingEvidence)
    && [item.id, item.title[language], item.description[language], item.subsystem, ...item.assets]
      .some((value) => value.toLocaleLowerCase(language).includes(search)));
}

export function selectEvidence(releases, { classification = '', query = '', language = 'en' } = {}) {
  return releases.evidence.filter((item) => item.access === 'APPROVED_METADATA'
    && (!classification || item.classification === classification)
    && [item.id, item.title[language]].some((value) => value.toLocaleLowerCase(language).includes(query.trim().toLocaleLowerCase(language))));
}

export function appendRun(records, entry) {
  if (!stableId(entry.id) || records.some(({ id }) => id === entry.id)
    || !utc(entry.executedAt) || !entry.events?.length || entry.events[0].status !== 'NOT_RUN'
    || !entry.events.every((event, index) => utc(event.at) && (index === 0
      || (event.at >= entry.events[index - 1].at && canTransition(entry.events[index - 1].status, event.status))))
    || entry.events.at(-1).status !== entry.status
    || (entry.supersedes && !records.some(({ id }) => id === entry.supersedes))) throw new TypeError('run history');
  return [...records, entry];
}
