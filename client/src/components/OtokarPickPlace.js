import React, { lazy, Suspense, useRef, useSyncExternalStore } from 'react';
import UR10eRobot from './UR10eRobot';
import KawasakiRobot from './KawasakiRobot';
import UR10eMount from './UR10eMount';
import AGVBase from './AGVBase';
import EnvironmentElements from './EnvironmentElements';
import { IfarlabCabinet } from './ServerCabinets';
import { OTOKAR_PICK_OFFSET } from './cellLayout';
import { monitoringPose } from './historyPresentation';

const ReplayTrajectory = lazy(() => import(/* webpackChunkName: "history-trajectory" */ './history/ReplayTrajectory'));

// The only UR/Kawasaki pair driven by MongoDB joint telemetry. No task
// controller or synthetic motion is mounted in this station.
export default function OtokarPickPlace({ jointAngles, kawasakiAngles, railPosition, agvRailPosition, urToolRef, kawToolRef,
  historyPresentation, trajectory }) {
  const sample = useSyncExternalStore(historyPresentation.subscribe, historyPresentation.read);
  const ur = monitoringPose('ur10e', { joints: jointAngles, rail: railPosition }, sample);
  const kawasaki = monitoringPose('kawasaki', { joints: kawasakiAngles, rail: agvRailPosition }, sample);
  const urCarriage = useRef(null);
  const kawCarriage = useRef(null);
  const urJoints = useRef(null);
  const kawJoints = useRef(null);
  const isUr = trajectory?.robotId === 'ur10e';
  return <group name="cell-monitoring" position={OTOKAR_PICK_OFFSET}>
    <group ref={urCarriage} name="live-ur10e" position={[-.147, .58635, -ur.rail]} visible={ur.visible}>
      <UR10eMount />
      <UR10eRobot jointAngles={ur.joints} toolRef={urToolRef} jointsRef={urJoints} telemetryId="ur10e" reportTelemetry={!sample} />
    </group>
    <group ref={kawCarriage} name="live-kawasaki" position={[-2.301949, .17, -kawasaki.rail]} rotation={[0, Math.PI / 2, 0]} visible={kawasaki.visible}>
      <group name="live-kawasaki-agv"><AGVBase /></group>
      <group position={[.001, .263, .26]} rotation={[0, Math.PI, 0]}>
        <KawasakiRobot jointAngles={kawasaki.joints} toolRef={kawToolRef} jointsRef={kawJoints} telemetryId="kawasaki" reportTelemetry={!sample} />
      </group>
    </group>
    <EnvironmentElements />
    <IfarlabCabinet />
    {trajectory && <Suspense fallback={null}>
      <ReplayTrajectory key={trajectory.robotId} {...trajectory} presentation={historyPresentation}
        carriageRef={isUr ? urCarriage : kawCarriage} toolRef={isUr ? urToolRef : kawToolRef} jointsRef={isUr ? urJoints : kawJoints} />
    </Suspense>}
  </group>;
}
