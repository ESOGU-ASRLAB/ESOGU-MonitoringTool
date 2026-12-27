import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve('.');
const BUILD_DIR = path.join(ROOT, 'client', 'build');
const OUT_DIR = path.join(ROOT, 'paper', 'figures', 'raw');
const USER_DATA = path.join(ROOT, '.tmp', 'paper-chrome-capture');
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
  '.txt': 'text/plain; charset=utf-8',
};

const sseClients = new Set();
let tick = 0;

function buildTelemetryPayload() {
  tick += 1;
  const t = tick * 0.35;
  return {
    ts: new Date().toISOString(),
    ur10e: [
      +(0.35 + 0.18 * Math.sin(t)).toFixed(3),
      +(15 * Math.sin(t * 0.7)).toFixed(2),
      +(-85 + 8 * Math.cos(t * 0.5)).toFixed(2),
      +(72 + 10 * Math.sin(t * 0.6)).toFixed(2),
      +(-78 + 6 * Math.cos(t * 0.4)).toFixed(2),
      +(-90 + 4 * Math.sin(t * 0.8)).toFixed(2),
      +(12 * Math.cos(t * 0.9)).toFixed(2),
    ],
    ur10eRail: +(0.35 + 0.18 * Math.sin(t)).toFixed(3),
    kawasaki: [
      +(0.8 + 0.25 * Math.cos(t * 0.5)).toFixed(3),
      +(18 * Math.cos(t * 0.6)).toFixed(2),
      +(22 + 6 * Math.sin(t * 0.5)).toFixed(2),
      +(-48 + 9 * Math.cos(t * 0.7)).toFixed(2),
      +(5 * Math.sin(t * 0.4)).toFixed(2),
      +(42 + 7 * Math.cos(t * 0.6)).toFixed(2),
      +(-8 * Math.sin(t * 0.8)).toFixed(2),
    ],
    agvRail: +(0.8 + 0.25 * Math.cos(t * 0.5)).toFixed(3),
  };
}

