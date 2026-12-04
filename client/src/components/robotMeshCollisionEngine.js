import { Box3, BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { ExtendedTriangle, MeshBVH } from 'three-mesh-bvh';
import { boundsGapSquared } from './robotCollisions';

const intersectsTriangles = (a, b) => a.intersectsTriangle(b);

function triangleBounds(box, triangle) {
  return box.makeEmpty().expandByPoint(triangle.a).expandByPoint(triangle.b).expandByPoint(triangle.c);
}

function createMeshDistance() {
  const inverse = new Matrix4();
  const secondInFirst = new Box3();
  const firstLeaf = new Box3();
  const firstLeafInSecond = new Box3();
  const secondTriangleBounds = new Box3();
  const candidates = [];

  return function distance(first, second, relative, range) {
    if (first.boundsTree.bvhcast(second.boundsTree, relative, { intersectsTriangles })) return 0;

    inverse.copy(relative).invert();
    secondInFirst.copy(second.boundingBox).applyMatrix4(relative);
    const vertices = first.getAttribute('position');
    const indices = first.index;
    let best = range;
    let found = false;

    // Prune with conservative bounds. Only surviving triangle pairs need a
    // surface-distance query, which is expensive on the bus and fixtures.
    first.boundsTree.shapecast({
      boundsTraverseOrder: (box) => boundsGapSquared(box, secondInFirst),
      intersectsBounds: (_box, _leaf, score) => score <= best * best,
      intersectsRange: (offset, count, _contained, _depth, _node, box) => {
        firstLeaf.copy(box);
        firstLeafInSecond.copy(box).applyMatrix4(inverse);
        if (boundsGapSquared(firstLeaf, secondInFirst) > best * best) return false;
        for (let i = 0; i < count; i += 1) {
          const entry = candidates[i] ?? (candidates[i] = { triangle: new ExtendedTriangle(), bounds: new Box3() });
          const { triangle } = entry;
          const index = (offset + i) * 3;
          triangle.a.fromBufferAttribute(vertices, indices.getX(index));
          triangle.b.fromBufferAttribute(vertices, indices.getX(index + 1));
          triangle.c.fromBufferAttribute(vertices, indices.getX(index + 2));
          triangle.needsUpdate = true;
          triangleBounds(entry.bounds, triangle);
        }
        return second.boundsTree.shapecast({
          boundsTraverseOrder: (target) => boundsGapSquared(firstLeafInSecond, target),
          intersectsBounds: (_target, _leaf, score) => score <= best * best,
          intersectsTriangle: (triangle) => {
            triangle.a.applyMatrix4(relative);
            triangle.b.applyMatrix4(relative);
            triangle.c.applyMatrix4(relative);
            triangle.needsUpdate = true;
            triangleBounds(secondTriangleBounds, triangle);
            if (boundsGapSquared(firstLeaf, secondTriangleBounds) > best * best) return false;
            for (let i = 0; i < count; i += 1) {
              const candidate = candidates[i];
              if (boundsGapSquared(candidate.bounds, secondTriangleBounds) > best * best) continue;
              const gap = candidate.triangle.distanceToTriangle(triangle);
              if (gap > best) continue;
              found = true;
              best = gap;
              if (best === 0) return true;
            }
            return false;
          },
        });
      },
    });
    return found ? best * 1000 : Infinity;
  };
}

export function createMeshCollisionAnalyzer() {
  const meshes = new Map();
  const recentByCell = new Map();
  const relative = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const unitScale = new Vector3(1, 1, 1);
  const distance = createMeshDistance();

  return function scan({ definitions, poses, pairs, removed, range, complete, rows }) {
    for (const id of removed) meshes.delete(id);
    for (const { id, vertices, indices } of definitions) {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(vertices, 3));
      if (indices) geometry.setIndex(new BufferAttribute(indices, 1));
      geometry.boundsTree = new MeshBVH(geometry);
      meshes.set(id, geometry);
    }
    const colliders = new Map(poses.map((pose) => {
      const { position: p, rotation: q, id, geometryId } = pose;
      const world = new Matrix4().compose(position.set(p.x, p.y, p.z), rotation.set(q.x, q.y, q.z, q.w), unitScale);
      return [id, { world, geometryId }];
    }));

    const cell = rows[0].cell;
    const previous = recentByCell.get(cell);
    const latest = new Map();
    recentByCell.set(cell, latest);
    const findings = new Map(rows.map(({ id }) => [id, new Map()]));

    function record(robot, part, target, mm, otherId) {
      if (mm > range * 1000) return;
      const key = [part, otherId, target].join('/');
      const robotFindings = findings.get(robot);
      if (mm < (robotFindings.get(key)?.mm ?? Infinity)) robotFindings.set(key, { key, part, target, otherId, mm });
    }

    for (const { a, b, part, target, robot, otherRobot, self } of pairs) {
      const first = colliders.get(a);
      const second = colliders.get(b);
      relative.copy(first.world).invert().multiply(second.world);
      const key = [a, b, first.geometryId, second.geometryId, range].join('|');
      const cached = previous?.get(key);
      const stationary = cached?.transform.every((value, i) => Math.abs(value - relative.elements[i]) < 1e-9);
      let mm = cached?.mm;
      if (!stationary) {
        const firstGeometry = meshes.get(first.geometryId);
        const secondGeometry = meshes.get(second.geometryId);
        mm = distance(firstGeometry, secondGeometry, relative, range);
      }

      latest.set(key, { transform: relative.toArray(), mm });
      record(robot, part, target, mm, self ? robot : otherRobot ?? undefined);
      if (otherRobot) record(otherRobot, target, part, mm, robot);
    }

    return rows.map((row) => ({
      ...row,
      complete,
      findings: [...findings.get(row.id).values()].sort((a, b) => a.mm - b.mm),
    }));
  };
}
