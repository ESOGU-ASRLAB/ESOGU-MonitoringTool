import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.resolve('paper/figures/_test_cdp.png');
const USER_DATA = path.resolve('.tmp/paper-chrome-profile');
fs.mkdirSync(USER_DATA, { recursive: true });

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html><body style="margin:0;background:#0b3a66;color:#fff;font:40px sans-serif;display:flex;align-items:center;justify-content:center;height:100vh">MATISSE CDP OK</body></html>');
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const url = `http://127.0.0.1:${port}/`;

const proc = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu-sandbox',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--remote-debugging-port=0',
  `--user-data-dir=${USER_DATA}`,
  '--window-size=800,400',
  '--hide-scrollbars',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let wsUrl = null;
const stderrChunks = [];
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timeout waiting for DevTools URL. stderr: ' + stderrChunks.join(''))), 15000);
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
  proc.on('exit', (code) => {
    clearTimeout(timer);
    if (!wsUrl) reject(new Error(`Chrome exited ${code}: ${stderrChunks.join('')}`));
  });
});

console.log('DevTools URL:', wsUrl);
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

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 400, deviceScaleFactor: 2, mobile: false });
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 800));
const { data } = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(OUT, Buffer.from(data, 'base64'));
console.log('Saved screenshot:', OUT, fs.statSync(OUT).size, 'bytes');

ws.close();
proc.kill();
server.close();
