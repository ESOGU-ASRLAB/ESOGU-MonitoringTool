import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { ASSETS, ASSET_BY_ID, ASSET_CELLS } from '../assetRegistry';
import { getPeer, usePeers } from '../presence';
import { readRobotFeed } from '../telemetryStream';
import { GUIDE_DETAILS, GUIDE_SHOTS, measureGuideSubject, visibleInScene } from '../guide/guideShots';
import { applyEngineering, cellNodes, within } from './engineeringEffects';
import { canSelectSceneAsset, distanceBetween, FACTORY_BOUNDS, mapHeading, orthographicPose, sectionPlane } from './spatialModel';

const hallBox = new THREE.Box3(
  new THREE.Vector3(FACTORY_BOUNDS.minX, 0, FACTORY_BOUNDS.minZ),
  new THREE.Vector3(FACTORY_BOUNDS.maxX, 5.2, FACTORY_BOUNDS.maxZ),
);
const projected = new THREE.Vector3();
const supportingIds = ASSETS.filter(({ kind }) => !['robot', 'gantry'].includes(kind)).map(({ id }) => id);

function assetWorldCenter(object, box, out) {
  const bounds = measureGuideSubject(object, box);
  return bounds ? bounds.getCenter(out) : object.getWorldPosition(out);
}

function syncSceneObjects(scene, cache, scratch, forceBounds = false) {
  let modified = false;
  for (const asset of ASSETS) {
    const previous = cache.assets.get(asset.id);
    if (within(previous, scene)) continue;
    const node = asset.resolve(scene);
    if (node !== previous) {
      if (node) cache.assets.set(asset.id, node);
      else cache.assets.delete(asset.id);
      modified = true;
    }
  }
  for (const cell of ASSET_CELLS) {
    const nodes = cellNodes(scene, cell);
    const previous = cache.cells.get(cell.id);
    const unchanged = previous?.length === nodes.length && nodes.every((node, index) => node === previous[index]);
    if (unchanged && !forceBounds) continue;
    cache.cells.set(cell.id, nodes);
    scratch.box.makeEmpty();
    for (const node of nodes) scratch.box.expandByObject(node);
    if (scratch.box.isEmpty()) cache.bounds.delete(cell.id);
    else cache.bounds.set(cell.id, { id: cell.id, min: scratch.box.min.toArray(), max: scratch.box.max.toArray(),
      position: scratch.box.getCenter(scratch.position).toArray() });
    if (!unchanged) modified = true;
  }
  return modified;
}

function OrthographicView({ view, cellId, settled }) {
  const { get, set, scene, size } = useThree();
  const projection = useMemo(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 200), []);
  const transition = useRef(null);
  useLayoutEffect(() => {
    if (!view || get().gl.xr.isPresenting) return;
    const original = get().camera;
    const box = new THREE.Box3();
    for (const node of cellNodes(scene, ASSET_CELLS.find((cell) => cell.id === cellId))) box.expandByObject(node);
    const aspect = size.width / Math.max(1, size.height);
    const { eye, target, up, halfHeight } = orthographicPose(view, aspect, box.isEmpty() ? hallBox : box);
    projection.left = -halfHeight * aspect;
    projection.right = halfHeight * aspect;
    projection.top = halfHeight;
    projection.bottom = -halfHeight;
    projection.position.copy(eye);
    projection.up.copy(up);
    projection.lookAt(target);
    projection.zoom = 1;
    transition.current = null;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      transition.current = { from: original.position.clone(), fromRotation: original.quaternion.clone(),
        eye, rotation: projection.quaternion.clone(), elapsed: 0 };
      projection.position.copy(original.position);
      projection.quaternion.copy(original.quaternion);
    }
    projection.updateMatrixWorld();
    projection.updateProjectionMatrix();
    set({ camera: projection });
    return () => {
      transition.current = null;
      if (get().camera === projection) set({ camera: original });
    };
  }, [view, cellId, settled, size.width, size.height, scene, projection, get, set]);
  useFrame((_, delta) => {
    const flight = transition.current;
    if (!flight) return;
    flight.elapsed += Math.min(delta, 0.08);
    const fraction = Math.min(1, flight.elapsed / 0.55);
    const eased = fraction * fraction * (3 - 2 * fraction);
    projection.position.lerpVectors(flight.from, flight.eye, eased);
    projection.quaternion.slerpQuaternions(flight.fromRotation, flight.rotation, eased);
    projection.updateMatrixWorld();
    if (fraction === 1) transition.current = null;
  });
  return null;
}

