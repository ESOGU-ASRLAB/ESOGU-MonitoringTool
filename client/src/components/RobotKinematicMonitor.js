import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import { COLLISION_CELLS, createCollisionScanner, PROXIMITY_MM } from './robotCollisions';
import { readRobotFeed } from './telemetryStream';
import { telemetryLabel } from './telemetryQuality';
import './RobotKinematicMonitor.css';

const CELLS = {
  door: ['Door assembly', 'Kapı montajı'],
  inspection: ['Dual inspection', 'Çift robotlu kontrol'],
  screwdriving: ['Screwdriving', 'Vidalama'],
  pickPlace: ['Pick & Place', 'Al ve yerleştir'],
  monitoring: ['Telemetry cell', 'Telemetri hücresi'],
  otokar: ['Otokar body inspection', 'Otokar gövde kontrolü'],
};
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

export function SceneCollisionSampler({ monitor, physics, enabled }) {
  const [scan] = useState(createCollisionScanner);
  const cycle = useRef({ index: 0, elapsed: 0, rows: [] });
  useFrame(({ scene }, delta) => {
    const sample = cycle.current;
    if (!enabled) {
      sample.index = 0;
      sample.elapsed = 0;
      sample.rows.length = 0;
      return;
    }
    sample.elapsed += delta;
    if (sample.index === 0) {
      if (sample.elapsed < 0.2) return;
      sample.elapsed = 0;
      physics.sample(scene);
    }
    // Spread queries across frames so one cell's geometry work doesn't block the entire scan.
    sample.rows.push(...scan(scene, COLLISION_CELLS[sample.index++]));
    if (sample.index === COLLISION_CELLS.length) {
      monitor.publish(sample.rows);
      sample.rows = [];
      sample.index = 0;
    }
  });
  return null;
}

function PhysicsAnalysis({ physics, language, format }) {
  const { stage, cell, result } = useSyncExternalStore(physics.subscribe, physics.read);
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const active = stage !== 'idle' && stage !== 'error';
  const label = t('Physics analysis', 'Fizik analizi');
  const partName = (part) => PARTS[part][tr ? 1 : 0];
  const status = {
    loading: t('Loading Rapier…', 'Rapier yükleniyor…'),
    waiting: t('Waiting for a scene sample…', 'Sahne örneği bekleniyor…'),
    error: t('Rapier could not start. Try again.', 'Rapier başlatılamadı. Tekrar deneyin.'),
  }[stage];

  return (
    <section className="robot-physics-analysis" aria-label={label} data-stage={stage}>
      <div className="robot-physics-controls">
        <button type="button" aria-pressed={active} onClick={active ? physics.stop : physics.start}>
          {active ? t('Stop physics analysis', 'Fizik analizini durdur') : label}
        </button>
        {active && (
          <select aria-label={t('Analysis workcell', 'Analiz istasyonu')} value={cell}
            onChange={(event) => physics.select(event.target.value)}>
            {COLLISION_CELLS.map(({ id }) => <option key={id} value={id}>{CELLS[id][tr ? 1 : 0]}</option>)}
          </select>
        )}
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

export default function RobotKinematicMonitor({ monitor, physics, language, mode }) {
  const { rows, recent } = useSyncExternalStore(monitor.subscribe, monitor.read);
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
    <aside className="robot-kinematic-monitor" aria-label={title}>
      <details className="robot-kinematic-panel" onToggle={(event) => {
        if (event.target === event.currentTarget && !event.currentTarget.open) physics.stop();
      }}>
        <summary>
          <span>{title}</span>
          {touching > 0 && <span className="robot-kinematic-status" data-tone="contact">{touching} {t('in contact', 'temas')}</span>}
        </summary>
        <div className="robot-kinematic-content">
          <PhysicsAnalysis physics={physics} language={language} format={value.format} />
          <p>{t('3D scene scan · proximity ≤', '3B sahne taraması · yakınlık ≤')} {PROXIMITY_MM} mm</p>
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
                          <small>{CELLS[cell][tr ? 1 : 0]}{cell === 'monitoring' && ` · ${sourceLabel}`}</small>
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
          ) : <p>{t('Waiting for robot models…', 'Robot modelleri bekleniyor…')}</p>}
          {recent.length > 0 && (
            <details className="robot-kinematic-history">
              <summary>{t('Recent contacts', 'Son temaslar')}</summary>
              <ul className="robot-kinematic-list">
                {recent.map(({ row, finding, key, time: stamp }) => (
                  <li key={`${key}/${stamp}`}>
                    <details>
                      <summary>
                        <span><strong>{robotName(row.id)}</strong><small>{CELLS[row.cell][tr ? 1 : 0]} · {pair(row, finding)}</small></span>
                        <time dateTime={new Date(stamp).toISOString()}>{time.format(stamp)}</time>
                      </summary>
                      <div className="robot-kinematic-details">{pose(row)}</div>
                    </details>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </details>
    </aside>
  );
}
