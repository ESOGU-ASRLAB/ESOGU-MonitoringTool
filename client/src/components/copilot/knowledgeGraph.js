import { ASSETS, ASSET_BY_ID, ASSET_CELLS, ASSET_CELL_BY_ID } from '../assetRegistry.js';
import { ROBOTS } from '../robotDetails.js';

export const DATA_CLASSIFICATIONS = Object.freeze({
  LIVE_TELEMETRY: 'LIVE TELEMETRY',
  STALE_TELEMETRY: 'STALE TELEMETRY',
  RECORDED_SESSION: 'RECORDED SESSION',
  IMPORTED_RECORDING: 'IMPORTED RECORDING',
  SIMULATION: 'SIMULATION',
  MODEL_DERIVED: 'MODEL-DERIVED',
  DOCUMENTATION: 'DOCUMENTATION',
  UNVERIFIED: 'UNVERIFIED',
  UNAVAILABLE: 'UNAVAILABLE',
});

export const KNOWN_LIMITATIONS = Object.freeze([
  {
    id: 'atlas-singleton-latest',
    en: 'MongoDB Atlas currently exposes only one latest-state document for the monitoring robots.',
    tr: 'MongoDB Atlas şu anda izleme robotları için yalnızca tek bir son durum belgesi sunmaktadır.',
  },
  {
    id: 'atlas-unchanged-timestamp',
    en: 'Four observed read-only database checks in Phase 3 returned an unchanged source timestamp.',
    tr: 'Faz 3 salt okunur veritabanı kontrollerinde dört ardışık okumada kaynak zaman damgası değişmemiştir.',
  },
  {
    id: 'production-history-blocked',
    en: 'Production historical-data integration remains blocked pending an authorized time-series archive.',
    tr: 'Üretim geçmişi veri entegrasyonu yetkili bir zaman serisi arşivi doğrulanana kadar engelli kalmaktadır.',
  },
  {
    id: 'physical-telemetry-unverified',
    en: 'Physical robot telemetry synchronization and live motion fidelity have not been independently validated on site.',
    tr: 'Fiziksel robot telemetri eşzamanlaması ve gerçek hareket doğruluğu sahada bağımsız olarak doğrulanmamıştır.',
  },
  {
    id: 'physical-tcp-unverified',
    en: 'Physical TCP calibration has not been completed; displayed TCP trajectories are model-derived from URDF/scene transforms.',
    tr: 'Fiziksel TCP kalibrasyonu tamamlanmamıştır; gösterilen TCP izleri URDF/sahne dönüşümlerinden model tabanlı hesaplanır.',
  },
  {
    id: 'physical-headset-pending',
    en: 'Physical Meta Quest / VR headset hardware testing remains pending; WebXR verification uses the Meta Quest 3 IWER emulator.',
    tr: 'Fiziksel Meta Quest / VR gözlük donanım testi henüz yapılmamıştır; WebXR doğrulaması Meta Quest 3 IWER emülatörüne dayanır.',
  },
  {
    id: 'single-gpu-benchmark-scope',
    en: 'Hardware GPU benchmarks reflect one Intel Arc 140V Windows laptop; headless D3D11 rendering timing caps near 30 Hz.',
    tr: 'Donanımlı GPU kıyaslamaları tek bir Intel Arc 140V Windows dizüstüne aittir; başsız D3D11 zamanlaması yaklaşık 30 Hz civarında sınırlanır.',
  },
  {
    id: 'cad-cable-chain-static-contacts',
    en: 'Offline static-mesh collision screening reported 16 virtual axis1_carriage vs axis1_chain contacts at a1=0..8000 mm because offline BVH does not run the GPU vertex-shader chain fold; runtime-versus-offline geometry correlation remains an open follow-up.',
    tr: 'Çevrimdışı statik-ağ çarpışma taraması a1=0..8000 mm konumlarında 16 sanal axis1_carriage - axis1_chain teması raporladı (çevrimdışı BVH, GPU vertex-shader zincir katlamasını çalıştırmaz); çalışma zamanı-çevrimdışı geometri ilişkisi ek inceleme gerektirir.',
  },
]);

