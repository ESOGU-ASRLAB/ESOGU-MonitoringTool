import React from 'react';
import * as THREE from 'three';

const NORMAL = new THREE.Vector3(0, 0, 1);
let falloff;

function flashTexture() {
  if (falloff) return falloff;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.35, '#bfbfbf');
  gradient.addColorStop(0.72, '#383838');
  gradient.addColorStop(1, '#000000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  falloff = new THREE.CanvasTexture(canvas);
  return falloff;
}

// One short exposure pulse with a falloff, measured in simulation seconds.
export function captureStrength(seconds) {
  if (seconds < 0 || seconds >= 0.16) return 0;
  return Math.min(seconds / 0.035, (0.16 - seconds) / 0.125);
}

export function captureSurface(raycaster, surfaces, origin, direction, far) {
  raycaster.set(origin, direction);
  raycaster.far = far;
  const [hit] = raycaster.intersectObjects(surfaces, true);
  if (!hit?.face) return null;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (normal.dot(direction) > 0) normal.negate();
  return { point: hit.point, normal };
}

export function showCaptureFlash(mesh, hit, strength) {
  if (!mesh) return;
  mesh.visible = Boolean(hit && strength > 0);
  if (!mesh.visible) return;
  mesh.position.copy(hit.point).addScaledVector(hit.normal, 0.003);
  mesh.parent.worldToLocal(mesh.position);
  mesh.quaternion.setFromUnitVectors(NORMAL, hit.normal);
  mesh.material.opacity = strength * 0.62;
}

export default function CaptureFlash({ flashRef, size }) {
  // This patch renders only during capture. It adds no scene lights, shadows or full-screen passes.
  return (
    <mesh name="inspection-capture-flash" ref={flashRef} visible={false} raycast={() => null}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial color="#fff4e2" alphaMap={flashTexture()} transparent opacity={0}
        blending={THREE.AdditiveBlending} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}
