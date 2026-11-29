import { ASSET_BY_ID, ASSET_CELL_BY_ID, assetName } from '../assetRegistry.js';

export const ALLOWED_LAYER_KEYS = Object.freeze([
  'assets',
  'cells',
  'telemetry',
  'source',
  'simulation',
  'selected',
  'visitors',
  'frames',
]);

export const VISUALIZATION_ACTIONS = Object.freeze({
  'select-asset': { targetType: 'asset', en: 'Select asset', tr: 'Varlığı seç' },
  'focus-asset': { targetType: 'asset', en: 'Focus camera on asset', tr: 'Kamerayı varlığa odakla' },
  'focus-cell': { targetType: 'cell', en: 'Focus camera on workcell', tr: 'Kamerayı hücreye odakla' },
  'open-map': { targetType: 'none', en: 'Open factory map', tr: 'Fabrika haritasını aç' },
  map: { targetType: 'none', en: 'Open factory map', tr: 'Fabrika haritasını aç' },
  'open-asset-info': { targetType: 'asset', en: 'Open asset details', tr: 'Varlık bilgilerini aç' },
  'open-analytics': { targetType: 'optional-robot', en: 'Open telemetry analytics', tr: 'Telemetri analizini aç' },
  'history-analytics': { targetType: 'optional-robot', en: 'Open telemetry analytics', tr: 'Telemetri analizini aç' },
  'open-engineering': { targetType: 'none', en: 'Open engineering view', tr: 'Mühendislik görünümünü aç' },
  engineering: { targetType: 'none', en: 'Open engineering view', tr: 'Mühendislik görünümünü aç' },
  'toggle-frames': { targetType: 'none', en: 'Toggle coordinate frames', tr: 'Koordinat eksenlerini değiştir' },
  'toggle-layer': { targetType: 'layer', en: 'Toggle information layer', tr: 'Bilgi katmanını değiştir' },
  'open-replay': { targetType: 'optional-robot', en: 'Open replay timeline', tr: 'Tekrar oynatmayı aç' },
  'replay-timeline': { targetType: 'optional-robot', en: 'Open replay timeline', tr: 'Tekrar oynatmayı aç' },
  'history-events': { targetType: 'optional-robot', en: 'Open telemetry events', tr: 'Telemetri olaylarını aç' },
  'history-quality': { targetType: 'optional-robot', en: 'Open data quality panel', tr: 'Veri kalitesi panelini aç' },
  'seek-replay': { targetType: 'timestamp', en: 'Seek replay timestamp', tr: 'Tekrar zamanına git' },
  'return-live': { targetType: 'none', en: 'Return to live telemetry', tr: 'Canlı görünüme dön' },
  'start-tour': { targetType: 'none', en: 'Start guided tour', tr: 'Rehberli turu başlat' },
  'stop-tour': { targetType: 'none', en: 'Stop guided tour', tr: 'Rehberli turu durdur' },
  'restore-view': { targetType: 'none', en: 'Restore standard factory view', tr: 'Standart fabrika görünümünü geri yükle' },
  restore: { targetType: 'none', en: 'Restore standard factory view', tr: 'Standart fabrika görünümünü geri yükle' },
  'cell-top': { targetType: 'cell', en: 'Show workcell top view', tr: 'Hücreyi üstten göster' },
  isolate: { targetType: 'asset-or-cell', en: 'Isolate in 3D view', tr: '3B sahnede izole et' },
});

const STREAMED_ROBOTS = new Set(['ur10e', 'kawasaki']);

/**
 * Strictly validates every proposed visualization action against the allowlist
 * and runtime safety constraints. Never permits physical equipment commands.
 */
export function validateVisualizationAction(action, { inVR = false, replayRange = null } = {}) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) {
    return { ok: false, reason: 'invalid-action-object' };
  }
  const id = typeof action.id === 'string' ? action.id.trim() : '';
  const spec = VISUALIZATION_ACTIONS[id];
  if (!spec) {
    return { ok: false, reason: `unsupported-action:${id || 'empty'}` };
  }
  if (inVR) {
    return { ok: false, reason: 'blocked-in-webxr' };
  }

  const target = action.target ?? null;
  switch (spec.targetType) {
    case 'none':
      return { ok: true, action: { id, target: null } };
    case 'asset':
      if (typeof target !== 'string' || !ASSET_BY_ID[target]) {
        return { ok: false, reason: `unregistered-asset:${String(target)}` };
      }
      return { ok: true, action: { id, target } };
    case 'cell':
      if (typeof target !== 'string' || !ASSET_CELL_BY_ID[target]) {
        return { ok: false, reason: `unregistered-cell:${String(target)}` };
      }
      return { ok: true, action: { id, target } };
    case 'asset-or-cell':
      if (typeof target !== 'string' || (!ASSET_BY_ID[target] && !ASSET_CELL_BY_ID[target])) {
        return { ok: false, reason: `unregistered-target:${String(target)}` };
      }
      return { ok: true, action: { id, target } };
    case 'optional-robot':
      if (target == null || target === '') return { ok: true, action: { id, target: null } };
      if (typeof target !== 'string' || !STREAMED_ROBOTS.has(target)) {
        return { ok: false, reason: `unsupported-robot:${String(target)}` };
      }
      return { ok: true, action: { id, target } };
    case 'layer':
      if (typeof target !== 'string' || !ALLOWED_LAYER_KEYS.includes(target)) {
        return { ok: false, reason: `unregistered-layer:${String(target)}` };
      }
      return { ok: true, action: { id, target, enabled: typeof action.enabled === 'boolean' ? action.enabled : undefined } };
    case 'timestamp': {
      const ts = Number(target);
      if (!Number.isFinite(ts)) return { ok: false, reason: 'invalid-timestamp' };
      if (replayRange && (ts < replayRange.start || ts > replayRange.end)) {
        return { ok: false, reason: 'timestamp-outside-replay-range' };
      }
      return { ok: true, action: { id, target: ts } };
    }
    default:
      return { ok: false, reason: 'unknown-target-type' };
  }
}

export function describeVisualizationAction(action, language = 'en') {
  const spec = VISUALIZATION_ACTIONS[action?.id];
  if (!spec) return '';
  const base = language === 'tr' ? spec.tr : spec.en;
  if (!action.target) return base;
  if (ASSET_BY_ID[action.target]) {
    return `${base}: ${assetName(ASSET_BY_ID[action.target], language)}`;
  }
  if (ASSET_CELL_BY_ID[action.target]) {
    const cell = ASSET_CELL_BY_ID[action.target];
    return `${base}: ${language === 'tr' ? cell.tr : cell.label}`;
  }
  if (spec.targetType === 'timestamp' && Number.isFinite(Number(action.target))) {
    return `${base}: ${new Date(Number(action.target)).toISOString()}`;
  }
  return `${base}: ${action.target}`;
}
