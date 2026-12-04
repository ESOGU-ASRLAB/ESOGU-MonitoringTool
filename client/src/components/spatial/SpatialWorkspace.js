import React, { useState, useSyncExternalStore } from 'react';
import { LIGHTING_PRESETS, RENDER_OPTIONS } from '../factoryGraphics';
import { ASSET_BY_ID, ASSET_CELL_BY_ID, assetName } from '../assetRegistry';
import { WALKWAY } from '../FactoryMarkings';
import { telemetryLabel } from '../telemetryQuality';
import { DEFAULT_SECTION, MAP_HEIGHT, MAP_WIDTH, QUALITY_PRESETS, SECTION_LIMITS, distanceBetween, worldToMap } from './spatialModel';
import './SpatialWorkspace.css';

function MapMarker({ label, x, y, active, children, onClick }) {
  return <g role="button" tabIndex={0} aria-label={label} aria-pressed={active} onClick={onClick}
    onKeyDown={(event) => {
      if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); onClick(); }
    }} transform={`translate(${x} ${y})`}>
    <title>{label}</title>{children}
  </g>;
}

function FactoryMap({ data, tr, language, selectedId, cellId, selectAsset, selectCell, focusAsset, focusCell, close, layers, updateLayers }) {
  const [expanded, setExpanded] = useState(false);
  const [equipment, setEquipment] = useState(true);
  const visitors = layers.visitors;
  const selected = ASSET_BY_ID[selectedId];
  const cell = ASSET_CELL_BY_ID[cellId];
  const l = (en, turkish) => tr ? turkish : en;
  const [walkX, walkZ] = worldToMap(WALKWAY.x0, WALKWAY.z);
  const [walkRight, walkBottom] = worldToMap(WALKWAY.x1, WALKWAY.z + WALKWAY.width);
  const camera = data?.camera && worldToMap(data.camera[0], data.camera[2]);
  const destination = data?.destination && worldToMap(data.destination[0], data.destination[2]);

  return <section className={`spatial-panel spatial-map${expanded ? ' is-expanded' : ''}`} aria-label={l('Factory map', 'Fabrika haritası')}>
    <header><h2>{l('Factory map', 'Fabrika haritası')}</h2><button onClick={close} aria-label={l('Close map', 'Haritayı kapat')}>×</button></header>
    <div className="spatial-options">
      <button aria-pressed={equipment} onClick={() => setEquipment(!equipment)}>{l('Equipment', 'Ekipman')}</button>
      <button aria-pressed={visitors} onClick={() => updateLayers({ visitors: !visitors })}>{l('Visitors', 'Ziyaretçiler')}</button>
      <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? l('Collapse', 'Daralt') : l('Expand', 'Genişlet')}</button>
      <button onClick={() => { setExpanded(false); setEquipment(true); updateLayers({ visitors: false }); }}>{l('Reset map', 'Haritayı sıfırla')}</button>
    </div>
    <div className="spatial-map-selection">
      <span>{selected ? assetName(selected, language) : cell ? l(cell.label, cell.tr) : l('Select a cell or asset', 'Hücre veya varlık seçin')}</span>
      <button disabled={!selected && !cell} onClick={() => selected ? focusAsset(selected.id) : focusCell(cell.id)}>{l('Focus camera', 'Kamerayı odakla')}</button>
    </div>
    <svg viewBox={`-10 -10 ${MAP_WIDTH + 20} ${MAP_HEIGHT + 20}`} aria-label={l('Factory floor plan', 'Fabrika kat planı')}>
      <defs><pattern id="spatial-map-grid" patternUnits="userSpaceOnUse" width="20" height="20">
        <path d="M20 0H0V20" fill="none" stroke="#25384c" strokeWidth="1" />
      </pattern></defs>
      <rect width={MAP_WIDTH} height={MAP_HEIGHT} rx="6" fill="#122234" stroke="#5c7388" strokeWidth="2" />
      <rect width={MAP_WIDTH} height={MAP_HEIGHT} rx="6" fill="url(#spatial-map-grid)" />
      <rect x={walkX} y={walkZ} width={walkRight - walkX} height={walkBottom - walkZ} fill="#f6c368" opacity=".29" />
      {data?.cells.map(({ id, min, max }, index) => {
        const group = ASSET_CELL_BY_ID[id];
        const [left, top] = worldToMap(min[0], min[2]);
        const [right, bottom] = worldToMap(max[0], max[2]);
        return <MapMarker key={id} label={l(group.label, group.tr)} active={cellId === id} x={left} y={top} onClick={() => selectCell(id)}>
          <rect width={right - left} height={bottom - top} rx="5" className={`map-cell${cellId === id ? ' active' : ''}`} />
          <text x="7" y="16" className="map-cell-code">{index + 1}</text>
        </MapMarker>;
      })}
      {data?.assets.filter(({ id }) => equipment || id === selectedId).map(({ id, position }) => {
        const [x, y] = worldToMap(position[0], position[2]);
        return <MapMarker key={id} label={assetName(ASSET_BY_ID[id], language)} active={id === selectedId} x={x} y={y} onClick={() => selectAsset(id)}>
          <circle r={id === selectedId ? 6 : 3.7} className={`map-asset${id === selectedId ? ' active' : ''}`} />
        </MapMarker>;
      })}
      {visitors && data?.visitors.map(({ id, pose }) => {
        const [x, y] = worldToMap(pose.x, pose.z);
        return <circle key={id} cx={x} cy={y} r="4" fill="#b5a5f3" pointerEvents="none" />;
      })}
      {destination && <circle cx={destination[0]} cy={destination[1]} r="12" fill="none" stroke="#ffe2a4" strokeDasharray="3 3" pointerEvents="none" />}
      {camera && <path className="map-camera" d="M0 -9L6 7 0 4 -6 7Z" transform={`translate(${camera[0]} ${camera[1]}) rotate(${data.heading})`} pointerEvents="none" />}
    </svg>
    <p className="spatial-map-key">{l('▲ View direction · ○ Tour stop · Amber walkway', '▲ Görüş yönü · ○ Tur durağı · Sarı yaya yolu')}</p>
    <div className="spatial-cell-list" aria-label={l('Workcells', 'Hücreler')}>
      {data?.cells.map(({ id }, index) => <button key={id} aria-pressed={cellId === id} onClick={() => selectCell(id)}>
        <span>{index + 1}</span>{l(ASSET_CELL_BY_ID[id].label, ASSET_CELL_BY_ID[id].tr)}
      </button>)}
    </div>
  </section>;
}