function visibleSurfaces(scene, camera) {
  const surfaces = [];
  const helpers = scene.getObjectByName('spatial-helpers');
  scene.traverseVisible((object) => {
    if (object.isMesh && object.layers.test(camera.layers) && !within(object, helpers)) surfaces.push(object);
  });
  return surfaces;
}

function readableHit(hit, plane, cells) {
  const material = Array.isArray(hit.object.material) ? hit.object.material[hit.face?.materialIndex ?? 0] : hit.object.material;
  if (!material?.visible || material.opacity < 0.03) return false;
  if (material.transparent && material.blending === THREE.AdditiveBlending) return false;
  return !plane || !cells.some((root) => within(hit.object, root)) || plane.distanceToPoint(hit.point) >= -0.00001;
}

function useMeasurement(enabled, onPoint, settings, objects) {
  const { gl, get, scene } = useThree();
  const section = settings.section;
  useEffect(() => {
    if (!enabled) return;
    const canvas = gl.domElement;
    const pointer = new THREE.Vector2();
    const ray = new THREE.Raycaster();
    let press;
    const down = (event) => { press = [event.clientX, event.clientY]; };
    const select = (event) => {
      if (event.button !== 0 || !press || Math.hypot(event.clientX - press[0], event.clientY - press[1]) > 5) return;
      const rect = canvas.getBoundingClientRect();
      const camera = get().camera;
      pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      ray.setFromCamera(pointer, camera);
      const plane = section.enabled ? sectionPlane(section) : null;
      const roots = [...objects.current.cells.values()].flat();
      const hit = ray.intersectObjects(visibleSurfaces(scene, camera), false).find((sample) => readableHit(sample, plane, roots));
      if (hit) onPoint(hit.point.toArray());
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('click', select);
    return () => { canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('click', select); };
  }, [enabled, onPoint, section, objects, gl, get, scene]);
}

function Measurements({ points, unit }) {
  return points.map((point, index) => {
    const from = index % 2 ? points[index - 1] : null;
    const size = unit === 'mm' ? 0 : 3;
    return <React.Fragment key={index}>
      <mesh position={point}>
        <sphereGeometry args={[0.065, 10, 8]} />
        <meshBasicMaterial color={index % 2 ? '#65ceed' : '#f5ad44'} depthTest={false} />
      </mesh>
      {from && <>
        <Line points={[from, point]} color="#ffba64" lineWidth={2} depthTest={false} />
        <Html position={from.map((value, axis) => (value + point[axis]) / 2)} center zIndexRange={[7, 0]} style={{ pointerEvents: 'none' }}>
          <span className="spatial-distance-tag">{distanceBetween(from, point, unit).total.toFixed(size)} {unit}</span>
        </Html>
      </>}
    </React.Fragment>;
  });
}

function useDiagnostics(enabled, store) {
  const elapsed = useRef(0);
  const frames = useRef([]);
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    if (!enabled) return;
    const old = gl.info.autoReset;
    gl.info.autoReset = false;
    return () => { gl.info.reset(); gl.info.autoReset = old; };
  }, [enabled, gl]);
  useFrame((_, delta) => {
    if (!enabled) return;
    if (delta > 0) frames.current.push(delta * 1000);
    elapsed.current += delta;
    const render = { ...gl.info.render };
    gl.info.reset();
    if (elapsed.current < 1 || !frames.current.length || !render.calls) return;
    const samples = frames.current.sort((a, b) => a - b);
    const mean = samples.reduce((sum, sample) => sum + sample, 0) / samples.length;
    const percentile = (p) => samples[Math.ceil(samples.length * p) - 1];
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    store.publish({ diagnostics: { fps: 1000 / mean, mean, p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99),
      calls: render.calls, triangles: render.triangles, ...gl.info.memory, resolution: [size.x, size.y],
      rates: ['ur10e', 'kawasaki'].map((id) => {
        const feed = readRobotFeed(id);
        return feed.status === 'live' && feed.cadenceMs ? 1000 / feed.cadenceMs : null;
      }),
      marks: performance.getEntriesByType('mark').filter(({ name }) => name.startsWith('matisse:')).map(({ name, startTime }) => [name.slice(8), startTime]),
    } });
    elapsed.current = 0;
    frames.current = [];
  }, -100);
}

