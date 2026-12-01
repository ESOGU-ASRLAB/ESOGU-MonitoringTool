const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const build = path.resolve('client/build');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let connections = 0;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/telemetry/joint-states/stream') {
    assert.equal(req.method, 'GET');
    if (url.searchParams.get('interval') !== '250') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(': ready\n\n');
      return;
    }
    connections += 1;
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.write('event: hello\ndata: {"ok":true}\n\n');
    const timestamp = Date.now();
    const sample = { timestamp, ur10e: [connections, 2, 3, 4, 5, 6], kawasaki: [6, 5, 4, 3, 2, 1], ur10eRail: 1.25 };
    res.write('event: joint_states\ndata: ' + JSON.stringify(sample) + '\n\n');
    return;
  }
  const target = path.join(build, url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
  if (!target.startsWith(build + path.sep) || !fs.existsSync(target)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[path.extname(target)] ?? 'application/octet-stream' });
  fs.createReadStream(target).pipe(res);
});

let chrome;
async function check() {
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const origin = 'http://127.0.0.1:' + server.address().port;
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--remote-debugging-pipe', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + fs.mkdtempSync(path.resolve('.tmp/data-center-chrome-')), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  chrome.stderr.on('data', (chunk) => { if (/ERROR/.test(chunk)) process.stderr.write(chunk); });
  const pending = new Map();
  const exceptions = [];
  const streamRequests = [];
  let nextId = 0;
  let buffer = '';
  chrome.stdio[4].on('data', (chunk) => {
    buffer += chunk;
    const messages = buffer.split('\0');
    buffer = messages.pop();
    for (const message of messages) {
      const data = JSON.parse(message);
      const waiter = pending.get(data.id);
      if (waiter) {
        pending.delete(data.id);
        clearTimeout(waiter.timer);
        if (data.error) waiter.reject(new Error(data.error.message));
        else waiter.resolve(data.result);
      }
      if (data.method === 'Runtime.exceptionThrown') {
        const detail = data.params.exceptionDetails;
        const description = detail.exception?.description ?? detail.text;
        if (exceptions.length < 5 && !exceptions.includes(description)) exceptions.push(description);
      }
      if (data.method === 'Network.requestWillBeSent' && data.params.type === 'EventSource') {
        streamRequests.push(new URL(data.params.request.url).pathname);
      }
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => reject(new Error('CDP timeout: ' + method)), 6000);
    pending.set(id, { resolve, reject, timer });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, args) => send(method, args, sessionId);
  const evaluate = async (expression) => {
    const result = await page('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async (expression, timeout = 6000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try { if (await evaluate('Boolean(' + expression + ')')) return; } catch (error) {
        if (!/context/.test(error.message)) throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const view = await evaluate(`({
      page: location.pathname, robot: document.querySelector('.data-center select')?.value,
      camera: document.querySelector('.data-center-camera')?.getBoundingClientRect().toJSON(),
      scrollTop: document.querySelector('.data-center')?.scrollTop,
      rows: document.querySelectorAll('.data-center-table tbody tr').length,
    })`);
    throw new Error('Condition not met: ' + expression + ' ' + JSON.stringify({ connections, streamRequests, exceptions, view }));
  };
  const viewport = (width, height) => page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await page('Page.enable');
  await page('Runtime.enable');
  await page('Network.enable');
  if (process.argv.includes('--public')) {
    await viewport(1510, 788);
    await page('Page.navigate', { url: 'https://www.asrlab.cloud/data/' });
    await wait("document.querySelector('.data-center') !== null");
    let state;
    for (let i = 0; i < 25; i += 1) {
      state = await evaluate(`(() => ({
        statuses: [...document.querySelectorAll('.data-center-status')].map((status) => status.dataset.status),
        timestamps: [...document.querySelectorAll('.data-center-table time')].map((time) => time.dateTime),
        emptyMessage: document.querySelector('.data-center-empty')?.textContent
      }))()`);
      if (state.timestamps.length) break;
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    console.log(JSON.stringify({ state, streamRequests, exceptions }));
    return;
  }
  await page('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.EventSource = class extends window.EventSource {
      constructor(url) { const endpoint = new URL(url, location.origin); super('/api/telemetry/joint-states/stream' + endpoint.search); }
    };`,
  });
  await viewport(1401, 900);
  await page('Page.navigate', { url: origin + '/docs/' });
  await wait("document.querySelector('.navbar-nav a[href=\"/data/\"]')?.getBoundingClientRect().width > 0");
  await evaluate(`document.querySelector('.navbar-nav a[href="/data/"]').click()`);
  await wait("document.querySelectorAll('.data-center-robot').length === 10");
  assert.equal(await evaluate("document.querySelector('h1').textContent"), 'Data Center');
  assert.equal(await evaluate("document.querySelector('.data-center-heading').nextElementSibling.classList.contains('data-center-records')"), true);
  assert.equal(await evaluate("document.querySelector('a[aria-current=page]').pathname"), '/data/');
  assert.equal(await evaluate(`document.querySelector('.navbar-nav a[href="/vv"]').nextElementSibling.pathname`), '/data/');
  const ids = await evaluate("Array.from(document.querySelectorAll('[data-robot]'), (robot) => robot.dataset.robot)");
  const selectRobot = (id) => evaluate(`(() => {
    const filter = document.querySelector('.data-center select');
    filter.value = ${JSON.stringify(id)};
    filter.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  for (const id of ids) {
    await selectRobot(id);
    await wait(`document.querySelector('.data-center-robot')?.dataset.robot === ${JSON.stringify(id)} && document.querySelector('.data-center tbody tr')`);
    await evaluate("document.querySelector('.data-center-camera').scrollIntoView({ block: 'center' })");
    await wait("document.querySelector('.data-center-scene-error') || (document.querySelector('.data-center-camera canvas') && !document.querySelector('.data-center-camera-state'))", 35000);
    const sceneError = await evaluate("document.querySelector('.data-center-scene-error')?.textContent");
    assert.equal(sceneError, undefined, 'Could not start the robot camera scene for ' + id);
    assert.equal(await evaluate(`(() => {
      const canvas = document.querySelector('.data-center-camera canvas');
      const bytes = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return bytes.some((value, index) => index % 4 === 3 && value === 255) &&
        bytes.some((value, index) => index % 4 === 0 && value !== bytes[0]);
    })()`), true, 'Camera produced a blank image for ' + id);
    await wait("document.querySelector('.data-center tbody tr')");
    if (id === 'ur10e') {
      assert.equal(await evaluate("document.querySelector('.data-center tbody tr').cells[4].textContent"), '1.25');
    }
    if (id === 'robot1') {
      assert.equal(await evaluate("document.querySelector('.data-center tbody tr').cells[2].textContent"), 'Simulation');
      assert.equal(await evaluate("document.querySelectorAll('.data-center-table thead th').length"), 4);
    }
    console.log('Checked camera and samples for ' + id);
  }
  await selectRobot('');
  await evaluate(`document.querySelector('.navbar-language [lang="tr"]').click()`);
  assert.equal(await evaluate("document.querySelector('h1').textContent"), 'Veri Merkezi');
  assert.equal(await evaluate("document.querySelector('.navbar-nav').getBoundingClientRect().right < document.querySelector('.navbar-status').getBoundingClientRect().left"), true);

  await wait(`[...document.querySelectorAll('.data-center-camera')].filter((camera) => {
    const bounds = camera.getBoundingClientRect();
    return bounds.top < innerHeight - 36 && bounds.bottom > 64;
  }).every((camera) => !camera.querySelector('.data-center-camera-state'))`);
  const desktop = await page('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('.tmp/data-center-desktop.png', Buffer.from(desktop.data, 'base64'));
  await viewport(390, 844);
  await wait("document.querySelector('.navbar-toggle').getBoundingClientRect().width > 0");
  await evaluate("document.querySelector('.navbar-toggle').click()");
  assert.equal(await evaluate(`document.querySelector('.navbar-menu a[href="/data/"]').getBoundingClientRect().width > 0`), true);
  assert.equal(await evaluate(`document.querySelector('.navbar-menu a[href="/vv"]').nextElementSibling.pathname`), '/data/');
  await evaluate("document.querySelector('.navbar-toggle').click()");
  assert.equal(await evaluate(`(() => {
    const table = document.querySelector('.data-center-table');
    return table.scrollWidth > table.clientWidth && document.documentElement.scrollWidth === innerWidth;
  })()`), true);
  await selectRobot('kawasaki');
  await wait("document.querySelectorAll('.data-center tbody tr').length === 1");
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.data-center-table th[scope=col]'), (node) => node.textContent)"),
    ['Robot', 'Örnek zamanı (UTC)', 'Kaynak', 'Eksenler', 'Örnek kalitesi']);
  await evaluate("document.querySelector('.data-center-camera').scrollIntoView({ block: 'center' })");
  await wait("!document.querySelector('.data-center-camera-state')");
  const mobile = await page('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('.tmp/data-center-mobile.png', Buffer.from(mobile.data, 'base64'));
  await evaluate(`(() => {
    const createObjectURL = URL.createObjectURL;
    const click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (blob) => { blob.text().then((text) => { window.csv = text; }); return createObjectURL(blob); };
    HTMLAnchorElement.prototype.click = function () {
      if (this.download !== 'matisse-robot-telemetry.csv') click.call(this);
    };
    [...document.querySelectorAll('.data-center-toolbar button')].find((button) => button.textContent === 'CSV indir').click();
    URL.createObjectURL = createObjectURL;
    HTMLAnchorElement.prototype.click = click;
  })()`);
  await wait("window.csv?.includes(',kawasaki,live-source,valid,J1,6,deg')");
  await page('Page.reload');
  await wait("document.querySelectorAll('.data-center-robot').length === 10");
  await selectRobot('ur10e');
  await wait("document.querySelector('.data-center tbody tr')?.cells[3].textContent.startsWith('J1 2°')");
  assert.equal(await evaluate("document.querySelectorAll('.data-center tbody tr').length"), 1);
  assert.equal(connections, 2);
  await page('Page.navigate', { url: origin + '/?lod=vr' });
  await wait("document.querySelector('.twin-panel-toggle')");
  await evaluate("document.querySelector('.twin-panel-toggle').click()");
  await wait(`(() => {
    const canvas = document.querySelector('.telemetry-feed canvas');
    return canvas?.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 3 && value === 255);
  })()`, 30000);
  assert.deepEqual(exceptions, []);
  console.log('Production browser check passed at 1401 px and 390 px: ten robot cameras, virtual and SSE samples, Turkish locale, mobile menu, CSV export, reload clearing and factory sidebar camera.');
}

check().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => {
  chrome?.kill();
  server.closeAllConnections();
  server.close();
});
