const environment = (label, key, fill, daylight, fixtures, hdr, exposure, daylightColor) =>
  Object.freeze({ label, key, fill, daylight, fixtures, hdr, exposure, daylightColor });

export const LIGHTING_PRESETS = Object.freeze({
  standard: environment(['Standard industrial', 'Standart endüstriyel'], 1, 1, 1, 1, 1, 1),
  daylight: environment(['Daylight', 'Gün ışığı'], 0.96, 1.03, 1.52, 0.82, 1.07, 1.02, '#e1edff'),
  overcast: environment(['Overcast daylight', 'Bulutlu gün'], 0.76, 1.2, 1.17, 0.92, 1.08, 0.99, '#d9e6f7'),
  evening: environment(['Evening shift', 'Akşam vardiyası'], 0.92, 0.85, 0.47, 1.12, 0.79, 0.95, '#a9c4ee'),
  presentation: environment(['Presentation lighting', 'Sunum ışığı'], 1.08, 1.04, 1.17, 1.05, 1.1, 1.06, '#e6efff'),
});

export const ADAPTIVE_DPR = Object.freeze([1, 0.95, 0.9, 0.85, 0.8, 0.75]);

const MOBILE_PRESET_BUDGETS = Object.freeze({
  performance: Object.freeze({ pixels: 700_000, maxDpr: 1.5, minRetinaDpr: 1, minStandardDpr: 0.75, shadowHz: 12 }),
  balanced: Object.freeze({ pixels: 1_250_000, maxDpr: 2, minRetinaDpr: 1, minStandardDpr: 0.85, shadowHz: 12 }),
  high: Object.freeze({ pixels: 1_850_000, maxDpr: 2.25, minRetinaDpr: 1.15, minStandardDpr: 0.9, shadowHz: 20 }),
  ultra: Object.freeze({ pixels: 2_500_000, maxDpr: 2.5, minRetinaDpr: 1.25, minStandardDpr: 1, shadowHz: 24 }),
  vr: Object.freeze({ pixels: 700_000, maxDpr: 1.5, minRetinaDpr: 1, minStandardDpr: 0.75, shadowHz: 15 }),
});

const quantizeDpr = (value) => Math.round(value * 20) / 20;

export function isMobileViewport(viewport) {
  const width = viewport?.width;
  const height = viewport?.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return false;
  const shortest = Math.min(width, height);
  return width <= 768 || (Boolean(viewport.coarsePointer) && shortest <= 840);
}

export function resolveRenderSettings({
  quality,
  qualityProfile,
  headsetShading = false,
  viewport,
  scaleResolution = false,
  adaptiveFactor = 1,
}) {
  const nativeDpr = Number.isFinite(viewport?.dpr) && viewport.dpr > 0 ? viewport.dpr : 1;
  const mobile = !headsetShading && isMobileViewport(viewport);
  if (!mobile) {
    const [minDpr, maxDpr] = qualityProfile.dpr;
    const baseDpr = Math.min(maxDpr, Math.max(minDpr, nativeDpr));
    const dpr = scaleResolution && adaptiveFactor < 1
      ? Math.max(minDpr, baseDpr * adaptiveFactor)
      : qualityProfile.dpr;
    return {
      mobile: false,
      dpr,
      aoQuality: qualityProfile.ao,
      hdrMsaa: quality !== 'balanced',
      shadowHz: qualityProfile.shadowHz,
    };
  }

  const budget = MOBILE_PRESET_BUDGETS[quality] ?? MOBILE_PRESET_BUDGETS.balanced;
  const cssPixels = Math.max(1, viewport.width * viewport.height);
  const pixelCappedDpr = Math.sqrt(budget.pixels / cssPixels);
  const baseDpr = Math.min(nativeDpr, budget.maxDpr, Math.max(1, pixelCappedDpr));
  const floorDpr = nativeDpr > 1 ? Math.min(nativeDpr, budget.minRetinaDpr) : budget.minStandardDpr;
  const scaled = scaleResolution && adaptiveFactor < 1 ? Math.max(floorDpr, baseDpr * adaptiveFactor) : baseDpr;
  const dpr = quantizeDpr(Math.max(floorDpr, Math.min(nativeDpr, scaled)));

  // On mobile Balanced mode, trade half-res N8AO + multi-pass SMAA for higher
  // pixel-budgeted DPR, hardware HDR MSAA (preserving alpha-to-coverage wire
  // fences) and a lighter shadow cadence.
  const balancedMobile = quality === 'balanced';
  return {
    mobile: true,
    dpr,
    aoQuality: balancedMobile ? false : qualityProfile.ao,
    hdrMsaa: true,
    shadowHz: qualityProfile.shadowHz == null ? budget.shadowHz : Math.min(qualityProfile.shadowHz, budget.shadowHz),
  };
}

export function createAdaptiveState() {
  return { tier: 0, slowMs: 0, fastMs: 0, sinceChangeMs: 0, averageMs: null };
}

export function sampleAdaptive(state, milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0 || milliseconds > 1000) {
    state.slowMs = 0;
    state.fastMs = 0;
    state.averageMs = null;
    return false;
  }
  const previous = state.tier;
  state.sinceChangeMs += milliseconds;
  const sample = Math.min(milliseconds, 100);
  state.averageMs = state.averageMs == null ? sample : state.averageMs + (sample - state.averageMs) * 0.04;
  state.slowMs = state.averageMs > 24 ? state.slowMs + milliseconds : 0;
  state.fastMs = state.averageMs < 18 ? state.fastMs + milliseconds : 0;
  if (state.sinceChangeMs >= 5500) {
    if (state.slowMs >= 2500) state.tier = Math.min(ADAPTIVE_DPR.length - 1, state.tier + 1);
    else if (state.fastMs >= 5000) state.tier = Math.max(0, state.tier - 1);
  }
  if (state.tier === previous) return false;
  state.sinceChangeMs = state.slowMs = state.fastMs = 0;
  return true;
}

export function decorativeDetail(distance, detailed, near = 11, far = 15) {
  return detailed ? distance < far : distance <= near;
}

export const DEFAULT_AUDIO_MIX = Object.freeze({ master: 1, ambient: 1, equipment: 1, muted: false });

export function sanitizeAudioMix(input) {
  const gain = (name) => Number.isFinite(input?.[name]) ? Math.min(1, Math.max(0, input[name])) : 1;
  return { master: gain('master'), ambient: gain('ambient'), equipment: gain('equipment'), muted: input?.muted === true };
}

export function mixedGain(settings, channel, gain = 1) {
  return settings.muted ? 0 : settings.master * settings[channel] * gain;
}
