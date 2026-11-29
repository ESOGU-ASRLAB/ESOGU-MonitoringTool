// Presentation is a one-way bridge. The live SSE store never reads it.
export function createHistoryPresentation() {
  let sample = null;
  const listeners = new Set();
  return {
    read: () => sample,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    write(next) {
      if (next === sample) return;
      sample = next;
      listeners.forEach((listener) => listener());
    },
  };
}

export function monitoringPose(robotId, live, replaySample) {
  if (!replaySample) return { ...live, visible: true };
  if (replaySample.robotId !== robotId || replaySample.rail == null) return { ...live, visible: false };
  return { joints: replaySample.joints, rail: replaySample.rail, visible: true };
}