function MeasurementPanel({ points, unit, setUnit, setPoints, measuring, exit, l }) {
  const completed = Math.floor(points.length / 2);
  const a = points.at(-2), b = points.at(-1);
  const pending = points.length % 2;
  const result = a && !pending ? distanceBetween(a, b, unit) : null;
  const digits = unit === 'mm' ? 1 : 3;
  const format = (value) => `${value.toFixed(digits)} ${unit}`;
  const coordinates = (point) => point.map((value) => (value * (unit === 'mm' ? 1000 : 1)).toFixed(digits)).join(' / ');
  return <div className="spatial-measurement">
    <label>{l('Model-derived measurement', 'Modelden türetilen ölçüm')}
      <select value={unit} onChange={(event) => setUnit(event.target.value)}><option value="m">m</option><option value="mm">mm</option></select>
    </label>
    {measuring && <p>{pending ? l('Select point B.', 'B noktasını seçin.') : l('Select point A on a visible surface.', 'Görünen bir yüzeyde A noktasını seçin.')}</p>}
    {pending ? <p>A · {coordinates(b)} {unit}</p> : result && <dl aria-label={l('Measurement result', 'Ölçüm sonucu')}>
      <dt>A · X / Y / Z</dt><dd>{coordinates(a)} {unit}</dd>
      <dt>B · X / Y / Z</dt><dd>{coordinates(b)} {unit}</dd>
      <dt>{l('Distance', 'Mesafe')}</dt><dd>{format(result.total)}</dd>
      <dt>{l('Horizontal', 'Yatay')}</dt><dd>{format(result.horizontal)}</dd>
      <dt>{l('Vertical', 'Dikey')}</dt><dd>{format(result.vertical)}</dd>
    </dl>}
    <div className="spatial-options">
      <button disabled={!points.length} onClick={() => setPoints((old) => old.slice(0, pending ? -1 : -2))}>{l('Undo', 'Geri al')}</button>
      <button disabled={!points.length} onClick={() => setPoints([])}>{l('Clear all', 'Tümünü sil')} ({completed})</button>
      {measuring && <button onClick={exit}>{l('Exit measure', 'Ölçümden çık')}</button>}
    </div>
  </div>;
}

