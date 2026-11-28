import * as THREE from 'three';
import { ASSETS, ASSET_CELLS } from '../assetRegistry';
import { GUIDE_SHOTS } from '../guide/guideShots';
import { applyEngineering, cellNodes } from './engineeringEffects';
import { canSelectSceneAsset, DEFAULT_ENGINEERING, DEFAULT_SECTION, distanceBetween, FACTORY_BOUNDS,
  mapHeading, MAP_HEIGHT, MAP_WIDTH, orthographicPose, QUALITY_PRESETS, savedQuality, sectionPlane, worldToMap } from './spatialModel';

test('floor plan and heading share the factory bounds and +X east / -Z north convention', () => {
  const { minX, minZ, maxX, maxZ } = FACTORY_BOUNDS;
  expect(worldToMap(minX, minZ)).toEqual([0, 0]);
  expect(worldToMap(maxX, maxZ)).toEqual([MAP_WIDTH, MAP_HEIGHT]);
  expect(worldToMap(0, 0)).toEqual([MAP_WIDTH / 2, MAP_HEIGHT / 2]);
  expect([mapHeading(0, -1), mapHeading(1, 0), mapHeading(0, 1), mapHeading(-1, 0)]).toEqual([0, 90, 180, -90]);
  expect(mapHeading(0, 0, -66)).toBe(-66);
});

test('distance uses transformed world coordinates and scales every component to millimetres', () => {
  const fixture = new THREE.Group();
  fixture.scale.set(2, 1, 2);
  fixture.position.set(-4, 2, 6);
  fixture.rotation.y = Math.PI / 2;
  const a = fixture.localToWorld(new THREE.Vector3()).toArray();
  const b = fixture.localToWorld(new THREE.Vector3(1.5, 4, 0)).toArray();
  expect(distanceBetween(a, b)).toEqual({ total: 5, horizontal: 3, vertical: 4 });
  expect(distanceBetween(a, b, 'mm')).toEqual({ total: 5000, horizontal: 3000, vertical: 4000 });
});

test('the same six registered cells provide scene roots and existing safe camera shots', () => {
  const scene = new THREE.Scene();
  ASSET_CELLS.flatMap(({ sceneObjects }) => sceneObjects).forEach((name) => {
    const node = new THREE.Group();
    node.name = name;
    scene.add(node);
  });
  expect(ASSET_CELLS).toHaveLength(6);
  expect(ASSETS).toHaveLength(24);
  for (const cell of ASSET_CELLS) {
    expect(cellNodes(scene, cell)).toHaveLength(cell.sceneObjects.length);
    expect(GUIDE_SHOTS[cell.shot]).toBeDefined();
  }
  const bus = ASSET_CELLS.find(({ id }) => id === 'bus-inspection');
  expect(cellNodes(scene, bus)).toHaveLength(3);
  const target = ASSETS.find(({ id }) => id === 'robot1');
  expect(canSelectSceneAsset(target, { ...DEFAULT_ENGINEERING, isolate: bus.id })).toBe(true);
  expect(canSelectSceneAsset(target, { ...DEFAULT_ENGINEERING, isolate: 'pick-place' })).toBe(false);
  expect(canSelectSceneAsset(target, { ...DEFAULT_ENGINEERING, hidden: ['robot1'] })).toBe(false);
});

test('orthographic presets fit a workcell in a portrait viewport', () => {
  const box = new THREE.Box3(new THREE.Vector3(-4, 0, -8), new THREE.Vector3(5, 4, 7));
  const aspect = 0.47;
  for (const view of ['isometric', 'top', 'front', 'side']) {
    const { eye, up, target, halfHeight } = orthographicPose(view, aspect, box);
    const camera = new THREE.OrthographicCamera(-halfHeight * aspect, halfHeight * aspect, halfHeight, -halfHeight, 0.05, 200);
    camera.position.copy(eye);
    camera.up.copy(up);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const projected = new THREE.Vector3(x, y, z).project(camera);
      expect(Math.max(Math.abs(projected.x), Math.abs(projected.y))).toBeLessThan(1);
    }
    expect(eye.distanceTo(target)).toBeGreaterThan(0);
  }
});

test('section clipping position and reversed direction use model metres', () => {
  for (const axis of ['x', 'y', 'z']) {
    const point = new THREE.Vector3();
    point[axis] = 3.5;
    expect(sectionPlane({ axis, position: 3.5 }).distanceToPoint(point)).toBe(0);
    point[axis] = 4.5;
    expect(sectionPlane({ axis, position: 3.5 }).distanceToPoint(point)).toBe(1);
    expect(sectionPlane({ axis, position: 3.5, reverse: true }).distanceToPoint(point)).toBe(-1);
  }
});

test('visibility, clipping, X-Ray and wireframe restore layer masks and shared material identities', () => {
  const scene = new THREE.Scene(), cell = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ opacity: 0.9 });
  const equipment = new THREE.Mesh(new THREE.BoxGeometry(), material);
  const shared = new THREE.Mesh(new THREE.BoxGeometry(), [material, material]);
  const outside = new THREE.Mesh(new THREE.BoxGeometry(), material);
  cell.add(equipment, shared); scene.add(cell, outside);
  equipment.layers.enable(4);
  shared.visible = false;
  const context = { scene, renderer: { localClippingEnabled: false }, cells: new Map([['cell', [cell]]]), assets: new Map([['unit', equipment]]) };
  const restore = applyEngineering({ ...context, settings: { ...DEFAULT_ENGINEERING, xray: true, wireframe: true, opacity: 0.25,
    section: { ...DEFAULT_SECTION, enabled: true } } });
  const rendered = equipment.material;
  const dispose = jest.spyOn(rendered, 'dispose');
  expect(rendered).not.toBe(material);
  expect(rendered).toMatchObject({ transparent: true, wireframe: true, opacity: 0.25, depthWrite: false });
  expect(rendered.clippingPlanes).toHaveLength(1);
  expect(shared.material).toEqual([rendered, rendered]);
  expect(outside.material).toBe(material);
  expect(context.renderer.localClippingEnabled).toBe(true);
  restore();
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(shared.material[0]).toBe(material);
  expect(equipment.material).toBe(material);
  expect(context.renderer.localClippingEnabled).toBe(false);
  const restoreLayers = applyEngineering({ ...context, settings: { ...DEFAULT_ENGINEERING, isolate: 'unit', hidden: ['unit'] } });
  expect(equipment.layers.mask).toBe(0);
  expect(outside.layers.mask).toBe(0);
  restoreLayers();
  expect(equipment.layers.mask).toBe(17);
  expect(outside.layers.mask).toBe(1);
  expect(shared.visible).toBe(false);
});

test('quality defaults to balanced and restores only a known stored preset', () => {
  expect(savedQuality({ getItem: () => 'high' })).toBe('high');
  expect(savedQuality({ getItem: () => '__proto__' })).toBe('balanced');
  expect(savedQuality({ getItem: () => { throw Error(); } })).toBe('balanced');
  expect(QUALITY_PRESETS.balanced.dpr).toEqual([1, 1.5]);
  expect(QUALITY_PRESETS.performance.post).toBe(false);
  expect(QUALITY_PRESETS.vr.shadows).toBe(1024);
  expect(QUALITY_PRESETS.ultra.dpr[1]).toBeGreaterThan(QUALITY_PRESETS.high.dpr[1]);
});
