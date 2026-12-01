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
    '--headless', '--disable-gpu', '--remote-debugging-pipe', '--no-first-run', '--disable-background-networking',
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
        exceptions.push(detail.exception?.description ?? detail.text);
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
  const wait = async (expression) => {
    const end = Date.now() + 6000;
    while (Date.now() < end) {
      try { if (await evaluate(expression)) return; } catch (error) {
        if (!/context/.test(error.message)) throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('Condition not met: ' + expression + ' ' + JSON.stringify({ connections, streamRequests, exceptions, page: await evaluate('location.pathname + " " + document.querySelector("h1")?.textContent') }));
  };
  const viewport = (width, height) => page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await page('Page.enable');
  await page('Runtime.enable');
  await page('Network.enable');
  await page('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.EventSource = class extends window.EventSource {
      constructor(url) { const endpoint = new URL(url, location.origin); super('/api/telemetry/joint-states/stream' + endpoint.search); }
    };`,
  });
  await viewport(1401, 900);
  await page('Page.navigate', { url: origin + '/docs/' });
  await wait("document.querySelector('.navbar-nav a[href=\"/data/\"]')?.getBoundingClientRect().width > 0");
  await evaluate(`document.querySelector('.navbar-nav a[href="/data/"]').click()`);
  await wait("document.querySelectorAll('.data-center tbody tr').length === 2");
  assert.equal(await evaluate("document.querySelector('h1').textContent"), 'Data Center');
  assert.equal(await evaluate("document.querySelector('.data-center tbody tr').cells[8].textContent"), '1.25');
  assert.equal(await evaluate("document.querySelector('a[aria-current=page]').pathname"), '/data/');
  assert.equal(await evaluate("document.querySelector('canvas') === null"), true);
  await evaluate(`document.querySelector('.navbar-language [lang="tr"]').click()`);
  assert.equal(await evaluate("document.querySelector('h1').textContent"), 'Veri Merkezi');
  assert.equal(await evaluate("document.querySelector('.navbar-nav').getBoundingClientRect().right < document.querySelector('.navbar-status').getBoundingClientRect().left"), true);

  const desktop = await page('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('.tmp/data-center-desktop.png', Buffer.from(desktop.data, 'base64'));
  await viewport(390, 844);
  await wait("document.querySelector('.navbar-toggle').getBoundingClientRect().width > 0");
  await evaluate("document.querySelector('.navbar-toggle').click()");
  assert.equal(await evaluate(`document.querySelector('.navbar-menu a[href="/data/"]').getBoundingClientRect().width > 0`), true);
  await evaluate("document.querySelector('.navbar-toggle').click()");
  assert.equal(await evaluate(`(() => {
    const table = document.querySelector('.data-center-table');
    return table.scrollWidth > table.clientWidth && document.documentElement.scrollWidth === innerWidth;
  })()`), true);
  await evaluate(`(() => {
    const filter = document.querySelector('.data-center select');
    filter.value = 'kawasaki';
    filter.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait("document.querySelectorAll('.data-center tbody tr').length === 1");
  const mobile = await page('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('.tmp/data-center-mobile.png', Buffer.from(mobile.data, 'base64'));
  await page('Page.reload');
  await wait("document.querySelector('.data-center tbody tr')?.cells[2].textContent === '2'");
  assert.equal(await evaluate("document.querySelectorAll('.data-center tbody tr').length"), 2);
  assert.equal(connections, 2);
  assert.deepEqual(exceptions, []);
  console.log('Production browser check passed at 1401 px and 390 px: navbar entry, UTC table, live SSE, Turkish locale, mobile filter and reload clearing.');
}

check().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => {
  chrome?.kill();
  server.closeAllConnections();
  server.close();
});