function EngineeringPanel({ settings, update, layers, updateLayers, selectedId, cellId, unit, setUnit, points, setPoints, close, resetView, l }) {
  const [tab, setTab] = useState('visibility');
  const section = settings.section;
  const sectionChange = (next) => update({ section: { ...section, ...next } });
  const restore = () => update({ hidden: [], isolate: '', scenery: true, workers: true, supporting: true });
  const toggle = (key) => update({ [key]: !settings[key] });
  const checkLayer = (key, label) => <label key={key}><input type="checkbox" checked={layers[key]}
    onChange={() => updateLayers({ [key]: !layers[key] })} />{label}</label>;
  return <section className="spatial-panel spatial-engineering" aria-label={l('Engineering view', 'Mühendislik görünümü')}>
    <header><h2>{l('Engineering view', 'Mühendislik görünümü')}</h2><button onClick={close} aria-label={l('Close engineering', 'Mühendisliği kapat')}>×</button></header>
    <div className="spatial-options">
      <button aria-pressed={!settings.measuring} onClick={() => update({ measuring: false })}>{l('Select', 'Seç')}</button>
      <button aria-pressed={settings.measuring} onClick={() => update({ measuring: true })}>{l('Measure', 'Ölç')}</button>
      <button disabled={!selectedId} aria-pressed={Boolean(selectedId && settings.isolate === selectedId)} onClick={() => update({ isolate: settings.isolate === selectedId ? '' : selectedId })}>{l('Isolate', 'İzole et')}</button>
      <button aria-pressed={settings.xray} onClick={() => { toggle('xray'); setTab('section'); }}>{l('X-Ray', 'X-Ray')}</button>
      <button aria-pressed={settings.wireframe} onClick={() => toggle('wireframe')}>{l('Wireframe', 'Tel kafes')}</button>
      <button aria-pressed={layers.frames} onClick={() => updateLayers({ frames: !layers.frames })}>{l('Coordinate frames', 'Koordinat eksenleri')}</button>
      <button aria-pressed={settings.grid} onClick={() => toggle('grid')}>{l('Grid', 'Izgara')}</button>
      <button onClick={resetView}>{l('Reset view', 'Görünümü sıfırla')}</button>
    </div>
    {(settings.measuring || points.length > 0) && <MeasurementPanel {...{ points, unit, setUnit, setPoints, l }} measuring={settings.measuring}
      exit={() => update({ measuring: false })} />}
    <div className="spatial-options spatial-subnav">
      <button aria-pressed={tab === 'visibility'} onClick={() => setTab('visibility')}>{l('Visibility', 'Görünürlük')}</button>
      <button aria-pressed={tab === 'section'} onClick={() => setTab('section')}>{l('Section', 'Kesit')}</button>
      <button aria-pressed={tab === 'layers'} onClick={() => setTab('layers')}>{l('Information layers', 'Bilgi katmanları')}</button>
    </div>
    {tab === 'visibility' && <div className="spatial-group spatial-options">
      <button disabled={!selectedId} onClick={() => update({ hidden: settings.hidden.includes(selectedId) ? settings.hidden.filter((id) => id !== selectedId) : [...settings.hidden, selectedId] })}>
        {settings.hidden.includes(selectedId) ? l('Show selected', 'Seçileni göster') : l('Hide selected', 'Seçileni gizle')}
      </button>
      <button disabled={!cellId} aria-pressed={Boolean(cellId && settings.isolate === cellId)} onClick={() => update({ isolate: settings.isolate === cellId ? '' : cellId })}>{l('Isolate workcell', 'Hücreyi izole et')}</button>
      <button aria-pressed={!settings.scenery} onClick={() => toggle('scenery')}>{l('Hide scenery', 'Çevreyi gizle')}</button>
      <button aria-pressed={!settings.workers} onClick={() => toggle('workers')}>{l('Hide workers', 'Operatörleri gizle')}</button>
      <button aria-pressed={!settings.supporting} onClick={() => toggle('supporting')}>{l('Hide supporting equipment', 'Yardımcı ekipmanı gizle')}</button>
      <button onClick={restore}>{l('Restore visibility', 'Görünürlüğü geri yükle')}</button>
    </div>}
    {tab === 'section' && <div className="spatial-group">
      <label><input type="checkbox" checked={section.enabled} onChange={() => sectionChange({ enabled: !section.enabled })} />{l('Enable section plane', 'Kesit düzlemini aç')}</label>
      <label>{l('Axis', 'Eksen')} <select aria-label={l('Section axis', 'Kesit ekseni')} value={section.axis} onChange={(event) => sectionChange({ axis: event.target.value, position: 0 })}>
        {['x', 'y', 'z'].map((axis) => <option key={axis} value={axis}>{axis.toUpperCase()}</option>)}
      </select></label>
      <label>{l('Position', 'Konum')} · {section.position.toFixed(2)} m
        <input type="range" aria-label={l('Section position', 'Kesit konumu')} min={SECTION_LIMITS[section.axis][0]} max={SECTION_LIMITS[section.axis][1]}
          step=".05" value={section.position} onChange={(event) => sectionChange({ position: Number(event.target.value) })} />
      </label>
      <label><input type="checkbox" checked={section.reverse} onChange={() => sectionChange({ reverse: !section.reverse })} />{l('Reverse direction', 'Yönü ters çevir')}</label>
      <label>{l('X-Ray opacity', 'X-Ray opaklığı')} · {Math.round(settings.opacity * 100)}%
        <input type="range" aria-label={l('X-Ray opacity', 'X-Ray opaklığı')} min=".1" max=".85" step=".05" value={settings.opacity} onChange={(event) => update({ opacity: Number(event.target.value) })} />
      </label>
      <button onClick={() => update({ section: DEFAULT_SECTION })}>{l('Reset section', 'Kesiti sıfırla')}</button>
    </div>}
    {tab === 'layers' && <div className="spatial-group spatial-checks">{[
      ['assets', l('Asset names', 'Varlık adları')], ['cells', l('Workcell names', 'Hücre adları')],
      ['telemetry', l('Telemetry status', 'Telemetri durumu')], ['source', l('Data source', 'Veri kaynağı')],
      ['simulation', l('Simulation classification', 'Simülasyon etiketi')],
      ['selected', l('Selected asset marker', 'Seçili varlık işareti')], ['visitors', l('Visitor markers on map', 'Haritada ziyaretçi işaretleri')],
      ['frames', l('Coordinate frames', 'Koordinat eksenleri')],
    ].map(([key, label]) => checkLayer(key, label))}</div>}
  </section>;
}

