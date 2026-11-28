const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require(process.env.PLATFORM_PLAYWRIGHT || '../client/node_modules/playwright');

const out = path.resolve('artifacts/platform-phase-2');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const runs = Math.max(1, Number(process.env.PLATFORM_RUNS) || 5);
const modes = ['cold', 'warm'];
const revisions = process.argv.slice(2);

function serve(root) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      const url = new URL(request.url, 'http://localhost');
      const name = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
      const filename = path.resolve(root, '.' + name);
      if (!filename.startsWith(root + path.sep) || !fs.statSync(filename, { throwIfNoEntry: false })?.isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream',
        'Cache-Control': 'public, max-age=3600', 'Content-Length': fs.statSync(filename).size });
      fs.createReadStream(filename).pipe(response);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function sample(browser, server, revision, index) {
  const origin = 'http://127.0.0.1:' + server.address().port;
  const context = await browser.newContext({ viewport: { width: 960, height: 600 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    // URL routing disables HTTP caching. Use a browser-local EventSource fixture
    // and Chromium hostname rules so reloads can exercise the real asset cache.
    await page.addInitScript(() => {
      const metrics = { shellMs: null, reactCommitMs: null, firstGpuDrawMs: null, renderedFactoryMs: null, linkCalls: 0, linkCpuMs: 0 };
      window.__phaseTiming = metrics;
      window.EventSource = class extends EventTarget { close() {} };
      window.WebSocket = class extends EventTarget { close() {} send() {} };
      window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
        supportsFiber: true, inject: () => 1,
        onCommitFiberRoot: () => { metrics.reactCommitMs ??= performance.now(); },
        onCommitFiberUnmount() {},
      };
      const observer = new MutationObserver(() => {
        if (document.querySelector('.navbar')) metrics.shellMs ??= performance.now();
        if (document.querySelector('.twin-render-surface canvas') && !document.querySelector('.scene-loading')) {
          requestAnimationFrame(() => { metrics.renderedFactoryMs ??= performance.now(); });
        }
      });
      observer.observe(document, { childList: true, subtree: true });
      const prototype = WebGL2RenderingContext.prototype;
      const linkProgram = prototype.linkProgram;
      prototype.linkProgram = function (...args) {
        const start = performance.now();
        try { return linkProgram.apply(this, args); }
        finally { metrics.linkCalls++; metrics.linkCpuMs += performance.now() - start; }
      };
      for (const key of ['drawElements', 'drawArrays', 'drawElementsInstanced']) {
        const draw = prototype[key];
        prototype[key] = function (...args) { metrics.firstGpuDrawMs ??= performance.now(); return draw.apply(this, args); };
      }
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    for (const cache of modes) {
      await page.goto(origin + '/?lod=vr&vrstats=0', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => window.__phaseTiming?.renderedFactoryMs != null, null, { polling: 200, timeout: 190000 });
      const stats = await page.evaluate(() => {
        const milliseconds = value => Math.round(value);
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource');
        const groups = Object.fromEntries(Object.entries({
          js: /\.js$/, glb: /\.gl(tf|b)$/, stl: /\.stl$/, draco: /draco|\.wasm$/, textures: /\.(webp|png|jpe?g|hdr)$/i,
        }).map(([group, pattern]) => {
          const items = resources.filter(resource => pattern.test(new URL(resource.name).pathname));
          return [group, { count: items.length, bytes: items.reduce((sum, item) => sum + item.transferSize, 0),
            firstMs: items.length ? milliseconds(Math.min(...items.map(item => item.startTime))) : null,
            lastMs: items.length ? milliseconds(Math.max(...items.map(item => item.responseEnd))) : null }];
        }));
        return { ...window.__phaseTiming, htmlMs: milliseconds(nav.responseEnd), domContentLoadedMs: milliseconds(nav.domContentLoadedEventEnd),
          marks: Object.fromEntries(performance.getEntriesByType('mark').filter(mark => mark.name.startsWith('matisse:')).map(mark => [mark.name, milliseconds(mark.startTime)])), groups };
      });
      const measures = await cdp.send('Performance.getMetrics');
      const cpu = Object.fromEntries(measures.metrics.filter(metric => ['ScriptDuration', 'TaskDuration'].includes(metric.name)).map(metric => [metric.name, Math.round(1000 * metric.value)]));
      const result = { revision, index, cache, ...stats, cpu };
      await fs.promises.appendFile(path.join(out, revision + '-startup.jsonl'), JSON.stringify(result) + '\n');
      console.log(revision, index, cache, Math.round(result.renderedFactoryMs), 'ms');
      if (revision === 'phase2') {
        await page.waitForFunction(() => performance.getEntriesByName('matisse:full-factory').length, null, { polling: 200, timeout: 190000 });
        const fullMs = await page.evaluate(() => performance.getEntriesByName('matisse:full-factory')[0].startTime);
        await fs.promises.appendFile(path.join(out, revision + '-complete.jsonl'), JSON.stringify({ index, cache, fullMs }) + '\n');
      }
    }
  } finally { await context.close(); }
}

(async () => {
  if (!revisions.length) throw new Error('Provide revision=build-directory arguments');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLATFORM_BROWSER, args: [
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  ] });
  const servers = [];
  try {
    for (const spec of revisions) {
      const [revision, folder] = spec.split('=');
      servers.push({ revision, server: await serve(path.resolve(folder)) });
    }
    for (let index = 1; index <= runs; index++) {
      for (const { revision, server } of servers) await sample(browser, server, revision, index);
    }
  } finally {
    await browser.close();
    servers.forEach(({ server }) => server.close());
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