export const PHASE4_PERFORMANCE_SUMMARY = Object.freeze({
  revision: '2603f22',
  hardwareRenderer: 'Intel(R) Arc(TM) 140V GPU (16GB) Direct3D11',
  viewport: '960x600',
  lod: 'vr',
  hardwareBalanced: Object.freeze({
    runs: 5,
    drawCallsBefore: 1669,
    drawCallsAfter: 1569,
    drawCallsDelta: -100,
    gpuGeometriesBefore: 665,
    gpuGeometriesAfter: 563,
    instancedMeshesBefore: 16,
    instancedMeshesAfter: 31,
    frameTimeP50Ms: 33.3,
    frameTimeP95BeforeMs: 59.5,
    frameTimeP95AfterMs: 52.1,
    frameTimeP99BeforeMs: 224.9,
    frameTimeP99AfterMs: 151.2,
    coldInteractiveMedianMs: 1501.1,
    warmInteractiveBeforeMs: 1264.8,
    warmInteractiveAfterMs: 1130.1,
    warmCompleteBeforeMs: 2562.3,
    warmCompleteAfterMs: 2483.5,
  }),
  hardwarePerformancePreset: Object.freeze({
    runs: 5,
    drawCalls: 1545,
    coldInteractiveMedianMs: 1201.4,
    completeTransferBytes: 20693594,
    transferSavingsBytes: 728268,
    estimatedTextureVramMB: 185.13,
    vramSavingsMB: 40.9,
  }),
  swiftShaderBalanced: Object.freeze({
    runs: 3,
    completeBeforeMs: 51125.9,
    completeAfterMs: 45853.1,
    completeDeltaSeconds: -5.27,
    interactiveAfterMs: 3376.0,
  }),
});

export const VALIDATION_EVIDENCE = Object.freeze([
  {
    id: 'evidence-phase4-tests',
    type: 'ValidationEvidence',
    phase: 4,
    status: 'verified-local',
    summaryEn: '120 automated tests (87 client Jest, 4 API, 13 guide, 4 motion, 12 cable-chain), layout check, palette check, and CI build passed on 2603f22.',
    summaryTr: '2603f22 üzerinde 120 otomatik test (87 istemci Jest, 4 API, 13 rehber, 4 hareket, 12 kablo zinciri), yerleşim/palet denetimleri ve CI derlemesi geçti.',
    sourcePath: 'artifacts/platform-phase-4/test-results.txt',
  },
  {
    id: 'evidence-phase4-benchmarks',
    type: 'ValidationEvidence',
    phase: 4,
    status: 'verified-single-laptop',
    summaryEn: '5x Intel Arc 140V cold+warm hardware benchmarks and 3x separate SwiftShader software benchmarks recorded.',
    summaryTr: '5x Intel Arc 140V soğuk+sıcak donanım ve 3x ayrı SwiftShader yazılımsal kıyaslama ölçümleri kaydedildi.',
    sourcePath: 'artifacts/platform-phase-4/benchmark-summary.json',
  },
  {
    id: 'evidence-phase4-cad',
    type: 'ValidationEvidence',
    phase: 4,
    status: 'verified-virtual-with-caveat',
    summaryEn: '76 visualization GLBs valid; 94 inspection legs clear bus body (>=171 mm R1, >=201 mm R2); 80/80 cross-arm checks pass; 16 static-chain virtual contacts documented.',
    summaryTr: '76 görüntüleme GLB dosyası geçerli; 94 muayene bacağı gövdeyi temiz geçiyor; 80/80 çapraz kol geçti; 16 statik zincir sanal teması belgelendi.',
    sourcePath: 'artifacts/platform-phase-4/cad-visualization-inventory.json',
  },
  {
    id: 'evidence-phase4-webxr',
    type: 'ValidationEvidence',
    phase: 4,
    status: 'verified-emulator-only',
    summaryEn: 'Meta Quest 3 IWER WebXR emulator passed session entry/exit, 1024 shadow profile, HUD, audio, and replay preservation. Physical headset testing remains pending.',
    summaryTr: 'Meta Quest 3 IWER WebXR emülatörü oturum giriş/çıkış, 1024 gölge, HUD, ses ve tekrar korumasından geçti. Fiziksel gözlük testi beklemektedir.',
    sourcePath: 'artifacts/platform-phase-4/webxr.json',
  },
  {
    id: 'evidence-phase3-atlas',
    type: 'ValidationEvidence',
    phase: 3,
    status: 'blocked-production-history',
    summaryEn: 'Read-only MongoDB Atlas probe saw only one latest document with unchanged timestamp across four reads; production history remains blocked.',
    summaryTr: 'Salt okunur MongoDB Atlas incelemesinde yalnızca zaman damgası dört okumada değişmeyen tek bir son durum belgesi görüldü; üretim arşivi engelli.',
    sourcePath: 'artifacts/platform-phase-3/mongodb-readonly.json',
  },
]);

