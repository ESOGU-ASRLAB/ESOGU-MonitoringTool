const environment = (label, key, fill, daylight, fixtures, hdr, exposure, daylightColor) =>
  Object.freeze({ label, key, fill, daylight, fixtures, hdr, exposure, daylightColor });

export const LIGHTING_PRESETS = Object.freeze({
  standard: environment(['Standard industrial', 'Standart endüstriyel'], 1, 1, 1, 1, 1, 1),
  daylight: environment(['Daylight', 'Gün ışığı'], 0.96, 1.03, 1.52, 0.82, 1.07, 1.02, '#e1edff'),
  overcast: environment(['Overcast daylight', 'Bulutlu gün'], 0.76, 1.2, 1.17, 0.92, 1.08, 0.99, '#d9e6f7'),
  evening: environment(['Evening shift', 'Akşam vardiyası'], 0.92, 0.85, 0.47, 1.12, 0.79, 0.95, '#a9c4ee'),
  presentation: environment(['Presentation lighting', 'Sunum ışığı'], 1.08, 1.04, 1.17, 1.05, 1.1, 1.06, '#e6efff'),
});

export const ADAPTIVE_DPR = Object.freeze([1, 0.85, 0.7]);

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
