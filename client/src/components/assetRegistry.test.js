import { Group, Scene } from 'three';
import { ASSETS, ASSET_BY_ID, ASSET_CELLS, assetName, findAssets, PRIMARY_ROBOT_TARGETS } from './assetRegistry';
import { GUIDE_SHOTS } from './guide/guideShots';

test('registry has unique stable IDs, bilingual labels, camera shots and physical robot boundaries', () => {
  expect(new Set(ASSETS.map(({ id }) => id)).size).toBe(ASSETS.length);
  expect(ASSET_CELLS).toHaveLength(6);
  for (const asset of ASSETS) {
    expect(assetName(asset, 'en')).toBeTruthy();
    expect(assetName(asset, 'tr')).toBeTruthy();
    expect(GUIDE_SHOTS[asset.shot]).toBeDefined();
  }
  expect(PRIMARY_ROBOT_TARGETS.filter((asset) => asset.source === 'physical').map(({ id }) => id)).toEqual(['ur10e', 'kawasaki']);
  expect(findAssets('KONVEYÖR', 'conveyor', 'tr').flatMap(({ assets }) => assets).map(({ id }) => id)).toEqual(['monitoring-conveyor', 'pick-conveyor']);
  expect(findAssets('nonsuch', '', 'en')).toEqual([]);
});

test('resolver keeps identical conveyor names scoped to their registered cell', () => {
  const scene = new Scene();
  const makeCell = (name) => {
    const cell = new Group();
    const conveyor = new Group();
    cell.name = name;
    conveyor.name = 'cell-conveyor';
    cell.add(conveyor);
    scene.add(cell);
    return conveyor;
  };
  const monitoring = makeCell('cell-monitoring');
  const demonstration = makeCell('cell-pickPlace');
  expect(ASSET_BY_ID['monitoring-conveyor'].resolve(scene)).toBe(monitoring);
  expect(ASSET_BY_ID['pick-conveyor'].resolve(scene)).toBe(demonstration);
});
