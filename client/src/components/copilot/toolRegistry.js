import { ASSETS, ASSET_BY_ID, ASSET_CELLS, ASSET_CELL_BY_ID, assetName } from '../assetRegistry.js';
import {
  getAssetKnowledge,
  getWorkcellKnowledge,
  KNOWN_LIMITATIONS,
  PHASE4_PERFORMANCE_SUMMARY,
  VALIDATION_EVIDENCE,
} from './knowledgeGraph.js';
import { analyzeTelemetryIntelligence, exploreStatisticalDeviations } from './telemetryIntelligence.js';

const STREAMED_ROBOT_SET = new Set(['ur10e', 'kawasaki']);
const VERIFICATION_TOOLS = new Set(['list_requirements', 'get_requirement_status', 'get_traceability_summary',
  'list_experiments', 'get_experiment_result', 'get_evidence_metadata', 'get_validation_limitations', 'get_release_verification_summary']);

/**
 * Declarative schema-validated read-only AI tool registry.
 * Never executes dynamic code, SQL, MongoDB queries, shell commands, or robot actions.
 */
export const TOOL_SCHEMAS = Object.freeze({
  list_assets: {
    description: 'List registered industrial assets optionally filtered by workcell or kind.',
    params: { cellId: 'optional-string', kind: 'optional-string', limit: 'optional-int' },
  },
  get_asset_details: {
    description: 'Return verified registry metadata, knowledge-graph relations, and robot specs for one registered asset.',
    params: { assetId: 'required-string' },
  },
  get_workcell_details: {
    description: 'Return verified details, scenario classification, and contained assets for one workcell.',
    params: { cellId: 'required-string' },
  },
  search_documentation: {
    description: 'Search authorized MATISSE project documentation using deterministic lexical retrieval.',
    params: { query: 'required-string', topK: 'optional-int', language: 'optional-string' },
  },
  get_telemetry_status: {
    description: 'Return current observed telemetry freshness, transport state, and sample age for monitored robots.',
    params: { robotId: 'optional-robot' },
  },
  get_latest_valid_sample: {
    description: 'Return the latest valid cached joint/rail sample and UTC source timestamp for a monitored robot.',
    params: { robotId: 'required-robot' },
  },
  get_recording_metadata: {
    description: 'Return metadata about the active in-memory or imported recording dataset.',
    params: {},
  },
  get_replay_state: {
    description: 'Return active replay clock state, mode, dataset kind, and UTC cursor.',
    params: {},
  },
  get_joint_statistics: {
    description: 'Compute deterministic descriptive and optional exploratory statistics on the loaded recording.',
    params: { robotId: 'optional-robot' },
  },
  get_data_quality_summary: {
    description: 'Return observed accepted, rejected, duplicate, out-of-order, and gap counters.',
    params: {},
  },
  get_telemetry_events: {
    description: 'Return bounded observed telemetry and replay timeline events.',
    params: { limit: 'optional-int' },
  },
  get_validation_status: {
    description: 'Return verified local software/CAD/emulator checks alongside open physical and database limitations.',
    params: {},
  },
  get_performance_summary: {
    description: 'Return measured Phase 4 hardware GPU (Intel Arc 140V) and separate SwiftShader benchmark results.',
    params: {},
  },
  list_requirements: { description: 'List approved V&V requirement statuses.', params: { limit: 'optional-int' } },
  get_requirement_status: { description: 'Read one registered requirement and evidence.', params: { id: 'required-string' } },
  get_traceability_summary: { description: 'Read the revision-scoped coverage counts.', params: {} },
  list_experiments: { description: 'List registered reproducible experiment designs.', params: { limit: 'optional-int' } },
  get_experiment_result: { description: 'Read registered experiment runs.', params: { id: 'required-string' } },
  get_evidence_metadata: { description: 'Read approved evidence metadata by ID.', params: { id: 'required-string' } },
  get_validation_limitations: { description: 'Read published physical and software evidence dependencies.', params: {} },
  get_release_verification_summary: { description: 'Read the assessed revision and available V&V evidence.', params: {} },
});

