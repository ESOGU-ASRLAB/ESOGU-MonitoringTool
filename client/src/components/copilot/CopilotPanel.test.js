import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';
import CopilotPanel from './CopilotPanel';
import { resetRetrieverCache } from './ragRetriever';

const DOCS_INDEX = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/assets/copilot/docs-index.json'), 'utf8'),
);

let root;
let container;
let origFetch;
let origCreateObjectURL;
let origRevokeObjectURL;
let anchorClickSpy;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  resetRetrieverCache();
  origFetch = global.fetch;
  origCreateObjectURL = URL.createObjectURL;
  origRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:mock-report');
  URL.revokeObjectURL = jest.fn();
  anchorClickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  global.fetch = jest.fn(async (url) => {
    if (String(url).includes('docs-index.json')) {
      return { ok: true, json: async () => DOCS_INDEX };
    }
    return {
      ok: true,
      json: async () => ({ ok: true, mode: 'offline', provider: 'offline', configured: false }),
    };
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  global.fetch = origFetch;
  URL.createObjectURL = origCreateObjectURL;
  URL.revokeObjectURL = origRevokeObjectURL;
  anchorClickSpy?.mockRestore();
});

test('renders offline mode, evidence card with citations, validated action, report export, clear, and TR labels', async () => {
  const onAction = jest.fn();
  const onFocusAsset = jest.fn();
  const onClose = jest.fn();
  const readContext = () => ({
    assetId: 'ur10e',
    cellId: 'monitoring',
    spatial: true,
    dataMode: 'live',
    quality: 'balanced',
    feeds: { ur10e: { status: 'live', transport: 'open', timestamp: Date.now() - 1000, ageMs: 1000 } },
    history: { mode: 'live', count: 0 },
  });

  await act(async () => {
    root.render(
      <CopilotPanel
        language="en"
        guide={{ session: null }}
        liveStatus="live"
        animate
        readContext={readContext}
        onFocusAsset={onFocusAsset}
        onAction={onAction}
        onFocusTopic={() => {}}
        onClose={onClose}
      />,
    );
    await Promise.resolve();
  });

  expect(container.textContent).toContain('Offline deterministic');
  expect(container.textContent).toContain('UR10e');

  // Submit question and verify evidence card + expandable citations + visualization action.
  const input = container.querySelector('#guide-question');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Why is historical production data unavailable?');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
  await act(async () => {
    container.querySelector('.guide-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await act(async () => { await Promise.resolve(); });

  expect(container.querySelector('.copilot-badge').textContent).toBe('UNAVAILABLE');
  expect(container.textContent).toContain('Citations');
  expect(container.textContent).toContain('Known limitations');

  // Click validated read-only visualization action.
  const actionBtn = container.querySelector('.copilot-action-preview .guide-text-button');
  expect(actionBtn).not.toBeNull();
  act(() => { actionBtn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'open-replay' }));

  // Clear conversation.
  const clearBtn = container.querySelector('[aria-label="Clear conversation"]');
  act(() => { clearBtn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(container.querySelectorAll('.copilot-evidence-card')).toHaveLength(0);

  // Switch to Reports tab and generate + export report.
  const reportsTab = container.querySelector('#guide-reports-tab');
  act(() => { reportsTab.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  const genBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Generate report');
  act(() => { genBtn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(container.querySelector('.copilot-report-preview')).not.toBeNull();
  const mdBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Export Markdown');
  act(() => { mdBtn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(container.querySelector('.copilot-report-status').textContent).toContain('Markdown report downloaded locally.');

  // Switch language to Turkish.
  await act(async () => {
    root.render(
      <CopilotPanel
        language="tr"
        guide={{ session: null }}
        liveStatus="live"
        animate
        readContext={readContext}
        onFocusAsset={onFocusAsset}
        onAction={onAction}
        onFocusTopic={() => {}}
        onClose={onClose}
      />,
    );
    await Promise.resolve();
  });
  expect(container.textContent).toContain('Çevrimdışı deterministik');
  expect(container.querySelector('#guide-reports-tab').textContent).toBe('Raporlar');
});

test('an offline V&V submission updates the card without a remote provider call', async () => {
  await act(async () => {
    root.render(<CopilotPanel language="en" guide={{ session: null }} liveStatus="offline"
      readContext={() => ({})} onClose={() => {}} />);
  });
  const input = container.querySelector('#guide-question');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Has physical TCP calibration been completed?');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    container.querySelector('.guide-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const card = container.querySelector('.copilot-evidence-card');
  expect(card.querySelector('.copilot-badge').textContent).toBe('UNVERIFIED');
  expect(card.textContent).toContain('Physical TCP calibration is blocked');
  expect(global.fetch.mock.calls.some(([url]) => String(url).includes('/copilot/query'))).toBe(false);
});
