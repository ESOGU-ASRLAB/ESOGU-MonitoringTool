import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AmbientSound from './AmbientSound';

let root;
let container;
let play;
let pause;

const render = (props) => act(() => root.render(<AmbientSound {...props} />));

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  play = jest.fn(() => Promise.resolve());
  pause = jest.fn();
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play });
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pause });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

test('plays both looped tracks quietly and lowers them while the guide is active', () => {
  render({ play: true });

  const tracks = [...container.querySelectorAll('audio')];
  expect(tracks).toHaveLength(2);
  expect(tracks.every((track) => track.loop)).toBe(true);
  expect(tracks.map((track) => track.getAttribute('src'))).toEqual([
    '/assets/audio/car-engine.ogg',
    '/assets/audio/robot-arm.ogg',
  ]);
  expect(tracks.map((track) => track.volume)).toEqual([0.08, 0.08]);
  expect(play).toHaveBeenCalledTimes(2);

  render({ play: true, ducked: true });
  expect(tracks.map((track) => track.volume)).toEqual([0.03, 0.03]);

  render({ play: false, ducked: true });
  expect(pause).toHaveBeenCalledTimes(2);
});

test('applies split ambient/equipment mix, mutes smoothly and cancels animation frame on unmount', () => {
  const queued = [];
  const origRaf = window.requestAnimationFrame;
  const origCaf = window.cancelAnimationFrame;
  const cancelSpy = jest.fn();
  window.requestAnimationFrame = jest.fn((cb) => { queued.push(cb); return queued.length; });
  window.cancelAnimationFrame = cancelSpy;
  try {
    render({ play: true, mix: { master: 0.5, ambient: 1, equipment: 0.25, muted: false } });
    act(() => {
      if (queued.length) queued[queued.length - 1](0);
      if (queued.length > 1) queued[queued.length - 1](200);
    });
    const tracks = [...container.querySelectorAll('audio')];
    expect(tracks[0].volume).toBeCloseTo(0.04, 5);
    expect(tracks[1].volume).toBeCloseTo(0.01, 5);

    render({ play: true, mix: { master: 0.5, ambient: 1, equipment: 0.25, muted: true } });
    act(() => {
      const idx = queued.length - 1;
      queued[idx](0);
      if (queued.length - 1 > idx) queued[queued.length - 1](200);
    });
    expect(tracks[0].volume).toBe(0);
    expect(tracks[1].volume).toBe(0);

    // Unmounting cleans up both audio playback and any pending rAF fade.
    act(() => root.unmount());
    expect(pause).toHaveBeenCalled();
    expect(cancelSpy).toHaveBeenCalled();
  } finally {
    window.requestAnimationFrame = origRaf;
    window.cancelAnimationFrame = origCaf;
    // Recreate root for afterEach cleanup.
    root = createRoot(container);
  }
});
