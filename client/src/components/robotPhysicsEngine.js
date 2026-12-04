import RAPIER from '@dimforge/rapier3d-compat';

export async function createRapierContactAnalyzer() {
  await RAPIER.init();
  let world;
  let epoch;
  const colliders = new Map();

  // The poses are prescribed by the twin. Use Rapier's contact solver queries
  // on the sampled transforms without integrating a second robot trajectory.
  function reset(nextEpoch) {
    world?.free();
    world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    colliders.clear();
    epoch = nextEpoch;
  }

  function colliderFor({ vertices, indices }) {
    const descriptor = indices
      ? RAPIER.ColliderDesc.trimesh(vertices, indices)
      : RAPIER.ColliderDesc.convexHull(vertices) ||
        RAPIER.ColliderDesc.trimesh(vertices, Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i));
    return world.createCollider(descriptor);
  }

  function scan({ definitions, poses, pairs, removed, range, complete, epoch: requestedEpoch }) {
    if (epoch !== requestedEpoch) reset(requestedEpoch);
    for (const id of removed) {
      const collider = colliders.get(id);
      if (collider) world.removeCollider(collider, false);
      colliders.delete(id);
    }
    let skipped = 0;
    for (const definition of definitions) {
      try {
        colliders.set(definition.id, colliderFor(definition));
      } catch {
        // A flat or degenerate mesh can fail to produce a valid collider.
        // Pairs using it will make the result partial.
        colliders.set(definition.id, null);
      }
    }
    for (const { id, position, rotation } of poses) {
      const collider = colliders.get(id);
      collider?.setTranslation(position);
      collider?.setRotation(rotation);
    }

    const contacts = new Map();
    for (const { a, b, part, target, robot, otherRobot } of pairs) {
      const first = colliders.get(a);
      const second = colliders.get(b);
      if (!first || !second) {
        skipped += 1;
        continue;
      }
      const contact = first.contactCollider(second, range);
      if (!contact || !Number.isFinite(contact.distance) || contact.distance > range) continue;

      const mm = contact.distance * 1000;
      const key = [robot, part, otherRobot, target].join('/');
      if (mm >= (contacts.get(key)?.mm ?? Infinity)) continue;
      const { point1, point2 } = contact;
      const point = ['x', 'y', 'z'].map((axis) => (point1[axis] + point2[axis]) * 500);
      contacts.set(key, { key, robot, otherRobot, part, target, mm, point });
    }

    const sorted = [...contacts.values()].sort((a, b) => a.mm - b.mm);
    return {
      complete: complete && skipped === 0,
      contacts: sorted.slice(0, 12),
      total: sorted.length,
    };
  }

  return { scan, dispose: () => world?.free() };
}
