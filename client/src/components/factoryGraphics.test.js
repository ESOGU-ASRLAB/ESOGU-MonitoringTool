import { applyRenderOptions, ADAPTIVE_DPR, decorativeDetail, isMobileViewport, LIGHTING_PRESETS, mixedGain, resolveRenderSettings, sanitizeAudioMix, createAdaptiveState, sampleAdaptive } from './factoryGraphics';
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
  expect([QUALITY_PRESETS.performance, QUALITY_PRESETS.balanced, QUALITY_PRESETS.vr].every(({ areaLights }) => !areaLights)).toBe(true);
  expect(QUALITY_PRESETS.high.reflections).toBeGreaterThan(QUALITY_PRESETS.balanced.reflections);
  expect(QUALITY_PRESETS.photorealistic).toMatchObject({ areaLights: true, bloom: true, reflections: 512 });
  expect(QUALITY_PRESETS.photorealistic.reflections).toBeGreaterThan(QUALITY_PRESETS.ultra.reflections);
  expect(QUALITY_PRESETS.ultra.shadows).toBe(4096);
  expect(PAINT.cabinet.metalness).toBeLessThanOrEqual(0.05);
  expect(POLYMER.cabinetGlass.metalness).toBe(0);
});

test('render overrides update individual settings and retain unrelated preset values', () => {
  const profile = applyRenderOptions(QUALITY_PRESETS.high, { shadows: '0', reflections: '128', ao: 'off', post: 'off', lod: 'vr' });
  expect(profile).toMatchObject({ shadows: 0, reflections: 128, ao: false, post: false, inspectionLod: 'vr', anisotropy: 12 });
  expect(QUALITY_PRESETS.high.shadows).toBe(2048);
  expect(resolveRenderSettings({ quality: 'high', qualityProfile: profile, viewport: { width: 1920, height: 1080, dpr: 1 }, resolution: '0.75', antialiasing: 'smaa' }))
    .toMatchObject({ dpr: 0.75, hdrMsaa: false });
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
  expect(ADAPTIVE_DPR[state.tier]).toBe(0.95);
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

test('mobile viewport detection distinguishes phones and tablets from desktop viewports', () => {
  expect(isMobileViewport({ width: 390, height: 844, coarsePointer: true })).toBe(true);
  expect(isMobileViewport({ width: 844, height: 390, coarsePointer: true })).toBe(true);
  expect(isMobileViewport({ width: 390, height: 844, coarsePointer: false })).toBe(true);
  expect(isMobileViewport({ width: 768, height: 1024, coarsePointer: true })).toBe(true);
  expect(isMobileViewport({ width: 960, height: 600, coarsePointer: false })).toBe(false);
  expect(isMobileViewport({ width: 1273, height: 534, coarsePointer: false })).toBe(false);
  expect(isMobileViewport({ width: 1280, height: 720, coarsePointer: false })).toBe(false);
  expect(isMobileViewport({ width: 1920, height: 1080, coarsePointer: false })).toBe(false);
  expect(isMobileViewport({ width: 2250, height: 958, coarsePointer: false })).toBe(false);
});

test('mobile render settings raise retina sharpness within a pixel budget while preserving desktop and VR defaults', () => {
  const desktop = resolveRenderSettings({
    quality: 'balanced',
    qualityProfile: QUALITY_PRESETS.balanced,
    viewport: { width: 1920, height: 1080, dpr: 2, coarsePointer: false },
    scaleResolution: true,
    adaptiveFactor: 1,
  });
  expect(desktop).toEqual({
    mobile: false,
    dpr: QUALITY_PRESETS.balanced.dpr,
    aoQuality: 'low',
    hdrMsaa: false,
    shadowHz: 24,
  });

  const desktopScaled = resolveRenderSettings({
    quality: 'balanced',
    qualityProfile: QUALITY_PRESETS.balanced,
    viewport: { width: 1920, height: 1080, dpr: 2, coarsePointer: false },
    scaleResolution: true,
    adaptiveFactor: 0.7,
  });
  expect(desktopScaled.dpr).toBe(QUALITY_PRESETS.balanced.dpr[0]);

  const phone = resolveRenderSettings({
    quality: 'balanced',
    qualityProfile: QUALITY_PRESETS.balanced,
    viewport: { width: 390, height: 844, dpr: 3, coarsePointer: true },
    scaleResolution: true,
    adaptiveFactor: 1,
  });
  expect(phone.mobile).toBe(true);
  expect(phone.dpr).toBeGreaterThanOrEqual(1.8);
  expect(phone.dpr).toBeLessThanOrEqual(2);
  expect(390 * 844 * phone.dpr * phone.dpr).toBeLessThanOrEqual(1_320_000);
  expect(phone.aoQuality).toBe(false);
  expect(phone.hdrMsaa).toBe(true);
  expect(phone.shadowHz).toBe(12);

  const phoneAdaptive = resolveRenderSettings({
    quality: 'balanced',
    qualityProfile: QUALITY_PRESETS.balanced,
    viewport: { width: 390, height: 844, dpr: 3, coarsePointer: true },
    scaleResolution: true,
    adaptiveFactor: 0.7,
  });
  expect(phoneAdaptive.dpr).toBeGreaterThanOrEqual(1.25);
  expect(phoneAdaptive.dpr).toBeLessThan(phone.dpr);

  const phonePerformance = resolveRenderSettings({
    quality: 'performance',
    qualityProfile: QUALITY_PRESETS.performance,
    viewport: { width: 390, height: 844, dpr: 3, coarsePointer: true },
  });
  expect(phonePerformance.dpr).toBeGreaterThan(1.2);
  expect(phonePerformance.dpr).toBeLessThanOrEqual(1.5);
  expect(phonePerformance.shadowHz).toBe(12);

  const phoneStandardDpr = resolveRenderSettings({
    quality: 'balanced',
    qualityProfile: QUALITY_PRESETS.balanced,
    viewport: { width: 390, height: 844, dpr: 1, coarsePointer: true },
    scaleResolution: true,
    adaptiveFactor: 0.7,
  });
  expect(phoneStandardDpr.dpr).toBe(0.85);
  expect(phoneStandardDpr.hdrMsaa).toBe(true);

  const headset = resolveRenderSettings({
    quality: 'vr',
    qualityProfile: QUALITY_PRESETS.vr,
    headsetShading: true,
    viewport: { width: 390, height: 844, dpr: 3, coarsePointer: true },
  });
  expect(headset.mobile).toBe(false);
  expect(headset.dpr).toEqual(QUALITY_PRESETS.vr.dpr);
});
