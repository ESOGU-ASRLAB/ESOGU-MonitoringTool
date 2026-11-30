const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { gzipSync } = require('node:zlib');
const { setTimeout: delay } = require('node:timers/promises');
const { budget, evaluate, readReference, rendererClass } = require('./performance-budget.cjs');
const stability = require('./stability-scenario.json');

const args = process.argv.slice(2);
const options = args[0]?.startsWith('--') ? parseArgs({ args, options: {
  preset: { type: 'string' }, size: { type: 'string', multiple: true }, build: { type: 'string' },
  output: { type: 'string' }, baseline: { type: 'string' }, runs: { type: 'string' },
  software: { type: 'boolean' }, 'require-baseline': { type: 'boolean' }, 'require-ac': { type: 'boolean' },
  'reference-build': { type: 'string' }, 'build-revision': { type: 'string' }, 'reference-revision': { type: 'string' },
  'reverse-order': { type: 'boolean' }, 'trace-onset': { type: 'boolean' }, 'full-instrumentation': { type: 'boolean' },
} }).values : null;
const preset = options && Object.hasOwn(budget.presets, options.preset) && budget.presets[options.preset];
if (options && !preset) throw new Error('Choose --preset ' + Object.keys(budget.presets).join(', '));
const root = path.resolve(__dirname, '..');
const build = options ? options.build ?? path.join(root, 'client', 'build') : args[0];
const output = options ? options.output ?? path.join(root, '.tmp', 'phase52', options.preset + '-' + Date.now()) : args[1];
const experiments = options ? [preset.scenario] : args.slice(2);
const scheduled = options && stability.variants[preset.scenario];
const sizes = options ? options.size ?? budget.sizes : (process.env.RUNTIME_SIZES || budget.sizes.join(',')).split(',');
const repetitions = Number(options ? options.runs ?? preset.runs : process.env.RUNTIME_RUNS || 2);
const duration = (options ? preset.seconds : Number(process.env.RUNTIME_SECONDS || 30)) * 1000;
const record = !options && process.env.RUNTIME_VIDEO === '1';
const trace = !options && process.env.RUNTIME_TRACE === '1';
const isolation = process.env.RUNTIME_ISOLATION?.split(',').filter(Boolean);
if (!build || !output || new Set(sizes).size !== sizes.length
  || !sizes.every((size) => options ? budget.sizes.includes(size) : /^[1-9]\d*x[1-9]\d*$/.test(size))
  || !Number.isInteger(repetitions) || repetitions < 1 || !(duration > 0 && Number.isFinite(duration))) {
  throw new Error('Provide valid benchmark inputs or use --preset desktop');
}
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.wasm': 'application/wasm' };

function readPower() {
  if (process.platform !== 'win32') return { source: null };
  const { stdout } = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "Add-Type -AssemblyName System.Windows.Forms; $s=[System.Windows.Forms.SystemInformation]::PowerStatus; $p=powercfg.exe /getactivescheme; $o=Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes' -ErrorAction SilentlyContinue; @{line=$s.PowerLineStatus.ToString(); charge=$s.BatteryChargeStatus.ToString(); percent=[Math]::Round(100*$s.BatteryLifePercent); scheme=[regex]::Match(($p -join ' '),'[a-f0-9-]{36}').Value; overlay=$o.ActiveOverlayAcPowerScheme; background=@(Get-Process chrome,msedge,node,python -ErrorAction SilentlyContinue | Group-Object ProcessName | ForEach-Object { @{name=$_.Name; count=$_.Count} })} | ConvertTo-Json -Compress -Depth 4"],
  { encoding: 'utf8', timeout: 5000, windowsHide: true });
  try {
    const info = JSON.parse(stdout);
    return { ...info, source: { Online: 'ac', Offline: 'battery' }[info.line] ?? null };
  } catch { return { source: null }; }
}

function requireComparablePower() {
  const power = readPower();
  if (options?.['require-ac'] && power.source !== 'ac') throw new Error('Connect AC power before collecting hardware results');
  return power;
}

function buildFingerprint(folder) {
  const digest = createHash('sha256');
  for (const name of ['index.html', 'asset-manifest.json']) {
    const file = path.resolve(folder, name);
    if (fs.existsSync(file)) digest.update(fs.readFileSync(file));
  }
  return digest.digest('hex');
}

function benchmarkProvenance() {
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  const revision = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', windowsHide: true }).stdout?.trim();
  return { revision, harnessSha256: digest(Buffer.concat([
    fs.readFileSync(__filename), fs.readFileSync(require.resolve('./performance-budget.cjs')),
    fs.readFileSync(require.resolve('./performance-budget.json')),
  ])), fixtureSha256: digest(Buffer.concat([
    fs.readFileSync(require.resolve('./stability-scenario.json')), Buffer.from(String(exercise)),
  ])), manifest: scheduled, activities: scheduledSequence(scheduled), command: ['node', 'scripts/profile-runtime.cjs', ...args],
  hardwareCounters: { sampled: ['host CPU utilization', 'host available memory'],
    unavailable: ['GPU utilization', 'GPU process utilization', 'CPU/GPU clocks, temperature, power and throttling',
      'presented/dropped compositor frames outside focused trace', 'JavaScript GC outside focused trace',
      'general event listener count', 'render targets outside active composer buffers'] } };
}

function serve(root) {
  return http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const route = /^\/(?:docs\/?|vr\/?|vv\/?)?$/.test(url.pathname) ? '/index.html' : url.pathname;
    const file = path.resolve(root, '.' + decodeURIComponent(route));
    const stat = file.startsWith(root + path.sep) && fs.statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Content-Length': stat.size, 'Cache-Control': 'public, max-age=3600' });
    fs.createReadStream(file).pipe(response);
  });
}

// Instrument the production build from the browser. The app owns the only
// rendering loop. No synchronous readbacks or waits are used for GPU timing.
function instrument() {
  const roots = new Set();
  const counters = { commits: 0, canvasCommits: 0, tasks: [], longFrames: [] };
  let id = 0;
  let canvasRoot;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    inject: () => ++id,
    onCommitFiberRoot(_, root) {
      roots.add(root);
      counters.commits++;
      if (root === canvasRoot) counters.canvasCommits++;
    },
    onCommitFiberUnmount() {},
  };
  window.runtimeState = () => {
    let state, composer;
    function visit(fiber, root) {
      if (!fiber) return;
      if (fiber.memoizedProps?.value?.composer?.inputBuffer) composer = fiber.memoizedProps.value.composer;
      const node = fiber.stateNode;
      if (node?.name === 'cell-monitoring') {
        state = node.__r3f?.root?.getState() || state;
        canvasRoot = root;
      }
      visit(fiber.child, root);
      visit(fiber.sibling, root);
    }
    for (const root of roots) visit(root.current, root);
    return { state, composer };
  };
  for (const [type, key] of [['longtask', 'tasks'], ['long-animation-frame', 'longFrames']]) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) counters[key].push({ start: entry.startTime, duration: entry.duration,
        blockingDuration: entry.blockingDuration, scripts: Array.from(entry.scripts || [],
          ({ duration, invoker, sourceFunctionName }) => ({ duration, invoker, sourceFunctionName })) });
    });
    observer.observe({ type, buffered: true });
  }
  counters.visibility = [];
  document.addEventListener('visibilitychange', () => counters.visibility.push([performance.now(), document.visibilityState]));
  window.runtimeCounters = counters;
}

