/*
 * Shared configuration for all active drones in the hall.
 *
 * Kept free of Three.js / GLTF imports so monitoring catalogs and non-3D pages
 * can read the fleet without triggering scene asset preloads.
 */

export const DRONE_PATROLS = Object.freeze([
  Object.freeze({ center: [-13.0, 0, 10.8], radius: 0.55, height: 3.6, speed: 0.34, phase: 2.2, tilt: -0.07 }),
]);

export const DRONE_ESCORTS = Object.freeze([
  Object.freeze({ height: 6.3, minZ: -19, scale: 0.09, wait: [1.41, 0] }),
]);

// Spreadsheet-style letters: 0 -> A, 1 -> B, 2 -> C, ..., 25 -> Z, 26 -> AA.
export function droneLetter(index) {
  let n = index;
  let suffix = '';
  do {
    suffix = String.fromCharCode(65 + (n % 26)) + suffix;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return suffix;
}

export function buildDroneFleet(patrols = DRONE_PATROLS, escorts = DRONE_ESCORTS) {
  const specs = [
    ...patrols.map((patrol) => ({ kind: 'patrol', ...patrol })),
    ...escorts.map((escort) => ({ kind: 'escort', ...escort })),
  ];
  return Object.freeze(specs.map((spec, index) => {
    const letter = droneLetter(index);
    return Object.freeze({
      ...spec,
      letter,
      id: `drone-${letter.toLowerCase()}`,
      name: `Drone ${letter}`,
      meta: '6-DOF UAV',
      metaTr: '6 eksenli İHA',
    });
  }));
}

export const DRONE_FLEET = buildDroneFleet();
