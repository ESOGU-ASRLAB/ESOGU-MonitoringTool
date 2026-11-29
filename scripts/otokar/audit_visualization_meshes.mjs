import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readGeometryFile } from './glb_geometry.mjs';
import { ROOT } from './scene_inspection.mjs';

const folder = path.join(ROOT, 'client/public/meshes/bus-inspection');
const totals = {};
const hashes = new Map();
const files = readdirSync(folder, { recursive: true }).filter((file) => file.endsWith('.glb')).sort();
let invalid = 0;
for (const file of files) {
  const filename = path.join(folder, file);
  const encoded = readFileSync(filename);
  const json = JSON.parse(encoded.subarray(20, 20 + encoded.readUInt32LE(12)));
  const primitive = json.meshes[0].primitives[0];
  const geometry = readGeometryFile(filename);
  const pos = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const indices = geometry.index;
  const box = geometry.boundingBox;
  const tier = path.basename(path.dirname(filename));
  const stats = totals[tier] ??= { meshes: 0, bytes: 0, triangles: 0, vertices: 0, duplicatePositions: 0, degenerateTriangles: 0,
    draco: 0, withNormals: 0, invalidNormalVectors: 0, embeddedMaterials: 0, nonIdentityNodeTransforms: 0 };
  stats.meshes++;
  stats.bytes += encoded.length;
  stats.draco += Number(Boolean(primitive.extensions?.KHR_draco_mesh_compression));
  stats.embeddedMaterials += Number(primitive.material != null);
  stats.nonIdentityNodeTransforms += Number(json.nodes.some((node) =>
    Boolean(node.matrix || node.translation?.some(Boolean) || node.rotation?.some((v, i) => v !== (i === 3 ? 1 : 0)) || node.scale?.some((v) => v !== 1))));
  stats.vertices += pos.count;
  const corners = new Set();
  for (let i = 0; i < pos.count; i++) corners.add([pos.getX(i), pos.getY(i), pos.getZ(i)].join(','));
  stats.duplicatePositions += pos.count - corners.size;
  if (normals) {
    stats.withNormals++;
    for (let i = 0; i < normals.count; i++) {
      const norm = Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i));
      if (!Number.isFinite(norm) || norm < 0.5 || norm > 1.5) stats.invalidNormalVectors++;
    }
  }
  const count = indices?.count ?? pos.count;
  stats.triangles += count / 3;
  if (count % 3 || ![...box.min, ...box.max].every(Number.isFinite) || box.isEmpty()) invalid++;
  const index = (i) => indices ? indices.getX(i) : i;
  for (let i = 0; i < count; i += 3) {
    const a = index(i), b = index(i + 1), c = index(i + 2);
    if (a >= pos.count || b >= pos.count || c >= pos.count) { invalid++; continue; }
    const x = pos.getX(b) - pos.getX(a), y = pos.getY(b) - pos.getY(a), z = pos.getZ(b) - pos.getZ(a);
    const u = pos.getX(c) - pos.getX(a), v = pos.getY(c) - pos.getY(a), w = pos.getZ(c) - pos.getZ(a);
    if (y * w === z * v && z * u === x * w && x * v === y * u) stats.degenerateTriangles++;
  }
  const hash = createHash('sha256').update(Buffer.from(pos.array.buffer));
  if (indices) hash.update(Buffer.from(indices.array.buffer));
  const digest = hash.digest('hex');
  hashes.set(digest, (hashes.get(digest) ?? 0) + 1);
}

console.log(JSON.stringify({ scope: 'Displayed GLB assets, transformed by glTF scene nodes, geometry in model metres',
  files: files.length, invalid, exactRepeatedGeometryGroups: [...hashes.values()].filter((count) => count > 1).length,
  tiers: totals }, null, 2));
process.exitCode = Number(invalid > 0);
