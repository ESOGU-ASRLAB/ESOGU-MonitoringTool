import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import './ControlPanel.css';
import { useLanguage } from '../LanguageContext';
import { ViewportIcon } from './ViewportControls';
import { OTOKAR_AXES, OTOKAR_ROBOT_HOME, formatAxis } from './otokarAxes';
import { useTelemetry } from './robotTelemetry';
import { registerFeedCanvas, FEED_W, FEED_H } from './robotCameraRegistry';
import { TELEMETRY_ROWS, monitoredAxisUnit } from './robotMonitoringCatalog';
import Sparkline, { traceStyle } from './RobotTelemetrySparkline';
import AssetExplorer from './AssetExplorer';
import { readFeedTraces, readRobotFeed } from './telemetryStream';
import { STREAMED_ROBOT_IDS, telemetryLabel } from './telemetryQuality';
import TelemetrySource from './TelemetrySource';

/*
 * Small manufacturer marks for the UR10e and Kawasaki.
 */
const LOGO_BASE = `${process.env.PUBLIC_URL}/assets/logo/`;
const MAKER_LOGOS = {
  ur10e: { src: 'ur_icon.png', alt: 'Universal Robots', width: 15 },
  kawasaki: { src: 'kawasaki_icon.png', alt: 'Kawasaki', width: 21 },
};

function RobotIcon({ kind }) {
  const logo = MAKER_LOGOS[kind];
  if (!logo) return null;
  // A fixed slot, so every name plate starts at the same x whatever the mark's
  // shape; each mark is sized for its own proportions inside it.
  return (
    <span className="telemetry-icon">
      <img src={LOGO_BASE + logo.src} alt={logo.alt} style={{ width: logo.width }} />
    </span>
  );
}

// A rendered viewpoint mounted on the virtual robot.
function CameraFeed({ feedKey }) {
  const attach = useCallback((canvas) => { registerFeedCanvas(feedKey, canvas); }, [feedKey]);
  return (
    <div className="telemetry-feed" title="Virtual robot camera">
      <canvas
        ref={attach}
        width={FEED_W}
        height={FEED_H}
        aria-label="Robot camera view"
      />
      <span className="telemetry-feed-tag">CAM</span>
    </div>
  );
}

const JOINT_LABELS = ['Base (J1)', 'Shoulder (J2)', 'Elbow (J3)', 'Wrist 1 (J4)', 'Wrist 2 (J5)', 'Wrist 3 (J6)'];

// The Otokar gantries don't fit the six-revolute-joints-plus-rail shape the
// two IFARLAB arms share: three of their five axes are linear and measured in
// millimetres of travel. They get their own slider block rather than being
// forced through JOINT_LABELS.
const OTOKAR_ROBOTS = { gantry1: 'robot1', gantry2: 'robot2' };

const ROBOT_TABS = [
  { id: 'ur10e', label: 'UR10e' },
  { id: 'kawasaki', label: 'Kawasaki' },
  { id: 'gantry1', label: 'Gantry R1' },
  { id: 'gantry2', label: 'Gantry R2' },
];

const DEFAULT_CAMERA = 'kawasaki-04';

