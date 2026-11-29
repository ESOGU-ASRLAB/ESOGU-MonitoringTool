import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../LanguageContext';
import { ASSET_BY_ID, assetName } from '../components/assetRegistry';
import { markStartup } from '../components/startupTiming';
import { assessment, catalog, matchedPerformance, releases, revision, summary } from '../vv/registry';
import { CLASSIFICATIONS, filterTraceability, selectEvidence, STATUSES } from '../vv/model';
import { download, makeReport, reportMarkdown, reportTypes, traceCsv } from '../vv/reports';
import { appendLocalRun, readLocalRuns } from '../vv/localRuns';
import { compareMeasurements, MAX_COMPARISON_BYTES, syntheticComparison } from '../vv/comparison';
import { faultCases, runFault, SYNTHETIC } from '../vv/faults';
import './Verification.css';

markStartup('vv-module');

const tabs = [
  ['overview', 'Overview', 'Genel bakış'], ['requirements', 'Requirements', 'Gereksinimler'],
  ['traceability', 'Traceability', 'İzlenebilirlik'], ['scenarios', 'Test scenarios', 'Test senaryoları'],
  ['telemetry', 'Telemetry', 'Telemetri'], ['kinematics', 'Kinematics', 'Kinematik'],
  ['fidelity', 'Model fidelity', 'Model sadakati'], ['experiments', 'Experiments', 'Deneyler'],
  ['performance', 'Performance', 'Performans'], ['evidence', 'Evidence', 'Kanıtlar'],
  ['reports', 'Reports', 'Raporlar'], ['limits', 'Limitations', 'Kısıtlar'],
];
const classifications = [
  ['Automated software test', 'Otomatik yazılım testi'], ['Browser integration test', 'Tarayıcı entegrasyon testi'],
  ['Synthetic-data experiment', 'Sentetik veri deneyi'], ['Model-derived calculation', 'Model kaynaklı hesap'],
  ['Offline CAD analysis', 'Çevrimdışı CAD analizi'], ['Hardware GPU benchmark', 'Donanım GPU ölçümü'],
  ['WebXR emulator test', 'WebXR emülatör testi'], ['Physical headset test', 'Fiziksel başlık testi'],
  ['Physical robot observation', 'Fiziksel robot gözlemi'], ['Independent expert assessment', 'Bağımsız uzman değerlendirmesi'],
];
const statusLabels = {
  NOT_RUN: ['Pending', 'Bekliyor'], RUNNING: ['Running', 'Çalışıyor'], PASSED: ['Passed', 'Geçti'],
  FAILED: ['Failed', 'Başarısız'], BLOCKED: ['Blocked', 'Engelli'],
  NOT_APPLICABLE: ['Not applicable', 'Uygulanamaz'], INCONCLUSIVE: ['Inconclusive', 'Belirsiz'],
};
const assets = new Set(Object.keys(ASSET_BY_ID));
const rows = assessment();
const aggregate = summary();

function useCopy() {
  const { language } = useLanguage();
  const index = language === 'tr' ? 1 : 0;
  return { language, index, t: (en, tr) => index ? tr : en };
}

function Status({ status }) {
  const { index } = useCopy();
  if (!status) return <span>—</span>;
  return <span className="vv-status" data-status={status} title={status}>{statusLabels[status][index]}</span>;
}

function Record({ id, label, detail, children }) {
  return <details className="vv-record" id={id}>
    <summary><code>{id}</code><span>{label}</span>{detail}</summary>
    <div className="vv-record-body">{children}</div>
  </details>;
}