async function measure({ duration, experiment, startup = false, scheduled = false, lightweight = false }) {
  const { state, composer } = window.runtimeState();
  const { gl, scene, camera, internal } = state;
  const context = gl.getContext();
  const timer = context.getExtension('EXT_disjoint_timer_query_webgl2');
  const debug = context.getExtension('WEBGL_debug_renderer_info');
  const counters = window.runtimeCounters;
  const dynamicComposerSampling = scheduled || experiment.startsWith('extended') || experiment.startsWith('quality-');
  const passes = composer?.passes || [];
  const originalRender = gl.render;
  const originalShadow = gl.shadowMap.render;
  const originalComposer = composer?.render;
  const originalAutoReset = gl.info.autoReset;
  const disabled = [];
  const passMethods = [];
  const restore = [];
  let start, commits;
  const samples = [];
  const timings = [];
  const timedGpu = [];
  const memory = [];
  const pending = [];
  let sampledComposer = composer, sampledDpr, sampledCamera, sampleAt = -Infinity, gpuAt = -Infinity;
  let lastStart, stats, query, sequence = 0, disjoint = 0;
  const inventory = {};
  function sceneSnapshot() {
    const materials = new Set(), monitorTextures = new Map();
    const layers = state.get().camera.layers;
    const workerGroup = scene.getObjectByName('engineering-workers');
    const counts = { activeLights: 0, pointLights: 0, areaLights: 0, spotLights: 0, shadowLights: 0,
      skinnedMeshes: 0, skinnedShadowCasters: 0, workerAccessoryShadowCasters: 0, instancedMeshes: 0, shadowCasters: 0 };
    scene.traverseVisible((object) => {
      if (!object.layers.test(layers)) return;
      if (object.isLight) {
        counts.activeLights++;
        if (object.isPointLight) counts.pointLights++;
        if (object.isRectAreaLight) counts.areaLights++;
        if (object.isSpotLight) counts.spotLights++;
        if (object.castShadow) counts.shadowLights++;
      }
      if (!object.isMesh) return;
      if (object.castShadow) counts.shadowCasters++;
      if (object.isSkinnedMesh) {
        counts.skinnedMeshes++;
        if (object.castShadow) {
          counts.skinnedShadowCasters++;
          if (!['Body', 'Tops', 'Bottoms'].includes(object.name)) {
            for (let parent = object.parent; parent; parent = parent.parent) {
              if (parent === workerGroup) counts.workerAccessoryShadowCasters++;
            }
          }
        }
      }
      if (object.isInstancedMesh) counts.instancedMeshes++;
      for (const material of [].concat(object.material)) {
        if (!material?.visible) continue;
        materials.add(material);
        if (object.parent?.name?.startsWith('factory-display-')) {
          for (const texture of [material.emissiveMap, material.map]) {
            if (texture?.isCanvasTexture) monitorTextures.set(texture, texture.version);
          }
        }
      }
    });
    return { ...counts, monitorTextures, monitorTextureCount: monitorTextures.size, materials: materials.size,
      physicalMaterials: [...materials].filter((material) => material.isMeshPhysicalMaterial).length,
      defaultClearcoatMaterials: [...materials].filter((material) => material.clearcoat > 0).length,
      monitorMipmappedTextures: [...monitorTextures.keys()].filter((texture) => texture.generateMipmaps).length };
  }
  let currentPass = 'other';
  const draw = gl.renderBufferDirect;
  const time = (key, callback) => {
    if (!stats) return callback();
    const previous = currentPass;
    const begin = performance.now(), calls = gl.info.render.calls, triangles = gl.info.render.triangles;
    currentPass = key;
    try { return callback(); }
    finally {
      currentPass = previous;
      const pass = stats.passes[key] ||= { cpuMs: 0, calls: 0, triangles: 0 };
      pass.cpuMs += performance.now() - begin;
      pass.calls += gl.info.render.calls - calls;
      pass.triangles += gl.info.render.triangles - triangles;
    }
  };
  gl.info.autoReset = false;
  gl.render = function (targetScene, targetCamera) {
    return targetScene === scene ? time(targetCamera === state.get().camera ? 'main+shadow' : 'secondary scene',
      () => originalRender.call(this, targetScene, targetCamera)) : originalRender.call(this, targetScene, targetCamera);
  };
  gl.shadowMap.render = function (...args) {
    return time('shadow', () => originalShadow.apply(this, args));
  };
  for (const [number, pass] of passes.entries()) {
    const render = pass.render;
    const label = pass.setQualityMode ? 'N8AO' :
      pass.effects?.map((effect) => effect.name).join(', ') || pass.name || pass.constructor.name;
    passMethods.push([pass, render]);
    pass.render = function (...args) { return time(number + ': ' + label, () => render.apply(this, args)); };
    if (experiment === 'no-ao' && /N8AO/i.test(label)) {
      disabled.push(label);
      restore.push(() => { pass.enabled = true; });
      pass.enabled = false;
    }
    if (experiment === 'no-bloom' && pass.effects) {
      for (const effect of pass.effects.filter((effect) => /bloom/i.test(effect.name))) {
        disabled.push(effect.name);
        const { update } = effect;
        const opacity = effect.blendMode.opacity.value;
        restore.push(() => { effect.update = update; effect.blendMode.opacity.value = opacity; });
        effect.update = () => {};
        effect.blendMode.opacity.value = 0;
      }
    }
  }
  if (experiment === 'no-shadows') {
    const { enabled } = gl.shadowMap;
    restore.push(() => { gl.shadowMap.enabled = enabled; });
    gl.shadowMap.enabled = false;
    disabled.push('shadow map');
  }
  if (experiment === 'cached-shadows') {
    const { autoUpdate } = gl.shadowMap;
    restore.push(() => { gl.shadowMap.autoUpdate = autoUpdate; });
    gl.shadowMap.autoUpdate = false;
    disabled.push('shadow map refresh');
  }
  if (experiment === 'dpr-1') {
    const { dpr } = state.viewport;
    restore.push(() => {
      state.setDpr(dpr);
      composer?.setSize(state.size.width, state.size.height);
    });
    state.setDpr(1);
    composer?.setSize(state.size.width, state.size.height);
    disabled.push('DPR above 1');
  }
  if (experiment === 'no-area-lights') {
    const lights = [];
    scene.traverseVisible((object) => { if (object.isRectAreaLight) lights.push(object); });
    lights.forEach((light) => { light.visible = false; });
    restore.push(() => lights.forEach((light) => { light.visible = true; }));
    disabled.push(lights.length + ' area lights');
  }
  if (experiment === 'no-point-lights') {
    const lights = [];
    scene.traverseVisible((object) => { if (object.isPointLight) lights.push(object); });
    lights.forEach((light) => { light.visible = false; });
    restore.push(() => lights.forEach((light) => { light.visible = true; }));
    disabled.push(lights.length + ' point lights');
  }
  if (experiment === 'no-extra-lights') {
    const lights = [];
    scene.traverseVisible((object) => {
      if (object.isRectAreaLight || object.isPointLight || object.isSpotLight) lights.push(object);
    });
    lights.forEach((light) => { light.visible = false; });
    restore.push(() => lights.forEach((light) => { light.visible = true; }));
    disabled.push(lights.length + ' extra lights (area+point+spot)');
  }
  if (experiment === 'no-workers') {
    const group = scene.getObjectByName('engineering-workers');
    if (group) {
      const prev = group.visible;
      group.visible = false;
      restore.push(() => { group.visible = prev; });
      disabled.push('engineering-workers');
    }
  }
  if (experiment === 'no-decoration') {
    const group = scene.getObjectByName('engineering-decoration');
    if (group) {
      const prev = group.visible;
      group.visible = false;
      restore.push(() => { group.visible = prev; });
      disabled.push('engineering-decoration');
    }
  }
  if (experiment === 'no-clearcoat') {
    const altered = [];
    scene.traverse((object) => {
      if (!object.isMesh) return;
      for (const mat of [].concat(object.material)) {
        if (mat?.isMeshPhysicalMaterial && mat.clearcoat > 0) {
          altered.push([mat, mat.clearcoat]);
          mat.clearcoat = 0;
          mat.needsUpdate = true;
        }
      }
    });
    restore.push(() => altered.forEach(([mat, cc]) => { mat.clearcoat = cc; mat.needsUpdate = true; }));
    disabled.push(altered.length + ' clearcoat materials');
  }
  if (experiment === 'no-contact-shadows') {
    const footprints = [];
    scene.traverseVisible((object) => {
      if (object.material?.isShaderMaterial && object.material.fragmentShader.includes('length(footprint)')) {
        footprints.push(object);
      }
    });
    footprints.forEach((object) => { object.visible = false; });
    restore.push(() => footprints.forEach((object) => { object.visible = true; }));
    disabled.push(footprints.length + ' contact-shadow footprints');
  }
  if (experiment === 'no-post' && composer) {
    composer.render = () => gl.render(scene, camera);
    disabled.push('composer');
  }
  const subscribers = internal.subscribers;
  const animations = experiment.startsWith('no-frame-') ? experiment.slice(9).split('+').map(Number) : [];
  const animationSources = lightweight ? [] : subscribers.map(({ ref, priority }, index) =>
    ({ index, priority, source: String(ref.current).slice(0, 260) }));
  for (const animation of animations) {
    if (!subscribers[animation]) throw new Error('No frame subscriber at index ' + animation);
    const { ref } = subscribers[animation];
    const original = ref.current;
    restore.push(() => { ref.current = original; });
    ref.current = () => {};
    disabled.push('animation subscription ' + animation);
  }
  if (!lightweight) gl.renderBufferDirect = function (...args) {
    if (sequence === 5) {
      const [, , geometry, material, object] = args;
      let category = '';
      for (let parent = object; parent && parent !== scene; parent = parent.parent) {
        if (/^(cell-|engineering-|factory-shell|factory-yard)/.test(parent.name)) category = parent.name;
      }
      const key = [currentPass, category, object.name || object.type, material.name || material.type].join(' | ');
      const entry = inventory[key] ||= { calls: 0, geometryTriangles: 0 };
      entry.calls++;
      entry.geometryTriangles += (geometry.index?.count || geometry.attributes.position?.count || 0) * (object.count ?? 1) / 3;
    }
    return draw.apply(this, args);
  };

  function discardQueries() {
    while (pending.length) context.deleteQuery(pending.shift().query);
  }
  function pollGpu() {
    if (!timer) return;
    if (context.getParameter(timer.GPU_DISJOINT_EXT)) {
      disjoint++;
      discardQueries();
      return false;
    }
    while (pending.length && context.getQueryParameter(pending[0].query, context.QUERY_RESULT_AVAILABLE)) {
      const { query: available, at } = pending.shift();
      const ms = context.getQueryParameter(available, context.QUERY_RESULT) / 1e6;
      timings.push(ms);
      if (scheduled) timedGpu.push({ at, ms });
      context.deleteQuery(available);
    }
    return true;
  }
  function begin(_, delta) {
    const now = performance.now();
    sequence++;
    gl.info.reset();
    if (lightweight ? now - gpuAt >= 500 : sequence % 20 === 1) {
      gpuAt = now;
      if (pollGpu() && pending.length < 3 && !context.getQuery(timer.TIME_ELAPSED_EXT, context.CURRENT_QUERY)) {
        query = context.createQuery();
        if (query) context.beginQuery(timer.TIME_ELAPSED_EXT, query);
      }
    }
    if (scheduled ? now - sampleAt >= 1000 : sequence % 60 === 1) {
      sampleAt = now;
      const dpr = gl.getPixelRatio();
      const activeCamera = state.get().camera;
      if (dynamicComposerSampling && (dpr !== sampledDpr || activeCamera !== sampledCamera)) {
        sampledComposer = window.runtimeState().composer;
        sampledDpr = dpr;
        sampledCamera = activeCamera;
      }
      memory.push({ at: now - start, ...gl.info.memory, dpr,
        programs: gl.info.programs?.length, jsHeap: performance.memory?.usedJSHeapSize,
        drawingBuffer: [context.drawingBufferWidth, context.drawingBufferHeight],
        composerBuffer: sampledComposer ? [sampledComposer.inputBuffer.width, sampledComposer.inputBuffer.height] : null,
        ...(scheduled && { quality: localStorage.getItem('matisse-render-quality'), camera: activeCamera.type,
          cameraPosition: activeCamera.position.toArray(), frameSubscribers: internal.subscribers.length - 1,
          canvasCommits: counters.canvasCommits - commits[1], commits: counters.commits - commits[0],
          fixtureSseEvents: window.runtimeSseEvents ?? 0,
          postPasses: sampledComposer?.passes.filter((pass) => pass.enabled).length ?? 0 }) });
    }
    stats = { at: now - start, ms: lastStart == null ? null : now - lastStart, animationDeltaMs: delta * 1000, passes: {} };
    lastStart = now;
    queueMicrotask(() => {
      if (query) {
        context.endQuery(timer.TIME_ELAPSED_EXT);
        pending.push({ query, at: now - start });
        query = null;
      }
      stats.cpuMs = performance.now() - now;
      stats.calls = gl.info.render.calls;
      stats.triangles = gl.info.render.triangles;
      samples.push(stats);
      stats = null;
    });
  }
  // In Fiber 8, nonpositive priorities leave normal render ownership intact.
  if (disabled.length) await new Promise((resolve) => setTimeout(resolve, 1200));
  const before = sceneSnapshot();
  start = performance.now();
  commits = [counters.commits, counters.canvasCommits, window.runtimeSseEvents ?? 0];
  const stop = internal.subscribe({ current: begin }, -1000, { getState: state.get });
  if (scheduled) window.runtimeSampleStart = start;
  await new Promise((resolve) => setTimeout(resolve, duration));
  const end = performance.now();
  stop();
  pollGpu();
  discardQueries();
  gl.info.autoReset = originalAutoReset;
  gl.renderBufferDirect = draw;
  gl.render = originalRender;
  gl.shadowMap.render = originalShadow;
  if (composer) composer.render = originalComposer;
  for (const [pass, render] of passMethods) pass.render = render;
  const finalComposer = dynamicComposerSampling ? window.runtimeState().composer : composer;
  const { monitorTextures, ...complexity } = sceneSnapshot();
  for (const key of Object.keys(complexity)) complexity[key] = Math.max(complexity[key], before[key]);
  complexity.monitorUploadsPerSecond = Math.max(0, ...[...monitorTextures]
    .filter(([texture]) => before.monitorTextures.has(texture))
    .map(([texture, version]) => (version - before.monitorTextures.get(texture) - 1) * 1000 / (end - start)));
  const geometryInventory = [];
  if (!lightweight) scene.traverse((object) => {
    const geometry = object.geometry;
    if (!geometry || !object.isMesh) return;
    geometryInventory.push({ id: object.id, geometry: geometry.id, name: object.name, parent: object.parent?.name,
      indices: geometry.index?.count || 0, vertices: geometry.attributes.position?.count || 0,
      instances: object.isInstancedMesh ? object.count : 1, skinned: Boolean(object.isSkinnedMesh),
      shadow: object.castShadow, frustumCulled: object.frustumCulled, visible: object.visible,
      materials: [].concat(object.material).map((material) => material?.name || material?.type) });
  });
  const report = {
    experiment, startup, disabled, frames: samples, gpuMs: timings, timedGpu, disjoint, memory, complexity, inventory, geometryInventory, animationSources,
    dynamicComposerSampling,
    sampleWindowMs: [start, end], visibility: counters.visibility.filter(([time]) => time >= start),
    tasks: counters.tasks.filter((entry) => entry.start >= (startup ? 0 : start)),
    longFrames: counters.longFrames.filter((entry) => entry.start >= (startup ? 0 : start)),
    react: { commits: counters.commits - commits[0], canvasCommits: counters.canvasCommits - commits[1],
      fixtureSseEvents: (window.runtimeSseEvents ?? 0) - commits[2] },
    marks: performance.getEntriesByType('mark').map(({ name, startTime }) => ({ name, startTime })),
    browser: { visible: !document.hidden, viewport: [innerWidth, innerHeight], screen: [screen.width, screen.height],
      nativeDpr: devicePixelRatio, canvas: [gl.domElement.width, gl.domElement.height],
      canvasCss: [gl.domElement.clientWidth, gl.domElement.clientHeight], drawingBuffer: [context.drawingBufferWidth, context.drawingBufferHeight],
      dpr: gl.getPixelRatio(), composerBuffer: finalComposer ? [finalComposer.inputBuffer.width, finalComposer.inputBuffer.height] : null,
      quality: localStorage.getItem('matisse-render-quality'), frameloop: state.get().frameloop,
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'normal',
      route: location.pathname + location.search,
      composerSamples: finalComposer?.multisampling, defaultBufferAA: context.getContextAttributes()?.antialias, timer: Boolean(timer),
      renderer: context.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER) },
  };
  for (const undo of restore.reverse()) undo();
  return report;
}

