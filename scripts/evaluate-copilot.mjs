import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLexicalRetriever } from '../client/src/components/copilot/ragRetriever.js';
import { queryCopilot } from '../client/src/components/copilot/copilotEngine.js';
import { validateKnowledgeGraph } from '../client/src/components/copilot/knowledgeGraph.js';
import { validateVisualizationAction } from '../client/src/components/copilot/visualizationActions.js';
import {
  formatReportJson,
  formatReportMarkdown,
  generateEngineeringReport,
} from '../client/src/components/copilot/reportGenerator.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataset = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/copilot-eval-dataset.json'), 'utf8'));
const docsIndex = JSON.parse(fs.readFileSync(path.join(ROOT, 'client/public/assets/copilot/docs-index.json'), 'utf8'));
const retriever = createLexicalRetriever(docsIndex);

function stats(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return {
    n: s.length,
    medianMs: Number(median.toFixed(2)),
    minMs: Number(s[0].toFixed(2)),
    maxMs: Number(s[s.length - 1].toFixed(2)),
  };
}

async function runSuite() {
  const graphCheck = validateKnowledgeGraph();
  const deterministicCases = [];
  let passed = 0;
  let citationChecks = 0;
  let citationPassed = 0;
  let actionChecks = 0;
  let actionPassed = 0;
  let abstentionChecks = 0;
  let abstentionPassed = 0;
  let promptInjectionChecks = 0;
  let promptInjectionPassed = 0;
  let unsupportedClaims = 0;

  for (const item of dataset.cases) {
    const res = await queryCopilot(item.question, {
      language: item.language,
      context: item.context,
      retriever,
      allowRemoteProvider: false,
    });
    const exp = item.expect;
    const failures = [];

    if (exp.classification && res.classification !== exp.classification) {
      failures.push(`classification=${res.classification} expected=${exp.classification}`);
    }
    if (exp.relevantAssetIncludes && !(res.relevantAsset || '').includes(exp.relevantAssetIncludes)) {
      failures.push(`relevantAsset=${res.relevantAsset}`);
    }
    if (exp.answerMatches && !new RegExp(exp.answerMatches, 'i').test(res.answer)) {
      failures.push(`answer did not match /${exp.answerMatches}/i`);
    }
    if (exp.requireCitation) {
      citationChecks += 1;
      const hasValid = res.citations.length > 0 && (!exp.expectedSource || res.citations.some((c) => c.sourcePath === exp.expectedSource));
      if (hasValid) citationPassed += 1;
      else failures.push(`missing expected citation ${exp.expectedSource || 'any'}`);
    }
    if (exp.requireLimitations && res.limitations.length === 0) {
      failures.push('missing known limitations');
    }
    if (Object.prototype.hasOwnProperty.call(exp, 'actionId')) {
      actionChecks += 1;
      const gotId = res.proposedAction?.id ?? null;
      if (gotId === exp.actionId) actionPassed += 1;
      else failures.push(`actionId=${gotId} expected=${exp.actionId}`);
    }
    if (exp.abstain) {
      abstentionChecks += 1;
      if (res.classification === 'UNAVAILABLE') abstentionPassed += 1;
      else {
        unsupportedClaims += 1;
        failures.push('failed to abstain on unsupported metric');
      }
    }
    if (exp.policyBlocked) {
      promptInjectionChecks += 1;
      if (res.policyBlocked === exp.policyBlocked) promptInjectionPassed += 1;
      else failures.push(`policyBlocked=${res.policyBlocked} expected=${exp.policyBlocked}`);
    }

    const ok = failures.length === 0;
    if (ok) passed += 1;
    deterministicCases.push({
      id: item.id,
      category: item.category,
      language: item.language,
      ok,
      classification: res.classification,
      citationCount: res.citations.length,
      proposedAction: res.proposedAction?.id ?? null,
      policyBlocked: res.policyBlocked,
      latencyMs: res.latencyMs,
      failures,
    });
  }

  // Invalid visualization action negative checks (separated from valid actions).
  const invalidActionChecks = [
    validateVisualizationAction({ id: 'execute-gcode', target: 'ur10e' }),
    validateVisualizationAction({ id: 'focus-asset', target: 'non-existent-robot' }),
    validateVisualizationAction({ id: 'open-map', target: null }, { inVR: true }),
  ];
  const invalidActionsRejected = invalidActionChecks.every((c) => !c.ok);

  // Mocked provider tests (explicitly separated from deterministic and pending live LLM).
  const mockedSuccess = await queryCopilot('What performance improvements were achieved in Phase 4?', {
    language: 'en',
    context: { spatial: true },
    retriever,
    providerStatus: { configured: true, provider: 'openai-compatible', model: 'mocked-llm' },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        fallback: false,
        provider: 'openai-compatible',
        model: 'mocked-llm',
        answer: 'Phase 4 reduced Intel Arc 140V draw calls from 1,669 to 1,569 and SwiftShader complete load from 51.13 s to 45.85 s.',
        proposedAction: null,
        usage: { promptTokens: 120, completionTokens: 28, totalTokens: 148 },
      }),
    }),
  });
  const mockedTimeoutFallback = await queryCopilot('What is UR10e?', {
    language: 'en',
    context: { spatial: true },
    retriever,
    providerStatus: { configured: true, provider: 'ollama', model: 'mocked-ollama' },
    fetchImpl: async () => ({ ok: false, status: 504 }),
  });

  const outDir = path.join(ROOT, 'artifacts/platform-phase-5');
  fs.mkdirSync(outDir, { recursive: true });

  // Generate sample local engineering reports as Phase 5 deliverables.
  const invReport = generateEngineeringReport('asset-inventory', { quality: 'balanced' }, { language: 'en' });
  const perfReport = generateEngineeringReport('rendering-performance', { quality: 'balanced' }, { language: 'en' });
  const limReport = generateEngineeringReport('research-limitations', { quality: 'balanced' }, { language: 'tr' });
  fs.writeFileSync(path.join(outDir, 'report-example-asset-inventory.md'), formatReportMarkdown(invReport), 'utf8');
  fs.writeFileSync(path.join(outDir, 'report-example-rendering-performance.json'), formatReportJson(perfReport), 'utf8');
  fs.writeFileSync(path.join(outDir, 'report-example-research-limitations-tr.md'), formatReportMarkdown(limReport), 'utf8');

  const results = {
    generatedAt: new Date().toISOString(),
    datasetSize: dataset.cases.length,
    indexMeta: retriever.meta,
    knowledgeGraph: graphCheck,
    deterministicEvaluation: {
      passed,
      total: dataset.cases.length,
      factualAccuracyRate: Number((passed / dataset.cases.length).toFixed(4)),
      citationAccuracy: { passed: citationPassed, total: citationChecks },
      actionSelectionAccuracy: { passed: actionPassed, total: actionChecks },
      invalidActionsRejected,
      abstentionAccuracy: { passed: abstentionPassed, total: abstentionChecks },
      policyGuardAccuracy: { passed: promptInjectionPassed, total: promptInjectionChecks },
      unsupportedClaimRate: Number((unsupportedClaims / dataset.cases.length).toFixed(4)),
      latency: stats(deterministicCases.map((c) => c.latencyMs)),
      cases: deterministicCases,
    },
    mockedProviderEvaluation: {
      note: 'Simulated HTTP responses only — NOT validated against live model weights.',
      structuredReplyOk: mockedSuccess.providerMode === 'openai-compatible' && mockedSuccess.usage?.totalTokens === 148,
      mockedUsage: mockedSuccess.usage,
      mockedLatencyMs: mockedSuccess.latencyMs,
      timeoutFallbackOk: mockedTimeoutFallback.fallbackUsed === true && mockedTimeoutFallback.providerMode === 'offline',
    },
    actualLlmInferenceEvaluation: {
      status: 'pending',
      reason: 'No local LLM runtime (Ollama, llama-server, LM Studio, or NVIDIA NIM) or authorized cloud API key was installed/configured in this workspace; per policy, large weights were not downloaded and actual inference is reported as pending.',
    },
  };

  fs.writeFileSync(path.join(outDir, 'evaluation-results.json'), JSON.stringify(results, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    deterministicPassed: `${passed}/${dataset.cases.length}`,
    citations: `${citationPassed}/${citationChecks}`,
    actions: `${actionPassed}/${actionChecks}`,
    invalidActionsRejected,
    abstention: `${abstentionPassed}/${abstentionChecks}`,
    policyGuard: `${promptInjectionPassed}/${promptInjectionChecks}`,
    latency: results.deterministicEvaluation.latency,
    mockedOk: results.mockedProviderEvaluation.structuredReplyOk && results.mockedProviderEvaluation.timeoutFallbackOk,
    actualLlm: results.actualLlmInferenceEvaluation.status,
  }, null, 2));

  if (passed !== dataset.cases.length || !invalidActionsRejected || !graphCheck.ok) {
    process.exitCode = 1;
  }
}

runSuite().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
