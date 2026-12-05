import React, { Suspense, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils';
import * as THREE from 'three';
import { useClearcoat } from './realismContext';
import { SURFACE_FINISH } from './scenePalette';
import { addCadSurfaceUvs, brushedGrain, matteGrain } from './surfaceGrain';

const ROOT = process.env.PUBLIC_URL + '/new_usecase';
const doorGeometries = new WeakMap();

function smoothPanel(source) {
  if (!doorGeometries.has(source)) {
    // Three's weld buckets are 1 cm at metre scale. Shrink the buckets
    // for this CAD so nearby seams keep their own vertex normals.
    const scaled = source.clone().scale(100, 100, 100);
    const panel = toCreasedNormals(scaled, Math.PI / 5);
    panel.setAttribute('position', source.getAttribute('position'));
    panel.boundingBox = null;
    panel.boundingSphere = null;
    doorGeometries.set(source, panel);
  }
  return doorGeometries.get(source);
}

function Part({ file, obstacle, color, metalness = 0.55, roughness = 0.42, door = false }) {
  const source = useLoader(STLLoader, `${ROOT}/${file}`);
  const clearcoat = useClearcoat();
  const geometry = useMemo(() => {
    const geo = door ? smoothPanel(source) : source;
    addCadSurfaceUvs(geo, 3.2);
    return geo;
  }, [door, source]);
  const grain = door ? matteGrain : brushedGrain;
  return (
    // A door leaf is tagged so the inspection cameras (DualDoorInspectionTasks)
    // can find its real surface.
    <mesh geometry={geometry} castShadow receiveShadow userData={{ doorSurface: door, collisionObstacle: obstacle }}>
      {door && clearcoat
        ? <meshPhysicalMaterial {...SURFACE_FINISH.stampedPanel} roughnessMap={grain} side={THREE.DoubleSide} />
        : <meshStandardMaterial color={door ? SURFACE_FINISH.stampedPanel.color : color}
            metalness={door ? SURFACE_FINISH.stampedPanel.metalness : metalness}
            roughness={door ? SURFACE_FINISH.stampedPanel.roughness : roughness}
            roughnessMap={grain} side={THREE.DoubleSide} />}
    </mesh>
  );
}

// The three CAD parts share one metre-scale, Z-up frame. The two door leaves
// meet at local y=1.31; their -x side faces the Kawasaki's inspection rail.
export default function WindowPlatform({ name }) {
  return (
    <group name={name} rotation={[-Math.PI / 2, 0, 0]}>
      <Suspense fallback={null}>
        <Part file="platform.stl" obstacle="door-stand" color="#aeb8bf" />
        <Part file="windowlessdoor.optimized.stl" obstacle="solid-door" color="#d9e0e4" metalness={0.32} door />
        <Part file="windowdoor.optimized.stl" obstacle="window-door" color="#b9d1da" metalness={0.28} roughness={0.28} door />
      </Suspense>
    </group>
  );
}
