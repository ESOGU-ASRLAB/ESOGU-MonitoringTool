import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import { COLLISION_CELLS, PROXIMITY_MM } from './robotCollisions';
import { createCollisionCapture } from './robotCollisionSnapshot';
import { ASSET_CELL_BY_ID } from './assetRegistry';
import { readRobotFeed } from './telemetryStream';
import { telemetryLabel } from './telemetryQuality';
import './RobotKinematicMonitor.css';

const PARTS = {
  base: ['Base', 'Taban'],
  shoulder: ['Shoulder', 'Omuz'],
  upperarm: ['Upper arm', 'Üst kol'],
  forearm: ['Forearm', 'Ön kol'],
  wrist1: ['Wrist 1', 'Bilek 1'],
  wrist2: ['Wrist 2', 'Bilek 2'],
  wrist3: ['Wrist 3', 'Bilek 3'],
  tool: ['Tool', 'Takım'],
  'fastening-bit': ['Driver bit', 'Vidalama ucu'],
  'fastening-clamp': ['Clamp', 'Kelepçe'],
  'solid-door': ['Solid door', 'Camsız kapı'],
  'window-door': ['Windowed door', 'Camlı kapı'],
  'door-stand': ['Door stand', 'Kapı sehpası'],
  chassis: ['Chassis', 'Şasi'],
  conveyor: ['Conveyor', 'Konveyör'],
  table: ['Worktable', 'Çalışma masası'],
  rail: ['Linear rail', 'Lineer ray'],
  fitting: ['Door fitting', 'Kapı bağlantı parçası'],
  axis1: ['Gantry rail', 'Portal rayı'],
  axis3_outer: ['Gantry extension', 'Portal uzatma kolu'],
  axis4: ['Axis 4', 'Eksen 4'],
  axis5: ['Axis 5', 'Eksen 5'],
  camera: ['Camera', 'Kamera'],
  bus: ['Bus body', 'Otobüs gövdesi'],
};

const robotName = (id) => {
  if (id === 'robot1' || id === 'robot2') return `Gantry R${id.at(-1)}`;
  const [model, number] = id.replace(/^demo-/, '').split('-');
  return [model === 'ur10e' ? 'UR10e' : 'Kawasaki RS005L', number].filter(Boolean).join(' · ');
};

