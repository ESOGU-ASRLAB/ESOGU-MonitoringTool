import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { AgXToneMapping } from 'three';
import './setupGltf';
import Scene from './Scene';
import Factory from './Factory';
import OtokarPickPlace from './OtokarPickPlace';
import OtokarCell from './OtokarCell';
import BodyInspection from './BodyInspection';
import { IfarlabCellCopies } from './IfarlabCellCopy';
import Drones from './Drones';
import RobotCameraFeeds from './RobotCameraFeeds';
import { FactoryAnimationClock } from './FactoryRenderLifecycle';
import { createHistoryPresentation } from './historyPresentation';
import { OTOKAR_DEMO_SPEED } from './otokarAxes';
import { clearTelemetry } from './robotTelemetry';

export default function RobotMonitoringScene() {
  const urTool = useRef(null);
  const kawasakiTool = useRef(null);
  const [historyPresentation] = useState(createHistoryPresentation);
  useEffect(() => clearTelemetry, []);

  return (
    <div className="data-center-renderer" aria-hidden="true">
      <Canvas dpr={1} gl={{ antialias: false, toneMapping: AgXToneMapping }}>
        <FactoryAnimationClock />
        <Scene interior castShadows={false} shafts={false}>
          <Factory compactTextures />
          <Suspense fallback={null}>
            <OtokarPickPlace urToolRef={urTool} kawToolRef={kawasakiTool} historyPresentation={historyPresentation} />
          </Suspense>
          <IfarlabCellCopies active />
          <Suspense fallback={null}>
            <OtokarCell lodMode="vr" animate animationSpeed={OTOKAR_DEMO_SPEED} />
            <BodyInspection active />
          </Suspense>
          <Drones />
        </Scene>
        {/* Positive frame priority keeps the robot simulation ticking while rendering only camera previews. */}
        <RobotCameraFeeds ur={{ toolRef: urTool }} kawasaki={{ toolRef: kawasakiTool }} offscreenOnly />
      </Canvas>
    </div>
  );
}
