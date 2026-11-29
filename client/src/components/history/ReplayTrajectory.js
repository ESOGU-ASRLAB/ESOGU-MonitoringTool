import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createTcpProjector, trajectoryData } from './tcpModel';

export default function ReplayTrajectory({ robotId, samples, carriageRef, toolRef, jointsRef, presentation }) {
  const replaySample = useSyncExternalStore(presentation.subscribe, presentation.read);
  const [project, setProject] = useState(null);
  useEffect(() => {
    let frame;
    const check = () => {
      const projector = createTcpProjector(robotId, carriageRef.current, toolRef.current, jointsRef.current);
      if (projector) setProject(() => projector);
      else frame = requestAnimationFrame(check);
    };
    check();
    return () => cancelAnimationFrame(frame);
  }, [robotId, carriageRef, toolRef, jointsRef]);
  const data = useMemo(() => project ? trajectoryData(samples, project) : null, [samples, project]);
  if (!data) return null;
  const current = project(replaySample);
  return <group name="history-tcp-trajectory">
    <lineSegments>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[data.segments, 3]} /></bufferGeometry>
      <lineBasicMaterial color="#2681f5" />
    </lineSegments>
    <points userData={{ sourceTimes: data.points.map(({ time }) => time) }}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[data.vertices, 3]} /></bufferGeometry>
      <pointsMaterial color="#75bbff" size={0.035} />
    </points>
    {current && <mesh name="history-tcp-current" position={current} userData={{ time: replaySample.sourceTimestamp }}>
      <sphereGeometry args={[0.045, 10, 8]} /><meshBasicMaterial color="#bc50e2" />
    </mesh>}
  </group>;
}
