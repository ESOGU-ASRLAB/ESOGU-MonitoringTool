import { ROBOTS } from './robotDetails.js';
import { GUIDE_DETAILS, guideSubject } from './guide/guideShots.js';
import { guideShotLabel } from './guide/guideLanguage.js';
import { markStartup } from './startupTiming.js';

markStartup('registry-start');
const named = (name, part) => (scene) => {
  const node = scene.getObjectByName(name);
  return part ? node?.getObjectByName(part) : node;
};

const cell = (id, label, tr, shot, object, assets) => ({ id, label, tr, shot, object, assets });
const asset = (id, kind, object, shot, options = {}) => ({
  id, kind, shot, resolve: typeof object === 'function' ? object : named(object),
  source: 'simulation', ...options,
});

const robot = (id, object, shot, label) => asset(id, 'robot', object, shot, {
  label: label ?? ROBOTS[id]?.name,
  maker: ROBOTS[id]?.maker ?? (id.includes('ur10e') ? 'Universal Robots' : 'Kawasaki Robotics'),
  docs: ROBOTS[id]?.docs ?? (id.includes('ur10e') ? '/docs#ur10e' : '/docs#kawasaki'),
  source: ROBOTS[id]?.streamed ? 'physical' : 'simulation',
  model: id.includes('ur10e') ? 'UR10e' : 'RS005L',
});
const equipment = (id, kind) => asset(id, kind, (scene) => guideSubject(scene, id), id, { guideTool: true });
const cells = [
  cell('monitoring', 'Live monitoring', 'Canlı izleme', 'monitoring', 'cell-monitoring', [
    robot('ur10e', 'live-ur10e', 'monitoringGripper'),
    robot('kawasaki', 'live-kawasaki', 'monitoringKawasaki'),
    asset('monitoring-agv', 'agv', 'live-kawasaki-agv', 'monitoringKawasaki', { label: 'OTA AGV', source: 'physical', docs: '/docs#kawasaki' }),
    asset('monitoring-conveyor', 'conveyor', named('cell-monitoring', 'cell-conveyor'), 'monitoring', { label: 'Conveyor', tr: 'Konveyör' }),
  ]),
  cell('pick-place', 'Pick & place', 'Al ve yerleştir', 'pickPlace', 'cell-pickPlace', [
    robot('demo-ur10e', 'demo-ur10e', 'ur10e', 'UR10e · 01'),
    robot('demo-kawasaki', 'demo-kawasaki', 'kawasaki', 'Kawasaki RS005L · 01'),
    equipment('robotGripper', 'tool'),
    equipment('robotVisionary', 'camera'),
    asset('pick-conveyor', 'conveyor', named('cell-pickPlace', 'cell-conveyor'), 'conveyor', { label: 'Conveyor', tr: 'Konveyör' }),
  ]),
  cell('screwdriving', 'Screwdriving', 'Vidalama', 'screwdriving', 'cell-screwdriving', [
    robot('ur10e-02', 'ur10e-screwdriving', 'screwdriving', 'UR10e · 02'),
    robot('kawasaki-02', 'kawasaki-screwdriving', 'screwdrivingRear', 'Kawasaki RS005L · 02'),
    equipment('screwdriver', 'tool'),
  ]),
  cell('dual-inspection', 'Two-sided inspection', 'Çift taraflı kontrol', 'inspection', 'cell-inspection', [
    robot('ur10e-03', 'ur10e-inspection', 'inspection', 'UR10e · 03'),
    robot('kawasaki-03', 'kawasaki-inspection', 'inspectionRear', 'Kawasaki RS005L · 03'),
    equipment('inspectionTool', 'camera'),
    equipment('inspectionOtherTool', 'camera'),
  ]),
  cell('door-assembly', 'Door assembly', 'Kapı montajı', 'door', 'cell-door', [
    robot('ur10e-04', 'ur10e-door', 'door', 'UR10e · 04'),
    robot('kawasaki-04', 'kawasaki-door', 'doorRear', 'Kawasaki RS005L · 04'),
    equipment('assemblyTool', 'tool'),
    equipment('assemblyOtherTool', 'camera'),
  ]),
  cell('bus-inspection', 'Bus inspection', 'Otobüs kontrolü', 'busInspection', 'inspection-bus-body', [
    asset('robot1', 'gantry', named('robot1-cad-frame', 'axis-1-carriage'), 'underbody', { label: ROBOTS.robot1.name, maker: ROBOTS.robot1.maker, docs: ROBOTS.robot1.docs }),
    asset('robot2', 'gantry', named('robot2-cad-frame', 'axis-1-carriage'), 'roof', { label: ROBOTS.robot2.name, maker: ROBOTS.robot2.maker, docs: ROBOTS.robot2.docs }),
    asset('r1-camera', 'camera', (scene) => guideSubject(scene, 'underbodyHead'), 'underbodyHead', { label: 'R1 camera head', tr: 'R1 kamera başlığı' }),
    asset('r2-camera', 'camera', (scene) => guideSubject(scene, 'roofHead'), 'roofHead', { label: 'R2 camera head', tr: 'R2 kamera başlığı' }),
  ]),
];

export const ASSET_CELLS = cells.map(({ assets, ...group }) => ({
  ...group,
  sceneObjects: group.id === 'bus-inspection' ? [group.object, 'robot1-cad-frame', 'robot2-cad-frame'] : [group.object],
  assets: assets.map((item) => ({ ...item, cellId: group.id })),
}));
export const ASSETS = ASSET_CELLS.flatMap((group) => group.assets);
export const ASSET_BY_ID = Object.fromEntries(ASSETS.map((item) => [item.id, item]));
export const ASSET_CELL_BY_ID = Object.fromEntries(ASSET_CELLS.map((item) => [item.id, item]));
export const PRIMARY_ROBOT_TARGETS = ['ur10e', 'kawasaki', 'robot1', 'robot2'].map((id) => ASSET_BY_ID[id]);
export const FACTORY_ASSET_PICK_TARGETS = ASSETS.filter(({ kind, guideTool, id }) =>
  guideTool || (kind === 'robot' && !ROBOTS[id]));
markStartup('registry-ready');

export const assetName = (item, language) => item.guideTool
  ? guideShotLabel(item.shot, language, GUIDE_DETAILS[item.shot].label)
  : (language === 'tr' && item.tr) || item.label;

export const categoryLabel = (kind, language) => ({
  robot: ['Robot', 'Robot'], gantry: ['Gantry', 'Portal'], agv: ['AGV', 'AGV'],
  conveyor: ['Conveyor', 'Konveyör'], camera: ['Camera', 'Kamera'], tool: ['Tool', 'Takım'],
}[kind]?.[language === 'tr' ? 1 : 0] ?? kind);

export function findAssets(query, kind, language) {
  const needle = query.trim().toLocaleLowerCase(language);
  return ASSET_CELLS.map((group) => ({
    ...group,
    assets: group.assets.filter((item) => (!kind || item.kind === kind) &&
      `${assetName(item, language)} ${item.id} ${item.maker ?? ''} ${group.label} ${group.tr}`.toLocaleLowerCase(language).includes(needle)),
  })).filter((group) => group.assets.length);
}
