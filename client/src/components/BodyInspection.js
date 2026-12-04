import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import CaptureFlash, { captureStrength, captureSurface, showCaptureFlash } from './CaptureFlash';
import { inspection } from './inspectionState';
import { trackHeads } from './otokarHeads';

// World bounds of the installed body. Coverage uses the same length bins
// regardless of which level of detail is currently displayed.
const BODY = new THREE.Box3(new THREE.Vector3(-5.18, 1.51, -8.23), new THREE.Vector3(-2.66, 4.36, 3.74));
const BINS = 48;
const DEFECT_EVERY = [4, 10];
const MAX_DEFECTS = 7;
const HOLD_COMPLETE = 8;
const CAPTURE_INTERVAL = 2.6;

function makeRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export default function BodyInspection({ active }) {
  const scene = useThree((state) => state.scene);
  const headCache = useRef({});
  const underbodyFlash = useRef(null);
  const roofFlash = useRef(null);
  const captures = useRef([{ sequence: -1, hit: null }, { sequence: -1, hit: null }]);
  const run = useRef({ covered: new Set(), nextFind: 6, completedAt: null, elapsed: 0, lastFrame: null, scanStartedAt: 0 });
  const random = useMemo(() => makeRandom(20260927), []);
  const scratch = useMemo(() => ({
    head: new THREE.Vector3(), spot: new THREE.Vector3(), direction: new THREE.Vector3(),
    raycaster: new THREE.Raycaster(),
  }), []);

  useEffect(() => {
    if (active) return;
    run.current.lastFrame = null;
    inspection.status = 'IDLE';
    showCaptureFlash(underbodyFlash.current, null, 0);
    showCaptureFlash(roofFlash.current, null, 0);
  }, [active]);

  useFrame(({ clock }) => {
    if (!active) return;
    const state = run.current;
    const frameTime = clock.elapsedTime;
    state.elapsed += Math.max(0, frameTime - (state.lastFrame ?? frameTime));
    state.lastFrame = frameTime;
    const now = state.elapsed;
    const heads = trackHeads(scene, frameTime, headCache.current);
    const { head, spot, direction, raycaster } = scratch;

    if (state.completedAt !== null) {
      inspection.status = 'COMPLETE';
      if (now - state.completedAt > HOLD_COMPLETE) {
        state.completedAt = null;
        state.scanStartedAt = now;
        state.covered.clear();
        state.nextFind = now + 4;
        inspection.defects = 0;
        inspection.progress = 0;
        inspection.cycle += 1;
      }
    }

    heads.forEach((mount, i) => {
      const flash = i === 0 ? underbodyFlash.current : roofFlash.current;
      if (mount) mount.getWorldPosition(head);
      const alongBody = mount && head.z > BODY.min.z - 3.2 && head.z < BODY.max.z + 3.2;
      if (!alongBody || state.completedAt !== null) {
        showCaptureFlash(flash, null, 0);
        return;
      }

      // The underbody head aims up at the floor pan and the upper head at
      // the underside of the roof. The approximate aim point drives coverage;
      // the visible pulse is placed only on a ray hit on the actual body.
      spot.copy(head).clamp(BODY.min, BODY.max);
      if (head.y > BODY.min.y + 0.3 && head.x > BODY.min.x - 1.5 && head.x < BODY.max.x + 1.5) {
        spot.x = THREE.MathUtils.clamp(head.x, BODY.min.x + 0.2, BODY.max.x - 0.2);
        spot.y = BODY.max.y - 0.05;
        spot.z = THREE.MathUtils.clamp(head.z, BODY.min.z + 0.2, BODY.max.z - 0.2);
      } else if (spot.equals(head)) {
        spot.y = BODY.min.y;
      }

      const exposureTime = now + i * CAPTURE_INTERVAL / 2;
      const sequence = Math.floor(exposureTime / CAPTURE_INTERVAL);
      const strength = captureStrength(exposureTime % CAPTURE_INTERVAL);
      const capture = captures.current[i];
      if (strength && capture.sequence !== sequence) {
        const body = scene.getObjectByName('inspection-bus-body');
        direction.subVectors(spot, head).normalize();
        capture.sequence = sequence;
        capture.hit = body ? captureSurface(raycaster, [body], head, direction, 4) : null;
      }
      showCaptureFlash(flash, capture.hit, strength);

      const bin = Math.floor(((spot.z - BODY.min.z) / (BODY.max.z - BODY.min.z)) * BINS);
      if (bin >= 0 && bin < BINS) state.covered.add(bin);

      if (now >= state.nextFind && inspection.defects < MAX_DEFECTS) {
        state.nextFind = now + DEFECT_EVERY[0] + random() * (DEFECT_EVERY[1] - DEFECT_EVERY[0]);
        inspection.defects += 1;
      }
    });

    if (state.completedAt === null) {
      inspection.progress = state.covered.size / BINS;
      if (state.covered.size >= BINS) {
        state.completedAt = now;
        inspection.completedCycles += 1;
        inspection.lastScanSeconds = now - state.scanStartedAt;
        inspection.status = 'COMPLETE';
      } else {
        inspection.status = 'SCANNING';
      }
    }
  });

  return (
    <group name="bus-inspection-captures">
      <CaptureFlash flashRef={underbodyFlash} size={0.44} />
      <CaptureFlash flashRef={roofFlash} size={0.44} />
    </group>
  );
}
