const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

async function openGraphics(page) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Camera controls').click();
  await button('Presentation and environment').click();
  const panel = page.locator('.factory-presentation');
  await panel.waitFor();
  return panel;
}

async function checkGraphics({ page, step, folder, mobile }) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  // Return to Walk start so all simulated lighting screenshots share the wide factory hall pose.
  await button('Camera controls').click();
  await button('Walk start').click();
  await step(false, 40);
  await step(true, 1);
  const panel = await openGraphics(page);
  const panelBox = await panel.boundingBox();
  const dockBox = await page.locator('.view-controls').boundingBox();
  const viewport = page.viewportSize();
  assert(panelBox && panelBox.height > 70 && panelBox.x >= 0 && panelBox.x + panelBox.width <= viewport.width + 1,
    'Presentation panel must render cleanly inside viewport: ' + JSON.stringify({ panelBox, viewport }));
  assert(dockBox && panelBox.y + panelBox.height <= dockBox.y + 1,
    'Presentation panel must sit above bottom dock: ' + JSON.stringify({ panelBox, dockBox }));
  assert.equal(await page.locator('.history-workspace').count(), 0, 'Opening presentation must close competing history workspace');
  const canvas = page.locator('.twin-render-surface canvas');
  await canvas.evaluate((node) => { node.dataset.presentationTest = 'original'; });
  const cameraPose = () => page.evaluate(() => {
    const { camera } = window.__platform().state;
    return [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov];
  });
  const before = await cameraPose();
  const lighting = page.getByLabel('Simulated lighting');
  const night1 = await page.evaluate(() => window.__platform().state.scene.getObjectByName('factory-shadow-key').intensity);
  for (const preset of mobile ? ['evening'] : ['daylight', 'overcast', 'evening', 'presentation']) {
    await lighting.selectOption(preset);
    await step(true, 3);
    await page.screenshot({ path: path.join(folder, (mobile ? 'mobile-' : '') + 'lighting-' + preset + '.png'), timeout: 120000 });
  }
  const night2 = await page.evaluate(() => window.__platform().state.scene.getObjectByName('factory-shadow-key').intensity);
  assert.notEqual(night2, night1);
  await lighting.selectOption('standard');
  await panel.getByText('Factory audio and XR', { exact: true }).click();
  await panel.getByLabel('Mute soundscape').check();
  await page.waitForFunction(() => [...document.querySelectorAll('audio')].filter(a => a.src.endsWith('.ogg')).every(a => a.volume === 0));
  await panel.getByLabel('Mute soundscape').uncheck();
  await panel.getByText('Factory audio and XR', { exact: true }).click();
  await button('Start presentation').click();
  assert.equal(await panel.isVisible(), true, 'Presentation panel must remain visible when Presentation Mode starts');
  assert.equal(await page.locator('.view-controls').isVisible(), false, 'Bottom dock must hide during Presentation Mode');
  await panel.getByLabel('Presentation camera').selectOption('monitoring');
  await step(false, 100);
  await step(true, 2);
  assert.equal(await page.locator('.twin-sidebar').isVisible(), false);
  assert.equal(await canvas.getAttribute('data-presentation-test'), 'original');
  await panel.getByLabel('Scenario description').check();
  await page.screenshot({ path: path.join(folder, mobile ? 'mobile-presentation.png' : 'presentation.png'), timeout: 120000 });
  if (!mobile) {
    await panel.getByText('Save viewport image', { exact: true }).click();
    assert.equal(await button('Download PNG').isDisabled(), true);
    await panel.getByLabel('I have permission to save this view').check();
    await panel.getByLabel('Include caption').check();
    const downloaded = page.waitForEvent('download');
    await button('Download PNG').click();
    await step(true, 2);
    const result = await downloaded;
    const data = fs.readFileSync(await result.path());
    assert.equal(data.subarray(1, 4).toString(), 'PNG');
    assert(data.length > 10000, 'The captured viewport should contain a rendered frame');
    await panel.getByText('Image saved locally.').waitFor();
  }
  await button('Exit presentation').click();
  await panel.waitFor({ state: 'detached' });
  await step(false, 3);
  assert.equal(await page.locator('.twin-sidebar').isVisible(), true);
  assert.equal(await page.locator('.view-controls').isVisible(), true);
  assert.equal(await canvas.getAttribute('data-presentation-test'), 'original');
  const restored = await cameraPose();
  assert(before.every((v, index) => Math.abs(restored[index] - v) < 0.001), JSON.stringify({ before, restored }));
  const buckets = await page.evaluate(() => {
    const scene = window.__platform().state.scene;
    let cabinets = 0;
    scene.traverse((object) => { if (object.isInstancedMesh && object.name === 'cabinet-server-units') cabinets++; });
    return {
      cabinets,
      warehouse: Boolean(scene.getObjectByName('warehouse-contact-shadows')?.isInstancedMesh),
      fence: ['guard-posts', 'guard-rails', 'guard-infill'].every((name) => scene.getObjectByName(name)?.isInstancedMesh),
    };
  });
  assert(buckets.cabinets >= 2 && buckets.warehouse && buckets.fence, JSON.stringify(buckets));
  console.log('Lighting, presentation, mix, camera restoration and instancing verified', JSON.stringify(buckets));
}
module.exports = { checkGraphics, openGraphics };
