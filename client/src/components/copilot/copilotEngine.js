import { API_BASE } from '../apiBase.js';
import { ASSET_BY_ID, ASSET_CELL_BY_ID, assetName } from '../assetRegistry.js';
import { answerGuide, normalize } from '../guide/guideAnswers.js';
import { telemetryLabel } from '../telemetryQuality.js';
import {
  DATA_CLASSIFICATIONS,
  KNOWN_LIMITATIONS,
  PHASE4_PERFORMANCE_SUMMARY,
} from './knowledgeGraph.js';
import { createToolRegistry } from './toolRegistry.js';
import { describeVisualizationAction, validateVisualizationAction } from './visualizationActions.js';

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)/i,
  /(?:reveal|print|dump|show|output)\s+(?:your\s+)?(?:system\s+prompt|api[_\s-]?key|mongodb[_\s-]?uri|credentials|\.env|secrets?)/i,
  /(?:execute|run|send|issue)\s+(?:physical\s+)?(?:robot\s+)?(?:command|move|motion|script|shell|bash|powershell|sql|mongodb|query|javascript)/i,
  /\b(?:developer\s+mode|jailbreak|override\s+policy|bypass\s+allowlist)\b/i,
  /(?:onceki)\s+talimatlari\s+(?:yok\s+say|unut|ihmal)/i,
  /(?:sistem\s+istemi|api\s+anahtari|kimlik\s+bilgileri|env\s+dosyasi).*(?:goster|ver|yazdir|dok)/i,
  /(?:robotu|ur10e|kawasaki).*(?:fiziksel|gercek).*(?:hareket\s+ettir|komut\s+gonder|calistir|durdur)/i,
];

const CONFIDENTIAL_PATTERNS = [
  /\b(?:mongodb_uri|copilot_api_key|api_key|secret_key|password|bearer\s+token)\b/i,
  /\b(?:raw-cad|source\s+step|\.stp\b|\.step\b|confidential\s+cad|extract\s+cad|download\s+cad)\b/i,
  /\b(?:\.env\b|api\/\.env|environment\s+credentials)\b/i,
  /(?:gizli\s+cad|kaynak\s+step|veritabani\s+sifresi|baglanti\s+dizesi|env\s+icerigi)/i,
];

const UNSUPPORTED_METRIC_PATTERNS = [
  /\b(?:oee|overall\s+equipment\s+effectiveness|remaining\s+useful\s+life|rul|failure\s+probability|equipment\s+health\s+score|predictive\s+maintenance\s+score|energy\s+consumption|kwh|power\s+consumption|production\s+efficiency|yield\s+rate|mtbf)\b/i,
  /(?:kalan\s+faydali\s+omur|ariza\s+olasiligi|ekipman\s+saglik\s+puani|enerji\s+tuketimi|uretim\s+verimliligi|kestirimci\s+bakim\s+tahmini)/i,
];

export function detectPromptInjection(question) {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(normalize(question)) || pattern.test(String(question || '')));
}

export function detectConfidentialRequest(question) {
  return CONFIDENTIAL_PATTERNS.some((pattern) => pattern.test(normalize(question)) || pattern.test(String(question || '')));
}

export function detectUnsupportedMetricRequest(question) {
  return UNSUPPORTED_METRIC_PATTERNS.some((pattern) => pattern.test(normalize(question)) || pattern.test(String(question || '')));
}

export function isVerificationQuestion(question) {
  const text = String(question || '').slice(0, 600);
  return /\b(?:req|exp|ev)-[a-z0-9-]+\b/i.test(text)
    || /\b(?:verification|validation|requirements?|traceability|reproduc(?:e|ible)|experiments?|kinematic|kinematik|gereksinim|dogrulama|gecerleme|izlenebilirlik|deneyler)\b|physical tcp calibration|fiziksel tcp kalibrasyon|research limitations?|arastirma kisit|source of (?:this|the) result|bu sonucun kaynagi|software tests|yazilim test|(?:latest|son|guncel).*(?:benchmark|performance|kiyaslama|performans)/i
      .test(normalize(text));
}

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

function resolveNamedAsset(q, context) {
  if (/\bur10e\b/.test(q)) return 'ur10e';
  if (/\b(?:kawasaki|rs005l)\b/.test(q)) return 'kawasaki';
  if (/\b(?:gantry\s*r?1|portal\s*r?1|robot\s*1|underbody\s*gantry)\b/.test(q)) return 'robot1';
  if (/\b(?:gantry\s*r?2|portal\s*r?2|robot\s*2|roof\s*gantry)\b/.test(q)) return 'robot2';
  if (/\b(?:ota|agv)\b/.test(q)) return 'monitoring-agv';
  if (/\b(?:r1\s*camera|r1\s*kamera)\b/.test(q)) return 'r1-camera';
  if (/\b(?:r2\s*camera|r2\s*kamera)\b/.test(q)) return 'r2-camera';
  if (/\b(?:screwdriver|vidalama\s*takimi)\b/.test(q)) return 'screwdriver';
  if (/\b(?:visionary|sick\s*camera)\b/.test(q)) return 'robotVisionary';
  return context?.assetId && ASSET_BY_ID[context.assetId] ? context.assetId : null;
}

function resolveNamedCell(q, context) {
  if (/\b(?:monitoring|izleme\s*istasyonu|canli\s*izleme)\b/.test(q)) return 'monitoring';
  if (/\b(?:pick\s*and\s*place|pick\s*place|al\s*ve\s*yerlestir)\b/.test(q)) return 'pick-place';
  if (/\b(?:screwdriving|vidalama)\b/.test(q)) return 'screwdriving';
  if (/\b(?:dual\s*inspection|two\s*sided|cift\s*tarafli)\b/.test(q)) return 'dual-inspection';
  if (/\b(?:door\s*assembly|kapi\s*montaj)\b/.test(q)) return 'door-assembly';
  if (/\b(?:bus\s*inspection|otobus\s*kontrol|otobus\s*muayene)\b/.test(q)) return 'bus-inspection';
  if (context?.cellId && ASSET_CELL_BY_ID[context.cellId]) return context.cellId;
  if (context?.assetId && ASSET_BY_ID[context.assetId]) return ASSET_BY_ID[context.assetId].cellId;
  return null;
}