function Overview() {
  const { t } = useCopy();
  const items = [
    [t('Mapped to a verification case', 'Doğrulama vakasına bağlı'), aggregate.mapped, aggregate.requirements],
    [t('Verification attempted', 'Doğrulama çalıştırılmış'), aggregate.executed, aggregate.mapped],
    [t('Verification passed', 'Doğrulama geçti'), aggregate.passed, aggregate.mapped],
    [t('Sufficient validation evidence', 'Yeterli geçerleme kanıtı'), aggregate.sufficientlyValidated, aggregate.validationApplicable],
    [t('Awaiting physical validation', 'Fiziksel geçerleme bekliyor'), aggregate.awaitingPhysical, aggregate.validationApplicable],
  ];
  return <>
    <div className="vv-metrics">{items.map(([label, count, total]) => <div key={label}><b>{count} / {total}</b><span>{label}</span></div>)}</div>
    <h3>{t('Release assessment', 'Sürüm değerlendirmesi')}</h3>
    <p>{t('Manual Phase 5.2 acceptance is pending. Scope and evidence class determine each verification or validation outcome.',
      'Faz 5.2 el ile kabulü bekliyor. Her doğrulama veya geçerleme sonucu, kapsamına ve kanıt sınıfına bağlıdır.')}</p>
    <dl className="vv-facts">
      <dt>{t('Assessed software', 'Değerlendirilen yazılım')}</dt><dd><code>{revision().commit}</code></dd>
      <dt>{t('Source branch', 'Kaynak dal')}</dt><dd>{revision().branch}</dd>
    </dl>
  </>;
}

function Requirements({ matrix, openEvidence }) {
  const { language, index, t } = useCopy();
  const [query, search] = useState('');
  const [status, filter] = useState('');
  const [missing, showMissing] = useState(false);
  const visible = filterTraceability(rows, { query, status, missing, language });
  return <>
    <div className="vv-controls">
      <label>{t('Search requirements', 'Gereksinim ara')}<input type="search" value={query} onChange={(event) => search(event.target.value)} /></label>
      <label>{t('Verification or validation status', 'Doğrulama veya geçerleme durumu')}
        <select value={status} onChange={(event) => filter(event.target.value)}>
          <option value="">{t('All statuses', 'Tüm durumlar')}</option>
          {STATUSES.map((key) => <option key={key} value={key}>{statusLabels[key][index]}</option>)}
        </select>
      </label>
      <label className="vv-check"><input type="checkbox" checked={missing} onChange={(event) => showMissing(event.target.checked)} />
        {t('Missing evidence', 'Eksik kanıt')}</label>
      <button type="button" onClick={() => download('matisse-traceability.csv', traceCsv(visible, language), 'text/csv')}>CSV</button>
    </div>
    <p className="vv-count" role="status">{visible.length} / {rows.length} {t('requirements', 'gereksinim')}</p>
    {matrix ? <div className="vv-table"><table><thead><tr>
      {[t('Requirement', 'Gereksinim'), t('Verification', 'Doğrulama'), t('Validation', 'Geçerleme'),
        t('Case and component', 'Vaka ve bileşen'), t('Asset', 'Varlık'), t('Evidence and revision', 'Kanıt ve revizyon')]
        .map((column) => <th key={column} scope="col">{column}</th>)}
    </tr></thead><tbody>{visible.map((row) => <tr key={row.id}>
      <th scope="row"><code>{row.id}</code><br />{row.title[language]}</th>
      <td><Status status={row.verificationStatus} /></td><td><Status status={row.validationStatus} /></td>
      <td>{row.cases.join(', ')}<br /><code>{row.component}</code></td><td>{row.assets.join(', ') || '—'}</td>
      <td>{row.evidence.map((id) => <button className="vv-link" key={id} onClick={() => openEvidence(id)}>{id}</button>)}
        <br /><code>{revision().commit.slice(0, 8)}</code></td>
    </tr>)}</tbody></table></div>
      : visible.map((row) => <Record id={row.id} key={row.id} label={row.title[language]} detail={<Status status={row.verificationStatus} />}>
        <p>{row.description[language]}</p>
        <dl className="vv-facts">
          <dt>{t('Origin', 'Köken')}</dt><dd>{row.origin === 'existing' ? t('Existing', 'Mevcut') : t('Proposed', 'Önerilen')} · {row.source}</dd>
          <dt>{t('Category and priority', 'Kategori ve öncelik')}</dt><dd>{row.category} · {row.priority}</dd>
          <dt>{t('Implementation', 'Uygulama')}</dt><dd><code>{row.component}</code></dd>
          <dt>{t('Acceptance criteria', 'Kabul ölçütü')}</dt><dd>{row.acceptance[language]}</dd>
          <dt>{t('Cases', 'Vakalar')}</dt><dd>{row.outcomes.map(({ id, method, status }) =>
            <div key={id}><code>{id}</code> · {method} <Status status={status} /></div>)}</dd>
          <dt>{t('Limitations', 'Kısıtlar')}</dt><dd>{row.limitations.join(', ') || '—'}</dd>
        </dl>
        {row.assets.map((id) => <a className="vv-chip" key={id} href={'/?vvAsset=' + encodeURIComponent(id)}>
          {t('Inspect', 'İncele')} {assetName(ASSET_BY_ID[id], language)}
        </a>)}
      </Record>)}
  </>;
}

