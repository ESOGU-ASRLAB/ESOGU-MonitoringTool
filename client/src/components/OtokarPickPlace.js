import React, { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import UR10eRobot from './UR10eRobot';
import KawasakiRobot from './KawasakiRobot';
import UR10eMount from './UR10eMount';
import AGVBase from './AGVBase';
import EnvironmentElements from './EnvironmentElements';
import { IfarlabCabinet } from './ServerCabinets';
import { OTOKAR_PICK_OFFSET } from './cellLayout';
import { latestJointStates, subscribeJointStates } from './telemetryStream';
import { MONITORING_HOME, monitoringPose } from './historyPresentation';

const ReplayTrajectory = lazy(() => import(/* webpackChunkName: "history-trajectory" */ './history/ReplayTrajectory'));
const { jointAngles, kawasakiAngles, railPosition, agvRailPosition } = MONITORING_HOME;

// The only UR/Kawasaki pair driven by MongoDB joint telemetry. No task
// controller or synthetic motion is mounted in this station.
export default function OtokarPickPlace({ preview, urToolRef, kawToolRef,
  historyPresentation, trajectory }) {
  const urCarriage = useRef(null);
  const kawCarriage = useRef(null);
  const urJoints = useRef(null);
  const kawJoints = useRef(null);
  const urDrive = useRef(jointAngles);
  const kawDrive = useRef(kawasakiAngles);
  const isUr = trajectory?.robotId === 'ur10e';
  useLayoutEffect(() => {
    const apply = () => {
      const sample = historyPresentation.read();
      const live = latestJointStates();
      const ur = monitoringPose('ur10e', {
        joints: preview?.jointAngles ?? live?.ur10e ?? jointAngles,
        rail: preview?.railPosition ?? live?.ur10eRail ?? railPosition,
      }, sample);
      const kaw = monitoringPose('kawasaki', {
        joints: preview?.kawasakiAngles ?? live?.kawasaki ?? kawasakiAngles,
        rail: preview?.agvRailPosition ?? live?.agvRail ?? agvRailPosition,
      }, sample);
      urDrive.current = ur.joints;
      kawDrive.current = kaw.joints;
      urCarriage.current.position.z = -ur.rail;
      urCarriage.current.visible = ur.visible;
      kawCarriage.current.position.z = -kaw.rail;
      kawCarriage.current.visible = kaw.visible;
    };
    apply();
    const stopLive = subscribeJointStates(() => {
      if (!preview && !historyPresentation.read()) apply();
    });
    const stopReplay = historyPresentation.subscribe(apply);
    return () => { stopLive(); stopReplay(); };
  }, [preview, historyPresentation]);
  return <group name="cell-monitoring" position={OTOKAR_PICK_OFFSET}>
    <group ref={urCarriage} name="live-ur10e" userData={{ collisionRail: true }} position={[-.147, .58635, -railPosition]}>
      <UR10eMount />
      <UR10eRobot driveRef={urDrive} toolRef={urToolRef} jointsRef={urJoints} telemetryId="ur10e" reportTelemetry={false} />
    </group>
    <group ref={kawCarriage} name="live-kawasaki" userData={{ collisionRail: true }} position={[-2.301949, .17, -agvRailPosition]} rotation={[0, Math.PI / 2, 0]}>
      <group name="live-kawasaki-agv"><AGVBase /></group>
      <group position={[.001, .263, .26]} rotation={[0, Math.PI, 0]}>
        <KawasakiRobot driveRef={kawDrive} toolRef={kawToolRef} jointsRef={kawJoints} telemetryId="kawasaki" reportTelemetry={false} />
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
