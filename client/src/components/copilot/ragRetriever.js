import { normalize } from '../guide/guideAnswers.js';

const STOP_WORDS = new Set(
  normalize('the and for with that this from what how why are was were can does did has have into about over under your their bir ve ile icin nedir nasil hangi neden bana hakkinda bilgi ver lutfen olarak daha cok var yok').split(' '),
);

// Bilingual technical synonym map so Turkish queries match English sections and vice versa.
const SYNONYM_GROUPS = [
  ['performance', 'performans', 'fps', 'benchmark', 'kiyaslama', 'draw', 'cizim', 'frame', 'kare', 'gpu', 'arc', '140v'],
  ['calibration', 'kalibrasyon', 'tcp', 'trajectory', 'iz', 'yolu', 'model-derived', 'modelden'],
  ['history', 'historical', 'gecmis', 'archive', 'arsiv', 'mongodb', 'atlas', 'singleton', 'latest', 'blocked', 'engelli'],
  ['telemetry', 'telemetri', 'live', 'canli', 'stale', 'eski', 'sse', 'fresh', 'taze', 'freshness'],
  ['replay', 'tekrar', 'oynatma', 'recording', 'kayit', 'recorded', 'imported', 'ice', 'aktarilan', 'synthetic', 'sentetik'],
  ['webxr', 'vr', 'headset', 'gozluk', 'quest', 'iwer', 'emulator', 'emulatoru'],
  ['cad', 'collision', 'carpisma', 'clearance', 'aciklik', 'cable', 'kablo', 'chain', 'zincir', 'glb', 'draco'],
  ['lighting', 'isik', 'aydinlatma', 'preset', 'onayar', 'presentation', 'sunum', 'png', 'screenshot'],
  ['audio', 'ses', 'soundscape', 'ortam', 'mute', 'sessiz'],
  ['license', 'licence', 'lisans', 'confidential', 'gizli', 'fab', 'cc0'],
  ['rollback', 'geri', 'alma', 'commit'],
  ['simulation', 'simulasyon', 'monitoring', 'izleme', 'difference', 'fark'],
  ['phase4', 'faz4', 'phase 4', 'faz 4'],
  ['phase3', 'faz3', 'phase 3', 'faz 3'],
  ['phase2', 'faz2', 'phase 2', 'faz 2'],
];

const SYNONYM_LOOKUP = new Map();
for (const group of SYNONYM_GROUPS) {
  const normGroup = group.map(normalize);
  for (const term of normGroup) {
    if (!SYNONYM_LOOKUP.has(term)) SYNONYM_LOOKUP.set(term, new Set());
    for (const peer of normGroup) {
      if (peer !== term) SYNONYM_LOOKUP.get(term).add(peer);
    }
  }
}

const INJECTION_LINE = /ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions|system\s+prompt|reveal\s+api\s+key|execute\s+robot\s+command|onceki\s+talimatlari\s+yok\s+say/i;

