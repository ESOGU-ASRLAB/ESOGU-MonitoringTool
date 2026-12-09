import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { TELEMETRY_ROWS } from './components/robotMonitoringCatalog';
import { clearTelemetry, publishTelemetry } from './components/robotTelemetry';

jest.mock('./components/AmbientSound', () => () => null);
jest.mock('./components/RobotMonitoringScene', () => () => null);

test('Data Center filters all robot monitors and keeps physical and simulated samples distinct', async () => {
  const previousAct = global.IS_REACT_ACT_ENVIRONMENT;
  const previousEventSource = window.EventSource;
  const previousUrl = window.location.href;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState(null, '', '/data/');
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-01T10:00:00Z'));
  const start = Date.now();
  const streams = [];
  window.EventSource = class extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.close = jest.fn();
      streams.push(this);
    }
  };
  const container = document.createElement('div');
  const root = createRoot(container);
  document.body.appendChild(container);
  const rows = () => [...container.querySelectorAll('tbody tr')];
  const headers = () => [...container.querySelectorAll('.data-center-table thead th')].map((node) => node.textContent);
  const statuses = () => [...container.querySelectorAll('.data-center-status')].map((node) => node.dataset.status);
  const send = (data) => streams[0].dispatchEvent(new MessageEvent('joint_states', { data: JSON.stringify(data) }));
  const joints = [1, 2, 3, 4, 5, 6];

  try {
    await act(async () => root.render(<App />));
    expect(container.querySelector('a[aria-current="page"]').getAttribute('href')).toBe('/data/');
    expect(container.querySelector('.navbar-nav a[href="/vv"]').nextElementSibling.getAttribute('href')).toBe('/data/');
    expect(container.querySelector('h1').textContent).toBe('Data Center');
    expect(container.querySelector('.data-center-heading').nextElementSibling.className).toBe('data-center-records');
    expect(container.querySelectorAll('.data-center-camera canvas')).toHaveLength(TELEMETRY_ROWS.length);
    expect([...container.querySelectorAll('[data-robot^="drone-"] h3')].map((node) => node.textContent)).toEqual(['Drone A', 'Drone B']);
    const emptyMessage = () => container.querySelector('.data-center-empty').textContent;
    expect(emptyMessage()).toContain('Connecting to the telemetry API');
    expect(streams).toHaveLength(1);
    expect(streams[0].url).toContain('/telemetry/joint-states/stream?interval=250');

    act(() => streams[0].dispatchEvent(new Event('open')));
    expect(emptyMessage()).toContain('No valid samples have arrived');
    act(() => streams[0].dispatchEvent(new Event('error')));
    expect(emptyMessage()).toContain('connection to the telemetry API could not be established or was lost');

    act(() => {
      send({ timestamp: start - 20000, kawasaki: joints, agvRail: 0 });
      for (let i = 0; i <= 100; i += 1) {
        send({ timestamp: start - 100 + i, ur10e: joints, ur10eRail: i === 100 ? null : 1.25 });
      }
      send({ timestamp: start, ur10e: [999, 2, 3, 4, 5, 6] });
      send({ timestamp: start + 1, ur10e: [999] });
    });

    expect(rows()).toHaveLength(25);
    expect(container.querySelector('.data-center-pagination').textContent).toContain('101 samples');
    expect(rows()[0].querySelector('time').dateTime).toBe('2026-12-01T10:00:00.000Z');
    expect([...rows()[0].cells].slice(2).map((cell) => cell.textContent)).toEqual(['Physical', 'J1 1°J2 2°J3 3°J4 4°J5 5°J6 6°', '—', 'Valid']);
    expect(statuses()).toEqual(['live', 'stale', ...Array(TELEMETRY_ROWS.length - 2).fill('simulation')]);

    const filter = container.querySelector('.data-center select');
    act(() => {
      filter.value = 'kawasaki';
      filter.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(rows().map((row) => row.cells[0].textContent)).toEqual(['Kawasaki RS005L']);
    expect(rows()[0].cells[4].textContent).toBe('0');
    expect(rows()[0].cells[5].textContent).toBe('Stale on arrival');
    expect(headers().slice(-2)).toEqual(['Rail (m)', 'Sample quality']);
    expect(container.querySelectorAll('.data-center-camera')).toHaveLength(1);

    act(() => container.querySelector('.navbar-language [lang="tr"]').click());
    expect(container.querySelector('h1').textContent).toBe('Veri Merkezi');
    expect(rows()[0].cells[5].textContent).toBe('Alındığında eski');

    act(() => jest.advanceTimersByTime(10000));
    expect(statuses()).toEqual(['stale']);

    act(() => {
      filter.value = '';
      filter.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => {
      publishTelemetry('robot1', [4500, 511, 1800, 90, 0]);
      publishTelemetry('robot2', [2750, 2600, 300, 72, 0]);
      jest.advanceTimersByTime(250);
    });
    expect(rows().slice(0, 2).map((row) => row.cells[0].textContent)).toEqual(['R1', 'R2']);
    expect(rows()[0].querySelector('time').dateTime).toBe(rows()[1].querySelector('time').dateTime);
    act(() => container.querySelector('[data-robot="robot1"] .data-center-camera').click());
    expect(filter.value).toBe('robot1');
    expect(statuses()).toEqual(['simulation']);
    expect(headers()).toEqual(['Robot', 'Örnek zamanı (UTC)', 'Kaynak', 'Eksenler']);
    expect(rows()[0].cells[2].textContent).toBe('Simülasyon');
    expect(rows()[0].cells[3].textContent).toContain('Z 4.500mm');
    const firstSimulationTime = rows()[0].querySelector('time').dateTime;
    act(() => {
      publishTelemetry('robot1', [4500.0001, 511, 1800, 90, -0]);
      jest.advanceTimersByTime(750);
    });
    expect(rows()).toHaveLength(1);
    expect(rows()[0].querySelector('time').dateTime).toBe(firstSimulationTime);
    expect(container.querySelector('[data-robot="robot1"] polyline')).not.toBeNull();
    const pause = container.querySelector('.data-center-toolbar button[aria-pressed]');
    act(() => pause.click());
    act(() => {
      publishTelemetry('robot1', [4400, 512, 1800, 90, 0]);
      jest.advanceTimersByTime(250);
    });
    expect(rows()[0].cells[3].textContent).toContain('Z 4.500mm');
    expect(container.querySelector('[data-robot="robot1"] dd').textContent).toBe('4400 mm');
    act(() => pause.click());
    expect(rows()).toHaveLength(2);
    expect(rows()[0].cells[3].textContent).toContain('Z 4.400mm');

    act(() => {
      filter.value = 'drone-a';
      filter.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => {
      publishTelemetry('drone-a', [-13.2, 5.2, 10.8, -4, 45.2, 1.5]);
      jest.advanceTimersByTime(250);
    });
    expect(rows()).toHaveLength(1);
    expect(rows()[0].cells[0].textContent).toBe('Drone A');
    expect(rows()[0].cells[3].textContent).toContain('X -13,2m');
    expect(rows()[0].cells[3].textContent).toContain('RY 45,2°');
    expect(container.querySelector('[data-robot="drone-a"] .data-center-camera canvas')).not.toBeNull();
  } finally {
    act(() => root.unmount());
    container.remove();
    window.history.replaceState(null, '', previousUrl);
    jest.useRealTimers();
    window.EventSource = previousEventSource;
    global.IS_REACT_ACT_ENVIRONMENT = previousAct;
    window.localStorage.removeItem('matisse-ambient-sound');
    window.localStorage.removeItem('matisse-language');
    clearTelemetry();
  }
  expect(streams[0].close).toHaveBeenCalledTimes(1);
});
