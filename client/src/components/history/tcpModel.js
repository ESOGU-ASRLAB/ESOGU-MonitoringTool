import { Matrix4, MathUtils, Quaternion, Vector3 } from 'three';
import { GAP_MS } from './replay';

const AXES = {
  ur10e: [['z', 1], ['y', 1], ['y', 1], ['y', 1], ['z', -1], ['y', 1]],
  kawasaki: [['z', -1], ['z', 1], ['z', -1], ['z', 1], ['z', -1], ['z', 1]],
};

export function createTcpProjector(robotId, carriage, tool, joints) {
  if (!AXES[robotId] || !carriage || !tool || joints?.length !== 6 || !joints.every(Boolean)) return null;
  const nodes = [];
  for (let current = tool; current; current = current.parent) {
    nodes.unshift(current);
    if (current === carriage) break;
  }
  if (nodes[0] !== carriage || joints.some((joint) => !nodes.includes(joint))) return null;
  const chain = nodes.map((node) => ({ position: node.position.clone(), rotation: node.rotation.clone(),
    scale: node.scale.clone(), joint: joints.indexOf(node) }));
  const composite = new Matrix4();
  const local = new Matrix4();
  const quaternion = new Quaternion();
  const output = new Vector3();
  return (sample) => {
    if (sample?.robotId !== robotId || sample.rail == null) return null;
    composite.identity();
    chain[0].position.z = -sample.rail;
    for (const node of chain) {
      if (node.joint >= 0) {
        const [axis, sign] = AXES[robotId][node.joint];
        node.rotation[axis] = sign * MathUtils.degToRad(sample.joints[node.joint]);
      }
      local.compose(node.position, quaternion.setFromEuler(node.rotation), node.scale);
      composite.multiply(local);
    }
    return output.setFromMatrixPosition(composite).toArray();
  };
}

export function trajectoryData(samples, project, limit = 400) {
  const points = [];
  const segments = [];
  let target = 0;
  let previousSample = null;
  let previousPoint = null;
  const stride = Math.max(1, Math.ceil((samples.length - 1) / (limit - 1)));
  samples.forEach((sample, index) => {
    if (sample.rail == null || (previousSample && sample.sourceTimestamp - previousSample.sourceTimestamp >= GAP_MS)) previousPoint = null;
    previousSample = sample;
    if (index < target && index !== samples.length - 1) return;
    target = index + stride;
    const position = project(sample);
    if (!position || !position.every(Number.isFinite)) {
      previousPoint = null;
      return;
    }
    points.push({ time: sample.sourceTimestamp, position });
    if (previousPoint) segments.push(...previousPoint, ...position);
    previousPoint = position;
  });
  return {
    points,
    vertices: new Float32Array(points.flatMap(({ position }) => position)),
    segments: new Float32Array(segments),
  };
}
