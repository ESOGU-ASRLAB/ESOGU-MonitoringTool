const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require(process.env.PLATFORM_PLAYWRIGHT || '../client/node_modules/playwright');

const out = path.resolve(process.env.PLATFORM_ARTIFACTS || 'artifacts/platform-phase-2');
const hardware = process.env.PLATFORM_HARDWARE === '1';
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const runs = Math.max(1, Number(process.env.PLATFORM_RUNS) || 5);
const startIndex = Math.max(1, Number(process.env.PLATFORM_START) || 1);
const modes = process.env.PLATFORM_COLD_ONLY === '1' ? ['cold'] : ['cold', 'warm'];
const quality = process.env.PLATFORM_QUALITY || 'balanced';
const revisions = process.argv.slice(2);
const frameSamples = hardware ? 60 : 3;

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
    await page.addInitScript((preset) => {
      performance.setResourceTimingBufferSize?.(1000);
      try { if (preset && preset !== 'balanced') window.localStorage.setItem('matisse-render-quality', preset); } catch {}
      const roots = new Set();
      const metrics = { shellMs: null, reactCommitMs: null, firstGpuDrawMs: null, renderedFactoryMs: null, linkCalls: 0, linkCpuMs: 0,
        uploadCalls: 0, uploadCpuMs: 0, lastUploadMs: null };
      window.__phaseTiming = metrics;
      window.__phaseScene = () => {
        let state;
        const visit = (fiber) => {
          if (!fiber || state) return;
          if (fiber.stateNode?.name === 'cell-pickPlace') state = fiber.stateNode.__r3f?.root?.getState();
          visit(fiber.child); visit(fiber.sibling);
        };
        for (const root of roots) visit(root.current);
        return state;
      };
      window.EventSource = class extends EventTarget { close() {} };
      window.WebSocket = class extends EventTarget { close() {} send() {} };
      window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
        supportsFiber: true, inject: () => 1,
        onCommitFiberRoot: (_, root) => { roots.add(root); metrics.reactCommitMs ??= performance.now(); },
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
      for (const key of ['bufferData', 'texImage2D', 'texImage3D', 'texSubImage2D', 'compressedTexImage2D']) {
        const upload = prototype[key];
        prototype[key] = function (...args) {
          const start = performance.now();
          try { return upload.apply(this, args); }
          finally { metrics.uploadCalls++; metrics.lastUploadMs = performance.now(); metrics.uploadCpuMs += metrics.lastUploadMs - start; }
        };
      }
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
    }, quality);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    for (const cache of modes) {
      if (cache === 'warm') {
        // Tear down the outgoing WebGL context cleanly while keeping the browser context HTTP cache warm.
        await page.goto('about:blank', { waitUntil: 'load', timeout: 190000 });
        await page.waitForTimeout(300);
      }
      console.log('->', revision, index, cache);
      await page.goto(origin + '/?lod=vr&vrstats=0', { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => window.__phaseTiming?.renderedFactoryMs != null, null, { polling: 200, timeout: 190000 });
      const renderer = await page.evaluate(() => {
        const gl = document.querySelector('.twin-render-surface canvas')?.getContext('webgl2');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
      });
      if (hardware && (!renderer || /SwiftShader|llvmpipe|software|Microsoft Basic Render Driver/i.test(renderer))) {
        throw new Error('Hardware renderer could not be verified: ' + renderer);
      }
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
        const totalTransferBytes = resources.reduce((sum, item) => sum + item.transferSize, 0);
        return { ...window.__phaseTiming, htmlMs: milliseconds(nav.responseEnd), domContentLoadedMs: milliseconds(nav.domContentLoadedEventEnd),
          totalTransferBytes, historyResources: resources.filter((item) => /\/history-(?:workspace|charts|trajectory|demo)\./.test(new URL(item.name).pathname)).length,
          copilotResources: resources.filter((item) => /docs-index\.json|\/copilot\//.test(new URL(item.name).pathname)).length,
          marks: Object.fromEntries(performance.getEntriesByType('mark').filter(mark => mark.name.startsWith('matisse:')).map(mark => [mark.name, milliseconds(mark.startTime)])), groups };
      });
      const measures = await cdp.send('Performance.getMetrics');
      const cpu = Object.fromEntries(measures.metrics.filter(metric => ['ScriptDuration', 'TaskDuration'].includes(metric.name)).map(metric => [metric.name, Math.round(1000 * metric.value)]));
      let fullMs = stats.renderedFactoryMs;
      let completeTransferBytes = stats.totalTransferBytes;
      if (/^phase[2345]/.test(revision)) {
        await page.waitForFunction(() => performance.getEntriesByName('matisse:full-factory').length, null, { polling: 200, timeout: 300000 });
        const complete = await page.evaluate(() => ({
          fullMs: performance.getEntriesByName('matisse:full-factory')[0].startTime,
          completeTransferBytes: performance.getEntriesByType('resource').reduce((sum, item) => sum + item.transferSize, 0),
          uploadCalls: window.__phaseTiming.uploadCalls,
          uploadCpuMs: window.__phaseTiming.uploadCpuMs,
          lastUploadMs: window.__phaseTiming.lastUploadMs,
          linkCalls: window.__phaseTiming.linkCalls,
          linkCpuMs: window.__phaseTiming.linkCpuMs,
          historyResources: performance.getEntriesByType('resource').filter((item) => /\/history-(?:workspace|charts|trajectory|demo)\./.test(new URL(item.name).pathname)).length,
          copilotResources: performance.getEntriesByType('resource').filter((item) => /docs-index\.json|\/copilot\//.test(new URL(item.name).pathname)).length,
        }));
        fullMs = complete.fullMs;
        completeTransferBytes = complete.completeTransferBytes;
        await fs.promises.appendFile(path.join(out, revision + '-complete.jsonl'), JSON.stringify({ index, cache, renderer, ...complete }) + '\n');
      }
      // Optional AI-panel-open steady-state benchmark (opens Copilot after full factory load, runs a query, then measures rendering).
      let copilotMetrics = null;
      if (cache === 'cold' && revision.includes('open')) {
        const openStart = Date.now();
        await page.getByRole('button', { name: 'Digital Twin Assistant', exact: true }).click();
        await page.locator('#asrlab-guide-panel').waitFor();
        await page.waitForFunction(
          () => performance.getEntriesByType('resource').some((item) => /docs-index\.json/.test(item.name)),
          null,
          { timeout: 15000 },
        );
        const indexLoadedMs = Date.now() - openStart;
        const queryStart = Date.now();
        await page.locator('#guide-question').fill('What performance improvements were achieved in Phase 4?');
        await page.locator('.guide-form button[type="submit"]').click();
        await page.locator('.copilot-evidence-card').last().waitFor();
        const queryEndToEndMs = Date.now() - queryStart;
        copilotMetrics = { indexLoadedMs, queryEndToEndMs };
      }
      // Sample steady-state natural rendering performance on each cold run (3 consecutive rAF intervals)
      // with gl.info.autoReset temporarily disabled across one frame to capture true full-frame draws and triangles.
      const runtime = cache === 'cold' ? await page.evaluate((frameCount) => new Promise((resolve) => {
        const deltas = [];
        let last = null;
        const state = window.__phaseScene?.();
        const info = state?.gl?.info;
        const prevAuto = info?.autoReset;
        let captured = null;
        const tick = (now) => {
          if (last != null) {
            deltas.push(now - last);
            if (deltas.length === 2 && info) {
              captured = {
                calls: info.render.calls,
                triangles: info.render.triangles,
                geometries: info.memory.geometries,
                textures: info.memory.textures,
              };
              info.autoReset = prevAuto;
            }
          }
          last = now;
          if (deltas.length === 1 && info) {
            info.autoReset = false;
            info.reset();
          }
          if (deltas.length < frameCount) { requestAnimationFrame(tick); return; }
          if (info && prevAuto != null) info.autoReset = prevAuto;
          const sorted = [...deltas].sort((a, b) => a - b);
          const mean = deltas.reduce((s, v) => s + v, 0) / deltas.length;
          const pct = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
          resolve({
            fps: Number((1000 / mean).toFixed(2)),
            medianFPS: Number((1000 / pct(0.5)).toFixed(2)), samples: deltas.length,
            frameTimeMeanMs: Number(mean.toFixed(1)),
            frameTimeP50Ms: Number(pct(0.5).toFixed(1)),
            frameTimeP95Ms: Number(pct(0.95).toFixed(1)),
            frameTimeP99Ms: Number(pct(0.99).toFixed(1)),
            ...(captured || { calls: null, triangles: null, geometries: null, textures: null }),
          });
        };
        requestAnimationFrame(tick);
      }), frameSamples) : null;
      const inventory = cache === 'cold' && index === startIndex ? await page.evaluate(() => {
        const state = window.__phaseScene?.();
        if (!state) return null;
        const geometries = new Set(), geometriesByUse = new Map(), materials = new Set(), textures = new Set(), buffers = new Set();
        let meshes = 0, instancedMeshes = 0, compiledTextureBytes = 0, transparentMeshes = 0, shadowCasters = 0;
        state.scene.traverse((object) => {
          if (!object.isMesh) return;
          meshes++;
          instancedMeshes += Number(Boolean(object.isInstancedMesh));
          shadowCasters += Number(object.castShadow);
          geometries.add(object.geometry);
          geometriesByUse.set(object.geometry, (geometriesByUse.get(object.geometry) || 0) + 1);
          const slots = Array.isArray(object.material) ? object.material : [object.material];
          transparentMeshes += Number(slots.some((slot) => slot?.transparent));
          for (const material of slots.filter(Boolean)) {
            materials.add(material);
            for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
          }
        });
        for (const geo of geometries) {
          for (const attribute of [...Object.values(geo.attributes), geo.index].filter(Boolean)) {
            const array = attribute.array || attribute.data?.array;
            if (array?.buffer) buffers.add(array.buffer);
          }
        }
        if (state.scene.environment) textures.add(state.scene.environment);
        const textureDimensions = [...textures].map((tex) => {
          const { width, height } = tex.image || {};
          compiledTextureBytes += (width || 0) * (height || 0) * 4 * (tex.generateMipmaps ? 4 / 3 : 1);
          return { name: tex.name || null, width: width || null, height: height || null, colorSpace: tex.colorSpace };
        });
        return { meshes, instancedMeshes, uniqueGeometries: geometries.size, reusedGeometryCount: [...geometriesByUse.values()].filter(n => n > 1).length,
          materialCount: materials.size, textureCount: textures.size, textureDimensions, shadowCasters, transparentMeshes,
          geometryArrayBytes: [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0), estimatedTextureRGBA8Bytes: Math.round(compiledTextureBytes),
          camera: state.camera.position.toArray(), dpr: state.gl.getPixelRatio() };
      }) : null;
      if (inventory) await fs.promises.writeFile(path.join(out, revision + '-inventory.json'), JSON.stringify(inventory, null, 2) + '\n');
      const result = { revision, index, cache, renderer, browser: browser.version(), os: `${os.type()} ${os.release()}`, viewport: page.viewportSize(),
        quality, lod: 'vr', ...stats, fullMs, completeTransferBytes, cpu, ...(copilotMetrics ? { copilotMetrics } : {}), ...(runtime ? { runtime } : {}) };
      await fs.promises.appendFile(path.join(out, revision + '-startup.jsonl'), JSON.stringify(result) + '\n');
      console.log(revision, index, cache, 'interactive:', Math.round(result.renderedFactoryMs), 'ms | full:', Math.round(fullMs), 'ms' + (runtime ? ` | fps: ${runtime.fps} | calls: ${runtime.calls} | tris: ${runtime.triangles}` : ''));
    }
  } finally { await context.close(); }
}

(async () => {
  if (!revisions.length) throw new Error('Provide revision=build-directory arguments');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLATFORM_BROWSER, args: [
    ...(hardware ? ['--use-angle=d3d11'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  ] });
  const servers = [];
  try {
    for (const spec of revisions) {
      const [revision, folder] = spec.split('=');
      if (process.env.PLATFORM_FRESH === '1') {
        fs.rmSync(path.join(out, revision + '-startup.jsonl'), { force: true });
        fs.rmSync(path.join(out, revision + '-complete.jsonl'), { force: true });
      }
      servers.push({ revision, server: await serve(path.resolve(folder)) });
    }
    for (let index = startIndex; index <= runs; index++) {
      for (const { revision, server } of servers) await sample(browser, server, revision, index);
    }
  } finally {
    await browser.close();
    servers.forEach(({ server }) => server.close());
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
