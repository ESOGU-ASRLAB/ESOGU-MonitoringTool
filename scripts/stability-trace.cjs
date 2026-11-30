const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { createGunzip } = require('node:zlib');
const { createHash } = require('node:crypto');

// Keep full Chrome traces local. Publish event counts only, without URLs,
// frames, process IDs, or script contents.
const indicators = /FramePresented|FrameDropped|DroppedFrame|BeginFrame|DrawFrame|PipelineReporter|RunTask|V8.GC|(^|[^a-z])GC([A-Z\._]|$)|CompileShader/i;

async function summarizeTrace(file) {
  const hash = createHash('sha256');
  const counts = new Map();
  const ranges = new Map();
  let traceEventCount = 0;
  const raw = fs.createReadStream(file);
  raw.on('data', (chunk) => hash.update(chunk));
  const rl = readline.createInterface({ input: raw.pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.startsWith('{') || line.startsWith('{"traceEvents"')) continue;
    const trimmed = line.endsWith(',') ? line.slice(0, -1) : line;
    let item;
    try { item = JSON.parse(trimmed); } catch { continue; }
    traceEventCount++;
    if (!item.name || !indicators.test(item.name) || !Number.isFinite(item.ts)) continue;
    const key = item.name;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const eventRange = ranges.get(key) ?? [item.ts, item.ts];
    ranges.set(key, [Math.min(eventRange[0], item.ts), Math.max(eventRange[1], item.ts)]);
  }
  return {
    file: path.relative(process.cwd(), file).replaceAll('\\', '/'),
    sha256: hash.digest('hex'),
    traceEventCount,
    observed: [...counts].sort(([left], [right]) => left.localeCompare(right)).map(([name, count]) => {
      const [first, last] = ranges.get(name);
      return { name, count, spanMs: Math.round((last - first) / 1000) };
    }),
  };
}

(async () => {
  const records = [];
  for (const file of process.argv.slice(2)) records.push(await summarizeTrace(file));
  console.log(JSON.stringify({ schemaVersion: 1, records, interpretation: 'Raw named events can have multiple pipeline stages or threads. Counts are observations and are not a delivered-frame or dropped-frame rate.' }, null, 2));
})().catch((error) => { console.error(error); process.exitCode = 1; });
