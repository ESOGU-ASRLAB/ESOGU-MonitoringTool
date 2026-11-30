import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_BY_ID, ASSET_CELL_BY_ID, assetName } from '../assetRegistry';
import { telemetryLabel } from '../telemetryQuality';
import GuideAvatar from '../guide/GuideAvatar';
import { GUIDE_UI } from '../guide/guideLanguage';
import { getGuideTopics } from '../guide/guidePresentation';
import { normalize } from '../guide/guideAnswers';
import { answerCopilotSync, fetchProviderStatus, isVerificationQuestion, queryCopilot } from './copilotEngine';
import { loadAuthorizedRetriever } from './ragRetriever';
import {
  downloadReportFile,
  generateEngineeringReport,
  REPORT_CATEGORIES,
} from './reportGenerator';
import './CopilotPanel.css';

const MAX_HISTORY_TURNS = 20;

const SUGGESTIONS = {
  en: [
    'What happens in the four cells?',
    'What equipment am I looking at?',
    'Is UR10e receiving fresh data?',
    'Why is historical production data unavailable?',
    'What performance improvements were achieved in Phase 4?',
  ],
  tr: [
    'Dört hücrede neler yapılıyor?',
    'Şu an hangi ekipmana bakıyorum?',
    'UR10e taze veri alıyor mu?',
    'Geçmiş üretim verisi neden yok?',
    'Faz 4’te hangi performans iyileştirmeleri sağlandı?',
  ],
};

function classificationTone(classification) {
  switch (classification) {
    case 'LIVE TELEMETRY': return 'live';
    case 'STALE TELEMETRY': return 'stale';
    case 'RECORDED SESSION':
    case 'IMPORTED RECORDING': return 'recorded';
    case 'SIMULATION': return 'simulation';
    case 'MODEL-DERIVED': return 'model';
    case 'UNVERIFIED':
    case 'UNAVAILABLE': return 'unverified';
    default: return 'doc';
  }
}