function Scenarios() {
  const { language, index, t } = useCopy();
  return catalog.cases.map((item) => {
    const run = releases.runs.filter(({ caseId, revision: runRevision }) => caseId === item.id && runRevision === releases.assessedRevision).at(-1);
    return <Record key={item.id} id={item.id} label={item.title[language]} detail={<Status status={run?.status ?? item.initialStatus} />}>
      <dl className="vv-facts">
        <dt>{t('Classification', 'Sınıf')}</dt><dd>{classifications[CLASSIFICATIONS.indexOf(item.classification)][index]}</dd>
        <dt>{t('Preconditions', 'Önkoşullar')}</dt><dd>{item.preconditions[language]}</dd>
        <dt>{t('Fixture and environment', 'Fikstür ve ortam')}</dt><dd>{item.fixture} · {item.environment}</dd>
        <dt>{t('Acceptance criteria', 'Kabul ölçütü')}</dt><dd>{item.expected[language]}</dd>
        <dt>{t('Limits and evidence', 'Sınırlar ve kanıt')}</dt><dd>{item.limitations[language]} {run?.evidence.join(', ')}</dd>
      </dl>
    </Record>;
  });
}

function Telemetry() {
  const { t, index } = useCopy();
  const [enabled, enable] = useState(false);
  const [id, choose] = useState(faultCases[0][0]);
  const [duration, setDuration] = useState('12000');
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  async function execute() {
    setRunning(true);
    setError('');
    try {
      const result = await runFault(id, { enabled, delayMs: Number(duration), gapMs: Number(duration) });
      setRun(result);
      try {
        const active = revision();
        await appendLocalRun(result, { revision: active.commit, modelSha256: active.modelSha256, lockSha256: active.lockSha256,
          environment: { os: navigator.platform, browser: navigator.userAgent, build: 'browser',
            viewport: [window.innerWidth, window.innerHeight], dpr: window.devicePixelRatio } });
      } catch {
        setError(t('Result is available for this session. Browser storage is unavailable.', 'Sonuç bu oturumda görüntülenebilir. Tarayıcı depolaması kullanılamıyor.'));
      }
    } catch {
      setError(t('Use an integer duration between 10,000 and 60,000 ms.', '10.000 ile 60.000 ms arasında bir tam sayı kullanın.'));
    } finally {
      setRunning(false);
    }
  }
  return <>
    <p className="vv-warning">{SYNTHETIC} · {t('Isolated fixture with an internal clock.', 'İç saatli yalıtılmış fikstür.')}</p>
    <label className="vv-check"><input type="checkbox" checked={enabled} onChange={(event) => enable(event.target.checked)} />
      {t('Enable synthetic test mode', 'Sentetik test modunu etkinleştir')}</label>
    <div className="vv-controls">
      <label>{t('Fault scenario', 'Hata senaryosu')}<select value={id} onChange={(event) => choose(event.target.value)}>
        {faultCases.map(([key, en, tr]) => <option value={key} key={key}>{index ? tr : en}</option>)}
      </select></label>
      <label>{t('Delay or gap (ms)', 'Gecikme veya boşluk (ms)')}<input value={duration}
        type="number" min="10000" max="60000" onChange={(event) => setDuration(event.target.value)} /></label>
      <button type="button" disabled={!enabled || running} onClick={execute}>{t('Run synthetic case', 'Sentetik vakayı çalıştır')}</button>
    </div>
    {error && <p role="status">{error}</p>}
    {run && <div aria-live="polite"><p>{SYNTHETIC} · <Status status={run.status} /></p><pre>{JSON.stringify(run, null, 2)}</pre></div>}
  </>;
}

