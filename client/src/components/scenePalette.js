/*
 * Shared finishes and lighting for the factory. Paint, rubber and concrete
 * are dielectric; bare metal is metallic. Neutral architecture leaves the
 * safety colours and robot liveries readable without a coloured light wash.
 * Material values are shared between desktop and VR. Lighting is tuned for
 * the model's scale and the renderer's AgX display transform.
 */
export const LIGHTING = Object.freeze({
  environment: 0.57,
  environmentYaw: 2.38,
  ambient: 0.04,
  hemisphere: 0.20,
  key: 1.38,
  desktopKey: 0.92,
  fixtureBanks: 0.56,
  clerestory: 0.62,
  daylight: 0.38,
  desktopDaylight: 0.31,
  exposure: 1.06,
  lampEmission: 3.05,
  windowEmission: 3.25,
  yardEmission: 1.9,
  doorwayKey: 128,
  doorwayBounce: 1.6,
  doorwayHaze: 0.047,
  clerestoryHaze: 0.035,
});

export const RENDER_FINISH = Object.freeze({
  floor: Object.freeze({ minRoughness: 0.39, maxRoughness: 0.89, microNormal: 0.44, reflectionBoost: 1.72, probeIntensity: 0.96 }),
  contactAO: Object.freeze({ aoRadius: 0.54, distanceFalloff: 0.48, intensity: 1.72 }),
  bloom: Object.freeze({ luminanceThreshold: 1.75, luminanceSmoothing: 0.22, intensity: 0.11, radius: 0.46, levels: 4 }),
  contrast: 0.025,
  vignette: 0.035,
  bakedOcclusion: 0.46,
  bakedIndirect: 0.21,
  shadow: Object.freeze({ desktopSize: 2048, headsetSize: 1024, bias: -0.0003, normalBias: 0.015 }),
});

export const ARCHITECTURE = Object.freeze({
  floor: Object.freeze({ color: '#8d9193', metalness: 0, roughness: 0.85 }),
  roof: Object.freeze({ color: '#a3a9aa', metalness: 0.04, roughness: 0.68 }),
  wall: Object.freeze({ color: '#e2e3e3', metalness: 0, roughness: 0.79 }),
  steel: Object.freeze({ color: '#505558', metalness: 0.12, roughness: 0.58 }),
  details: Object.freeze({ color: '#81878a', metalness: 0, roughness: 0.73 }),
});

export const SURFACE_FINISH = Object.freeze({
  robotCoat: Object.freeze({ clearcoat: 0.16, clearcoatRoughness: 0.34 }),
  displayGlass: Object.freeze({ roughness: 0.17, clearcoat: 0.5, clearcoatRoughness: 0.17, specularIntensity: 0.45 }),
  displayEmission: 0.98,
  signEmission: 0.58,
  fabric: 0.92,
  hardHat: 0.39,
  busGlassReflection: 1.8,
  busPaint: Object.freeze({ clearcoat: 0.65, clearcoatRoughness: 0.22 }),
  stampedPanel: Object.freeze({ color: '#d8dce0', metalness: 0.32, roughness: 0.48, clearcoat: 0.18, clearcoatRoughness: 0.4 }),
});

export const PAINT = Object.freeze({
  shell: Object.freeze({ color: '#535555', metalness: 0.05, roughness: 0.42 }),
  body: Object.freeze({ color: '#878d90', metalness: 0.05, roughness: 0.54 }),
  structure: Object.freeze({ color: '#3d4347', metalness: 0.05, roughness: 0.65 }),
  dark: Object.freeze({ color: '#2b3033', metalness: 0.05, roughness: 0.6 }),
  mid: Object.freeze({ color: '#555c60', metalness: 0.05, roughness: 0.6 }),
  cabinet: Object.freeze({ color: '#1f2225', metalness: 0.05, roughness: 0.60 }),
  rackUnit: Object.freeze({ color: '#2d3135', metalness: 0.04, roughness: 0.48 }),
});

export const ACCENT = Object.freeze({
  signalRed: Object.freeze({ color: '#ad4542', metalness: 0.05, roughness: 0.5 }),
  hazardAmber: Object.freeze({ color: '#bf8b2c', metalness: 0.05, roughness: 0.58 }),
  brandBlue: Object.freeze({ color: '#003054', metalness: 0.05, roughness: 0.46 }),
});

export const METAL = Object.freeze({
  aluminium: Object.freeze({ color: '#83898b', metalness: 0.83, roughness: 0.48 }),
  machined: Object.freeze({ color: '#969b9d', metalness: 0.9, roughness: 0.28 }),
  galvanised: Object.freeze({ color: '#606665', metalness: 0.8, roughness: 0.6 }),
  worn: Object.freeze({ color: '#454c50', metalness: 0.82, roughness: 0.52 }),
});

export const POLYMER = Object.freeze({
  chain: Object.freeze({ color: '#555a59', metalness: 0, roughness: 0.88 }),
  rubber: Object.freeze({ color: '#181c1b', metalness: 0, roughness: 0.92 }),
  glass: Object.freeze({ color: '#010b0f', metalness: 0, roughness: 0.12 }),
  cabinetGlass: Object.freeze({ color: '#b9d6e6', metalness: 0, roughness: 0.12 }),
});

// One muted primer hue, with a gentle value progression to separate the
// roof, pillars and inner structure in the inspection body.
export const BODY_IN_WHITE = Object.freeze({
  roof: '#82a494',
  upper: '#739584',
  crossMember: '#658674',
  pillar: '#577865',
  inner: '#4a6958',
  sill: '#3d594a',
});

export const BUS_LIVERY = Object.freeze({
  sand: Object.freeze({ body: '#d3c7b5', chassis: '#776d5d' }),
  forest: Object.freeze({ body: '#668679', chassis: '#495f57' }),
  graphite: Object.freeze({ body: '#4c555c', chassis: '#343c42' }),
});

export const MARKING = Object.freeze({
  bay: Object.freeze({ color: '#4c5358', metalness: 0, roughness: 0.69 }),
});

export const ROOM = Object.freeze({
  background: '#c8c9c6',
  fog: '#c8c9c6',
  ambient: '#f5f4ef',
  lamp: '#fff8ef',
  daylight: '#e4efff',
  skyBounce: '#f0f2f3',
  groundBounce: '#a3a39e',
});
