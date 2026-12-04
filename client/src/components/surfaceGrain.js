import { BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

function grain(brushed) {
  const side = 64;
  const pixels = new Uint8Array(side * side * 4);
  let seed = 1237;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let y = 0; y < side; y += 1) {
    const row = random();
    for (let x = 0; x < side; x += 1) {
      const i = (x + side * y) * 4;
      const value = brushed ? 0.85 * row + 0.15 * random() : random();
      pixels[i] = 112 + 32 * value;
      pixels[i + 1] = 213 + 42 * value;
      pixels[i + 2] = 255;
      pixels[i + 3] = 255;
    }
  }
  const map = new DataTexture(pixels, side, side);
  map.name = brushed ? 'brushed-metal-grain' : 'matte-surface-grain';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export const brushedGrain = grain(true);
export const matteGrain = grain(false);

// The CAD meshes have no UVs. Project each triangle onto its dominant plane
// at a fixed surface scale. Only the UV attribute is added.
export function addCadSurfaceUvs(geometry, repeatsPerUnit) {
  if (geometry.hasAttribute('uv')) return;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let face = 0; face < position.count; face += 3) {
    const x = Math.abs(normal.getX(face));
    const y = Math.abs(normal.getY(face));
    const z = Math.abs(normal.getZ(face));
    for (let index = face; index < face + 3; index += 1) {
      uv[2 * index] = (x >= y && x >= z ? position.getY(index) : position.getX(index)) * repeatsPerUnit;
      uv[2 * index + 1] = (z >= x && z >= y ? position.getY(index) : position.getZ(index)) * repeatsPerUnit;
    }
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}
