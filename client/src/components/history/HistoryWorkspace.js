import React, { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { readRobotFeed, subscribeTelemetryObservations } from '../telemetryStream';
import { STREAMED_ROBOT_IDS } from '../telemetrySchema';
import { telemetryLabel } from '../telemetryQuality';
import { inspection } from '../inspectionState';
import { analyze, SERIES } from './analytics';
import { createMemoryHistory } from './historyAdapter';
import { createRecorder, eventLabel } from './recorder';
import { createReplayController, dataIntervals, PLAYBACK_SPEEDS } from './replay';
import { exportRecording, importRecording } from './recordingFile';
import HistoryQuality from './HistoryQuality';
import './HistoryWorkspace.css';

const AnalyticsCharts = lazy(() => import(/* webpackChunkName: "history-charts" */ './AnalyticsCharts'));
const ROBOT = { ur10e: 'UR10e', kawasaki: 'Kawasaki RS005L' };
const stamp = (time) => time == null ? '—' : new Date(time).toISOString();
const shortTime = (time) => time == null ? '—' : stamp(time).slice(11, 23);
const EMPTY = [];

function playbackMode(state) {
  if (state.status === 'live') return null;
  if (state.status === 'unavailable') return 'unavailable';
  if (state.status === 'playing') return 'replay';
  if (state.datasetId === 'live-session') return 'recorded-session';
  if (state.datasetId === 'synthetic-demo') return 'simulation';
  return 'replay';
}

function download(text, extension, robot, label) {
  const url = URL.createObjectURL(new Blob([text], { type: extension === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = ['matisse', robot, label].join('-') + '.' + extension;
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export default function HistoryWorkspace({ request, visible, inVR, language, presentation, onMode, onClose,
  contextRef, onTrajectory, baseMode }) {
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const [recorder] = useState(createRecorder);
  const datasetCounter = useRef(0);
  const [replay] = useState(() => createReplayController({
    onChange(state) {
      presentation.write(state.status === 'live' ? null : state.sample || { robotId: state.robotId });
      onMode(playbackMode(state));
    },
    onEvent(category, state) {
      recorder.event(category, { source: 'replay', robotId: state.robotId, timelineTimestamp: state.timestamp, datasetKey: datasetCounter.current });
    },
  }));
  const state = useSyncExternalStore(replay.subscribe, replay.snapshot);
  const [section, setSection] = useState('timeline');
  const [robotId, setRobotId] = useState(request.robotId || 'ur10e');
  const [dataset, setDataset] = useState(null);
  const [ranges, setRanges] = useState(EMPTY);
  const [series, setSeries] = useState(EMPTY);
  const [pathOn, setPathOn] = useState(false);
  const [recording, setRecording] = useState(() => recorder.snapshot());
  const [showRecorder, setShowRecorder] = useState(false);
  const [filter, setFilter] = useState('');
  const [severity, setSeverity] = useState('');
  const [error, setError] = useState('');
  const [jump, setJump] = useState('');
  const pending = useRef(null);
  const pendingQuery = useRef(null);
  const fileRef = useRef(null);
  const activeMode = playbackMode(state) || (baseMode === 'live' || baseMode === 'simulation' ? baseMode : 'unavailable');

  const refresh = () => setRecording(recorder.snapshot());
  useEffect(() => {
    const unsubscribe = subscribeTelemetryObservations(recorder.observe);
    return () => {
      unsubscribe();
      replay.dispose();
      pending.current?.abort();
      presentation.write(null);
      contextRef.current = null;
    };
  }, [contextRef, presentation, recorder, replay]);

  useEffect(() => {
    if (!visible || inVR) return undefined;
    const timer = setInterval(() => setRecording(recorder.snapshot()), 600);
    setRecording(recorder.snapshot());
    return () => clearInterval(timer);
  }, [recorder, visible, inVR]);

  useEffect(() => {
    const { view } = request;
    if (view !== 'live') setSection(view);
    if (request.robotId) setRobotId(request.robotId);
    if (view === 'live') {
      pending.current?.abort();
      pendingQuery.current?.abort();
      replay.live();
      setPathOn(false);
    }
  }, [request, replay]);

  useEffect(() => {
    if (!dataset) return undefined;
    const adapter = createMemoryHistory(dataset.samples);
    const controller = new AbortController();
    pendingQuery.current = controller;
    const { signal } = controller;
    (async () => {
      try {
        const available = await adapter.available({ signal });
        if (signal.aborted) return;
        setRanges(available);
        const range = available.find((entry) => entry.robotId === robotId);
        if (!range) {
          setSeries(EMPTY);
          replay.load(robotId, EMPTY, dataset.kind);
          return;
        }
        const result = await adapter.query({ robotId, start: range.start, end: range.end, limit: range.count, signal });
        if (signal.aborted) return;
        setSeries(result.samples);
        replay.load(robotId, result.samples, dataset.kind);
      } catch (cause) {
        if (!signal.aborted) setError('history');
      }
    })();
    return () => controller.abort();
  }, [dataset, replay, robotId]);

  useEffect(() => {
    contextRef.current = () => {
      const current = recorder.snapshot();
      const snap = replay.snapshot();
      const mode = playbackMode(snap) || baseMode;
      const range = snap.start != null && snap.end != null ? { start: snap.start, end: snap.end } : null;
      return {
        mode,
        robotId,
        count: series.length,
        dataset: dataset?.kind ?? null,
        range,
        replayTimestamp: snap.timestamp ?? null,
        samples: series,
        events: current.events.slice(-10),
        latestEvent: current.events.at(-1),
        latestEventLabel: current.events.length ? eventLabel(current.events.at(-1), language) : null,
        recordingQuality: current.recordingQuality ? {
          accepted: current.recordingQuality.accepted,
          rejected: current.recordingQuality.rejected,
          duplicates: current.recordingQuality.duplicates ?? 0,
          outOfOrder: current.recordingQuality.outOfOrder ?? 0,
          gaps: current.recordingQuality.gaps,
        } : null,
        seek: (time) => {
          if (snap.status === 'live') replay.load(robotId, series, dataset?.kind);
          replay.seek(time);
        },
      };
    };
  }, [contextRef, recorder, replay, baseMode, series, dataset, language, robotId]);

  const selectDataset = (next) => {
    replay.live();
    setError('');
    setRanges(EMPTY);
    setSeries(EMPTY);
    setDataset({ ...next, key: ++datasetCounter.current });
    setPathOn(false);
    if (!next.samples.some((sample) => sample.robotId === robotId)) setRobotId(next.samples[0]?.robotId ?? robotId);
  };

  const getDataset = async (load) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const next = await load();
      if (!controller.signal.aborted) selectDataset(next);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message === 'file-size' ? 'file-size' : 'import');
    }
  };

  const hasRange = state.start != null && state.end != null;
  const activeRange = hasRange ? state : ranges.find((entry) => entry.robotId === robotId);
  const intervals = useMemo(() => dataIntervals(series), [series]);
  const analysis = useMemo(() => (section === 'analytics' || section === 'quality') && series.length ? analyze(series) : null, [section, series]);
  const eventEntries = useMemo(() => [
    ...(dataset?.events ?? []).map((entry) => ({ ...entry, key: 'dataset-' + entry.id })),
    ...recording.events.filter((entry) => dataset?.kind !== 'live-session' || !dataset.events.includes(entry))
      .map((entry) => ({ ...entry, key: 'workspace-' + entry.id })),
  ].filter((entry) => !entry.robotId || entry.robotId === robotId).sort((a, b) => b.timestamp - a.timestamp)
    .map((entry) => ({ ...entry, label: eventLabel(entry, language), position: entry.timelineTimestamp ?? entry.timestamp })),
  [dataset, language, recording.events, robotId]);
  const markers = eventEntries.filter((entry) => {
    const fromWorkspace = entry.key.startsWith('workspace-');
    return activeRange && entry.position >= activeRange.start && entry.position <= activeRange.end &&
      (!fromWorkspace || (dataset?.kind === 'live-session' && entry.source === 'mongo-sse') ||
        (entry.source === 'replay' && entry.datasetKey === dataset?.key));
  });

  const showPath = pathOn && state.status !== 'live';
  useEffect(() => {
    onTrajectory(showPath && series.length ? { samples: series, robotId } : null);
    return () => onTrajectory(null);
  }, [onTrajectory, robotId, series, showPath]);

  const seek = (time) => {
    if (state.status === 'live') replay.load(robotId, series, dataset?.kind);
    replay.seek(time);
  };
  const restoreLive = () => {
    pending.current?.abort();
    pendingQuery.current?.abort();
    replay.live();
    setPathOn(false);
  };
  const handleExport = (csv, includeAnalytics) => {
    if (!series.length) return;
    const result = includeAnalytics ? analyze(series) : null;
    const analytics = result ? { series: SERIES.map(({ id, unit }) => ({ id, unit, ...result.stats[id] })),
      frequency: result.frequency, gaps: result.gaps, railMissing: result.railMissing } : undefined;
    const extension = csv ? 'csv' : 'json';
    download(exportRecording(dataset, robotId, { csv, analytics }), extension, robotId, csv && includeAnalytics ? 'analytics' : 'recording');
  };

  if (!visible || inVR) return null;
  const format = (key) => ({
    'synthetic-demo': t('Synthetic demonstration', 'Sentetik gösterim'),
    'live-session': t('Local recording from live SSE', 'Canlı SSE akışından yerel kayıt'),
    imported: t('Imported recording · declared provenance', 'İçe aktarılan kayıt · beyan edilen kaynak'),
  })[key];
  const controlsEnabled = Boolean(activeRange && series.length);
  const track = ({ start, end }) => {
    const span = Math.max(1, activeRange.end - activeRange.start);
    return { left: 100 * (start - activeRange.start) / span + '%', width: 100 * (end - start) / span + '%' };
  };
  const jumpTime = () => {
    const parts = jump.trim().match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,3}))?Z$/);
    const canonical = parts && parts[1] + '.' + (parts[2] || '').padEnd(3, '0') + 'Z';
    const time = canonical ? Date.parse(canonical) : NaN;
    if (!Number.isFinite(time) || stamp(time) !== canonical || time < activeRange.start || time > activeRange.end) setError('jump');
    else { setError(''); seek(time); }
  };
  const datasetName = dataset && format(dataset.kind);
  const sections = [['timeline', t('Replay timeline', 'Tekrar oynatma zaman çizelgesi')],
    ['analytics', t('Analytics', 'Analiz')], ['events', t('Events', 'Olaylar')], ['quality', t('Data quality', 'Veri kalitesi')]];
  return <section className="history-workspace" aria-label={t('Historical telemetry workspace', 'Geçmiş telemetri çalışma alanı')}>
    {section !== 'timeline' && <div className="history-pane" aria-label={sections.find(([id]) => id === section)?.[1]}>
      <div className="history-pane-header"><h2>{sections.find(([id]) => id === section)?.[1]}</h2>
        <button type="button" onClick={() => setSection('timeline')} aria-label={t('Hide analysis panel', 'Analiz panelini gizle')}>×</button></div>
      {section === 'analytics' && (analysis && activeRange ? <>
        <p>{ROBOT[robotId]} · {datasetName} · {analysis.gaps} {t('gap intervals', 'boşluk aralığı')} · {analysis.railMissing} {t('without rail', 'ray ölçümü eksik')}</p>
        <p>{t('Observed frequency distribution', 'Gözlenen frekans dağılımı')} (Hz) · &lt;1 ({analysis.frequency.below1}) ·
          1–&lt;4 ({analysis.frequency.from1To4}) · 4–&lt;10 ({analysis.frequency.from4To10}) · ≥10 ({analysis.frequency.atLeast10})</p>
        <Suspense fallback={<p>{t('Loading plots…', 'Grafikler yükleniyor…')}</p>}>
          <AnalyticsCharts analysis={analysis} range={activeRange} cursor={state.timestamp ?? activeRange.start}
            seek={seek} events={markers} language={language} />
        </Suspense>
      </> : <p>{t('Load a session, recording file, or synthetic demonstration to view measured series.', 'Ölçüm serilerini görmek için oturum, kayıt dosyası veya sentetik gösterim yükleyin.')}</p>)}
      {section === 'quality' && <HistoryQuality language={language}
        observations={recording.observations.all} recordingQuality={recording.recordingQuality} dataset={dataset}
        analysis={analysis} feed={readRobotFeed(robotId)} simulation={inspection} />}
      {section === 'events' && <>
        <div className="history-row">
          <label>{t('Category', 'Kategori')} <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">{t('All categories', 'Tüm kategoriler')}</option>
            {[...new Set(eventEntries.map((entry) => entry.category))].map((category) =>
              <option key={category} value={category}>{eventLabel({ category }, language)}</option>)}
          </select></label>
          <label>{t('Severity', 'Önem')} <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="">{t('All severities', 'Tümü')}</option><option value="info">{t('Information', 'Bilgi')}</option>
            <option value="warning">{t('Warning', 'Uyarı')}</option>
          </select></label>
        </div>
        <ol className="history-events">{eventEntries.filter((entry) => (!filter || filter === entry.category) && (!severity || severity === entry.severity)).map((entry) =>
          <li key={entry.key} data-severity={entry.severity}><time dateTime={stamp(entry.timestamp)}>{stamp(entry.timestamp)}</time>
            <span>{entry.label} · {entry.robotId ? ROBOT[entry.robotId] + ' · ' : ''}{entry.source}</span>
            {markers.includes(entry) && <button type="button" onClick={() => seek(entry.position)}>{t('Seek', 'Git')}</button>}
          </li>)}</ol>
        {!eventEntries.some((entry) => (!filter || filter === entry.category) && (!severity || severity === entry.severity)) &&
          <p>{t('No matching events.', 'Eşleşen olay bulunamadı.')}</p>}
      </>}
    </div>}
    <div className="history-timeline" data-mode={activeMode}>
      <div className="history-row history-title">
        <strong>{t('Replay timeline', 'Tekrar oynatma zaman çizelgesi')}</strong>
        <span className="history-mode">{telemetryLabel(activeMode, language)}</span>
        <span className="history-spacer" />
        <button type="button" disabled={state.status === 'live'} onClick={restoreLive}>{t('Return to live', 'Canlıya dön')}</button>
        <button type="button" onClick={onClose} aria-label={t('Collapse timeline', 'Zaman çizelgesini daralt')}>×</button>
      </div>
      <div className="history-row">
        <label>{t('Robot', 'Robot')} <select aria-label={t('History robot', 'Geçmiş veri robotu')} value={robotId} onChange={(event) => {
          setPathOn(false);
          setRobotId(event.target.value);
        }}>
          {STREAMED_ROBOT_IDS.map((id) => <option key={id} value={id}>{ROBOT[id]}</option>)}
        </select></label>
        <button type="button" aria-expanded={showRecorder} onClick={() => setShowRecorder(!showRecorder)}>
          {t('Session recorder', 'Oturum kaydedici')}{recording.active ? ' ●' : ''}
        </button>
        <button type="button" onClick={() => fileRef.current.click()}>{t('Import JSON', 'JSON içe aktar')}</button>
        <input type="file" accept=".json,application/json" hidden ref={fileRef} onChange={(event) => {
          const file = event.target.files[0];
          event.target.value = '';
          if (file) getDataset(() => importRecording(file));
        }} />
        <button type="button" onClick={() => getDataset(async () => (await import(/* webpackChunkName: "history-demo" */ './demoRecording')).demonstration())}>
          {t('Synthetic demo', 'Sentetik gösterim')}
        </button>
      </div>
      {showRecorder && <div className="history-recorder">
        <p>{t('Source', 'Kaynak')} · MongoDB / SSE · {(recording.duration / 1000).toFixed(1)} s ·
          {' '}{recording.count} {t('samples', 'örnek')} · {recording.robots.map((id) => ROBOT[id]).join(', ') || '—'}</p>
        {recording.recordingQuality && <p>{recording.recordingQuality.accepted} {t('accepted', 'kabul')} ·
          {' '}{recording.recordingQuality.rejected} {t('rejected', 'ret')} · {recording.recordingQuality.gaps} {t('gaps', 'boşluk')}</p>}
        <div className="history-row">
          <button type="button" disabled={recording.active} onClick={() => { recorder.start(); refresh(); }}>{t('Start recording', 'Kaydı başlat')}</button>
          <button type="button" disabled={!recording.active} onClick={() => { recorder.stop(); refresh(); }}>{t('Stop recording', 'Kaydı durdur')}</button>
          <button type="button" disabled={recording.active || !recording.latest?.samples.length} onClick={() => {
            pending.current?.abort();
            selectDataset(recording.latest);
          }}>{t('Load recorded session', 'Kayıtlı oturumu yükle')}</button>
          <button type="button" disabled={recording.active || !recording.latest} onClick={() => {
            if (dataset?.kind === 'live-session') {
              restoreLive();
              setDataset(null);
              setSeries(EMPTY);
              setRanges(EMPTY);
            }
            recorder.clear();
            refresh();
          }}>{t('Clear recording', 'Kaydı temizle')}</button>
        </div>
      </div>}
      {datasetName ? <p className="history-source">{datasetName}{dataset.kind === 'imported' &&
        ' · ' + [...new Set(dataset.samples.map((sample) => sample.classification))].join(', ')}
        {' · '}{series.length} {t('samples', 'örnek')}{!series.length && ' · ' + t('No data for this robot.', 'Bu robot için veri yok.')}</p>
        : <p className="history-source">{t('Production archive unavailable. Load a local session, recording file, or synthetic demo.',
          'Üretim arşivi yok. Yerel oturum, kayıt dosyası veya sentetik gösterim yükleyin.')}</p>}
      {controlsEnabled && <div className="history-transport">
        <div className="history-row history-times">
          <time dateTime={stamp(activeRange.start)}>{stamp(activeRange.start).slice(0, 10)} · {shortTime(activeRange.start)}</time>
          <strong data-replay-time={state.timestamp ?? activeRange.start}>{shortTime(state.timestamp ?? activeRange.start)} UTC</strong>
          <time dateTime={stamp(activeRange.end)}>{shortTime(activeRange.end)}</time>
        </div>
        <div className="history-track" aria-label={t('Available and missing data intervals', 'Mevcut ve eksik veri aralıkları')}>
          {intervals.available.map((entry) => <span key={entry.start} data-interval="available" style={track(entry)} />)}
          {intervals.gaps.map((entry) => <span key={entry.start} data-interval="gap" style={track(entry)} />)}
          {markers.map((entry) => <button key={entry.key} type="button" style={track({ start: entry.position, end: entry.position })}
            title={entry.label} aria-label={entry.label} data-severity={entry.severity} onClick={() => seek(entry.position)} />)}
        </div>
        <div className="history-range-legend"><span>{t('Available', 'Mevcut')}</span><span>{t('Gap ≥ 10 s', 'Boşluk ≥ 10 sn')}</span></div>
        <input className="history-scrubber" type="range" min={0} max={Math.max(1, activeRange.end - activeRange.start)} step={1}
          disabled={activeRange.start === activeRange.end} value={(state.timestamp ?? activeRange.start) - activeRange.start}
          aria-label={t('Replay scrubber', 'Tekrar oynatma zaman imleci')}
          aria-valuetext={stamp(state.timestamp ?? activeRange.start)} onChange={(event) => seek(activeRange.start + Number(event.target.value))} />
        <div className="history-row">
          <button type="button" onClick={() => {
            if (state.status === 'playing') replay.pause();
            else {
              if (state.status === 'live') replay.load(robotId, series, dataset.kind);
              replay.play();
            }
          }}>{state.status === 'playing' ? t('Pause', 'Duraklat') : t('Play', 'Oynat')}</button>
          <button type="button" disabled={!hasRange} onClick={replay.stop}>{t('Stop', 'Durdur')}</button>
          <button type="button" disabled={!hasRange} onClick={() => replay.step(-1)} aria-label={t('Previous sample', 'Önceki örnek')}>←</button>
          <button type="button" disabled={!hasRange} onClick={() => replay.step(1)} aria-label={t('Next sample', 'Sonraki örnek')}>→</button>
          <label>{t('Speed', 'Hız')} <select value={state.speed} onChange={(event) => replay.speed(Number(event.target.value))}>
            {PLAYBACK_SPEEDS.map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
          </select></label>
          <span className="history-pose" role={state.quality === 'gap' ? 'status' : undefined}>
            {state.sample && state.sample.rail == null ? t('Rail unavailable · robot hidden', 'Ray verisi yok · robot gizli')
              : state.quality === 'gap' ? t('Gap · last observed pose held', 'Boşluk · son gözlenen poz tutuluyor')
                : state.quality === 'observed' ? t('Observed pose', 'Gözlenen poz')
                  : state.quality === 'held' ? t('Last observed pose held', 'Son gözlenen poz tutuluyor') : ''}
          </span>
        </div>
      </div>}
      <div className="history-row history-footer">
        {sections.slice(1).map(([id, label]) => <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(section === id ? 'timeline' : id)}>{label}</button>)}
        {controlsEnabled && <details><summary>{t('Seek and export', 'Zamana git ve dışa aktar')}</summary>
          <div className="history-row history-tools">
            <form className="history-row" onSubmit={(event) => { event.preventDefault(); jumpTime(); }}>
              <input aria-label={t('Jump to UTC timestamp', 'UTC zamanına git')} placeholder="YYYY-MM-DDTHH:mm:ssZ" value={jump}
                onChange={(event) => setJump(event.target.value)} />
              <button type="submit">{t('Jump', 'Git')}</button>
            </form>
            <button type="button" onClick={() => handleExport(false, true)}>{t('Export JSON', 'JSON dışa aktar')}</button>
            <button type="button" onClick={() => handleExport(true, false)}>{t('Samples CSV', 'Örnekler CSV')}</button>
            <button type="button" onClick={() => handleExport(true, true)}>{t('Analytics CSV', 'Analiz CSV')}</button>
          </div>
        </details>}
        {controlsEnabled && state.status !== 'live' && <label className="history-path">
          <input type="checkbox" checked={pathOn} onChange={(event) => setPathOn(event.target.checked)} />
          {t('Model-calculated TCP path', 'Modelden hesaplanan TCP izi')}
        </label>}
      </div>
      {error && <p role="alert" className="history-error">
        {error === 'file-size' ? t('Maximum file size is 16 MiB.', 'Azami dosya boyutu 16 MiB.')
          : error === 'jump' ? t('Enter an ISO UTC timestamp within this recording’s range.', 'Kayıt aralığı içinde ISO UTC zaman damgası girin.')
            : error === 'history' ? t('The requested samples could not be read.', 'İstenen örnekler okunamadı.')
              : t('Unsupported or malformed recording file.', 'Desteklenmeyen veya bozuk kayıt dosyası.')}
      </p>}
    </div>
  </section>;
}
