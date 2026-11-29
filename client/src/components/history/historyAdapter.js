import { normalizeSample, validRobot, validTimestamp } from '../telemetrySchema.js';

export const MAX_SAMPLES = 20000;

export function orderedSamples(samples) {
  const robots = new Map();
  const unique = [];
  for (const sample of [...samples].sort((a, b) => a.sourceTimestamp - b.sourceTimestamp)) {
    if (robots.get(sample.robotId) === sample.sourceTimestamp) continue;
    robots.set(sample.robotId, sample.sourceTimestamp);
    unique.push(sample);
  }
  return unique;
}

function checkAbort(signal) {
  if (signal?.aborted) throw new DOMException('History request cancelled', 'AbortError');
}

// All adapters expose async available({ robotId, signal }) and query({ robotId,
// start, end, limit, cursor, stride, signal }). Bounds are inclusive.
export function createMemoryHistory(samples) {
  if (!Array.isArray(samples) || samples.length > MAX_SAMPLES) throw new RangeError('samples');
  const normalized = samples.map(normalizeSample);
  if (normalized.includes(null)) throw new TypeError('sample');
  const ordered = orderedSamples(normalized);
  return {
    async available({ robotId, signal } = {}) {
      checkAbort(signal);
      if (robotId && !validRobot(robotId)) throw new TypeError('robot');
      return [...new Set(ordered.map((sample) => sample.robotId))].filter((id) => !robotId || id === robotId).map((id) => {
        const rows = ordered.filter((sample) => sample.robotId === id);
        return { robotId: id, start: rows[0].sourceTimestamp, end: rows.at(-1).sourceTimestamp, count: rows.length };
      });
    },
    async query({ robotId, start, end, limit = 1000, cursor = 0, stride = 1, signal }) {
      checkAbort(signal);
      if (!validRobot(robotId) || !validTimestamp(start) || !validTimestamp(end) || start > end ||
        ![limit, stride, cursor].every(Number.isSafeInteger) || limit < 1 || limit > MAX_SAMPLES ||
        stride < 1 || stride > MAX_SAMPLES || cursor < 0 || cursor > MAX_SAMPLES) throw new RangeError('query');
      const eligible = ordered.filter((sample) => sample.robotId === robotId && sample.sourceTimestamp >= start && sample.sourceTimestamp <= end);
      const page = [];
      let index = cursor;
      for (; index < eligible.length && page.length < limit; index += stride) {
        page.push({ ...eligible[index], joints: [...eligible[index].joints] });
      }
      return { samples: page, nextCursor: index < eligible.length ? index : null };
    },
  };
}

export function createFixtureHistory(samples) {
  if (samples.some((sample) => sample.classification !== 'test-fixture')) throw new TypeError('fixture provenance');
  return createMemoryHistory(samples);
}