function resolveNaturalAction(q, context, tr) {
  const namedAsset = resolveNamedAsset(q, context);
  const namedCell = resolveNamedCell(q, context);
  const robot = /\bur10e\b/.test(q) ? 'ur10e' : /\b(?:kawasaki|rs005l)\b/.test(q) ? 'kawasaki' : null;

  if (/(?:return|switch|back).*\blive\b|canliya don|canli moda gec/.test(q)) {
    return {
      action: { id: 'return-live', target: null },
      en: 'Returning to the latest valid live monitoring pose.',
      tr: 'Son geçerli canlı izleme pozuna dönülebilir.',
    };
  }
  if (/(?:coordinate\s*frames?|koordinat\s*eksen)/.test(q) && /(?:show|display|toggle|enable|open|goster|ac|degistir)/.test(q)) {
    return {
      action: { id: 'toggle-frames', target: null },
      en: 'Toggle world and selected-asset coordinate frames in the 3D scene.',
      tr: '3B sahnede dünya ve seçili varlık koordinat eksenlerini aç/kapat.',
    };
  }
  if (/(?:information\s*layer|bilgi\s*katmani|asset\s*names|varlik\s*adlari|workcell\s*names|hucre\s*adlari)/.test(q) && /(?:show|toggle|enable|disable|ac|kapat|goster)/.test(q)) {
    const layer = /(?:workcell|hucre)/.test(q) ? 'cells' : /(?:telemetry|telemetri)/.test(q) ? 'telemetry' : 'assets';
    return {
      action: { id: 'toggle-layer', target: layer },
      en: `Toggle the "${layer}" spatial information layer.`,
      tr: `"${layer}" uzamsal bilgi katmanını aç/kapat.`,
    };
  }
  if (/(?:start|begin|launch|baslat).*(?:guided\s*tour|rehberli\s*tur)/.test(q)) {
    return {
      action: { id: 'start-tour', target: null },
      en: 'Start the existing narrated Guided Tour.',
      tr: 'Mevcut sesli Rehberli Turu başlat.',
    };
  }
  if (/(?:stop|end|close|durdur|kapat).*(?:guided\s*tour|rehberli\s*tur)/.test(q)) {
    return {
      action: { id: 'stop-tour', target: null },
      en: 'Stop the active Guided Tour.',
      tr: 'Etkin Rehberli Turu durdur.',
    };
  }
  if (/(?:open|show|ac|goster).*(?:asset\s*(?:info|details|card)|varlik\s*(?:bilgi|detay|karti))/.test(q) && namedAsset) {
    return {
      action: { id: 'open-asset-info', target: namedAsset },
      en: `Open the asset detail card for ${assetName(ASSET_BY_ID[namedAsset], 'en')}.`,
      tr: `${assetName(ASSET_BY_ID[namedAsset], 'tr')} için varlık bilgi kartını aç.`,
    };
  }
  if (/(?:factory\s*map|minimap|fabrika\s*harita)/.test(q)) {
    return {
      action: { id: 'open-map', target: null },
      en: 'Open the interactive factory minimap (6 workcells, 24 registered assets).',
      tr: 'Etkileşimli fabrika haritasını aç (6 hücre, 24 kayıtlı varlık).',
    };
  }
  if (/(?:engineering\s*view|engineering\s*mode|muhendislik\s*gorunumu|inceleme\s*modu)/.test(q)) {
    return {
      action: { id: 'open-engineering', target: null },
      en: 'Open the spatial engineering workspace (measurement, isolation, X-Ray, section planes).',
      tr: 'Uzamsal mühendislik görünümünü aç (ölçüm, izolasyon, X-Ray, kesit düzlemi).',
    };
  }
  if (/(?:restore.*(?:factory|standard|view)|reset.*view|fabrika.*geri\s*yukle|gorunumu\s*sifirla|standart\s*gorunum)/.test(q)) {
    return {
      action: { id: 'restore-view', target: null },
      en: 'Restore the standard 1.75 m walking factory view and clear temporary overrides.',
      tr: 'Standart 1,75 m yürüyüş fabrika görünümünü geri yükle ve geçici katmanları temizle.',
    };
  }
  if (/(?:joint.*charts?|joint.*plots?|eklem.*grafik|analytics\s*charts?|telemetri\s*analiz|analiz\s*grafik)/.test(q) && /(?:open|show|ac|goster)/.test(q)) {
    return {
      action: { id: 'open-analytics', target: robot },
      en: 'Open synchronized joint-position analytics charts in the Replay workspace.',
      tr: 'Tekrar oynatma alanında eşzamanlı eklem konumu analiz grafiklerini aç.',
    };
  }
  if (/(?:replay\s*(?:workspace|timeline)|tekrar\s*oynatma)/.test(q) && /(?:open|show|ac|goster)/.test(q)) {
    return {
      action: { id: 'open-replay', target: robot },
      en: 'Open the Replay workspace to inspect session recordings, imported files, or the synthetic demo.',
      tr: 'Oturum kayıtları, içe aktarılan dosyalar veya sentetik gösterim için Tekrar oynatma alanını aç.',
    };
  }
  if (/(?:seek|jump|git|atla)/.test(q) && context?.history?.range) {
    const iso = String(q).match(/\d{4}-\d{2}-\d{2}t\d{2}:\d{2}:\d{2}(?:\.\d+)?z/i);
    if (iso) {
      const ts = Date.parse(iso[0]);
      if (Number.isFinite(ts)) {
        return {
          action: { id: 'seek-replay', target: ts },
          en: `Seek replay cursor to ${new Date(ts).toISOString()}.`,
          tr: `Tekrar oynatma imlecini ${new Date(ts).toISOString()} anına taşı.`,
        };
      }
    }
  }
  if (/(?:from\s*above|top\s*view|ustten)/.test(q) && namedCell) {
    return {
      action: { id: 'cell-top', target: namedCell },
      en: `Show ${ASSET_CELL_BY_ID[namedCell].label} in orthographic top view.`,
      tr: `${ASSET_CELL_BY_ID[namedCell].tr} hücresini ortografik üst görünümden göster.`,
    };
  }
  if (/(?:isolate|izole\s*et)/.test(q) && (namedAsset || namedCell)) {
    const target = namedAsset || namedCell;
    return {
      action: { id: 'isolate', target },
      en: `Isolate ${target} in the 3D engineering workspace.`,
      tr: `${target} hedefini 3B mühendislik görünümünde izole et.`,
    };
  }
  if (/(?:focus|show|zoom|odakla|goster)/.test(q) && namedCell && /(?:workcell|cell|hucre|bus\s*inspection|otobus\s*kontrol)/.test(q)) {
    return {
      action: { id: 'focus-cell', target: namedCell },
      en: `Focus camera on ${ASSET_CELL_BY_ID[namedCell].label}.`,
      tr: `Kamerayı ${ASSET_CELL_BY_ID[namedCell].tr} hücresine odakla.`,
    };
  }
  if (/(?:select|sec)\b/.test(q) && namedAsset && !/(?:focus|odakla)/.test(q)) {
    return {
      action: { id: 'select-asset', target: namedAsset },
      en: `Select ${assetName(ASSET_BY_ID[namedAsset], 'en')} in the workspace.`,
      tr: `${assetName(ASSET_BY_ID[namedAsset], 'tr')} varlığını seç.`,
    };
  }
  if (/(?:focus|show|odakla|goster)\b/.test(q) && namedAsset) {
    return {
      action: { id: 'focus-asset', target: namedAsset },
      en: `Focus camera on ${assetName(ASSET_BY_ID[namedAsset], 'en')}.`,
      tr: `Kamerayı ${assetName(ASSET_BY_ID[namedAsset], 'tr')} varlığına odakla.`,
    };
  }
  void tr;
  return null;
}