function mockTelemetry() {
  const EventSource = window.EventSource;
  window.runtimeSseEvents = 0;
  window.EventSource = class extends EventTarget {
    constructor(url, options) {
      super();
      if (!url.includes('/telemetry/joint-states/stream')) return new EventSource(url, options);
      this.timer = setInterval(() => {
        const phase = ++window.runtimeSseEvents * 0.12;
        const data = JSON.stringify({ timestamp: Date.now(), ur10e: [Math.sin(phase) * 25, -90, 0, -90, 0, 0],
          kawasaki: [0, 20, -30, 0, 45, 0], ur10eRail: 1.15 + Math.sin(phase) * 0.15 });
        this.dispatchEvent(new MessageEvent('joint_states', { data }));
      }, 250);
    }
    close() { clearInterval(this.timer); }
  };
}

const round = (number) => Number(number.toFixed(2));
function distribution(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const at = (fraction) => ordered[Math.ceil(fraction * ordered.length) - 1];
  return { count: ordered.length, average: round(values.reduce((a, b) => a + b, 0) / values.length),
    p50: round(at(.5)), p95: round(at(.95)), p99: round(at(.99)), max: round(ordered.at(-1)) };
}

function summarize(report) {
  const frames = report.frames.slice(1);
  const intervals = frames.map((frame) => frame.ms);
  const ms = distribution(intervals);
  if (!ms) return null;
  const worst = [...intervals].sort((a, b) => b - a).slice(0, Math.ceil(intervals.length / 100));
  const keys = [...new Set(frames.flatMap(({ passes }) => Object.keys(passes)))];
  const elapsedMs = report.sampleWindowMs?.[1] - report.sampleWindowMs?.[0];
  return { ms, averageFps: report.scheduled ? round(report.frames.length * 1000 / elapsedMs) : round(1000 / ms.average),
    ...(report.scheduled && { measuredCallbacks: report.frames.length, elapsedMs: round(elapsedMs) }),
    medianFps: round(1000 / ms.p50),
    onePercentLowFps: round(1000 * worst.length / worst.reduce((a, b) => a + b, 0)),
    over: Object.fromEntries([33.3, 50, 100].map((value) => [value, intervals.filter((ms) => ms > value).length])),
    cpuSubmissionMs: distribution(frames.map(({ cpuMs }) => cpuMs)), gpuMs: distribution(report.gpuMs),
    calls: distribution(frames.map(({ calls }) => calls)), triangles: distribution(frames.map(({ triangles }) => triangles)),
    animationDeltaMs: distribution(frames.map(({ animationDeltaMs }) => animationDeltaMs)),
    passes: Object.fromEntries(keys.map((key) => [key, Object.fromEntries(['cpuMs', 'calls', 'triangles'].map((field) =>
      [field, distribution(frames.map(({ passes }) => passes[key]?.[field] || 0))]))])),
  };
}

