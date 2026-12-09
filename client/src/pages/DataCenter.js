import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../LanguageContext';
import { STREAMED_ROBOT_IDS, telemetryLabel } from '../components/telemetryQuality';
import { readRobotFeed, subscribeTelemetryObservations } from '../components/telemetryStream';
import { useTelemetry } from '../components/robotTelemetry';
import { MONITORED_ROBOT_BY_ID, TELEMETRY_ROWS, monitoredAxisUnit, monitoredRobotName } from '../components/robotMonitoringCatalog';
import RobotCameraPreview from '../components/RobotCameraPreview';
import Sparkline, { traceStyle } from '../components/RobotTelemetrySparkline';
import './DataCenter.css';

const RobotMonitoringScene = lazy(() => import('../components/RobotMonitoringScene'));
const SIMULATED_ROBOTS = TELEMETRY_ROWS.filter((robot) => !STREAMED_ROBOT_IDS.includes(robot.key));
const MAX_SAMPLES_PER_ROBOT = 100;
const SIMULATION_SAMPLE_HZ = 4;
const AXIS_DECIMALS = 3;
const ROWS_PER_PAGE = 25;
const SAMPLE_QUALITY = {
  valid: ['Valid', 'Geçerli'],
  'clock-skew': ['Clock skew', 'Saat farkı'],
  'stale-at-reception': ['Stale on arrival', 'Alındığında eski'],
};
const roundAxis = (value) => Number(value.toFixed(AXIS_DECIMALS)) || 0;

class CameraSceneBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFailure();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function addSamples(current, samples) {
  let next = current;
  for (const sample of samples) {
    const previous = next[sample.robotId] ?? [];
    const latest = previous[0];
    if (latest && sample.sourceTimestamp <= latest.sourceTimestamp) continue;
    if (latest && sample.classification === 'simulation'
      && sample.joints.every((value, index) => roundAxis(value) === roundAxis(latest.joints[index]))) continue;
    if (next === current) next = { ...current };
    next[sample.robotId] = [sample, ...previous.slice(0, MAX_SAMPLES_PER_ROBOT - 1)];
  }
  return next;
}

function UtcTimestamp({ value }) {
  const iso = new Date(value).toISOString();
  return <time dateTime={iso}>{iso.slice(0, -1).replace('T', ' ')}</time>;
}

