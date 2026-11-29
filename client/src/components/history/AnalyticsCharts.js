import React, { useMemo, useState } from 'react';
import { SERIES, chartPoints, timeAtFraction } from './analytics';

const formatNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const show = (value) => value == null ? '—' : formatNumber.format(value);

function Chart({ definition, points, stats, range, cursor, seek, language }) {
  const tr = language === 'tr';
  const name = (tr && definition.tr) || definition.label;
  const x = (value) => 8 + 624 * (value - range.start) / Math.max(1, range.end - range.start);
  const marks = useMemo(() => {
    const scale = Math.max(1, Math.abs(stats.max || 0), Math.abs(stats.min || 0));
    const span = stats.max / scale - stats.min / scale;
    return chartPoints(points).filter(({ value }) => value != null).map(({ value, time }) => ({
      time, y: span ? 53 - 44 * (value / scale - stats.min / scale) / span : 31,
    }));
  }, [points, stats]);
  return <figure className="history-chart">
    <figcaption><strong>{name} <small>{definition.unit}</small></strong>
      <span>n {stats.count} · min {show(stats.min)} · max {show(stats.max)} · {tr ? 'ort.' : 'mean'} {show(stats.mean)}</span>
    </figcaption>
    {stats.count ? <svg viewBox="0 0 640 62" preserveAspectRatio="none" role="img" aria-label={name}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const fraction = ((event.clientX - box.left) / box.width * 640 - 8) / 624;
        seek(timeAtFraction(fraction, range.start, range.end));
      }}>
      <path d="M8 9H632 M8 31H632 M8 53H632" fill="none" stroke="#dbe6f2" />
      {marks.map(({ time, y }) => <circle key={time} cx={x(time)} cy={y} r="2.4" fill="#216dcc" />)}
      <line x1={x(cursor)} x2={x(cursor)} y1="0" y2="62" stroke="#8243a3" strokeWidth="2" data-chart-cursor={cursor} />
    </svg> : <p>{tr ? 'Ölçüm yok' : 'No observations'}</p>}
  </figure>;
}

export default function AnalyticsCharts({ analysis, range, cursor, seek, events, language }) {
  const tr = language === 'tr';
  const [enabled, setEnabled] = useState(() => new Set(['j1', 'j2', 'j3', 'j4', 'j5', 'j6', 'rail', 'interval', 'age', 'connectivity']));
  const change = (id) => setEnabled((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const connection = events.filter(({ category }) => category === 'stream-disconnected' || category === 'stream-connected');
  return <>
    <div className="history-series" aria-label={tr ? 'Ölçüm serileri' : 'Measurement series'}>
      {[...SERIES, { id: 'connectivity', label: 'Connectivity', tr: 'Bağlantı' }].map(({ id, label, tr: translated }) =>
        <label key={id}><input type="checkbox" checked={enabled.has(id)} onChange={() => change(id)} />{(tr && translated) || label}</label>)}
    </div>
    {SERIES.filter(({ id }) => enabled.has(id)).map((definition) => <Chart key={definition.id} definition={definition}
      points={analysis.series[definition.id]} stats={analysis.stats[definition.id]} range={range} cursor={cursor} seek={seek} language={language} />)}
    {enabled.has('connectivity') && <div className="history-chart">
      <strong>{tr ? 'Bağlantı olayları' : 'Connectivity events'}</strong>
      {connection.length ? <div className="history-connectivity">{connection.map((entry) =>
        <button type="button" key={entry.key} onClick={() => seek(entry.position)} title={entry.label}>
          <span data-severity={entry.severity}>●</span> {new Date(entry.position).toISOString().slice(11, 23)}
        </button>)}</div> : <p>{tr ? 'Bu aralıkta bağlantı olayı yok.' : 'No connectivity events in this range.'}</p>}
    </div>}
  </>;
}