export function validateToolInput(toolName, rawArgs = {}) {
  const schema = Object.hasOwn(TOOL_SCHEMAS, toolName) ? TOOL_SCHEMAS[toolName] : null;
  if (!schema) return { ok: false, error: `Unknown or unpermitted tool: ${String(toolName)}` };
  if (rawArgs == null || typeof rawArgs !== 'object' || Array.isArray(rawArgs)) {
    return { ok: false, error: 'Tool arguments must be a plain object.' };
  }
  const allowedKeys = new Set(Object.keys(schema.params));
  for (const key of Object.keys(rawArgs)) {
    if (!allowedKeys.has(key)) return { ok: false, error: `Unpermitted parameter "${key}" for ${toolName}.` };
  }

  const clean = {};
  for (const [key, rule] of Object.entries(schema.params)) {
    const val = rawArgs[key];
    if (val === undefined || val === null || val === '') {
      if (rule.startsWith('required-')) return { ok: false, error: `Missing required parameter "${key}" for ${toolName}.` };
      continue;
    }
    if (rule === 'required-string' || rule === 'optional-string') {
      if (typeof val !== 'string' || val.trim().length > 300) {
        return { ok: false, error: `Parameter "${key}" must be a bounded string.` };
      }
      clean[key] = val.trim();
      if (rule.startsWith('required-') && !clean[key]) return { ok: false, error: `Missing required parameter "${key}" for ${toolName}.` };
    } else if (rule === 'required-robot' || rule === 'optional-robot') {
      if (typeof val !== 'string' || !STREAMED_ROBOT_SET.has(val)) {
        return { ok: false, error: `Parameter "${key}" must be "ur10e" or "kawasaki".` };
      }
      clean[key] = val;
    } else if (rule === 'optional-int') {
      const n = Number(val);
      if (!Number.isInteger(n) || n < 1 || n > 50) {
        return { ok: false, error: `Parameter "${key}" must be an integer between 1 and 50.` };
      }
      clean[key] = n;
    }
  }
  return { ok: true, args: clean };
}

