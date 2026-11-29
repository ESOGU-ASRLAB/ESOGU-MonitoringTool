const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function openDemo(page) {
  const press = (name) => page.getByRole('button', { name, exact: true });
  await press('History').click();
  await press('Synthetic demo').click();
  const time = page.locator('[data-replay-time]');
  await time.waitFor();
  return Number(await time.getAttribute('data-replay-time'));
}

async function checkHistory({ page, step, folder, mobile }) {
  const press = (name) => page.getByRole('button', { name, exact: true });
  const canvas = page.locator('.twin-render-surface canvas');
  await canvas.evaluate((node) => { node.dataset.historyCanvas = 'original'; });
  const start = await openDemo(page);
  const timeline = page.locator('.history-timeline');
  const time = page.locator('[data-replay-time]');
  const sceneRail = () => page.evaluate(() => window.__platform().state.scene.getObjectByName('live-ur10e').position.z);
  const scrubber = page.getByRole('slider', { name: 'Replay scrubber' });
  assert.equal(await timeline.getAttribute('data-mode'), 'simulation');
  assert.equal(await timeline.locator('[data-interval="gap"]').count(), 1);
  assert.equal(await timeline.locator('.history-track button').count(), 2);
  assert.equal((await page.locator('.live-badge').getAttribute('data-status')), 'simulation');
  const box = await timeline.boundingBox();
  const dock = await page.locator('.view-controls').boundingBox();
  assert(box.x >= 0 && box.x + box.width <= page.viewportSize().width + .5 && box.y + box.height <= dock.y);
  await step(false, 4);
  assert(Math.abs((await sceneRail()) + 0.48) < 1e-6);
  assert.equal(await canvas.getAttribute('data-history-canvas'), 'original');
  await page.screenshot({ path: path.join(folder, mobile ? 'mobile-replay.png' : 'replay-timeline.png'), timeout: 120000 });

  await press('Analytics').click();
  const chart = page.getByRole('img', { name: 'J1', exact: true });
  await chart.waitFor();
  const chartBox = await chart.boundingBox();
  await chart.click({ position: { x: Math.floor(chartBox.width / 2), y: Math.floor(chartBox.height / 2) } });
  const selected = Number(await time.getAttribute('data-replay-time'));
  assert(selected > start + 10000);
  assert.equal(Number(await chart.locator('line').getAttribute('data-chart-cursor')), selected);
  assert(Number(await scrubber.inputValue()) === selected - start);
  assert.match(await timeline.textContent(), /Gap · last observed pose held/);
  await page.locator('.history-pane').evaluate((pane) => { pane.scrollTop = 0; });
  await page.screenshot({ path: path.join(folder, mobile ? 'mobile-analytics.png' : 'joint-analytics.png'), timeout: 120000 });
  if (mobile) {
    await press('Türkçe').click();
    await page.getByRole('button', { name: 'Veri kalitesi', exact: true }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Canlıya dön', exact: true }).click();
    await press('English').click();
    return;
  }

  await press('Events').click();
  await page.locator('.history-events li').first().waitFor();
  await page.getByLabel('Severity').selectOption('warning');
  const warningRows = await page.locator('.history-events li').count();
  assert(warningRows > 0);
  assert.equal(await page.locator('.history-events li[data-severity="info"]').count(), 0);
  await page.screenshot({ path: path.join(folder, 'event-timeline.png'), timeout: 120000 });
  await press('Data quality').click();
  await page.getByText('Source timestamp available', { exact: false }).first().waitFor();
  await page.screenshot({ path: path.join(folder, 'data-quality-dashboard.png'), timeout: 120000 });
  await press('Hide analysis panel').click();
  await page.getByRole('checkbox', { name: 'Model-calculated TCP path' }).check();
  await page.waitForFunction(() => {
    const scene = window.__platform().state.scene;
    return Boolean(scene.getObjectByName('history-tcp-current'));
  });
  await press('Stop').click();
  await step(false, 5);
  const trajectory = await page.evaluate(() => {
    const scene = window.__platform().state.scene;
    const group = scene.getObjectByName('history-tcp-trajectory');
    const marker = scene.getObjectByName('history-tcp-current');
    const tool = scene.getObjectByName('guide-ur10e-gripper').children.find((child) => child.isGroup && child.position.x === 0.16);
    return { total: group.children.length, sampleTime: marker.userData.time,
      error: marker.getWorldPosition(marker.position.clone()).distanceTo(tool.getWorldPosition(tool.position.clone())) };
  });
  assert.equal(trajectory.sampleTime, start);
  assert(trajectory.total <= 3 && trajectory.error < 1e-6, JSON.stringify(trajectory));
  await page.evaluate(() => {
    window.__trajectoryGeometry = window.__platform().state.scene.getObjectByName('history-tcp-trajectory').children[0].geometry;
    window.__trajectoryDisposed = false;
    window.__trajectoryGeometry.addEventListener('dispose', () => { window.__trajectoryDisposed = true; });
  });
  await page.getByRole('checkbox', { name: 'Model-calculated TCP path' }).uncheck();
  await page.waitForFunction(() => window.__trajectoryDisposed && !window.__platform().state.scene.getObjectByName('history-tcp-trajectory'));

  const inject = (offset, rail, joints) => page.evaluate(({ offset, rail, joints }) => {
    window.__historyTestTime ??= Date.now();
    window.__streams.at(-1).send({ timestamp: window.__historyTestTime + offset, ur10e: joints, ur10eRail: rail });
  }, { offset, rail, joints });
  await inject(0, 2.33, [45, 2, 3, 4, 5, 6]);
  assert(Math.abs((await sceneRail()) + 0.48) < 1e-6, 'Replay presentation should ignore incoming live rail updates');
  await press('Return to live').click();
  await page.waitForFunction(() => Math.abs(window.__platform().state.scene.getObjectByName('live-ur10e').position.z + 2.33) < 1e-6);

  await press('Session recorder').click();
  assert.equal(await press('Stop recording').isDisabled(), true);
  await press('Start recording').click();
  await inject(100, 2.10, [30, 2, 3, 4, 5, 6]);
  await inject(200, 2.30, [35, 2, 3, 4, 5, 6]);
  await inject(200, 99, [35, 2, 3, 4, 5, 6]);
  await inject(150, 99, [35, 2, 3, 4, 5, 6]);
  await inject(300, 99, [5]);
  await press('Stop recording').click();
  await press('Load recorded session').click();
  await page.waitForFunction(() => document.querySelector('.history-timeline')?.dataset.mode === 'recorded-session');
  assert.match(await timeline.textContent(), /2 samples/);
  assert.equal(await timeline.locator('.history-scrubber').getAttribute('max'), '100');
  await press('Session recorder').click();

  await page.getByText('Seek and export', { exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await press('Export JSON').click();
  const downloaded = await downloadPromise;
  const file = await downloaded.path();
  const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(payload.recordingKind, 'live-session');
  assert.equal(payload.sampleCount, 2);
  assert.equal(payload.analytics.series.find((series) => series.id === 'j1').mean, 32.5);
  assert.equal(payload.units.rail, 'm');
  await page.locator('.history-timeline input[type="file"]').setInputFiles(file);
  await page.getByText(/Imported recording · declared provenance/).waitFor();
  await page.waitForFunction(() => document.querySelector('.history-timeline')?.dataset.mode === 'replay');

  const stamp = new Date(payload.start + 70).toISOString();
  if (!(await page.getByRole('textbox', { name: 'Jump to UTC timestamp' }).isVisible())) {
    await page.getByText('Seek and export', { exact: true }).click();
  }
  await page.getByRole('textbox', { name: 'Jump to UTC timestamp' }).fill(stamp);
  await press('Jump').click();
  assert.equal(Number(await time.getAttribute('data-replay-time')), payload.start + 70);
  await press('Collapse timeline').click();
  assert.equal(await page.locator('.history-timeline').count(), 0);
  await press('History').click();
  assert.equal(Number(await time.getAttribute('data-replay-time')), payload.start + 70);
  assert.equal(await canvas.getAttribute('data-history-canvas'), 'original');
  await press('Return to live').click();
  await press('Collapse timeline').click();
}

module.exports = { checkHistory, openDemo };
