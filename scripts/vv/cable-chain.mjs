import { assemblyScene } from '../otokar/assembly_scene.mjs';
import { AXIS1, foldParamsFromBox, makeFoldingChainMaterial } from '../../client/src/components/otokarCableChain.js';
import { OTOKAR_INSPECTION_PROGRAMS } from '../../client/src/components/otokarMotion.js';
import { MeshBVH } from '../../client/node_modules/three-mesh-bvh/src/index.js';
import * as THREE from '../../client/node_modules/three/build/three.module.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { openChainShader } from './chain-shader.mjs';

const stations = [0, 200, 500, 1000, 2000, 4000, 6000, 8000, 10000, 12000, 15247];
const thresholdMm = 20;
const nearZeroMm = 0.001;
const equivalenceToleranceMm = 0.01;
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

const record = [], models = [];
const hardware = process.argv.includes('--shader-hardware');
const gpu = hardware || process.argv.includes('--shader') ? await openChainShader({ hardware }) : null;
const digest = (value) => createHash('sha256').update(value).digest('hex');
let shaderDigest = null;
try {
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
    const source = shader.vertexShader.split('#include <begin_vertex>')[0].replace('#include <common>', '');
    shaderDigest = digest(source);
    const uniforms = Object.fromEntries(Object.entries(shader.uniforms).map(([key, { value }]) =>
      [key, value?.isVector3 ? value.toArray() : value]));
    if (gpu) await gpu.prepare(source, chainPositions.array);
    const asset = (part) => `client/public/meshes/bus-inspection/${id}/lo/${part}.glb`;
    const identity = (part) => {
      const file = asset(part);
      return { asset: file, sha256: digest(readFileSync(new URL('../../' + file, import.meta.url))) };
    };
    models.push({ robot: id, chain: identity('axis1_chain'), carriage: identity('axis1_carriage'),
      vertices: chainPositions.count, uniforms });
    const carriageBvh = new MeshBVH(carriage.geometry);
    const relative = new THREE.Matrix4();
    const screen = (geometry) => {
      if (carriageBvh.intersectsGeometry(geometry, relative)) return { classification: 'TRIANGLE_INTERSECTION', distanceMm: 0 };
      const distance = carriageBvh.closestPointToGeometry(geometry, relative, {}, {}, 0, thresholdMm / 1000)?.distance;
      if (distance == null) return { classification: 'OUTSIDE_SCREENING_WINDOW', distanceMm: null };
      const distanceMm = distance * 1000;
      return { classification: distanceMm <= nearZeroMm ? 'NUMERIC_NEAR_ZERO' : 'POSITIVE_SEPARATION', distanceMm };
    };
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
      const staticResult = screen(chain.geometry), foldedResult = screen(mesh);
      let runtime = null;
      if (gpu) {
        const output = await gpu.evaluate({ ...uniforms, uTowed: towed });
        let discrepancyMm = 0;
        const shaderGeometry = chain.geometry.clone();
        const shaderPositions = shaderGeometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          const [x, y, z] = output.slice(i * 3, i * 3 + 3);
          if (![x, y, z].every(Number.isFinite)) throw new Error('Nonfinite authored GLSL output');
          discrepancyMm = Math.max(discrepancyMm, 1000 * Math.hypot(x - positions.getX(i), y - positions.getY(i), z - positions.getZ(i)));
          shaderPositions.setXYZ(i, x, y, z);
        }
        shaderGeometry.computeBoundingBox();
        shaderGeometry.boundsTree = new MeshBVH(shaderGeometry);
        runtime = { ...screen(shaderGeometry), discrepancyMm };
        shaderGeometry.dispose();
      }
      record.push({ robot: id, axis1Mm: station, axis2Mm: axes[id][1], towedMm: towed,
        chainToCarriage: relative.toArray(), static: staticResult, cpuFolded: foldedResult, runtime,
        staticDistanceMm: staticResult.distanceMm, foldedDistanceMm: foldedResult.distanceMm,
        anchorErrorMm: Math.abs(positionOnFold(0, 0, towed, params)[0] - params.anchorMm),
        towedErrorMm: Math.abs(positionOnFold(params.lengthMm, 0, towed, params)[0] - towed),
        sectionMm: params.sectionMm, runSpacingMm: params.runSpacingMm });
      mesh.dispose();
    }
    material.dispose();
  }
} finally {
  await gpu?.close();
}
const runtimeCases = record.filter(({ runtime }) => runtime);
const shaderEquivalence = runtimeCases.length ? {
  renderer: gpu.renderer, shaderSha256: shaderDigest, toleranceMm: equivalenceToleranceMm,
  maximumVertexDifferenceMm: Math.max(...runtimeCases.map(({ runtime }) => runtime.discrepancyMm)),
  matchingScreenClasses: runtimeCases.filter(({ runtime, cpuFolded }) => runtime.classification === cpuFolded.classification).length,
  screenedCases: runtimeCases.length,
} : null;
console.log(JSON.stringify({ executedAt: new Date().toISOString(), classification: 'model', thresholdMm, nearZeroMm, models, shaderEquivalence,
  staticBelowThreshold: record.filter(({ staticDistanceMm }) => staticDistanceMm !== null).length,
  foldedBelowThreshold: record.filter(({ foldedDistanceMm }) => foldedDistanceMm !== null).length,
  note: 'Narrow-phase triangle intersection takes precedence over bounded nearest points. OUTSIDE_SCREENING_WINDOW gives no exact distance. The sampled dimension is pose, not surface. Single-precision BVH and shader calculations represent only the displayed LOD; positive or zero numerical values do not validate installed clearance.',
  status: 'INCONCLUSIVE', record }, null, 2));
