import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ADAPTIVE_DPR, createAdaptiveState, sampleAdaptive } from './factoryGraphics';

export function FactoryAnimationClock() {
  const clock = useThree((state) => state.clock);
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    let hiddenAt;
    const visibility = () => {
      if (gl.xr.isPresenting) hiddenAt = undefined;
      else if (document.hidden) hiddenAt = clock.elapsedTime;
      else if (hiddenAt !== undefined) {
        // Resume visual simulation time. Telemetry and replay use source timestamps.
        clock.elapsedTime = hiddenAt;
        clock.oldTime = performance.now();
        hiddenAt = undefined;
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [clock, gl]);
  return null;
}

export function AdaptiveResolution({ onTier }) {
  const controller = useRef(null);
  if (!controller.current) controller.current = createAdaptiveState();
  useFrame((_, delta) => {
    if (document.hidden) return;
    if (sampleAdaptive(controller.current, delta * 1000)) onTier(ADAPTIVE_DPR[controller.current.tier]);
  }, -95);
  useEffect(() => () => onTier(1), [onTier]);
  return null;
}

export function FactoryExposure({ value }) {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const previous = gl.toneMappingExposure;
    gl.toneMappingExposure = value;
    return () => { gl.toneMappingExposure = previous; };
  }, [gl, value]);
  return null;
}

export function CaptureFrame({ request }) {
  useFrame(({ gl }) => {
    const pending = request.current;
    if (!pending) return;
    request.current = null;
    // The subscriber runs before the scene render. The microtask runs after
    // frame subscribers and the renderer, before the browser composites.
    queueMicrotask(() => pending(gl.domElement));
  });
  return null;
}

export function CameraRestore({ restore, controlsRef, onDone }) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    if (!restore) return;
    camera.position.copy(restore.position);
    camera.quaternion.copy(restore.quaternion);
    camera.fov = restore.fov;
    camera.updateProjectionMatrix();
    if (restore.target && controlsRef.current) {
      controlsRef.current.target.copy(restore.target);
    }
    onDone?.();
  }, [restore, camera, controlsRef, onDone]);
  return null;
}
