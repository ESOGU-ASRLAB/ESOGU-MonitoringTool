import { analyze } from '../history/analytics.js';
import { GAP_MS } from '../history/replay.js';
import { DATA_CLASSIFICATIONS } from './knowledgeGraph.js';

export const MIN_ANOMALY_SAMPLES = 8;
export const DEFAULT_MAD_MULTIPLIER = 3.5;

function sortedNumbers(values) {
  return values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
}

export function quantile(sorted, p) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function descriptiveSeriesStats(values) {
  const sorted = sortedNumbers(values);
  const count = sorted.length;
  if (!count) {
    return { count: 0, min: null, max: null, mean: null, median: null, q1: null, q3: null, iqr: null, mad: null };
  }
  const mean = sorted.reduce((sum, v) => sum + v, 0) / count;
  const median = quantile(sorted, 0.5);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const absDevs = sorted.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const mad = quantile(absDevs, 0.5);
  const round = (v) => Number(v.toFixed(4));
  return {
    count,
    min: round(sorted[0]),
    max: round(sorted[count - 1]),
    mean: round(mean),
    median: round(median),
    q1: round(q1),
    q3: round(q3),
    iqr: round(iqr),
    mad: round(mad),
  };
}

/**
 * Optional exploratory statistical deviation detector on recorded or imported samples.
 * Never diagnoses physical faults, remaining useful life, failure probability, or health scores.
 */
export function exploreStatisticalDeviations(
  samples,
  { minSamples = MIN_ANOMALY_SAMPLES, madMultiplier = DEFAULT_MAD_MULTIPLIER } = {},
) {
  const valid = Array.isArray(samples)
    ? samples.filter((s) => s && Number.isFinite(s.sourceTimestamp) && Array.isArray(s.joints) && s.joints.length === 6)
    : [];

  const disclaimer = {
    en: 'Exploratory statistical deviation flags only. Not a mechanical fault diagnosis, predictive-maintenance model, failure probability, or remaining-useful-life estimate.',
    tr: 'Yalnızca keşifsel istatistiksel sapma işaretleridir. Mekanik arıza teşhisi, kestirimci bakım modeli, arıza olasılığı veya kalan faydalı ömür tahmini değildir.',
  };

  if (valid.length < minSamples) {
    return {
      status: 'insufficient-samples',
      sampleCount: valid.length,
      minSamplesRequired: minSamples,
      madMultiplier,
      channels: {},
      flaggedSamples: [],
      gaps: [],
      disclaimer,
    };
  }

  const ordered = [...valid].sort((a, b) => a.sourceTimestamp - b.sourceTimestamp);
  const gaps = [];
  for (let i = 1; i < ordered.length; i += 1) {
    const deltaMs = ordered[i].sourceTimestamp - ordered[i - 1].sourceTimestamp;
    if (deltaMs >= GAP_MS) {
      gaps.push({
        start: ordered[i - 1].sourceTimestamp,
        end: ordered[i].sourceTimestamp,
        durationMs: deltaMs,
      });
    }
  }

  const channelDefs = [
    ...Array.from({ length: 6 }, (_, idx) => ({ id: `j${idx + 1}`, unit: '°', read: (s) => s.joints[idx] })),
    { id: 'rail', unit: 'm', read: (s) => s.rail },
  ];

  const channels = {};
  const flaggedSamples = [];

  for (const def of channelDefs) {
    const values = ordered.map(def.read).filter(Number.isFinite);
    const stats = descriptiveSeriesStats(values);
    if (stats.count < minSamples) {
      channels[def.id] = { unit: def.unit, ...stats, status: 'insufficient-samples', flaggedCount: 0 };
      continue;
    }
    const scaledMad = stats.mad > 0 ? 1.4826 * stats.mad : 0;
    const iqrLow = stats.q1 - 1.5 * stats.iqr;
    const iqrHigh = stats.q3 + 1.5 * stats.iqr;
    let flaggedCount = 0;

    for (const sample of ordered) {
      const value = def.read(sample);
      if (!Number.isFinite(value)) continue;
      const modifiedZ = scaledMad > 0 ? Math.abs(value - stats.median) / scaledMad : 0;
      const outsideMad = scaledMad > 0 && modifiedZ > madMultiplier;
      const outsideIqr = stats.iqr > 0 && (value < iqrLow || value > iqrHigh);
      if (outsideMad || outsideIqr) {
        flaggedCount += 1;
        if (flaggedSamples.length < 25) {
          flaggedSamples.push({
            channel: def.id,
            unit: def.unit,
            timestamp: sample.sourceTimestamp,
            value: Number(value.toFixed(4)),
            median: stats.median,
            modifiedZ: Number(modifiedZ.toFixed(2)),
            rule: outsideMad && outsideIqr ? 'mad+iqr' : outsideMad ? 'mad' : 'iqr',
          });
        }
      }
    }

    channels[def.id] = {
      unit: def.unit,
      ...stats,
      status: 'analyzed',
      iqrLow: Number(iqrLow.toFixed(4)),
      iqrHigh: Number(iqrHigh.toFixed(4)),
      flaggedCount,
    };
  }

  return {
    status: 'analyzed',
    sampleCount: ordered.length,
    minSamplesRequired: minSamples,
    madMultiplier,
    channels,
    flaggedSamples,
    gaps,
    disclaimer,
  };
}

