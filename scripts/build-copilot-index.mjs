import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Strictly allowlisted documentation sources authorized for RAG retrieval.
 * The indexer NEVER crawls the repository automatically.
 */
export const AUTHORIZED_SOURCES = Object.freeze([
  {
    docId: 'readme',
    title: 'MATISSE Monitoring Tool README',
    sourcePath: 'README.md',
    language: 'en',
    accessClassification: 'PUBLIC_PROJECT_DOC',
  },
  {
    docId: 'platform-engineering',
    title: 'MATISSE Platform Engineering Report (Phase 1 Foundation)',
    sourcePath: 'docs/platform-engineering.md',
    language: 'bilingual',
    accessClassification: 'APPROVED_ENGINEERING_DOC',
  },
  {
    docId: 'platform-phase-2',
    title: 'Phase 2 — Spatial Engineering, Progressive Loading & Diagnostics',
    sourcePath: 'docs/platform-phase-2.md',
    language: 'bilingual',
    accessClassification: 'APPROVED_ENGINEERING_DOC',
  },
  {
    docId: 'platform-phase-3',
    title: 'Phase 3 — Historical Replay, Recording & Telemetry Analytics',
    sourcePath: 'docs/platform-phase-3.md',
    language: 'bilingual',
    accessClassification: 'APPROVED_ENGINEERING_DOC',
  },
  {
    docId: 'platform-phase-4',
    title: 'Phase 4 — Advanced Graphics, Industrial Realism, GPU & WebXR',
    sourcePath: 'docs/platform-phase-4.md',
    language: 'bilingual',
    accessClassification: 'APPROVED_ENGINEERING_DOC',
  },
  {
    docId: 'traceability-phase-3',
    title: 'Phase 3 Requirement Traceability Matrix',
    sourcePath: 'artifacts/platform-phase-3/traceability-matrix.md',
    language: 'tr',
    accessClassification: 'APPROVED_VALIDATION_DOC',
  },
  {
    docId: 'traceability-phase-4',
    title: 'Phase 4 Requirement Traceability Matrix',
    sourcePath: 'artifacts/platform-phase-4/traceability-matrix.md',
    language: 'tr',
    accessClassification: 'APPROVED_VALIDATION_DOC',
  },
  {
    docId: 'audio-credits',
    title: 'Industrial Soundscape Asset Attribution & Licenses',
    sourcePath: 'client/public/assets/audio/CREDITS.md',
    language: 'en',
    accessClassification: 'PUBLIC_ATTRIBUTION_DOC',
  },
  {
    docId: 'realism-credits',
    title: 'Realism Texture & HDR Environment Sources',
    sourcePath: 'client/public/assets/realism/README.md',
    language: 'en',
    accessClassification: 'PUBLIC_ATTRIBUTION_DOC',
  },
]);

const EXCLUDED_PATTERNS = [
  /(^|\/)\.env(\.|$)/i,
  /(^|\/)raw-cad(\/|$)/i,
  /(^|\/)node_modules(\/|$)/i,
  /(^|\/)\.git(\/|$)/i,
  /(^|\/)\.tmp(\/|$)/i,
  /(^|\/)(secret|credential|private|token|password|apikey)/i,
  /visitor|presence-log|telemetry-export/i,
  /\.(stp|step|iges|igs|glb|gltf|stl|png|jpg|jpeg|webp|ogg|mp3|wav|hdr|wasm|exe|dll|key|pem)$/i,
];

/** Hard exclusion gate enforced before reading or indexing any path. */
export function isExcludedPath(relativePath) {
  const normalized = String(relativePath || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!normalized || normalized.includes('..') || path.isAbsolute(normalized)) return true;
  return EXCLUDED_PATTERNS.some((pattern) => pattern.test(normalized));
}

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function cleanText(raw) {
  return raw
    .replace(/```mermaid[\s\S]*?```/gi, ' ')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-z0-9_-]*/gi, '').trim())
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^>+\s?/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function chunkMarkdown(markdown, maxChunkChars = 900) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let heading = 'Overview';
  let buffer = [];

  const flush = () => {
    const body = cleanText(buffer.join('\n'));
    if (body.length < 25) return;
    if (body.length <= maxChunkChars) {
      sections.push({ section: heading, text: body });
      return;
    }
    const paragraphs = body.split(/\n\n+/);
    let current = '';
    for (const para of paragraphs) {
      if (current && current.length + para.length + 2 > maxChunkChars) {
        sections.push({ section: heading, text: current.trim() });
        current = para;
      } else {
        current = current ? `${current}\n\n${para}` : para;
      }
    }
    if (current.trim().length >= 25) sections.push({ section: heading, text: current.trim() });
  };

  for (const line of lines) {
    const match = line.match(/^(#{1,3})\s+(.+?)\s*$/);
    if (match) {
      flush();
      heading = match[2].replace(/[*_`]/g, '').trim();
      buffer = [];
    } else {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

function detectRevision(rootDir) {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: rootDir, encoding: 'utf8' }).trim();
  } catch {
    return 'local';
  }
}

export function buildAuthorizedIndex({
  rootDir = ROOT,
  sources = AUTHORIZED_SOURCES,
  revision = detectRevision(rootDir),
  indexedAt = new Date().toISOString(),
} = {}) {
  const documents = [];
  const chunks = [];

  for (const source of sources) {
    if (isExcludedPath(source.sourcePath)) {
      throw new Error(`Refused to index excluded path: ${source.sourcePath}`);
    }
    const fullPath = path.resolve(rootDir, source.sourcePath);
    if (!fullPath.startsWith(path.resolve(rootDir) + path.sep)) {
      throw new Error(`Path escapes workspace root: ${source.sourcePath}`);
    }
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    const contentHash = sha256(raw);
    const parts = chunkMarkdown(raw);
    documents.push({
      docId: source.docId,
      title: source.title,
      sourcePath: source.sourcePath,
      revision,
      language: source.language,
      accessClassification: source.accessClassification,
      contentHash,
      indexedAt,
      chunkCount: parts.length,
    });
    parts.forEach((part, index) => {
      chunks.push({
        chunkId: `${source.docId}#${index + 1}`,
        docId: source.docId,
        title: source.title,
        section: part.section,
        sourcePath: source.sourcePath,
        revision,
        language: source.language,
        accessClassification: source.accessClassification,
        contentHash: sha256(`${source.sourcePath}:${part.section}:${part.text}`).slice(0, 16),
        indexedAt,
        text: part.text,
      });
    });
  }

  return {
    schemaVersion: 1,
    policy: 'allowlist-only; excludes credentials, env files, raw-cad, confidential binaries, and private visitor logs',
    revision,
    indexedAt,
    documentCount: documents.length,
    chunkCount: chunks.length,
    documents,
    chunks,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const index = buildAuthorizedIndex();
  const outPath = path.resolve(ROOT, 'client/public/assets/copilot/docs-index.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(index, null, 2) + '\n', 'utf8');
  console.log(`Built authorized copilot docs index: ${index.documentCount} documents, ${index.chunkCount} chunks -> ${path.relative(ROOT, outPath)}`);
}
