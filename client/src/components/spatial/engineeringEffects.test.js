import * as THREE from 'three';
import { applyEngineering } from './engineeringEffects';
import { DEFAULT_ENGINEERING } from './spatialModel';

function buildFixtureScene() {
  const scene = new THREE.Scene();

  const monitoring = new THREE.Group();
  monitoring.name = 'cell-monitoring';
  const robotMat = new THREE.MeshStandardMaterial({ color: '#68767c', roughness: 0.44, metalness: 0.05 });
  const robotMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), robotMat);
  robotMesh.name = 'live-ur10e';
  robotMesh.castShadow = true;
  robotMat.side = THREE.DoubleSide;
  monitoring.add(robotMesh);

  const pickCell = new THREE.Group();
  pickCell.name = 'cell-pickPlace';
  const cabinetMat = new THREE.MeshStandardMaterial({ color: '#2d3135', roughness: 0.48, metalness: 0.04 });
  const cabinetInstanced = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.1, 0.4), cabinetMat, 7);
  cabinetInstanced.name = 'cabinet-server-units';
  pickCell.add(cabinetInstanced);

  const decoration = new THREE.Group();
  decoration.name = 'engineering-decoration';
  const shutterPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 3.63);
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#878d90', clippingPlanes: [shutterPlane] });
  const shutterMesh = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), shutterMat);
  shutterMesh.name = 'garage-door-curtain';
  decoration.add(shutterMesh);

  const shadowMat = new THREE.ShaderMaterial({ transparent: true });
  const shadowBatch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), shadowMat, 4);
  shadowBatch.name = 'warehouse-contact-shadows';
  decoration.add(shadowBatch);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: '#96999a' }));
  floor.name = 'hall-floor';

  scene.add(monitoring, pickCell, decoration, floor);

  const cells = new Map([
    ['monitoring', [monitoring]],
    ['pick-place', [pickCell]],
  ]);
  const assets = new Map([
    ['ur10e', robotMesh],
  ]);

  return { scene, cells, assets, robotMesh, robotMat, cabinetInstanced, cabinetMat, shutterMesh, shutterMat, shadowBatch, floor };
}

test('applies and cleanly restores X-Ray, wireframe and section planes on standard and instanced meshes while preserving garage-door clipping', () => {
  const { scene, cells, assets, robotMesh, robotMat, cabinetInstanced, cabinetMat, shutterMat } = buildFixtureScene();
  const renderer = { localClippingEnabled: true };

  const restore = applyEngineering({
    scene,
    renderer,
    settings: {
      ...DEFAULT_ENGINEERING,
      xray: true,
      wireframe: true,
      opacity: 0.25,
      section: { enabled: true, axis: 'y', position: 1.5, reverse: false },
    },
    cells,
    assets,
    projection: null,
  });

  // Both regular and instanced workcell meshes get cloned overrides without mutating original shared materials.
  expect(robotMesh.material).not.toBe(robotMat);
  expect(robotMesh.material.transparent).toBe(true);
  expect(robotMesh.material.opacity).toBe(0.25);
  expect(robotMesh.material.wireframe).toBe(true);
  expect(robotMesh.material.clippingPlanes).toHaveLength(1);
  expect(robotMesh.material.side).toBe(THREE.FrontSide);
  expect(robotMesh.material.depthWrite).toBe(false);
  expect(robotMesh.castShadow).toBe(false);
  expect(robotMat.transparent).toBe(false);
  expect(robotMat.wireframe).toBe(false);

  expect(cabinetInstanced.material).not.toBe(cabinetMat);
  expect(cabinetInstanced.material.transparent).toBe(true);
  expect(cabinetInstanced.material.wireframe).toBe(true);
  expect(cabinetInstanced.material.clippingPlanes).toHaveLength(1);
  expect(cabinetMat.wireframe).toBe(false);

  // Garage door clipping stays untouched.
  expect(shutterMat.clippingPlanes).toHaveLength(1);
  expect(renderer.localClippingEnabled).toBe(true);

  restore();

  expect(robotMesh.material).toBe(robotMat);
  expect(robotMesh.material.side).toBe(THREE.DoubleSide);
  expect(robotMesh.castShadow).toBe(true);
  expect(cabinetInstanced.material).toBe(cabinetMat);
  expect(shutterMat.clippingPlanes).toHaveLength(1);
  // localClippingEnabled stays true because the scene still has GarageDoors clipping planes.
  expect(renderer.localClippingEnabled).toBe(true);
});

test('isolates a single asset while keeping floor visible and restores instanced shadows and peer cells', () => {
  const { scene, cells, assets, robotMesh, cabinetInstanced, shadowBatch, floor } = buildFixtureScene();
  const renderer = { localClippingEnabled: true };

  const restore = applyEngineering({
    scene,
    renderer,
    settings: { ...DEFAULT_ENGINEERING, isolate: 'ur10e' },
    cells,
    assets,
    projection: null,
  });

  expect(robotMesh.layers.mask).toBe(1);
  expect(floor.layers.mask).toBe(1);
  expect(cabinetInstanced.layers.mask).toBe(0);
  expect(shadowBatch.layers.mask).toBe(0);

  restore();

  expect(cabinetInstanced.layers.mask).toBe(1);
  expect(shadowBatch.layers.mask).toBe(1);
  expect(robotMesh.layers.mask).toBe(1);
});
