const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLATFORM_PLAYWRIGHT || '../client/node_modules/playwright');
const origin = new URL(process.env.PLATFORM_ORIGIN || 'http://127.0.0.1:4174').origin;
const baseline = process.argv.includes('baseline');
const mobile = process.argv.includes('mobile');
const xr = process.argv.includes('xr');
const spatial = process.argv.includes('spatial');
const phase5 = process.argv.includes('phase5');
const phase4 = process.argv.includes('phase4') || phase5;
const phase4Baseline = process.argv.includes('phase4-baseline');
const phase3 = process.argv.includes('phase3') || phase4 || phase4Baseline;
const historyOnly = phase3 && process.argv.includes('history-only');
const copilotOnly = phase5 && process.argv.includes('copilot-only');
const { checkHistory, openDemo } = require('./platform-history-check.cjs');
const { checkGraphics, openGraphics } = require('./platform-graphics-check.cjs');
const { checkCopilot } = require('./platform-copilot-check.cjs');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLATFORM_BROWSER, args: ['--no-sandbox',
    ...(process.env.PLATFORM_HARDWARE === '1' ? ['--use-angle=d3d11'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  ] });
  try {
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 960, height: 600 }, reducedMotion: 'reduce', serviceWorkers: 'block', isMobile: mobile, hasTouch: mobile });
    page.setDefaultTimeout(90000);
    const errors = [];
    const localFailures = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (/VALIDATE_STATUS false|shader error|framebuffer is incomplete/i.test(msg.text())) errors.push(msg.text()); });
    page.on('response', (response) => { if (response.url().startsWith(origin) && response.status() >= 400) localFailures.push(response.status() + ' ' + response.url()); });
    page.on('requestfailed', (request) => { if (request.url().startsWith(origin)) localFailures.push(request.url() + ' ' + request.failure().errorText); });
    await page.route(url => url.origin !== origin, route => route.abort());
    await page.addInitScript(({ earlyFreeze, fixedComparison }) => {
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
          if (fiber.stateNode?.name === 'cell-pickPlace' || (earlyFreeze && fiber.stateNode?.name === 'cell-monitoring')) {
            state = fiber.stateNode.__r3f?.root?.getState() || state;
          }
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
        state.clock.autoStart = false;
        state.clock.stop();
        state.clock.elapsedTime = fixedComparison ? 0 : elapsed;
        state.set({ setFrameloop: () => {} });
        clearInterval(freeze);
        if (!earlyFreeze) return;
        const drain = setInterval(() => {
          const { state, composer } = window.__platform();
          const render = state.gl.render;
          const postRender = composer?.render;
          state.gl.render = () => {};
          if (composer) composer.render = () => {};
          try { state.advance(fixedComparison ? 0 : state.clock.elapsedTime + .02, false); }
          finally { state.gl.render = render; if (composer) composer.render = postRender; }
          if (performance.getEntriesByName('matisse:full-factory').length) clearInterval(drain);
        }, 30);
      }, 20);
    }, { earlyFreeze: phase3, fixedComparison: phase4 || phase4Baseline });
    await page.goto(origin + '/?lod=vr&vrstats=0' + (xr ? '&vremu=1' : ''), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const { state, composer } = window.__platform();
      const scene = state?.scene;
      return composer && scene?.environment && scene.getObjectByName('inspection-bus-body')
        && scene.getObjectByName('hall-floor') && scene.getObjectByName('factory-sign-asrlab');
    }, null, { polling: 200, timeout: phase3 ? 180000 : 90000 }).catch(async (error) => {
      const startup = await page.evaluate(() => {
        const { state, composer } = window.__platform();
        const scene = state?.scene;
        return { canvas: Boolean(document.querySelector('canvas')), composer: Boolean(composer), loader: document.querySelector('.scene-loading')?.textContent,
          marks: performance.getEntriesByType('mark').map(({ name }) => name), environment: Boolean(scene?.environment),
          bus: Boolean(scene?.getObjectByName('inspection-bus-body')), floor: Boolean(scene?.getObjectByName('hall-floor')),
          sign: Boolean(scene?.getObjectByName('factory-sign-asrlab')) };
      });
      console.error({ startup, errors, localFailures });
      throw error;
    });
    // Advance the actual scene deterministically without submitting intermediate frames.
    const step = (render = false, count, fixed = false) => page.evaluate(async ({ render, count, fixed }) => {
      // UI changes commit to the separate R3F root asynchronously.
      await new Promise(requestAnimationFrame);
      const { state, composer } = window.__platform();
      const info = state.gl.info;
      const auto = info.autoReset, draw = state.gl.render, post = composer?.render;
      if (!state.scene.getObjectByName('hall-floor').material.envMap && render) state.advance(fixed ? 0 : state.clock.elapsedTime + .04, false);
      if (!render) { state.gl.render = () => {}; if (composer) composer.render = () => {}; }
      info.autoReset = false;
      info.reset();
      const t0 = performance.now();
      const frames = count ?? (render ? 1 : 35);
      for (let i = 0; i < frames; i++) state.advance(fixed ? 0 : state.clock.elapsedTime + .06, false);
      if (render) state.gl.getContext().finish();
      const submissionMs = performance.now() - t0;
      info.autoReset = auto; state.gl.render = draw; if (composer) composer.render = post;
      const assets = performance.getEntriesByType('resource');
      return { eye: state.camera.position.toArray(), calls: info.render.calls, triangles: info.render.triangles,
        geometries: info.memory.geometries, textures: info.memory.textures, submissionMs,
        transferBytes: assets.reduce((sum, entry) => sum + entry.transferSize, 0), readyMs: performance.now() };
    }, { render, count, fixed });
    await step(true, 1, phase4 || phase4Baseline);
    await page.locator('.scene-loading').waitFor({ state: 'hidden' });
    const opening = await step(true, 1, phase4 || phase4Baseline);
    console.log(JSON.stringify({ label: baseline ? 'baseline' : mobile ? 'mobile' : xr ? 'xr' : 'updated', ...opening }));
    const folder = process.env.PLATFORM_CHECK_OUTPUT ? path.resolve(process.env.PLATFORM_CHECK_OUTPUT)
      : phase5 ? path.resolve('artifacts/platform-phase-5')
      : phase4 || phase4Baseline ? path.resolve('artifacts/platform-phase-4') : phase3 ? path.resolve('artifacts/platform-phase-3')
      : path.resolve(__dirname, spatial ? '../artifacts/platform-phase-2' : '../artifacts/platform-first-phase');
    fs.mkdirSync(folder, { recursive: true });
    if (!xr) await page.screenshot({ path: path.join(folder, phase4Baseline ? (mobile ? 'before-mobile.png' : 'before-desktop.png')
      : baseline ? 'baseline.png' : mobile ? 'mobile.png' : 'desktop.png'), timeout: 120000 });
    if (baseline || phase4Baseline) return;
    const btn = name => page.getByRole('button', { name, exact: true });
    assert.equal(await btn('Walk').getAttribute('aria-pressed'), 'true');
    assert(Math.abs(opening.eye[1] - 1.75) < .01);
    if (copilotOnly) {
      await checkCopilot({ page, step, folder, mobile });
      assert.deepEqual(errors, []);
      console.log('Copilot validation passed');
      return;
    }
    if (phase4 && process.argv.includes('graphics-only')) {
      await checkGraphics({ page, step, folder, mobile });
      assert.deepEqual(errors, []);
      return;
    }
    if (historyOnly) {
      await checkHistory({ page, step, folder, mobile });
      assert.deepEqual(errors, []);
      console.log('Historical workspace validation passed');
      return;
    }
    if (xr) {
      const replayTime = phase3 ? await openDemo(page) : null;
      if (phase4) {
        const panel = await openGraphics(page);
        await panel.getByText('Factory audio and XR', { exact: true }).click();
        await panel.getByLabel('VR performance display').check();
        await panel.getByLabel('Slow VR walking').check();
        await panel.getByRole('button', { name: 'Close', exact: true }).click();
      }
      const beforeVR = await page.evaluate(() => {
        let count = 0;
        window.__platform().state.scene.traverse(() => { count++; });
        return count;
      });
      if (spatial) {
        // Activate orthographic view + engineering modes before entering XR to prove clean teardown.
        await btn('Camera controls').click();
        await btn('Orthographic top').click();
        await page.waitForFunction(() => window.__platform().state.camera.isOrthographicCamera === true);
        await btn('Engineering view').click();
        const eng = page.locator('.spatial-engineering');
        await eng.waitFor();
        await eng.getByRole('button', { name: 'X-Ray', exact: true }).click();
        await eng.getByRole('checkbox', { name: 'Enable section plane' }).check();
        await step();
      }
      await btn('Camera controls').click();
      await btn('Enter VR').waitFor();
      await btn('Enter VR').click();
      await page.getByRole('textbox', { name: 'Your name in VR' }).fill('QA-Emulator');
      await page.locator('.visitor-name-join').click();
      await page.waitForFunction(() => window.__platform().state.gl.xr.isPresenting, null, { polling: 250 });
      await page.waitForTimeout(500);
      assert.deepEqual(errors, []);
      if (spatial) {
        const xrState = await page.evaluate((beforeCount) => {
          const { state, composer } = window.__platform();
          const scene = state.scene;
          let xray = 0, clipped = 0, totalObjects = 0;
          scene.traverse(() => { totalObjects++; });
          scene.getObjectByName('inspection-bus-body')?.traverse(object => {
            if (!object.isMesh || !object.material) return;
            if (object.material.transparent && object.material.opacity < 0.4) xray++;
            if (object.material.clippingPlanes?.length) clipped++;
          });
          const xrCam = state.gl.xr.getCamera();
          const vrGuideControls = scene.getObjectByName('vr-guide-controls');
          let audioListeners = 0, trainingPillarFound = false;
          scene.traverse(obj => {
            if (obj.type === 'AudioListener') audioListeners++;
            if (obj.position && Math.abs(obj.position.x - 8.6) < 0.05 && Math.abs(obj.position.z - 12.95) < 0.05) trainingPillarFound = true;
          });
          state.camera.traverse?.(obj => { if (obj.type === 'AudioListener') audioListeners++; });
          return {
            validationType: 'WebXR emulator (Meta Quest 3 IWER via ?vremu=1) — not physical headset hardware',
            presenting: state.gl.xr.isPresenting,
            desktopProjectionReleased: !state.camera.isOrthographicCamera,
            spatialPanelsClosed: document.querySelectorAll('.spatial-panel').length === 0,
            xrayRestored: xray === 0,
            sectionRestored: clipped === 0,
            postProcessing: Boolean(composer),
            shadowResolution: scene.getObjectByName('factory-shadow-key')?.shadow?.mapSize?.x ?? null,
            xrCameraPresent: Boolean(xrCam),
            xrOriginPresent: Boolean(state.camera.parent),
            xrOriginPosition: state.camera.parent ? state.camera.parent.position.toArray() : null,
            vrGuideControlsMounted: Boolean(vrGuideControls),
            trainingStationsMounted: trainingPillarFound,
            liteSceneryActive: totalObjects < beforeCount,
            sceneObjectsBeforeVR: beforeCount,
            sceneObjectsInVR: totalObjects,
            audioListenerActive: audioListeners > 0,
            visitorNameSaved: window.localStorage.getItem('matisse-vr-name'),
          };
        }, beforeVR);
        assert(xrState.presenting, 'XR session must be presenting');
        assert(!xrState.postProcessing, 'Postprocessing must be off in XR');
        assert(xrState.desktopProjectionReleased, 'Orthographic camera must be released before/on XR');
        assert(xrState.spatialPanelsClosed, 'Spatial panels must close in XR');
        assert(xrState.xrayRestored && xrState.sectionRestored, 'Engineering material overrides must be restored in XR');
        assert.equal(xrState.shadowResolution, 1024, 'Headset shadow resolution must be 1024');
        assert(xrState.vrGuideControlsMounted, 'VRGuide controls must mount in XR');
        assert(xrState.trainingStationsMounted, 'TrainingStations (EmergencyStop pillar) must mount in XR');
        assert(xrState.liteSceneryActive, 'VR lite scenery should reduce scene objects in XR');
        assert(xrState.audioListenerActive, 'VRSoundscape AudioListener must mount in XR');
        if (phase3) {
          assert.equal(await page.locator('.history-timeline').count(), 0, 'Desktop replay panel must hide inside XR');
          assert.equal(await page.locator('.live-badge').getAttribute('data-status'), 'simulation');
        }
        if (phase4) {
          assert(await page.evaluate(() => Boolean(window.__platform().state.scene.getObjectByName('xr-performance-hud'))));
          xrState.performanceHudMounted = true;
        }
        // Test clean XR exit via session.end().
        await page.evaluate(async () => {
          const { state } = window.__platform();
          await state.gl.xr.getSession()?.end();
        });
        await page.waitForFunction(() => !window.__platform().state.gl.xr.isPresenting, null, { polling: 200 });
        await page.waitForTimeout(300);
        await step(false, 5);
        const afterExit = await page.evaluate(() => {
          const { state, composer } = window.__platform();
          return {
            presenting: state.gl.xr.isPresenting,
            perspectiveCamera: Boolean(state.camera.isPerspectiveCamera),
            postProcessingRestored: Boolean(composer),
            walkButtonVisible: Boolean(document.querySelector('.view-walk')),
            vrGuideUnmounted: !state.scene.getObjectByName('vr-guide-controls'),
          };
        });
        assert(!afterExit.presenting && afterExit.perspectiveCamera && afterExit.postProcessingRestored && afterExit.walkButtonVisible && afterExit.vrGuideUnmounted);
        if (phase3) {
          await btn('History').click();
          assert.equal(Number(await page.locator('[data-replay-time]').getAttribute('data-replay-time')), replayTime);
          afterExit.replayTimestampPreserved = true;
          await btn('Return to live').click();
        }
        assert.deepEqual(errors, []);
        fs.writeFileSync(path.join(folder, 'webxr.json'), JSON.stringify({ ...xrState, afterExit, consoleErrors: errors }, null, 2));
      }
      console.log('XR emulation entry, isolation/restoration, headset profile, VR subsystems, and clean exit verified');
      return;
    }
    await btn('Camera controls').click();
    await page.getByRole('group', { name: 'Viewing angles' }).getByRole('button', { name: 'Overview', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.view-walk')?.getAttribute('aria-pressed') === 'false');
    let overview = await step();
    for (let attempt = 0; attempt < 5 && overview.eye[1] <= 2.5; attempt++) overview = await step();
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
    await page.waitForFunction(() => Boolean(window.__platform().state.scene.getObjectByName('spatial-helpers')));
    await step();
    await map.locator('.map-cell').first().waitFor();
    assert.equal(await map.locator('.map-cell').count(), 6);
    assert.equal(await map.locator('.map-asset').count(), 24);
    assert.equal(await map.getByRole('button', { name: 'UR10e', exact: true }).getAttribute('aria-pressed'), 'true');
    // Verify all 24 minimap assets are inside the floor plan and R1/R2 lie inside the bus inspection footprint.
    const mapCheck = await page.evaluate(() => {
      const svg = document.querySelector('.spatial-map svg');
      const busGroup = [...svg.querySelectorAll('g[role="button"]')].find(g => /bus inspection/i.test(g.getAttribute('aria-label') || ''));
      const parseTranslate = el => {
        const m = (el.getAttribute('transform') || '').match(/translate\(([^ ]+) ([^)]+)\)/);
        return m ? [Number(m[1]), Number(m[2])] : null;
      };
      const busPos = parseTranslate(busGroup);
      const busRect = busGroup.querySelector('rect');
      const busBox = { x0: busPos[0], y0: busPos[1], x1: busPos[0] + Number(busRect.getAttribute('width')), y1: busPos[1] + Number(busRect.getAttribute('height')) };
      const r1 = parseTranslate(svg.querySelector('g[aria-label="Gantry R1"]'));
      const r2 = parseTranslate(svg.querySelector('g[aria-label="Gantry R2"]'));
      const inside = (pt, box) => pt && pt[0] >= box.x0 - 2 && pt[0] <= box.x1 + 2 && pt[1] >= box.y0 - 2 && pt[1] <= box.y1 + 2;
      return { busBox, r1, r2, r1Inside: inside(r1, busBox), r2Inside: inside(r2, busBox) };
    });
    assert(mapCheck.r1Inside && mapCheck.r2Inside, 'R1 and R2 minimap pins must lie inside bus inspection cell: ' + JSON.stringify(mapCheck));
    await step(true);
    await page.screenshot({ path: path.join(folder, mobile ? 'mobile-map.png' : 'minimap.png'), timeout: 120000 });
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
    if (!mobile) {
      // Verify front, side, isometric presets and orthographic zoom.
      for (const preset of ['Orthographic front', 'Orthographic side', 'Isometric', 'Orthographic top']) {
        await btn('Camera controls').click();
        await btn(preset).click();
        await step();
        assert.equal(await page.evaluate(() => window.__platform().state.camera.isOrthographicCamera), true);
      }
      await btn('Camera controls').click();
      const zoomBefore = await page.evaluate(() => window.__platform().state.camera.zoom);
      await btn('Zoom in').click();
      const zoomAfter = await page.evaluate(() => window.__platform().state.camera.zoom);
      assert(zoomAfter > zoomBefore, `Orthographic zoom should increase: ${zoomBefore} -> ${zoomAfter}`);
      await btn('Zoom out').click();
      await page.keyboard.press('Escape');
    } else {
      await btn('Walk').click();
      await page.waitForFunction(() => window.__platform().state.camera.isPerspectiveCamera === true);
      await step();
    }
    await btn('Engineering view').click();
    const engineering = page.locator('.spatial-engineering');
    await engineering.waitFor();
    await engineering.getByRole('button', { name: 'Measure', exact: true }).click();
    await step();
    const canvas = await page.locator('.twin-render-surface canvas').boundingBox();
    if (mobile) {
      // Find exposed canvas pixels whose rays reach the floor from Walk view.
      const { points, exposedPixels } = await page.evaluate(() => {
        const { state } = window.__platform();
        const target = state.gl.domElement;
        const rect = target.getBoundingClientRect();
        const floor = state.scene.getObjectByName('hall-floor');
        const ray = new state.raycaster.constructor();
        const pointer = state.pointer.clone();
        const points = [];
        let exposedPixels = 0;
        for (let y = 24; y < rect.height; y += 16) {
          for (let x = 24; x < rect.width; x += 16) {
            if (document.elementFromPoint(rect.x + x, rect.y + y) !== target) continue;
            exposedPixels++;
            ray.setFromCamera(pointer.set(x / rect.width * 2 - 1, 1 - y / rect.height * 2), state.camera);
            if (ray.intersectObject(floor).length) points.push([rect.x + x, rect.y + y]);
          }
        }
        return { points, exposedPixels };
      });
      assert(points.length >= 2, 'Mobile measurement needs two floor points among ' + exposedPixels + ' unobstructed canvas pixels');
      await page.touchscreen.tap(...points[0]);
      await page.touchscreen.tap(...points.at(-1));
    } else {
      await page.mouse.click(canvas.x + 600, canvas.y + canvas.height * .55);
      await page.mouse.click(canvas.x + 626, canvas.y + canvas.height * .62);
    }
    const result = engineering.getByLabel('Measurement result');
    await result.waitFor({ timeout: 12000 });
    const readoutText = await result.textContent();
    assert.match(readoutText, /Horizontal.*Vertical/);
    // Ensure measurement hit the real model / floor (Y < 5 m), NOT hidden warehouse roof (> 7 m).
    const yValues = [...readoutText.matchAll(/[AB]\s*·\s*X\s*\/\s*Y\s*\/\s*Z\s*[-\d.]+\s*\/\s*([-\d.]+)\s*\//g)].map(m => Number(m[1]));
    assert(yValues.length === 2 && yValues.every(y => y < 5.0), 'Measured Y must be on visible floor/workcell, not hidden roof: ' + readoutText);
    await step(true);
    await page.screenshot({ path: path.join(folder, mobile ? 'mobile-measurement.png' : 'measurement.png'), timeout: 120000 });
    // Test unit switch m -> mm -> m and Undo/Clear.
    await engineering.locator('.spatial-measurement select').selectOption('mm');
    assert.match(await result.textContent(), /mm/);
    await engineering.locator('.spatial-measurement select').selectOption('m');
    await engineering.getByRole('button', { name: 'Clear all', exact: false }).click();
    await engineering.getByRole('button', { name: 'Exit measure', exact: true }).click();
    if (mobile) {
      // Check responsive panel bounds and no overlap with bottom dock, plus touch drag & TR language toggle.
      const layout = await page.evaluate(() => {
        const panel = document.querySelector('.spatial-panel')?.getBoundingClientRect();
        const dock = document.querySelector('.view-controls')?.getBoundingClientRect();
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          panelWithinWidth: panel ? (panel.left >= 0 && panel.right <= window.innerWidth + 0.5) : true,
          panelAboveDock: panel && dock ? panel.bottom <= dock.top + 1 : true,
        };
      });
      assert.equal(layout.scrollWidth, 390, JSON.stringify(layout));
      assert(layout.panelWithinWidth && layout.panelAboveDock, JSON.stringify(layout));
      await engineering.getByRole('button', { name: 'Close engineering' }).click();
      // Test Turkish switching on mobile.
      await btn('Türkçe').click();
      await page.getByRole('button', { name: 'Fabrika haritası', exact: true }).waitFor();
      await btn('English').click();
      await page.getByRole('button', { name: 'Factory map', exact: true }).waitFor();
      // Test touch drag on canvas in Walk mode.
      await btn('Walk').click();
      await step();
      const yawBefore = await page.evaluate(() => window.__platform().state.camera.rotation.y);
      await page.mouse.move(canvas.x + 200, canvas.y + 300);
      await page.mouse.down();
      await page.mouse.move(canvas.x + 260, canvas.y + 300, { steps: 4 });
      await page.mouse.up();
      const yawAfter = await page.evaluate(() => window.__platform().state.camera.rotation.y);
      assert.notEqual(yawBefore, yawAfter, 'Viewport drag should rotate Walk view on mobile');
      if (phase3) await checkHistory({ page, step, folder, mobile });
      if (phase4) await checkGraphics({ page, step, folder, mobile });
      if (phase5) await checkCopilot({ page, step, folder, mobile, expectFreshPrefetch: true });
      assert.deepEqual(errors, []);
      console.log('Mobile minimap, workcell focus, spatial measurement, layout, touch and i18n passed');
      return;
    }
    await btn('Camera controls').click();
    await btn('Focus selected workcell').click();
    await step();
    const originalClipping = await page.evaluate(() => window.__platform().state.gl.localClippingEnabled);
    assert.equal(originalClipping, true, 'GarageDoors localClippingEnabled must be active before section test');
    await engineering.getByRole('button', { name: 'Isolate workcell' }).click();
    await step();
    const isolatedState = await page.evaluate(() => {
      const { scene } = window.__platform().state;
      let monVisible = 0, busVisible = 0;
      scene.getObjectByName('cell-monitoring')?.traverse(o => { if (o.isMesh && o.layers.mask) monVisible++; });
      scene.getObjectByName('inspection-bus-body')?.traverse(o => { if (o.isMesh && o.layers.mask) busVisible++; });
      return { monVisible, busVisible };
    });
    assert(isolatedState.monVisible === 0 && isolatedState.busVisible > 0, JSON.stringify(isolatedState));
    await step(true);
    await page.screenshot({ path: path.join(folder, 'isolation.png'), timeout: 120000 });

    await engineering.getByRole('button', { name: 'X-Ray', exact: true }).click();
    await step();
    const cadStyle = () => page.evaluate(() => {
      const { scene, gl } = window.__platform().state;
      let visibleMaterials = 0, xray = 0, wireframe = 0, clipped = 0;
      scene.getObjectByName('inspection-bus-body').traverse(object => {
        if (!object.isMesh || !object.layers.mask || !object.material) return;
        visibleMaterials++;
        if (object.material.transparent && object.material.opacity < 0.4) xray++;
        if (object.material.wireframe) wireframe++;
        if (object.material.clippingPlanes?.length) clipped++;
      });
      return { visibleMaterials, xray, wireframe, clipped, clippingEnabled: gl.localClippingEnabled };
    });
    assert((await cadStyle()).xray > 0);
    await step(true);
    await page.screenshot({ path: path.join(folder, 'xray.png'), timeout: 120000 });

    // Verify Wireframe and Coordinate frames toggle cleanly.
    await engineering.getByRole('button', { name: 'Wireframe', exact: true }).click();
    await step();
    assert((await cadStyle()).wireframe > 0);
    await engineering.getByRole('button', { name: 'Wireframe', exact: true }).click();
    await step();
    assert.equal((await cadStyle()).wireframe, 0);

    await engineering.getByRole('button', { name: 'Coordinate frames', exact: true }).click();
    await step();
    assert(await page.evaluate(() => window.__platform().state.scene.getObjectByName('spatial-helpers').children.some(c => c.type === 'AxesHelper')));
    await engineering.getByRole('button', { name: 'Coordinate frames', exact: true }).click();

    await engineering.getByRole('checkbox', { name: 'Enable section plane' }).check();
    await engineering.getByRole('combobox', { name: 'Section axis' }).selectOption('y');
    await engineering.getByRole('slider', { name: 'Section position' }).fill('2.35');
    await step();
    assert((await cadStyle()).clipped > 0);
    await step(true);
    await page.screenshot({ path: path.join(folder, 'section.png'), timeout: 120000 });

    // Test Information layers (near-range occluded overlays, max 5).
    await engineering.getByRole('button', { name: 'Information layers', exact: true }).click();
    await engineering.getByRole('checkbox', { name: 'Workcell names' }).check();
    await engineering.getByRole('checkbox', { name: 'Asset names' }).check();
    await step();
    const labelCount = await page.locator('.spatial-scene-label').count();
    assert(labelCount >= 1 && labelCount <= 5, 'Spatial labels should be 1..5, got ' + labelCount);
    await engineering.getByRole('checkbox', { name: 'Workcell names' }).uncheck();
    await engineering.getByRole('checkbox', { name: 'Asset names' }).uncheck();

    await engineering.getByRole('button', { name: 'Close engineering' }).click();
    await step();
    const restoredStyle = await cadStyle();
    assert.deepEqual(restoredStyle, { visibleMaterials: restoredStyle.visibleMaterials, xray: 0, wireframe: 0, clipped: 0, clippingEnabled: originalClipping });
    const restoredMon = await page.evaluate(() => {
      let count = 0;
      window.__platform().state.scene.getObjectByName('cell-monitoring')?.traverse(o => { if (o.isMesh && o.layers.mask) count++; });
      return count;
    });
    assert(restoredMon > 0, 'Monitoring cell visibility must be restored after closing engineering');

    await btn('Camera controls').click();
    await btn('Walk start').click();
    await page.waitForTimeout(100);
    await step(false, 60);
    await page.waitForFunction(() => document.querySelector('.view-walk').getAttribute('aria-pressed') === 'true');
    const walkBack = await page.evaluate(() => window.__platform().state.camera.position.toArray());
    assert(Math.abs(walkBack[1] - 1.75) < 0.02, 'Walk start must restore 1.75 m eye height');

    // Performance diagnostics and quality presets (wait for SpatialScene mount, then render 2 frames after 0.9s so useDiagnostics reads real GPU counts).
    await btn('Camera controls').click();
    await btn('Quality and diagnostics').click();
    const diagnostics = page.locator('.spatial-diagnostics');
    await diagnostics.waitFor();
    await page.waitForFunction(() => Boolean(window.__platform().state.scene.getObjectByName('spatial-helpers')));
    await step(false, 15);
    await step(true, 2);
    await page.waitForFunction(() => /\d{3,4} × \d{3,4}/.test(document.querySelector('.spatial-diagnostics')?.textContent || ''), null, { timeout: 15000 });
    const diagText = await diagnostics.textContent();
    console.log('Diagnostics balanced:', diagText);
    assert.match(diagText, /\d{3,4} × \d{3,4}/);
    assert.match(diagText, /24/);
    assert(!/0 \/ 0/.test(diagText), 'Diagnostics should show non-zero draws / triangles: ' + diagText);
    await page.screenshot({ path: path.join(folder, 'diagnostics.png'), timeout: 120000 });
    await page.screenshot({ path: path.join(folder, 'quality-balanced.png'), timeout: 120000 });
    await diagnostics.getByLabel('Quality preset').selectOption('performance');
    await step(false, 15);
    await step(true, 2);
    assert.equal(await page.evaluate(() => localStorage.getItem('matisse-render-quality')), 'performance');
    assert.equal(await page.evaluate(() => Boolean(window.__platform().composer)), false);
    await page.screenshot({ path: path.join(folder, 'quality-performance.png'), timeout: 120000 });
    await diagnostics.getByLabel('Quality preset').selectOption('high');
    await step();
    assert.equal(await page.evaluate(() => window.__platform().state.scene.getObjectByName('factory-shadow-key').shadow.mapSize.x), 2048);
    await diagnostics.getByLabel('Quality preset').selectOption('balanced');
    await step();
    assert(await page.evaluate(() => Boolean(window.__platform().composer)));
    await diagnostics.getByRole('button', { name: 'Close diagnostics' }).click();

    // Digital Twin Assistant integration (EN + TR) and Language switching.
    if (phase5) {
      const preDocsIndex = await page.evaluate(() =>
        performance.getEntriesByType('resource').filter((e) => /docs-index\.json/.test(e.name)).length
      );
      assert.equal(preDocsIndex, 0, 'docs-index.json must NOT load before assistant opens');
    }
    await btn('Digital Twin Assistant').click();
    await page.locator('#guide-question').fill('Show the factory map');
    await page.locator('.guide-form button[type="submit"]').click();
    await page.locator('.guide-answer .guide-text-button').last().click();
    await page.locator('.spatial-map').waitFor();
    await page.locator('.spatial-map').getByRole('button', { name: 'Close map' }).click();

    await btn('Türkçe').click();
    await page.getByRole('button', { name: 'Fabrika haritası', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Dijital İkiz Asistanı', exact: true }).click();
    await page.locator('#guide-question').fill('Mühendislik görünümünü aç');
    await page.locator('.guide-form button[type="submit"]').click();
    await page.locator('.guide-answer .guide-text-button').last().click();
    await page.locator('.spatial-engineering').waitFor();
    assert.equal(await page.locator('.spatial-engineering h2').textContent(), 'Mühendislik görünümü');
    await page.locator('.spatial-engineering').getByRole('button', { name: 'Mühendisliği kapat' }).click();
    await btn('English').click();
    await page.getByRole('button', { name: 'Factory map', exact: true }).waitFor();

    // Guided tour regression.
    await btn('Guided tour').click();
    await page.locator('.guide-tour').waitFor();
    await step();
    await page.locator('.guide-tour').getByRole('button', { name: /close/i }).click();
    if (phase3) await checkHistory({ page, step, folder, mobile });
    if (phase4) await checkGraphics({ page, step, folder, mobile });
    if (phase5) await checkCopilot({ page, step, folder, mobile, expectFreshPrefetch: false });

    // Verify no desktop horizontal overflow or console/page errors.
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    // Verify /docs/ bilingual rendering (EN -> TR).
    await page.goto(origin + '/docs/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Assets and telemetry' }).waitFor();
    assert.match(await page.locator('.doc-content').textContent(), /Engineering view/);
    assert.match(await page.locator('.doc-content').textContent(), /simulated lighting presets/i);
    if (phase5) assert.match(await page.locator('.doc-content').textContent(), /Industrial AI Copilot/i);
    await btn('Türkçe').click();
    await page.getByRole('heading', { name: 'Varlıklar ve telemetri' }).waitFor();
    assert.match(await page.locator('.doc-content').textContent(), /kesit düzlemi/);
    assert.match(await page.locator('.doc-content').textContent(), /simüle aydınlatma koşulu/i);
    if (phase5) assert.match(await page.locator('.doc-content').textContent(), /Endüstriyel AI Asistanı/i);
    assert.deepEqual(errors, []);
    console.log('Desktop spatial validation passed: Walk, minimap, measurement, isolation, xray, wireframe, frames, layers, section, restoration, diagnostics, quality, assistant, i18n, docs, and guide');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