/**
 * Deterministic telemetry health & quality assessment based strictly on observed client data.
 */
export function analyzeTelemetryIntelligence({ feeds = {}, history = null, samples = [] } = {}) {
  const robots = {};
  for (const id of ['ur10e', 'kawasaki']) {
    const feed = feeds[id] || {};
    const status = feed.status || 'unavailable';
    const classification = status === 'live'
      ? DATA_CLASSIFICATIONS.LIVE_TELEMETRY
      : status === 'stale'
        ? DATA_CLASSIFICATIONS.STALE_TELEMETRY
        : DATA_CLASSIFICATIONS.UNAVAILABLE;
    robots[id] = {
      robotId: id,
      status,
      classification,
      transport: feed.transport || 'unknown',
      sourceTimestamp: Number.isFinite(feed.timestamp) ? feed.timestamp : null,
      sourceTimestampIso: Number.isFinite(feed.timestamp) ? new Date(feed.timestamp).toISOString() : null,
      ageMs: Number.isFinite(feed.ageMs) ? Math.round(feed.ageMs) : null,
      cadenceHz: Number.isFinite(feed.cadenceMs) && feed.cadenceMs > 0
        ? Number((1000 / feed.cadenceMs).toFixed(2))
        : null,
      joints: Array.isArray(feed.joints) ? feed.joints.map((v) => Number(v.toFixed(2))) : null,
      rail: Number.isFinite(feed.rail) ? Number(feed.rail.toFixed(4)) : null,
    };
  }

  const quality = history?.recordingQuality || history?.observations || null;
  const sessionSamples = Array.isArray(samples) ? samples : [];
  const deterministicAnalysis = sessionSamples.length ? analyze(sessionSamples) : null;
  const exploratory = sessionSamples.length ? exploreStatisticalDeviations(sessionSamples) : null;

  const observations = [];
  for (const id of ['ur10e', 'kawasaki']) {
    const r = robots[id];
    if (r.status === 'live') {
      observations.push(`${id}: open SSE stream with fresh sample (${(r.ageMs / 1000).toFixed(1)} s old).`);
    } else if (r.status === 'stale') {
      observations.push(`${id}: stream open or disconnected with stale sample (${r.ageMs != null ? `${(r.ageMs / 1000).toFixed(1)} s old` : 'age unknown'}); last valid pose retained.`);
    } else if (r.status === 'offline') {
      observations.push(`${id}: telemetry transport offline; no active stream connection.`);
    } else {
      observations.push(`${id}: no valid telemetry sample available.`);
    }
  }

  if (quality) {
    observations.push(
      `Observed session counters: ${quality.accepted ?? 0} accepted, ${quality.rejected ?? 0} rejected, ${quality.duplicates ?? 0} duplicates, ${quality.outOfOrder ?? 0} out-of-order, ${quality.gaps ?? 0} gaps (>=10 s).`,
    );
  }

  return {
    robots,
    recordingQuality: quality,
    datasetKind: history?.dataset || null,
    sampleCount: sessionSamples.length,
    deterministicAnalysis: deterministicAnalysis
      ? {
        gaps: deterministicAnalysis.gaps,
        railMissing: deterministicAnalysis.railMissing,
        frequency: deterministicAnalysis.frequency,
        stats: deterministicAnalysis.stats,
      }
      : null,
    exploratoryDeviations: exploratory,
    observations,
    communicationCaveat: {
      en: 'Communication gaps, stale timestamps, or duplicate reads reflect transport/source behavior and must not be interpreted as verified physical robot faults.',
      tr: 'İletişim boşlukları, eski zaman damgaları veya tekrarlı okumalar iletim/kaynak davranışını yansıtır; doğrulanmış fiziksel robot arızası olarak yorumlanamaz.',
    },
  };
}