export function SceneCollisionSampler({ monitor, physics, cell, enabled, physicsEnabled }) {
  const cycle = useRef(null);
  const physicsElapsed = useRef(0);
  useEffect(() => {
    if (enabled && cell && physicsEnabled) {
      physics.select(cell.id);
      physics.start();
    } else {
      physics.stop();
    }
  }, [cell, enabled, physics, physicsEnabled]);

  useEffect(() => {
    if (!enabled || !cell) return undefined;
    monitor.select(cell.id);
    let worker;
    try {
      worker = new Worker(new URL(/* webpackChunkName: "robot-mesh-collision" */ './robotMeshCollision.worker.js', import.meta.url));
    } catch {
      monitor.markUnavailable();
      return undefined;
    }
    const sample = {
      worker,
      capture: createCollisionCapture({ exact: true }),
      elapsed: 0,
      pending: false,
    };
    cycle.current = sample;
    worker.onmessage = ({ data }) => {
      if (cycle.current !== sample) return;
      sample.pending = false;
      monitor.publish(data);
    };
    const fail = () => {
      if (cycle.current !== sample) return;
      cycle.current = null;
      worker.terminate();
      monitor.markUnavailable();
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    sample.fail = fail;
    return () => {
      cycle.current = null;
      worker.terminate();
    };
  }, [cell, enabled, monitor]);

  useFrame(({ scene }, delta) => {
    if (!enabled || !cell) return;
    physicsElapsed.current += delta;
    if (physicsEnabled && physicsElapsed.current >= 0.2) {
      physicsElapsed.current = 0;
      physics.sample(scene);
    }
    const sample = cycle.current;
    if (!sample) return;

    sample.elapsed += delta;
    if (sample.pending || sample.elapsed < 0.2) return;
    sample.elapsed = 0;

    // One snapshot for the selected workcell, with no backlog of old poses.
    try {
      const captured = sample.capture(scene, cell);
      if (!captured) return;
      sample.pending = true;
      sample.worker.postMessage(captured.input, captured.transfers);
    } catch {
      sample.fail();
    }
  });
  return null;
}

function PhysicsAnalysis({ physics, cell, requested, onRequest, language, format }) {
  const { stage, cell: resultCell, result: latest } = useSyncExternalStore(physics.subscribe, physics.read);
  const result = cell === resultCell ? latest : null;
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const active = requested && stage !== 'error';
  const label = t('Physics analysis', 'Fizik analizi');
  const partName = (part) => PARTS[part][tr ? 1 : 0];
  const status = {
    idle: requested ? t('Waiting for the factory to load…', 'Fabrikanın yüklenmesi bekleniyor…') : null,
    loading: t('Loading Rapier…', 'Rapier yükleniyor…'),
    waiting: t('Waiting for a scene sample…', 'Sahne örneği bekleniyor…'),
    error: t('Rapier could not start. Try again.', 'Rapier başlatılamadı. Tekrar deneyin.'),
  }[stage];

  return (
    <section className="robot-physics-analysis" aria-label={label} data-stage={stage}>
      <div className="robot-physics-controls">
        <button type="button" aria-pressed={active} onClick={() => {
          if (stage === 'error' && requested) physics.start();
          else onRequest(!requested);
        }}>
          {active ? t('Stop physics analysis', 'Fizik analizini durdur') : label}
        </button>
      </div>
      {status && <p role="status">{status}</p>}
      {result && (
        <>
          <p>{t('Rapier · sampled pose · approximate contact geometry', 'Rapier · örneklenen poz · yaklaşık temas geometrisi')}</p>
          {!result.complete && <p>{t('Some workcell geometry is unavailable.', 'İstasyon geometrisinin bir bölümü eksik.')}</p>}
          {result.contacts.length === 0 && result.complete && (
            <p>{t('No contact or proximity within', 'Temas ve yakınlaşma saptanmadı. Eşik')} {PROXIMITY_MM} mm.</p>
          )}
          <ul className="robot-physics-results">
            {result.contacts.map(({ key, robot, otherRobot, part, target, mm, point }) => (
              <li key={key}>
                <div className="robot-physics-pair">
                  <span>{robotName(robot)} {partName(part)} ↔ {otherRobot && `${robotName(otherRobot)} `}{partName(target)}</span>
                  <strong data-tone={mm <= 0 ? 'contact' : 'near'}>
                    {mm < 0 ? t('Overlap', 'İç içe geçme') : mm === 0 ? t('Contact', 'Temas') : t('Gap', 'Açıklık')}
                    {mm !== 0 && ` ${format(Math.abs(mm))} mm`}
                  </strong>
                </div>
                <small>{point.map((value, i) => `${'XYZ'[i]} ${format(value)}`).join(' · ')} mm</small>
              </li>
            ))}
          </ul>
          {result.total > result.contacts.length &&
            <p>{result.contacts.length} / {result.total} {t('pairs shown', 'çift gösteriliyor')}</p>}
        </>
      )}
    </section>
  );
}

export default function RobotKinematicMonitor({ monitor, physics, cell, onSelectCell, open, onToggle,
  physicsRequested, onPhysicsRequest, language, mode }) {
  const snapshot = useSyncExternalStore(monitor.subscribe, monitor.read);
  const rows = cell && snapshot.cell === cell.id ? snapshot.rows : [];
  const recent = cell ? snapshot.recent.filter(({ row }) => row.cell === cell.id) : [];
  const unavailable = cell && snapshot.cell === cell.id && snapshot.unavailable;
  useEffect(() => () => physics.stop(), [physics]);
  const locale = language === 'tr' ? 'tr-TR' : 'en-GB';
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const value = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Istanbul' });
  const partName = (part) => PARTS[part][tr ? 1 : 0];
  const title = t('Robot kinematics', 'Robot kinematiği');
  const touching = rows.filter(({ findings }) => findings[0]?.mm === 0).length;
  const ordered = [...rows].sort((a, b) => (a.findings[0]?.mm ?? Infinity) - (b.findings[0]?.mm ?? Infinity));

  const pair = (row, finding) => [
    partName(finding.part),
    [finding.otherId && row.id !== finding.otherId && robotName(finding.otherId), partName(finding.target)].filter(Boolean).join(' '),
  ].join(' ↔ ');

  function pose(row) {
    return (
      <>
        <dl className="robot-kinematic-axes">
          {row.axes.map((axis, i) => (
            <div key={i}>
              <dt>{row.gantry ? 'A' : 'J'}{i + 1}</dt>
              <dd>{value.format(axis)}{row.gantry && i < 3 ? ' mm' : '°'}</dd>
            </div>
          ))}
          {row.railMm != null && (
            <div><dt>{t('Rail', 'Ray')}</dt><dd>{value.format(row.railMm)} mm</dd></div>
          )}
        </dl>
        {row.tcp && (
          <div className="robot-kinematic-tcp">
            <span>{row.gantry ? t('Camera mount', 'Kamera bağlantısı') : 'TCP'} · {t('scene', 'sahne')}</span>
            <span>{row.tcp.map((coordinate, i) => `${'XYZ'[i]} ${value.format(coordinate * 1000)}`).join(' · ')} mm</span>
          </div>
        )}
      </>
    );
  }

  return (
    <aside className="robot-kinematic-monitor" aria-label={title} data-workcell={cell?.id}>
      <details className="robot-kinematic-panel" open={open} onToggle={(event) => {
        if (event.target === event.currentTarget) onToggle(event.currentTarget.open);
      }}>
        <summary>
          <span>{title}</span>
          {touching > 0 && <span className="robot-kinematic-status" data-tone="contact">{touching} {t('in contact', 'temas')}</span>}
        </summary>
        <div className="robot-kinematic-content">
          <select className="robot-kinematic-cell" aria-label={t('Analysis workcell', 'Analiz istasyonu')}
            value={cell?.cellId ?? ''} onChange={(event) => onSelectCell(event.target.value)}>
            <option value="">{t('Choose a workcell', 'Hücre seç')}</option>
            {COLLISION_CELLS.map(({ cellId }) => {
              const assetCell = ASSET_CELL_BY_ID[cellId];
              return <option key={cellId} value={cellId}>{tr ? assetCell.tr : assetCell.label}</option>;
            })}
          </select>
          {cell && <p>{t('Scene proximity ≤', 'Sahne yakınlığı ≤')} {PROXIMITY_MM} mm</p>}
          {rows.length ? (
            <ul className="robot-kinematic-list">
              {ordered.map((row) => {
                const { id, cell, complete, findings } = row;
                const mm = findings[0]?.mm;
                const tone = mm === 0 ? 'contact' : mm != null ? 'near' : complete ? 'clear' : 'pending';
                const label = {
                  contact: t('Contact', 'Temas'),
                  near: t('Near', 'Yakın'),
                  clear: t('No contact', 'Temas yok'),
                  pending: t('Checking geometry', 'Geometri yükleniyor'),
                }[tone];
                const source = cell === 'monitoring' ? mode || readRobotFeed(id).status : 'simulation';
                const sourceLabel = telemetryLabel(source, language);
                return (
                  <li key={`${cell}/${id}`} data-robot={id} data-cell={cell}>
                    <details>
                      <summary>
                        <span>
                          <strong>{robotName(id)}</strong>
                          {cell === 'monitoring' && <small>{sourceLabel}</small>}
                        </span>
                        <span className="robot-kinematic-status" data-tone={tone}>{label}</span>
                      </summary>
                      <div className="robot-kinematic-details">
                        <p>{sourceLabel}{!complete && tone !== 'pending' && t(' · partial geometry', ' · geometri eksik')}</p>
                        {pose(row)}
                        {findings.length > 0 && (
                          <ul className="robot-kinematic-pairs">
                            {findings.map((finding) => (
                              <li key={finding.key}>
                                <span>{pair(row, finding)}</span>
                                <strong data-tone={finding.mm === 0 ? 'contact' : 'near'}>
                                  {finding.mm === 0 ? t('Contact', 'Temas') : `${value.format(finding.mm)} mm`}
                                </strong>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          ) : cell && <p>{unavailable
            ? t('Automatic scene scan is unavailable.', 'Otomatik sahne taraması kullanılamıyor.')
            : t('Waiting for robot models…', 'Robot modelleri bekleniyor…')}</p>}
          {recent.length > 0 && (
            <details className="robot-kinematic-history">
              <summary>{t('Recent contacts', 'Son temaslar')}</summary>
              <ul className="robot-kinematic-list">
                {recent.map(({ row, finding, key, time: stamp }) => (
                  <li key={`${key}/${stamp}`}>
                    <details>
                      <summary>
                        <span><strong>{robotName(row.id)}</strong><small>{pair(row, finding)}</small></span>
                        <time dateTime={new Date(stamp).toISOString()}>{time.format(stamp)}</time>
                      </summary>
                      <div className="robot-kinematic-details">{pose(row)}</div>
                    </details>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {cell && <PhysicsAnalysis physics={physics} cell={cell.id} requested={physicsRequested} onRequest={onPhysicsRequest}
            language={language} format={value.format} />}
        </div>
      </details>
    </aside>
  );
}
