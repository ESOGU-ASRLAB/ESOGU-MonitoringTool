import { Box3, Vector3 } from 'three';

export const PROXIMITY_MM = 20;
export const COLLISION_CELLS = [
  { id: 'door', cellId: 'door-assembly', name: 'cell-door', expected: ['solid-door', 'window-door', 'door-stand'] },
  { id: 'inspection', cellId: 'dual-inspection', name: 'cell-inspection', expected: ['chassis'] },
  { id: 'screwdriving', cellId: 'screwdriving', name: 'cell-screwdriving', expected: ['solid-door', 'window-door', 'door-stand'] },
  { id: 'pickPlace', cellId: 'pick-place', name: 'cell-pickPlace', expected: ['chassis'] },
  { id: 'monitoring', cellId: 'monitoring', name: 'cell-monitoring', expected: ['chassis'] },
  { id: 'otokar', cellId: 'bus-inspection', name: 'cell-otokar', expected: ['bus'] },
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


export function createCollisionMonitor() {
  const listeners = new Set();
  let snapshot = { cell: null, rows: [], recent: [], unavailable: false };
  let previous = new Set();
  const notify = () => listeners.forEach((listener) => listener());
  return {
    read: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    select(cell) {
      snapshot = { ...snapshot, cell, rows: [], unavailable: false };
      previous.clear();
      notify();
    },
    markUnavailable() {
      snapshot = { ...snapshot, rows: [], unavailable: true };
      previous.clear();
      notify();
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
      snapshot = { ...snapshot, rows, recent: [...recent, ...snapshot.recent].slice(0, 16), unavailable: false };
      notify();
    },
  };
}
