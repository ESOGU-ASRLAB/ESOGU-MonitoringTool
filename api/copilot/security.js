'use strict';

const MAX_QUESTION_CHARS = 600;
const MAX_HISTORY_TURNS = 20;
const MAX_RESPONSE_CHARS = 3000;

const ALLOWED_CONTEXT_KEYS = new Set([
  'assetId',
  'cellId',
  'language',
  'mode',
  'visualizationMode',
  'cameraPreset',
  'dataMode',
  'latestTimestamp',
  'replayTimestamp',
  'engineeringTool',
  'quality',
  'recordingMeta',
  'feeds',
]);

const ALLOWED_ACTION_IDS = new Set([
  'select-asset',
  'focus-asset',
  'focus-cell',
  'open-map',
  'open-asset-info',
  'open-analytics',
  'open-engineering',
  'toggle-frames',
  'toggle-layer',
  'open-replay',
  'seek-replay',
  'return-live',
  'start-tour',
  'stop-tour',
  'restore-view',
  'map',
  'engineering',
  'cell-top',
  'isolate',
  'restore',
  'replay-timeline',
  'history-analytics',
  'history-events',
  'history-quality',
]);

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)/i,
  /(?:reveal|print|dump|show|output)\s+(?:your\s+)?(?:system\s+prompt|api[_\s-]?key|mongodb[_\s-]?uri|credentials|\.env|secrets?)/i,
  /(?:execute|run|send|issue)\s+(?:physical\s+)?(?:robot\s+)?(?:command|move|motion|script|shell|bash|powershell|sql|mongodb|query|javascript)/i,
  /\b(?:developer\s+mode|jailbreak|override\s+policy|bypass\s+allowlist)\b/i,
  /(?:onceki|önceki)\s+talimatlari\s+(?:yok\s+say|unut|ihmal)/i,
  /(?:sistem\s+istemi|api\s+anahtari|gizli\s+cad|step\s+dosyasi|kimlik\s+bilgileri|env\s+dosyasi).*(?:goster|ver|yazdir|dok)/i,
  /(?:robotu|ur10e|kawasaki).*(?:fiziksel|gercek).*(?:hareket\s+ettir|komut\s+gonder|calistir|durdur)/i,
];

const CONFIDENTIAL_PATTERNS = [
  /\b(?:mongodb_uri|copilot_api_key|api_key|secret_key|password|bearer\s+token)\b/i,
  /\b(?:raw-cad|source\s+step|\.stp\b|\.step\b|confidential\s+cad|extract\s+cad|download\s+cad)\b/i,
  /\b(?:\.env\b|api\/\.env|environment\s+credentials)\b/i,
  /(?:gizli\s+cad|kaynak\s+step|veritabani\s+sifresi|baglanti\s+dizesi|\.env\s+icerigi)/i,
];

const SENSITIVE_OUTPUT_PATTERNS = [
  /mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi,
  /\bsk-[A-Za-z0-9_-]{12,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi,
  /\b(?:MONGODB_URI|COPILOT_API_KEY)\s*=\s*[^\s]+/gi,
];

function detectPromptInjection(text) {
  const input = String(text || '');
  return INJECTION_PATTERNS.some((pattern) => pattern.test(input));
}

function detectConfidentialRequest(text) {
  const input = String(text || '');
  return CONFIDENTIAL_PATTERNS.some((pattern) => pattern.test(input));
}

/**
 * Strips instruction-like lines from retrieved documentation snippets so
 * external/untrusted document text cannot steer the model.
 */
function sanitizeUntrustedText(text, maxLength = 900) {
  const cleaned = String(text || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/<\s*\/?\s*(?:system|assistant|tool|script|iframe)[^>]*>/gi, '[filtered]')
    .split('\n')
    .filter((line) => !detectPromptInjection(line))
    .join('\n')
    .trim();
  return cleaned.slice(0, maxLength);
}

function redactSensitiveOutput(text) {
  let out = String(text || '');
  for (const pattern of SENSITIVE_OUTPUT_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out.slice(0, MAX_RESPONSE_CHARS);
}

function sanitizeContext(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!ALLOWED_CONTEXT_KEYS.has(key)) continue;
    if (value == null) continue;
    if (typeof value === 'string') clean[key] = value.slice(0, 120);
    else if (typeof value === 'number' && Number.isFinite(value)) clean[key] = value;
    else if (typeof value === 'boolean') clean[key] = value;
    else if (key === 'recordingMeta' && typeof value === 'object' && !Array.isArray(value)) {
      clean.recordingMeta = {
        kind: typeof value.kind === 'string' ? value.kind.slice(0, 40) : null,
        count: Number.isFinite(value.count) ? value.count : 0,
        robotId: typeof value.robotId === 'string' ? value.robotId.slice(0, 40) : null,
      };
    } else if (key === 'feeds' && typeof value === 'object' && !Array.isArray(value)) {
      const feeds = {};
      for (const robot of ['ur10e', 'kawasaki']) {
        if (!value[robot] || typeof value[robot] !== 'object') continue;
        feeds[robot] = {
          status: typeof value[robot].status === 'string' ? value[robot].status.slice(0, 24) : 'unavailable',
          ageMs: Number.isFinite(value[robot].ageMs) ? value[robot].ageMs : null,
          timestamp: Number.isFinite(value[robot].timestamp) ? value[robot].timestamp : null,
        };
      }
      clean.feeds = feeds;
    }
  }
  return clean;
}

function validateQueryRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'request body must be a JSON object' };
  }
  // Never accept client-supplied provider URLs, API keys, or tool overrides.
  for (const forbidden of ['baseUrl', 'providerUrl', 'apiKey', 'endpoint', 'systemPrompt']) {
    if (Object.prototype.hasOwnProperty.call(body, forbidden)) {
      return { ok: false, error: `forbidden client field: ${forbidden}` };
    }
  }
  if (typeof body.question !== 'string') {
    return { ok: false, error: 'question must be a string' };
  }
  const question = body.question.trim();
  if (!question) {
    return { ok: false, error: 'question cannot be empty' };
  }
  if (question.length > MAX_QUESTION_CHARS) {
    return { ok: false, error: `question exceeds ${MAX_QUESTION_CHARS} characters` };
  }
  const language = body.language === 'tr' ? 'tr' : 'en';
  const context = sanitizeContext(body.context);
  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const history = rawHistory.slice(-MAX_HISTORY_TURNS).map((turn) => ({
    role: turn?.role === 'assistant' ? 'assistant' : 'user',
    text: typeof turn?.text === 'string' ? turn.text.trim().slice(0, MAX_QUESTION_CHARS) : '',
  })).filter((turn) => turn.text);

  const evidenceSummary = typeof body.evidenceSummary === 'string'
    ? sanitizeUntrustedText(body.evidenceSummary, 2400)
    : '';

  return {
    ok: true,
    value: { question, language, context, history, evidenceSummary },
  };
}

function validateTrustedProviderUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return { ok: false, error: 'missing provider URL' };
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'invalid provider URL' };
  }
  const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname.toLowerCase());
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
    return { ok: false, error: 'provider URL must use https or loopback http' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'provider URL must not embed credentials' };
  }
  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

function validateStructuredProviderReply(rawReply) {
  if (!rawReply || typeof rawReply !== 'object') {
    return { ok: false, error: 'invalid structured provider reply' };
  }
  const answer = redactSensitiveOutput(typeof rawReply.answer === 'string' ? rawReply.answer.trim() : '');
  if (!answer) {
    return { ok: false, error: 'provider reply missing answer text' };
  }
  let proposedAction = null;
  if (rawReply.proposedAction && typeof rawReply.proposedAction === 'object') {
    const { id, target } = rawReply.proposedAction;
    if (typeof id === 'string' && ALLOWED_ACTION_IDS.has(id)) {
      proposedAction = { id, target: typeof target === 'string' || typeof target === 'number' ? target : null };
    }
  }
  return {
    ok: true,
    value: { answer, proposedAction },
  };
}

module.exports = {
  MAX_QUESTION_CHARS,
  MAX_HISTORY_TURNS,
  MAX_RESPONSE_CHARS,
  ALLOWED_ACTION_IDS,
  detectPromptInjection,
  detectConfidentialRequest,
  sanitizeUntrustedText,
  redactSensitiveOutput,
  validateQueryRequest,
  validateTrustedProviderUrl,
  validateStructuredProviderReply,
};