function Models({ fidelity }) {
  const { t, language } = useCopy();
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);
  async function importComparison(file) {
    setError(false);
    setResult(null);
    if (!file) return;
    try {
      if (file.size > MAX_COMPARISON_BYTES) throw new TypeError('file size');
      setResult(compareMeasurements(JSON.parse(await file.text()), assets));
    } catch { setError(true); }
  }
  if (fidelity) return <>
    <p>{t('Display mesh comparisons are available. Source CAD validation is blocked pending an authorized reference pair.',
      'Görüntüleme ağı karşılaştırmaları mevcut. Yetkili referans eşleşmesine kadar kaynak CAD geçerlemesi engellidir.')}</p>
    {catalog.findings.filter(({ id }) => id === 'FIND-CHAIN').map((finding) =>
      <Record id={finding.id} key={finding.id} label={t('Cable-chain discrepancy', 'Kablo zinciri farkı')} detail={<Status status={finding.status} />}>
        <p>{finding.description[language]}</p><p>{finding.evidence.join(', ')}</p>
      </Record>)}
    {releases.models?.fidelity && <pre>{JSON.stringify(releases.models.fidelity, null, 2)}</pre>}
  </>;
  return <>
    {releases.models?.kinematics && <pre>{JSON.stringify(releases.models.kinematics, null, 2)}</pre>}
    <p>{t('TCP positions use the authored scene frame and model transforms. Physical TCP calibration remains blocked.',
      'TCP konumları sahne referansı ve model dönüşümlerini kullanır. Fiziksel TCP kalibrasyonu engellidir.')}</p>
    <a className="vv-chip" href="/?vvAsset=ur10e&vvHistory=1">{t('Inspect model TCP paths in History', 'Model TCP yollarını Geçmiş ekranında incele')}</a>
    <h3>{t('Physical–digital comparison', 'Fiziksel–dijital karşılaştırma')} <Status status="BLOCKED" /></h3>
    <div className="vv-controls">
      <button type="button" onClick={() => { setError(false); setResult(compareMeasurements(syntheticComparison, assets)); }}>{t('Calculate synthetic example', 'Sentetik örneği hesapla')}</button>
      <label>{t('Open local comparison JSON', 'Yerel karşılaştırma JSON dosyasını aç')}<input type="file" accept=".json,application/json"
        onChange={(event) => importComparison(event.target.files[0])} /></label>
    </div>
    {error && <p role="alert">{t('Invalid comparison contract or file size.', 'Geçersiz karşılaştırma sözleşmesi veya dosya boyutu.')}</p>}
    {result && <><p className="vv-warning">{result.provenance === 'synthetic' ? SYNTHETIC
      : t('File-declared physical provenance · review pending', 'Dosyada belirtilen fiziksel köken · inceleme bekliyor')}</p>
      <pre>{JSON.stringify(result, null, 2)}</pre></>}
  </>;
}

