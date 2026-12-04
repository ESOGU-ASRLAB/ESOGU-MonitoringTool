/** @jest-environment node */
import { BoxGeometry, Group, Mesh } from 'three';
import { COLLISION_CELLS } from './robotCollisions';
import { createRapierContactAnalyzer } from './robotPhysicsEngine';
import { createCollisionCapture } from './robotCollisionSnapshot';

const door = COLLISION_CELLS[0];
let analyzer;

beforeAll(async () => {
  analyzer = await createRapierContactAnalyzer();
});

afterAll(() => analyzer?.dispose());

function sceneFixture() {
  const scene = new Group();
  const cell = new Group();
  const robot = new Group();
  const tcp = new Group();
  const arm = new Mesh(new BoxGeometry(100, 100, 100));
  const obstacle = new Mesh(new BoxGeometry(0.1, 0.1, 0.1));
  cell.name = door.name;
  robot.userData.collisionRobot = { id: 'ur10e-04', axes: { current: [0, 0, 0, 0, 0, 0] }, tool: { current: tcp } };
  arm.name = 'upperarm';
  arm.scale.setScalar(0.001);
  obstacle.userData.collisionObstacle = 'solid-door';
  scene.add(cell);
  cell.add(robot, obstacle);
  robot.add(arm, tcp);
  return { scene, arm, obstacle };
}

test('Rapier reports penetration, world coordinates and a positive gap in mixed CAD units', () => {
  const { scene, obstacle } = sceneFixture();
  const capture = createCollisionCapture();
  obstacle.position.x = 0.09;
  const first = capture(scene, door);
  expect(first.input.definitions).toHaveLength(2);
  expect(first.transfers).toHaveLength(3);

  const hit = analyzer.scan({ ...first.input, epoch: 1 });
  expect(hit.complete).toBe(false);
  expect(hit.contacts[0]).toMatchObject({ robot: 'ur10e-04', part: 'upperarm', target: 'solid-door' });
  expect(hit.contacts[0].mm).toBeCloseTo(-10, 1);
  expect(hit.contacts[0].point[0]).toBeCloseTo(45, 1);

  obstacle.position.x = 0.11;
  const next = capture(scene, door);
  expect(next.input.definitions).toHaveLength(0);
  expect(analyzer.scan({ ...next.input, epoch: 1 }).contacts[0].mm).toBeCloseTo(10, 1);
  expect(analyzer.scan({ ...next.input, range: 0.005, epoch: 1 }).contacts).toEqual([]);

  obstacle.position.x = 0.2;
  const far = capture(scene, door);
  expect(far.input.pairs).toHaveLength(0);
  expect(analyzer.scan({ ...far.input, epoch: 1 }).contacts).toEqual([]);

  let expired;
  for (let i = 0; i < 59; i += 1) expired = capture(scene, door).input;
  expect(expired.removed).toHaveLength(2);
  analyzer.scan({ ...expired, epoch: 1 });
  obstacle.position.x = 0.09;
  const reloaded = capture(scene, door).input;
  expect(reloaded.definitions).toHaveLength(2);
  expect(analyzer.scan({ ...reloaded, epoch: 1 }).contacts[0].mm).toBeCloseTo(-10, 1);
});

test('skips the designed base-to-rail contact and resets collider state on a workcell change', () => {
  const { scene, arm, obstacle } = sceneFixture();
  arm.name = 'base';
  obstacle.userData.collisionObstacle = 'rail';
  obstacle.position.x = 0.09;
  const capture = createCollisionCapture();
  expect(capture(scene, door).input.pairs).toHaveLength(0);
  arm.name = 'upperarm';
  const first = capture(scene, door).input;
  expect(analyzer.scan({ ...first, epoch: 2 }).contacts).toHaveLength(1);
  const withoutDefinitions = { ...first, definitions: [] };
  expect(analyzer.scan({ ...withoutDefinitions, epoch: 3 })).toEqual({ complete: false, contacts: [], total: 0 });
});
