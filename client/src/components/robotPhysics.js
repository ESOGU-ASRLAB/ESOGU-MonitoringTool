import { COLLISION_CELLS } from './robotCollisions';
import { createCollisionCapture } from './robotCollisionSnapshot';

export function createPhysicsAnalysis() {
  const listeners = new Set();
  let view = { stage: 'idle', cell: 'door', result: null };
  let worker;
  let capture;
  let epoch = 0;
  let pending = false;

  function publish(stage, result = null, cell = view.cell) {
    view = { stage, cell, result };
    listeners.forEach((listener) => listener());
  }

  function disposeWorker() {
    worker?.terminate();
    worker = null;
    capture = null;
    pending = false;
  }

  function fail() {
    disposeWorker();
    publish('error');
  }

  return {
    read: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      if (worker) return;
      epoch += 1;
      capture = createCollisionCapture();
      publish('loading');
      try {
        const instance = new Worker(new URL(/* webpackChunkName: "robot-physics" */ './robotPhysics.worker.js', import.meta.url));
        worker = instance;
        instance.onmessage = ({ data }) => {
          if (worker !== instance) return;
          if (data.type === 'ready') publish('waiting');
          if (data.type === 'error') fail();
          if (data.type === 'result') {
            pending = false;
            if (data.epoch === epoch) publish('ready', data.result);
          }
        };
        instance.onerror = () => { if (worker === instance) fail(); };
      } catch {
        fail();
      }
    },
    stop() {
      disposeWorker();
      if (view.stage !== 'idle') publish('idle');
    },
    select(cell) {
      if (view.cell === cell || !COLLISION_CELLS.some((spec) => spec.id === cell)) return;
      const stage = view.stage === 'ready' ? 'waiting' : view.stage;
      epoch += 1;
      capture = createCollisionCapture();
      publish(stage, null, cell);
    },
    sample(scene) {
      if (!worker || pending || view.stage === 'loading') return;
      const spec = COLLISION_CELLS.find((cell) => cell.id === view.cell);
      try {
        const captured = capture(scene, spec);
        if (!captured) {
          if (view.stage !== 'waiting') publish('waiting');
          return;
        }
        pending = true;
        worker.postMessage({ ...captured.input, epoch }, captured.transfers);
      } catch {
        fail();
      }
    },
  };
}