function downloadSamples(samples) {
  const header = 'timestamp_utc,robot_id,source,quality,axis,value,unit';
  const lines = samples.flatMap(({ robotId, sourceTimestamp, classification, quality, joints, rail }) => {
    const robot = MONITORED_ROBOT_BY_ID[robotId];
    const key = [new Date(sourceTimestamp).toISOString(), robotId, classification, quality].join(',');
    const axes = joints.map((value, index) => {
      const unit = monitoredAxisUnit(robot, index);
      return `${key},${robot.axes[index]},${value},${unit === '°' ? 'deg' : unit}`;
    });
    if (rail != null) axes.push(`${key},rail,${rail},m`);
    return axes;
  });
  const url = URL.createObjectURL(new Blob([[header, ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'matisse-robot-telemetry.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function RobotMonitor({ robot, records, simulation, now, language, showCameras, sceneUnavailable, focused, onFocus }) {
  const tr = language === 'tr';
  const name = monitoredRobotName(robot);
  const physical = STREAMED_ROBOT_IDS.includes(robot.key);
  const feed = physical ? readRobotFeed(robot.key, now) : null;
  const values = physical ? feed.joints : simulation?.values;
  const status = physical ? feed.status : 'simulation';
  const traces = useMemo(() => {
    const recent = records?.slice(0, 48).reverse() ?? [];
    return robot.axes.map((_, index) => recent.map((sample) => sample.joints[index]));
  }, [records, robot]);

  return (
    <li className="data-center-robot" data-robot={robot.key}>
      <div className="data-center-robot-head">
        <div>
          <h3>{name}</h3>
          <p>{tr ? robot.metaTr : robot.meta} · {physical ? (tr ? 'Fiziksel telemetri' : 'Physical telemetry') : (tr ? 'Dijital ikiz' : 'Digital twin')}</p>
        </div>
        <span className="data-center-status" data-status={status}>{telemetryLabel(status, language)}</span>
      </div>
      <div className="data-center-robot-body">
        <div className="data-center-axis-panel">
          <dl className="data-center-axes">
            {robot.axes.map((axis, index) => (
              <div key={axis}>
                <dt><svg viewBox="0 0 12 4" aria-hidden="true"><line x1="0" y1="2" x2="12" y2="2" style={traceStyle(index)} /></svg>{axis}</dt>
                <dd>{Number.isFinite(values?.[index]) ? <>{Number(values[index].toFixed(robot.digits))} <small>{monitoredAxisUnit(robot, index)}</small></> : '—'}</dd>
              </div>
            ))}
            {feed?.rail != null && <div><dt>{tr ? 'Ray' : 'Rail'}</dt><dd>{feed.rail.toFixed(3)} <small>m</small></dd></div>}
          </dl>
          <Sparkline traces={physical ? traces : simulation?.traces} horizontalLabel={tr ? 'Örnekler' : 'Samples'}
            emptyLabel={tr ? 'Örnekler bekleniyor' : 'Awaiting samples'} />
        </div>
        {showCameras && <RobotCameraPreview robotId={robot.key} robotName={name} language={language}
          onFocus={() => onFocus(focused ? '' : robot.key)} focused={focused} unavailable={sceneUnavailable} />}
      </div>
      {physical && <p className="data-center-last-sample">
        {feed.timestamp
          ? <>{tr ? 'Son kaynak zamanı (UTC)' : 'Last source time (UTC)'} · <UtcTimestamp value={feed.timestamp} /></>
          : (tr ? 'Geçerli fiziksel örnek bekleniyor' : 'Awaiting a valid physical sample')}
      </p>}
    </li>
  );
}

export default function DataCenter() {
  const { language } = useLanguage();
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const [selectedRobot, setSelectedRobot] = useState('');
  const [records, setRecords] = useState({});
  const [frozenRecords, setFrozenRecords] = useState(null);
  const [showCameras, setShowCameras] = useState(true);
  const [sceneUnavailable, setSceneUnavailable] = useState(false);
  const [page, setPage] = useState(0);
  const [now, setNow] = useState(Date.now);
  const monitorRef = useRef(null);
  const robotsRef = useRef(null);
  const simulation = useTelemetry(SIMULATION_SAMPLE_HZ);

  useEffect(() => {
    const unsubscribe = subscribeTelemetryObservations(({ sample }) => {
      if (sample) setRecords((current) => addSamples(current, [sample]));
    });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { unsubscribe(); clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (document.hidden) return;
    const sourceTimestamp = Date.now();
    const samples = SIMULATED_ROBOTS.flatMap((robot) => {
      const joints = simulation[robot.key]?.values;
      if (!joints || joints.length !== robot.axes.length || !joints.every(Number.isFinite)) return [];
      return [{ robotId: robot.key, classification: 'simulation', quality: 'simulated', sourceTimestamp, joints }];
    });
    if (samples.length) setRecords((current) => addSamples(current, samples));
  }, [simulation]);

  const chooseRobot = (id, fromCamera = false) => {
    setSelectedRobot(id);
    setPage(0);
    if (fromCamera) requestAnimationFrame(() => robotsRef.current?.scrollIntoView?.({ block: 'start' }));
    else monitorRef.current.scrollTop = 0;
  };
  const data = frozenRecords ?? records;
  const robots = selectedRobot ? [MONITORED_ROBOT_BY_ID[selectedRobot]] : TELEMETRY_ROWS;
  const samples = useMemo(() => selectedRobot ? data[selectedRobot] ?? [] : Object.values(data).flat()
    .sort((a, b) => b.sourceTimestamp - a.sourceTimestamp), [data, selectedRobot]);
  const pageCount = Math.ceil(samples.length / ROWS_PER_PAGE);
  const pageSamples = samples.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
  const showRail = pageSamples.some((sample) => sample.rail != null);
  const showQuality = pageSamples.some((sample) => SAMPLE_QUALITY[sample.quality]);
  const numberFormat = useMemo(() => new Intl.NumberFormat(tr ? 'tr-TR' : 'en-GB', { maximumFractionDigits: AXIS_DECIMALS }), [tr]);
  const transport = readRobotFeed(STREAMED_ROBOT_IDS[0], now).transport;
  const pendingMessage = !selectedRobot || STREAMED_ROBOT_IDS.includes(selectedRobot) ? {
    connecting: t('Connecting to the telemetry API…', 'Telemetri API’sine bağlanılıyor…'),
    disconnected: t('The connection to the telemetry API could not be established or was lost.',
      'Telemetri API’siyle bağlantı kurulamadı veya bağlantı kesildi.'),
    open: t('Connected to the telemetry API. No valid samples have arrived for this selection yet.',
      'Telemetri API’sine bağlanıldı. Bu seçim için henüz geçerli örnek gelmedi.'),
  }[transport] : t('Awaiting simulation samples…', 'Simülasyon örnekleri bekleniyor…');
  const emptyMessage = frozenRecords ? t('No samples for this robot in the paused table.', 'Duraklatılan tabloda bu robota ait örnek yok.') : pendingMessage;

  return (
    <div className="data-center" ref={monitorRef}>
      <CameraSceneBoundary onFailure={() => setSceneUnavailable(true)}>
        <Suspense fallback={null}><RobotMonitoringScene /></Suspense>
      </CameraSceneBoundary>
      <div className="data-center-content">
        <header className="data-center-heading">
          <div>
            <h1>{t('Data Center', 'Veri Merkezi')}</h1>
            <p>{t('Live physical telemetry and simulated robot motion with virtual cameras.',
              'Canlı fiziksel telemetri, simülasyon hareketleri ve sanal robot kameraları.')}</p>
          </div>
          <div className="data-center-actions">
            <label>Robot
              <select value={selectedRobot} onChange={(event) => chooseRobot(event.target.value)}>
                <option value="">{t('All robots', 'Tüm robotlar')}</option>
                {TELEMETRY_ROWS.map((robot) => <option key={robot.key} value={robot.key}>{monitoredRobotName(robot)}</option>)}
              </select>
            </label>
            <button type="button" aria-pressed={showCameras} onClick={() => setShowCameras((show) => !show)}>
              {t('Cameras', 'Kameralar')}
            </button>
          </div>
        </header>

        <section className="data-center-records" aria-labelledby="data-center-samples">
          <div className="data-center-toolbar">
            <div>
              <h2 id="data-center-samples">{t('Recent samples', 'Son örnekler')}</h2>
              <p>{t(`Up to ${MAX_SAMPLES_PER_ROBOT} per robot in this tab. Simulation rows are added when axes change.`,
                `Bu sekmede robot başına en fazla ${MAX_SAMPLES_PER_ROBOT} örnek tutulur. Simülasyon satırları eksenler değiştiğinde eklenir.`)}</p>
            </div>
            <div className="data-center-actions">
              <button type="button" aria-pressed={Boolean(frozenRecords)} disabled={!samples.length && !frozenRecords} onClick={() => {
                setFrozenRecords(frozenRecords ? null : records);
                setPage(0);
              }}>{frozenRecords ? t('Resume table', 'Tabloyu sürdür') : t('Pause table', 'Tabloyu duraklat')}</button>
              <button type="button" disabled={!samples.length} onClick={() => downloadSamples(samples)}>{t('Download CSV', 'CSV indir')}</button>
            </div>
          </div>
          {samples.length === 0 ? (
            <p className="data-center-empty" role="status">{emptyMessage}</p>
          ) : (
            <>
              <div className="data-center-table" role="region" aria-labelledby="data-center-samples" tabIndex={0}>
                <table>
                  <thead><tr>
                    <th scope="col">Robot</th>
                    <th scope="col" aria-sort="descending">{t('Sample time (UTC)', 'Örnek zamanı (UTC)')}</th>
                    <th scope="col">{t('Source', 'Kaynak')}</th>
                    <th scope="col">{t('Axes', 'Eksenler')}</th>
                    {showRail && <th scope="col">{t('Rail (m)', 'Ray (m)')}</th>}
                    {showQuality && <th scope="col">{t('Sample quality', 'Örnek kalitesi')}</th>}
                  </tr></thead>
                  <tbody>
                    {pageSamples.map((sample) => {
                      const robot = MONITORED_ROBOT_BY_ID[sample.robotId];
                      const simulated = sample.classification === 'simulation';
                      return (
                        <tr key={`${sample.robotId}-${sample.sourceTimestamp}`}>
                          <th scope="row">{monitoredRobotName(robot)}</th>
                          <td><UtcTimestamp value={sample.sourceTimestamp} /></td>
                          <td>{simulated ? t('Simulation', 'Simülasyon') : t('Physical', 'Fiziksel')}</td>
                          <td className="data-center-table-axes">{sample.joints.map((value, index) => (
                            <span key={robot.axes[index]}>{robot.axes[index]} {numberFormat.format(roundAxis(value))}{monitoredAxisUnit(robot, index)}</span>
                          ))}</td>
                          {showRail && <td>{sample.rail == null ? '—' : numberFormat.format(sample.rail)}</td>}
                          {showQuality && <td data-quality={sample.quality}>{SAMPLE_QUALITY[sample.quality]?.[tr ? 1 : 0] ?? '—'}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {pageCount > 1 && <div className="data-center-pagination data-center-actions">
                <span>{numberFormat.format(samples.length)} {t('samples', 'örnek')} · {page + 1}/{pageCount}</span>
                <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>{t('Previous', 'Önceki')}</button>
                <button type="button" disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}>{t('Next', 'Sonraki')}</button>
              </div>}
            </>
          )}
        </section>

        {sceneUnavailable && <p className="data-center-scene-error" role="status">
          {t('The 3D scene could not start. Physical telemetry remains available when connected.',
            '3B sahne başlatılamadı. Bağlantı varsa fiziksel telemetri kullanılabilir.')}
        </p>}
        <ul ref={robotsRef} className={selectedRobot ? 'data-center-robots is-focused' : 'data-center-robots'}
          aria-label={t('Robot monitors', 'Robot izleme panelleri')}>
          {robots.map((robot) => <RobotMonitor key={robot.key} robot={robot} records={records[robot.key]}
            simulation={simulation[robot.key]} now={now} language={language} showCameras={showCameras} sceneUnavailable={sceneUnavailable}
            focused={Boolean(selectedRobot)} onFocus={(id) => chooseRobot(id, true)} />)}
        </ul>
      </div>
    </div>
  );
}
