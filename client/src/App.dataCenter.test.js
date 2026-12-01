import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

jest.mock('./components/AmbientSound', () => () => null);

test('Data Center lists and filters accepted physical samples from the shared stream', () => {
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
  const statuses = () => [...container.querySelectorAll('.data-center-status')].map((node) => node.dataset.status);
  const send = (data) => streams[0].dispatchEvent(new MessageEvent('joint_states', { data: JSON.stringify(data) }));
  const joints = [1, 2, 3, 4, 5, 6];

  try {
    act(() => root.render(<App />));
    expect(container.querySelector('a[aria-current="page"]').getAttribute('href')).toBe('/data/');
    expect(container.querySelector('h1').textContent).toBe('Data Center');
    expect(container.querySelector('canvas')).toBeNull();
    expect(container.querySelector('.data-center-empty').textContent).toBe('Awaiting telemetry samples.');
    expect(streams).toHaveLength(1);
    expect(streams[0].url).toContain('/telemetry/joint-states/stream?interval=250');

    act(() => {
      send({ timestamp: start - 20000, kawasaki: joints, agvRail: 0 });
      for (let i = 0; i <= 100; i += 1) {
        send({ timestamp: start - 100 + i, ur10e: joints, ur10eRail: i === 100 ? null : 1.25 });
      }
      send({ timestamp: start, ur10e: [999, 2, 3, 4, 5, 6] });
      send({ timestamp: start + 1, ur10e: [999] });
    });

    expect(rows()).toHaveLength(101);
    expect(rows()[0].querySelector('time').dateTime).toBe('2026-12-01T10:00:00.000Z');
    expect([...rows()[0].cells].slice(2).map((cell) => cell.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '—', 'Valid']);
    expect(rows()[100].cells[8].textContent).toBe('0');
    expect(rows()[100].cells[9].textContent).toBe('Stale on arrival');
    expect(statuses()).toEqual(['live', 'stale']);

    const filter = container.querySelector('.data-center select');
    act(() => {
      filter.value = 'kawasaki';
      filter.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(rows().map((row) => row.cells[0].textContent)).toEqual(['Kawasaki RS005L']);

    act(() => container.querySelector('.navbar-language [lang="tr"]').click());
    expect(container.querySelector('h1').textContent).toBe('Veri Merkezi');
    expect(rows()[0].cells[9].textContent).toBe('Alındığında eski');

    act(() => jest.advanceTimersByTime(10000));
    expect(statuses()).toEqual(['stale', 'stale']);
  } finally {
    act(() => root.unmount());
    container.remove();
    window.history.replaceState(null, '', previousUrl);
    jest.useRealTimers();
    window.EventSource = previousEventSource;
    global.IS_REACT_ACT_ENVIRONMENT = previousAct;
    window.localStorage.removeItem('matisse-ambient-sound');
    window.localStorage.removeItem('matisse-language');
  }
  expect(streams[0].close).toHaveBeenCalledTimes(1);
});
