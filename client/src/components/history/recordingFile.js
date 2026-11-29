import { normalizeSample, SCHEMA_VERSION, SOURCE_CLASS, UNITS, validRobot, validTimestamp } from '../telemetrySchema.js';
import { MAX_SAMPLES, orderedSamples } from './historyAdapter.js';
import { EVENT_INFO, MAX_EVENTS } from './recorder.js';

export const MAX_FILE_BYTES = 16 * 1024 * 1024;
const LIMITATIONS = ['Source time depends on publisher clock', 'SSE samples are polled snapshots', 'Gaps do not establish missing sample counts',
  'Imported provenance is declared by the file and unverified', 'Browser and publisher clocks are not synchronized'];
const EVENT_SOURCES = ['mongo-sse', 'workspace', 'recording', 'replay', 'synthetic-demo', 'test-fixture'];
const EVENT_ROBOTS = new Set(['ur10e', 'kawasaki']);
function safeEvent(raw, index) {
  if (!Object.prototype.hasOwnProperty.call(EVENT_INFO, raw?.category) || !validTimestamp(raw.timestamp) ||
    !EVENT_SOURCES.includes(raw.source) || (raw.robotId != null && !EVENT_ROBOTS.has(raw.robotId)) ||
    (raw.timelineTimestamp != null && !validTimestamp(raw.timelineTimestamp))) return null;
  const [severity, explanation] = EVENT_INFO[raw.category];
  return { id: index + 1, timestamp: raw.timestamp, source: raw.source, category: raw.category,
    severity, explanation, ...(raw.robotId && { robotId: raw.robotId }),
    ...(raw.timelineTimestamp && { timelineTimestamp: raw.timelineTimestamp }) };
}

export async function importRecording(file) {
  if (!file || file.size > MAX_FILE_BYTES) throw new RangeError('file-size');
  let envelope;
  try { envelope = JSON.parse(await file.text()); } catch { throw new TypeError('format'); }
  if (envelope?.schemaVersion !== SCHEMA_VERSION || envelope.format !== 'matisse-recording') throw new TypeError('schema');
  const input = envelope.samples;
  if (!Array.isArray(input) || !input.length || input.length > MAX_SAMPLES) throw new RangeError('sample-count');
  const samples = input.map(normalizeSample);
  if (samples.includes(null)) throw new TypeError('sample');
  const inputEvents = envelope.events ?? [];
  if (!Array.isArray(inputEvents) || inputEvents.length > MAX_EVENTS) throw new RangeError('events');
  const events = inputEvents.map(safeEvent);
  if (events.includes(null)) throw new TypeError('event');
  const ordered = orderedSamples(samples);
  const latest = new Map();
  let outOfOrder = 0;
  for (const sample of samples) {
    const previous = latest.get(sample.robotId) ?? 0;
    if (sample.sourceTimestamp < previous) outOfOrder++;
    latest.set(sample.robotId, Math.max(previous, sample.sourceTimestamp));
  }
  return { kind: 'imported', samples: ordered, events, importQuality: {
    received: samples.length, accepted: ordered.length, duplicate: samples.length - ordered.length,
    'out-of-order': outOfOrder,
  } };
}

export function exportRecording(dataset, robotId, { csv = false, analytics, now = Date.now() } = {}) {
  if (!validRobot(robotId)) throw new TypeError('robot');
  const samples = dataset.samples.filter((sample) => sample.robotId === robotId).map(normalizeSample);
  if (!samples.length || samples.includes(null)) throw new TypeError('sample');
  const events = dataset.events.filter((event) => !event.robotId || event.robotId === robotId).map(safeEvent).filter(Boolean);
  const sources = [...new Set(samples.map((sample) => sample.sourceId))];
  const metadata = { schemaVersion: SCHEMA_VERSION, exportedAt: new Date(now).toISOString(), robotId,
    dataSources: sources, dataClassifications: sources.map((source) => SOURCE_CLASS[source]),
    recordingKind: dataset.kind, units: UNITS, start: samples[0].sourceTimestamp, end: samples.at(-1).sourceTimestamp,
    sampleCount: samples.length, limitations: LIMITATIONS };
  if (!csv) return JSON.stringify({ format: 'matisse-recording', ...metadata, samples, events, analytics }, null, 2);
  const metadataRows = Object.entries(metadata).map(([key, value]) => [key, typeof value === 'object' ? JSON.stringify(value) : value]);
  const rows = analytics ? [['series', 'unit', 'min', 'max', 'mean', 'count'], ...analytics.series.map(
    ({ id, unit, min, max, mean, count }) => [id, unit, min, max, mean, count]),
    [], ['observed_frequency_hz', 'count'], ...Object.entries(analytics.frequency),
    ['timestamp_gaps', analytics.gaps], ['missing_rail', analytics.railMissing]]
    : [['source_utc_ms', 'received_utc_ms', 'sequence', 'robot', 'source', 'classification', 'quality',
      'j1_deg', 'j2_deg', 'j3_deg', 'j4_deg', 'j5_deg', 'j6_deg', 'rail_m'],
    ...samples.map((sample) => [sample.sourceTimestamp, sample.receivedAt, sample.sequence, sample.robotId,
      sample.sourceId, sample.classification, sample.quality, ...sample.joints, sample.rail])];
  return [...metadataRows, [], ...rows].map((row) => row.map((value) =>
    '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
}