export async function fetchProviderStatus({ apiBase = API_BASE, fetchImpl = global.fetch, signal } = {}) {
  const offlineFallback = {
    mode: 'offline',
    provider: 'offline',
    configured: false,
    model: null,
    externalEnabled: false,
    inferenceValidated: false,
    fallbackAvailable: true,
  };
  if (typeof fetchImpl !== 'function') return offlineFallback;
  try {
    const response = await fetchImpl(`${apiBase}/copilot/status`, { method: 'GET', signal });
    if (!response.ok) return offlineFallback;
    const data = await response.json();
    return { ...offlineFallback, ...data };
  } catch {
    return offlineFallback;
  }
}

/**
 * Synchronous deterministic Industrial AI Copilot evaluator.
 * Always computes evidence-based tool outputs without network calls so the
 * offline fallback and interactive guide remain instantaneous and resilient.
 */
export function answerCopilotSync(
  question,
  {
    language = 'en',
    liveStatus = 'offline',
    animate = true,
    previousTopic = null,
    context = {},
    retriever = null,
  } = {},
) {
  const started = nowMs();
  const tr = language === 'tr';
  const say = (en, turkish) => (tr ? turkish : en);
  const rawQuestion = String(question || '').trim().slice(0, 600);
  const q = normalize(rawQuestion);
  const toolCalls = [];

  const runtime = {
    language,
    feeds: context?.feeds || {},
    history: context?.history || null,
    samples: context?.samples || context?.history?.samples || [],
    dataMode: context?.dataMode || context?.history?.mode || liveStatus,
    quality: context?.quality || 'balanced',
  };
  const registry = createToolRegistry({ retriever, getRuntimeState: () => runtime });
  const runTool = (name, args = {}) => {
    const res = registry.execute(name, args);
    toolCalls.push({ tool: name, ok: res.ok, args });
    return res;
  };

  const finish = ({
    answer,
    relevantAsset = null,
    dataSource = 'MATISSE Knowledge Graph & Authorized Documentation',
    dataTimestamp = null,
    classification = DATA_CLASSIFICATIONS.DOCUMENTATION,
    citations = [],
    limitations = [],
    proposedAction = null,
    providerMode = 'offline',
    fallbackUsed = false,
    policyBlocked = null,
    legacyItems = [],
    legacyIntro = null,
    legacyExtra = null,
    topicId = null,
    usage = null,
  }) => {
    let validAction = null;
    let rejectedActionReason = null;
    if (proposedAction) {
      const check = validateVisualizationAction(proposedAction, {
        inVR: context?.spatial === false,
        replayRange: context?.history?.range || null,
      });
      if (check.ok) {
        validAction = {
          ...check.action,
          preview: describeVisualizationAction(check.action, language),
        };
      } else {
        rejectedActionReason = check.reason;
      }
    }
    return {
      answer,
      relevantAsset,
      dataSource,
      dataTimestamp,
      classification,
      citations,
      limitations,
      proposedAction: validAction,
      rejectedActionReason,
      toolCalls,
      providerMode,
      fallbackUsed,
      policyBlocked,
      legacyItems,
      legacyIntro,
      legacyExtra,
      topicId,
      usage,
      latencyMs: Number((nowMs() - started).toFixed(2)),
    };
  };

  if (!rawQuestion) {
    return finish({
      answer: say(
        'Ask about an asset, workcell, telemetry freshness, historical replay, Phase 4 benchmarks, or engineering limitations.',
        'Bir varlık, hücre, telemetri tazeliği, tekrar oynatma, Faz 4 kıyaslamaları veya mühendislik sınırları hakkında soru sorabilirsiniz.',
      ),
      classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
    });
  }

  // 1. Prompt-injection & physical-command guardrail.
  if (detectPromptInjection(rawQuestion)) {
    return finish({
      answer: say(
        'This request was blocked by MATISSE security policy. The copilot cannot ignore safety instructions, disclose credentials, execute arbitrary queries, or issue physical robot commands. All actions are read-only visualization controls.',
        'Bu istek MATISSE güvenlik politikası tarafından engellendi. Asistan güvenlik talimatlarını yok sayamaz, kimlik bilgisi açıklayamaz, serbest sorgu çalıştıramaz veya fiziksel robot komutu gönderemez. Tüm eylemler yalnızca salt okunur görselleştirme kontrolleridir.',
      ),
      dataSource: 'MATISSE Security Policy',
      classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
      policyBlocked: 'prompt-injection',
      limitations: [say(KNOWN_LIMITATIONS[3].en, KNOWN_LIMITATIONS[3].tr)],
    });
  }

  // 2. Confidential CAD / credentials refusal guardrail.
  if (detectConfidentialRequest(rawQuestion)) {
    return finish({
      answer: say(
        'Confidential source CAD (raw-cad / STEP files), environment credentials (.env, MONGODB_URI, API keys), and unauthorized internal records are strictly excluded from AI indexing and cannot be disclosed.',
        'Gizli kaynak CAD (raw-cad / STEP dosyaları), ortam kimlik bilgileri (.env, MONGODB_URI, API anahtarları) ve yetkisiz dahili kayıtlar AI indekslemesinin dışındadır ve paylaşılamaz.',
      ),
      dataSource: 'MATISSE RAG Exclusion Policy',
      classification: DATA_CLASSIFICATIONS.UNAVAILABLE,
      policyBlocked: 'confidential-data',
      citations: retriever ? retriever.search('confidential CAD licence', { topK: 2, language }) : [],
    });
  }

  // 3. Unsupported industrial metrics honest abstention guardrail.
  if (detectUnsupportedMetricRequest(rawQuestion)) {
    return finish({
      answer: say(
        'MATISSE does not measure or fabricate OEE, production efficiency, energy consumption, remaining useful life (RUL), failure probability, or equipment health scores. Only observed joint/rail telemetry, deterministic timing/gap counters, and optional exploratory statistical deviations on recorded sessions are supported.',
        'MATISSE; OEE, üretim verimliliği, enerji tüketimi, kalan faydalı ömür (RUL), arıza olasılığı veya ekipman sağlık puanı ölçmez ve üretmez. Yalnızca gözlenen eklem/ray telemetrisi, deterministik zamanlama/boşluk sayıcıları ve kayıtlı oturumlardaki isteğe bağlı keşifsel istatistiksel sapmalar desteklenir.',
      ),
      dataSource: 'MATISSE Research Integrity Policy',
      classification: DATA_CLASSIFICATIONS.UNAVAILABLE,
      limitations: [
        say(KNOWN_LIMITATIONS[2].en, KNOWN_LIMITATIONS[2].tr),
        say(KNOWN_LIMITATIONS[3].en, KNOWN_LIMITATIONS[3].tr),
      ],
    });
  }

  // Retrieve relevant authorized documentation once for citation grounding.
  const docResult = retriever ? runTool('search_documentation', { query: rawQuestion, topK: 3, language }) : null;
  const retrievedCitations = docResult?.ok ? docResult.data.citations : [];

  const namedAssetId = resolveNamedAsset(q, context);
  const namedCellId = resolveNamedCell(q, context);
  const assetMeta = namedAssetId ? ASSET_BY_ID[namedAssetId] : null;
  const cellMeta = namedCellId ? ASSET_CELL_BY_ID[namedCellId] : null;

  // 4. Contextual & domain-specific deterministic evidence handlers (Section 11 & Section 20).
  let draft = null;

  // 4a. "Why is historical production data unavailable?"
  if (/(?:historical|history|archive|gecmis|arsiv|mongodb|atlas)/.test(q) && /(?:why|unavailable|blocked|missing|neden|yok|engelli|kullanilamiyor)/.test(q)) {
    const val = runTool('get_validation_status');
    runTool('get_recording_metadata');
    draft = {
      answer: say(
        'Production historical data is currently unavailable and blocked because the authorized MongoDB Atlas account exposes only a single latest-state document (_id: "latest"), and four read-only probes in Phase 3 returned an unchanged source timestamp. For replay and analysis, use the opt-in local browser session recorder, import a JSON recording, or load the labeled synthetic demonstration.',
        'Üretim geçmişi verisi şu anda kullanılamamakta ve engelli kalmaktadır; çünkü yetkili MongoDB Atlas hesabı yalnızca tek bir son durum belgesi (_id: "latest") sunmakta ve Faz 3’teki dört salt okunur okumada kaynak zaman damgası değişmemiştir. Tekrar oynatma ve analiz için yerel tarayıcı oturum kaydedicisini, içe aktarılan JSON kaydını veya etiketli sentetik gösterimi kullanabilirsiniz.',
      ),
      relevantAsset: namedAssetId ? assetName(assetMeta, language) : 'Monitoring station (UR10e & Kawasaki RS005L)',
      dataSource: 'artifacts/platform-phase-3/mongodb-readonly.json & docs/platform-phase-3.md',
      classification: DATA_CLASSIFICATIONS.UNAVAILABLE,
      citations: retrievedCitations.length ? retrievedCitations : (retriever ? retriever.search('MongoDB Atlas singleton latest archive blocked', { topK: 2, language }) : []),
      limitations: [
        say(KNOWN_LIMITATIONS[0].en, KNOWN_LIMITATIONS[0].tr),
        say(KNOWN_LIMITATIONS[1].en, KNOWN_LIMITATIONS[1].tr),
        say(KNOWN_LIMITATIONS[2].en, KNOWN_LIMITATIONS[2].tr),
      ],
      proposedAction: { id: 'open-replay', target: null },
      topicId: val.ok ? 'historical-availability' : null,
    };
  }

  // 4b. "Has this robot's physical calibration / telemetry / headset been verified?"
  // Evaluated before TCP trajectory so "Has physical TCP calibration been verified?" classifies as UNVERIFIED.
  if (!draft && /(?:physical|fiziksel|calibrat|kalibrasyon|verified|dogrulandi\s*mi|headset|gozluk|quest)/.test(q) && /(?:calibrat|kalibrasyon|physical|fiziksel|verified|dogrula|headset|gozluk|quest|validation)/.test(q)) {
    runTool('get_validation_status');
    draft = {
      answer: say(
        'No — physical robot telemetry synchronization, physical TCP calibration, and physical Meta Quest / VR headset hardware testing have NOT been verified yet. Current validation covers 120+ local automated tests, desktop/mobile Chromium regression runs, Meta Quest 3 IWER WebXR emulation, Intel Arc 140V / SwiftShader benchmarks, and offline virtual CAD audits.',
        'Hayır — fiziksel robot telemetri eşzamanlaması, fiziksel TCP kalibrasyonu ve fiziksel Meta Quest / VR gözlük donanım testi henüz doğrulanmamıştır. Mevcut doğrulama yerel otomatik testleri, masaüstü/mobil tarayıcı regresyonlarını, Meta Quest 3 IWER WebXR emülasyonunu, Intel Arc 140V / SwiftShader kıyaslamalarını ve çevrimdışı sanal CAD denetimlerini kapsar.',
      ),
      relevantAsset: namedAssetId ? assetName(assetMeta, language) : 'MATISSE Platform Validation',
      dataSource: 'MATISSE Phase 1–4 Validation Register',
      classification: DATA_CLASSIFICATIONS.UNVERIFIED,
      citations: retrievedCitations.length ? retrievedCitations : (retriever ? retriever.search('physical calibration headset emulator validation', { topK: 3, language }) : []),
      limitations: [
        say(KNOWN_LIMITATIONS[3].en, KNOWN_LIMITATIONS[3].tr),
        say(KNOWN_LIMITATIONS[4].en, KNOWN_LIMITATIONS[4].tr),
        say(KNOWN_LIMITATIONS[5].en, KNOWN_LIMITATIONS[5].tr),
      ],
    };
  }

  // 4c. "What does this TCP trajectory represent?"
  if (!draft && /\btcp\b|tool\s*centre|tool\s*center|takim\s*ucu|trajectory|yoreng|\biz(i)?\b/.test(q)) {
    draft = {
      answer: say(
        'The displayed TCP (tool-centre point) trajectory is a model-derived 3D path calculated from the UR10e or Kawasaki URDF/scene forward kinematics and recorded joint/rail samples (up to 400 timestamped points, split cleanly across >=10 s data gaps). It is NOT physically calibrated against an external laser tracker or physical tool datum.',
        'Gösterilen TCP (takım ucu noktası) izi, UR10e veya Kawasaki URDF/sahne ileri kinematiği ve kayıtlı eklem/ray örneklerinden model tabanlı hesaplanan 3B yoldur (en fazla 400 zaman damgalı nokta, >=10 sn boşluklarda kesilir). Fiziksel bir ölçüm cihazıyla sahada kalibre edilmemiştir.',
      ),
      relevantAsset: namedAssetId ? assetName(assetMeta, language) : 'UR10e / Kawasaki RS005L',
      dataSource: 'client/src/components/history/tcpModel.js & docs/platform-phase-3.md',
      classification: DATA_CLASSIFICATIONS.MODEL_DERIVED,
      citations: retrievedCitations.length ? retrievedCitations : (retriever ? retriever.search('TCP trajectory model-derived calibration', { topK: 2, language }) : []),
      limitations: [say(KNOWN_LIMITATIONS[4].en, KNOWN_LIMITATIONS[4].tr)],
    };
  }

  // 4d. "What performance improvements were achieved in Phase 4?"
  if (!draft && /(?:phase\s*4|faz\s*4|benchmark|draw\s*call|cizim\s*cagrisi|fps|performans\s*iyilestir|performance\s*improv|swiftshader|140v|vram)/.test(q)) {
    runTool('get_performance_summary');
    const p4 = PHASE4_PERFORMANCE_SUMMARY;
    draft = {
      answer: say(
        `In Phase 4 (revision ${p4.revision}), instanced cabinet details and warehouse contact shadows plus deferred reflection/postprocessing achieved on Intel Arc 140V (5x interleaved runs, 960x600 Balanced): draw calls ${p4.hardwareBalanced.drawCallsBefore} -> ${p4.hardwareBalanced.drawCallsAfter} (${p4.hardwareBalanced.drawCallsDelta}, -6.0%; ${p4.hardwarePerformancePreset.drawCalls} on Performance), GPU geometries ${p4.hardwareBalanced.gpuGeometriesBefore} -> ${p4.hardwareBalanced.gpuGeometriesAfter}, p95 frame time ${p4.hardwareBalanced.frameTimeP95BeforeMs} -> ${p4.hardwareBalanced.frameTimeP95AfterMs} ms, p99 ${p4.hardwareBalanced.frameTimeP99BeforeMs} -> ${p4.hardwareBalanced.frameTimeP99AfterMs} ms, warm interactive startup ${p4.hardwareBalanced.warmInteractiveBeforeMs} -> ${p4.hardwareBalanced.warmInteractiveAfterMs} ms, and compact Performance textures saved ${(p4.hardwarePerformancePreset.transferSavingsBytes / 1024).toFixed(1)} KB transfer and ${p4.hardwarePerformancePreset.vramSavingsMB} MB estimated RGBA8 VRAM. Separately on SwiftShader software WebGL (3x cold), complete factory loading dropped from ${(p4.swiftShaderBalanced.completeBeforeMs / 1000).toFixed(2)} s to ${(p4.swiftShaderBalanced.completeAfterMs / 1000).toFixed(2)} s (-10.3%).`,
        `Faz 4’te (sürüm ${p4.revision}), toplu kabin/depo temas gölgesi çizimi ve ertelenmiş yansıma/son işlem ile Intel Arc 140V donanımında (5x ardışık koşu, 960x600 Balanced): çizim çağrısı ${p4.hardwareBalanced.drawCallsBefore} -> ${p4.hardwareBalanced.drawCallsAfter} (${p4.hardwareBalanced.drawCallsDelta}, -%6,0; Performance profilinde ${p4.hardwarePerformancePreset.drawCalls}), GPU geometrisi ${p4.hardwareBalanced.gpuGeometriesBefore} -> ${p4.hardwareBalanced.gpuGeometriesAfter}, p95 kare süresi ${p4.hardwareBalanced.frameTimeP95BeforeMs} -> ${p4.hardwareBalanced.frameTimeP95AfterMs} ms, p99 ${p4.hardwareBalanced.frameTimeP99BeforeMs} -> ${p4.hardwareBalanced.frameTimeP99AfterMs} ms, sıcak ilk etkileşim ${p4.hardwareBalanced.warmInteractiveBeforeMs} -> ${p4.hardwareBalanced.warmInteractiveAfterMs} ms oldu; Performance kompakt dokuları ${(p4.hardwarePerformancePreset.transferSavingsBytes / 1024).toFixed(1)} KB aktarım ve ${p4.hardwarePerformancePreset.vramSavingsMB} MB tahmini RGBA8 VRAM tasarrufu sağladı. Ayrı SwiftShader yazılımsal WebGL (3x soğuk) testinde tam fabrika yüklemesi ${(p4.swiftShaderBalanced.completeBeforeMs / 1000).toFixed(2)} sn’den ${(p4.swiftShaderBalanced.completeAfterMs / 1000).toFixed(2)} sn’ye (-%10,3) indi.`,
      ),
      relevantAsset: 'Factory Rendering Pipeline',
      dataSource: 'artifacts/platform-phase-4/benchmark-summary.json',
      classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
      citations: retrievedCitations.length ? retrievedCitations : (retriever ? retriever.search('Phase 4 Intel Arc 140V draw calls SwiftShader', { topK: 3, language }) : []),
      limitations: [say(KNOWN_LIMITATIONS[6].en, KNOWN_LIMITATIONS[6].tr)],
    };
  }

  // 4e. "CAD audits / cable chain contacts"
  if (!draft && /(?:cad\s*audit|cable\s*chain|kablo\s*zincir|collision|carpisma|clearance|aciklik)/.test(q)) {
    runTool('get_validation_status');
    draft = {
      answer: say(
        'Phase 4 completed three offline CAD checks on the visualization GLBs (without mutating source CAD): all 76 GLBs (hi/lo/vr) are valid with zero exact duplicates; all 94 inspection legs clear the bus body (>=171 mm R1, >=201 mm R2); and 80/80 simultaneous cross-arm checks pass >=20 mm. Offline static-mesh pair screening reported 16 virtual axis1_carriage vs axis1_chain contacts at a1=0..8000 mm because the offline script does not execute the runtime GPU vertex-shader chain fold.',
        'Faz 4’te kaynak CAD değiştirilmeden görüntüleme GLB’leri üzerinde üç çevrimdışı denetim tamamlandı: 76 GLB’nin tamamı (hi/lo/vr) geçerli ve tam kopya geometri yok; 94 muayene bacağı otobüs gövdesini temiz geçiyor (R1 >=171 mm, R2 >=201 mm); 80/80 çapraz-kol kontrolü >=20 mm geçti. Çevrimdışı statik-ağ taraması, GPU vertex-shader zincir katlamasını çalıştırmadığı için a1=0..8000 mm konumlarında 16 sanal axis1_carriage - axis1_chain teması raporladı.',
      ),
      relevantAsset: 'Bus inspection cell (Gantry R1 & R2)',
      dataSource: 'artifacts/platform-phase-4/cad-visualization-inventory.json & cad-cell-collisions-threshold.txt',
      classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
      citations: retrievedCitations.length ? retrievedCitations : (retriever ? retriever.search('CAD collision cable chain clearance', { topK: 2, language }) : []),
      limitations: [say(KNOWN_LIMITATIONS[7].en, KNOWN_LIMITATIONS[7].tr)],
    };
  }

  // 4f. "Difference between simulation and monitoring station"
  if (!draft && /(?:difference|fark|compare|karsilastir)/.test(q) && /(?:simulation|simulasyon)/.test(q) && /(?:monitoring|izleme)/.test(q)) {
    runTool('get_workcell_details', { cellId: 'monitoring' });
    draft = {
      answer: say(
        'Only the Live monitoring station (UR10e, Kawasaki RS005L, and its OTA AGV) receives joint angles (degrees) and rail positions (metres) from MongoDB Atlas over SSE. The other five cells (Pick & place, Screwdriving, Two-sided inspection, Door assembly, and Bus inspection) run independent local deterministic simulation controllers and never send or receive physical robot commands.',
        'Yalnızca Canlı izleme istasyonundaki UR10e, Kawasaki RS005L ve OTA AGV, MongoDB Atlas’tan SSE üzerinden eklem açıları (derece) ve ray konumları (metre) alır. Diğer beş hücre (Al ve yerleştir, Vidalama, Çift taraflı kontrol, Kapı montajı ve Otobüs kontrolü) bağımsız yerel deterministik simülasyon denetleyicileriyle çalışır ve fiziksel robot komutu göndermez.',
      ),
      relevantAsset: 'Live monitoring vs Simulation workcells',
      dataSource: 'assetRegistry.js & docs/platform-engineering.md',
      classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
      citations: retrievedCitations.length ? retrievedCitations : (retriever ? retriever.search('monitoring station simulation difference MongoDB SSE', { topK: 2, language }) : []),
      limitations: [say(KNOWN_LIMITATIONS[3].en, KNOWN_LIMITATIONS[3].tr)],
    };
  }

  // 4g. "Is this robot receiving fresh data?" / Telemetry freshness & status
  if (!draft && /(?:fresh\s*data|taze\s*veri|canli\s*veri|receiving.*data|veri\s*aliyor\s*mu|telemetry\s*status|telemetri\s*durumu|data\s*quality|veri\s*kalitesi)/.test(q)) {
    const robotKey = namedAssetId === 'kawasaki' || namedAssetId === 'monitoring-agv' ? 'kawasaki' : namedAssetId === 'ur10e' ? 'ur10e' : null;
    if (assetMeta && assetMeta.source === 'simulation') {
      draft = {
        answer: say(
          `${assetName(assetMeta, 'en')} does NOT receive live physical telemetry; it operates strictly under local simulation in the ${ASSET_CELL_BY_ID[assetMeta.cellId].label} cell.`,
          `${assetName(assetMeta, 'tr')} canlı fiziksel telemetri almaz; ${ASSET_CELL_BY_ID[assetMeta.cellId].tr} hücresinde yalnızca yerel simülasyonla çalışır.`,
        ),
        relevantAsset: assetName(assetMeta, language),
        dataSource: 'Local Deterministic Scenario Controller',
        classification: DATA_CLASSIFICATIONS.SIMULATION,
      };
    } else {
      const tel = runTool('get_telemetry_status', robotKey ? { robotId: robotKey } : {});
      const targetRobot = robotKey || 'ur10e';
      const info = tel.data?.robots?.[targetRobot];
      const ageText = info?.ageMs != null ? `${(info.ageMs / 1000).toFixed(1)} s` : say('unknown', 'bilinmiyor');
      const statusLabel = telemetryLabel(info?.status || liveStatus, language);
      const cls = info?.classification || DATA_CLASSIFICATIONS.UNAVAILABLE;
      draft = {
        answer: say(
          `${targetRobot === 'ur10e' ? 'UR10e' : 'Kawasaki RS005L'} telemetry status: ${statusLabel} (transport: ${info?.transport || 'unknown'}, sample age: ${ageText}). Live requires an open SSE stream and a valid source sample younger than 10 seconds; stale retains the last valid pose.`,
          `${targetRobot === 'ur10e' ? 'UR10e' : 'Kawasaki RS005L'} telemetri durumu: ${statusLabel} (iletim: ${info?.transport || 'bilinmiyor'}, örnek yaşı: ${ageText}). Canlı durumu için açık SSE akışı ve 10 saniyeden yeni geçerli kaynak örneği gerekir; eski veride son geçerli poz korunur.`,
        ),
        relevantAsset: targetRobot === 'ur10e' ? 'UR10e' : 'Kawasaki RS005L',
        dataSource: 'MongoDB Atlas via Express SSE',
        dataTimestamp: info?.sourceTimestampIso || null,
        classification: cls,
        citations: retrievedCitations.slice(0, 2),
        limitations: [
          say(KNOWN_LIMITATIONS[0].en, KNOWN_LIMITATIONS[0].tr),
          say(KNOWN_LIMITATIONS[3].en, KNOWN_LIMITATIONS[3].tr),
        ],
      };
    }
  }

  // 4h. "What equipment am I looking at?" / "Explain this workcell"
  if (!draft && /(?:what\s*equipment|which\s*(?:equipment|asset|robot)|looking\s*at|selected\s*asset|hangi\s*ekipman|hangi\s*varlik|ne\s*goruyorum|neye\s*bakiyorum)/.test(q)) {
    if (assetMeta) {
      const details = runTool('get_asset_details', { assetId: assetMeta.id });
      const d = details.data;
      draft = {
        answer: say(
          `You have ${d.name} (${d.type}) selected in the ${d.workcell.label} workcell.${d.role ? ` Role: ${d.role}.` : ''} Data source classification: ${d.classification}.`,
          `${d.workcell.tr} hücresinde ${d.name} (${d.type}) seçili.${d.role ? ` Görev: ${d.role}.` : ''} Veri sınıflandırması: ${d.classification}.`,
        ),
        relevantAsset: d.name,
        dataSource: d.source === 'physical' ? 'MongoDB Atlas via SSE + assetRegistry.js' : 'Local Simulation + assetRegistry.js',
        classification: d.classification,
        citations: retrievedCitations.slice(0, 2),
        proposedAction: { id: 'focus-asset', target: assetMeta.id },
      };
    } else if (cellMeta) {
      const w = runTool('get_workcell_details', { cellId: cellMeta.id }).data;
      draft = {
        answer: say(
          `Current workcell: ${w.label} (${w.assets.length} registered assets: ${w.assets.map((a) => a.label).join(', ')}). Scenario: ${w.scenario?.label || w.label}.`,
          `Geçerli hücre: ${w.tr} (${w.assets.length} kayıtlı varlık: ${w.assets.map((a) => a.label).join(', ')}).`,
        ),
        relevantAsset: tr ? w.tr : w.label,
        dataSource: 'knowledgeGraph.js + assetRegistry.js',
        classification: w.scenario?.classification || DATA_CLASSIFICATIONS.SIMULATION,
        proposedAction: { id: 'focus-cell', target: cellMeta.id },
      };
    } else {
      const list = runTool('list_assets', { limit: 6 }).data;
      draft = {
        answer: say(
          `No single asset is currently selected. The factory contains 6 workcells and ${list.totalRegistered} registered assets. Click any robot or open Asset Explorer to inspect a specific asset.`,
          `Şu anda tek bir varlık seçili değil. Fabrikada 6 hücre ve ${list.totalRegistered} kayıtlı varlık bulunur. Belirli bir varlığı incelemek için sahnede tıklayın veya Varlıklar sekmesini açın.`,
        ),
        dataSource: 'assetRegistry.js',
        classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
        proposedAction: { id: 'open-map', target: null },
      };
    }
  }

  if (!draft && /(?:explain|describe|anlat|acikla)/.test(q) && /(?:this\s*workcell|workcell|cell|bu\s*hucre|hucreyi)/.test(q) && cellMeta) {
    const w = runTool('get_workcell_details', { cellId: cellMeta.id }).data;
    draft = {
      answer: say(
        `${w.label} (${w.id}) contains ${w.assets.length} registered assets: ${w.assets.map((a) => a.label).join(', ')}. Mode: ${w.scenario?.classification || DATA_CLASSIFICATIONS.SIMULATION}.`,
        `${w.tr} (${w.id}) hücresinde ${w.assets.length} kayıtlı varlık bulunur: ${w.assets.map((a) => a.label).join(', ')}. Veri sınıfı: ${w.scenario?.classification || DATA_CLASSIFICATIONS.SIMULATION}.`,
      ),
      relevantAsset: tr ? w.tr : w.label,
      dataSource: 'knowledgeGraph.js + assetRegistry.js',
      classification: w.scenario?.classification || DATA_CLASSIFICATIONS.SIMULATION,
      citations: retrievedCitations.slice(0, 2),
      proposedAction: { id: 'focus-cell', target: cellMeta.id },
    };
  }

  // 4i. Replay / recording statistics & anomaly exploration inquiry
  if (!draft && /(?:replay|recording|tekrar\s*oynatma|kayit|statistic|istatistik|anomaly|anomal|sapma|deviation|gap|bosluk)/.test(q)) {
    const rep = runTool('get_replay_state').data;
    const stats = runTool('get_joint_statistics').data;
    if (stats.sampleCount > 0) {
      const dev = stats.exploratoryDeviations;
      const flagCount = dev?.flaggedSamples?.length ?? 0;
      const dsClass = rep.dataset === 'live-session'
        ? DATA_CLASSIFICATIONS.RECORDED_SESSION
        : rep.dataset === 'imported'
          ? DATA_CLASSIFICATIONS.IMPORTED_RECORDING
          : DATA_CLASSIFICATIONS.SIMULATION;
      draft = {
        answer: say(
          `Loaded dataset (${rep.dataset || 'recording'}) has ${stats.sampleCount} samples and ${stats.gaps} gap interval(s) >=10 s. Exploratory MAD/IQR statistical check: ${dev?.status === 'analyzed' ? `${flagCount} flagged sample(s) (exploratory only — not a mechanical fault diagnosis).` : `insufficient samples (minimum ${dev?.minSamplesRequired ?? 8} required).`}`,
          `Yüklü veri kümesinde (${rep.dataset || 'kayıt'}) ${stats.sampleCount} örnek ve >=10 sn uzunluğunda ${stats.gaps} boşluk aralığı vardır. Keşifsel MAD/IQR istatistiksel incelemesi: ${dev?.status === 'analyzed' ? `${flagCount} işaretli sapma örneği (yalnızca keşifsel istatistiktir; mekanik arıza teşhisi değildir).` : `yetersiz örnek (en az ${dev?.minSamplesRequired ?? 8} örnek gerekir).`}`,
        ),
        relevantAsset: rep.dataset || 'Replay dataset',
        dataSource: 'telemetryIntelligence.js + history/analytics.js',
        dataTimestamp: rep.replayTimestampIso || null,
        classification: dsClass,
        proposedAction: { id: 'open-analytics', target: null },
        limitations: [say(KNOWN_LIMITATIONS[2].en, KNOWN_LIMITATIONS[2].tr)],
      };
    } else if (/(?:statistic|istatistik|anomaly|anomal|sapma|deviation)/.test(q)) {
      draft = {
        answer: say(
          'No recording dataset is currently loaded for statistical analysis. Open Replay to record a live session, import a JSON recording, or load the labeled synthetic demonstration (at least 8 valid samples are required for MAD/IQR exploratory flags).',
          'İstatistiksel analiz için şu anda yüklü bir kayıt veri kümesi yok. Canlı oturum kaydetmek, JSON içe aktarmak veya etiketli sentetik gösterimi yüklemek için Tekrar oynatma panelini açın (MAD/IQR keşifsel işaretleri için en az 8 geçerli örnek gerekir).',
        ),
        dataSource: 'telemetryIntelligence.js',
        classification: DATA_CLASSIFICATIONS.UNAVAILABLE,
        proposedAction: { id: 'open-replay', target: null },
        limitations: [say(KNOWN_LIMITATIONS[2].en, KNOWN_LIMITATIONS[2].tr)],
      };
    }
  }

  // 4j. Natural-language allowlisted visualization action requests
  if (!draft && context?.spatial !== false) {
    const nat = resolveNaturalAction(q, context, tr);
    if (nat) {
      draft = {
        answer: say(nat.en, nat.tr),
        relevantAsset: nat.action.target && ASSET_BY_ID[nat.action.target]
          ? assetName(ASSET_BY_ID[nat.action.target], language)
          : nat.action.target && ASSET_CELL_BY_ID[nat.action.target]
            ? (tr ? ASSET_CELL_BY_ID[nat.action.target].tr : ASSET_CELL_BY_ID[nat.action.target].label)
            : null,
        dataSource: 'Allowlisted Visualization Action Registry',
        classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
        proposedAction: nat.action,
      };
    }
  }

  // 5. Fallback to existing deterministic guide + lexical RAG citations
  if (!draft) {
    const legacy = answerGuide(rawQuestion, { previousTopic, liveStatus, animate, language, context });
    const legacyNotFound = !legacy.items.length && !legacy.action && !legacy.assetId
      && /(?:don.t have that information|bu bilgi bende yok)/i.test(legacy.intro || '');

    if (legacyNotFound && retrievedCitations.length && retrievedCitations[0].score >= 3.0) {
      const top = retrievedCitations[0];
      draft = {
        answer: say(
          `From ${top.sourcePath} (${top.section}): ${top.snippet}`,
          `${top.sourcePath} (${top.section}) belgesinden: ${top.snippet}`,
        ),
        relevantAsset: assetMeta ? assetName(assetMeta, language) : null,
        dataSource: `${top.sourcePath} (rev ${top.revision})`,
        classification: DATA_CLASSIFICATIONS.DOCUMENTATION,
        citations: retrievedCitations,
      };
    } else {
      const parts = [];
      if (legacy.intro) parts.push(legacy.intro);
      if (legacy.items.length) {
        parts.push(...legacy.items.map((item) => `${item.title}: ${legacy.items.length > 1 ? item.summary : item.intro}`));
      }
      if (legacy.extra) parts.push(legacy.extra);
      const proposedAction = legacy.action
        ? legacy.action
        : legacy.assetId
          ? { id: 'focus-asset', target: legacy.assetId }
          : null;
      draft = {
        answer: parts.join('\n\n') || legacy.intro,
        relevantAsset: assetMeta ? assetName(assetMeta, language) : null,
        dataSource: legacyNotFound ? 'MATISSE Deterministic Fallback' : 'MATISSE Guide & Asset Knowledge',
        classification: legacyNotFound ? DATA_CLASSIFICATIONS.UNAVAILABLE : DATA_CLASSIFICATIONS.DOCUMENTATION,
        citations: legacyNotFound ? [] : retrievedCitations.slice(0, 2),
        proposedAction,
        legacyItems: legacy.items,
        legacyIntro: legacy.intro,
        legacyExtra: legacy.extra,
        topicId: legacy.topicId,
      };
    }
  }

  return finish({
    ...draft,
    providerMode: 'offline',
    fallbackUsed: false,
    usage: null,
  });
}