const ENTITY_TYPE_BY_ASSET_KIND = Object.freeze({
  robot: 'Robot',
  gantry: 'Gantry',
  agv: 'AGV',
  conveyor: 'Conveyor',
  camera: 'Camera',
  tool: 'IndustrialEquipment',
});

const TELEMETRY_SOURCES = Object.freeze([
  { id: 'source:mongo-sse', type: 'TelemetrySource', label: 'MongoDB Atlas via Express SSE', classification: DATA_CLASSIFICATIONS.LIVE_TELEMETRY },
  { id: 'source:local-recorder', type: 'TelemetrySource', label: 'Browser Session Recorder (in-memory)', classification: DATA_CLASSIFICATIONS.RECORDED_SESSION },
  { id: 'source:imported-file', type: 'TelemetrySource', label: 'Imported JSON Recording (declared provenance)', classification: DATA_CLASSIFICATIONS.IMPORTED_RECORDING },
  { id: 'source:local-simulation', type: 'TelemetrySource', label: 'Local Deterministic Scenario Controller', classification: DATA_CLASSIFICATIONS.SIMULATION },
]);

const ENGINEERING_MODELS = Object.freeze([
  { id: 'model:ur10e-urdf', type: 'EngineeringModel', label: 'UR10e ROS 2 Description STL + 7th-axis rail', assets: ['ur10e', 'demo-ur10e', 'ur10e-02', 'ur10e-03', 'ur10e-04'] },
  { id: 'model:kawasaki-urdf', type: 'EngineeringModel', label: 'Kawasaki RS005L + OTA AGV + ifarlab.sdf Gazebo layout', assets: ['kawasaki', 'monitoring-agv', 'demo-kawasaki', 'kawasaki-02', 'kawasaki-03', 'kawasaki-04'] },
  { id: 'model:otokar-cad-lod', type: 'EngineeringModel', label: 'MATISSE Bus-Body Inspection Cell Draco GLBs (hi/lo/vr)', assets: ['robot1', 'robot2', 'r1-camera', 'r2-camera'] },
  { id: 'model:hall-warehouse', type: 'EngineeringModel', label: 'Industrial Hall Warehouse GLB + PBR Floor/Lightmap', assets: [] },
]);

const SCENARIOS = Object.freeze([
  { id: 'scenario:monitoring', type: 'SimulationScenario', cellId: 'monitoring', label: 'Live Robot Telemetry Monitoring Station', classification: DATA_CLASSIFICATIONS.LIVE_TELEMETRY },
  { id: 'scenario:pick-place', type: 'SimulationScenario', cellId: 'pick-place', label: 'Pick & Place and Chassis Inspection Demo', classification: DATA_CLASSIFICATIONS.SIMULATION },
  { id: 'scenario:screwdriving', type: 'SimulationScenario', cellId: 'screwdriving', label: 'Collaborative Screwdriving Demo', classification: DATA_CLASSIFICATIONS.SIMULATION },
  { id: 'scenario:dual-inspection', type: 'SimulationScenario', cellId: 'dual-inspection', label: 'Two-Sided Door Inspection Demo', classification: DATA_CLASSIFICATIONS.SIMULATION },
  { id: 'scenario:door-assembly', type: 'SimulationScenario', cellId: 'door-assembly', label: 'Door Assembly Demo', classification: DATA_CLASSIFICATIONS.SIMULATION },
  { id: 'scenario:bus-inspection', type: 'SimulationScenario', cellId: 'bus-inspection', label: 'Dual-Gantry Bus-Body Inspection Simulation', classification: DATA_CLASSIFICATIONS.SIMULATION },
]);

const DOC_NODES = Object.freeze([
  { id: 'doc:readme', type: 'Documentation', sourcePath: 'README.md', title: 'MATISSE README' },
  { id: 'doc:phase1', type: 'Documentation', sourcePath: 'docs/platform-engineering.md', title: 'Platform Engineering Report' },
  { id: 'doc:phase2', type: 'Documentation', sourcePath: 'docs/platform-phase-2.md', title: 'Phase 2 Spatial Engineering Report' },
  { id: 'doc:phase3', type: 'Documentation', sourcePath: 'docs/platform-phase-3.md', title: 'Phase 3 Historical Analytics Report' },
  { id: 'doc:phase4', type: 'Documentation', sourcePath: 'docs/platform-phase-4.md', title: 'Phase 4 Graphics & WebXR Report' },
]);

