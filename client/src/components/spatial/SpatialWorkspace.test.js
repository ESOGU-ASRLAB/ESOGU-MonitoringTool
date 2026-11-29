import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ASSET_BY_ID } from '../assetRegistry';
import SpatialWorkspace from './SpatialWorkspace';
import { createSpatialStore, DEFAULT_ENGINEERING, DEFAULT_LAYERS } from './spatialModel';

test('map and engineering share selection, confirmation and restoration', () => {
  const previous = global.IS_REACT_ACT_ENVIRONMENT;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const element = document.createElement('div');
  const root = createRoot(element);
  const store = createSpatialStore();
  const focus = jest.fn();
  const physicalSelection = ASSET_BY_ID.ur10e;
  store.publish({ map: {
    cells: [{ id: physicalSelection.cellId, min: [0, 0, 0], max: [1, 1, 1] }],
    assets: [{ id: physicalSelection.id, position: [0, 0, 0] }],
    camera: [1, 1.75, 2], heading: 90, visitors: [],
  } });

  function Host() {
    const [mode, setMode] = useState('map');
    const [selectedId, selectAsset] = useState(null);
    const [settings, setSettings] = useState(DEFAULT_ENGINEERING);
    const close = () => { setMode(''); setSettings(DEFAULT_ENGINEERING); };
    return <>
      <button onClick={() => setMode('engineering')}>Open inspection</button>
      <output>{selectedId}/{settings.isolate}</output>
      <SpatialWorkspace store={store} mode={mode} language="en" layers={DEFAULT_LAYERS} updateLayers={() => {}}
        settings={settings} update={(change) => setSettings({ ...settings, ...change })}
        selectedId={selectedId} cellId={ASSET_BY_ID[selectedId]?.cellId} selectAsset={selectAsset} selectCell={() => {}}
        focusAsset={focus} focusCell={focus} points={[]} unit="m" close={close} />
    </>;
  }

  const click = (button) => act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  const button = (label) => [...element.querySelectorAll('button')].find((node) => node.textContent === label);
  try {
    act(() => root.render(<Host />));
    const pin = element.querySelector('[role="button"][aria-label="UR10e"]');
    click(pin);
    expect(pin.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('output').textContent).toBe('ur10e/');
    click(button('Focus camera'));
    expect(focus).toHaveBeenCalledWith('ur10e');
    click(button('Open inspection'));
    click(button('Isolate'));
    expect(button('Isolate').getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('output').textContent).toBe('ur10e/ur10e');
    click(element.querySelector('[aria-label="Close engineering"]'));
    expect(element.querySelector('.spatial-engineering')).toBeNull();
    expect(element.querySelector('output').textContent).toBe('ur10e/');
  } finally {
    act(() => root.unmount());
    global.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});

test('measurement unit conversion, undo, clear, layers, diagnostics and Turkish localization work in workspace UI', () => {
  const previous = global.IS_REACT_ACT_ENVIRONMENT;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const element = document.createElement('div');
  const root = createRoot(element);
  const store = createSpatialStore();
  store.publish({
    activeAssets: 24,
    diagnostics: {
      fps: 58.4, mean: 17.1, p50: 16.6, p95: 19.2, p99: 21.5,
      calls: 420, triangles: 812000, geometries: 120, textures: 44,
      resolution: [960, 600], rates: [4.2, null], marks: [['first-interactive-factory', 4250]],
    },
    labels: [
      { id: 'ur10e', cell: false, status: 'live', x: 40, y: 50 },
      { id: 'monitoring', cell: true, status: 'offline', x: 60, y: 30 },
    ],
  });

  function Host() {
    const [mode, setMode] = useState('engineering');
    const [language, setLanguage] = useState('en');
    const [settings, setSettings] = useState({ ...DEFAULT_ENGINEERING, measuring: true });
    const [layers, setLayers] = useState({ ...DEFAULT_LAYERS, assets: true, cells: true, telemetry: true, source: true });
    const [points, setPoints] = useState([[0, 0, 0], [3, 4, 0]]);
    const [unit, setUnit] = useState('m');
    const [quality, setQuality] = useState('balanced');
    const [adaptive, setAdaptive] = useState(false);
    return <>
      <button onClick={() => setMode('diagnostics')}>Open diagnostics</button>
      <button onClick={() => setLanguage('tr')}>Switch TR</button>
      <SpatialWorkspace store={store} mode={mode} language={language} layers={layers}
        updateLayers={(change) => setLayers((old) => ({ ...old, ...change }))}
        settings={settings} update={(change) => setSettings((old) => ({ ...old, ...change }))}
        selectedId="ur10e" cellId="monitoring" selectAsset={() => {}} selectCell={() => {}}
        focusAsset={() => {}} focusCell={() => {}} points={points} setPoints={setPoints}
        unit={unit} setUnit={setUnit} quality={quality} setQuality={setQuality}
        adaptive={adaptive} setAdaptive={setAdaptive} adaptiveFactor={0.85}
        close={() => setMode('')} resetView={() => {}} />
    </>;
  }

  const click = (node) => act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  const button = (label) => [...element.querySelectorAll('button')].find((node) => node.textContent === label);
  const changeValue = (node, value) => act(() => {
    const proto = node.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(node, value);
    node.dispatchEvent(new Event('change', { bubbles: true }));
  });

  try {
    act(() => root.render(<Host />));
    const readout = element.querySelector('[aria-label="Measurement result"]');
    expect(readout.textContent).toContain('5.000 m');
    expect(readout.textContent).toContain('3.000 m');
    expect(readout.textContent).toContain('4.000 m');

    changeValue(element.querySelector('.spatial-measurement select'), 'mm');
    expect(readout.textContent).toContain('5000.0 mm');

    expect(element.querySelectorAll('.spatial-scene-label')).toHaveLength(2);
    expect(element.querySelector('.spatial-labels').textContent).toContain('UR10e');
    expect(element.querySelector('.spatial-labels').textContent).toContain('MongoDB · SSE');

    click(button('Wireframe'));
    expect(button('Wireframe').getAttribute('aria-pressed')).toBe('true');
    click(button('Coordinate frames'));
    expect(button('Coordinate frames').getAttribute('aria-pressed')).toBe('true');

    click(button('Undo'));
    expect(element.querySelector('[aria-label="Measurement result"]')).toBeNull();
    click(button('Exit measure'));
    expect(button('Measure').getAttribute('aria-pressed')).toBe('false');

    click(button('Open diagnostics'));
    expect(element.querySelector('.spatial-diagnostics').textContent).toContain('58.4');
    expect(element.querySelector('.spatial-diagnostics').textContent).toContain('960 × 600');
    expect(element.querySelector('.spatial-diagnostics').textContent).toContain('first-interactive-factory');
    const adaptiveToggle = element.querySelector('.spatial-diagnostics input[type="checkbox"]');
    click(adaptiveToggle);
    expect(element.querySelector('.spatial-diagnostics').textContent).toContain('85%');

    click(button('Switch TR'));
    expect(element.querySelector('.spatial-diagnostics h2').textContent).toBe('Performans tanılaması');
    expect(element.querySelector('.spatial-diagnostics').textContent).toContain('Uyarlanabilir çözünürlük');
    changeValue(element.querySelector('.spatial-diagnostics select'), 'performance');
    expect(element.querySelector('.spatial-diagnostics select').value).toBe('performance');
  } finally {
    act(() => root.unmount());
    global.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});
