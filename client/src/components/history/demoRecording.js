import { normalizeSample, SCHEMA_VERSION, STREAMED_ROBOT_IDS } from '../telemetrySchema';
import { orderedSamples } from './historyAdapter';

export function demonstration() {
  const start = Date.UTC(2026, 0, 1, 12);
  const samples = STREAMED_ROBOT_IDS.flatMap((robotId, robotIndex) => Array.from({ length: 29 }, (_, i) => {
    const offset = i * 1100 + (i % 3) * 95 + (i >= 13 ? 12000 : 0);
    const sourceTimestamp = start + offset + robotIndex * 180;
    return normalizeSample({ schemaVersion: SCHEMA_VERSION, robotId, sourceId: 'synthetic-demo', classification: 'synthetic-demo',
      sourceTimestamp, receivedAt: sourceTimestamp + 60 + (i % 4) * 23, sequence: i,
      joints: [22 * Math.sin(i / 6), -83 + 7 * Math.sin(i / 4), 17 * Math.cos(i / 7),
        -82 + 9 * Math.sin(i / 5), 23 * Math.sin(i / 4), 6 * i], ...(i !== 8 && { rail: 0.48 + i / 35 }) });
  }));
  return { kind: 'synthetic-demo', samples: orderedSamples(samples), events: [
    { id: 1, timestamp: start + 10070, source: 'synthetic-demo', category: 'stream-disconnected', severity: 'warning' },
    { id: 2, timestamp: start + 27000, source: 'synthetic-demo', category: 'stream-connected', severity: 'info' },
  ] };
}
