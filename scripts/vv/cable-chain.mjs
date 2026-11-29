import { assemblyScene } from '../otokar/assembly_scene.mjs';
import { AXIS1, foldParamsFromBox, makeFoldingChainMaterial } from '../../client/src/components/otokarCableChain.js';
import { OTOKAR_INSPECTION_PROGRAMS } from '../../client/src/components/otokarMotion.js';
import { MeshBVH } from '../../client/node_modules/three-mesh-bvh/src/index.js';
import * as THREE from '../../client/node_modules/three/build/three.module.js';

const stations = [0, 200, 500, 1000, 2000, 4000, 6000, 8000, 10000, 12000, 15247];
const thresholdMm = 20;
const axes = { robot1: [0, OTOKAR_INSPECTION_PROGRAMS.robot1.columnHeight, 0, 0, 0],
  robot2: [0, OTOKAR_INSPECTION_PROGRAMS.robot2.columnHeight, 0, 0, 0] };
const { robots, update } = assemblyScene(axes);

function positionOnFold(s, offset, towed, params) {
  const { lengthMm, bendRadiusMm: radius, centreSepMm: near, anchorMm: anchor, foldDir: direction } = params;
  const turn = Math.PI * radius;
  const straight = Math.max(lengthMm - turn, 0);
  const outward = Math.max(0, Math.min(straight, (straight + direction * (towed - anchor)) / 2));
  if (s < outward) return [anchor + direction * s, near + offset];
  const bendPosition = anchor + direction * outward;
  const progress = s - outward;
  if (progress >= turn) return [bendPosition - direction * (progress - turn), near + 2 * radius - offset];
  const angle = progress / radius - Math.PI / 2;
  return [bendPosition + direction * (radius + offset) * Math.cos(angle), near + radius + (radius + offset) * Math.sin(angle)];
}

const record = [];
for (const id of ['robot1', 'robot2']) {
  const chain = robots[id].axis1_chain;
  const carriage = robots[id].axis1_carriage;
  const chainPositions = chain.geometry.attributes.position;
  const params = foldParamsFromBox(chain.geometry.boundingBox, stations.at(-1), AXIS1);
  const material = makeFoldingChainMaterial(new THREE.MeshStandardMaterial(), params);
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>' };
  material.onBeforeCompile(shader);
  if (!shader.vertexShader.includes('transformed = foldGantryChain(transformed)') || shader.uniforms.uFoldDir.value !== -1) {
    throw new Error('Runtime fold hook or axis convention changed');
  }
  const carriageBvh = new MeshBVH(carriage.geometry);
  const relative = new THREE.Matrix4();
  const distance = (geometry) => carriageBvh.intersectsGeometry(geometry, relative)
    ? 0 : (carriageBvh.closestPointToGeometry(geometry, relative, {}, {}, 0, thresholdMm / 1000)?.distance ?? null);
  for (const station of stations) {
    axes[id][0] = station;
    update();
    relative.copy(carriage.matrixWorld).invert().multiply(chain.matrixWorld);
    const towed = params.towedAtZeroMm + station * params.towedSign;
    const mesh = chain.geometry.clone();
    const positions = mesh.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const s = Math.abs(chainPositions.getX(i) * 1000 - params.arcOriginMm);
      const offset = chainPositions.getZ(i) * 1000 - params.centreSepMm;
      const [x, z] = positionOnFold(s, offset, towed, params);
      positions.setXYZ(i, x / 1000, chainPositions.getY(i), z / 1000);
    }
    mesh.computeBoundingBox();
    mesh.boundsTree = new MeshBVH(mesh);
    const staticDistance = distance(chain.geometry), foldedDistance = distance(mesh);
    record.push({ robot: id, axis1Mm: station, staticDistanceMm: staticDistance === null ? null : staticDistance * 1000,
      foldedDistanceMm: foldedDistance === null ? null : foldedDistance * 1000,
      anchorErrorMm: Math.abs(positionOnFold(0, 0, towed, params)[0] - params.anchorMm),
      towedErrorMm: Math.abs(positionOnFold(params.lengthMm, 0, towed, params)[0] - towed),
      sectionMm: params.sectionMm, runSpacingMm: params.runSpacingMm });
    mesh.dispose();
  }
  material.dispose();
}
console.log(JSON.stringify({ executedAt: new Date().toISOString(), classification: 'model', thresholdMm,
  staticBelowThreshold: record.filter(({ staticDistanceMm }) => staticDistanceMm !== null).length,
  foldedBelowThreshold: record.filter(({ foldedDistanceMm }) => foldedDistanceMm !== null).length,
  note: 'null means no distance found within the 20 mm screening cutoff. LOD lo, sampled authored axis positions, CPU fold mapped to matching triangle vertices. GPU precision and real cable geometry are outside scope.',
  status: 'INCONCLUSIVE', record }, null, 2));