export function createToolRegistry({ retriever, getRuntimeState }) {
  const execute = (toolName, rawArgs = {}) => {
    const check = validateToolInput(toolName, rawArgs);
    if (!check.ok) return { ok: false, tool: toolName, error: check.error };
    const args = check.args;
    const runtime = getRuntimeState ? getRuntimeState() : {};
    if (runtime.verification && Object.hasOwn(runtime.verification, toolName)) {
      const data = runtime.verification[toolName](args);
      return data == null ? { ok: false, tool: toolName, error: 'Unknown approved V&V identifier.' } : { ok: true, tool: toolName, data };
    }
    const language = args.language === 'tr' || runtime.language === 'tr' ? 'tr' : 'en';

    switch (toolName) {
      case 'list_assets': {
        const limit = args.limit ?? 24;
        const filtered = ASSETS.filter((a) => (!args.cellId || a.cellId === args.cellId) && (!args.kind || a.kind === args.kind))
          .slice(0, limit)
          .map((a) => ({
            id: a.id,
            name: assetName(a, language),
            kind: a.kind,
            cellId: a.cellId,
            source: a.source,
          }));
        return { ok: true, tool: toolName, data: { totalRegistered: ASSETS.length, returned: filtered.length, assets: filtered } };
      }
      case 'get_asset_details': {
        if (!ASSET_BY_ID[args.assetId]) {
          return { ok: false, tool: toolName, error: `Asset "${args.assetId}" is not in the MATISSE registry.` };
        }
        const knowledge = getAssetKnowledge(args.assetId);
        return {
          ok: true,
          tool: toolName,
          data: {
            id: knowledge.asset.id,
            name: assetName(knowledge.asset, language),
            type: knowledge.node.type,
            kind: knowledge.asset.kind,
            workcell: { id: knowledge.workcell.id, label: knowledge.workcell.label, tr: knowledge.workcell.tr },
            maker: knowledge.node.maker,
            model: knowledge.node.model,
            source: knowledge.asset.source,
            classification: knowledge.node.classification,
            docs: knowledge.asset.docs || null,
            specs: knowledge.robotDetails?.specs || [],
            role: knowledge.robotDetails?.role || null,
            relations: knowledge.relations.map((r) => ({ relation: r.relation, targetId: r.target?.id, targetType: r.target?.type })),
          },
        };
      }
      case 'get_workcell_details': {
        if (!ASSET_CELL_BY_ID[args.cellId]) {
          return { ok: false, tool: toolName, error: `Workcell "${args.cellId}" is not registered.` };
        }
        const info = getWorkcellKnowledge(args.cellId);
        return {
          ok: true,
          tool: toolName,
          data: {
            id: info.workcell.id,
            label: info.workcell.label,
            tr: info.workcell.tr,
            scenario: info.scenario,
            assets: info.assets.map((a) => ({ id: a.assetId, label: a.label, kind: a.kind, source: a.source })),
          },
        };
      }
      case 'search_documentation': {
        const hits = retriever ? retriever.search(args.query, { topK: args.topK ?? 3, language }) : [];
        return { ok: true, tool: toolName, data: { query: args.query, count: hits.length, citations: hits } };
      }
      case 'get_telemetry_status': {
        const intel = analyzeTelemetryIntelligence({
          feeds: runtime.feeds,
          history: runtime.history,
          samples: runtime.samples,
        });
        const robots = args.robotId ? { [args.robotId]: intel.robots[args.robotId] } : intel.robots;
        return { ok: true, tool: toolName, data: { robots, observations: intel.observations, caveat: intel.communicationCaveat } };
      }
      case 'get_latest_valid_sample': {
        const feed = runtime.feeds?.[args.robotId];
        if (!feed || !Number.isFinite(feed.timestamp)) {
          return {
            ok: true,
            tool: toolName,
            data: { robotId: args.robotId, available: false, status: feed?.status ?? 'unavailable', sample: null },
          };
        }
        return {
          ok: true,
          tool: toolName,
          data: {
            robotId: args.robotId,
            available: true,
            status: feed.status,
            sourceTimestamp: feed.timestamp,
            sourceTimestampIso: new Date(feed.timestamp).toISOString(),
            ageMs: feed.ageMs ?? null,
            jointsDeg: Array.isArray(feed.joints) ? feed.joints.map((v) => Number(v.toFixed(2))) : null,
            railMeters: Number.isFinite(feed.rail) ? Number(feed.rail.toFixed(4)) : null,
          },
        };
      }
      case 'get_recording_metadata': {
        const h = runtime.history || {};
        return {
          ok: true,
          tool: toolName,
          data: {
            dataset: h.dataset ?? null,
            sampleCount: h.count ?? 0,
            robotId: h.robotId ?? null,
            range: h.range ?? null,
            productionArchiveAvailable: false,
          },
        };
      }
      case 'get_replay_state': {
        const h = runtime.history || {};
        return {
          ok: true,
          tool: toolName,
          data: {
            mode: h.mode ?? runtime.dataMode ?? 'unavailable',
            dataset: h.dataset ?? null,
            replayTimestamp: h.replayTimestamp ?? null,
            replayTimestampIso: Number.isFinite(h.replayTimestamp) ? new Date(h.replayTimestamp).toISOString() : null,
            sampleCount: h.count ?? 0,
          },
        };
      }
      case 'get_joint_statistics': {
        const samples = Array.isArray(runtime.samples) ? runtime.samples : [];
        const filtered = args.robotId ? samples.filter((s) => s.robotId === args.robotId) : samples;
        const intel = analyzeTelemetryIntelligence({ feeds: runtime.feeds, history: runtime.history, samples: filtered });
        const exploratory = exploreStatisticalDeviations(filtered);
        return {
          ok: true,
          tool: toolName,
          data: {
            sampleCount: filtered.length,
            stats: intel.deterministicAnalysis?.stats ?? null,
            gaps: intel.deterministicAnalysis?.gaps ?? 0,
            frequency: intel.deterministicAnalysis?.frequency ?? null,
            exploratoryDeviations: exploratory,
          },
        };
      }
      case 'get_data_quality_summary': {
        const h = runtime.history || {};
        return {
          ok: true,
          tool: toolName,
          data: {
            recordingQuality: h.recordingQuality ?? null,
            sampleCount: h.count ?? 0,
            dataset: h.dataset ?? null,
            productionArchiveAvailable: false,
          },
        };
      }
      case 'get_telemetry_events': {
        const limit = args.limit ?? 10;
        const events = Array.isArray(runtime.history?.events)
          ? runtime.history.events.slice(-limit)
          : runtime.history?.latestEvent
            ? [runtime.history.latestEvent]
            : [];
        return { ok: true, tool: toolName, data: { count: events.length, events } };
      }
      case 'get_validation_status': {
        return {
          ok: true,
          tool: toolName,
          data: {
            workcells: ASSET_CELLS.length,
            registeredAssets: ASSETS.length,
            verifiedEvidence: VALIDATION_EVIDENCE,
            openLimitations: KNOWN_LIMITATIONS,
          },
        };
      }
      case 'get_performance_summary': {
        return {
          ok: true,
          tool: toolName,
          data: PHASE4_PERFORMANCE_SUMMARY,
        };
      }
      default:
        return { ok: false, tool: toolName, error: `Tool "${toolName}" is not implemented.` };
    }
  };

  return {
    listTools: () => Object.keys(TOOL_SCHEMAS).filter((name) => !VERIFICATION_TOOLS.has(name)
      || Object.hasOwn(getRuntimeState?.().verification ?? {}, name)),
    schemas: TOOL_SCHEMAS,
    execute,
  };
}
