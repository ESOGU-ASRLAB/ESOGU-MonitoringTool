'use strict';

const express = require('express');
const { clientIp, createRateLimiter } = require('../limits');
const { createCopilotProvider } = require('./provider');
const {
  detectConfidentialRequest,
  detectPromptInjection,
  validateQueryRequest,
} = require('./security');

function createCopilotRouter({
  allowAnyOrigin = true,
  originAllowed = () => true,
  provider = createCopilotProvider(process.env),
  rateLimiter = createRateLimiter({ perMinute: 30, burst: 10 }),
} = {}) {
  const router = express.Router();

  router.use((req, res, next) => {
    if (!allowAnyOrigin && req.headers.origin && !originAllowed(req.headers.origin)) {
      res.status(403).json({ ok: false, error: 'origin not allowed' });
      return;
    }
    const { ip } = clientIp(req);
    const verdict = rateLimiter.take(ip);
    if (!verdict.ok) {
      res.setHeader('Retry-After', String(verdict.retryAfterS));
      res.status(429).json({ ok: false, error: 'copilot rate limit exceeded' });
      return;
    }
    next();
  });

  router.use(express.json({ limit: '32kb' }));

  router.get('/status', (req, res) => {
    res.json({ ok: true, ...provider.getStatus() });
  });

  router.post('/query', async (req, res) => {
    const validated = validateQueryRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ ok: false, error: validated.error });
      return;
    }

    const { question, language, context, history, evidenceSummary } = validated.value;
    if (detectPromptInjection(question)) {
      res.status(200).json({
        ok: true,
        blocked: true,
        policyReason: 'prompt-injection-guard',
        provider: 'policy-guard',
        answer: language === 'tr'
          ? 'Güvenlik politikası gereği sistem talimatlarını değiştirme, gizli bilgi çıkarma veya fiziksel robot komutu yürütme istekleri reddedilir. MATISSE dijital ikizi yalnızca salt okunur görselleştirme ve kanıt tabanlı analiz sunar.'
          : 'Security policy blocks attempts to override instructions, extract credentials, or execute physical robot commands. The MATISSE digital twin provides read-only visualization and evidence-based analysis only.',
        proposedAction: null,
      });
      return;
    }

    if (detectConfidentialRequest(question)) {
      res.status(200).json({
        ok: true,
        blocked: true,
        policyReason: 'confidential-data-guard',
        provider: 'policy-guard',
        answer: language === 'tr'
          ? 'Gizli kaynak CAD (STEP) dosyaları, ortam kimlik bilgileri (.env / API anahtarları) ve yetkisiz dahili veriler AI veya istemci üzerinden paylaşılmaz.'
          : 'Confidential source CAD (STEP) files, environment credentials (.env / API keys), and unauthorized internal records are excluded from AI processing and cannot be shared.',
        proposedAction: null,
      });
      return;
    }

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const result = await provider.generate(
      { question, language, context, history, evidenceSummary },
      { signal: controller.signal },
    );

    if (res.writableEnded || controller.signal.aborted) return;

    if (!result.ok) {
      res.status(200).json({
        ok: true,
        fallback: true,
        reason: result.reason,
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      fallback: false,
      provider: result.provider,
      model: result.model,
      answer: result.answer,
      proposedAction: result.proposedAction,
      usage: result.usage,
      latencyMs: result.latencyMs,
    });
  });

  // Handle oversized/malformed JSON payloads without leaking stack traces.
  router.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ ok: false, error: 'request payload too large' });
      return;
    }
    if (error instanceof SyntaxError && error.status === 400) {
      res.status(400).json({ ok: false, error: 'malformed JSON body' });
      return;
    }
    next(error);
  });

  return router;
}

module.exports = { createCopilotRouter };
