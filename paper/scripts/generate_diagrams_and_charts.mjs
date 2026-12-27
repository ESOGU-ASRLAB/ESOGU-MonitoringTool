import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve('.');
const OUT_DIR = path.join(ROOT, 'paper', 'figures');
const USER_DATA = path.join(ROOT, '.tmp', 'paper-chrome-render');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.rmSync(USER_DATA, { recursive: true, force: true });
fs.mkdirSync(USER_DATA, { recursive: true });

// ---- Helper: Parse per-second stability CSVs ----
function parseCsv(relPath) {
  const txt = fs.readFileSync(path.join(ROOT, relPath), 'utf8').trim();
  const lines = txt.split(/\r?\n/);
  const headers = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const vals = line.split(',');
    const row = {};
    headers.forEach((h, i) => {
      const v = vals[i];
      row[h] = v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
    });
    return row;
  });
}

const longRef1 = parseCsv('artifacts/platform-phase-6.1/long-hd-first-1920x1080-reference-1.csv');
const longCand1 = parseCsv('artifacts/platform-phase-6.1/long-hd-first-1920x1080-candidate-1.csv');
const balRef1 = parseCsv('artifacts/platform-phase-6.1/balanced-hd-1920x1080-reference-1.csv');
const balCand1 = parseCsv('artifacts/platform-phase-6.1/balanced-hd-1920x1080-candidate-1.csv');

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function polylinePath(rows, xKey, yKey, xMap, yMap, yCap = null) {
  const pts = [];
  for (const r of rows) {
    const xv = r[xKey];
    let yv = r[yKey];
    if (typeof xv !== 'number' || typeof yv !== 'number') continue;
    if (yCap !== null && yv > yCap) yv = yCap;
    pts.push(`${xMap(xv).toFixed(1)},${yMap(yv).toFixed(1)}`);
  }
  return pts.join(' ');
}

const COMMON_STYLE = `
  * { box-sizing: border-box; }
  body { margin: 0; padding: 0; background: #ffffff; font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; color: #1e293b; }
  svg { display: block; }
  .title { font-weight: 700; fill: #0f2942; letter-spacing: 0.4px; }
  .tier-hdr { font-weight: 700; font-size: 12.5px; letter-spacing: 0.6px; }
  .box-title { font-weight: 700; font-size: 12.5px; fill: #0f172a; }
  .box-sub { font-size: 10.8px; fill: #475569; }
  .badge { font-weight: 700; font-size: 10px; }
  .axis-lbl { font-size: 11px; fill: #334155; font-weight: 600; }
  .tick-lbl { font-size: 10px; fill: #475569; }
  .panel-title { font-size: 13px; font-weight: 700; fill: #0f2942; }
  .annot { font-size: 10.5px; font-weight: 600; }
`;