const SUPPORTING_CABINETS = Object.freeze([
  { id: 'cabinet:hall-racks', type: 'Cabinet', label: 'Hall Server Cabinets (2x14U instanced racks)', cellId: null },
  { id: 'cabinet:ifarlab-mini', type: 'Cabinet', label: 'IFARLAB Workcell Mini Control Cabinet (7U)', cellId: 'pick-place' },
]);

let cachedGraph = null;

/**
 * Builds the structured industrial knowledge graph directly from assetRegistry.js
 * and robotDetails.js without duplicating asset specifications.
 */
export function buildKnowledgeGraph() {
  if (cachedGraph) return cachedGraph;
  const nodes = new Map();
  const edges = [];

  const addNode = (node) => {
    nodes.set(node.id, node);
  };
  const addEdge = (from, relation, to) => {
    edges.push({ from, relation, to });
  };

  addNode({
    id: 'factory:matisse-ifarlab',
    type: 'Factory',
    label: 'MATISSE IFARLAB-EDIH Industrial Digital Twin Hall',
    tr: 'MATISSE IFARLAB-EDIH Endüstriyel Dijital İkiz Salonu',
    workcellCount: ASSET_CELLS.length,
    registeredAssetCount: ASSETS.length,
  });

  for (const src of TELEMETRY_SOURCES) addNode(src);
  for (const doc of DOC_NODES) addNode(doc);
  for (const model of ENGINEERING_MODELS) addNode(model);
  for (const ev of VALIDATION_EVIDENCE) {
    addNode(ev);
    addEdge('factory:matisse-ifarlab', 'hasValidationEvidence', ev.id);
  }
  for (const doc of DOC_NODES) {
    addEdge('factory:matisse-ifarlab', 'hasDocumentation', doc.id);
  }

  for (const cell of ASSET_CELLS) {
    const cellNodeId = `cell:${cell.id}`;
    addNode({
      id: cellNodeId,
      cellId: cell.id,
      type: 'Workcell',
      label: cell.label,
      tr: cell.tr,
      visualizationTarget: cell.shot,
      sceneObjects: cell.sceneObjects,
      assetIds: cell.assets.map((a) => a.id),
    });
    addEdge('factory:matisse-ifarlab', 'containsAsset', cellNodeId);
    addEdge(cellNodeId, 'belongsToWorkcell', 'factory:matisse-ifarlab');
    addEdge(cellNodeId, 'hasVisualizationTarget', `shot:${cell.shot}`);
    addNode({ id: `shot:${cell.shot}`, type: 'VisualizationTarget', shot: cell.shot });
  }

  for (const scenario of SCENARIOS) {
    addNode(scenario);
    const cellNodeId = `cell:${scenario.cellId}`;
    addEdge(cellNodeId, 'participatesInScenario', scenario.id);
    addEdge(scenario.id, 'hasDataClassification', `class:${scenario.classification}`);
    if (!nodes.has(`class:${scenario.classification}`)) {
      addNode({ id: `class:${scenario.classification}`, type: 'DataClassification', label: scenario.classification });
    }
  }

  for (const asset of ASSETS) {
    const assetNodeId = `asset:${asset.id}`;
    const cellNodeId = `cell:${asset.cellId}`;
    const classification = asset.source === 'physical'
      ? DATA_CLASSIFICATIONS.LIVE_TELEMETRY
      : DATA_CLASSIFICATIONS.SIMULATION;
    const robotMeta = ROBOTS[asset.id] || null;
    addNode({
      id: assetNodeId,
      assetId: asset.id,
      cellId: asset.cellId,
      type: ENTITY_TYPE_BY_ASSET_KIND[asset.kind] || 'IndustrialEquipment',
      kind: asset.kind,
      label: asset.label || asset.id,
      tr: asset.tr || null,
      maker: asset.maker || robotMeta?.maker || null,
      model: asset.model || null,
      source: asset.source,
      docs: asset.docs || null,
      visualizationTarget: asset.shot,
      classification,
    });
    addEdge(assetNodeId, 'belongsToWorkcell', cellNodeId);
    addEdge(cellNodeId, 'containsAsset', assetNodeId);
    addEdge(assetNodeId, 'hasTelemetrySource', asset.source === 'physical' ? 'source:mongo-sse' : 'source:local-simulation');
    addEdge(assetNodeId, 'participatesInScenario', `scenario:${asset.cellId}`);
    if (!nodes.has(`shot:${asset.shot}`)) {
      addNode({ id: `shot:${asset.shot}`, type: 'VisualizationTarget', shot: asset.shot });
    }
    addEdge(assetNodeId, 'hasVisualizationTarget', `shot:${asset.shot}`);
    if (!nodes.has(`class:${classification}`)) {
      addNode({ id: `class:${classification}`, type: 'DataClassification', label: classification });
    }
    addEdge(assetNodeId, 'hasDataClassification', `class:${classification}`);
    if (asset.docs) {
      addEdge(assetNodeId, 'hasDocumentation', 'doc:phase1');
    }
    if (asset.cellId === 'bus-inspection') {
      addEdge(assetNodeId, 'hasValidationEvidence', 'evidence-phase4-cad');
    }
    if (asset.source === 'physical') {
      addEdge(assetNodeId, 'hasValidationEvidence', 'evidence-phase3-atlas');
    }
  }

  for (const cab of SUPPORTING_CABINETS) {
    addNode(cab);
    const parent = cab.cellId ? `cell:${cab.cellId}` : 'factory:matisse-ifarlab';
    addEdge(cab.id, 'belongsToWorkcell', parent);
    addEdge(parent, 'containsAsset', cab.id);
    addEdge(cab.id, 'hasValidationEvidence', 'evidence-phase4-benchmarks');
  }

  for (const model of ENGINEERING_MODELS) {
    for (const assetId of model.assets) {
      if (nodes.has(`asset:${assetId}`)) {
        addEdge(`asset:${assetId}`, 'hasValidationEvidence', model.id);
      }
    }
  }

  cachedGraph = Object.freeze({
    nodes,
    edges: Object.freeze(edges),
    summary: Object.freeze({
      nodeCount: nodes.size,
      edgeCount: edges.length,
      workcellCount: ASSET_CELLS.length,
      assetCount: ASSETS.length,
    }),
  });
  return cachedGraph;
}

