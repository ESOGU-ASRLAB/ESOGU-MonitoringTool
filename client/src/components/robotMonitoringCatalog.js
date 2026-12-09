import { CELL_SCENARIOS } from './cellScenarios';
import { DRONE_FLEET } from './droneFleet';

const JOINTS = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];
const GANTRY_AXES = ['Z', 'Y', 'X', 'AX', 'AZ'];
const GANTRY_UNITS = ['mm', 'mm', 'mm', '°', '°'];
const DRONE_AXES = ['X', 'Y', 'Z', 'RX', 'RY', 'RZ'];
const DRONE_UNITS = ['m', 'm', 'm', '°', '°', '°'];

function arm(brand, number) {
  const tag = number ? ` ${String(number).padStart(2, '0')}` : '';
  const ur = brand === 'ur10e';
  return {
    key: brand + tag.replace(' ', '-'), logo: brand,
    name: (ur ? 'UR10e' : 'Kawasaki') + tag,
    meta: ur ? '6-DOF on rail' : '6-DOF on AGV',
    metaTr: ur ? 'Ray üzerinde 6 eksen' : 'AGV üzerinde 6 eksen',
    axes: JOINTS, unit: '°', digits: 0,
  };
}

export function droneTelemetryRows(fleet = DRONE_FLEET) {
  return fleet.map(({ id, name, meta, metaTr }) => ({
    key: id, name, meta, metaTr,
    axes: DRONE_AXES, units: DRONE_UNITS, digits: 1,
  }));
}

export const TELEMETRY_ROWS = [
  arm('ur10e'), arm('kawasaki'),
  ...[1, 2].map((number) => ({
    key: `robot${number}`, name: `R${number}`, meta: '5-axis gantry', metaTr: '5 eksenli portal',
    axes: GANTRY_AXES, units: GANTRY_UNITS, digits: 0,
  })),
  ...Object.values(CELL_SCENARIOS).filter(({ number }) => number > 1)
    .sort((a, b) => a.number - b.number)
    .flatMap(({ number }) => [arm('ur10e', number), arm('kawasaki', number)]),
  ...droneTelemetryRows(),
];

export const MONITORED_ROBOT_BY_ID = Object.fromEntries(TELEMETRY_ROWS.map((robot) => [robot.key, robot]));
export const monitoredRobotName = (robot) => robot.key === 'kawasaki' ? 'Kawasaki RS005L' : robot.name;
export const monitoredAxisUnit = (robot, index) => robot.units?.[index] ?? robot.unit;