function Diagnostics({ data, activeAssets, quality, setQuality, adaptive, setAdaptive, adaptiveFactor,
  renderOptions = {}, setRenderOptions, lighting, setLighting, close, l }) {
  const ms = (value) => value == null ? '—' : `${value.toFixed(1)} ms`;
  return <section className="spatial-panel spatial-diagnostics" aria-label={l('Performance diagnostics', 'Performans tanılaması')}>
    <header><h2>{l('Performance diagnostics', 'Performans tanılaması')}</h2><button aria-label={l('Close diagnostics', 'Tanılamayı kapat')} onClick={close}>×</button></header>
    <label>{l('Quality preset', 'Kalite profili')}<select value={quality} onChange={(event) => { setQuality(event.target.value); setRenderOptions?.({}); }}>
      {Object.entries(QUALITY_PRESETS).map(([id, { label }]) => <option key={id} value={id}>{l(...label)}</option>)}
    </select></label>
    {setAdaptive && <label><input type="checkbox" checked={adaptive} onChange={(event) => setAdaptive(event.target.checked)} />
      {l('Adaptive resolution', 'Uyarlanabilir çözünürlük')}{adaptive && ` · ${Math.round(adaptiveFactor * 100)}%`}</label>}
    {setRenderOptions && quality !== 'vr' && <details className="spatial-group">
      <summary>{l('Rendering settings', 'Render ayarları')}</summary>
      {Object.entries(RENDER_OPTIONS).map(([id, { label, values }]) => (
        <label key={id}>{l(...label)}<select value={renderOptions[id] ?? ''} onChange={(event) => {
          const value = event.target.value;
          setRenderOptions(({ [id]: previous, ...other }) => value ? { ...other, [id]: value } : other);
        }}>
          <option value="">{l('Use preset', 'Profil ayarı')}</option>
          {values.map(([value, en, tr]) => <option key={value} value={value}>{l(en, tr)}</option>)}
        </select></label>
      ))}
      <label>{l('Environment lighting', 'Ortam aydınlatması')}<select value={lighting} onChange={(event) => setLighting(event.target.value)}>
        {Object.entries(LIGHTING_PRESETS).map(([id, { label }]) => <option key={id} value={id}>{l(...label)}</option>)}
      </select></label>
    </details>}
    <dl>
      <dt>FPS</dt><dd>{data?.fps.toFixed(1) ?? '—'}</dd>
      <dt>{l('Mean frame', 'Ortalama kare')}</dt><dd>{ms(data?.mean)}</dd>
      <dt>p50 · p95 · p99</dt><dd>{[data?.p50, data?.p95, data?.p99].map(ms).join(' · ')}</dd>
      <dt>{l('Draws / triangles', 'Çizim / üçgen')}</dt><dd>{data ? `${data.calls.toLocaleString()} / ${data.triangles.toLocaleString()}` : '—'}</dd>
      <dt>{l('Geometry / textures', 'Geometri / doku')}</dt><dd>{data ? `${data.geometries} / ${data.textures}` : '—'}</dd>
      <dt>{l('Canvas', 'Tuval')}</dt><dd>{data?.resolution.join(' × ') ?? '—'}</dd>
      <dt>{l('Resolved assets', 'Hazır varlıklar')}</dt><dd>{activeAssets ?? '—'}</dd>
      <dt>UR10e / Kawasaki</dt><dd>{data?.rates.map((rate) => rate == null ? '—' : `${rate.toFixed(1)} Hz`).join(' / ') ?? '—'}</dd>
      {data?.marks.map(([label, value]) => <React.Fragment key={label}><dt>{label}</dt><dd>{ms(value)}</dd></React.Fragment>)}
    </dl>
  </section>;
}