/** Validates referential integrity and asset-registry alignment of the knowledge graph. */
export function validateKnowledgeGraph(graph = buildKnowledgeGraph()) {
  const errors = [];
  for (const edge of graph.edges) {
    if (!graph.nodes.has(edge.from)) errors.push(`Missing edge.from node: ${edge.from}`);
    if (!graph.nodes.has(edge.to)) errors.push(`Missing edge.to node: ${edge.to}`);
  }
  for (const cell of ASSET_CELLS) {
    if (!graph.nodes.has(`cell:${cell.id}`)) errors.push(`Missing workcell node: cell:${cell.id}`);
  }
  for (const asset of ASSETS) {
    const id = `asset:${asset.id}`;
    if (!graph.nodes.has(id)) errors.push(`Missing asset node: ${id}`);
    const hasParent = graph.edges.some((e) => e.from === id && e.relation === 'belongsToWorkcell' && e.to === `cell:${asset.cellId}`);
    if (!hasParent) errors.push(`Asset ${id} missing belongsToWorkcell edge to cell:${asset.cellId}`);
  }
  return { ok: errors.length === 0, errors, ...graph.summary };
}

export function getAssetKnowledge(assetId) {
  const asset = ASSET_BY_ID[assetId];
  if (!asset) return null;
  const graph = buildKnowledgeGraph();
  const nodeId = `asset:${asset.id}`;
  const node = graph.nodes.get(nodeId);
  const cell = ASSET_CELL_BY_ID[asset.cellId];
  const robotDetails = ROBOTS[asset.id] || null;
  const relations = graph.edges
    .filter((edge) => edge.from === nodeId)
    .map((edge) => ({ relation: edge.relation, target: graph.nodes.get(edge.to) }));
  return {
    node,
    asset,
    workcell: cell,
    robotDetails,
    relations,
  };
}

export function getWorkcellKnowledge(cellId) {
  const cell = ASSET_CELL_BY_ID[cellId];
  if (!cell) return null;
  const graph = buildKnowledgeGraph();
  const nodeId = `cell:${cell.id}`;
  const scenario = SCENARIOS.find((s) => s.cellId === cell.id) || null;
  return {
    node: graph.nodes.get(nodeId),
    workcell: cell,
    scenario,
    assets: cell.assets.map((asset) => graph.nodes.get(`asset:${asset.id}`)),
  };
}