async function stopTrace(cdp, file) {
  const completed = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  const { stream } = await completed;
  const chunks = [];
  let eof;
  do {
    const part = await cdp.send('IO.read', { handle: stream });
    chunks.push(Buffer.from(part.data, part.base64Encoded ? 'base64' : 'utf8'));
    eof = part.eof;
  } while (!eof);
  await cdp.send('IO.close', { handle: stream });
  fs.writeFileSync(file, gzipSync(Buffer.concat(chunks)));
}

async function scenario(browser, origin, folder, size, nativeDpr, experiment, run) {
  const [width, height] = size.split('x').map(Number);
  const quality = ['performance', 'high', 'ultra', 'vr'].includes(experiment) ? experiment : null;
  const filename = path.join(folder, [size, experiment, run, ...(record ? ['recorded'] : [])].join('-'));
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: nativeDpr,
    ...(record ? { recordVideo: { dir: folder, size: { width, height } } } : {}) });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors = new Set();
    page.on('pageerror', (error) => errors.add(error.stack || error.message));
    page.on('console', (message) => {
      if (/VALIDATE_STATUS false|shader error|framebuffer is incomplete|context lost/i.test(message.text())) errors.add(message.text());
    });
    await page.addInitScript(instrument);
    if (scheduled) await page.route((url) => url.origin !== origin, (route) => route.abort());
    if (experiment === 'telemetry') await page.addInitScript(mockTelemetry);
    if (quality) await page.addInitScript((quality) => localStorage.setItem('matisse-render-quality', quality), quality);
    const cdp = await context.newCDPSession(page);
    const tracing = options?.['trace-onset'] === true || (trace && run === 1 && ['default', 'startup', 'walking'].includes(experiment));
    const startTrace = () => cdp.send('Tracing.start', { transferMode: 'ReturnAsStream',
      categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame,disabled-by-default-v8.gc,v8,blink.user_timing,cc,viz,gpu,benchmark' });
    if (tracing && !scheduled) await startTrace();
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    const startup = experiment === 'startup';
    await page.waitForFunction((startup) => window.runtimeState?.().state &&
      (startup || performance.getEntriesByName('matisse:full-factory').length), startup, { polling: 250, timeout: 120000 });
    if (!startup) await page.waitForTimeout(scheduled ? stability.startupQuietMs : 1800);
    if (options && !quality) {
      const defaults = await page.evaluate(() => ({
        quality: localStorage.getItem('matisse-render-quality'),
        frameloop: window.runtimeState().state.frameloop,
        animation: matchMedia('(prefers-reduced-motion: reduce)').matches,
        query: location.search,
        testXrStore: Boolean(window.__xrStore),
      }));
      if (defaults.quality !== 'balanced' || defaults.frameloop !== 'always' || defaults.animation || defaults.query || defaults.testXrStore) {
        throw new Error('Unexpected production startup settings: ' + JSON.stringify(defaults));
      }
    }
    console.log('Factory ready for ' + path.basename(filename));
    if (tracing && scheduled) await startTrace();
    const activeExperiments = experiment === 'isolation' ? isolation : [experiment];
    let report;
    for (const runExperiment of activeExperiments) {
      const resultFile = experiment === 'isolation' ? filename + '-' + runExperiment : filename;
      const switchingQuality = runExperiment.startsWith('quality-');
      const transition = switchingQuality && page.waitForTimeout(2000)
        .then(() => exercise(page, runExperiment)).then(() => null, (error) => String(error));
      const scheduledActions = scheduled && runScheduled(page, scheduled).then((value) => ({ value }), (error) => ({ error }));
      const action = switchingQuality || scheduled ? null : await exercise(page, runExperiment);
      const sampleTime = scheduled?.durationMs ?? (runExperiment.startsWith('extended') ? 600000 : duration);
      const lightweight = Boolean(scheduled && !options['full-instrumentation']);
      const hardware = [];
      const hostCpu = () => os.cpus().reduce(([idle, total], { times }) =>
        [idle + times.idle, total + Object.values(times).reduce((sum, ms) => sum + ms, 0)], [0, 0]);
      let previous = scheduled && hostCpu();
      const hostStart = Date.now();
      if (scheduled) hardware.push({ at: 0, cpuPercent: null, freeBytes: os.freemem() });
      const hardwareTimer = scheduled && setInterval(() => {
        const current = hostCpu();
        const time = current[1] - previous[1];
        hardware.push({ at: Date.now() - hostStart, cpuPercent: time ? round(100 - (current[0] - previous[0]) * 100 / time) : null,
          freeBytes: os.freemem() });
        previous = current;
      }, 1000);
      try {
        report = await page.evaluate(measure, { duration: sampleTime, experiment: runExperiment, startup, scheduled: Boolean(scheduled), lightweight });
      } finally { clearInterval(hardwareTimer); }
      if (scheduled) Object.assign(report, { scheduled: true, lightweight, hardware });
      report.requestedDurationMs = sampleTime;
      report.executedAt = new Date().toISOString();
      report.traced = tracing;
      report.browser.rendererClass = rendererClass(report.browser.renderer);
      if (switchingQuality) report.workflowError = await transition;
      let activities;
      try {
        if (scheduledActions) {
          const { value, error } = await scheduledActions;
          if (error) throw error;
          activities = value;
        } else activities = await action?.();
      }
      catch (error) { report.workflowError = String(error); }
      report.summary = summarize(report);
      if (Array.isArray(activities)) {
        const origin = report.sampleWindowMs[0];
        report.activities = activities.map((activity) => {
          const frames = report.frames.filter(({ at }) => at + origin >= activity.start && at + origin <= activity.end);
          return { ...activity, summary: summarize({ ...report, frames, sampleWindowMs: [activity.start, activity.end],
            gpuMs: (report.timedGpu ?? []).filter(({ at }) => at + origin >= activity.start && at + origin <= activity.end).map(({ ms }) => ms) }) };
        });
      }
      report.errors = [...errors];
      fs.writeFileSync(resultFile + '.json.gz', gzipSync(JSON.stringify(report)));
      const failures = [...report.errors];
      if (!report.summary?.calls?.max) failures.push('No complete render-loop samples');
      if (report.workflowError) failures.push(report.workflowError);
      for (const activity of report.activities ?? []) {
        if (!activity.passed) failures.push(activity.name + ': ' + activity.error);
        else if (activity.start < report.sampleWindowMs[0] || activity.end > report.sampleWindowMs[1]) {
          failures.push(activity.name + ' extended outside the sample window');
        }
      }
      if (runExperiment.startsWith('extended') && report.activities?.length !== extendedSequence(runExperiment).length) {
        failures.push('The 600-second sample did not cover all extended activities');
      }
      if (scheduled && report.activities?.length !== scheduledSequence(scheduled).length) failures.push('Incomplete shared workflow sequence');
      if (scheduled?.fixedBalanced && report.memory.some(({ quality }) => quality !== 'balanced')) failures.push('Fixed Balanced changed');
      if (!report.browser.visible || report.visibility.some(([, status]) => status !== 'visible')) failures.push('Tab lost visibility');
      if (options?.software && report.browser.rendererClass !== 'software') failures.push('SwiftShader rendering was not active');
      if (scheduled && !options?.software && report.browser.rendererClass !== 'hardware') failures.push('Hardware WebGL rendering was not active');
      if (report.browser.canvasCss.some((dimension, axis) => dimension !== report.browser.viewport[axis])) {
        failures.push('Canvas CSS size does not match the browser viewport');
      }
      if (failures.length) {
        if (tracing) await stopTrace(cdp, filename + '.trace.json.gz');
        throw new Error(failures.join('\n'));
      }
      console.log(JSON.stringify({ size, experiment: runExperiment, run, recorded: record, ...report.browser,
        ...report.summary, passes: undefined, tasks: report.tasks.length, longFrames: report.longFrames.length,
        marks: report.marks, react: report.react }));
      if (activeExperiments.length > 1) await page.waitForTimeout(1000);
    }
    if (tracing) await stopTrace(cdp, filename + '.trace.json.gz');
    if (record) {
      const video = page.video();
      await page.close();
      await video.saveAs(filename + '.webm');
      await video.delete();
    }
    return report;
  } finally {
    await context.close();
  }
}

