const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLATFORM_PLAYWRIGHT || '../client/node_modules/playwright');
const origin = new URL(process.env.PLATFORM_ORIGIN || 'http://127.0.0.1:4174').origin;
const baseline = process.argv.includes('baseline');
const mobile = process.argv.includes('mobile');
const xr = process.argv.includes('xr');
const spatial = process.argv.includes('spatial');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLATFORM_BROWSER, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 960, height: 600 }, reducedMotion: 'reduce', serviceWorkers: 'block', isMobile: mobile, hasTouch: mobile });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (/VALIDATE_STATUS false|shader error|framebuffer is incomplete/i.test(msg.text())) errors.push(msg.text()); });
    await page.route(url => url.origin !== origin, route => route.abort());
    await page.addInitScript(() => {
      const roots = new Set();
      let id = 0;
      window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
        supportsFiber: true, inject: () => ++id, onCommitFiberRoot: (_, root) => roots.add(root), onCommitFiberUnmount() {},
      };
      window.__platform = () => {
        let state, composer;
        function visit(fiber) {
          if (!fiber) return;
          if (fiber.memoizedProps?.value?.composer?.inputBuffer) composer = fiber.memoizedProps.value.composer;
          if (fiber.stateNode?.name === 'cell-pickPlace') state = fiber.stateNode.__r3f?.root?.getState();
          visit(fiber.child); visit(fiber.sibling);
        }
        for (const root of roots) visit(root.current);
        return { state, composer };
      };
      // Stand-in for the existing SSE transport. No production data or commands.
      window.__streams = [];
      window.EventSource = class extends EventTarget {
        constructor(url) { super(); this.url = url; window.__streams.push(this); }
        close() { this.closed = true; }
        send(payload) { this.dispatchEvent(new MessageEvent('joint_states', { data: JSON.stringify(payload) })); }
      };
      const freeze = setInterval(() => {
        const { state } = window.__platform();
        if (!state) return;
        const elapsed = state.clock.elapsedTime;
        state.setFrameloop('never');
        state.clock.elapsedTime = elapsed;
        state.set({ setFrameloop: () => {} });
        clearInterval(freeze);
      }, 20);
    });
    await page.goto(origin + '/?lod=vr&vrstats=0' + (xr ? '&vremu=1' : ''), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const { state, composer } = window.__platform();
      const scene = state?.scene;
      return composer && scene?.environment && scene.getObjectByName('inspection-bus-body')
        && scene.getObjectByName('hall-floor') && scene.getObjectByName('factory-sign-asrlab');
    }, null, { polling: 200 });
    // Advance the actual scene deterministically without submitting intermediate frames.
    const step = (render = false) => page.evaluate(render => {
      const { state, composer } = window.__platform();
      const info = state.gl.info;
      const auto = info.autoReset, draw = state.gl.render, post = composer?.render;
      if (!state.scene.getObjectByName('hall-floor').material.envMap && render) state.advance(state.clock.elapsedTime + .04, false);
      if (!render) { state.gl.render = () => {}; if (composer) composer.render = () => {}; }
      info.autoReset = false;
      info.reset();
      const t0 = performance.now();
      for (let i = 0; i < (render ? 1 : 35); i++) state.advance(state.clock.elapsedTime + .06, false);
      if (render) state.gl.getContext().finish();
      const submissionMs = performance.now() - t0;
      info.autoReset = auto; state.gl.render = draw; if (composer) composer.render = post;
      const assets = performance.getEntriesByType('resource');
      return { eye: state.camera.position.toArray(), calls: info.render.calls, triangles: info.render.triangles,
        geometries: info.memory.geometries, textures: info.memory.textures, submissionMs,
        transferBytes: assets.reduce((sum, entry) => sum + entry.transferSize, 0), readyMs: performance.now() };
    }, render);
    await step(true);
    await page.locator('.scene-loading').waitFor({ state: 'hidden' });
    const opening = await step(true);
    console.log(JSON.stringify({ label: baseline ? 'baseline' : mobile ? 'mobile' : 'updated', ...opening }));
    const folder = path.resolve(__dirname, spatial ? '../artifacts/platform-phase-2' : '../artifacts/platform-first-phase');
    fs.mkdirSync(folder, { recursive: true });
    if (!xr) await page.screenshot({ path: path.join(folder, baseline ? 'baseline.png' : mobile ? 'mobile.png' : 'desktop.png'), timeout: 120000 });
    if (baseline) return;
    const btn = name => page.getByRole('button', { name, exact: true });
    assert.equal(await btn('Walk').getAttribute('aria-pressed'), 'true');
    assert(Math.abs(opening.eye[1] - 1.75) < .01);
    await btn('Camera controls').click();
    if (xr) {
      await btn('Enter VR').click();
      await page.locator('.visitor-name-join').click();
      await page.waitForFunction(() => window.__platform().state.gl.xr.isPresenting, null, { polling: 250 });
      assert.deepEqual(errors, []);
      if (spatial) {
        const xrState = await page.evaluate(() => {
          const { state, composer } = window.__platform();
          return { presenting: state.gl.xr.isPresenting, postProcessing: Boolean(composer), shadowResolution: state.scene.getObjectByName('factory-shadow-key').shadow.mapSize.x };
        });
        assert(xrState.presenting && !xrState.postProcessing);
        fs.writeFileSync(path.join(folder, 'webxr.json'), JSON.stringify(xrState, null, 2));
      }
      console.log('XR emulation entry verified');
      return;
    }
    await page.getByRole('group', { name: 'Viewing angles' }).getByRole('button', { name: 'Overview', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.view-walk')?.getAttribute('aria-pressed') === 'false');
    const overview = await step();
    assert(overview.eye[1] > 2.5, JSON.stringify(overview.eye));
    await btn('Walk').click();
    await step();
    assert.equal(await btn('Walk').getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => window.__streams[0].dispatchEvent(new Event('open')));
    await page.locator('.live-badge[data-status="unavailable"]').waitFor();
    await page.evaluate(() => window.__streams[0].send({ timestamp: Date.now() - 20000, ur10e: [5, 1, 2, 3, 4, 5], ur10eRail: 1.12 }));
    await page.locator('.live-badge[data-status="stale"]').waitFor();
    await page.evaluate(() => window.__streams[0].send({ timestamp: Date.now(), ur10e: [15, 1, 2, 3, 4, 5], ur10eRail: 1.25 }));
    await page.locator('.live-badge[data-status="live"]').waitFor();
    await btn('Robot monitoring').click();
    await btn('Assets').click();
    await page.getByRole('searchbox').fill('UR10e');
    if (mobile) await page.screenshot({ path: path.join(folder, 'mobile-explorer.png'), timeout: 120000 });
    await btn('UR10e').click();
    await page.getByRole('heading', { name: 'UR10e', exact: true }).waitFor();
    assert(await page.getByText('MongoDB via SSE', { exact: true }).count() > 0);
    assert.equal(await btn('Robot monitoring').getAttribute('aria-expanded'), String(!mobile));
    if (mobile) {
      const sidebar = await btn('Robot monitoring').boundingBox();
      const card = await page.locator('.robot-info').boundingBox();
      assert(card.y >= sidebar.y + sidebar.height);
    }
    await step(true);
    await page.screenshot({ path: path.join(folder, mobile ? 'mobile-assets.png' : 'desktop-assets.png'), timeout: 120000 });
    if (await btn('Focus camera').count() === 1) {
      await btn('Focus camera').click();
      const focus = await step();
      assert.notDeepEqual(focus.eye, opening.eye);
      assert.equal(await page.evaluate(() => window.__platform().state.scene.getObjectByName('selected-asset-marker')?.visible), true);
    }
    assert.deepEqual(errors, []);
    console.log('Walk, camera, telemetry states and asset selection passed');
    if (!spatial) return;
    if (!mobile) await btn('Robot monitoring').click();
    await btn('Factory map').click();
    const map = page.locator('.spatial-map');
    await map.waitFor();
    await step();
    await map.locator('.map-cell').first().waitFor();
    assert.equal(await map.locator('.map-cell').count(), 6);
    assert.equal(await map.locator('.map-asset').count(), 24);
    assert.equal(await map.getByRole('button', { name: 'UR10e', exact: true }).getAttribute('aria-pressed'), 'true');
    await step(true);
    await page.screenshot({ path: path.join(folder, mobile ? 'mobile-map.png' : 'minimap.png') });
    await map.getByRole('button', { name: /bus inspection/i }).last().click();
    await map.getByRole('button', { name: 'Focus camera', exact: true }).click();
    await step();
    const focused = await page.evaluate(() => window.__platform().state.camera.position.toArray());
    assert.notDeepEqual(focused, opening.eye);
    await map.getByRole('button', { name: 'Close map' }).click();
    await btn('Camera controls').click();
    await btn('Orthographic top').click();
    await page.waitForFunction(() => window.__platform().state.camera.isOrthographicCamera === true);
    await step();
    assert(await page.evaluate(() => window.__platform().state.scene.getObjectByName('factory-shell').children[0].children.some(() => true)));
    await btn('Engineering view').click();
    const engineering = page.locator('.spatial-engineering');
    await engineering.waitFor();
    await engineering.getByRole('button', { name: 'Measure', exact: true }).click();
    await step();
    const canvas = await page.locator('.twin-render-surface canvas').boundingBox();
    const x = mobile ? 350 : 600;
    await page.mouse.click(canvas.x + x, canvas.y + canvas.height * .55);
    await page.mouse.click(canvas.x + x + 22, canvas.y + canvas.height * .62);
    const result = engineering.getByLabel('Measurement result');
    await result.waitFor({ timeout: 12000 });
    assert.match(await result.textContent(), /Horizontal.*Vertical/);
    await step(true);
    await page.screenshot({ path: path.join(folder, mobile ? 'mobile-measurement.png' : 'measurement.png') });
    await engineering.getByRole('button', { name: 'Clear all', exact: false }).click();
    await engineering.getByRole('button', { name: 'Exit measure', exact: true }).click();
    if (mobile) {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      assert.deepEqual(errors, []);
      console.log('Mobile minimap, workcell focus and spatial measurement passed');
      return;
    }
    await btn('Camera controls').click();
    await btn('Focus selected workcell').click();
    await step();
    const originalClipping = await page.evaluate(() => window.__platform().state.gl.localClippingEnabled);
    await engineering.getByRole('button', { name: 'Isolate workcell' }).click();
    await step();
    await engineering.getByRole('button', { name: 'X-Ray', exact: true }).click();
    await step();
    const cadStyle = () => page.evaluate(() => {
      const { scene, gl } = window.__platform().state;
      let visibleMaterials = 0, xray = 0, clipped = 0;
      scene.getObjectByName('inspection-bus-body').traverse(object => {
        if (!object.isMesh || !object.layers.mask || !object.material) return;
        visibleMaterials++;
        if (object.material.transparent && object.material.opacity < 0.4) xray++;
        if (object.material.clippingPlanes?.length) clipped++;
      });
      return { visibleMaterials, xray, clipped, clippingEnabled: gl.localClippingEnabled };
    });
    assert((await cadStyle()).xray > 0);
    await step(true);
    await page.screenshot({ path: path.join(folder, 'xray.png') });
    await engineering.getByRole('checkbox', { name: 'Enable section plane' }).check();
    await engineering.getByRole('combobox', { name: 'Section axis' }).selectOption('y');
    await engineering.getByRole('slider', { name: 'Section position' }).fill('2.35');
    await step();
    assert((await cadStyle()).clipped > 0);
    await step(true);
    await page.screenshot({ path: path.join(folder, 'section.png') });
    await engineering.getByRole('button', { name: 'Close engineering' }).click();
    await step();
    assert.deepEqual(await cadStyle(), { visibleMaterials: (await cadStyle()).visibleMaterials, xray: 0, clipped: 0, clippingEnabled: originalClipping });
    await btn('Camera controls').click();
    await btn('Walk start').click();
    await step();
    await page.waitForFunction(() => document.querySelector('.view-walk').getAttribute('aria-pressed') === 'true');
    await btn('Camera controls').click();
    await btn('Quality and diagnostics').click();
    const diagnostics = page.locator('.spatial-diagnostics');
    await diagnostics.waitFor();
    await diagnostics.getByLabel('Quality preset').selectOption('performance');
    await step();
    assert.equal(await page.evaluate(() => localStorage.getItem('matisse-render-quality')), 'performance');
    assert.equal(await page.evaluate(() => Boolean(window.__platform().composer)), false);
    await step(true);
    await page.screenshot({ path: path.join(folder, 'quality-performance.png') });
    await diagnostics.getByLabel('Quality preset').selectOption('balanced');
    await step();
    assert(await page.evaluate(() => Boolean(window.__platform().composer)));
    await step(true);
    await page.screenshot({ path: path.join(folder, 'quality-balanced.png') });
    await diagnostics.getByRole('button', { name: 'Close diagnostics' }).click();
    await btn('Guided tour').click();
    await page.locator('.guide-tour').waitFor();
    await step();
    assert.deepEqual(errors, []);
    console.log('Minimap, workcell focus, section, restoration, projection, measurement, quality and guide passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
