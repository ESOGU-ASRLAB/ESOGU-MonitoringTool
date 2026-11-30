import catalog from './catalog.json';
import releases from './approved.json';
import { coverage, traceability } from './model.js';

export { catalog, releases };
export const assessment = () => traceability(catalog, releases);
export const summary = () => coverage(assessment());
export const revision = (id = releases.assessedRevision) => releases.revisions.find((entry) => entry.id === id);

const conditionKeys = ['browser', 'renderer', 'backend', 'driver', 'viewport', 'logicalDisplay', 'nativeDpr', 'renderDpr',
  'quality', 'path', 'durationMs', 'refreshHz'];
export function matchedPerformance(left, right) {
  if (!left || !right || left.classification !== 'gpu' || right.classification !== 'gpu') return false;
  return conditionKeys.every((key) => left.conditions[key] != null
    && JSON.stringify(left.conditions[key]) === JSON.stringify(right.conditions[key]))
    && ['powerSource', 'powerScheme', 'powerOverlay', 'hardwareAcceleration'].every((key) =>
      (left.conditions[key] ?? null) === (right.conditions[key] ?? null));
}
