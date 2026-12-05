/*
 * Shared finishes and lighting for the factory. Paint, rubber and concrete
 * are dielectric; bare metal is metallic. Neutral architecture leaves the
 * safety colours and robot liveries readable without a coloured light wash.
 * Material values are shared between desktop and VR. Lighting is tuned for
 * the model's scale and the renderer's AgX display transform.
 */
export const LIGHTING = Object.freeze({
  environment: 0.36,
  environmentYaw: 2.38,
  ambient: 0.008,
  hemisphere: 0.08,
  key: 2.25,
  desktopKey: 1.85,
  fixtureBanks: 0.66,
  clerestory: 0.68,
  daylight: 0.21,
  desktopDaylight: 0.19,
  exposure: 1.05,
  lampEmission: 4.4,
  windowEmission: 3.7,
  yardEmission: 2.25,
  doorwayKey: 136,
  doorwayBounce: 1.65,
  doorwayHaze: 0.055,
  clerestoryHaze: 0.042,
});

export const RENDER_FINISH = Object.freeze({
  floor: Object.freeze({ minRoughness: 0.20, maxRoughness: 0.84, microNormal: 0.46, reflectionBoost: 2.85, probeIntensity: 0.76 }),
  contactAO: Object.freeze({ aoRadius: 0.68, distanceFalloff: 0.44, intensity: 2.35 }),
  bloom: Object.freeze({ luminanceThreshold: 1.42, luminanceSmoothing: 0.28, intensity: 0.23, radius: 0.60, levels: 5 }),
  contrast: 0.08,
  vignette: 0.12,
  bakedOcclusion: 0.58,
  bakedIndirect: 0.17,
  shadow: Object.freeze({ desktopSize: 2048, headsetSize: 1024, bias: -0.00022, normalBias: 0.014 }),
});

export const ARCHITECTURE = Object.freeze({
  floor: Object.freeze({ color: '#8e9294', metalness: 0, roughness: 0.72 }),
  roof: Object.freeze({ color: '#9ca3a5', metalness: 0.05, roughness: 0.50 }),
  wall: Object.freeze({ color: '#e0e2e2', metalness: 0, roughness: 0.72 }),
  steel: Object.freeze({ color: '#44494d', metalness: 0.15, roughness: 0.38 }),
  details: Object.freeze({ color: '#7a8084', metalness: 0, roughness: 0.64 }),
});

export const SURFACE_FINISH = Object.freeze({
  robotCoat: Object.freeze({ clearcoat: 0.28, clearcoatRoughness: 0.26 }),
  displayGlass: Object.freeze({ roughness: 0.14, clearcoat: 0.58, clearcoatRoughness: 0.14, specularIntensity: 0.65 }),
  displayEmission: 1.05,
  signEmission: 0.72,
  fabric: 0.90,
  hardHat: 0.32,
  busGlassReflection: 2.35,
  busPaint: Object.freeze({ clearcoat: 0.85, clearcoatRoughness: 0.14 }),
  stampedPanel: Object.freeze({ color: '#cfd5da', metalness: 0.54, roughness: 0.30, clearcoat: 0.40, clearcoatRoughness: 0.18 }),
});

export const PAINT = Object.freeze({
  shell: Object.freeze({ color: '#535555', metalness: 0.05, roughness: 0.34 }),
  body: Object.freeze({ color: '#878d90', metalness: 0.05, roughness: 0.42 }),
  structure: Object.freeze({ color: '#3b4145', metalness: 0.05, roughness: 0.46 }),
  dark: Object.freeze({ color: '#262b2e', metalness: 0.05, roughness: 0.44 }),
  mid: Object.freeze({ color: '#52595d', metalness: 0.05, roughness: 0.46 }),
  cabinet: Object.freeze({ color: '#1d2124', metalness: 0.05, roughness: 0.42 }),
  rackUnit: Object.freeze({ color: '#2a2f34', metalness: 0.05, roughness: 0.36 }),
});

export const ACCENT = Object.freeze({
  signalRed: Object.freeze({ color: '#ad4542', metalness: 0.05, roughness: 0.44 }),
  hazardAmber: Object.freeze({ color: '#bf8b2c', metalness: 0.05, roughness: 0.50 }),
  brandBlue: Object.freeze({ color: '#003054', metalness: 0.05, roughness: 0.38 }),
});

export const METAL = Object.freeze({
  aluminium: Object.freeze({ color: '#8c9295', metalness: 0.86, roughness: 0.34 }),
  machined: Object.freeze({ color: '#9fa4a7', metalness: 0.92, roughness: 0.22 }),
  galvanised: Object.freeze({ color: '#6b7170', metalness: 0.82, roughness: 0.46 }),
  worn: Object.freeze({ color: '#485055', metalness: 0.84, roughness: 0.38 }),
});

export const POLYMER = Object.freeze({
  chain: Object.freeze({ color: '#555a59', metalness: 0, roughness: 0.84 }),
  rubber: Object.freeze({ color: '#161a19', metalness: 0, roughness: 0.88 }),
  glass: Object.freeze({ color: '#010b0f', metalness: 0, roughness: 0.08 }),
  cabinetGlass: Object.freeze({ color: '#b9d6e6', metalness: 0, roughness: 0.08 }),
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
  bay: Object.freeze({ color: '#4c5358', metalness: 0, roughness: 0.64 }),
});

export const ROOM = Object.freeze({
  background: '#bcc0be',
  fog: '#bcc0be',
  ambient: '#eef2f7',
  lamp: '#fff7ec',
  daylight: '#cfe3ff',
  skyBounce: '#cfe1f5',
  groundBounce: '#6d706c',
});