export default function SpatialScene({
  settings, layers, projection, projectionCell, store, mapOpen, diagnostics, selectedId, guideShot, points, unit, onPoint, settled,
}) {
  const { scene, gl } = useThree();
  const peers = usePeers();
  const objects = useRef({ assets: new Map(), cells: new Map(), bounds: new Map() });
  const clock = useRef({ elapsed: 1, heading: 0 });
  const geometryRevision = useRef(0);
  const axes = useRef(null);
  const restore = useRef(null);
  const styleActive = Boolean(projection || settings.isolate || settings.hidden.length || !settings.scenery ||
    !settings.workers || !settings.supporting || settings.xray || settings.wireframe || settings.section.enabled);
  const visibleLabels = layers.assets || layers.cells || layers.telemetry || layers.source || layers.simulation;
  const scratch = useMemo(() => ({ box: new THREE.Box3(), position: new THREE.Vector3(), direction: new THREE.Vector3(), ray: new THREE.Raycaster(),
    scale: new THREE.Vector3() }), []);

  useEffect(() => () => { restore.current?.(); restore.current = null; }, []);
  useEffect(() => { if (!visibleLabels) store.publish({ labels: [] }); }, [visibleLabels, store]);

  useLayoutEffect(() => {
    clock.current.elapsed = 1;
    syncSceneObjects(scene, objects.current, scratch, true);
    restore.current?.();
    restore.current = styleActive
      ? applyEngineering({ scene, renderer: gl, settings, ...objects.current, projection, supportingIds })
      : null;
    store.publish({ activeAssets: objects.current.assets.size });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleActive, settings.isolate, settings.hidden, settings.scenery, settings.workers, settings.supporting,
    settings.xray, settings.wireframe, settings.opacity, settings.section, projection, settled, scene, gl, store, scratch]);

  useDiagnostics(diagnostics, store);
  useMeasurement(settings.measuring, onPoint, settings, objects);
  useFrame(({ camera }, delta) => {
    if (gl.xr.isPresenting) return;
    const target = objects.current.assets.get(selectedId);
    if (axes.current) {
      axes.current.visible = Boolean(target);
      if (target) {
        target.matrixWorld.decompose(scratch.position, axes.current.quaternion, scratch.scale);
        assetWorldCenter(target, scratch.box, axes.current.position);
      }
    }
    clock.current.elapsed += delta;
    const revision = scene.userData.inspectionGeometryRevision ?? 0;
    const replaced = revision !== geometryRevision.current;
    if (clock.current.elapsed < 0.3 && !replaced) return;
    geometryRevision.current = revision;
    clock.current.elapsed = 0;
    const cache = objects.current;
    if (syncSceneObjects(scene, cache, scratch, replaced) || replaced) {
      restore.current?.();
      restore.current = styleActive ? applyEngineering({ scene, renderer: gl, settings, ...cache, projection, supportingIds }) : null;
      store.publish({ activeAssets: cache.assets.size });
    }
    if (!mapOpen && !visibleLabels) return;

    const cameraPosition = camera.getWorldPosition(scratch.position).toArray();
    camera.getWorldDirection(scratch.direction);
    clock.current.heading = mapHeading(scratch.direction.x, scratch.direction.z, clock.current.heading);
    const cells = [...cache.bounds.values()];
    const assets = [...cache.assets].map(([id, object]) => ({
      id, position: assetWorldCenter(object, scratch.box, scratch.position).toArray(),
      shown: visibleInScene(object, scene) && canSelectSceneAsset(ASSET_BY_ID[id], settings, ASSET_BY_ID[settings.isolate]),
      status: id === 'monitoring-agv' ? readRobotFeed('kawasaki').status : readRobotFeed(id).status,
    }));
    const labels = [];
    if (visibleLabels && !projection) {
      const candidates = [...(layers.cells ? cells.map((entry) => ({ ...entry, cell: true })) : []),
        ...assets.filter(({ shown, id }) => shown && (layers.assets || layers.source ||
          (layers.telemetry && ASSET_BY_ID[id].source === 'physical') || (layers.simulation && ASSET_BY_ID[id].source === 'simulation')))]
        .map((entry) => ({ ...entry, distance: scratch.position.fromArray(entry.position).distanceTo(camera.position) }))
        .filter(({ distance }) => distance < 22)
        .sort((a, b) => (b.id === selectedId) - (a.id === selectedId) || a.distance - b.distance);
      const obstacles = visibleSurfaces(scene, camera);
      const cameraPoint = new THREE.Vector3(...cameraPosition);
      const clipping = settings.section.enabled ? sectionPlane(settings.section) : null;
      const cellRoots = [...cache.cells.values()].flat();
      for (const entry of candidates.slice(0, 12)) {
        const position = scratch.position.fromArray(entry.position);
        position.y = entry.cell ? entry.max[1] + 0.28 : position.y + 0.65;
        projected.copy(position).project(camera);
        if (Math.abs(projected.x) > 0.87 || Math.abs(projected.y) > 0.78 || Math.abs(projected.z) > 1) continue;
        scratch.ray.set(cameraPoint, scratch.direction.subVectors(position, cameraPoint).normalize());
        scratch.ray.far = cameraPoint.distanceTo(position) - 0.25;
        const targetRoot = cache.assets.get(entry.id);
        const hit = scratch.ray.intersectObjects(obstacles, false).find((sample) =>
          !within(sample.object, targetRoot) && !cache.cells.get(entry.id)?.some((root) => within(sample.object, root)) &&
          readableHit(sample, clipping, cellRoots));
        if (hit) continue;
        const x = (projected.x + 1) * 50, y = (1 - projected.y) * 50;
        if (labels.some((label) => Math.abs(label.x - x) < 13 && Math.abs(label.y - y) < 8)) continue;
        labels.push({ id: entry.id, status: entry.status, cell: entry.cell, x, y });
        if (labels.length >= 5) break;
      }
    }
    const destination = (GUIDE_SHOTS[GUIDE_DETAILS[guideShot]?.context || guideShot])?.center ?? null;
    const visitors = layers.visitors ? peers.map(({ id }) => ({ id, pose: getPeer(id)?.pose })).filter(({ pose }) => pose) : [];
    store.publish({ map: { cells, assets, camera: cameraPosition, heading: clock.current.heading, destination, visitors }, labels });
  });

  return <>
    <OrthographicView view={projection} cellId={projectionCell} settled={settled} />
    <group name="spatial-helpers">
      {settings.grid && <gridHelper args={[48, 48, '#3765a5', '#6687ad']} position={[0, 0.015, 0]} />}
      {layers.frames && <><axesHelper args={[1.4]} position={[0, 0.02, 0]} /><axesHelper ref={axes} args={[0.65]} /></>}
      <Measurements points={points} unit={unit} />
    </group>
  </>;
}
