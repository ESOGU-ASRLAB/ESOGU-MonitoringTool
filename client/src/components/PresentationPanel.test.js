import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import PresentationPanel from './PresentationPanel';
import { DEFAULT_AUDIO_MIX } from './factoryGraphics';

let root;
let container;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const click = (node) => act(() => { node.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const change = (node, value) => act(() => {
  const proto = node.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(node, value);
  node.dispatchEvent(new Event('change', { bubbles: true }));
});

test('manages simulated lighting, presentation mode, permission-gated PNG capture, audio/XR mix and EN/TR labels', async () => {
  const controls = jest.fn();
  const startGuide = jest.fn();
  const pauseGuide = jest.fn();
  const capture = jest.fn(() => Promise.resolve());

  function Host() {
    const [language, setLanguage] = useState('en');
    const [presenting, setPresenting] = useState(false);
    const [lighting, setLighting] = useState('standard');
    const [audioMix, setAudioMix] = useState(DEFAULT_AUDIO_MIX);
    const [statsEnabled, setStatsEnabled] = useState(false);
    const [slowWalk, setSlowWalk] = useState(false);
    const [closed, setClosed] = useState(false);
    return <>
      <button type="button" onClick={() => setLanguage('tr')}>TR</button>
      <output data-testid="state">{JSON.stringify({ presenting, lighting, audioMix, statsEnabled, slowWalk, closed })}</output>
      <PresentationPanel
        language={language}
        controls={controls}
        presenting={presenting}
        onStart={() => setPresenting(true)}
        onClose={() => { setPresenting(false); setClosed(true); }}
        onFullscreen={() => Promise.resolve()}
        capture={capture}
        lighting={lighting}
        setLighting={setLighting}
        audioMix={audioMix}
        setAudioMix={setAudioMix}
        statsEnabled={statsEnabled}
        setStatsEnabled={setStatsEnabled}
        slowWalk={slowWalk}
        setSlowWalk={setSlowWalk}
        mode="live"
        guide={{ active: true, session: { paused: false }, pause: pauseGuide }}
        startGuide={startGuide}
      />
    </>;
  }

  act(() => root.render(<Host />));
  const read = () => JSON.parse(container.querySelector('[data-testid="state"]').textContent);
  const byText = (selector, text) => [...container.querySelectorAll(selector)].find((node) => node.textContent.trim() === text);

  // Simulated lighting select contains all five presets.
  const lightingSelect = container.querySelector('select');
  expect([...lightingSelect.options].map((o) => o.value)).toEqual(['standard', 'daylight', 'overcast', 'evening', 'presentation']);
  change(lightingSelect, 'evening');
  expect(read().lighting).toBe('evening');

  // Audio and XR settings update split mix and XR toggles.
  const checkboxes = () => [...container.querySelectorAll('input[type="checkbox"]')];
  click(checkboxes()[0]); // Mute soundscape
  click(checkboxes()[1]); // VR performance display
  click(checkboxes()[2]); // Slow VR walking
  expect(read().audioMix.muted).toBe(true);
  expect(read().statsEnabled).toBe(true);
  expect(read().slowWalk).toBe(true);
  expect(container.textContent).toContain('simulated factory activity');

  // Start presentation mode and switch camera preset + scenario description + tour controls.
  click(byText('button', 'Start presentation'));
  expect(read().presenting).toBe(true);
  expect(container.querySelector('.factory-presentation').dataset.presentation).toBe('active');
  expect(container.textContent).toContain('Other workcells · Simulation');

  const selects = [...container.querySelectorAll('select')];
  change(selects[1], 'monitoring');
  expect(controls).toHaveBeenCalledWith('monitoring');

  click(byText('button', 'Guided tour'));
  expect(startGuide).toHaveBeenCalledTimes(1);
  click(byText('button', 'Pause tour'));
  expect(pauseGuide).toHaveBeenCalledTimes(1);

  const descCheckbox = [...container.querySelectorAll('label')]
    .find((label) => label.textContent.includes('Scenario description')).querySelector('input');
  click(descCheckbox);
  expect(container.textContent).toContain('UR10e and Kawasaki joint positions');

  // Permission-gated PNG capture stays disabled until consent is checked.
  const downloadBtn = byText('button', 'Download PNG');
  expect(downloadBtn.disabled).toBe(true);
  const consentCheckbox = [...container.querySelectorAll('label')]
    .find((label) => label.textContent.includes('I have permission')).querySelector('input');
  const captionCheckbox = [...container.querySelectorAll('label')]
    .find((label) => label.textContent.includes('Include caption')).querySelector('input');
  click(consentCheckbox);
  click(captionCheckbox);
  expect(downloadBtn.disabled).toBe(false);

  await act(async () => {
    downloadBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  expect(capture).toHaveBeenCalledWith(expect.stringContaining('MATISSE · Monitoring station'));
  expect(container.textContent).toContain('Image saved locally.');

  // Turkish localization switches headings, buttons and disclaimers.
  click(byText('button', 'TR'));
  expect(container.querySelector('.factory-presentation h2').textContent).toBe('Fabrika sunumu');
  expect(container.textContent).toContain('Simüle edilen ışık');
  expect(container.textContent).toContain('PNG indir');
  expect(container.textContent).toContain('Diğer hücreler · Simülasyon');

  // Exit presentation restores state.
  click(byText('button', 'Sunumdan çık'));
  expect(read().presenting).toBe(false);
  expect(read().closed).toBe(true);
});

test('surfaces an accessible status message when local PNG capture fails', async () => {
  const capture = jest.fn(() => Promise.reject(new Error('unavailable')));
  act(() => root.render(
    <PresentationPanel
      language="en"
      controls={() => {}}
      presenting
      onStart={() => {}}
      onClose={() => {}}
      onFullscreen={() => Promise.resolve()}
      capture={capture}
      lighting="standard"
      setLighting={() => {}}
      audioMix={DEFAULT_AUDIO_MIX}
      setAudioMix={() => {}}
      statsEnabled={false}
      setStatsEnabled={() => {}}
      slowWalk={false}
      setSlowWalk={() => {}}
      mode="simulation"
      guide={{ active: false, session: null, pause: () => {} }}
      startGuide={() => {}}
    />,
  ));
  const consent = [...container.querySelectorAll('label')]
    .find((label) => label.textContent.includes('I have permission')).querySelector('input');
  click(consent);
  const downloadBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Download PNG');
  await act(async () => {
    downloadBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  expect(container.querySelector('[role="status"]').textContent).toBe('Capture was unavailable.');
});