const extendedActivities = ['walking', 'controls', 'monitoring', 'inspection', 'assets', 'engineering', 'history', 'copilot',
  'tour', 'quality-high', 'quality-ultra', 'quality-balanced'];
const extendedSequence = (experiment) => experiment === 'extended-vv' ? [...extendedActivities, 'vv-workflows'] : extendedActivities;
const scheduledSequence = ({ extraActivity, activityCount }) => extraActivity
  ? [...stability.activities, extraActivity] : stability.activities.slice(0, activityCount ?? stability.activities.length);

async function runScheduled(page, definition) {
  await page.waitForFunction(() => Number.isFinite(window.runtimeSampleStart));
  const origin = await page.evaluate(() => window.runtimeSampleStart);
  const clock = () => page.evaluate(() => performance.now());
  const until = async (time) => {
    const remaining = time - await clock();
    if (remaining > 0) await delay(remaining);
  };
  const activities = [];
  for (const [index, name] of scheduledSequence(definition).entries()) {
    const slot = origin + definition.firstSlotMs + index * definition.slotMs;
    await until(slot);
    const setupStart = await clock();
    const activity = { name, plannedStart: slot + definition.setupMs, plannedEnd: slot + definition.endMs, setupStart };
    const heldBalanced = definition.fixedBalanced && name.startsWith('quality-');
    let cleanup;
    try {
      await page.evaluate((name) => performance.mark('stability:setup:' + name), name);
      if (!heldBalanced) cleanup = await exercise(page, name);
      activity.setupEnd = await clock();
      if (activity.setupEnd > activity.plannedStart) throw new Error('Workflow setup exceeded its scheduled slot');
      await until(activity.plannedStart);
      activity.start = activity.plannedStart;
      await until(activity.plannedEnd);
      activity.end = activity.plannedEnd;
      activity.passed = true;
      activity.heldBalanced = Boolean(heldBalanced);
    } catch (error) {
      activity.passed = false;
      activity.error = String(error);
    } finally {
      try { await cleanup?.(); } catch (error) { activity.passed = false; activity.error = String(error); }
      activity.cleanupEnd = await clock();
      await page.evaluate((name) => performance.mark('stability:cleanup:' + name), name);
    }
    activities.push(activity);
    console.log(JSON.stringify(activity));
  }
  return activities;
}