export default function SpatialWorkspace({ store, mode, language, layers, ...controls }) {
  const state = useSyncExternalStore(store.subscribe, store.read, store.read);
  const tr = language === 'tr';
  const l = (en, turkish) => tr ? turkish : en;
  return <>
    {mode === 'map' && <FactoryMap data={state.map} {...{ tr, language, layers }} {...controls} />}
    {mode === 'engineering' && <EngineeringPanel {...controls} {...{ layers, l }} />}
    {mode === 'diagnostics' && <Diagnostics {...controls} data={state.diagnostics} activeAssets={state.activeAssets} l={l} />}
    <div className="spatial-labels" aria-hidden="true">
      {state.labels?.map(({ id, cell, status, x, y }) => {
        const group = ASSET_CELL_BY_ID[id];
        const asset = ASSET_BY_ID[id];
        if (cell ? !layers.cells : !(layers.assets || layers.telemetry || layers.source || layers.simulation)) return null;
        return <div key={id} style={{ left: `${x}%`, top: `${y}%` }} className="spatial-scene-label">
          {cell ? l(group.label, group.tr) : <>
            {layers.assets && <strong>{assetName(asset, language)}</strong>}
            {layers.telemetry && asset.source === 'physical' && <span data-status={status}>{telemetryLabel(status, language)}</span>}
            {layers.source && <span>{asset.source === 'physical' ? 'MongoDB · SSE' : l('Local scenario', 'Yerel senaryo')}</span>}
            {layers.simulation && asset.source === 'simulation' && <span>{telemetryLabel('simulation', language)}</span>}
          </>}
        </div>;
      })}
    </div>
  </>;
}
