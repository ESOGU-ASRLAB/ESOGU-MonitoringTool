import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from '../LanguageContext';
import ControlPanel from './ControlPanel';
import { buildDroneFleet, DRONE_FLEET, droneLetter } from './droneFleet';
import { feedCanvases } from './robotCameraRegistry';
import { droneTelemetryRows, MONITORED_ROBOT_BY_ID, TELEMETRY_ROWS } from './robotMonitoringCatalog';
import { clearTelemetry, publishTelemetry } from './robotTelemetry';

test('names drones alphabetically as Drone A, B, C according to fleet count', () => {
  expect(droneLetter(0)).toBe('A');
  expect(droneLetter(1)).toBe('B');
  expect(droneLetter(2)).toBe('C');
  expect(droneLetter(25)).toBe('Z');
  expect(droneLetter(26)).toBe('AA');

  const three = buildDroneFleet(
    [
      { center: [0, 0, 0], radius: 1, height: 3, speed: 0.3, phase: 0, tilt: 0 },
      { center: [5, 0, 0], radius: 1, height: 4, speed: 0.3, phase: 1, tilt: 0 },
    ],
    [{ height: 6, minZ: -19, scale: 0.09, wait: [0, 0] }],
  );
  expect(three.map((drone) => [drone.id, drone.name, drone.kind])).toEqual([
    ['drone-a', 'Drone A', 'patrol'],
    ['drone-b', 'Drone B', 'patrol'],
    ['drone-c', 'Drone C', 'escort'],
  ]);

  const rows = droneTelemetryRows(three);
  expect(rows.map((row) => [row.key, row.name])).toEqual([
    ['drone-a', 'Drone A'],
    ['drone-b', 'Drone B'],
    ['drone-c', 'Drone C'],
  ]);
  expect(rows[0].axes).toEqual(['X', 'Y', 'Z', 'RX', 'RY', 'RZ']);
  expect(rows[0].units).toEqual(['m', 'm', 'm', '°', '°', '°']);
});

test('ControlPanel renders every active drone with sensor sparkline and camera feed', () => {
  const previousAct = global.IS_REACT_ACT_ENVIRONMENT;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();

  const container = document.createElement('div');
  const root = createRoot(container);
  document.body.appendChild(container);

  try {
    expect(TELEMETRY_ROWS.slice(-DRONE_FLEET.length).map((row) => row.name)).toEqual(
      DRONE_FLEET.map((drone) => drone.name),
    );
    for (const drone of DRONE_FLEET) {
      expect(MONITORED_ROBOT_BY_ID[drone.id].name).toBe(drone.name);
    }

    act(() => {
      root.render(
        <LanguageProvider>
          <ControlPanel
            onManualChange={() => {}}
            assetExplorer={{}}
            selectedRobot="ur10e"
            setSelectedRobot={() => {}}
            jointAngles={[0, 0, 0, 0, 0, 0]}
            setJointAngles={() => {}}
            kawasakiAngles={[0, 0, 0, 0, 0, 0]}
            setKawasakiAngles={() => {}}
            railPosition={0}
            setRailPosition={() => {}}
            agvRailPosition={0}
            setAgvRailPosition={() => {}}
            animate
            gripperOpen={0.5}
            setGripperOpen={() => {}}
            showFactory
            setShowFactory={() => {}}
            gantryAxes={{ robot1: [0, 0, 0, 0, 0], robot2: [0, 0, 0, 0, 0] }}
            setGantryAxes={() => {}}
          />
        </LanguageProvider>,
      );
    });

    const buttons = [...container.querySelectorAll('.telemetry-robot-head')];
    const droneAButton = buttons.find((btn) => btn.textContent.includes('Drone A'));
    const droneBButton = buttons.find((btn) => btn.textContent.includes('Drone B'));
    expect(droneAButton).toBeTruthy();
    expect(droneBButton).toBeTruthy();

    act(() => {
      publishTelemetry('drone-a', [-13.1, 5.2, 10.9, -4.0, 42.5, 1.2]);
      jest.advanceTimersByTime(125);
      publishTelemetry('drone-a', [-13.2, 5.3, 11.0, -4.0, 45.0, 1.5]);
      jest.advanceTimersByTime(125);
    });

    act(() => droneAButton.click());
    const body = container.querySelector('#telemetry-drone-a-axes');
    expect(body.hidden).toBe(false);
    expect(body.textContent).toContain('X');
    expect(body.textContent).toContain('-13.2m');
    expect(body.textContent).toContain('RY');
    expect(body.textContent).toContain('45.0°');
    expect(body.querySelectorAll('polyline.telemetry-spark-line').length).toBeGreaterThan(0);
    expect(body.querySelector('.telemetry-feed canvas')).not.toBeNull();
    expect(feedCanvases.has('drone-a')).toBe(true);
  } finally {
    act(() => root.unmount());
    container.remove();
    jest.useRealTimers();
    global.IS_REACT_ACT_ENVIRONMENT = previousAct;
    clearTelemetry();
    feedCanvases.clear();
  }
});
