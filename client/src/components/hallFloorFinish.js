import * as THREE from 'three';
import { FORKLIFT_AISLE, IFARLAB_COPY_OFFSET, IFARLAB_DOOR_OFFSET, IFARLAB_INSPECTION_OFFSET, IFARLAB_OFFSET } from './cellLayout';
import { RENDER_FINISH } from './scenePalette';

const { minRoughness, maxRoughness, reflectionBoost } = RENDER_FINISH.floor;
const reflectionChunk = THREE.ShaderChunk.lights_fragment_maps.replace(
  'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
  `radiance += ${reflectionBoost.toFixed(3)} * getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`,
);

export const HALL_FLOOR = { width: 32.54, length: 49.16, baysX: 6, baysZ: 8 };

function grainAt(x, z) {
  const seed = Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
  return (Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0) / 0xffffffff;
}

function mottlingAt(x, z) {
  const column = Math.floor(x);
  const row = Math.floor(z);
  const { lerp, smoothstep } = THREE.MathUtils;
  const along = smoothstep(x - column, 0, 1);
  const across = smoothstep(z - row, 0, 1);
  return lerp(
    lerp(grainAt(column, row), grainAt(column + 1, row), along),
    lerp(grainAt(column, row + 1), grainAt(column + 1, row + 1), along),
    across,
  );
}

// One coarse map for the entire slab. The tiled maps supply close-up grain and
// joints. Channels store perimeter occlusion, diffuse variation and roughness.
export function createHallFloorFinish() {
  const width = 256;
  const height = 384;
  const data = new Uint8Array(width * height * 4);
  const { smoothstep } = THREE.MathUtils;
  const { width: span, length, baysX, baysZ } = HALL_FLOOR;
  const aisle = FORKLIFT_AISLE;
  const cells = [IFARLAB_OFFSET, IFARLAB_COPY_OFFSET, IFARLAB_DOOR_OFFSET, IFARLAB_INSPECTION_OFFSET];

  for (let row = 0; row < height; row += 1) {
    const v = (row + 0.5) / height;
    const z = (0.5 - v) * length;
    const bayZ = Math.floor(v * baysZ);
    const traffic = smoothstep(z, aisle.fromZ, aisle.fromZ + 2)
      * (1 - smoothstep(z, aisle.toZ - 2, aisle.toZ));

    for (let column = 0; column < width; column += 1) {
      const u = (column + 0.5) / width;
      const x = (u - 0.5) * span;
      const bayX = Math.floor(u * baysX);
      const index = 4 * (row * width + column);

      const wallFalloff = smoothstep(span / 2 - Math.abs(x), 0.12, 1.8);
      const pour = Math.sin(bayX * 5.72 + bayZ * 8.31 + 0.9);
      const mottling = 0.7 * mottlingAt(x / 1.8, z / 2.5) + 0.3 * mottlingAt(x / 0.54, z / 0.72);
      const wheelOffset = Math.abs(x - aisle.x - 0.09 * Math.sin(z * 0.7));
      const tireWear = traffic * (1 - smoothstep(Math.abs(wheelOffset - 0.47), 0.09, 0.42));
      let agvWear = 0;
      for (const [cellX, , cellZ] of cells) {
        const along = cellZ - z;
        const across = Math.abs(x - (cellX - 2.3));
        const track = 1 - smoothstep(Math.abs(across - 0.27), 0.05, 0.18);
        agvWear += track * smoothstep(along, 0.02, 0.45) * (1 - smoothstep(along, 2.65, 3.2));
      }
      const wear = 0.76 * tireWear + 0.45 * agvWear;

      data[index] = Math.round(255 * (0.72 + 0.28 * wallFalloff));
      data[index + 1] = Math.round(255 * (0.34 + 0.08 * pour + 0.43 * mottling - 0.14 * wear));
      data[index + 2] = Math.round(255 * (0.75 + 0.22 * mottling - 0.25 * wear));
      data[index + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, width, height);
  texture.name = 'hall-floor-finish';
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createConcreteNormalMap(surface) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  context.drawImage(surface.image, 0, 0, size, size);
  const height = context.getImageData(0, 0, size, size).data;
  const normal = context.createImageData(size, size);
  const sample = (x, y) => height[4 * ((y & (size - 1)) * size + (x & (size - 1)))];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = 4 * (y * size + x);
      const nx = (sample(x - 1, y) - sample(x + 1, y)) / 104;
      const ny = (sample(x, y + 1) - sample(x, y - 1)) / 104;
      const scale = 127 / Math.hypot(nx, ny, 1);
      normal.data[i] = 128 + nx * scale;
      normal.data[i + 1] = 128 + ny * scale;
      normal.data[i + 2] = 128 + scale;
      normal.data[i + 3] = 255;
    }
  }
  context.putImageData(normal, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

export function applyHallFloorFinish(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 slabFinish = texture2D(aoMap, vAoMapUv).gb;
      vec2 joints = abs(fract(vMapUv - 0.5) - 0.5);
      float joint = min(joints.x, joints.y);
      float jointVisibility = 1.0 - smoothstep(0.0015, 0.0042 + fwidth(joint), joint);
      float scuffCell = fract(sin(dot(floor(vMapUv * vec2(18.0, 2.5)), vec2(127.1, 311.7))) * 43758.5453);
      float fineScratch = smoothstep(0.91, 0.99, scuffCell) * (1.0 - smoothstep(0.0, 0.08, abs(fract(vMapUv.x * 18.0 + vMapUv.y * 0.65) - 0.5))) * (1.0 - smoothstep(0.18, 0.6, fwidth(vMapUv.x * 18.0)));
      diffuseColor.rgb = mix(diffuse, diffuseColor.rgb, 0.64) * mix(0.84, 1.09, slabFinish.x);
      diffuseColor.rgb *= 1.0 - 0.22 * jointVisibility - 0.04 * fineScratch;`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      // Power-floated epoxy-sealed concrete: burnished traffic lanes & trowel
      // sheen drop to ~0.24 while expansion joints and matte scuffs stay ~0.78.
      float sealedBase = mix(0.24, 0.66, clamp((roughnessFactor - 0.42) / 0.48, 0.0, 1.0));
      roughnessFactor = clamp(sealedBase
        + (slabFinish.y - 0.72) * 0.62 + 0.26 * jointVisibility + 0.14 * fineScratch, ${minRoughness}, ${maxRoughness});`)
    .replace('#include <lights_fragment_maps>', reflectionChunk);
}