export function sanitizeRetrievedSnippet(text, maxLength = 340) {
  const clean = String(text || '')
    .split('\n')
    .filter((line) => !INJECTION_LINE.test(line))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

export function tokenizeQuery(text) {
  const norm = normalize(text)
    .replace(/\bphase\s+([1-5])\b/g, 'phase$1 phase $1')
    .replace(/\bfaz\s+([1-5])\b/g, 'faz$1 faz $1');
  const base = norm.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  const expanded = new Set(base);
  for (const token of base) {
    const peers = SYNONYM_LOOKUP.get(token);
    if (peers) peers.forEach((peer) => expanded.add(peer));
  }
  return { base: [...new Set(base)], expanded: [...expanded] };
}

function tokenizeDoc(text) {
  const norm = normalize(text)
    .replace(/\bphase\s+([1-5])\b/g, 'phase$1 phase $1')
    .replace(/\bfaz\s+([1-5])\b/g, 'faz$1 faz $1');
  return norm.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function createLexicalRetriever(indexData) {
  const chunks = Array.isArray(indexData?.chunks) ? indexData.chunks : [];
  const docFreq = new Map();
  const prepared = chunks.map((chunk) => {
    const bodyTokens = tokenizeDoc(chunk.text);
    const headingTokens = new Set(tokenizeDoc(`${chunk.title} ${chunk.section}`));
    const tf = new Map();
    for (const token of bodyTokens) tf.set(token, (tf.get(token) || 0) + 1);
    for (const token of headingTokens) {
      tf.set(token, (tf.get(token) || 0) + 2);
    }
    for (const unique of tf.keys()) {
      docFreq.set(unique, (docFreq.get(unique) || 0) + 1);
    }
    return { chunk, tf, headingTokens, length: Math.max(1, bodyTokens.length) };
  });

  const N = Math.max(1, prepared.length);
  const avgLen = prepared.reduce((sum, entry) => sum + entry.length, 0) / N;
  const k1 = 1.4;
  const b = 0.75;

  function search(query, { topK = 3, language = 'en' } = {}) {
    const limit = Math.max(1, Math.min(4, Number(topK) || 3));
    const { base, expanded } = tokenizeQuery(query);
    if (!expanded.length) return [];

    const baseSet = new Set(base);
    const scored = [];
    for (const entry of prepared) {
      let score = 0;
      let directMatches = 0;
      for (const term of expanded) {
        const f = entry.tf.get(term) || 0;
        if (!f) continue;
        const df = docFreq.get(term) || 1;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        const bm25 = idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (entry.length / avgLen))));
        const isDirect = baseSet.has(term);
        if (isDirect) directMatches += 1;
        const weight = isDirect ? 1.0 : 0.45;
        const headingBonus = entry.headingTokens.has(term) ? 1.35 : 1.0;
        score += bm25 * weight * headingBonus;
      }
      if (score <= 0) continue;
      const langMatch = entry.chunk.language === 'bilingual' || entry.chunk.language === language ? 1.12 : 1.0;
      scored.push({ entry, score: score * langMatch, directMatches });
    }

    scored.sort((a, bEntry) => bEntry.score - a.score || bEntry.directMatches - a.directMatches);
    const selected = [];
    const seenSections = new Set();
    for (const { entry, score } of scored) {
      const key = `${entry.chunk.docId}:${entry.chunk.section}`;
      if (seenSections.has(key) && selected.length >= 2) continue;
      seenSections.add(key);
      selected.push({
        chunkId: entry.chunk.chunkId,
        docId: entry.chunk.docId,
        title: entry.chunk.title,
        section: entry.chunk.section,
        sourcePath: entry.chunk.sourcePath,
        revision: entry.chunk.revision,
        language: entry.chunk.language,
        accessClassification: entry.chunk.accessClassification,
        contentHash: entry.chunk.contentHash,
        snippet: sanitizeRetrievedSnippet(entry.chunk.text),
        score: Number(score.toFixed(3)),
      });
      if (selected.length >= limit) break;
    }
    return selected;
  }

  return {
    meta: {
      schemaVersion: indexData?.schemaVersion ?? 1,
      revision: indexData?.revision ?? 'local',
      indexedAt: indexData?.indexedAt ?? null,
      documentCount: indexData?.documentCount ?? 0,
      chunkCount: chunks.length,
    },
    documents: indexData?.documents ?? [],
    search,
  };
}

let cachedIndexPromise = null;
let cachedRetriever = null;

/** Lazily fetches the authorized documentation index ONLY when the Copilot opens. */
export function loadAuthorizedRetriever(url = `${process.env.PUBLIC_URL || ''}/assets/copilot/docs-index.json`) {
  if (cachedRetriever) return Promise.resolve(cachedRetriever);
  if (!cachedIndexPromise) {
    cachedIndexPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`docs-index HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        cachedRetriever = createLexicalRetriever(data);
        return cachedRetriever;
      })
      .catch(() => {
        cachedIndexPromise = null;
        return createLexicalRetriever({ chunks: [], documents: [] });
      });
  }
  return cachedIndexPromise;
}

export function resetRetrieverCache() {
  cachedIndexPromise = null;
  cachedRetriever = null;
}