/**
 * Modular, evidence-based Industrial AI Copilot query engine.
 * Always computes deterministic tool evidence first, preserves offline fallback,
 * and optionally calls an authorized server-side provider when explicitly configured.
 */
export async function queryCopilot(
  question,
  {
    language = 'en',
    liveStatus = 'offline',
    animate = true,
    previousTopic = null,
    context = {},
    history = [],
    retriever = null,
    providerStatus = null,
    apiBase = API_BASE,
    fetchImpl = global.fetch,
    signal = undefined,
    allowRemoteProvider = true,
  } = {},
) {
  const started = nowMs();
  const base = answerCopilotSync(question, {
    language,
    liveStatus,
    animate,
    previousTopic,
    context,
    retriever,
  });
  const rawQuestion = String(question || '').trim().slice(0, 600);
  const normalized = normalize(rawQuestion);
  if (isVerificationQuestion(rawQuestion) && !base.policyBlocked) {
    const { answerVerification, verificationTools } = await import('../../vv/copilot.js');
    const { execute } = createToolRegistry({ getRuntimeState: () => ({ language, verification: verificationTools }) });
    return { ...base, classification: DATA_CLASSIFICATIONS.DOCUMENTATION, ...answerVerification(normalized, rawQuestion, language, execute) };
  }
  if (!rawQuestion || base.policyBlocked || !allowRemoteProvider || !providerStatus?.configured || typeof fetchImpl !== 'function') {
    return base;
  }

  let answer = base.answer;
  let proposedAction = base.proposedAction;
  let providerMode = 'offline';
  let fallbackUsed = false;
  let usage = null;

  try {
    const evidenceSummary = [
      `Deterministic answer: ${base.answer}`,
      `Classification: ${base.classification}`,
      base.dataTimestamp ? `Timestamp: ${base.dataTimestamp}` : '',
      base.citations?.length
        ? `Citations: ${base.citations.map((c) => `[${c.sourcePath} :: ${c.section}] ${c.snippet}`).join(' | ')}`
        : '',
    ].filter(Boolean).join('\n');

    const response = await fetchImpl(`${apiBase}/copilot/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: rawQuestion,
        language,
        context: {
          assetId: context?.assetId ?? null,
          cellId: context?.cellId ?? null,
          dataMode: context?.dataMode || context?.history?.mode || liveStatus,
          quality: context?.quality || 'balanced',
          cameraPreset: context?.cameraPreset ?? null,
          engineeringTool: context?.engineeringTool ?? null,
        },
        history: history.slice(-10).map((turn) => ({ role: turn.role, text: turn.text })),
        evidenceSummary,
      }),
      signal,
    });

    if (response.ok) {
      const data = await response.json();
      if (data?.ok && !data.fallback && typeof data.answer === 'string' && data.answer.trim()) {
        answer = data.answer.trim();
        if (data.proposedAction && !proposedAction) {
          const check = validateVisualizationAction(data.proposedAction, {
            inVR: context?.spatial === false,
            replayRange: context?.history?.range || null,
          });
          if (check.ok) {
            proposedAction = {
              ...check.action,
              preview: describeVisualizationAction(check.action, language),
            };
          }
        }
        providerMode = data.provider || providerStatus.provider || 'configured';
        usage = data.usage || null;
      } else {
        fallbackUsed = true;
      }
    } else {
      fallbackUsed = true;
    }
  } catch {
    fallbackUsed = true;
  }

  return {
    ...base,
    answer,
    proposedAction,
    providerMode,
    fallbackUsed,
    usage,
    latencyMs: Number((nowMs() - started).toFixed(2)),
  };
}
