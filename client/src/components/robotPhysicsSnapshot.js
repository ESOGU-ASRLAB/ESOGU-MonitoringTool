import { Quaternion, Vector3 } from 'three';
import { boundsGapSquared, collectCollisionCell, forEachCollisionPair, PROXIMITY_MM } from './robotCollisions';

const RANGE_M = PROXIMITY_MM / 1000;
const RETAIN_SAMPLES = 60;

export function createPhysicsCapture() {
  const sent = new Map();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  let sample = 0;

  return function capture(scene, cell) {
    const snapshot = collectCollisionCell(scene, cell);
    if (!snapshot?.robots.length) return null;
    sample += 1;

    const poses = new Map();
    const definitions = [];
    const transfers = [];
    const pairs = [];

    function capturePart(part, staticMesh) {
      const { mesh } = part;
      const { geometry } = mesh;
      const existing = poses.get(mesh);
      if (existing) return existing.id;

      mesh.matrixWorld.decompose(position, rotation, scale);
      const id = [mesh.id, geometry.id, ...scale.toArray().map((value) => value.toPrecision(10))].join('/');
      poses.set(mesh, {
        id,
        position: { x: position.x, y: position.y, z: position.z },
        rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
      });
      const alreadySent = sent.has(id);
      sent.set(id, sample);
      if (alreadySent) return id;

      const attribute = geometry.getAttribute('position');
      const vertices = new Float32Array(attribute.count * 3);
      for (let i = 0; i < attribute.count; i += 1) {
        vertices[3 * i] = attribute.getX(i) * scale.x;
        vertices[3 * i + 1] = attribute.getY(i) * scale.y;
        vertices[3 * i + 2] = attribute.getZ(i) * scale.z;
      }
      const indices = !staticMesh ? null : geometry.index
        ? Uint32Array.from(geometry.index.array)
        : Uint32Array.from({ length: attribute.count }, (_, i) => i);

      definitions.push({ id, vertices, indices });
      transfers.push(vertices.buffer);
      if (indices) transfers.push(indices.buffer);
      return id;
    }

    // Cull distant pairs before copying vertices or sending work to the worker.
    forEachCollisionPair(snapshot, (a, b, first, second) => {
      if (boundsGapSquared(a.bounds, b.bounds) > RANGE_M ** 2) return;
      const robot = snapshot.robots[first].row.id;
      const otherRobot = second === null || second === first ? null : snapshot.robots[second].row.id;
      pairs.push({
        a: capturePart(a, a.part === 'axis1'),
        b: capturePart(b, second === null || b.part === 'axis1'),
        part: a.part,
        target: b.part,
        robot,
        otherRobot,
      });
    });

    // Old LOD meshes and parts outside the scan can release their worker memory.
    const removed = [];
    for (const [id, lastSample] of sent) {
      if (sample - lastSample < RETAIN_SAMPLES) continue;
      sent.delete(id);
      removed.push(id);
    }
    return {
      input: { definitions, poses: [...poses.values()], pairs, removed, range: RANGE_M, complete: snapshot.complete },
      transfers,
    };
  };
}