async function exercise(page, experiment) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  if (experiment.startsWith('extended')) {
    let complete = false;
    const activities = [];
    const script = (async () => {
      await page.waitForTimeout(35000);
      for (const name of extendedSequence(experiment)) {
        if (complete) break;
        console.log('Running extended activity ' + name);
        let cleanup;
        const activity = { name };
        try {
          cleanup = await exercise(page, name);
          activity.start = await page.evaluate(() => performance.now());
          await page.waitForTimeout(32000);
          activity.end = await page.evaluate(() => performance.now());
          await cleanup?.();
          activity.passed = true;
        } catch (error) {
          activity.passed = false;
          activity.error = String(error);
        }
        activities.push(activity);
        console.log(JSON.stringify(activity));
      }
    })();
    return async () => { complete = true; await script; return activities; };
  }
  if (experiment === 'walking') {
    const view = page.locator('.twin-render-surface canvas');
    const rect = await view.boundingBox();
    await page.mouse.move(rect.x + rect.width * .6, rect.y + rect.height * .5);
    await page.mouse.down();
    await page.keyboard.down('w');
    let direction = 1;
    let moving = true;
    const turn = (async () => {
      while (moving) {
        await page.mouse.move(rect.x + rect.width * (direction > 0 ? .68 : .58), rect.y + rect.height * .5, { steps: 12 });
        direction *= -1;
        await page.waitForTimeout(40);
      }
    })();
    return async () => { moving = false; await turn; await page.keyboard.up('w'); await page.mouse.up(); };
  }
  if (experiment === 'controls' || experiment === 'assets') {
    await page.locator('.twin-panel-toggle').click();
    if (experiment === 'assets') {
      await button('Assets').click();
      await page.getByRole('region', { name: 'Asset explorer', exact: true }).waitFor();
      if (await page.locator('.asset-row').count() !== 24) throw new Error('Asset Explorer did not show all 24 assets');
    }
    return async () => {
      if (experiment === 'controls') {
        const feed = page.locator('.telemetry-plot-row canvas');
        await feed.waitFor();
        const drawn = await feed.evaluate((canvas) => canvas.getContext('2d')
          .getImageData(0, 0, canvas.width, canvas.height).data.some((channel) => channel > 0));
        if (!drawn) throw new Error('The registered robot feed canvas remained blank');
      }
      await page.locator('.twin-panel-toggle').click();
    };
  }
  if (experiment === 'monitoring' || experiment === 'inspection') {
    await button('Factory map').click();
    const map = page.locator('.spatial-map');
    await map.locator('.map-cell').first().waitFor();
    if (await map.locator('.map-cell').count() !== 6) throw new Error('The minimap did not show all six workcells');
    await map.getByRole('button', { name: experiment === 'monitoring' ? 'Live monitoring' : 'Bus inspection', exact: true }).last().click();
    await map.getByRole('button', { name: 'Focus camera', exact: true }).click();
    await map.getByRole('button', { name: 'Close map', exact: true }).click();
    await page.waitForTimeout(1500);
  }
  if (experiment === 'engineering') {
    await button('Camera controls').click();
    await button('Orthographic top').click();
    await page.waitForFunction(() => {
      const camera = window.runtimeState().state.camera;
      return camera.isOrthographicCamera && camera.position.y > 25;
    });
    await button('Engineering view').click();
    const panel = page.locator('.spatial-engineering');
    await panel.getByRole('button', { name: 'Measure', exact: true }).click();
    const points = await page.evaluate(() => {
      const { state } = window.runtimeState();
      const canvas = state.gl.domElement;
      const rect = canvas.getBoundingClientRect();
      const floor = state.scene.getObjectByName('hall-floor');
      const ray = new state.raycaster.constructor();
      const pointer = state.pointer.clone();
      const positions = [];
      for (const u of [.5, .57, .65, .7, .78]) {
        for (const v of [.48, .53, .6, .65]) {
          const x = rect.x + rect.width * u;
          const y = rect.y + rect.height * v;
          if (document.elementFromPoint(x, y) !== canvas) continue;
          ray.setFromCamera(pointer.set(2 * u - 1, 1 - 2 * v), state.camera);
          if (ray.intersectObject(floor).length) positions.push([x, y]);
        }
      }
      return positions;
    });
    if (points.length < 2) throw new Error('Could not find two unobstructed floor points for measurement');
    const result = panel.getByLabel('Measurement result');
    const pointAccepted = panel.getByText('Select point B.', { exact: true }).or(result);
    for (const point of [points[0], points.at(-1), ...points.slice(1, -1)]) {
      const awaitingSecond = await panel.getByText('Select point B.', { exact: true }).isVisible();
      await page.mouse.click(...point);
      await (awaitingSecond ? result : pointAccepted).waitFor({ timeout: 800 }).catch(() => {});
      if (await result.isVisible()) break;
    }
    await result.waitFor();
    await panel.getByRole('button', { name: 'Wireframe', exact: true }).click();
    await panel.getByRole('button', { name: 'X-Ray', exact: true }).click();
    await panel.getByRole('checkbox', { name: 'Enable section plane' }).check();
    await page.waitForFunction(() => window.runtimeState().state.gl.localClippingEnabled);
    return () => button('Close engineering').click();
  }
  if (experiment === 'history') {
    await button('History').click();
    await button('Synthetic demo').click();
    await button('Analytics').click();
    await page.getByRole('img', { name: 'J1', exact: true }).waitFor();
    return () => button('Return to live').click();
  }
  if (experiment === 'copilot') {
    const alreadyLoaded = await page.evaluate(() => performance.getEntriesByType('resource').some(({ name }) => name.includes('docs-index.json')));
    if (alreadyLoaded) throw new Error('The Copilot index was loaded while the panel was closed');
    // The normal factory can fill Chromium's Resource Timing buffer before the assistant opens.
    const [index] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === '/assets/copilot/docs-index.json'),
      button('Digital Twin Assistant').click(),
    ]);
    if (!index.ok()) throw new Error('The Copilot index returned HTTP ' + index.status());
    const panel = page.locator('#asrlab-guide-panel');
    await panel.locator('#guide-question').fill('Why is historical production data unavailable?');
    await panel.locator('.guide-form button[type=submit]').click();
    await panel.locator('.copilot-evidence-card').getByText('UNAVAILABLE', { exact: true }).waitFor();
    return () => panel.getByRole('button', { name: 'Close assistant', exact: true }).click();
  }
  if (experiment === 'vv-copilot') {
    await button('Digital Twin Assistant').click();
    const panel = page.locator('#asrlab-guide-panel');
    const query = async () => {
      await panel.locator('#guide-question').fill('Has physical TCP calibration been completed?');
      await panel.locator('.guide-form button[type=submit]').click();
      await panel.locator('.copilot-evidence-card').last().getByText(/Physical TCP calibration is blocked/).first().waitFor();
    };
    await query();
    return repeatedAction(page, query, () => panel.getByRole('button', { name: 'Close assistant', exact: true }).click());
  }
  if (experiment.startsWith('vv-')) {
    await page.getByRole('link', { name: 'V&V Center', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Verification & Validation' });
    const section = (name) => dialog.getByRole('button', { name, exact: true });
    await dialog.waitFor();
    const close = async () => {
      await section('Close V&V').click();
      await dialog.waitFor({ state: 'hidden' });
    };
    if (experiment === 'vv-overview') return close;
    const actions = {
      requirements: async () => {
        await section('Requirements').click();
        const search = dialog.getByRole('searchbox', { name: 'Search requirements' });
        await search.fill('');
        await search.fill('TCP');
        await dialog.locator('#REQ-TCP').waitFor();
      },
      traceability: async () => {
        await section('Traceability').click();
        const status = dialog.getByLabel('Verification or validation status');
        await status.selectOption('');
        await status.selectOption('BLOCKED');
        await dialog.getByText('REQ-TCP', { exact: true }).waitFor();
      },
      evidence: async () => {
        await section('Evidence').click();
        const search = dialog.getByRole('searchbox', { name: 'Search evidence' });
        await search.fill('');
        await search.fill('EV-BASE-GPU');
        const detail = dialog.locator('#EV-BASE-GPU');
        if (!await detail.getAttribute('open') && !await detail.evaluate((node) => node.open)) await detail.locator('summary').click();
        await detail.getByText('SHA-256', { exact: true }).waitFor();
      },
      reports: async () => {
        await section('Reports').click();
        const type = dialog.getByLabel('Report type');
        const next = await type.inputValue() === 'traceability' ? 'verification' : 'traceability';
        await type.selectOption(next);
        await section('Generate report').click();
        await dialog.getByRole('button', { name: 'Markdown', exact: true }).waitFor();
      },
    };
    const action = experiment === 'vv-workflows' ? async () => {
      for (const action of Object.values(actions)) await action();
    } : actions[experiment.slice(3)];
    await action();
    return repeatedAction(page, action, close);
  }
  if (experiment === 'tour') {
    await button('Guided tour').click();
    await page.locator('.guide-tour').waitFor();
    return () => button('Close tour').click();
  }
  if (experiment.startsWith('quality-')) {
    await button('Camera controls').click();
    await button('Quality and diagnostics').click();
    await page.getByLabel('Quality preset').selectOption(experiment.slice(8));
    await button('Close diagnostics').click({ timeout: 120000 });
    await page.waitForTimeout(1800);
  }
}

function repeatedAction(page, action, close) {
  let active = true;
  const visit = (async () => {
    while (active) {
      await page.waitForTimeout(2500);
      if (active) await action();
    }
  })().then(() => null, (error) => error);
  return async () => {
    active = false;
    const error = await visit;
    if (error) throw error;
    await close();
  };
}

async function main() {
  const { chromium } = require(process.env.PLATFORM_PLAYWRIGHT || '../client/node_modules/playwright');
  const folder = path.resolve(output);
  const referenceBuild = options?.['reference-build'];
  if (options?.['trace-onset'] && preset.scenario !== 'common-onset') throw new Error('Use tracing only with the focused onset preset');
  if (scheduled && (!options['build-revision'] || (referenceBuild && !options['reference-revision']))) {
    throw new Error('Identify each scheduled production build revision');
  }
  if (referenceBuild && (options.baseline || options.software || preset.compare === false || preset.compareAgainst)) {
    throw new Error('Interleave a reference build using a shared comparison scenario and hardware rendering');
  }
  if (options && fs.existsSync(folder)) throw new Error('Use a fresh benchmark output directory: ' + folder);
  if (!fs.existsSync(path.resolve(build, 'index.html'))) throw new Error('Production build missing: ' + build);
  if (referenceBuild && !fs.existsSync(path.resolve(referenceBuild, 'index.html'))) throw new Error('Reference production build missing');
  const initialPower = requireComparablePower();
  fs.mkdirSync(folder, { recursive: true });
  const referenceFolder = referenceBuild && path.join(folder, 'reference');
  if (referenceFolder) fs.mkdirSync(referenceFolder);
  const server = serve(path.resolve(build));
  const referenceServer = referenceBuild && serve(path.resolve(referenceBuild));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  if (referenceServer) await new Promise((resolve) => referenceServer.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: false, channel: 'chrome',
      ...(process.env.PLATFORM_BROWSER ? { executablePath: process.env.PLATFORM_BROWSER } : {}),
      args: ['--start-maximized', ...(options?.software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])] });
    const cdp = await browser.newBrowserCDPSession();
    const { gpu } = await cdp.send('SystemInfo.getInfo');
    const page = await browser.newPage({ viewport: null });
    const display = await page.evaluate(async () => {
      const intervals = [];
      let previous;
      while (intervals.length < 40) {
        await new Promise((resolve) => requestAnimationFrame((time) => {
          if (previous !== undefined) intervals.push(time - previous);
          previous = time;
          resolve();
        }));
      }
      intervals.sort((a, b) => a - b);
      return { nativeDpr: devicePixelRatio, screen: [screen.width, screen.height],
        refreshHzEstimate: Math.round(1000 / intervals[20]) };
    });
    await page.close();
    const cpus = os.cpus();
    const machine = { platform: os.platform(), release: os.release(), cpu: cpus[0]?.model, logicalCpus: cpus.length };
    const metadata = { chrome: browser.version(), gpu, display, machine, powerSource: initialPower.source,
      requirePower: options?.['require-ac'] === true,
      power: initialPower, buildSha256: buildFingerprint(build), durationMs: duration, record,
      ...(scheduled && { buildRevision: options['build-revision'], benchmark: benchmarkProvenance() }) };
    const referenceMetadata = referenceBuild && { ...metadata, buildSha256: buildFingerprint(referenceBuild),
      ...(scheduled && { buildRevision: options['reference-revision'] }) };
    fs.writeFileSync(path.join(folder, record ? 'browser-recorded.json' : 'browser.json'), JSON.stringify(metadata, null, 2));
    if (referenceFolder) fs.writeFileSync(path.join(referenceFolder, 'browser.json'), JSON.stringify(referenceMetadata, null, 2));
    console.log(JSON.stringify({ chrome: metadata.chrome, display, power: initialPower, gpu: gpu.auxAttributes?.glRenderer, webgl: gpu.featureStatus.webgl }));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const referenceOrigin = referenceServer && 'http://127.0.0.1:' + referenceServer.address().port;
    const failures = [];
    const comparisons = {};
    const schedule = [];
    for (const experiment of experiments.length ? experiments : ['default']) {
      for (const size of sizes) {
        const reports = [];
        const referenceReports = [];
        for (let run = 1; run <= repetitions; run++) {
          const referenceFirst = Boolean(run % 2) !== Boolean(options?.['reverse-order']);
          const roles = referenceBuild ? (referenceFirst ? ['reference', 'candidate'] : ['candidate', 'reference']) : ['candidate'];
          for (const role of roles) {
            if (scheduled) await delay(stability.cooldownSeconds * 1000);
            const power = options?.['require-ac'] ? requireComparablePower() : initialPower;
            if (options?.['require-ac'] && (power.scheme !== initialPower.scheme || power.overlay !== initialPower.overlay)) {
              throw new Error('Windows power mode changed during the benchmark');
            }
            schedule.push({ role, size, run, power, startedAt: new Date().toISOString() });
            if (scheduled) fs.writeFileSync(path.join(folder, 'schedule.json'), JSON.stringify(schedule, null, 2));
            const reference = role === 'reference';
            try {
              const report = await scenario(browser, reference ? referenceOrigin : origin, reference ? referenceFolder : folder,
                size, display.nativeDpr, experiment, run);
              if (reference) referenceReports.push({ report, metadata: referenceMetadata, source: `reference/${size}-${experiment}-${run}.json.gz` });
              else reports.push(report);
            } catch (error) {
              const failure = { role, size, experiment, run, error: String(error) };
              console.error(JSON.stringify(failure));
              failures.push(failure);
            }
          }
        }
        if (options) {
          const folders = options.baseline ? [path.resolve(options.baseline)] :
            budget.referenceDirectories.map((directory) => path.resolve(__dirname, directory));
          const references = referenceBuild ? referenceReports : folders.flatMap((directory) => readReference(directory, preset.compareAgainst ?? experiment, size));
          comparisons[size] = evaluate({ reports, metadata, expectedRuns: repetitions, compare: preset.compare !== false,
            compareAgainst: preset.compareAgainst, references: preset.compare === false ? [] : references });
          console.log(JSON.stringify({ size, status: comparisons[size].status, breaches: comparisons[size].breaches }));
        }
      }
    }
    if (options) {
      if (options['require-ac']) {
        const power = requireComparablePower();
        if (power.scheme !== initialPower.scheme || power.overlay !== initialPower.overlay) throw new Error('Windows power mode changed');
      }
      const statuses = Object.values(comparisons).map(({ status }) => status);
      fs.writeFileSync(path.join(folder, 'regression.json'), JSON.stringify({ preset: options.preset, comparisons, failures, schedule }, null, 2));
      if (statuses.some((status) => ['invalid', 'regression'].includes(status))) process.exitCode = 1;
      else if (options['require-baseline'] && statuses.some((status) => status !== 'pass')) process.exitCode = 2;
    }
    if (failures.length) {
      fs.writeFileSync(path.join(folder, 'failures.json'), JSON.stringify(failures, null, 2));
      process.exitCode = 1;
    }
  } finally {
    await browser?.close();
    server.close();
    referenceServer?.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
