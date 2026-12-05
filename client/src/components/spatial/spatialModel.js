import * as THREE from 'three';

// Y is vertical. The factory layout, rails and STL conversions use metres.
export const FACTORY_BOUNDS = Object.freeze({ minX: -15.45, maxX: 15.45, minY: 0.7, maxY: 9.15, minZ: -23.75, maxZ: 23.75 });
export const MAP_SCALE = 10;
export const MAP_WIDTH = (FACTORY_BOUNDS.maxX - FACTORY_BOUNDS.minX) * MAP_SCALE;
export const MAP_HEIGHT = (FACTORY_BOUNDS.maxZ - FACTORY_BOUNDS.minZ) * MAP_SCALE;
export const VIEW_PRESETS = [
  ['isometric', 'Isometric', 'İzometrik'],
  ['top', 'Orthographic top', 'Ortografik üst'],
  ['front', 'Orthographic front', 'Ortografik ön'],
  ['side', 'Orthographic side', 'Ortografik yan'],
];

export function worldToMap(x, z) {
  return [(x - FACTORY_BOUNDS.minX) * MAP_SCALE, (z - FACTORY_BOUNDS.minZ) * MAP_SCALE];
}

export const mapHeading = (x, z, fallback = 0) =>
  Math.hypot(x, z) > 1e-5 ? Math.atan2(x, -z) * 180 / Math.PI : fallback;

export function distanceBetween(a, b, unit = 'm') {
  const scale = unit === 'mm' ? 1000 : 1;
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  return { total: Math.hypot(dx, dy, dz) * scale, horizontal: Math.hypot(dx, dz) * scale, vertical: Math.abs(dy) * scale };
}

export const DEFAULT_SECTION = Object.freeze({ enabled: false, axis: 'x', position: 0, reverse: false });
export const SECTION_LIMITS = { x: [-15.45, 15.45], y: [0, 9.15], z: [-23.75, 23.75] };
export const DEFAULT_ENGINEERING = Object.freeze({
  measuring: false, hidden: [], isolate: '', scenery: true, workers: true, supporting: true,
  wireframe: false, xray: false, opacity: 0.28, grid: false, section: DEFAULT_SECTION,
});
export const DEFAULT_LAYERS = Object.freeze({
  assets: false, cells: false, telemetry: false, source: false, simulation: false,
  selected: true, visitors: false, frames: false,
});

export function sectionPlane({ axis, position, reverse }) {
  const sign = reverse ? -1 : 1;
  const normal = new THREE.Vector3();
  normal[axis] = sign;
  return new THREE.Plane(normal, -position * sign);
}

export function orthographicPose(view, aspect, box) {
  const target = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const direction = new THREE.Vector3(...({
    isometric: [1, 1, 1], top: [0, 1, 0], front: [0, 0, 1], side: [1, 0, 0],
  }[view])).normalize();
  const up = new THREE.Vector3(0, view === 'top' ? 0 : 1, view === 'top' ? -1 : 0);
  const width = view === 'side' ? size.z : view === 'isometric' ? Math.hypot(size.x, size.z) : size.x;
  const height = view === 'top' ? size.z : view === 'isometric' ? size.y + Math.hypot(size.x, size.z) * 0.6 : size.y;
  const halfHeight = Math.max(height, width / Math.max(0.1, aspect), 2) * 0.59;
  return { eye: target.clone().addScaledVector(direction, Math.max(30, size.length())), target, up, halfHeight };
}

export const QUALITY_PRESETS = Object.freeze({
  performance: { label: ['Low (Performance)', 'Düşük (Performans)'], dpr: [0.65, 0.7], shadows: 1024, shadowHz: 20, inspectionLod: 'vr',
    ao: false, post: false, areaLights: false, clearcoat: false, reflections: 0, shafts: false, compactFixtures: true, anisotropy: 4 },
  balanced: { label: ['Medium (Balanced)', 'Orta (Dengeli)'], dpr: [0.75, 1], shadows: 1536, shadowHz: 24, inspectionLod: 'desktop',
    ao: 'low', post: true, bloom: true, areaLights: false, clearcoat: false, reflections: 128, shafts: true, compactFixtures: true, anisotropy: 8 },
  high: { label: ['High', 'Yüksek'], dpr: [1, 1.35], shadows: 2048, shadowHz: 30, ao: 'medium', post: true, bloom: true,
    areaLights: false, clearcoat: true, reflections: 256, shafts: true, compactFixtures: true, anisotropy: 12 },
  ultra: { label: ['Ultra', 'Ultra'], dpr: [1, 1.5], shadows: 4096, shadowHz: 24, ao: 'high', post: true, bloom: true,
    areaLights: true, clearcoat: true, reflections: 384, shafts: true, compactFixtures: true, anisotropy: 16 },
  photorealistic: { label: ['Photorealistic', 'Fotogerçekçi'], dpr: [1, 2], shadows: 4096, shadowHz: 30, ao: 'high', post: true, bloom: true,
    areaLights: true, clearcoat: true, reflections: 512, shafts: true, compactFixtures: false, anisotropy: 16 },
  vr: { label: ['VR optimized', 'VR için optimize'], dpr: [0.75, 1], shadows: 1024, ao: false, post: false, areaLights: false, clearcoat: false, reflections: 0, shafts: false, anisotropy: 4 },
});
export const QUALITY_STORAGE_KEY = 'matisse-render-quality';

const QUALITY_ALIASES = Object.freeze({ low: 'performance', medium: 'balanced' });

export function savedQuality(storage) {
  try {
    const raw = (storage ?? window.localStorage).getItem(QUALITY_STORAGE_KEY);
    const saved = QUALITY_ALIASES[raw] ?? raw;
    if (Object.hasOwn(QUALITY_PRESETS, saved)) return saved;
  } catch { /* Private storage can be unavailable. */ }
  return 'balanced';
}

export function canSelectSceneAsset(asset, settings, selected) {
  if (settings.hidden.includes(asset.id)) return false;
  if (!settings.supporting && !['robot', 'gantry'].includes(asset.kind)) return false;
  if (!settings.isolate) return true;
  return asset.id === settings.isolate || asset.cellId === settings.isolate ||
    Boolean(selected && asset.cellId === selected.cellId && ['tool', 'camera'].includes(asset.kind));
}

export function createSpatialStore() {
  let snapshot = {};
  const listeners = new Set();
  return {
    read: () => snapshot,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    publish: (data) => { snapshot = { ...snapshot, ...data }; listeners.forEach((listener) => listener()); },
  };
}
