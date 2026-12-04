import React, { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils';
import { useRealism } from './realismContext';
import { MARKING, PAINT } from './scenePalette';
import { brushedGrain, matteGrain } from './surfaceGrain';

/*
 * Guard perimeter markings, bolted fence feet, and a wired guard sensor.
 * Cell-local coordinates, Y-up, south/front towards +z.
 */

// The guarding spans x -3.29..1.75 and z -3.65..1.21 (cabinet included); the
// tape runs 0.3 m outside it, 0.08 m wide, just over the realistic floor.
const TAPE = { x0: -3.6, x1: 2.05, z0: -3.95, z1: 1.5, width: 0.08, y: 0.007, tile: 0.32 };
// These are the actual end posts of the front and north guarding panels.
const FENCE_FEET = Object.freeze([
  [-3.235, 1.025], [-2.786, 1.005], [-1.536, 1.005],
  [0.334, 1.005], [1.584, 1.005],
  [-2.866, -3.594], [-1.616, -3.594], [0.492, -3.594], [1.742, -3.594],
]);
const FOOT_PLATE = new THREE.BoxGeometry(0.14, 0.014, 0.14);
const FOOT_BOLT = new THREE.CylinderGeometry(0.007, 0.007, 0.006, 8);
const CONDUIT_GEO = (() => {
  const h = new THREE.BoxGeometry(2.78, 0.024, 0.024).translate(0.31, 0.074, 1.075);
  const v = new THREE.BoxGeometry(0.024, 0.81, 0.024).translate(1.7, 0.49, 1.075);
  const merged = mergeGeometries([h, v], false);
  h.dispose();
  v.dispose();
  return merged;
})();
const SENSOR_CASE_GEO = new THREE.BoxGeometry(0.115, 0.14, 0.065);
const SENSOR_FACE_GEO = new THREE.BoxGeometry(0.087, 0.106, 0.012);
const SENSOR_LED_GEO = new THREE.BoxGeometry(0.035, 0.014, 0.004);
const HAZARD_TAPE_GEO = (() => {
  const { x0, x1, z0, z1, width, tile } = TAPE;
  const strip = (length, [px, py, pz], yaw) => {
    const geometry = new THREE.PlaneGeometry(length, width);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * (length / tile));
    geometry.rotateX(-Math.PI / 2);
    if (yaw) geometry.rotateY(yaw);
    geometry.translate(px, py, pz);
    return geometry;
  };
  const parts = [
    strip(x1 - x0 + width, [(x0 + x1) / 2, TAPE.y, z0], 0),
    strip(x1 - x0 + width, [(x0 + x1) / 2, TAPE.y, z1], 0),
    strip(z1 - z0 - width, [x0, TAPE.y, (z0 + z1) / 2], Math.PI / 2),
    strip(z1 - z0 - width, [x1, TAPE.y, (z0 + z1) / 2], Math.PI / 2),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
})();

function stripes() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = MARKING.bay.color;
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = PAINT.structure.color;
  for (let x = -64; x < 160; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 16, 32);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

let shared = null;
function materials() {
  if (shared) return shared;
  shared = {
    tapeMaterial: new THREE.MeshStandardMaterial({ map: stripes(), roughness: 0.68, metalness: 0, roughnessMap: matteGrain, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    footing: new THREE.MeshStandardMaterial({ ...PAINT.structure, roughnessMap: matteGrain }),
    bolt: new THREE.MeshStandardMaterial({ color: '#333b40', metalness: 0.78, roughness: 0.36, roughnessMap: brushedGrain }),
    sensorFace: new THREE.MeshStandardMaterial({ color: '#22292c', metalness: 0.12, roughness: 0.44, roughnessMap: matteGrain }),
    conduit: new THREE.MeshStandardMaterial({ color: '#42494d', metalness: 0.62, roughness: 0.48, roughnessMap: brushedGrain }),
    sensorGreen: new THREE.MeshStandardMaterial({ color: '#39bd68', emissive: '#188c42', emissiveIntensity: 1.2 }),
    sensorAmber: new THREE.MeshStandardMaterial({ color: '#c58c2d', emissive: '#9b5f09', emissiveIntensity: 0.6 }),
  };
  return shared;
}

function FenceFootings() {
  const plateRef = useRef(null);
  const boltRef = useRef(null);
  const { footing, bolt } = materials();
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    let boltIndex = 0;
    FENCE_FEET.forEach(([x, z], plateIndex) => {
      matrix.makeTranslation(x, 0.008, z);
      plateRef.current.setMatrixAt(plateIndex, matrix);
      for (const dx of [-0.048, 0.048]) {
        for (const dz of [-0.048, 0.048]) {
          matrix.makeTranslation(x + dx, 0.019, z + dz);
          boltRef.current.setMatrixAt(boltIndex++, matrix);
        }
      }
    });
    plateRef.current.instanceMatrix.needsUpdate = true;
    plateRef.current.computeBoundingBox();
    plateRef.current.computeBoundingSphere();
    boltRef.current.instanceMatrix.needsUpdate = true;
    boltRef.current.computeBoundingBox();
    boltRef.current.computeBoundingSphere();
  }, []);
  return (
    <>
      <instancedMesh ref={plateRef} args={[FOOT_PLATE, footing, FENCE_FEET.length]} receiveShadow dispose={null} />
      <instancedMesh ref={boltRef} args={[FOOT_BOLT, bolt, FENCE_FEET.length * 4]} dispose={null} />
    </>
  );
}

/* A small interlock status sensor on the outer face of the east front post.
 * Its conduit follows the guard's low rail to the controller cabinet; neither
 * crosses the robot or the operator's working space. */
function GuardSensor({ running }) {
  const { footing, sensorFace, conduit, sensorGreen, sensorAmber } = materials();
  return (
    <group>
      <mesh geometry={CONDUIT_GEO} material={conduit} receiveShadow dispose={null} />
      <group position={[1.7, 0.9, 1.1]}>
        <mesh geometry={SENSOR_CASE_GEO} material={footing} dispose={null} />
        <mesh geometry={SENSOR_FACE_GEO} material={sensorFace} position={[0, 0, 0.038]} dispose={null} />
        <mesh geometry={SENSOR_LED_GEO} material={running ? sensorGreen : sensorAmber} position={[0, 0.027, 0.045]} dispose={null} />
      </group>
    </group>
  );
}

function HazardTape() {
  const { tapeMaterial } = materials();
  return <mesh geometry={HAZARD_TAPE_GEO} material={tapeMaterial} receiveShadow dispose={null} />;
}

export default function CellDressing({ running }) {
  const realistic = useRealism();
  if (!realistic) return null;
  return (
    <group>
      <HazardTape />
      <FenceFootings />
      <GuardSensor running={running} />
    </group>
  );
}
