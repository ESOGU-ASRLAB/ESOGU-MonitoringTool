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
