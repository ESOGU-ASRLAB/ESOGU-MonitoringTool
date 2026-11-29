import { stableId, utc } from './model.js';

export const MAX_COMPARISON_BYTES = 1024 * 1024;
const sources = ['synthetic', 'authorized-physical'];
const units = ['m', 'mm', 'deg', 'rad'];
const token = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value);
const validValue = (value) => Number.isFinite(value) && Math.abs(value) <= 1e9;

export function compareMeasurements(envelope, assetIds) {
  const { schemaVersion, provenance, assetId, sourceId, frameId, unit, calibration, evidenceId, samples, expectedSamples } = envelope ?? {};
  if (schemaVersion !== 1 || !sources.includes(provenance) || !assetIds.has(assetId) || !token(sourceId)
    || !token(frameId) || !units.includes(unit) || !stableId(evidenceId) || !token(calibration?.id)
    || !utc(calibration?.timestamp) || !Number.isSafeInteger(expectedSamples) || expectedSamples < 1 || expectedSamples > 10000
    || !Array.isArray(samples) || samples.length > expectedSamples) throw new TypeError('comparison schema');
  const keys = new Set();
  let maximumError = 0, maximumAlignmentMs = 0, sum = 0, squared = 0, alignment = 0, matched = 0;
  const results = samples.map(({ measuredAt, modelAt, measured, model, uncertainty }) => {
    if (!utc(measuredAt) || keys.has(measuredAt) || !utc(modelAt) || !Number.isFinite(uncertainty)
      || uncertainty < 0 || uncertainty > 1e9 || (measured !== null && !validValue(measured))
      || (model !== null && !validValue(model))) throw new TypeError('comparison sample');
    keys.add(measuredAt);
    const offsetMs = Math.abs(Date.parse(measuredAt) - Date.parse(modelAt));
    if (measured === null || model === null) return { measuredAt, modelAt, absoluteError: null, offsetMs, uncertainty };
    const absoluteError = Math.abs(measured - model);
    maximumError = Math.max(maximumError, absoluteError);
    maximumAlignmentMs = Math.max(maximumAlignmentMs, offsetMs);
    sum += absoluteError;
    squared += absoluteError ** 2;
    alignment += offsetMs;
    matched++;
    return { measuredAt, modelAt, absoluteError, offsetMs, uncertainty };
  });
  return {
    assetId, provenance, sourceId, frameId, unit, calibration: { id: calibration.id, timestamp: calibration.timestamp },
    evidenceId, expectedSamples, matched, sampleCoverage: matched / expectedSamples,
    meanAbsoluteError: matched ? sum / matched : null, rmse: matched ? Math.sqrt(squared / matched) : null,
    maximumError: matched ? maximumError : null, meanAlignmentMs: matched ? alignment / matched : null,
    maximumAlignmentMs: matched ? maximumAlignmentMs : null, results,
    physicalStatus: 'BLOCKED',
  };
}

export const syntheticComparison = {
  schemaVersion: 1, provenance: 'synthetic', assetId: 'ur10e', sourceId: 'fixed-fixture', frameId: 'model-base', unit: 'mm',
  calibration: { id: 'fixture', timestamp: '2025-01-01T00:00:00.000Z' }, evidenceId: 'EV-FAULT',
  expectedSamples: 3,
  samples: [
    { measuredAt: '2025-01-01T00:00:00.000Z', modelAt: '2025-01-01T00:00:00.005Z', measured: 0, model: 1, uncertainty: 0.5 },
    { measuredAt: '2025-01-01T00:00:01.000Z', modelAt: '2025-01-01T00:00:01.010Z', measured: 4, model: 2, uncertainty: 0.5 },
  ],
};
