import React from 'react';
import { normaliseTrace } from './robotTelemetry';
import './ControlPanel.css';

// Each axis is scaled to its own recent range. The chart shows motion;
// the readouts above it provide absolute positions and matching line keys.
const SPARK_WIDTH = 240;
const SPARK_HEIGHT = 64;
const SPARK_PAD = 5;
// One colour per channel, the standard categorical set of scientific plots.
/*
 * Channels are told apart by shade and dash, inside the panel's one blue
 * family, rather than by six unrelated hues.
 */
const TRACE_COLORS = ['#2060cd', '#0f2a57', '#3d6fd6', '#111827', '#1a3f80', '#4b5563'];
const TRACE_COLORS_ON_DARK = ['#8ec5ff', '#ddedff', '#82ddeb', '#f9fbff', '#a7b5ff', '#b0c6d9'];
const TRACE_DASHES = [undefined, undefined, '4 2', '4 2', '1.5 2', '1.5 2'];
const TICKS = [0, 0.25, 0.5, 0.75, 1];
const TICK_LENGTH = 3;

export function traceStyle(index, onDark = false) {
  const colors = onDark ? TRACE_COLORS_ON_DARK : TRACE_COLORS;
  return { stroke: colors[index % colors.length], strokeDasharray: TRACE_DASHES[index] };
}

export default function Sparkline({ traces, horizontalLabel = 't (s)', emptyLabel = 'Awaiting samples', onDark = false }) {
  const usable = SPARK_HEIGHT - SPARK_PAD * 2;
  const lines = (traces || []).map((trace) => {
    const points = normaliseTrace(trace);
    if (points.length < 2) return null;
    // y is flipped: the box's origin is top-left, and a rising value should
    // rise on screen.
    return points
      .map(([x, y]) => `${(SPARK_PAD + x * (SPARK_WIDTH - SPARK_PAD * 2)).toFixed(1)},${(SPARK_PAD + (1 - y) * usable).toFixed(1)}`)
      .join(' ');
  });

  return (
    <div className="telemetry-chart" title="Motion history, scaled per axis. Latest samples on the right.">
      <div className="telemetry-spark-frame">
      <svg
        className="telemetry-spark"
        viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {TICKS.map((fraction) => {
          const x = SPARK_PAD + fraction * (SPARK_WIDTH - SPARK_PAD * 2);
          const y = SPARK_PAD + fraction * usable;
          return (
            <React.Fragment key={fraction}>
              <line className="telemetry-spark-grid" x1={x} y1={SPARK_PAD} x2={x} y2={SPARK_HEIGHT - SPARK_PAD} />
              <line className={fraction === 0.5 ? 'telemetry-spark-base' : 'telemetry-spark-grid'}
                x1={SPARK_PAD} y1={y} x2={SPARK_WIDTH - SPARK_PAD} y2={y} />
              <line className="telemetry-spark-tick"
                x1={x} y1={SPARK_HEIGHT - SPARK_PAD} x2={x} y2={SPARK_HEIGHT - SPARK_PAD - TICK_LENGTH} />
              <line className="telemetry-spark-tick"
                x1={SPARK_PAD} y1={y} x2={SPARK_PAD + TICK_LENGTH} y2={y} />
            </React.Fragment>
          );
        })}
        <rect className="telemetry-spark-axes" rx={3} x={SPARK_PAD} y={SPARK_PAD}
          width={SPARK_WIDTH - SPARK_PAD * 2} height={usable} />
        {lines.map((d, i) => (d ? (
          <polyline
            key={i}
            className="telemetry-spark-line"
            points={d}
            style={traceStyle(i, onDark)}
          />
        ) : null))}
      </svg>
      <span className="telemetry-spark-scale is-max">1.0</span>
      <span className="telemetry-spark-scale is-min">0.0</span>
      <span className="telemetry-spark-scale is-origin">t−</span>
      <span className="telemetry-spark-scale is-time">{horizontalLabel}</span>
      {!lines.some(Boolean) && <span className="telemetry-chart-empty">{emptyLabel}</span>}
      </div>
    </div>
  );
}