// Serve client/build plus mock SSE endpoint on port 3001? Wait: client/build calls http://localhost:3001/api OR same origin depending on build!
// Let's serve static files on an ephemeral port AND intercept/respond to /api/telemetry/joint-states/stream on that port if needed.
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/telemetry/joint-states/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });
    const sendEvt = () => {
      const p = buildTelemetryPayload();
      const raw = {
        ts: p.ts,
        ur10e: p.ur10e.slice(1),
        ur10eRail: p.ur10eRail,
        kawasaki: p.kawasaki.slice(1),
        agvRail: p.agvRail,
      };
      res.write(`event: joint_states\ndata: ${JSON.stringify(raw)}\n\n`);
    };
    sendEvt();
    const iv = setInterval(sendEvt, 500);
    sseClients.add(iv);
    req.on('close', () => {
      clearInterval(iv);
      sseClients.delete(iv);
    });
    return;
  }
  if (urlPath === '/api/copilot/status') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ provider: 'offline', configured: false, mode: 'offline' }));
    return;
  }

  let filePath = path.join(BUILD_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    filePath = path.join(BUILD_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const ORIGIN = `http://127.0.0.1:${port}`;
console.log('Static server at', ORIGIN);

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
  '--window-size=1920,1080',
  '--hide-scrollbars',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let wsUrl = null;
const stderrChunks = [];
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timeout waiting for DevTools: ' + stderrChunks.join(''))), 20000);
  proc.stderr.on('data', (d) => {
    const s = d.toString();
    stderrChunks.push(s);
    const m = s.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) {
      wsUrl = m[1];
      clearTimeout(timer);
      resolve();
    }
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

async function evalJs(expression) {
  const res = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error('JS Error: ' + JSON.stringify(res.exceptionDetails));
  }
  return res.result?.value;
}

async function waitFor(expr, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await evalJs(`Boolean(${expr})`);
    if (ok) return true;
    await sleep(250);
  }
  throw new Error('waitFor timed out: ' + expr);
}

async function clickButtonByText(text, rootSelector = 'document') {
  const clicked = await evalJs(`(() => {
    const root = ${rootSelector === 'document' ? 'document' : `document.querySelector(${JSON.stringify(rootSelector)})`};
    if (!root) return false;
    const btns = Array.from(root.querySelectorAll('button, a'));
    const exact = btns.find(b => (b.textContent || '').trim() === ${JSON.stringify(text)} || b.getAttribute('aria-label') === ${JSON.stringify(text)});
    if (exact) { exact.click(); return true; }
    return false;
  })()`);
  if (!clicked) throw new Error('Button not found: ' + text);
  await sleep(600);
}

async function snap(filename, width = 1920, height = 1080, dpr = 1.5) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
  await sleep(350);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  const out = path.join(OUT_DIR, filename);
  fs.writeFileSync(out, Buffer.from(data, 'base64'));
  console.log('Captured:', filename, `${Math.round(fs.statSync(out).size / 1024)} KB`);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1.5, mobile: false });

  // 1. Standalone /vv/ Verification & Validation Center (no 3D load needed — instant!)
  console.log('--- Navigating to /vv/ ---');
  await send('Page.navigate', { url: `${ORIGIN}/vv/` });
  await waitFor(`document.body.innerText.includes('Verification & Validation')`);
  await sleep(700);
  await snap('ui_vv_overview_en.png', 1600, 960, 1.5);

  await clickButtonByText('Traceability');
  await waitFor(`document.body.innerText.includes('REQ-ASSETS')`);
  await sleep(500);
  await snap('ui_vv_traceability_en.png', 1600, 960, 1.5);

  await clickButtonByText('Kinematics');
  await sleep(500);
  await clickButtonByText('Calculate synthetic example');
  await sleep(600);
  await snap('ui_vv_kinematics_en.png', 1600, 960, 1.5);

  // Switch /vv/ to Turkish and capture Traceability in Turkish!
  await clickButtonByText('Türkçe');
  await sleep(500);
  await clickButtonByText('İzlenebilirlik');
  await sleep(500);
  await snap('ui_vv_traceability_tr.png', 1600, 960, 1.5);

  // Switch back to English before loading main factory
  await clickButtonByText('English');
  await sleep(400);

  // 2. Main 3D Factory scene at 1600x900 @ 1.5x (2400x1350 ultra crisp!)
  console.log('--- Navigating to / (3D Factory) ---');
  await send('Page.navigate', { url: `${ORIGIN}/` });
  await waitFor(`performance.getEntriesByName('matisse:full-factory').length > 0`, 90000);
  await sleep(2500);

  // Inject synthetic live SSE telemetry into React via local EventSource? Wait: let's check what API URL client uses, or check status!
  const rendererInfo = await evalJs(`(() => {
    const c = document.querySelector('canvas');
    return c ? { w: c.width, h: c.height } : null;
  })()`);
  console.log('Factory ready, canvas:', rendererInfo);

  // 2a. Open Robot Monitoring + Assets tab
  await clickButtonByText('Robot monitoring');
  await sleep(800);
  await snap('ui_monitoring_panel_en.png', 1600, 900, 1.5);

  // Switch to Assets tab inside Robot monitoring if present
  const hasAssetsTab = await evalJs(`Boolean(Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Assets'))`);
  if (hasAssetsTab) {
    await clickButtonByText('Assets');
    await sleep(700);
    await snap('ui_asset_explorer_en.png', 1600, 900, 1.5);
  }
  // Close Robot monitoring
  await clickButtonByText('Robot monitoring');
  await sleep(500);

  // 2b. Open History -> Synthetic demo -> Analytics + Model-calculated TCP path!
  await clickButtonByText('History');
  await sleep(800);
  await clickButtonByText('Synthetic demo');
  await sleep(1000);
  await clickButtonByText('Analytics');
  await sleep(1000);
  // Check Model-calculated TCP path checkbox if present
  await evalJs(`(() => {
    const labels = Array.from(document.querySelectorAll('label'));
    const lbl = labels.find(l => l.textContent.includes('TCP'));
    const cb = lbl && lbl.querySelector('input[type=checkbox]');
    if (cb && !cb.checked) cb.click();
  })()`);
  await sleep(1000);
  await snap('ui_history_analytics_en.png', 1600, 900, 1.5);

  // Return to live & close History
  await clickButtonByText('Return to live');
  await sleep(600);
  const closeHist = await evalJs(`(() => {
    const btn = document.querySelector('.history-panel button[aria-label*="Close"], .history-panel .close-btn');
    if (btn) { btn.click(); return true; }
    return false;
  })()`);
  if (!closeHist) {
    try { await clickButtonByText('History'); } catch {}
  }
  await sleep(500);

  // 2c. Open Factory Map + Inspect (Engineering View)
  await clickButtonByText('Map');
  await sleep(800);
  await snap('ui_factory_map_en.png', 1600, 900, 1.5);
  await clickButtonByText('Close map');
  await sleep(400);

  // 2d. Open Digital Twin Assistant (English) -> Ask evidence question & expand citations
  await clickButtonByText('Digital Twin Assistant');
  await waitFor(`Boolean(document.querySelector('#asrlab-guide-panel'))`, 15000);
  await sleep(1000);
  await evalJs(`(() => {
    const inp = document.querySelector('#guide-question');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, 'Why is historical production data unavailable?');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(300);
  await evalJs(`document.querySelector('.guide-form button[type=submit]').click()`);
  await waitFor(`document.querySelectorAll('.copilot-evidence-card').length > 0`, 15000);
  await sleep(600);
  await evalJs(`(() => {
    const card = document.querySelectorAll('.copilot-evidence-card');
    const last = card[card.length - 1];
    const sum = last?.querySelector('details summary');
    if (sum) sum.click();
    last?.scrollIntoView({ block: 'start', behavior: 'instant' });
  })()`);
  await sleep(500);
  await snap('ui_copilot_en.png', 1600, 900, 1.5);

  // Reports tab in Copilot
  await evalJs(`document.querySelector('#guide-reports-tab')?.click()`);
  await sleep(500);
  await clickButtonByText('Generate report', '#asrlab-guide-panel');
  await sleep(700);
  await snap('ui_copilot_reports_en.png', 1600, 900, 1.5);

  // Switch to Turkish and capture Turkish Copilot!
  await clickButtonByText('Close assistant');
  await sleep(400);
  await clickButtonByText('Türkçe');
  await sleep(600);
  await clickButtonByText('Dijital İkiz Asistanı');
  await waitFor(`Boolean(document.querySelector('#asrlab-guide-panel'))`, 15000);
  await sleep(800);
  await evalJs(`(() => {
    const inp = document.querySelector('#guide-question');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(inp, "Faz 4'te hangi performans iyileştirmeleri sağlandı?");
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(300);
  await evalJs(`document.querySelector('.guide-form button[type=submit]').click()`);
  await waitFor(`document.querySelectorAll('.copilot-evidence-card').length > 0`, 15000);
  await sleep(600);
  await evalJs(`(() => {
    const card = document.querySelectorAll('.copilot-evidence-card');
    const last = card[card.length - 1];
    const sum = last?.querySelector('details summary');
    if (sum) sum.click();
    last?.scrollIntoView({ block: 'start', behavior: 'instant' });
  })()`);
  await sleep(500);
  await snap('ui_copilot_tr.png', 1600, 900, 1.5);

  console.log('ALL CAPTURES SUCCEEDED!');
} finally {
  for (const iv of sseClients) clearInterval(iv);
  ws.close();
  proc.kill();
  server.close();
}
