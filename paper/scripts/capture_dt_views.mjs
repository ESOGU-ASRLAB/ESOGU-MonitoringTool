import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve('.');
const BUILD_DIR = path.join(ROOT, 'client', 'build');
const OUT_DIR = path.join(ROOT, 'paper', 'figures', 'raw');
const USER_DATA = path.join(ROOT, '.tmp', 'paper-chrome-dt');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.rmSync(USER_DATA, { recursive: true, force: true });
fs.mkdirSync(USER_DATA, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.stl': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
};

// 1. Static server for client/build
const staticServer = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(BUILD_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) filePath = path.join(BUILD_DIR, 'index.html');
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((r) => staticServer.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${staticServer.address().port}`;

// 2. Mock local SSE telemetry API on localhost:3001 so the production build gets LIVE green telemetry!
const sseIntervals = new Set();
let tick = 0;
const apiServer = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath.endsWith('/telemetry/joint-states/stream')) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });
    const emit = () => {
      tick += 1;
      const t = tick * 0.28;
      const payload = {
        timestamp: Date.now(),
        ur10e: [
          +(18 * Math.sin(t * 0.6)).toFixed(2),
          +(-82 + 9 * Math.cos(t * 0.5)).toFixed(2),
          +(68 + 11 * Math.sin(t * 0.7)).toFixed(2),
          +(-75 + 7 * Math.cos(t * 0.4)).toFixed(2),
          +(-90 + 5 * Math.sin(t * 0.8)).toFixed(2),
          +(14 * Math.cos(t * 0.9)).toFixed(2),
        ],
        ur10eRail: +(0.38 + 0.16 * Math.sin(t * 0.4)).toFixed(3),
        kawasaki: [
          +(15 * Math.cos(t * 0.5)).toFixed(2),
          +(24 + 7 * Math.sin(t * 0.6)).toFixed(2),
          +(-52 + 8 * Math.cos(t * 0.7)).toFixed(2),
          +(4 * Math.sin(t * 0.4)).toFixed(2),
          +(40 + 6 * Math.cos(t * 0.5)).toFixed(2),
          +(-10 * Math.sin(t * 0.8)).toFixed(2),
        ],
        agvRail: +(0.82 + 0.22 * Math.cos(t * 0.4)).toFixed(3),
      };
      res.write(`event: joint_states\ndata: ${JSON.stringify(payload)}\n\n`);
    };
    emit();
    const iv = setInterval(emit, 350);
    sseIntervals.add(iv);
    req.on('close', () => { clearInterval(iv); sseIntervals.delete(iv); });
    return;
  }
  if (urlPath.endsWith('/copilot/status')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ provider: 'offline', configured: false, mode: 'offline' }));
    return;
  }
  res.writeHead(404);
  res.end();
});
let apiListening = false;
try {
  await new Promise((resolve, reject) => {
    apiServer.once('error', reject);
    apiServer.listen(3001, '127.0.0.1', () => { apiListening = true; resolve(); });
  });
  console.log('Mock live SSE API listening on http://127.0.0.1:3001/api');
} catch (e) {
  console.log('Port 3001 busy/unavailable:', e.message);
}

const proc = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu-sandbox',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--use-gl=angle',
  '--use-angle=d3d11',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--remote-debugging-port=0',
  `--user-data-dir=${USER_DATA}`,
  '--window-size=1600,900',
  '--hide-scrollbars',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let wsUrl = null;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('DevTools timeout')), 20000);
  proc.stderr.on('data', (d) => {
    const m = d.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) { wsUrl = m[1]; clearTimeout(timer); resolve(); }
  });
});

const debugPort = new URL(wsUrl).port;
const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
const pageTarget = targets.find((t) => t.type === 'page');
const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

let msgId = 1;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = msgId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(expr) {
  const res = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) throw new Error('JS Error: ' + JSON.stringify(res.exceptionDetails));
  return res.result?.value;
}
async function waitFor(expr, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evalJs(`Boolean(${expr})`)) return true;
    await sleep(250);
  }
  throw new Error('waitFor timed out: ' + expr);
}
async function clickBtn(text, rootSel = 'document') {
  const ok = await evalJs(`(() => {
    const root = ${rootSel === 'document' ? 'document' : `document.querySelector(${JSON.stringify(rootSel)})`};
    if (!root) return false;
    const els = Array.from(root.querySelectorAll('button, a, summary'));
    const exact = els.find(e => (e.textContent || '').trim() === ${JSON.stringify(text)} || e.getAttribute('aria-label') === ${JSON.stringify(text)});
    if (exact) { exact.click(); return true; }
    const partial = els.find(e => (e.textContent || '').includes(${JSON.stringify(text)}));
    if (partial) { partial.click(); return true; }
    return false;
  })()`);
  if (!ok) console.log('  [warn] button not found:', text);
  await sleep(650);
  return ok;
}
async function snap(filename) {
  await sleep(700);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  const out = path.join(OUT_DIR, filename);
  fs.writeFileSync(out, Buffer.from(data, 'base64'));
  console.log(`Captured ${filename}: ${Math.round(fs.statSync(out).size / 1024)} KB`);
}
async function focusCellViaMap(cellLabel) {
  await clickBtn('Map');
  await sleep(450);
  await clickBtn(cellLabel, '.spatial-map');
  await sleep(350);
  await clickBtn('Focus camera', '.spatial-map');
  await sleep(2400);
  await clickBtn('Close map');
  await sleep(600);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1.5, mobile: false });
  // Enable reduced-motion so camera transitions settle crisply without long ease tails
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  console.log('Navigating to', ORIGIN);
  await send('Page.navigate', { url: `${ORIGIN}/` });
  await waitFor(`performance.getEntriesByName('matisse:full-factory').length > 0`, 100000);
  await sleep(3000);

  const badgeText = await evalJs(`document.querySelector('.navbar')?.innerText || ''`);
  console.log('Navbar text sample:', badgeText.replace(/\s+/g, ' ').slice(0, 120));

  // 1. Live Monitoring Station Close-Up (UR10e + Kawasaki RS005L on OTA AGV) + Live telemetry panel
  await focusCellViaMap('Live monitoring');
  await clickBtn('Robot monitoring');
  await sleep(700);
  // Expand UR10e telemetry card inside Robot monitoring
  await evalJs(`(() => {
    const btns = Array.from(document.querySelectorAll('.control-panel button, aside button'));
    const ur = btns.find(b => (b.textContent || '').includes('UR10e') && !(b.textContent || '').includes('02') && !(b.textContent || '').includes('03') && !(b.textContent || '').includes('04'));
    if (ur) ur.click();
  })()`);
  await sleep(1400);
  await snap('dt_monitoring_closeup.png');
  await clickBtn('Robot monitoring');
  await sleep(400);

  // 2. Bus-Body Inspection Cell Close-Up (Gantries R1 & R2 + Bus Body, unobstructed!)
  await focusCellViaMap('Bus inspection');
  await sleep(1200);
  await snap('dt_bus_inspection_closeup.png');

  // 3. Simulated Manufacturing Cells Close-Up (Door assembly / Pick & place / Screwdriving)
  await focusCellViaMap('Door assembly');
  await sleep(1000);
  await snap('dt_demo_cells_closeup.png');

  // 4. Elevated Isometric View (Full 6-workcell architectural overview, roof hidden)
  await clickBtn('Camera');
  await sleep(450);
  await clickBtn('Isometric');
  await sleep(1600);
  // Close camera dropdown by clicking Camera toggle again if open
  await evalJs(`document.querySelector('.camera-menu') && document.querySelector('button[aria-label="Camera controls"]')?.click()`);
  await sleep(600);
  await snap('dt_factory_isometric.png');

  // 5. Orthographic Top-Down Floor Plan + 3D World-Space Surface Measurement
  await clickBtn('Camera');
  await sleep(400);
  await clickBtn('Top');
  await sleep(1200);
  await evalJs(`document.querySelector('.camera-menu') && document.querySelector('button[aria-label="Camera controls"]')?.click()`);
  await sleep(400);
  await clickBtn('Inspect');
  await sleep(500);
  await clickBtn('Measure', '.spatial-engineering');
  await sleep(400);
  // Click two points on the factory floor in viewport coordinates using CDP Input.dispatchMouseEvent
  for (const [cx, cy] of [[860, 390], [1080, 560]]) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
    await sleep(120);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
    await sleep(450);
  }
  await snap('dt_ortho_measurement.png');
  await clickBtn('Clear all', '.spatial-engineering');
  await clickBtn('Close engineering', '.spatial-engineering');
  await sleep(400);

  // 6. Return to Walk / Monitoring + History Replay + Visible 3D TCP Path + Analytics
  await clickBtn('Camera');
  await sleep(400);
  await clickBtn('Walk start');
  await sleep(800);
  await focusCellViaMap('Live monitoring');
  await clickBtn('History');
  await sleep(600);
  await clickBtn('Synthetic demo');
  await sleep(800);
  // Enable Model-calculated TCP path checkbox
  await evalJs(`(() => {
    const lbls = Array.from(document.querySelectorAll('label'));
    const tcp = lbls.find(l => l.textContent.includes('TCP'));
    const cb = tcp?.querySelector('input[type=checkbox]');
    if (cb && !cb.checked) cb.click();
  })()`);
  await sleep(1000);
  await snap('dt_history_tcp_closeup.png');
  await clickBtn('Return to live');
  await sleep(500);
  await evalJs(`document.querySelector('button[aria-label*="Close history"], button[aria-label*="Close replay"]')?.click()`);
  await sleep(400);

  // 7. Performance Diagnostics with Live Telemetry (at Walk start overview)
  await clickBtn('Camera');
  await sleep(400);
  await clickBtn('Walk start');
  await sleep(800);
  await clickBtn('Camera');
  await sleep(400);
  await clickBtn('Quality and diagnostics');
  await sleep(1600);
  await snap('dt_diagnostics_live.png');

  console.log('ALL 7 MULTI-ANGLE DIGITAL TWIN CAPTURES COMPLETE!');
} finally {
  for (const iv of sseIntervals) clearInterval(iv);
  ws.close();
  proc.kill();
  staticServer.close();
  if (apiListening) apiServer.close();
}
