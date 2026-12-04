/* eslint-env es2021, worker */
import { createRapierContactAnalyzer } from './robotPhysicsEngine';

createRapierContactAnalyzer().then((analyzer) => {
  globalThis.onmessage = ({ data: input }) => {
    try {
      globalThis.postMessage({ type: 'result', epoch: input.epoch, result: analyzer.scan(input) });
    } catch {
      globalThis.postMessage({ type: 'error' });
    }
  };
  globalThis.postMessage({ type: 'ready' });
}).catch(() => globalThis.postMessage({ type: 'error' }));
