import { createInspector } from '../otokar/scene_inspection.mjs';
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fixtures = [
  { joints: [0, 0, 0, 0, 0, 0], rail: 0 },
  { joints: [17, -73, 28, -112, 41, 13], rail: 0.41 },
  { joints: [-23, 37, -61, 74, -19, 54], rail: 1.65 },
  ...Array.from({ length: 6 }, (_, index) => ({
    joints: Array.from({ length: 6 }, (_, axis) => axis === index ? 37 : 0), rail: 0.2,
  })),
];
const specifications = [
  { id: 'ur10e', component: 'UR10eRobot', axes: ['+z', '+y', '+y', '+y', '-z', '+y'],
    base: [-0.147, 0.58635, 0], yaw: 0 },
  { id: 'kawasaki', component: 'KawasakiRobot', axes: ['-z', '+z', '-z', '+z', '-z', '+z'],
    base: [-2.301949, 0.17, 0], yaw: Math.PI / 2,
    adapter: { position: [0.001, 0.263, 0.26], rotation: [0, Math.PI, 0] } },
];
const xacroPath = 'client/src/meshes/Universal_Robots_ROS2_Description/urdf/ur_macro.xacro';
const xacro = readFileSync(new URL('../../' + xacroPath, import.meta.url), 'utf8');
const urJointNames = ['shoulder_pan_joint', 'shoulder_lift_joint', 'elbow_joint', 'wrist_1_joint', 'wrist_2_joint', 'wrist_3_joint'];
const urReference = urJointNames.map((name) => {
  const joint = xacro.match(new RegExp('name="\\$\\{tf_prefix\\}' + name + '"[^>]*>([\\s\\S]*?)<\\/joint>'))?.[1];
  const vector = (kind) => joint.match(new RegExp('<' + kind + ' xyz="([^"]+)"'))[1].split(/\s+/).map((value) => Number(value) || 0);
  return { joint: name, originM: vector('origin'), axis: vector('axis') };
});

// Three.js authored XYZ Euler rotations apply Z, Y, then X to a column point.
// Evaluate transforms from tool to carriage with independent scalar arithmetic.
function localPoint(point, position, scale, [rx, ry, rz]) {
  let [x, y, z] = point.map((value, axis) => value * scale[axis]);
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  return [x + position[0], y + position[1], z + position[2]];
}

function verify(specification) {
  const { id, axes, component, base, yaw, adapter } = specification;
  const inspector = createInspector({ './liveTelemetry': { publishTelemetry() {} } });
  const root = new THREE.Group();
  const carriage = new THREE.Group();
  carriage.position.fromArray(base);
  carriage.rotation.y = yaw;
  root.add(carriage);
  const jointsRef = {}, toolRef = {}, driveRef = {};
  const robot = inspector.element(inspector.load(component).default, { jointsRef, toolRef, driveRef, reportTelemetry: false });
  inspector.mount(adapter ? inspector.element('group', adapter, robot) : robot, carriage);
  const { createTcpProjector } = inspector.load('history/tcpModel');
  const project = createTcpProjector(id, carriage, toolRef.current, jointsRef.current);
  assert(project && toolRef.current, id + ' mounted model and tool');
  const chain = [];
  for (let node = toolRef.current; node; node = node.parent) {
    chain.push({ position: node.position.toArray(), angles: node.rotation.toArray().slice(0, 3),
      scale: node.scale.toArray(), axis: jointsRef.current.indexOf(node) });
    if (node === carriage) break;
  }
  assert.deepEqual(chain.filter(({ axis }) => axis >= 0).map(({ axis }) => axis), [5, 4, 3, 2, 1, 0]);
  if (id === 'ur10e') {
    chain.forEach(({ axis }, index) => {
      if (axis < 0) return;
      assert.deepEqual(chain[index + 1].position, urReference[axis].originM);
      const [sign, direction] = axes[axis];
      assert.deepEqual(urReference[axis].axis, Array.from('xyz', (key) => key !== direction ? 0 : sign === '-' ? -1 : 1));
    });
  }
  const runs = fixtures.map(({ joints, rail }) => {
    const expected = chain.reduce((point, node, index) => {
      const isCarriage = index === chain.length - 1;
      const position = isCarriage ? [base[0], base[1], -rail] : node.position;
      const angles = [...node.angles];
      if (node.axis >= 0) {
        const [sign, axis] = axes[node.axis];
        angles['xyz'.indexOf(axis)] = (sign === '-' ? -1 : 1) * joints[node.axis] * Math.PI / 180;
      }
      return localPoint(point, position, node.scale, angles);
    }, [0, 0, 0]);
    driveRef.current = joints;
    carriage.position.z = -rail;
    for (const update of inspector.frames) update({}, 0);
    root.updateMatrixWorld(true);
    const mounted = toolRef.current.getWorldPosition(new THREE.Vector3()).toArray();
    const projected = project({ robotId: id, rail, joints });
    const errorMm = (value) => 1000 * Math.hypot(...expected.map((coordinate, axis) => coordinate - value[axis]));
    return { jointsDeg: joints, railM: rail, expectedM: expected, projectorErrorMm: errorMm(projected), mountedErrorMm: errorMm(mounted) };
  });
  const maximumErrorMm = Math.max(...runs.map(({ projectorErrorMm, mountedErrorMm }) => Math.max(projectorErrorMm, mountedErrorMm)));
  return { id, axes, baseM: base, yawRad: yaw, adapter, chainNodes: chain.length, maximumErrorMm, runs };
}

const robots = specifications.map(verify);
const toleranceMm = 0.001;
console.log(JSON.stringify({ executedAt: new Date().toISOString(), classification: 'model', toleranceMm, robots,
  reference: { ur10e: { source: xacroPath, joints: urReference }, kawasaki: 'Authored visualization chain. No independent manufacturer calibration dataset.' },
  scope: 'Scene-local model transforms in metres, authored ROS Z-up to Three.js Y-up, joints in degrees, rail along scene -Z. Independent scalar composition uses the same approved authored offsets. No physical calibration.' }, null, 2));
process.exitCode = Number(robots.some(({ maximumErrorMm }) => !Number.isFinite(maximumErrorMm) || maximumErrorMm > toleranceMm));
