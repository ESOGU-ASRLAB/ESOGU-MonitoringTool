import { BoxGeometry, Group, Mesh } from 'three';
import { COLLISION_CELLS, createCollisionMonitor, createCollisionScanner } from './robotCollisions';

const door = COLLISION_CELLS[0];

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
  const scan = createCollisionScanner();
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
  const scan = createCollisionScanner();
  expect(scan(scene, door)[0].findings[0]).toMatchObject({ part: 'fastening-bit', target: 'solid-door', mm: 0 });
  panel.userData.collisionObstacle = 'fitting';
  expect(scan(scene, door)[0].findings).toEqual([]);
});

test('records a new contact only on entry and stores the pose at contact', () => {
  const { scene, panel, ur } = fixture();
  const scan = createCollisionScanner();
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
