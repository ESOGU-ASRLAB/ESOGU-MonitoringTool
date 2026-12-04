import { BoxGeometry, Group, Matrix4, Mesh } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { COLLISION_CELLS, createCollisionMonitor } from './robotCollisions';
import { createCollisionCapture } from './robotCollisionSnapshot';
import { createMeshCollisionAnalyzer } from './robotMeshCollisionEngine';

const door = COLLISION_CELLS[0];

function createScanner() {
  const capture = createCollisionCapture({ exact: true });
  const analyze = createMeshCollisionAnalyzer();
  return (scene) => analyze(capture(scene, door).input);
}

function fixture() {
  const scene = new Group();
  const cell = new Group();
  const ur = new Group();
  const tcp = new Group();
  const upperArm = new Mesh(new BoxGeometry(100, 100, 100));
  const panel = new Mesh(new BoxGeometry(0.1, 0.1, 0.1));
  cell.name = door.name;
  ur.userData.collisionRobot = { id: 'ur10e-04', axes: { current: [1, 2, 3, 4, 5, 6] }, tool: { current: tcp } };
  upperArm.name = 'upperarm';
  upperArm.scale.setScalar(0.001);
  panel.userData.collisionObstacle = 'solid-door';
  scene.add(cell);
  cell.add(ur, panel);
  ur.add(upperArm, tcp);
  return { scene, panel, ur };
}

test('reports mesh intersection and proximity in mm with mixed CAD units', () => {
  const { scene, panel } = fixture();
  const scan = createScanner();
  panel.position.x = 0.095;
  expect(scan(scene, door)[0]).toMatchObject({
    complete: false, tcp: [0, 0, 0], findings: [{ part: 'upperarm', target: 'solid-door', mm: 0 }],
  });
  panel.position.x = 0.11;
  expect(scan(scene, door)[0].findings[0].mm).toBeCloseTo(10);
  panel.position.x = 0.125;
  expect(scan(scene, door)[0].findings).toEqual([]);
  panel.position.x = 0.095;
  panel.visible = false;
  expect(scan(scene, door)[0].findings).toEqual([]);
});

test('only exempts intentional fastening contact with the fitting', () => {
  const { scene, panel, ur } = fixture();
  const bit = new Mesh(new BoxGeometry(0.1, 0.1, 0.1));
  bit.name = 'fastening-bit';
  bit.position.x = 1;
  ur.add(bit);
  panel.position.x = 1.08;
  const scan = createScanner();
  expect(scan(scene, door)[0].findings[0]).toMatchObject({ part: 'fastening-bit', target: 'solid-door', mm: 0 });
  panel.userData.collisionObstacle = 'fitting';
  expect(scan(scene, door)[0].findings).toEqual([]);
});

test('distance pruning agrees with the reference BVH for rotated meshes', () => {
  const { scene, panel, ur } = fixture();
  const robotGeometry = ur.getObjectByName('upperarm').geometry.clone().scale(0.001, 0.001, 0.001);
  const panelGeometry = panel.geometry.clone();
  const reference = new MeshBVH(robotGeometry);
  panelGeometry.boundsTree = new MeshBVH(panelGeometry);
  const relative = new Matrix4();
  const scan = createScanner();
  for (const angle of [0.15, 0.45, 0.78]) {
    panel.rotation.set(angle / 2, angle, 0);
    for (const x of [0.09, 0.12, 0.14]) {
      panel.position.set(x, 0.02, 0.03);
      panel.updateMatrix();
      relative.copy(panel.matrix);
      const intersecting = reference.intersectsGeometry(panelGeometry, relative);
      const hit = reference.closestPointToGeometry(panelGeometry, relative);
      const findings = scan(scene)[0].findings;
      if (intersecting) expect(findings[0].mm).toBe(0);
      else if (hit.distance <= 0.02) expect(findings[0].mm).toBeCloseTo(hit.distance * 1000, 4);
      else expect(findings).toEqual([]);
    }
  }
});

test('records a new contact only on entry and stores the pose at contact', () => {
  const { scene, panel, ur } = fixture();
  const scan = createScanner();
  const monitor = createCollisionMonitor();
  panel.position.x = 0.095;
  monitor.publish(scan(scene, door), 1000);
  ur.userData.collisionRobot.axes.current[0] = 42;
  monitor.publish(scan(scene, door), 1200);
  expect(monitor.read().recent).toHaveLength(1);
  expect(monitor.read().recent[0].row.axes[0]).toBe(1);
  panel.position.x = 0.15;
  monitor.publish(scan(scene, door), 1400);
  panel.position.x = 0.095;
  monitor.publish(scan(scene, door), 1600);
  expect(monitor.read().recent.map(({ time }) => time)).toEqual([1600, 1000]);
});