function TelemetryPanel({ tr, language, animate }) {
  const telemetry = useTelemetry(8);
  const [expanded, setExpanded] = useState(DEFAULT_CAMERA);
  const initialRow = useRef(null);

  useLayoutEffect(() => {
    const row = initialRow.current;
    const scroller = row?.closest('.control-panel-content');
    if (!scroller) return;
    const hidden = row.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
    if (hidden > 0) scroller.scrollTop += Math.ceil(hidden);
  }, []);

  return (
    <section className="telemetry" aria-label={tr ? 'Eksen verileri' : 'Axis data'}>
      {TELEMETRY_ROWS.map((row) => {
        const entry = telemetry[row.key];
        const feed = STREAMED_ROBOT_IDS.includes(row.key) ? readRobotFeed(row.key) : null;
        const open = expanded === row.key;
        const bodyId = `telemetry-${row.key}-axes`;
        return (
          <div className={`telemetry-robot${open ? ' is-open' : ''}`} key={row.key}
            ref={row.key === DEFAULT_CAMERA ? initialRow : undefined}>
            <button type="button" className="telemetry-robot-head" aria-expanded={open} aria-controls={bodyId}
              onClick={() => setExpanded((current) => current === row.key ? null : row.key)}>
              <span className="telemetry-id">
                <RobotIcon kind={row.logo || row.key} />
                <span className="telemetry-name">{row.name}</span>
              </span>
              <span className="telemetry-meta">{row.meta}</span>
              <span className="telemetry-chevron"><ViewportIcon name="chevron" /></span>
            </button>
            <div id={bodyId} className="telemetry-body" hidden={!open}>
              {open && (
                <>
                  <span className="telemetry-source-label" data-status={feed?.status ?? 'simulation'}>
                    {feed ? telemetryLabel(feed.status, language) : animate ? telemetryLabel('simulation', language) : (tr ? 'Elle simülasyon' : 'Manual simulation')}
                  </span>
                  {feed && <TelemetrySource feed={feed} language={language} />}
                  <div className="telemetry-axes">
                    {row.axes.map((axis, i) => {
                      const value = feed ? feed.joints?.[i] : entry?.values[i];
                      const unit = monitoredAxisUnit(row, i);
                      return (
                        <span className="telemetry-axis" key={axis}>
                          <span className="telemetry-axis-label">
                            <svg className="telemetry-axis-key" viewBox="0 0 12 4" aria-hidden="true">
                              <line x1="0" y1="2" x2="12" y2="2" className="telemetry-spark-line" style={traceStyle(i, true)} />
                            </svg>
                            {axis}
                          </span>
                          <span className="telemetry-axis-value">
                            {!Number.isFinite(value) ? '—' : (
                              <>{(Number(value.toFixed(row.digits)) || 0).toFixed(row.digits)}<span className="telemetry-axis-unit">{unit}</span></>
                            )}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                  <div className="telemetry-plot-row">
                    <Sparkline onDark traces={feed ? readFeedTraces(row.key) : entry?.traces}
                      horizontalLabel={feed ? (language === 'tr' ? 'Örnekler' : 'Samples') : undefined} />
                    <CameraFeed feedKey={row.key} />
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function ManualControls({
  tr,
  selectedRobot,
  setSelectedRobot,
  jointAngles,
  setJointAngles,
  kawasakiAngles,
  setKawasakiAngles,
  railPosition,
  setRailPosition,
  agvRailPosition,
  setAgvRailPosition,
  animate,
  gripperOpen,
  setGripperOpen,
  showFactory,
  setShowFactory,
  gantryAxes,
  setGantryAxes,
}) {
  const otokarKey = OTOKAR_ROBOTS[selectedRobot];
  const isUR10e = selectedRobot === 'ur10e';
  const angles = isUR10e ? jointAngles : kawasakiAngles;
  const setAngles = isUR10e ? setJointAngles : setKawasakiAngles;
  const railValue = isUR10e ? railPosition : agvRailPosition;
  const setRailValue = isUR10e ? setRailPosition : setAgvRailPosition;
  const railLabel = isUR10e ? 'Rail (7th axis)' : 'AGV rail (7th axis)';
  const railRange = isUR10e ? { min: 0, max: 2.4 } : { min: -0.45, max: 3 };

  const handleOtokarChange = (index, value) => {
    setGantryAxes((prev) => {
      const next = [...prev[otokarKey]];
      next[index] = Number(value);
      return { ...prev, [otokarKey]: next };
    });
  };

  const resetOtokarHome = () => {
    setGantryAxes((prev) => ({
      ...prev,
      [otokarKey]: OTOKAR_ROBOT_HOME[otokarKey],
    }));
  };

  const handleJointChange = (index, value) => {
    setAngles((prev) => {
      const next = [...prev];
      next[index] = Number(value);
      return next;
    });
  };

  return (
    <>
      <div className="manual-head">
        <h3>{tr ? 'Elle simülasyon' : 'Manual simulation'}</h3>
        <p className="manual-note">
          {tr ? 'Eksenler 3B önizlemede hareket eder. Telemetri sekmesi, alınan son fiziksel pozu gösterir.' : 'Axes move in the 3D preview. The Telemetry tab shows the last received physical pose.'}
        </p>
      </div>

      {/* Which machine the controls below act on, directly above them. */}
      <div className="robot-tabs" role="tablist" aria-label="Robot">
        {ROBOT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selectedRobot === tab.id}
            className={selectedRobot === tab.id ? 'active' : ''}
            onClick={() => setSelectedRobot(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {otokarKey ? (
        <section className="control-section">
          <h3>Gantry axes</h3>
          {OTOKAR_AXES.map((axis, index) => (
            <label className="joint-slider gantry-axis" key={axis.id}>
              <span className="joint-slider-label">
                <span className="axis-title">
                  <span className="axis-code">{axis.deckName}</span>
                  <span className="axis-description">
                    <span className="axis-number">Axis {index + 1}</span>
                    <span>{axis.label}</span>
                  </span>
                </span>
                <span className="joint-slider-value">
                  {formatAxis(index, gantryAxes[otokarKey][index])}
                </span>
              </span>
              <input
                type="range"
                min={axis.min}
                max={axis.max}
                step={axis.step}
                value={gantryAxes[otokarKey][index]}
                disabled={animate}
                onChange={(e) => handleOtokarChange(index, e.target.value)}
              />
              <span className="axis-range">
                <span className="axis-range-item">
                  <span className="axis-range-label">Range</span>
                  <span>
                    {axis.kind === 'linear'
                      ? `0 to ${(axis.max / 1000).toFixed(2)} m`
                      : `${axis.min}° to ${axis.max}°`}
                  </span>
                </span>
                <span className="axis-range-item">
                  <span className="axis-range-label">Speed</span>
                  <span>{axis.speed} {axis.motionUnit}</span>
                </span>
                <span className="axis-range-item">
                  <span className="axis-range-label">Limit</span>
                  <span>{axis.maxSpeed} {axis.motionUnit}</span>
                </span>
              </span>
            </label>
          ))}
          <button
            type="button"
            className="panel-button"
            onClick={resetOtokarHome}
            disabled={animate}
          >
            Reset home pose
          </button>
        </section>
      ) : (
      <section className="control-section">
        <h3>Joints</h3>
        {angles.map((angle, index) => (
          <label className="joint-slider" key={JOINT_LABELS[index]}>
            <span className="joint-slider-label">
              {JOINT_LABELS[index]}
              <span className="joint-slider-value">{Math.round(angle)}°</span>
            </span>
            <input
              type="range"
              min={-360}
              max={360}
              step={1}
              value={angle}
              disabled={animate}
              onChange={(e) => handleJointChange(index, e.target.value)}
            />
          </label>
        ))}

        <label className="joint-slider">
          <span className="joint-slider-label">
            {railLabel}
            <span className="joint-slider-value">{railValue.toFixed(2)} m</span>
          </span>
          <input
            type="range"
            min={railRange.min}
            max={railRange.max}
            step={0.01}
            value={railValue}
            disabled={animate}
            onChange={(e) => setRailValue(Number(e.target.value))}
          />
        </label>
      </section>
      )}

      {!otokarKey && <section className="control-section">
        <h3>Gripper</h3>
        <label className="joint-slider">
          <span className="joint-slider-label">
            Opening
            <span className="joint-slider-value">{Math.round(gripperOpen * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={gripperOpen}
            onChange={(e) => setGripperOpen(Number(e.target.value))}
          />
        </label>
      </section>}

      <section className="control-section control-switches">
        <label className="control-toggle">
          <span className="control-toggle-title">{tr ? 'Fabrikayı göster' : 'Show factory'}</span>
          <input
            type="checkbox"
            checked={showFactory}
            onChange={(e) => setShowFactory(e.target.checked)}
          />
        </label>
      </section>
    </>
  );
}

export default function ControlPanel({ onManualChange, assetExplorer, ...props }) {
  const { language } = useLanguage();
  const tr = language === 'tr';
  const [view, setView] = useState('telemetry');
  const openView = (next) => {
    setView(next);
    onManualChange(next === 'manual');
  };

  return (
    <div className="control-panel">
      <div className="control-panel-modes" role="group" aria-label={tr ? 'Panel görünümü' : 'Panel view'}>
        <button type="button" aria-pressed={view === 'telemetry'} onClick={() => openView('telemetry')}>
          {tr ? 'Telemetri' : 'Telemetry'}
        </button>
        <button type="button" aria-pressed={view === 'manual'} onClick={() => openView('manual')}>
          {tr ? 'Kontroller' : 'Controls'}
        </button>
        <button type="button" aria-pressed={view === 'assets'} onClick={() => openView('assets')}>
          {tr ? 'Varlıklar' : 'Assets'}
        </button>
      </div>
      <div className="control-panel-content" key={view}>
        {view === 'telemetry' && <TelemetryPanel tr={tr} language={language} animate={props.animate} />}
        {view === 'manual' && <ManualControls {...props} tr={tr} />}
        {view === 'assets' && <AssetExplorer {...assetExplorer} language={language} />}
      </div>
    </div>
  );
}
