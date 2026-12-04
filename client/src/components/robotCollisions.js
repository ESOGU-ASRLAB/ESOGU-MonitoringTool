import { Box3, BufferGeometry, Matrix4, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const PROXIMITY_MM = 20;
export const COLLISION_CELLS = [
  { id: 'door', name: 'cell-door', expected: ['solid-door', 'window-door', 'door-stand'] },
  { id: 'inspection', name: 'cell-inspection', expected: ['chassis'] },
  { id: 'screwdriving', name: 'cell-screwdriving', expected: ['solid-door', 'window-door', 'door-stand'] },
  { id: 'pickPlace', name: 'cell-pickPlace', expected: ['chassis'] },
  { id: 'monitoring', name: 'cell-monitoring', expected: ['chassis'] },
  { id: 'otokar', name: 'cell-otokar', expected: ['bus'] },
];

const FURNITURE = { 'cell-conveyor': 'conveyor', 'cell-worktable': 'table', 'cell-ur-rail': 'rail' };
const ARM_LINKS = ['base', 'shoulder', 'upperarm', 'forearm', 'wrist1', 'wrist2', 'wrist3'];
// Matches the rigid parts covered by the offline Otokar cross-arm audit, plus the rail self-checks.
const GANTRY_ARM = ['axis3_outer', 'axis4', 'axis5', 'camera'];

function visibleInScene(object) {
  for (let node = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

function partBounds(mesh, part, link, fasteningContact) {
  const { geometry, matrixWorld } = mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return { mesh, part, link, fasteningContact, bounds: new Box3().copy(geometry.boundingBox).applyMatrix4(matrixWorld) };
}

function robotParts(root, gantry) {
  const parts = [];
  root.traverseVisible((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position?.count) return;
    if (gantry) {
      for (let node = mesh; node !== root; node = node.parent) {
        const part = node.userData.inspectionPart;
        if (part === 'axis1' || GANTRY_ARM.includes(part)) {
          parts.push(partBounds(mesh, part));
          break;
        }
        if (node.name === 'camera-flange-adapter') {
          parts.push(partBounds(mesh, 'camera'));
          break;
        }
      }
      return;
    }
    const link = mesh.name.startsWith('RS005L_J') ? Number(mesh.name.at(-1)) : ARM_LINKS.indexOf(mesh.name);
    if (link >= 0 && link <= 6) {
      parts.push(partBounds(mesh, ARM_LINKS[link], link));
      return;
    }
    // Include the tool's mounted surfaces and skip the optional joint axes drawn for debugging.
    for (let node = mesh; node !== root; node = node.parent) {
      if (node.name === 'fastening-bit' || node.name === 'fastening-clamp') {
        parts.push(partBounds(mesh, node.name, 7, true));
        break;
      }
      if (node.name.startsWith('guide-') || mesh.name === 'tool0') {
        parts.push(partBounds(mesh, 'tool', 7));
        break;
      }
    }
  });
  return parts;
}

function obstacleName(mesh, cell) {
  for (let node = mesh; node !== cell; node = node.parent) {
    const name = node.userData.collisionObstacle || FURNITURE[node.name];
    if (name) return name;
    if (node.name === 'inspection-bus-body') return 'bus';
  }
  return null;
}

function railPosition(root, cell) {
  for (let node = root.parent; node !== cell; node = node.parent) {
    if (node.userData.collisionRail) return -node.position.z * 1000;
  }
  return null;
}

function selfPair(a, b, gantry) {
  if (gantry) return [a.part, b.part].includes('axis1') && a.part !== b.part;
  // Adjacent links share a joint. The mounted flange, tool and wrist form one assembly.
  return Math.abs(a.link - b.link) > 1 && !(Math.min(a.link, b.link) === 5 && Math.max(a.link, b.link) === 7);
}

function environmentPair(a, b) {
  return !(a.link === 0 && b.part === 'rail') && !(a.fasteningContact && b.part === 'fitting');
}

export function boundsGapSquared(a, b) {
  const x = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
  const y = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
  const z = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
  return x * x + y * y + z * z;
}

export function collectCollisionCell(scene, spec) {
  const cell = scene.getObjectByName(spec.name);
  if (!cell || !visibleInScene(cell)) return null;
  cell.updateWorldMatrix(true, true);
  const gantry = spec.id === 'otokar';
  const point = new Vector3();
  const roots = [];
  const obstacles = [];
  cell.traverseVisible((node) => {
    if (node.userData.collisionRobot) roots.push(node);
    if (!node.isMesh || !node.geometry?.attributes.position?.count) return;
    const obstacle = obstacleName(node, cell);
    if (obstacle) obstacles.push(partBounds(node, obstacle));
  });
  const robots = roots.map((root) => {
    const { id, axes, tool } = root.userData.collisionRobot;
    const parts = robotParts(root, gantry);
    const tip = gantry ? root.getObjectByName('camera-mount') : tool?.current;
    const ready = gantry
      ? GANTRY_ARM.every((part) => parts.some((entry) => entry.part === part))
      : ARM_LINKS.every((part) => parts.some((entry) => entry.part === part)) && Boolean(tip?.parent);
    return {
      parts, ready, row: {
        id, cell: spec.id, gantry, axes: axes.current.slice(), railMm: railPosition(root, cell),
        tcp: tip?.parent ? point.setFromMatrixPosition(tip.matrixWorld).toArray() : null,
      },
    };
  });
  const required = gantry ? spec.expected : [...Object.values(FURNITURE), ...spec.expected];
  const complete = robots.length === 2 && robots.every(({ ready }) => ready) &&
    required.every((part) => obstacles.some((obstacle) => obstacle.part === part));
  return { robots, obstacles, gantry, complete };
}

// Both engines check the same workcell pairs and ignore designed contacts.
export function forEachCollisionPair({ robots, obstacles, gantry }, visit) {
  robots.forEach((robot, index) => {
    for (const [j, a] of robot.parts.entries()) {
      for (const b of robot.parts.slice(j + 1)) {
        if (selfPair(a, b, gantry)) visit(a, b, index, index);
      }
      for (const b of obstacles) {
        if (environmentPair(a, b)) visit(a, b, index, null);
      }
      for (let k = index + 1; k < robots.length; k += 1) {
        for (const b of robots[k].parts) {
          if (gantry && (a.part === 'axis1' || b.part === 'axis1')) continue;
          visit(a, b, index, k);
        }
      }
    }
  });
}

export function createCollisionScanner() {
  const relative = new Matrix4();
  const worldA = new Matrix4();
  const worldB = new Matrix4();
  const scale = new Vector3();
  const geometries = new WeakMap();
  const maxGap = PROXIMITY_MM / 1000;

  function prepare(part, world) {
    const { geometry, matrixWorld } = part.mesh;
    const units = scale.setFromMatrixScale(matrixWorld).x;
    // These meshes have uniform scales. Use metre units on both sides of the
    // BVH query so its local-space distance bounds are comparable.
    world.copy(matrixWorld).scale(scale.setScalar(1 / units));
    let variants = geometries.get(geometry);
    if (!variants) {
      variants = new Map();
      geometries.set(geometry, variants);
    }
    const key = units.toPrecision(10);
    if (!variants.has(key)) {
      // The BVH reorders triangle indices. Keep the collision geometry private
      // so it never changes a rendered mesh or its material groups.
      const collider = new BufferGeometry();
      collider.setAttribute('position', geometry.attributes.position.clone());
      if (geometry.index) collider.setIndex(geometry.index.clone());
      collider.scale(units, units, units);
      collider.boundsTree = new MeshBVH(collider);
      variants.set(key, collider);
    }
    return variants.get(key);
  }

  function distance(a, b) {
    const gapSquared = boundsGapSquared(a.bounds, b.bounds);
    if (gapSquared > maxGap * maxGap) return Infinity;
    const geometry = prepare(a, worldA);
    const other = prepare(b, worldB);
    relative.copy(worldA).invert().multiply(worldB);
    if (gapSquared === 0 && geometry.boundsTree.intersectsGeometry(other, relative)) return 0;
    const hit = geometry.boundsTree.closestPointToGeometry(other, relative, {}, null, 1e-7, maxGap);
    return hit ? hit.distance * 1000 : Infinity;
  }

  function scan(scene, spec) {
    const snapshot = collectCollisionCell(scene, spec);
    if (!snapshot) return [];
    const { robots, complete } = snapshot;
    const findings = robots.map(() => new Map());

    function record(index, a, b, mm, otherId) {
      if (mm > PROXIMITY_MM) return;
      const key = [a.part, otherId, b.part].join('/');
      if (mm < (findings[index].get(key)?.mm ?? Infinity)) {
        findings[index].set(key, { key, part: a.part, target: b.part, otherId, mm });
      }
    }

    forEachCollisionPair(snapshot, (a, b, index, other) => {
      const mm = distance(a, b);
      record(index, a, b, mm, other === null ? undefined : robots[other].row.id);
      if (other !== null && other !== index) record(other, b, a, mm, robots[index].row.id);
    });

    return robots.map(({ row }, index) => ({
      ...row,
      complete,
      findings: [...findings[index].values()].sort((a, b) => a.mm - b.mm),
    }));
  }

  return scan;
}

export function createCollisionMonitor() {
  const listeners = new Set();
  let snapshot = { rows: [], recent: [] };
  let previous = new Set();
  return {
    read: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    publish(rows, time = Date.now()) {
      const touching = new Set();
      const recent = [];
      for (const row of rows) {
        for (const finding of row.findings) {
          if (finding.mm !== 0) continue;
          const key = `${row.cell}/${row.id}/${finding.key}`;
          touching.add(key);
          if (!previous.has(key)) recent.push({ row, finding, key, time });
        }
      }
      previous = touching;
      snapshot = { rows, recent: [...recent, ...snapshot.recent].slice(0, 16) };
      listeners.forEach((listener) => listener());
    },
  };
}
