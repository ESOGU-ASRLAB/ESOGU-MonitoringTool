/* eslint-env es2021, worker */
import { createMeshCollisionAnalyzer } from './robotMeshCollisionEngine';

const scan = createMeshCollisionAnalyzer();
globalThis.onmessage = ({ data }) => {
  globalThis.postMessage(scan(data));
};