export default function CopilotPanel({
  language,
  guide,
  liveStatus,
  animate,
  readContext,
  onFocusAsset,
  onAction,
  onFocusTopic,
  onClose,
}) {
  const tr = language === 'tr';
  const t = (en, turkish) => (tr ? turkish : en);
  const ui = GUIDE_UI[language] || GUIDE_UI.en;
  const [tab, setTab] = useState('chat');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [turns, setTurns] = useState([]);
  const [busy, setBusy] = useState(false);
  const [providerStatus, setProviderStatus] = useState({ mode: 'offline', provider: 'offline', configured: false });
  const [retriever, setRetriever] = useState(null);
  const [reportCategory, setReportCategory] = useState('asset-inventory');
  const [generatedReport, setGeneratedReport] = useState(null);
  const [reportStatus, setReportStatus] = useState('');

  const inputRef = useRef(null);
  const endRef = useRef(null);
  const abortRef = useRef(null);
  const previousTopic = useRef(guide?.session?.id ?? null);

  useEffect(() => {
    if (guide?.session?.id) previousTopic.current = guide.session.id;
  }, [guide?.session?.id]);

  const topics = useMemo(() => getGuideTopics(language), [language]);
  const filteredTopics = useMemo(
    () => topics.filter((topic) => normalize(`${topic.title} ${topic.group} ${topic.aliases.join(' ')}`).includes(normalize(filter))),
    [topics, filter],
  );

  // Lazy-load authorized documentation index and check optional backend provider status ONLY when open.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    loadAuthorizedRetriever().then((loaded) => {
      if (active) setRetriever(loaded);
    });
    fetchProviderStatus({ signal: controller.signal }).then((status) => {
      if (active) setProviderStatus(status);
    });
    return () => {
      active = false;
      controller.abort();
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (tab === 'chat') inputRef.current?.focus();
  }, [tab]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
  }, [turns, busy]);

  const currentContext = readContext?.() || {};
  const selectedAsset = ASSET_BY_ID[currentContext.assetId];
  const selectedCell = ASSET_CELL_BY_ID[selectedAsset?.cellId ?? currentContext.cellId];

  const cancelPending = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  };

  const ask = (rawText) => {
    const text = String(rawText || '').trim().slice(0, 600);
    if (!text) return;
    abortRef.current?.abort();
    setQuery('');

    const ctx = readContext?.() || {};
    const prev = previousTopic.current;
    const turnId = Date.now() + Math.random();
    const syncResult = answerCopilotSync(text, {
      language,
      liveStatus,
      animate,
      previousTopic: prev,
      context: ctx,
      retriever,
    });
    previousTopic.current = syncResult.topicId || prev;

    setTurns((old) => [
      ...old.slice(-(MAX_HISTORY_TURNS - 1)),
      {
        id: turnId,
        question: text,
        snapshot: { previousTopic: prev, context: ctx },
        remoteResult: null,
      },
    ]);

    const verification = isVerificationQuestion(text);
    if (syncResult.policyBlocked || (!providerStatus.configured && !verification)) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    const historyTurns = turns.flatMap((entry) => {
      const rendered = entry.remoteResult || answerCopilotSync(entry.question, {
        language,
        liveStatus,
        animate,
        previousTopic: entry.snapshot.previousTopic,
        context: entry.snapshot.context,
        retriever,
      });
      return [
        { role: 'user', text: entry.question },
        { role: 'assistant', text: rendered.answer },
      ];
    });

    (async () => {
      try {
        const activeRetriever = verification ? retriever : retriever || await loadAuthorizedRetriever();
        if (!retriever && !controller.signal.aborted) setRetriever(activeRetriever);
        const remote = await queryCopilot(text, {
          language,
          liveStatus,
          animate,
          previousTopic: prev,
          context: ctx,
          history: historyTurns,
          retriever: activeRetriever,
          providerStatus,
          allowRemoteProvider: !verification,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setTurns((old) => old.map((entry) => (entry.id === turnId ? { ...entry, remoteResult: remote } : entry)));
      } catch (error) {
        if (!controller.signal.aborted && verification) {
          const message = language === 'tr' ? 'Doğrulama kanıtları yüklenemedi. Yeniden deneyin.' : 'Verification evidence could not load. Try again.';
          setTurns((old) => old.map((entry) => (entry.id === turnId ? {
            ...entry, remoteResult: { ...syncResult, answer: message, citations: [], limitations: [], proposedAction: null },
          } : entry)));
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setBusy(false);
        }
      }
    })();
  };

  const executeProposedAction = (action) => {
    if (!action) return;
    if (action.id === 'focus-asset' && action.target && onFocusAsset) {
      onClose();
      onFocusAsset(action.target);
      return;
    }
    onClose();
    onAction?.(action);
  };

  const buildReport = () => {
    const ctx = readContext?.() || {};
    const report = generateEngineeringReport(reportCategory, {
      feeds: ctx.feeds,
      history: ctx.history,
      samples: ctx.history?.samples || [],
      dataMode: ctx.dataMode || liveStatus,
      quality: ctx.quality || 'balanced',
    }, { language });
    setGeneratedReport(report);
    setReportStatus('');
  };

  const exportReport = (format) => {
    if (!generatedReport) return;
    downloadReportFile(generatedReport, format);
    setReportStatus(format === 'json'
      ? t('JSON report downloaded locally.', 'JSON raporu yerel olarak indirildi.')
      : t('Markdown report downloaded locally.', 'Markdown raporu yerel olarak indirildi.'));
  };

  const providerBadge = providerStatus.configured
    ? `${providerStatus.provider} · ${providerStatus.model}`
    : t('Offline deterministic', 'Çevrimdışı deterministik');

  return (
    <section id="asrlab-guide-panel" className="guide-panel copilot-panel" role="dialog" aria-modal="false" aria-label={ui.guide}>
      <div className="guide-panel-heading">
        <GuideAvatar small />
        <h2>{ui.guide}</h2>
        <button type="button" className="copilot-mini-btn" onClick={() => { cancelPending(); setTurns([]); }} disabled={!turns.length && !busy}
          aria-label={t('Clear conversation', 'Konuşmayı temizle')} title={t('Clear conversation', 'Konuşmayı temizle')}>
          {t('Clear', 'Temizle')}
        </button>
        <button className="guide-icon-button" type="button" onClick={onClose} aria-label={ui.close}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <div className="copilot-status-bar" aria-label={t('Copilot context', 'Asistan bağlamı')}>
        <span className="copilot-chip" data-tone={providerStatus.configured ? 'provider' : 'offline'}>{providerBadge}</span>
        <span className="copilot-chip" data-tone="context">
          {selectedAsset ? assetName(selectedAsset, language) : selectedCell ? t(selectedCell.label, selectedCell.tr) : t('Factory overview', 'Fabrika görünümü')}
        </span>
        <span className="copilot-chip" data-tone="source">
          {t('Mode', 'Mod')}: {telemetryLabel(currentContext.dataMode || liveStatus, language)}
        </span>
      </div>

      <div className="guide-tabs" role="tablist" aria-label={ui.guide}>
        <button type="button" id="guide-chat-tab" role="tab" aria-selected={tab === 'chat'} aria-controls="guide-chat-content" onClick={() => setTab('chat')}>
          {ui.ask}
        </button>
        <button type="button" id="guide-topics-tab" role="tab" aria-selected={tab === 'topics'} aria-controls="guide-topics-content" onClick={() => setTab('topics')}>
          {ui.explore}
        </button>
        <button type="button" id="guide-reports-tab" role="tab" aria-selected={tab === 'reports'} aria-controls="guide-reports-content" onClick={() => setTab('reports')}>
          {t('Reports', 'Raporlar')}
        </button>
      </div>

      {guide?.session && (
        <div className="guide-paused-banner">
          {guide.session.phase === 'complete' ? ui.focusComplete : ui.paused}
          <button type="button" onClick={() => { onClose(); if (guide.session.paused) guide.pause(); }}>{ui.returnTour}</button>
        </div>
      )}

      {tab === 'chat' && (
        <>
          <div className="guide-messages" id="guide-chat-content" role="tabpanel" aria-labelledby="guide-chat-tab">
            {turns.length === 0 && (
              <>
                <p className="guide-welcome">
                  {t(
                    'Ask evidence-based questions about assets, telemetry freshness, historical availability, Phase 4 benchmarks, or safe 3D views.',
                    'Varlıklar, telemetri tazeliği, geçmiş veri durumu, Faz 4 kıyaslamaları veya salt okunur 3B görünümler hakkında kanıt tabanlı sorular sorun.',
                  )}
                </p>
                <div className="guide-suggestions">
                  {(SUGGESTIONS[language] || SUGGESTIONS.en).map((text) => (
                    <button type="button" key={text} onClick={() => ask(text)}>{text}</button>
                  ))}
                </div>
              </>
            )}

            {turns.map(({ id, question: userQ, snapshot, remoteResult }) => {
              const result = remoteResult || answerCopilotSync(userQ, {
                language,
                liveStatus,
                animate,
                previousTopic: snapshot.previousTopic,
                context: snapshot.context,
                retriever,
              });
              const hasLegacyItems = Array.isArray(result.legacyItems) && result.legacyItems.length > 0;
              return (
              <React.Fragment key={id}>
                <div className="guide-user-message">{userQ}</div>
                <article className="guide-answer copilot-evidence-card">
                  <div className="copilot-meta-row">
                    <span className="copilot-badge" data-tone={classificationTone(result.classification)}>{result.classification}</span>
                    {result.relevantAsset && <span className="copilot-meta-tag">{result.relevantAsset}</span>}
                    {result.fallbackUsed && <span className="copilot-meta-tag">{t('Offline fallback', 'Çevrimdışı yedek')}</span>}
                  </div>

                  {hasLegacyItems ? (
                    <>
                      {result.legacyIntro && <p>{result.legacyIntro}</p>}
                      {result.legacyItems.map((item) => (
                        <div key={item.id} className="guide-answer-topic">
                          <h4>{item.title}</h4>
                          <p>{result.legacyItems.length > 1 ? item.summary : item.intro}</p>
                          {item.sceneTopic && (
                            <button type="button" className="guide-text-button" onClick={() => onFocusTopic(item.sceneTopic)}>
                              {ui.show}
                            </button>
                          )}
                        </div>
                      ))}
                      {result.legacyExtra && <p>{result.legacyExtra}</p>}
                    </>
                  ) : (
                    result.answer.split('\n\n').map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))
                  )}

                  {result.proposedAction && (
                    <div className="copilot-action-preview">
                      <small>{t('Read-only visualization action', 'Salt okunur görselleştirme eylemi')}</small>
                      <button type="button" className="guide-text-button" onClick={() => executeProposedAction(result.proposedAction)}>
                        {result.proposedAction.preview || ui.show}
                      </button>
                    </div>
                  )}

                  <div className="copilot-source-line">
                    <span>{t('Source', 'Kaynak')}: {result.dataSource}</span>
                    {result.dataTimestamp && <span>UTC: {result.dataTimestamp}</span>}
                  </div>

                  {result.citations?.length > 0 && (
                    <details className="copilot-details">
                      <summary>{t(`Citations (${result.citations.length})`, `Kaynaklar (${result.citations.length})`)}</summary>
                      <ul className="copilot-citation-list">
                        {result.citations.map((c) => (
                          <li key={c.chunkId}>
                            <strong>{c.sourcePath}</strong> · {c.section} <code>{c.revision}</code>
                            <p>{c.snippet}</p>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}

                  {result.limitations?.length > 0 && (
                    <details className="copilot-details">
                      <summary>{t(`Known limitations (${result.limitations.length})`, `Bilinen sınırlar (${result.limitations.length})`)}</summary>
                      <ul className="copilot-limit-list">
                        {result.limitations.map((item, idx) => <li key={idx}>{item}</li>)}
                      </ul>
                    </details>
                  )}
                </article>
              </React.Fragment>
              );
            })}

            {busy && (
              <div className="copilot-busy" role="status">
                <span>{t('Evaluating verified evidence…', 'Doğrulanmış kanıtlar değerlendiriliyor…')}</span>
                <button type="button" className="copilot-mini-btn" onClick={cancelPending}>{t('Cancel', 'İptal')}</button>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form className="guide-form" onSubmit={(event) => { event.preventDefault(); ask(query); }}>
            <label className="guide-sr-only" htmlFor="guide-question">{ui.placeholder}</label>
            <input ref={inputRef} id="guide-question" value={query} maxLength={600} onChange={(event) => setQuery(event.target.value)}
              placeholder={ui.placeholder} autoComplete="off" />
            <button type="submit" disabled={!query.trim() || busy}>{ui.ask}</button>
          </form>
        </>
      )}

      {tab === 'topics' && (
        <div className="guide-topic-browser" id="guide-topics-content" role="tabpanel" aria-labelledby="guide-topics-tab">
          <label className="guide-sr-only" htmlFor="guide-topic-filter">{ui.search}</label>
          <input id="guide-topic-filter" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={ui.search} />
          <div className="guide-topic-list">
            {filteredTopics.map((topic) => (
              <button type="button" key={topic.id} onClick={() => onFocusTopic(topic.id)}>
                <div>{topic.title}<small>{topic.group}</small></div>
              </button>
            ))}
            {!filteredTopics.length && <p className="guide-empty">{ui.empty}</p>}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="copilot-reports" id="guide-reports-content" role="tabpanel" aria-labelledby="guide-reports-tab">
          <p className="copilot-report-intro">
            {t(
              'Generate local evidence-based engineering reports from deterministic calculations. No data is uploaded.',
              'Deterministik hesaplamalardan yerel kanıt tabanlı mühendislik raporları üretin. Hiçbir veri dışarı aktarılmaz.',
            )}
          </p>
          <label className="copilot-report-select">
            <span>{t('Report category', 'Rapor kategorisi')}</span>
            <select value={reportCategory} onChange={(event) => setReportCategory(event.target.value)}>
              {REPORT_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>{t(cat.en, cat.tr)}</option>
              ))}
            </select>
          </label>
          <div className="copilot-report-actions">
            <button type="button" className="guide-text-button" onClick={buildReport}>
              {t('Generate report', 'Rapor oluştur')}
            </button>
            <button type="button" className="copilot-mini-btn" disabled={!generatedReport} onClick={() => exportReport('md')}>
              {t('Export Markdown', 'Markdown indir')}
            </button>
            <button type="button" className="copilot-mini-btn" disabled={!generatedReport} onClick={() => exportReport('json')}>
              {t('Export JSON', 'JSON indir')}
            </button>
          </div>
          {reportStatus && <p className="copilot-report-status" role="status">{reportStatus}</p>}
          {generatedReport && (
            <div className="copilot-report-preview">
              <div className="copilot-meta-row">
                <span className="copilot-badge" data-tone={classificationTone(generatedReport.dataClassification)}>
                  {generatedReport.dataClassification}
                </span>
                <code>{generatedReport.reportId}</code>
              </div>
              <p><strong>{generatedReport.title}</strong></p>
              <p><small>{t('Source', 'Kaynak')}: {generatedReport.dataSource}</small></p>
              <p><small>{t('Period', 'Dönem')}: {generatedReport.reportingPeriod}</small></p>
              <pre className="copilot-report-json">{JSON.stringify(generatedReport.metrics, null, 2)}</pre>
              <p className="copilot-report-notice">{generatedReport.confidentialityNotice}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
