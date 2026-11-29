import { decorativeDetail, LIGHTING_PRESETS, mixedGain, sanitizeAudioMix, createAdaptiveState, sampleAdaptive } from './factoryGraphics';
import { QUALITY_PRESETS } from './spatial/spatialModel';
import { ARCHITECTURE, MARKING, METAL, PAINT, POLYMER } from './scenePalette';
import { hallLightmapUrl } from './hallLightmap';

test('five simulated lighting presets preserve the standard lighting factors', () => {
  expect(Object.keys(LIGHTING_PRESETS)).toEqual(['standard', 'daylight', 'overcast', 'evening', 'presentation']);
  expect(LIGHTING_PRESETS.standard).toMatchObject({ key: 1, fill: 1, daylight: 1, fixtures: 1, hdr: 1, exposure: 1 });
  expect(LIGHTING_PRESETS.evening.daylight).toBeLessThan(LIGHTING_PRESETS.daylight.daylight);
});

test('compact quality tiers retain geometry and cap effects, shadow and sampling cost', () => {
  expect(QUALITY_PRESETS.performance).toMatchObject({ post: false, reflections: 0, anisotropy: 4 });
  expect(QUALITY_PRESETS.vr).toMatchObject({ post: false, reflections: 0, shafts: false, shadows: 1024 });
  expect(QUALITY_PRESETS.balanced).toMatchObject({ clearcoat: false, shadows: 1536, shadowHz: 24 });
  expect(Object.values(QUALITY_PRESETS).every(({ areaLights }) => areaLights === false)).toBe(true);
  expect(QUALITY_PRESETS.high.reflections).toBeGreaterThan(QUALITY_PRESETS.balanced.reflections);
  expect(QUALITY_PRESETS.ultra.shadows).toBe(4096);
  expect(PAINT.cabinet.metalness).toBeLessThanOrEqual(0.05);
  expect(POLYMER.cabinetGlass.metalness).toBe(0);
});

test('distance hysteresis preserves the current state between entry and exit distances', () => {
  expect(decorativeDetail(12, true)).toBe(true);
  expect(decorativeDetail(12, false)).toBe(false);
  expect(decorativeDetail(15, true)).toBe(false);
  expect(decorativeDetail(11, false)).toBe(true);
});

test('adaptive resolution requires sustained observations and ignores suspended frames', () => {
  const state = createAdaptiveState();
  for (let i = 0; i < 60; i++) sampleAdaptive(state, 32);
  expect(state.tier).toBe(0);
  expect(sampleAdaptive(state, 1200)).toBe(false);
  expect(state.slowMs).toBe(0);
  for (let i = 0; i < 140; i++) sampleAdaptive(state, 32);
  expect(state.tier).toBe(1);
  for (let i = 0; i < 450; i++) sampleAdaptive(state, 14);
  expect(state.tier).toBe(0);
  // Sustained GPU stalls can exceed 250 ms without the tab suspending.
  for (let i = 0; i < 15; i++) sampleAdaptive(state, 400);
  expect(state.tier).toBe(1);
});

test('audio mix bounds values and keeps the two channels independent', () => {
  const settings = sanitizeAudioMix({ master: 0.5, ambient: 2, equipment: -2, muted: false });
  expect(settings).toEqual({ master: 0.5, ambient: 1, equipment: 0, muted: false });
  expect(mixedGain(settings, 'ambient', 0.08)).toBe(0.04);
  expect(mixedGain(settings, 'equipment', 0.08)).toBe(0);
  expect(mixedGain({ ...settings, muted: true }, 'ambient')).toBe(0);
});

test('material registry keeps dielectrics non-metallic, bare metals metallic and selects compact lightmap tiers cleanly', () => {
  for (const material of [...Object.values(PAINT), ...Object.values(POLYMER), ...Object.values(MARKING)]) {
    expect(material.metalness).toBeLessThanOrEqual(0.05);
  }
  expect(ARCHITECTURE.floor.metalness).toBe(0);
  for (const metal of Object.values(METAL)) {
    expect(metal.metalness).toBeGreaterThanOrEqual(0.7);
  }
  expect(hallLightmapUrl(true)).toMatch(/hall-lightmap-1024\.webp$/);
  expect(hallLightmapUrl(false)).toMatch(/hall-lightmap\.webp$/);
});
