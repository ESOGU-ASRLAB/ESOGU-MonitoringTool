const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLATFORM_PLAYWRIGHT || '../../client/node_modules/playwright');
const origin = new URL(process.env.PLATFORM_ORIGIN || 'http://127.0.0.1:4174').origin;
const output = path.resolve(process.env.PLATFORM_CHECK_OUTPUT || '.tmp/phase6/browser');
const stressRounds = Number(process.env.PLATFORM_VV_STRESS_ROUNDS || 0);

async function stress(page, rounds, mark) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const verify = async (activity, fn) => {
    mark(activity);
    await fn();
  };
  for (let index = 1; index <= rounds; index++) {
    await verify('V&V panel and language ' + index, async () => {
      await button('Türkçe').click();
      await page.getByRole('link', { name: 'D&G Merkezi', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Doğrulama ve Geçerleme' });
      await dialog.getByRole('button', { name: 'Kanıtlar', exact: true }).click();
      await dialog.getByRole('button', { name: 'D&G alanını kapat' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await button('English').click();
    });
    await verify('Engineering overlays ' + index, async () => {
      await button('Engineering view').click();
      const panel = page.locator('.spatial-engineering');
      await panel.getByRole('button', { name: 'Wireframe', exact: true }).click();
      await panel.getByRole('button', { name: 'X-Ray', exact: true }).click();
      await panel.getByRole('checkbox', { name: 'Enable section plane' }).check();
      await panel.getByRole('button', { name: 'Close engineering', exact: true }).click();
      await panel.waitFor({ state: 'hidden' });
    });
    await verify('Synthetic history ' + index, async () => {
      await button('History').click();
      await button('Synthetic demo').click();
      await button('Analytics').click();
      await page.getByRole('img', { name: 'J1', exact: true }).waitFor();
      await button('Return to live').click();
    });
    await verify('Presentation restoration ' + index, async () => {
      await button('Camera controls').click();
      await button('Presentation and environment').click();
      const panel = page.locator('.factory-presentation');
      await button('Start presentation').click();
      await panel.getByLabel('Presentation camera').selectOption('monitoring');
      await button('Exit presentation').click();
      await panel.waitFor({ state: 'detached' });
      await page.locator('.view-controls').waitFor();
    });
    await verify('V&V Copilot reopened ' + index, async () => {
      await button('Digital Twin Assistant').click();
      const assistant = page.locator('#asrlab-guide-panel');
      await assistant.locator('#guide-question').fill('What is the evidence EV-BASE-GPU?');
      await assistant.locator('.guide-form button[type=submit]').click();
      await assistant.getByText(/EV-BASE-GPU.*GPU/).first().waitFor();
      await button('Close assistant').click();
      await assistant.waitFor({ state: 'hidden' });
    });
  }
}

async function main() {
  if (!Number.isInteger(stressRounds) || stressRounds < 0) throw new Error('Invalid V&V stress repetition count');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLATFORM_BROWSER,
    args: process.platform === 'win32' ? ['--use-angle=d3d11'] : [] });
  const errors = [];
  const checked = [];
  let activity = 'open factory';
  async function context(options) {
    const scope = await browser.newContext(options);
    await scope.route((url) => url.origin !== origin, (route) => route.abort());
    const page = await scope.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (error) => errors.push({ activity, message: error.message, stack: error.stack }));
    return page;
  }
  try {
    const desktop = await context({ viewport: { width: 1536, height: 864 }, acceptDownloads: true });
    await desktop.goto(origin + (stressRounds ? '/' : '/?lod=vr&vrstats=0'), { waitUntil: 'domcontentloaded' });
    await desktop.getByRole('button', { name: 'Walk', exact: true }).waitFor();
    await desktop.waitForFunction(() => performance.getEntriesByName('matisse:first-interactive-factory').length > 0);
    activity = 'open V&V and browse traceability';
    assert.equal(await desktop.evaluate(() => performance.getEntriesByName('matisse:vv-module').length), 0);
    await desktop.getByRole('link', { name: 'V&V Center', exact: true }).click();
    const dialog = desktop.getByRole('dialog', { name: 'Verification & Validation' });
    await dialog.waitFor();
    checked.push('lazy isolated dialog');
    const tab = (name) => dialog.getByRole('button', { name, exact: true }).click();
    await tab('Traceability');
    let search = dialog.getByRole('searchbox', { name: 'Search requirements' });
    await search.fill('TCP');
    assert.equal(await dialog.locator('tbody tr').count(), 1);
    await dialog.getByLabel('Verification or validation status').selectOption('BLOCKED');
    await dialog.getByText('REQ-TCP', { exact: true }).waitFor();
    const csv = desktop.waitForEvent('download');
    await dialog.getByRole('button', { name: 'CSV' }).click();
    assert.match((await csv).suggestedFilename(), /traceability\.csv$/);
    await search.fill('');
    await dialog.getByLabel('Verification or validation status').selectOption('');
    await desktop.screenshot({ path: path.join(output, 'desktop.png') });
    checked.push('traceability filter and CSV');
    activity = 'view evidence and execute a synthetic case';
    await tab('Evidence');
    await dialog.getByRole('searchbox', { name: 'Search evidence' }).fill('EV-BASE-GPU');
    await dialog.locator('#EV-BASE-GPU summary').click();
    await dialog.getByText('SHA-256', { exact: true }).waitFor();
    await tab('Telemetry');
    const run = dialog.getByRole('button', { name: 'Run synthetic case' });
    assert(await run.isDisabled());
    await dialog.getByLabel('Enable synthetic test mode').check();
    await dialog.getByLabel('Fault scenario').selectOption('GAP');
    await run.click();
    await dialog.getByText(/"gaps": 1/).waitFor();
    await tab('Experiments');
    await dialog.getByText(/Local execution records/).waitFor();
    checked.push('authorized evidence and isolated synthetic audit');
    activity = 'compare sample measurements and generate reports';
    await tab('Kinematics');
    await dialog.getByRole('button', { name: 'Calculate synthetic example' }).click();
    await dialog.getByText(/"rmse": 1.581/).waitFor();
    await tab('Reports');
    await dialog.getByRole('button', { name: 'Generate report' }).click();
    const download = desktop.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Markdown', exact: true }).click();
    const markdown = await download;
    assert.match(markdown.suggestedFilename(), /^REPORT-VERIFICATION-.*\.md$/);
    await markdown.saveAs(path.join(output, 'example-verification.md'));
    const reportJson = desktop.waitForEvent('download');
    await dialog.getByRole('button', { name: 'JSON', exact: true }).click();
    await (await reportJson).saveAs(path.join(output, 'example-verification.json'));
    await dialog.getByRole('button', { name: 'Close V&V' }).click();
    await dialog.waitFor({ state: 'hidden' });
    checked.push('comparison and deterministic report');
    activity = 'ask V&V Copilot';
    await desktop.getByRole('button', { name: 'Digital Twin Assistant' }).click();
    const assistant = desktop.locator('#asrlab-guide-panel');
    const examples = [];
    for (const [question, expected] of [
      ['Has physical TCP calibration been completed?', /Physical TCP calibration is blocked/],
      ['What is the evidence EV-BASE-GPU?', /EV-BASE-GPU.*GPU/],
      ['Which requirements have been verified?', /mapped requirements passed/],
    ]) {
      await assistant.locator('#guide-question').fill(question);
      await assistant.locator('.guide-form button[type=submit]').click();
      const card = assistant.locator('.copilot-evidence-card').last();
      await card.getByText(expected).first().waitFor();
      examples.push({ question, result: await card.innerText() });
    }
    fs.writeFileSync(path.join(output, 'copilot-examples.json'), JSON.stringify(examples, null, 2) + '\n');
    if (stressRounds) {
      await assistant.getByRole('button', { name: 'Close assistant', exact: true }).click();
      await stress(desktop, stressRounds, (value) => { activity = value; });
      checked.push('repeated production panel, Engineering, synthetic history, presentation, language and Copilot interactions');
    }
    await desktop.context().close();
    checked.push('read-only V&V Copilot');

    activity = 'open the mobile route';
    const mobile = await context({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mobile.goto(origin + '/vv/');
    await mobile.getByRole('heading', { name: 'Verification & Validation' }).waitFor();
    assert.equal(await mobile.locator('.twin-render-surface canvas').count(), 0);
    await mobile.getByRole('navigation', { name: 'V&V sections' }).getByRole('button', { name: 'Requirements' }).tap();
    await mobile.getByRole('searchbox', { name: 'Search requirements' }).fill('TCP');
    await mobile.locator('#REQ-TCP summary').tap();
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
    await mobile.screenshot({ path: path.join(output, 'mobile.png') });
    activity = 'switch the mobile workspace to Turkish';
    await mobile.getByRole('button', { name: 'Türkçe' }).click();
    await mobile.getByRole('heading', { name: 'Doğrulama ve Geçerleme' }).waitFor();
    await mobile.context().close();
    assert.deepEqual(errors, []);
    checked.push('mobile direct route, touch and Turkish UI');
    console.log(JSON.stringify({ executedAt: new Date().toISOString(), chrome: browser.version(),
      status: 'PASSED', checked, errors, ...(stressRounds && { stressRounds }) }, null, 2));
  } catch (error) {
    if (stressRounds) fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ activity, errors, driverError: error.message }, null, 2) + '\n');
    throw error;
  } finally { await browser.close(); }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
