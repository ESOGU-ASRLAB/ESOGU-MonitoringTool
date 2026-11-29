import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../otokar/scene_inspection.mjs';
import { readGeometryFile } from '../otokar/glb_geometry.mjs';
import { MeshBVH } from '../../client/node_modules/three-mesh-bvh/src/index.js';
import * as THREE from '../../client/node_modules/three/build/three.module.js';

const root = join(ROOT, 'client/public/meshes/bus-inspection');
const sampleSize = 96;
function inspect(relative) {
  const file = join(root, relative);
  const buffer = readFileSync(file);
  const glb = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)));
  const geometry = readGeometryFile(file);
  const positions = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const triangles = (geometry.index?.count ?? positions.count) / 3;
  const boundsM = [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()];
  if (!Number.isInteger(triangles) || boundsM.flat().some((v) => !Number.isFinite(v))
    || positions.array.some((value) => !Number.isFinite(value))) throw new Error('Invalid geometry: ' + relative);
  if (geometry.index?.array.some((index) => index >= positions.count)) throw new Error('Invalid indices: ' + relative);
  const nodes = glb.nodes.map(({ name, children, translation, rotation, scale, matrix }) => ({
    name: name ?? null, children: children ?? [], translation, rotation, scale, matrix }));
  const invalidNormals = normals ? Array.from({ length: normals.count }, (_, i) =>
    Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i))).filter((n) => !Number.isFinite(n) || Math.abs(n - 1) > 0.1).length : null;
  return { model: { identity: relative, sha256: createHash('sha256').update(buffer).digest('hex'),
    units: 'm', modelFrame: 'GLB scene origins', nodes, boundsM, vertices: positions.count, triangles,
    material: glb.materials?.map(({ name }) => name ?? 'authored GLB material') ?? ['runtime material assignment'],
    normalCount: normals?.count ?? 0, invalidNormals }, geometry };
}
function directional(source, target) {
  const points = source.attributes.position;
  const bvh = new MeshBVH(target, { indirect: true });
  const vertex = new THREE.Vector3();
  const count = Math.min(sampleSize, points.count);
  const distances = Array.from({ length: count }, (_, index) => {
    vertex.fromBufferAttribute(points, Math.floor(index * points.count / count));
    return bvh.closestPointToPoint(vertex).distance * 1000;
  });
  return { samples: count, meanMm: distances.reduce((a, b) => a + b, 0) / count, maximumMm: Math.max(...distances) };
}

const pairs = [];
for (const [group, part] of [['robot1', 'axis1_chain'], ['robot2', 'axis1_chain'], ['bus', 'body']]) {
  const reference = inspect(group + '/hi/' + part + '.glb');
  for (const tier of ['lo', 'vr']) {
    const derived = inspect(group + '/' + tier + '/' + part + '.glb');
    pairs.push({ reference: reference.model, derived: derived.model,
      models: 'Visualization LOD only', conversionMethod: 'Repository display GLB tiers. Refer to scripts/otokar/optimize_stages.mjs and build_vr_tier.mjs.',
      toleranceMm: null, referenceToDerived: directional(reference.geometry, derived.geometry),
      derivedToReference: directional(derived.geometry, reference.geometry) });
  }
}
console.log(JSON.stringify({ executedAt: new Date().toISOString(), classification: 'cad', sourceCadStatus: 'BLOCKED',
  method: 'Fixed-stride vertex samples, directional nearest triangle-surface distances in mm. This sampling is not area-uniform and does not bound maximum deviation.', pairs }, null, 2));