function wrapHtml(svg, width, height) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${COMMON_STYLE}</style></head><body style="width:${width}px;height:${height}px;overflow:hidden">${svg}</body></html>`;
}

// ============================================================================
// FIG 1 (EN & TR): Four-Tier Browser-Based Industrial Digital Twin Architecture
// ============================================================================
function buildFig1Architecture(tr = false) {
  const W = 1040, H = 640;
  const heading = tr
    ? 'MATISSE DÖRT KATMANLI TARAYICI TABANLI ENDÜSTRİYEL DİJİTAL İKİZ MİMARİSİ'
    : 'FOUR-TIER BROWSER-BASED INDUSTRIAL DIGITAL TWIN ARCHITECTURE';

  const tiers = tr ? [
    {
      hdr: 'KATMAN 1 • ÇOK KİPLİ İSTEMCİ, SUNUM VE WEBXR ARAYÜZÜ',
      bg: '#eef5fb', border: '#2b6cb0', hdrColor: '#1a4971',
      boxes: [
        ['Masaüstü / Mobil Web', 'React 18 SPA (/, /docs, /vr, /vv)', '1,75 m Yürüme • Harita • EN/TR'],
        ['İnteraktif WebXR (VR)', 'Meta Quest 3 IWER Emülatörü', 'Işınlanma • Eğitim • VR HUD'],
        ['Sunum ve Ses Modu', '5 Simüle Işık • İzinli PNG', 'Ayrılmış Ortam/Ekipman Sesi'],
        ['Kalite ve Tanılama', '5 Profil + Uyarlanabilir DPR', 'FPS, p95/p99, Çizim, Bellek'],
      ],
    },
    {
      hdr: 'KATMAN 2 • BELİRLENİMCİ YÖNETİŞİM, D&G MERKEZİ VE KANIT TEMELLİ AI ASİSTANI',
      bg: '#f2f8f5', border: '#1b7a58', hdrColor: '#13573f',
      boxes: [
        ['D&G Merkezi (/vv/)', '12 Gereksinim • 19 Vaka • CSV/MD', 'Revizyon + SHA-256 Kanıt İzleme'],
        ['Endüstriyel Bilgi Grafiği', '6 Hücre • 24 Varlık • 84 Düğüm', '225 İlişki • 9 Veri Sınıfı'],
        ['İzin Listeli BM25 RAG', '9 Onaylı Belge • 114 Parça', '.env ve raw-cad Kesin Hariç'],
        ['13 Salt Okunur AI Aracı', 'İzinli 3B Eylem + Güvenlik', 'Çevrimdışı Varsayılan • 7 Rapor'],
      ],
    },
    {
      hdr: 'KATMAN 3 • BİRLEŞİK 3B SAHNE, UZAMSAL MÜHENDİSLİK VE SİMÜLASYON YÜRÜTME',
      bg: '#fef9f0', border: '#b45309', hdrColor: '#7c3506',
      boxes: [
        ['Tek R3F / WebGL2 Tuvali', 'Kademeli <Suspense> Yükleme', '5 Işık • Toplu Çizim • AgX'],
        ['Canlı İzleme İstasyonu', 'UR10e (6+1) + Kawasaki (6+1 AGV)', 'İmperatif Poz Köprüsü (0 Commit)'],
        ['Uzamsal Mühendislik', 'Ölçüm • İzolasyon • X-Ray', 'Tel Kafes • Kesit • Eksenler'],
        ['5 Simülasyon Hücresi', '4 IFARLAB + Otokar Otobüs (R1/R2)', 'GPU Kablo Zinciri Katlama • IK'],
      ],
    },
    {
      hdr: 'KATMAN 4 • SALT OKUNUR TELEMETRİ, YEREL BELLEK ARŞİVİ VE ÇEVRİMDIŞI MODEL HATTI',
      bg: '#f5f3fa', border: '#6b46c1', hdrColor: '#4c2d8f',
      boxes: [
        ['MongoDB Atlas → Express', 'Tekil _id:"latest" • SSE Akışı', 'Radyan→Derece • <10 s Tazelik'],
        ['Bağımsız Geçmiş / Tekrar', 'Sekme Belleği (20k) • JSON/CSV', 'Kaynak Zamanlı Saat • Model TCP'],
        ['Presence WebSocket', '/api/presence Anonim Ziyaretçi', 'Arka Plan Sekmede Durdurma'],
        ['Çevrimdışı CAD/D&G Hattı', 'Draco GLB (hi/lo/vr) • STL', '155 Otomatik Test • Bütçe Kapısı'],
      ],
    },
  ] : [
    {
      hdr: 'TIER 1 • MULTI-MODAL CLIENT, PRESENTATION & WEBXR INTERFACE',
      bg: '#eef5fb', border: '#2b6cb0', hdrColor: '#1a4971',
      boxes: [
        ['Desktop & Mobile Web', 'React 18 SPA (/, /docs, /vr, /vv)', '1.75 m Walk • SVG Map • EN/TR'],
        ['Immersive WebXR (VR)', 'Meta Quest 3 IWER Verified', 'Teleport • Training • VR HUD'],
        ['Presentation & Audio', '5 Lighting Presets • Gated PNG', 'Split Desktop/XR Soundscape'],
        ['Quality & Diagnostics', '5 Profiles + Adaptive DPR', 'FPS, p95/p99, Draws, Resources'],
      ],
    },
    {
      hdr: 'TIER 2 • DETERMINISTIC GOVERNANCE, V&V CENTER & EVIDENCE-GROUNDED AI COPILOT',
      bg: '#f2f8f5', border: '#1b7a58', hdrColor: '#13573f',
      boxes: [
        ['V&V Center (/vv/)', '12 Reqs • 19 Cases • CSV/MD/JSON', 'Git Revision + SHA-256 Digests'],
        ['Industrial Knowledge Graph', '6 Cells • 24 Assets • 84 Nodes', '225 Typed Edges • 9 Data Classes'],
        ['Allowlist-Only BM25 RAG', '9 Approved Docs • 114 Chunks', '.env & raw-cad/ Strictly Excluded'],
        ['13 Read-Only AI Tools', 'Allowlisted 3D Actions & Guards', 'Offline Default • 7 Local Reports'],
      ],
    },
    {
      hdr: 'TIER 3 • UNIFIED 3D SCENE, SPATIAL ENGINEERING & SIMULATION EXECUTION',
      bg: '#fef9f0', border: '#b45309', hdrColor: '#7c3506',
      boxes: [
        ['Single R3F / WebGL2 Canvas', 'Progressive <Suspense> Loading', '5-Light Rig • Instancing • AgX'],
        ['Live Monitoring Station', 'UR10e (6+1) + Kawasaki (6+1 AGV)', 'Imperative Pose Bridge (0 Commits)'],
        ['Spatial Engineering Tools', 'Raycast Measure • Isolate • X-Ray', 'Wireframe • Section • Frames'],
        ['5 Simulated Workcells', '4 IFARLAB + Otokar Bus (R1/R2)', 'GPU Cable-Chain Fold • Bounded IK'],
      ],
    },
    {
      hdr: 'TIER 4 • READ-ONLY TELEMETRY TRANSPORT, LOCAL STORAGE & OFFLINE MODEL PIPELINE',
      bg: '#f5f3fa', border: '#6b46c1', hdrColor: '#4c2d8f',
      boxes: [
        ['MongoDB Atlas → Express', 'Singleton _id:"latest" • SSE', 'Rad→Deg • <10 s Freshness Gate'],
        ['Independent Replay Store', 'In-Tab Recorder (20k) • JSON/CSV', 'Source-Time Clock • Model TCP'],
        ['Presence WebSocket', '/api/presence Visitor Avatars', 'Background-Tab Stream Pause'],
        ['Offline CAD & V&V Suite', 'Draco GLB (hi/lo/vr) • ROS STL', '155 Auto Tests • Perf Budget Gate'],
      ],
    },
  ];

  let parts = [];
  parts.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
  parts.push(`<text x="${W / 2}" y="28" text-anchor="middle" class="title" font-size="14.5">${esc(heading)}</text>`);

  const startY = 46;
  const tierH = 126;
  const gapY = 22;
  const padX = 24;
  const tierW = W - 2 * padX;

  tiers.forEach((t, ti) => {
    const ty = startY + ti * (tierH + gapY);
    parts.push(`<rect x="${padX}" y="${ty}" width="${tierW}" height="${tierH}" rx="10" fill="${t.bg}" stroke="${t.border}" stroke-width="1.6"/>`);
    parts.push(`<text x="${padX + 14}" y="${ty + 20}" class="tier-hdr" fill="${t.hdrColor}">${esc(t.hdr)}</text>`);

    const boxGap = 14;
    const boxW = (tierW - 28 - 3 * boxGap) / 4;
    const boxH = 82;
    const by = ty + 31;
    t.boxes.forEach((b, bi) => {
      const bx = padX + 14 + bi * (boxW + boxGap);
      parts.push(`<rect x="${bx}" y="${by}" width="${boxW}" height="${boxH}" rx="7" fill="#ffffff" stroke="${t.border}" stroke-opacity="0.45" stroke-width="1.2"/>`);
      parts.push(`<text x="${bx + boxW / 2}" y="${by + 24}" text-anchor="middle" class="box-title">${esc(b[0])}</text>`);
      parts.push(`<text x="${bx + boxW / 2}" y="${by + 46}" text-anchor="middle" class="box-sub">${esc(b[1])}</text>`);
      parts.push(`<text x="${bx + boxW / 2}" y="${by + 65}" text-anchor="middle" class="box-sub">${esc(b[2])}</text>`);
    });

    if (ti < tiers.length - 1) {
      const ay1 = ty + tierH;
      const ay2 = ty + tierH + gapY;
      for (const frac of [0.22, 0.5, 0.78]) {
        const ax = padX + tierW * frac;
        parts.push(`<line x1="${ax}" y1="${ay1 + 2}" x2="${ax}" y2="${ay2 - 3}" stroke="#475569" stroke-width="1.5" marker-end="url(#arr)" marker-start="url(#arr-up)"/>`);
      }
    }
  });

  const defs = `<defs>
    <marker id="arr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
    </marker>
    <marker id="arr-up" viewBox="0 0 10 10" refX="3" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 10 1 L 0 5 L 10 9 z" fill="#475569"/>
    </marker>
  </defs>`;
  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${parts.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// FIG 2 (EN): Dual-Path Telemetry, Imperative Bridge & Independent Replay
// ============================================================================
function buildFig2TelemetryReplayEn() {
  const W = 1040, H = 430;
  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  p.push(`<text x="${W / 2}" y="26" text-anchor="middle" class="title" font-size="14">DUAL-PATH TELEMETRY INGESTION, IMPERATIVE SCENE BRIDGE &amp; SOURCE-TIME REPLAY</text>`);

  const defs = `<defs>
    <marker id="aB" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#1e6091"/></marker>
    <marker id="aG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#1b7a58"/></marker>
    <marker id="aO" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#b45309"/></marker>
    <marker id="aR" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#9f1239"/></marker>
  </defs>`;

  function box(x, y, w, h, fill, stroke, t1, t2, t3 = '') {
    p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 22 : 26)}" text-anchor="middle" class="box-title">${esc(t1)}</text>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 41 : 46)}" text-anchor="middle" class="box-sub">${esc(t2)}</text>`);
    if (t3) p.push(`<text x="${x + w / 2}" y="${y + 58}" text-anchor="middle" class="box-sub">${esc(t3)}</text>`);
  }

  // Path A container (Live Physical Shadow)
  p.push(`<rect x="20" y="42" width="760" height="118" rx="10" fill="#eef6fc" stroke="#2b6cb0" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="61" class="tier-hdr" fill="#1a4971">PATH A: READ-ONLY PHYSICAL DIGITAL SHADOW (LIVE TELEMETRY — NEVER OVERWRITTEN BY REPLAY)</text>`);
  box(34, 72, 165, 74, '#fff', '#2b6cb0', 'MongoDB Atlas', 'joint_states (_id:"latest")', 'Read-only · No archive');
  box(224, 72, 175, 74, '#fff', '#2b6cb0', 'Express SSE Poll', 'min 250 ms · Rad → Deg', '7 finite axes + UTC ts');
  box(424, 72, 170, 74, '#fff', '#2b6cb0', 'Client Validator', 'Fresh <10 s · Skew ≤5 s', 'Dedup & Out-of-order');
  box(616, 72, 150, 74, '#fff', '#2b6cb0', 'Live Pose Store', 'Imperative Ref Store', '0 Canvas React Commits');
  p.push(`<line x1="199" y1="109" x2="222" y2="109" stroke="#1e6091" stroke-width="1.8" marker-end="url(#aB)"/>`);
  p.push(`<line x1="399" y1="109" x2="422" y2="109" stroke="#1e6091" stroke-width="1.8" marker-end="url(#aB)"/>`);
  p.push(`<line x1="594" y1="109" x2="614" y2="109" stroke="#1e6091" stroke-width="1.8" marker-end="url(#aB)"/>`);

  // Path B container (Independent Replay & Analytics)
  p.push(`<rect x="20" y="176" width="760" height="132" rx="10" fill="#f1f9f5" stroke="#1b7a58" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="195" class="tier-hdr" fill="#13573f">PATH B: INDEPENDENT SOURCE-TIME HISTORICAL REPLAY &amp; TELEMETRY ANALYTICS (OPT-IN LOCAL)</text>`);
  box(34, 206, 175, 86, '#fff', '#1b7a58', 'Opt-in Sources', 'Session Recorder (≤20k)', 'JSON (≤16 MiB) / Synthetic');
  box(232, 206, 165, 86, '#fff', '#1b7a58', 'History Adapter', 'Schema v1 Provenance', 'Query (start, end, stride)');
  box(420, 206, 168, 86, '#fff', '#1b7a58', 'Source-Time Clock', '0.25×–4× · Gap ≥10 s', 'Shared UTC Cursor');
  box(610, 206, 156, 86, '#fff', '#1b7a58', 'Analytics & TCP', 'J1–J6, Rail, Quality', 'Model FK TCP (≤400 pts)');
  p.push(`<line x1="209" y1="249" x2="230" y2="249" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#aG)"/>`);
  p.push(`<line x1="397" y1="249" x2="418" y2="249" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#aG)"/>`);
  p.push(`<line x1="588" y1="249" x2="608" y2="249" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#aG)"/>`);
  // Feed from Client Validator down to Opt-in Recorder
  p.push(`<path d="M 509 146 L 509 166 L 121 166 L 121 204" fill="none" stroke="#1b7a58" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#aG)"/>`);
  p.push(`<rect x="174" y="156" width="286" height="16" rx="4" fill="#ffffff" stroke="#1b7a58" stroke-opacity="0.35"/>`);
  p.push(`<text x="317" y="168" text-anchor="middle" class="annot" fill="#13573f">Accepted SSE samples (when user starts recording)</text>`);

  // Path C container (Simulation & Manual Preview)
  p.push(`<rect x="20" y="324" width="760" height="88" rx="10" fill="#fef9f0" stroke="#b45309" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="343" class="tier-hdr" fill="#7c3506">PATH C: LOCAL SIMULATION CONTROLLERS &amp; MANUAL PREVIEW (ISOLATED FROM PHYSICAL STORE)</text>`);
  box(34, 351, 225, 50, '#fff', '#b45309', 'Manual Joint/Rail Sliders', 'Browser-only preview · Restores live on exit');
  box(282, 351, 230, 50, '#fff', '#b45309', '4 IFARLAB Demo Workcells', 'Pick/Place, Screwdriving, Inspect, Door');
  box(534, 351, 232, 50, '#fff', '#b45309', 'Bus Inspection Gantries', 'R1 Underbody & R2 Roof (5-axis trapezoid)');

  // Right-side Unified Scene Pose Selector & WebGL Canvas
  p.push(`<rect x="806" y="42" width="214" height="370" rx="10" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/>`);
  p.push(`<text x="913" y="64" text-anchor="middle" class="tier-hdr" fill="#0f2942">UNIFIED 3D CANVAS</text>`);
  box(822, 78, 182, 84, '#eef6fc', '#1e6091', 'Monitoring Pose Bridge', 'Selects Live OR Replay OR', 'Manual Preview (Strict Tag)');
  box(822, 182, 182, 92, '#ffffff', '#334155', 'Single WebGL2 Scene', 'UR10e + Kawasaki + AGV', 'Model TCP Path Overlay');
  box(822, 294, 182, 102, '#fdf2f4', '#9f1239', 'Invariant Safety Boundary', 'Read-Only Viewer Only', 'No Physical Robot Writes');

  // Arrows into right box
  p.push(`<line x1="766" y1="109" x2="820" y2="109" stroke="#1e6091" stroke-width="2" marker-end="url(#aB)"/>`);
  p.push(`<path d="M 766 249 L 792 249 L 792 135 L 820 135" fill="none" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#aG)"/>`);
  p.push(`<path d="M 766 266 L 800 266 L 800 232 L 820 232" fill="none" stroke="#1b7a58" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#aG)"/>`);
  p.push(`<path d="M 766 376 L 796 376 L 796 248 L 820 248" fill="none" stroke="#b45309" stroke-width="1.8" marker-end="url(#aO)"/>`);
  p.push(`<line x1="913" y1="162" x2="913" y2="180" stroke="#1e6091" stroke-width="1.8" marker-end="url(#aB)"/>`);
  p.push(`<line x1="913" y1="274" x2="913" y2="292" stroke="#9f1239" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#aR)"/>`);

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// FIG 3 (EN): Evidence-Grounded Industrial AI Copilot Architecture
// ============================================================================
function buildFig3CopilotEn() {
  const W = 1040, H = 430;
  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  p.push(`<text x="${W / 2}" y="26" text-anchor="middle" class="title" font-size="14">EVIDENCE-GROUNDED INDUSTRIAL AI COPILOT, KNOWLEDGE GRAPH &amp; SECURITY ARCHITECTURE</text>`);

  const defs = `<defs>
    <marker id="aS" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#334155"/></marker>
    <marker id="aG2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#1b7a58"/></marker>
    <marker id="aR2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#9f1239"/></marker>
  </defs>`;

  function box(x, y, w, h, fill, stroke, t1, t2, t3 = '') {
    p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 21 : 25)}" text-anchor="middle" class="box-title">${esc(t1)}</text>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 40 : 45)}" text-anchor="middle" class="box-sub">${esc(t2)}</text>`);
    if (t3) p.push(`<text x="${x + w / 2}" y="${y + 57}" text-anchor="middle" class="box-sub">${esc(t3)}</text>`);
  }

  // Left: User & Lazy UI
  box(22, 62, 175, 92, '#eef5fb', '#2b6cb0', 'Bilingual User (EN/TR)', 'CopilotPanel.js (React.lazy)', 'Ask · Explore · Reports');
  box(22, 186, 175, 96, '#fdf2f4', '#9f1239', 'Input Security Guards', 'Prompt-Injection Filter', 'Confidential & Metric Guard');
  box(22, 312, 175, 96, '#f1f9f5', '#1b7a58', 'Local Report Engine', '7 Deterministic Categories', 'Markdown & JSON Export');

  // Middle: Deterministic Evidence Core
  p.push(`<rect x="224" y="46" width="530" height="362" rx="10" fill="#f8fafc" stroke="#1e6091" stroke-width="1.6"/>`);
  p.push(`<text x="489" y="68" text-anchor="middle" class="tier-hdr" fill="#0f2942">OFFLINE DETERMINISTIC EVIDENCE CORE (DEFAULT · 0 STARTUP FETCH)</text>`);

  box(242, 82, 238, 76, '#ffffff', '#1e6091', 'copilotEngine.js', 'Intent + Tool Dispatch + Policy Gate', '0.26 ms median (26/26 eval PASS)');
  box(500, 82, 236, 76, '#eef5fb', '#1e6091', 'toolRegistry.js (13 Tools)', 'Schema-Validated Read-Only Calls', 'Assets · Telemetry · Replay · V&V');

  box(242, 178, 154, 102, '#f2f8f5', '#1b7a58', 'Knowledge Graph', '84 Nodes · 225 Edges', '6 Cells · 24 Assets');
  box(412, 178, 158, 102, '#fef9f0', '#b45309', 'Allowlist BM25 RAG', '9 Docs · 114 Chunks', 'SHA-256 · Sanitized');
  box(586, 178, 150, 102, '#f5f3fa', '#6b46c1', 'Telemetry Intel.', 'Freshness & Gaps', 'MAD/IQR (N ≥ 8)');

  box(242, 300, 238, 92, '#ffffff', '#1b7a58', 'Evidence Card Synthesizer', '9 Explicit Data Classifications', 'Citations + Known Limitations');
  box(500, 300, 236, 92, '#fdf2f4', '#9f1239', 'Strict Exclusion Policy', 'Blocks .env, raw-cad/, *.stp', 'Zero Fabricated OEE/RUL/Health');

  // Right: Actions & Optional Server LLM
  box(782, 62, 236, 102, '#f1f9f5', '#1b7a58', 'Allowlisted 3D Actions', 'validateVisualizationAction()', 'Focus · Map · Replay · Blocked in XR');
  box(782, 190, 236, 102, '#eef5fb', '#2b6cb0', 'Express /api/copilot/*', 'Rate Limit · 32 KB Cap · SSRF Guard', 'Server-Only Env Keys (No Client Keys)');
  box(782, 314, 236, 94, '#fef9f0', '#b45309', 'Optional LLM Adapter', 'Ollama / OpenAI-Compatible / NIM', 'Status: PENDING (Mocked Verified)');

  // Connectors
  p.push(`<line x1="109" y1="154" x2="109" y2="184" stroke="#9f1239" stroke-width="1.6" marker-end="url(#aR2)"/>`);
  p.push(`<line x1="197" y1="224" x2="240" y2="128" stroke="#334155" stroke-width="1.6" marker-end="url(#aS)"/>`);
  p.push(`<line x1="480" y1="120" x2="498" y2="120" stroke="#334155" stroke-width="1.6" marker-end="url(#aS)"/>`);
  p.push(`<line x1="560" y1="158" x2="319" y2="176" stroke="#334155" stroke-width="1.4" marker-end="url(#aS)"/>`);
  p.push(`<line x1="600" y1="158" x2="491" y2="176" stroke="#334155" stroke-width="1.4" marker-end="url(#aS)"/>`);
  p.push(`<line x1="650" y1="158" x2="661" y2="176" stroke="#334155" stroke-width="1.4" marker-end="url(#aS)"/>`);
  p.push(`<line x1="361" y1="280" x2="361" y2="298" stroke="#1b7a58" stroke-width="1.6" marker-end="url(#aG2)"/>`);
  p.push(`<line x1="242" y1="352" x2="199" y2="352" stroke="#1b7a58" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#aG2)"/>`);
  p.push(`<line x1="736" y1="114" x2="780" y2="114" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#aG2)"/>`);
  p.push(`<line x1="736" y1="240" x2="780" y2="240" stroke="#334155" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#aS)"/>`);
  p.push(`<line x1="900" y1="292" x2="900" y2="312" stroke="#b45309" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#aS)"/>`);

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// FIG 4 (EN & TR): Revision-Scoped V&V & Performance Budget Pipeline
// ============================================================================
function buildFig4VVPipeline(tr = false) {
  const W = 1040, H = 410;
  const title = tr
    ? 'REVİZYONA BAĞLI DOĞRULAMA, GEÇERLEME (D&G) VE PERFORMANS BÜTÇE KAPISI HATTI'
    : 'REVISION-SCOPED VERIFICATION, VALIDATION & PERFORMANCE BUDGET GOVERNANCE PIPELINE';

  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  p.push(`<text x="${W / 2}" y="26" text-anchor="middle" class="title" font-size="13.8">${esc(title)}</text>`);
  const defs = `<defs>
    <marker id="aN" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#1e6091"/></marker>
    <marker id="aGr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#1b7a58"/></marker>
    <marker id="aAm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#b45309"/></marker>
  </defs>`;

  function box(x, y, w, h, fill, stroke, t1, t2, t3 = '') {
    p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 21 : 24)}" text-anchor="middle" class="box-title">${esc(t1)}</text>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 39 : 44)}" text-anchor="middle" class="box-sub">${esc(t2)}</text>`);
    if (t3) p.push(`<text x="${x + w / 2}" y="${y + 56}" text-anchor="middle" class="box-sub">${esc(t3)}</text>`);
  }

  // Top lane: Verification Evidence Generators
  p.push(`<rect x="20" y="44" width="1000" height="128" rx="10" fill="#eef6fc" stroke="#2b6cb0" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="64" class="tier-hdr" fill="#1a4971">${tr ? 'DOĞRULAMA KANIT ÜRETİCİLERİ (YAZILIM · MODEL · TARAYICI · DONANIM GPU · XR EMÜLATÖRÜ)' : 'VERIFICATION EVIDENCE GENERATORS (SOFTWARE · MODEL · BROWSER · HARDWARE GPU · XR EMULATOR)'}</text>`);
  const topBoxes = tr ? [
    ['Otomatik Testler', '155 / 155 GEÇTİ', '99 Jest · 8 API · 48 Betik'],
    ['Sentetik Telemetri', '14 / 14 Hata Vakası', 'Sabit Saat · Boşluk/İçe Aktar'],
    ['Model & CAD Denetimi', 'TCP ≤5,44e-13 mm', '76 GLB · Kablo GLSL (0,008 mm)'],
    ['Tarayıcı & WebXR', 'Masaüstü · Mobil · IWER', 'D&G + 3 Tur Stres (0 Hata)'],
    ['Karşı-Dengeli GPU', '600 s A↔B (3 Çift)', '51,24 FPS · Bütçe GEÇTİ'],
  ] : [
    ['Automated Suites', '155 / 155 PASSED', '99 Jest · 8 API · 48 Scripts'],
    ['Synthetic Telemetry', '14 / 14 Fault Cases', 'Fixed Clock · Gap/Import'],
    ['Model & CAD Audits', 'TCP ≤5.44e-13 mm', '76 GLBs · Chain GLSL (0.008 mm)'],
    ['Browser & WebXR', 'Desktop · Mobile · IWER', 'V&V + 3-Round Stress (0 Err)'],
    ['Counterbalanced GPU', '600 s A↔B (3 Pairs)', '51.24 FPS · Budget PASSED'],
  ];
  topBoxes.forEach((b, i) => {
    box(34 + i * 196, 76, 184, 82, '#ffffff', '#2b6cb0', b[0], b[1], b[2]);
  });

  // Middle lane: Revision-Scoped Manifest & Integrity Gate
  p.push(`<rect x="20" y="192" width="1000" height="86" rx="10" fill="#f2f8f5" stroke="#1b7a58" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="212" class="tier-hdr" fill="#13573f">${tr ? 'REVİZYON BAĞLI YAYIN VE BÜTÜNLÜK KAPISI (publish.mjs --verify)' : 'REVISION-SCOPED PUBLICATION & INTEGRITY GATE (publish.mjs --verify)'}</text>`);
  const midBoxes = tr ? [
    ['catalog.json', '12 Gereksinim · 19 Vaka'],
    ['approved.json', 'Git Revizyonu + SHA-256'],
    ['performance-budget.json', 'FPS −10% · p95 +15% · Çizim'],
    ['D&G Merkezi (/vv/)', 'İzlenebilirlik · CSV/MD/JSON'],
  ] : [
    ['catalog.json', '12 Requirements · 19 Cases'],
    ['approved.json', 'Git Commit + SHA-256 Digests'],
    ['performance-budget.json', 'FPS −10% · p95 +15% · Draws'],
    ['V&V Center (/vv/)', 'Traceability · CSV/MD/JSON'],
  ];
  midBoxes.forEach((b, i) => {
    box(34 + i * 246, 220, 228, 48, '#ffffff', '#1b7a58', b[0], b[1]);
    if (i < 3) p.push(`<line x1="${262 + i * 246}" y1="244" x2="${278 + i * 246}" y2="244" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#aGr)"/>`);
  });

  // Arrows top -> mid
  for (const x of [126, 322, 518, 714, 910]) {
    p.push(`<line x1="${x}" y1="158" x2="${x}" y2="190" stroke="#1e6091" stroke-width="1.6" marker-end="url(#aN)"/>`);
  }

  // Bottom lane: Honest Validation & Release Boundary
  p.push(`<rect x="20" y="298" width="1000" height="96" rx="10" fill="#fef9f0" stroke="#b45309" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="318" class="tier-hdr" fill="#7c3506">${tr ? 'AÇIK GEÇERLEME VE SÜRÜM KABUL SINIRI (KANIT SINIFI AYRIMI — ABARTISIZ RAPORLAMA)' : 'EXPLICIT VALIDATION & RELEASE BOUNDARY (STRICT EVIDENCE-CLASS SEPARATION)'}</text>`);
  const botBoxes = tr ? [
    ['Doğrulama Kapsamı', '12/12 Eşlendi · 10/12 Geçti', 'Faz 6.1 GPU Kapısı GEÇTİ'],
    ['Kablo Zinciri (INCONCLUSIVE)', '22/22 Katlı Ağ Kesişimi', 'Yetkili Kaynak CAD Bekliyor'],
    ['Engelli Fiziksel Geçerleme', 'Fiziksel Robot · TCP · VR', 'Atlas Arşiv · Canlı LLM'],
    ['Sürüm Durumu: BEKLEMEDE', 'El ile Kullanıcı Kabulü Açık', 'React #185 Yeniden Üretilemedi'],
  ] : [
    ['Verification Coverage', '12/12 Mapped · 10/12 Passed', 'Phase 6.1 GPU Gate PASSED'],
    ['Cable Chain (INCONCLUSIVE)', '22/22 Folded-Mesh Contacts', 'Awaiting Authorized Source CAD'],
    ['Blocked Physical Validation', 'Physical Robot · TCP · Quest', 'Atlas Archive · Live LLM'],
    ['Release Status: PENDING', 'Manual User Acceptance Open', 'React #185 Open / Unreproduced'],
  ];
  botBoxes.forEach((b, i) => {
    const stroke = i === 0 ? '#1b7a58' : '#b45309';
    box(34 + i * 246, 326, 228, 58, '#ffffff', stroke, b[0], b[1], b[2]);
  });
  for (const x of [148, 394, 640, 886]) {
    p.push(`<line x1="${x}" y1="278" x2="${x}" y2="296" stroke="#b45309" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#aAm)"/>`);
  }

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// TR FIG 2: Dual-Path Telemetry, Replay & Copilot (Turkish concise)
// ============================================================================
function buildTrFig2TelemetryCopilot() {
  const W = 1040, H = 410;
  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  p.push(`<text x="${W / 2}" y="26" text-anchor="middle" class="title" font-size="13.8">ÇİFT YOLLU TELEMETRİ, KAYNAK ZAMANLI TEKRAR OYNATMA VE KANIT TEMELLİ AI ASİSTANI</text>`);
  const defs = `<defs>
    <marker id="a1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#1e6091"/></marker>
    <marker id="a2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#1b7a58"/></marker>
    <marker id="a3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 1 L10 5 L0 9 z" fill="#6b46c1"/></marker>
  </defs>`;
  function box(x, y, w, h, fill, stroke, t1, t2, t3 = '') {
    p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 20 : 24)}" text-anchor="middle" class="box-title">${esc(t1)}</text>`);
    p.push(`<text x="${x + w / 2}" y="${y + (t3 ? 38 : 44)}" text-anchor="middle" class="box-sub">${esc(t2)}</text>`);
    if (t3) p.push(`<text x="${x + w / 2}" y="${y + 54}" text-anchor="middle" class="box-sub">${esc(t3)}</text>`);
  }

  // Row 1: Live Telemetry Shadow
  p.push(`<rect x="20" y="42" width="760" height="106" rx="10" fill="#eef6fc" stroke="#2b6cb0" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="61" class="tier-hdr" fill="#1a4971">YOL A: SALT OKUNUR FİZİKSEL DİJİTAL GÖLGE (CANLI TELEMETRİ)</text>`);
  box(34, 70, 165, 68, '#fff', '#2b6cb0', 'MongoDB Atlas', 'Tekil _id:"latest"', 'Salt okunur sorgu');
  box(224, 70, 175, 68, '#fff', '#2b6cb0', 'Express SSE Sunucusu', 'Radyan→Derece • ≥250 ms', '7 sonlu eksen + UTC');
  box(424, 70, 170, 68, '#fff', '#2b6cb0', 'İstemci Doğrulayıcı', 'Taze <10 s • Saat ≤5 s', 'Yinelenen/Sıra Dışı Ret');
  box(616, 70, 150, 68, '#fff', '#2b6cb0', 'İmperatif Poz Deposu', '0 Canvas React Commit', 'Kesintide Poz Koruma');
  p.push(`<line x1="199" y1="104" x2="222" y2="104" stroke="#1e6091" stroke-width="1.8" marker-end="url(#a1)"/>`);
  p.push(`<line x1="399" y1="104" x2="422" y2="104" stroke="#1e6091" stroke-width="1.8" marker-end="url(#a1)"/>`);
  p.push(`<line x1="594" y1="104" x2="614" y2="104" stroke="#1e6091" stroke-width="1.8" marker-end="url(#a1)"/>`);

  // Row 2: Independent Replay
  p.push(`<rect x="20" y="162" width="760" height="108" rx="10" fill="#f1f9f5" stroke="#1b7a58" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="181" class="tier-hdr" fill="#13573f">YOL B: BAĞIMSIZ KAYNAK ZAMANLI TEKRAR OYNATMA VE ANALİTİK</text>`);
  box(34, 190, 172, 70, '#fff', '#1b7a58', 'İsteğe Bağlı Kayıt', 'Sekme Belleği (≤20.000)', 'JSON (≤16 MiB) / Sentetik');
  box(228, 190, 168, 70, '#fff', '#1b7a58', 'Geçmiş Adaptörü', 'Şema v1 Veri Kökeni', 'Sayfalama & İptal');
  box(418, 190, 168, 70, '#fff', '#1b7a58', 'Kaynak Zamanlı Saat', '0,25×–4× • Boşluk ≥10 s', 'Ortak UTC İmleci');
  box(608, 190, 158, 70, '#fff', '#1b7a58', 'Eklem & Model TCP', 'J1–J6 + Ray + Kalite', 'İleri Kinematik (≤400 pt)');
  p.push(`<line x1="206" y1="225" x2="226" y2="225" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#a2)"/>`);
  p.push(`<line x1="396" y1="225" x2="416" y2="225" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#a2)"/>`);
  p.push(`<line x1="586" y1="225" x2="606" y2="225" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#a2)"/>`);

  // Row 3: Industrial AI Copilot
  p.push(`<rect x="20" y="284" width="760" height="108" rx="10" fill="#f5f3fa" stroke="#6b46c1" stroke-width="1.4"/>`);
  p.push(`<text x="34" y="303" class="tier-hdr" fill="#4c2d8f">YOL C: ÇEVRİMDIŞI BELİRLENİMCİ ENDÜSTRİYEL AI ASİSTANI (EN/TR)</text>`);
  box(34, 312, 172, 70, '#fff', '#6b46c1', 'Güvenlik Süzgeci', 'Prompt-Injection Reddi', 'Gizli CAD/.env Engel');
  box(228, 312, 168, 70, '#fff', '#6b46c1', 'Bilgi Grafiği + RAG', '84 Düğüm • 225 Kenar', '9 Belge • 114 BM25 Parça');
  box(418, 312, 168, 70, '#fff', '#6b46c1', '13 Salt Okunur Araç', 'MAD/IQR (N≥8) Sapma', '0 Uydurma OEE/RUL');
  box(608, 312, 158, 70, '#fff', '#6b46c1', 'Kanıt Kartı & Rapor', '9 Veri Sınıfı + Kaynak', '7 Yerel MD/JSON Rapor');
  p.push(`<line x1="206" y1="347" x2="226" y2="347" stroke="#6b46c1" stroke-width="1.8" marker-end="url(#a3)"/>`);
  p.push(`<line x1="396" y1="347" x2="416" y2="347" stroke="#6b46c1" stroke-width="1.8" marker-end="url(#a3)"/>`);
  p.push(`<line x1="586" y1="347" x2="606" y2="347" stroke="#6b46c1" stroke-width="1.8" marker-end="url(#a3)"/>`);

  // Right side: Unified Canvas & Safety Boundary
  p.push(`<rect x="806" y="42" width="214" height="350" rx="10" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/>`);
  p.push(`<text x="913" y="64" text-anchor="middle" class="tier-hdr" fill="#0f2942">BİRLEŞİK 3B SAHNE</text>`);
  box(822, 78, 182, 78, '#eef6fc', '#1e6091', 'Sahne Poz Köprüsü', 'Canlı / Tekrar / Önizleme', 'Katı Kaynak Etiketi');
  box(822, 174, 182, 86, '#ffffff', '#334155', 'İzin Listeli 3B Eylem', 'Odak • Harita • İzolasyon', 'WebXR Oturumunda Engelli');
  box(822, 278, 182, 98, '#fdf2f4', '#9f1239', 'Değişmez Güvenlik Sınırı', 'Yalnızca Salt Okunur', 'Fiziksel Robot Yazımı Yok');

  p.push(`<line x1="766" y1="104" x2="820" y2="104" stroke="#1e6091" stroke-width="2" marker-end="url(#a1)"/>`);
  p.push(`<path d="M 766 225 L 792 225 L 792 128 L 820 128" fill="none" stroke="#1b7a58" stroke-width="1.8" marker-end="url(#a2)"/>`);
  p.push(`<path d="M 766 347 L 796 347 L 796 218 L 820 218" fill="none" stroke="#6b46c1" stroke-width="1.8" marker-end="url(#a3)"/>`);

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// FIG 5 (EN): Controlled Single-Change GPU Isolation & Stage 1->2 Recovery
// ============================================================================
function buildFig5GpuRecoveryEn() {
  const W = 1040, H = 430;
  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];

  // Panel (a): FPS recovery bars (left)
  p.push(`<text x="265" y="24" text-anchor="middle" class="panel-title">(a) Stage 1 → Stage 2 Desktop Recovery (1920×1080, Intel Arc 140V)</text>`);
  const ax0 = 62, ay0 = 46, aw = 430, ah = 278;
  p.push(`<rect x="${ax0}" y="${ay0}" width="${aw}" height="${ah}" fill="#fafcff" stroke="#cbd5e1" stroke-width="1"/>`);
  const maxFps = 74;
  const yFps = (v) => ay0 + ah - (v / maxFps) * ah;
  for (const t of [0, 15, 30, 45, 60]) {
    const yy = yFps(t);
    p.push(`<line x1="${ax0}" y1="${yy}" x2="${ax0 + aw}" y2="${yy}" stroke="${t === 60 ? '#94a3b8' : '#e2e8f0'}" stroke-dasharray="${t === 60 ? '4,3' : ''}"/>`);
    p.push(`<text x="${ax0 - 8}" y="${yy + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  p.push(`<text x="18" y="${ay0 + ah / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 18 ${ay0 + ah / 2})">Render-Loop FPS</text>`);
  p.push(`<text x="${ax0 + 8}" y="${yFps(60) - 5}" text-anchor="start" class="tick-lbl" fill="#64748b">60 Hz display cadence</text>`);

  const bars = [
    { lbl: ['Baseline', 'Balanced', '(3b504ee)'], avg: 4.93, med: 8.73, p95: '704 ms', col: '#b91c1c' },
    { lbl: ['Stage 1', 'Balanced', '(a48ddea)'], avg: 16.53, med: 21.05, p95: '190 ms', col: '#d97706' },
    { lbl: ['Stage 2', 'Balanced', '(1:1 1080p)'], avg: 55.96, med: 59.52, p95: '24.6 ms', col: '#1e6091' },
    { lbl: ['Stage 2', 'Perf.', '(0.7 DPR)'], avg: 56.12, med: 59.88, p95: '25.1 ms', col: '#1b7a58' },
    { lbl: ['Eng. View', 'X-Ray+Sec', '0.9→55.6'], avg: 55.62, med: 59.88, p95: '27.0 ms', col: '#6b46c1' },
  ];
  const slotW = aw / bars.length;
  bars.forEach((b, i) => {
    const cx = ax0 + i * slotW + slotW / 2;
    const bw = 24;
    // Avg bar
    const yA = yFps(b.avg);
    p.push(`<rect x="${cx - bw - 2}" y="${yA}" width="${bw}" height="${ay0 + ah - yA}" rx="3" fill="${b.col}"/>`);
    p.push(`<text x="${cx - bw / 2 - 2}" y="${yA - 5}" text-anchor="middle" class="annot" fill="${b.col}">${b.avg.toFixed(1)}</text>`);
    // Median bar (lighter tint)
    const yM = yFps(b.med);
    p.push(`<rect x="${cx + 2}" y="${yM}" width="${bw}" height="${ay0 + ah - yM}" rx="3" fill="${b.col}" fill-opacity="0.38" stroke="${b.col}" stroke-width="1"/>`);
    p.push(`<text x="${cx + bw / 2 + 2}" y="${yM - 5}" text-anchor="middle" class="tick-lbl" fill="#334155">${b.med.toFixed(1)}</text>`);
    // X-axis label
    b.lbl.forEach((line, li) => {
      p.push(`<text x="${cx}" y="${ay0 + ah + 16 + li * 13}" text-anchor="middle" class="tick-lbl">${esc(line)}</text>`);
    });
    // p95 tag
    p.push(`<text x="${cx}" y="${ay0 + ah + 58}" text-anchor="middle" class="badge" fill="#475569">p95: ${b.p95}</text>`);
  });
  // Legend for (a)
  p.push(`<rect x="${ax0 + 10}" y="${ay0 + 10}" width="12" height="10" fill="#1e6091"/><text x="${ax0 + 26}" y="${ay0 + 19}" class="tick-lbl">Average FPS</text>`);
  p.push(`<rect x="${ax0 + 105}" y="${ay0 + 10}" width="12" height="10" fill="#1e6091" fill-opacity="0.38" stroke="#1e6091"/><text x="${ax0 + 121}" y="${ay0 + 19}" class="tick-lbl">Median FPS</text>`);

  // Panel (b): Controlled single-change A/B GPU isolation (right)
  p.push(`<text x="775" y="24" text-anchor="middle" class="panel-title">(b) Single-Change A/B GPU Isolation on Stage 1 (33.86 ms Base)</text>`);
  const bx0 = 675, by0 = 46, bwArea = 335, bh = 278;
  p.push(`<rect x="${bx0}" y="${by0}" width="${bwArea}" height="${bh}" fill="#fafcff" stroke="#cbd5e1" stroke-width="1"/>`);
  const maxSav = 30;
  const xSav = (v) => bx0 + (v / maxSav) * bwArea;
  for (const t of [0, 5, 10, 15, 20, 25]) {
    const xx = xSav(t);
    p.push(`<line x1="${xx}" y1="${by0}" x2="${xx}" y2="${by0 + bh}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${xx}" y="${by0 + bh + 15}" text-anchor="middle" class="tick-lbl">${t === 0 ? '0' : `-${t}`} ms</text>`);
  }
  p.push(`<text x="${bx0 + bwArea / 2}" y="${by0 + bh + 34}" text-anchor="middle" class="axis-lbl">Median GPU Frame-Time Reduction (ms) vs. Stage 1 Default</text>`);

  const iso = [
    { name: 'Disable extra lights (all)', sav: 18.80, fps: '63.5 FPS', col: '#1e6091' },
    { name: 'Disable 5 LTC RectAreaLights', sav: 17.98, fps: '60.4 FPS', col: '#2b6cb0' },
    { name: 'Hide 70 skinned workers', sav: 13.02, fps: '44.5 FPS', col: '#0d9488' },
    { name: 'Disable directional shadows', sav: 10.11, fps: '39.8 FPS', col: '#475569' },
    { name: 'Disable 7 rack PointLights', sav: 9.99, fps: '39.5 FPS', col: '#b45309' },
    { name: 'Hide dressing/props', sav: 8.77, fps: '37.5 FPS', col: '#64748b' },
    { name: 'Disable 112 Clearcoat mats', sav: 8.59, fps: '36.0 FPS', col: '#6b46c1' },
  ];
  const rowH = bh / iso.length;
  iso.forEach((d, i) => {
    const ry = by0 + i * rowH + 8;
    const rh = rowH - 16;
    const barEnd = xSav(d.sav);
    p.push(`<text x="${bx0 - 8}" y="${ry + rh / 2 + 4}" text-anchor="end" class="tick-lbl" font-weight="600">${esc(d.name)}</text>`);
    p.push(`<rect x="${bx0}" y="${ry}" width="${barEnd - bx0}" height="${rh}" rx="3" fill="${d.col}"/>`);
    p.push(`<text x="${barEnd + 6}" y="${ry + rh / 2 + 4}" class="annot" fill="${d.col}">-${d.sav.toFixed(2)} ms (${d.fps})</text>`);
  });

  // Footer note
  p.push(`<text x="${W / 2}" y="${H - 12}" text-anchor="middle" class="tick-lbl" fill="#475569">Measured on Intel Arc 140V (ANGLE D3D11, Chrome 158, 1920×1080, native DPR 2). Stage 2 Balanced renders 2.04× more pixels than Stage 1 (1920×1080 vs 1344×756) at 3.4× higher FPS.</text>`);

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// FIG 6 (EN): 12-Workflow Interactive Performance & Draw-Call Evolution
// ============================================================================
function buildFig6ScenariosEn() {
  const W = 1040, H = 420;
  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];

  // Panel (a): 12 interactive workflows FPS
  p.push(`<text x="340" y="24" text-anchor="middle" class="panel-title">(a) Real-World 12-Workflow Performance (1920×1080 Balanced, Intel Arc 140V)</text>`);
  const ax0 = 56, ay0 = 46, aw = 580, ah = 276;
  p.push(`<rect x="${ax0}" y="${ay0}" width="${aw}" height="${ah}" fill="#fafcff" stroke="#cbd5e1" stroke-width="1"/>`);
  const yFps = (v) => ay0 + ah - (v / 74) * ah;
  for (const t of [0, 15, 30, 45, 60]) {
    const yy = yFps(t);
    p.push(`<line x1="${ax0}" y1="${yy}" x2="${ax0 + aw}" y2="${yy}" stroke="${t === 60 ? '#94a3b8' : '#e2e8f0'}" stroke-dasharray="${t === 60 ? '4,3' : ''}"/>`);
    p.push(`<text x="${ax0 - 8}" y="${yy + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  p.push(`<text x="16" y="${ay0 + ah / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 16 ${ay0 + ah / 2})">Render-Loop FPS</text>`);

  const workflows = [
    ['startup', 51.87, 59.88],
    ['default', 54.73, 59.17],
    ['walking', 57.08, 59.52],
    ['controls', 54.44, 57.14],
    ['monitor', 55.99, 59.52],
    ['inspect', 56.18, 59.52],
    ['assets', 54.73, 58.14],
    ['eng+XRay', 55.62, 59.88],
    ['history', 55.28, 58.48],
    ['copilot', 53.53, 58.48],
    ['tour', 52.11, 56.18],
    ['SSE 4Hz', 55.87, 59.17],
  ];
  const sw = aw / workflows.length;
  workflows.forEach((w, i) => {
    const cx = ax0 + i * sw + sw / 2;
    const bw = 15;
    const yA = yFps(w[1]);
    const yM = yFps(w[2]);
    p.push(`<rect x="${cx - bw - 1}" y="${yA}" width="${bw}" height="${ay0 + ah - yA}" rx="2" fill="#1e6091"/>`);
    p.push(`<rect x="${cx + 1}" y="${yM}" width="${bw}" height="${ay0 + ah - yM}" rx="2" fill="#1b7a58" fill-opacity="0.78"/>`);
    p.push(`<text x="${cx}" y="${ay0 + ah + 14}" text-anchor="middle" class="tick-lbl" transform="rotate(-32 ${cx} ${ay0 + ah + 14})">${esc(w[0])}</text>`);
  });
  p.push(`<rect x="${ax0 + 12}" y="${ay0 + 10}" width="11" height="10" fill="#1e6091"/><text x="${ax0 + 27}" y="${ay0 + 19}" class="tick-lbl">Average FPS (51.9–57.1)</text>`);
  p.push(`<rect x="${ax0 + 172}" y="${ay0 + 10}" width="11" height="10" fill="#1b7a58" fill-opacity="0.78"/><text x="${ax0 + 187}" y="${ay0 + 19}" class="tick-lbl">Median FPS (56.2–59.9)</text>`);
  p.push(`<text x="${ax0 + aw - 8}" y="${ay0 + 19}" text-anchor="end" class="badge" fill="#13573f">0 Canvas Commits on 80 SSE events</text>`);

  // Panel (b): Draw-Call & Shadow-Call Reduction across engineering phases
  p.push(`<text x="845" y="24" text-anchor="middle" class="panel-title">(b) Complete-Frame Draw-Call Reduction</text>`);
  const bx0 = 695, by0 = 46, bwArea = 315, bh = 276;
  p.push(`<rect x="${bx0}" y="${by0}" width="${bwArea}" height="${bh}" fill="#fafcff" stroke="#cbd5e1" stroke-width="1"/>`);
  const maxD = 2200;
  const yD = (v) => by0 + bh - (v / maxD) * bh;
  for (const t of [0, 500, 1000, 1500, 2000]) {
    const yy = yD(t);
    p.push(`<line x1="${bx0}" y1="${yy}" x2="${bx0 + bwArea}" y2="${yy}" stroke="${t === 1000 ? '#9f1239' : '#e2e8f0'}" stroke-dasharray="${t === 1000 ? '4,3' : ''}"/>`);
    p.push(`<text x="${bx0 - 6}" y="${yy + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  p.push(`<text x="${bx0 + bwArea - 6}" y="${yD(1000) - 5}" text-anchor="end" class="tick-lbl" fill="#9f1239">1,000-draw target</text>`);

  const stages = [
    { lbl: ['Phase 5', 'Base'], total: 1704, shad: 740, tri: '4.78M', col: '#b91c1c' },
    { lbl: ['Stage 1', 'Partial'], total: 1203, shad: 418, tri: '2.66M', col: '#d97706' },
    { lbl: ['Stage 2', 'Balanced'], total: 673, shad: 275, tri: '1.44M', col: '#1e6091' },
    { lbl: ['Stage 2', 'Perf.'], total: 657, shad: 275, tri: '1.43M', col: '#1b7a58' },
  ];
  const stW = bwArea / stages.length;
  stages.forEach((s, i) => {
    const cx = bx0 + i * stW + stW / 2;
    const bW = 24;
    const yT = yD(s.total);
    const yS = yD(s.shad);
    p.push(`<rect x="${cx - bW - 1}" y="${yT}" width="${bW}" height="${by0 + bh - yT}" rx="3" fill="${s.col}"/>`);
    p.push(`<text x="${cx - bW / 2 - 1}" y="${yT - 5}" text-anchor="middle" class="annot" fill="${s.col}">${s.total}</text>`);
    p.push(`<rect x="${cx + 1}" y="${yS}" width="${bW}" height="${by0 + bh - yS}" rx="3" fill="#475569" fill-opacity="0.65"/>`);
    p.push(`<text x="${cx + bW / 2 + 1}" y="${yS - 5}" text-anchor="middle" class="tick-lbl">${s.shad}</text>`);
    s.lbl.forEach((l, li) => p.push(`<text x="${cx}" y="${by0 + bh + 15 + li * 13}" text-anchor="middle" class="tick-lbl">${esc(l)}</text>`));
    p.push(`<text x="${cx}" y="${by0 + bh + 44}" text-anchor="middle" class="badge" fill="#334155">${s.tri} tri</text>`);
  });
  p.push(`<rect x="${bx0 + 10}" y="${by0 + 10}" width="11" height="10" fill="#1e6091"/><text x="${bx0 + 25}" y="${by0 + 19}" class="tick-lbl">Median Total Draws</text>`);
  p.push(`<rect x="${bx0 + 152}" y="${by0 + 10}" width="11" height="10" fill="#475569" fill-opacity="0.65"/><text x="${bx0 + 167}" y="${by0 + 19}" class="tick-lbl">Peak Shadow Draws</text>`);

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// FIG 7 (EN): Counterbalanced 600-second Stability Time-Series (REAL CSVs!)
// ============================================================================
function buildFig7StabilityEn() {
  const W = 1040, H = 620;
  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  p.push(`<text x="${W / 2}" y="22" text-anchor="middle" class="title" font-size="13.8">COUNTERBALANCED 600-SECOND STABILITY PROFILE (PHASE 5.2 fd3de50 VS. PHASE 6 6ddf00b, 1920×1080)</text>`);

  const x0 = 68, pw = 940;
  const xMap = (s) => x0 + (s / 600) * pw;

  // Legend
  p.push(`<line x1="72" y1="40" x2="100" y2="40" stroke="#1e6091" stroke-width="2.2"/><text x="106" y="44" class="tick-lbl" font-weight="600">Phase 5.2 Reference (fd3de50): 51.14 FPS avg (Pair 1)</text>`);
  p.push(`<line x1="418" y1="40" x2="446" y2="40" stroke="#c2410c" stroke-width="2.2"/><text x="452" y="44" class="tick-lbl" font-weight="600">Phase 6 Candidate (6ddf00b): 53.03 FPS avg (Pair 1)</text>`);
  p.push(`<rect x="772" y="32" width="16" height="12" fill="#fef3c7" stroke="#d97706" stroke-width="0.8"/><text x="794" y="43" class="tick-lbl">Scheduled High / Ultra Cycle</text>`);

  // Detect quality-high / quality-ultra time span from CSV
  const highSecs = longCand1.filter((r) => r.workflow === 'quality-high' || r.workflow === 'quality-ultra').map((r) => r.second);
  const hStart = Math.min(...highSecs);
  const hEnd = Math.max(...highSecs);

  // Panel (a): FPS
  const aY = 74, aH = 144;
  p.push(`<text x="${x0}" y="${aY - 7}" class="panel-title" font-size="11.8">(a) Render-Loop FPS (1 s buckets · 3-pair mean: Phase 5.2 47.25 vs Phase 6 51.24 FPS · Budget PASS)</text>`);
  p.push(`<rect x="${x0}" y="${aY}" width="${pw}" height="${aH}" fill="#fafcff" stroke="#cbd5e1"/>`);
  p.push(`<rect x="${xMap(hStart)}" y="${aY}" width="${xMap(hEnd) - xMap(hStart)}" height="${aH}" fill="#fef3c7" fill-opacity="0.65"/>`);
  const yF = (v) => aY + aH - (v / 64) * aH;
  for (const t of [0, 16, 32, 48, 60]) {
    const yy = yF(t);
    p.push(`<line x1="${x0}" y1="${yy}" x2="${x0 + pw}" y2="${yy}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${x0 - 8}" y="${yy + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  p.push(`<text x="20" y="${aY + aH / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 20 ${aY + aH / 2})">FPS</text>`);
  p.push(`<polyline fill="none" stroke="#1e6091" stroke-width="1.6" points="${polylinePath(longRef1, 'second', 'fps', xMap, yF, 64)}"/>`);
  p.push(`<polyline fill="none" stroke="#c2410c" stroke-width="1.6" points="${polylinePath(longCand1, 'second', 'fps', xMap, yF, 64)}"/>`);

  // Panel (b): p95 frame time (capped at 250 ms)
  const bY = 250, bH = 138;
  p.push(`<text x="${x0}" y="${bY - 7}" class="panel-title" font-size="11.8">(b) Per-Second p95 Frame Time (ms, capped at 250 ms · Overall Pair 1 p95: 22.6 vs 19.9 ms)</text>`);
  p.push(`<rect x="${x0}" y="${bY}" width="${pw}" height="${bH}" fill="#fafcff" stroke="#cbd5e1"/>`);
  p.push(`<rect x="${xMap(hStart)}" y="${bY}" width="${xMap(hEnd) - xMap(hStart)}" height="${bH}" fill="#fef3c7" fill-opacity="0.65"/>`);
  const yP = (v) => bY + bH - (v / 250) * bH;
  for (const t of [0, 50, 100, 150, 200, 250]) {
    const yy = yP(t);
    p.push(`<line x1="${x0}" y1="${yy}" x2="${x0 + pw}" y2="${yy}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${x0 - 8}" y="${yy + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  p.push(`<text x="20" y="${bY + bH / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 20 ${bY + bH / 2})">p95 (ms)</text>`);
  p.push(`<polyline fill="none" stroke="#1e6091" stroke-width="1.5" points="${polylinePath(longRef1, 'second', 'p95', xMap, yP, 250)}"/>`);
  p.push(`<polyline fill="none" stroke="#c2410c" stroke-width="1.5" points="${polylinePath(longCand1, 'second', 'p95', xMap, yP, 250)}"/>`);

  // Panel (c): Effective DPR + Late-session resource stability annotation
  const cY = 420, cH = 140;
  p.push(`<text x="${x0}" y="${cY - 7}" class="panel-title" font-size="11.8">(c) Effective WebGL Drawing DPR &amp; Late-Session Resource Stability (Steady Balanced 600 s: 56.89–56.95 FPS)</text>`);
  p.push(`<rect x="${x0}" y="${cY}" width="${pw}" height="${cH}" fill="#fafcff" stroke="#cbd5e1"/>`);
  p.push(`<rect x="${xMap(hStart)}" y="${cY}" width="${xMap(hEnd) - xMap(hStart)}" height="${cH}" fill="#fef3c7" fill-opacity="0.65"/>`);
  const yDpr = (v) => cY + cH - ((v - 0.4) / 1.8) * cH;
  for (const t of [0.5, 1.0, 1.5, 2.0]) {
    const yy = yDpr(t);
    p.push(`<line x1="${x0}" y1="${yy}" x2="${x0 + pw}" y2="${yy}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${x0 - 8}" y="${yy + 4}" text-anchor="end" class="tick-lbl">${t.toFixed(1)}</text>`);
  }
  p.push(`<text x="20" y="${cY + cH / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 20 ${cY + cH / 2})">DPR</text>`);
  p.push(`<polyline fill="none" stroke="#1e6091" stroke-width="1.8" points="${polylinePath(longRef1, 'second', 'dpr', xMap, yDpr, 2.1)}"/>`);
  p.push(`<polyline fill="none" stroke="#c2410c" stroke-width="1.8" points="${polylinePath(longCand1, 'second', 'dpr', xMap, yDpr, 2.1)}"/>`);
  p.push(`<rect x="${xMap(478)}" y="${cY + 18}" width="184" height="44" rx="6" fill="#ffffff" fill-opacity="0.94" stroke="#1b7a58"/>`);
  p.push(`<text x="${xMap(478) + 92}" y="${cY + 36}" text-anchor="middle" class="badge" fill="#13573f">Late-Session Resources (Flat)</text>`);
  p.push(`<text x="${xMap(478) + 92}" y="${cY + 52}" text-anchor="middle" class="tick-lbl">571 geo · 170 tex · 63 prog</text>`);

  // Shared X axis ticks
  for (const s of [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600]) {
    const xx = xMap(s);
    p.push(`<line x1="${xx}" y1="${cY + cH}" x2="${xx}" y2="${cY + cH + 5}" stroke="#475569"/>`);
    p.push(`<text x="${xx}" y="${cY + cH + 18}" text-anchor="middle" class="tick-lbl">${s} s</text>`);
  }
  p.push(`<text x="${x0 + pw / 2}" y="${H - 12}" text-anchor="middle" class="axis-lbl">Elapsed Wall Time Across Fixed-Window 12-Workflow Sequence (seconds)</text>`);

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// TR FIG 5: 2x2 Empirical GPU Recovery & 600 s Stability Plot (Turkish!)
// ============================================================================
function buildTrFig5PerfStability() {
  const W = 1040, H = 620;
  let p = [`<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  p.push(`<text x="${W / 2}" y="22" text-anchor="middle" class="title" font-size="13.5">DONANIM GPU PERFORMANS KURTARMA VE 600 SANİYELİK KARŞI-DENGELİ KARARLILIK BULGULARI (INTEL ARC 140V)</text>`);

  // --- Panel (a): Top-Left FPS Recovery & Isolation ---
  const aX = 56, aY = 56, aW = 435, aH = 210;
  p.push(`<text x="${aX + aW / 2}" y="44" text-anchor="middle" class="panel-title">(a) Aşama 1→2 FPS Kurtarma ve p95 Gecikme (1920×1080)</text>`);
  p.push(`<rect x="${aX}" y="${aY}" width="${aW}" height="${aH}" fill="#fafcff" stroke="#cbd5e1"/>`);
  const yF1 = (v) => aY + aH - (v / 65) * aH;
  for (const t of [0, 15, 30, 45, 60]) {
    p.push(`<line x1="${aX}" y1="${yF1(t)}" x2="${aX + aW}" y2="${yF1(t)}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${aX - 6}" y="${yF1(t) + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  p.push(`<text x="16" y="${aY + aH / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 16 ${aY + aH / 2})">FPS</text>`);
  const bData = [
    ['Temel', 4.93, '704ms', '#b91c1c'],
    ['Aşama 1', 16.53, '190ms', '#d97706'],
    ['Dengeli', 55.96, '24.6ms', '#1e6091'],
    ['Perf.', 56.12, '25.1ms', '#1b7a58'],
    ['X-Ray', 55.62, '27.0ms', '#6b46c1'],
    ['WebM', 56.92, '22.9ms', '#0f766e'],
  ];
  const bwA = aW / bData.length;
  bData.forEach((d, i) => {
    const cx = aX + i * bwA + bwA / 2;
    const yy = yF1(d[1]);
    p.push(`<rect x="${cx - 20}" y="${yy}" width="40" height="${aY + aH - yy}" rx="3" fill="${d[3]}"/>`);
    p.push(`<text x="${cx}" y="${yy - 5}" text-anchor="middle" class="annot" fill="${d[3]}">${d[1].toFixed(1)}</text>`);
    p.push(`<text x="${cx}" y="${aY + aH + 14}" text-anchor="middle" class="tick-lbl" font-weight="600">${d[0]}</text>`);
    p.push(`<text x="${cx}" y="${aY + aH + 27}" text-anchor="middle" class="tick-lbl" fill="#64748b">${d[2]}</text>`);
  });

  // --- Panel (b): Top-Right Single-Change GPU Isolation ---
  const bX = 680, bY = 56, bW = 335, bH = 210;
  p.push(`<text x="${bX + bW / 2 - 40}" y="44" text-anchor="middle" class="panel-title">(b) Tek-Değişken A/B GPU Darboğaz İzolasyonu</text>`);
  p.push(`<rect x="${bX}" y="${bY}" width="${bW}" height="${bH}" fill="#fafcff" stroke="#cbd5e1"/>`);
  const xS = (v) => bX + (v / 25) * bW;
  for (const t of [0, 5, 10, 15, 20]) {
    p.push(`<line x1="${xS(t)}" y1="${bY}" x2="${xS(t)}" y2="${bY + bH}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${xS(t)}" y="${bY + bH + 14}" text-anchor="middle" class="tick-lbl">${t === 0 ? '0' : `-${t}`} ms</text>`);
  }
  const isoTr = [
    ['Tüm ek ışıklar kapalı', 18.80, '#1e6091'],
    ['5 LTC RectAreaLight kapalı', 17.98, '#2b6cb0'],
    ['70 işçi iskelet ağı gizli', 13.02, '#0d9488'],
    ['Yönlü gölge kapalı', 10.11, '#475569'],
    ['7 kabin PointLight kapalı', 9.99, '#b45309'],
    ['112 Clearcoat malz. kapalı', 8.59, '#6b46c1'],
  ];
  const rhB = bH / isoTr.length;
  isoTr.forEach((d, i) => {
    const ry = bY + i * rhB + 6;
    const h = rhB - 12;
    p.push(`<text x="${bX - 6}" y="${ry + h / 2 + 4}" text-anchor="end" class="tick-lbl" font-weight="600">${d[0]}</text>`);
    p.push(`<rect x="${bX}" y="${ry}" width="${xS(d[1]) - bX}" height="${h}" rx="3" fill="${d[2]}"/>`);
    p.push(`<text x="${xS(d[1]) + 5}" y="${ry + h / 2 + 4}" class="annot" fill="${d[2]}">-${d[1].toFixed(2)} ms</text>`);
  });

  // --- Panel (c): Bottom-Left 600 s FPS Time-Series (REAL CSV) ---
  const highSecs = longCand1.filter((r) => r.workflow === 'quality-high' || r.workflow === 'quality-ultra').map((r) => r.second);
  const hStart = Math.min(...highSecs), hEnd = Math.max(...highSecs);

  const cX = 56, cY = 342, cW = 435, cH = 210;
  p.push(`<text x="${cX + cW / 2}" y="330" text-anchor="middle" class="panel-title">(c) 600 sn Karşı-Dengeli FPS (Faz 5.2 vs Faz 6, Çift 1)</text>`);
  p.push(`<rect x="${cX}" y="${cY}" width="${cW}" height="${cH}" fill="#fafcff" stroke="#cbd5e1"/>`);
  const xC = (s) => cX + (s / 600) * cW;
  const yC = (v) => cY + cH - (v / 64) * cH;
  p.push(`<rect x="${xC(hStart)}" y="${cY}" width="${xC(hEnd) - xC(hStart)}" height="${cH}" fill="#fef3c7" fill-opacity="0.7"/>`);
  for (const t of [0, 16, 32, 48, 60]) {
    p.push(`<line x1="${cX}" y1="${yC(t)}" x2="${cX + cW}" y2="${yC(t)}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${cX - 6}" y="${yC(t) + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  for (const s of [0, 120, 240, 360, 480, 600]) {
    p.push(`<text x="${xC(s)}" y="${cY + cH + 15}" text-anchor="middle" class="tick-lbl">${s}s</text>`);
  }
  p.push(`<text x="16" y="${cY + cH / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 16 ${cY + cH / 2})">FPS</text>`);
  p.push(`<polyline fill="none" stroke="#1e6091" stroke-width="1.5" points="${polylinePath(longRef1, 'second', 'fps', xC, yC, 64)}"/>`);
  p.push(`<polyline fill="none" stroke="#c2410c" stroke-width="1.5" points="${polylinePath(longCand1, 'second', 'fps', xC, yC, 64)}"/>`);
  p.push(`<rect x="${cX + 8}" y="${cY + cH - 64}" width="150" height="56" rx="5" fill="#ffffff" fill-opacity="0.93" stroke="#cbd5e1"/>`);
  p.push(`<line x1="${cX + 16}" y1="${cY + cH - 50}" x2="${cX + 34}" y2="${cY + cH - 50}" stroke="#1e6091" stroke-width="2"/><text x="${cX + 40}" y="${cY + cH - 46}" class="tick-lbl">Faz 5.2 (51,14 FPS)</text>`);
  p.push(`<line x1="${cX + 16}" y1="${cY + cH - 34}" x2="${cX + 34}" y2="${cY + cH - 34}" stroke="#c2410c" stroke-width="2"/><text x="${cX + 40}" y="${cY + cH - 30}" class="tick-lbl">Faz 6 (53,03 FPS)</text>`);
  p.push(`<rect x="${cX + 16}" y="${cY + cH - 23}" width="16" height="10" fill="#fef3c7" stroke="#d97706"/><text x="${cX + 40}" y="${cY + cH - 14}" class="tick-lbl">Yüksek/Ultra Döngüsü</text>`);

  // --- Panel (d): Bottom-Right 600 s p95 Frame Time (REAL CSV) ---
  const dX = 560, dY = 342, dW = 455, dH = 210;
  p.push(`<text x="${dX + dW / 2}" y="330" text-anchor="middle" class="panel-title">(d) 600 sn p95 Kare Süresi ve Kaynak Sabitliği (571 geo / 170 doku)</text>`);
  p.push(`<rect x="${dX}" y="${dY}" width="${dW}" height="${dH}" fill="#fafcff" stroke="#cbd5e1"/>`);
  const xD = (s) => dX + (s / 600) * dW;
  const yD = (v) => dY + dH - (v / 250) * dH;
  p.push(`<rect x="${xD(hStart)}" y="${dY}" width="${xD(hEnd) - xD(hStart)}" height="${dH}" fill="#fef3c7" fill-opacity="0.7"/>`);
  for (const t of [0, 50, 100, 150, 200, 250]) {
    p.push(`<line x1="${dX}" y1="${yD(t)}" x2="${dX + dW}" y2="${yD(t)}" stroke="#e2e8f0"/>`);
    p.push(`<text x="${dX - 6}" y="${yD(t) + 4}" text-anchor="end" class="tick-lbl">${t}</text>`);
  }
  for (const s of [0, 120, 240, 360, 480, 600]) {
    p.push(`<text x="${xD(s)}" y="${dY + dH + 15}" text-anchor="middle" class="tick-lbl">${s}s</text>`);
  }
  p.push(`<text x="${dX - 38}" y="${dY + dH / 2}" text-anchor="middle" class="axis-lbl" transform="rotate(-90 ${dX - 38} ${dY + dH / 2})">p95 (ms)</text>`);
  p.push(`<polyline fill="none" stroke="#1e6091" stroke-width="1.4" points="${polylinePath(longRef1, 'second', 'p95', xD, yD, 250)}"/>`);
  p.push(`<polyline fill="none" stroke="#c2410c" stroke-width="1.4" points="${polylinePath(longCand1, 'second', 'p95', xD, yD, 250)}"/>`);
  p.push(`<rect x="${dX + 10}" y="${dY + 10}" width="215" height="38" rx="5" fill="#fff" fill-opacity="0.92" stroke="#1b7a58"/>`);
  p.push(`<text x="${dX + 18}" y="${dY + 25}" class="badge" fill="#13573f">Sabit Dengeli 600 s: 56,89–56,95 FPS</text>`);
  p.push(`<text x="${dX + 18}" y="${dY + 40}" class="tick-lbl">3 Çift Ort: 47,25 → 51,24 FPS (GEÇTİ)</text>`);

  p.push(`<text x="${W / 2}" y="${H - 12}" text-anchor="middle" class="tick-lbl" fill="#475569">Geçen Süre (s) · Tüm veriler Intel Arc 140V (ANGLE D3D11, Chrome 158, 1920×1080) ham CSV ölçümlerinden üretilmiştir.</text>`);

  return { html: wrapHtml(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${p.join('')}</svg>`, W, H), W, H };
}

// ============================================================================
// Render all SVG figures at 2.5x scale (300+ DPI crisp PNGs) via Chrome CDP
// ============================================================================
const FIGURES = [
  ['fig1_architecture_en.png', buildFig1Architecture(false)],
  ['fig2_telemetry_replay_en.png', buildFig2TelemetryReplayEn()],
  ['fig3_copilot_rag_en.png', buildFig3CopilotEn()],
  ['fig4_vv_pipeline_en.png', buildFig4VVPipeline(false)],
  ['fig5_gpu_recovery_en.png', buildFig5GpuRecoveryEn()],
  ['fig6_scenarios_profiles_en.png', buildFig6ScenariosEn()],
  ['fig7_stability_600s_en.png', buildFig7StabilityEn()],
  ['tr_fig1_architecture.png', buildFig1Architecture(true)],
  ['tr_fig2_telemetry_copilot.png', buildTrFig2TelemetryCopilot()],
  ['tr_fig3_vv_pipeline.png', buildFig4VVPipeline(true)],
  ['tr_fig5_perf_stability.png', buildTrFig5PerfStability()],
];

const proc = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu-sandbox',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--remote-debugging-port=0',
  `--user-data-dir=${USER_DATA}`,
  '--window-size=1200,800',
  '--hide-scrollbars',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let wsUrl = null;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Chrome CDP timeout')), 15000);
  proc.stderr.on('data', (d) => {
    const m = d.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) {
      wsUrl = m[1];
      clearTimeout(timer);
      resolve();
    }
  });
});

const debugPort = new URL(wsUrl).port;
const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
const pageTarget = targets.find((t) => t.type === 'page');
const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

let msgId = 1;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = msgId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

try {
  await send('Page.enable');
  for (const [name, { html, W, H }] of FIGURES) {
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2.5, mobile: false });
    await send('Page.setDocumentContent', { frameId: pageTarget.id, html });
    await new Promise((r) => setTimeout(r, 150));
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(OUT_DIR, name);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    console.log(`Rendered ${name}: ${Math.round(W * 2.5)}x${Math.round(H * 2.5)} (${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
  }
  console.log('ALL 11 VECTOR DIAGRAMS & CHARTS RENDERED!');
} finally {
  ws.close();
  proc.kill();
}
