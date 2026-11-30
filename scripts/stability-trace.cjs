const fs = require('node:fs');
const { gunzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');

// Keep full Chrome traces local. Publish event counts only, without URLs,
// frames, process IDs, or script contents.
const indicators = /FramePresented|FrameDropped|DroppedFrame|BeginFrame|DrawFrame|PipelineReporter|RunTask|V8.GC|(^|[^a-z])GC([A-Z\._]|$)|CompileShader/i;

const records = process.argv.slice(2).map((file) => {
  const compressed = fs.readFileSync(file);
  const { traceEvents } = JSON.parse(gunzipSync(compressed));
  const counts = new Map();
  const ranges = new Map();
  for (const item of traceEvents) {
    if (!indicators.test(item.name) || !Number.isFinite(item.ts)) continue;
    const key = item.name;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const eventRange = ranges.get(key) ?? [item.ts, item.ts];
    ranges.set(key, [Math.min(eventRange[0], item.ts), Math.max(eventRange[1], item.ts)]);
  }
  return { file: file.replaceAll('\\', '/'), sha256: createHash('sha256').update(compressed).digest('hex'),
    traceEventCount: traceEvents.length,
    observed: [...counts].sort(([left], [right]) => left.localeCompare(right)).map(([name, count]) => {
      const [first, last] = ranges.get(name);
      return { name, count, spanMs: Math.round((last - first) / 1000) };
    }) };
});
console.log(JSON.stringify({ schemaVersion: 1, records, interpretation: 'Raw named events can have multiple pipeline stages or threads. Counts are observations and are not a delivered-frame or dropped-frame rate.' }, null, 2));