function Experiments() {
  const { t, language } = useCopy();
  const [local, setLocal] = useState([]);
  useEffect(() => {
    let active = true;
    readLocalRuns().then((items) => { if (active) setLocal(items); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return <>
    {catalog.experiments.map((item) => <Record key={item.id} id={item.id} label={item.title[language]}>
      <p>{item.question[language]}</p>
      <dl className="vv-facts">
        <dt>{t('Design and dataset', 'Tasarım ve veri kümesi')}</dt><dd>{item.design} · {item.dataset}</dd>
        <dt>{t('Variables', 'Değişkenler')}</dt><dd>{item.independent.join(', ')} → {item.dependent.join(', ')}</dd>
        <dt>{t('Controlled conditions', 'Kontrol edilen koşullar')}</dt><dd>{item.controls.join(', ')}</dd>
        <dt>{t('Criteria', 'Ölçütler')}</dt><dd>{item.acceptance[language]}</dd>
      </dl>
      {releases.runs.filter(({ experimentId }) => experimentId === item.id).map((run) =>
        <details key={run.id}><summary>{run.id} <Status status={run.status} /> · {run.revision}</summary><pre>{JSON.stringify(run, null, 2)}</pre></details>)}
      <p>{item.limitations[language]}</p>
    </Record>)}
    {local.length > 0 && <><h3>{SYNTHETIC} · {t('Local execution records', 'Yerel yürütme kayıtları')}</h3>
      {local.map((record) => <Record id={record.id} key={record.id} label={record.result.caseId} detail={<Status status={record.status} />}>
        <pre>{JSON.stringify(record, null, 2)}</pre>
      </Record>)}</>}
  </>;
}

function Performance({ left, right, setLeft, setRight }) {
  const { t } = useCopy();
  const base = releases.performance.find(({ id }) => id === left);
  const candidate = releases.performance.find(({ id }) => id === right);
  return <>
    <p>{t('Archived headed Chrome observations. The Phase 5.2 budget runner classifies repeated captures.',
      'Arşivlenmiş görünür Chrome gözlemleri. Faz 5.2 bütçe çalıştırıcısı tekrarlı ölçümleri sınıflandırır.')}</p>
    <div className="vv-controls">{[[left, setLeft, t('Benchmark reference', 'Ölçüm referansı')],
      [right, setRight, t('Comparison benchmark', 'Karşılaştırma ölçümü')]].map(([id, change, label]) =>
      <label key={label}>{label}<select value={id} onChange={(event) => change(event.target.value)}>
        <option value="">{t('Choose capture', 'Ölçüm seç')}</option>
        {releases.performance.map((run) => <option key={run.id} value={run.id}>{run.id} · {run.conditions.viewport.join('×')}</option>)}
      </select></label>)}</div>
    {base && candidate && (matchedPerformance(base, candidate)
      ? <p role="status">{t('Matched capture difference', 'Eş koşullu ölçüm farkı')} · {(candidate.averageFps - base.averageFps).toFixed(2)} FPS ·
        {' '}{(candidate.p95 - base.p95).toFixed(2)} ms p95</p>
      : <p role="status" className="vv-warning">{t('Different benchmark conditions. Comparison unavailable.', 'Ölçüm koşulları farklı. Karşılaştırma yapılamaz.')}</p>)}
    {releases.performance.map((run) => <Record key={run.id} id={run.id}
      label={run.source} detail={<span>{run.averageFps} FPS · p95 {run.p95} ms</span>}>
      <pre>{JSON.stringify(run, null, 2)}</pre>
    </Record>)}
  </>;
}

function Evidence({ selected }) {
  const { t, language, index } = useCopy();
  const [query, search] = useState(selected ?? '');
  const [classification, filter] = useState('');
  return <>
    <div className="vv-controls">
      <label>{t('Search evidence', 'Kanıt ara')}<input type="search" value={query} onChange={(event) => search(event.target.value)} /></label>
      <label>{t('Evidence classification', 'Kanıt sınıfı')}<select value={classification} onChange={(event) => filter(event.target.value)}>
        <option value="">{t('All classes', 'Tüm sınıflar')}</option>
        {CLASSIFICATIONS.map((key, i) => <option key={key} value={key}>{classifications[i][index]}</option>)}
      </select></label>
    </div>
    {selectEvidence(releases, { classification, query, language }).map((item) =>
      <Record key={item.id} id={item.id} label={item.title[language]} detail={<Status status={item.status} />}>
        <dl className="vv-facts">
          <dt>{t('Class', 'Sınıf')}</dt><dd>{classifications[CLASSIFICATIONS.indexOf(item.classification)][index]}</dd>
          <dt>{t('Repository reference', 'Depo referansı')}</dt><dd><code>{item.reference}</code></dd>
          <dt>SHA-256</dt><dd><code>{item.sha256}</code></dd>
          <dt>Git</dt><dd><code>{revision(item.revision).commit}</code></dd>
          <dt>{t('Created UTC', 'Oluşturma UTC')}</dt><dd>{item.createdAt ?? t('Unavailable', 'Mevcut değil')}</dd>
        </dl>
      </Record>)}
  </>;
}

function Reports({ comparison }) {
  const { t, language, index } = useCopy();
  const [type, choose] = useState('verification');
  const [report, show] = useState(null);
  return <>
    <div className="vv-controls">
      <label>{t('Report type', 'Rapor türü')}<select value={type} onChange={(event) => { show(null); choose(event.target.value); }}>
        {Object.entries(reportTypes).map(([key, label]) => <option key={key} value={key}>{label[index]}</option>)}
      </select></label>
      <button type="button" onClick={() => show(makeReport(type, { language, comparison }))}>{t('Generate report', 'Rapor oluştur')}</button>
    </div>
    {report && <section className="vv-report" aria-live="polite"><h3>{report.title}</h3>
      <p>{report.conclusion}</p>
      <div className="vv-controls">
        <button onClick={() => download(report.id + '.md', reportMarkdown(report, language), 'text/markdown')}>Markdown</button>
        <button onClick={() => download(report.id + '.json', JSON.stringify(report, null, 2), 'application/json')}>JSON</button>
      </div>
      <details><summary>{t('Report contents', 'Rapor içeriği')}</summary><pre>{reportMarkdown(report, language)}</pre></details>
    </section>}
  </>;
}

function Limits() {
  const { t, language } = useCopy();
  return catalog.limitations.map((item) => <Record id={item.id} key={item.id} label={item.description[language]}
    detail={<Status status={item.status} />}>
    <dl className="vv-facts">
      <dt>{t('Subsystem and impact', 'Alt sistem ve etki')}</dt><dd>{item.subsystem} · {item.impact[language]}</dd>
      <dt>{t('Required input', 'Gerekli girdi')}</dt><dd>{item.dependency[language]}</dd>
      <dt>{t('Closure criteria', 'Kapanış ölçütleri')}</dt><dd>{item.closure[language]}</dd>
      <dt>{t('Evidence', 'Kanıt')}</dt><dd>{item.evidence.join(', ') || '—'}</dd>
    </dl>
  </Record>);
}

export default function Verification({ onClose }) {
  const { t, index } = useCopy();
  const [tab, setTab] = useState('overview');
  const [selected, setSelected] = useState(null);
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const dialog = useRef(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const navigateEvidence = (id) => { setSelected(id); setTab('evidence'); };
  const base = releases.performance.find(({ id }) => id === left);
  const candidate = releases.performance.find(({ id }) => id === right);
  const comparison = matchedPerformance(base, candidate) ? { reference: base.id, candidate: candidate.id,
    averageFpsDelta: candidate.averageFps - base.averageFps, p95DeltaMs: candidate.p95 - base.p95 } : null;
  const panels = {
    overview: <Overview />, requirements: <Requirements openEvidence={navigateEvidence} />,
    traceability: <Requirements key="traceability" matrix openEvidence={navigateEvidence} />, scenarios: <Scenarios />,
    telemetry: <Telemetry />, kinematics: <Models />, fidelity: <Models key="fidelity" fidelity />, experiments: <Experiments />,
    performance: <Performance {...{ left, right, setLeft, setRight }} />, evidence: <Evidence key={selected} selected={selected} />,
    reports: <Reports comparison={comparison} />, limits: <Limits />,
  };
  const content = <div className="vv-workspace">
    <header className="vv-header">
      <h1 id="vv-title">{t('Verification & Validation', 'Doğrulama ve Geçerleme')}</h1>
      {onClose ? <button type="button" onClick={onClose}>{t('Close V&V', 'D&G alanını kapat')}</button>
        : <a href="/">{t('Back to factory', 'Fabrikaya dön')}</a>}
    </header>
    <div className="vv-layout">
      <nav aria-label={t('V&V sections', 'D&G bölümleri')}>
        {tabs.map(([key, en, tr]) => <button type="button" key={key} onClick={() => { setSelected(null); setTab(key); }}
          aria-current={tab === key ? 'page' : undefined}>{index ? tr : en}</button>)}
      </nav>
      <section aria-labelledby="vv-section"><h2 id="vv-section">{tabs.find(([key]) => key === tab)[index + 1]}</h2>{panels[tab]}</section>
    </div>
  </div>;
  return onClose ? <dialog ref={dialog} className="vv-dialog" aria-labelledby="vv-title" onCancel={onClose}>{content}</dialog>
    : <div className="vv-page">{content}</div>;
}
