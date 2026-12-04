import React, { useLayoutEffect, useMemo, useRef, Suspense } from 'react';
import { useLoader } from '@react-three/fiber';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader';
import * as THREE from 'three';
import { ACCENT, METAL, POLYMER, SURFACE_FINISH } from './scenePalette';
import { useClearcoat } from './realismContext';
import ContactShadow from './ContactShadow';
import { addCadSurfaceUvs, brushedGrain, matteGrain } from './surfaceGrain';

/*
 * OTA mobile base (AGV) that carries the Kawasaki RS005L arm.
 * Geometry + joint offsets taken from mobile_manipulator_description's
 * ota_base.xacro / ota_wheel.xacro / ota_caster.xacro (all in the AGV's
 * own base_link frame, meters, Z-up -- same "-90 X" conversion as the
 * arm components).
 */

const MM_TO_M = [0.001, 0.001, 0.001];
const BASE = process.env.PUBLIC_URL + '/meshes/ota';
// Gövde: Endüstriyel toz boyalı metal (Daha canlı renk, dengeli yansıma)
// Hazard amber, not #b55400 at metalness 0.7. An AGV shell is painted sheet,
// so it is dielectric; and the old orange was the most saturated thing in the
// hall, which made a support vehicle the loudest object in every shot. Amber
// is the accent this machine is entitled to, at a value that reads as pigment
// under factory light rather than as a warning light.
const BODY = { ...ACCENT.hazardAmber }; 
// Not: meshPhysicalMaterial kullanıyorsanız "clearcoat: 0.3" eklenebilir.

// Ana Tekerlek: Endüstriyel kauçuk (Metalik değildir, ışığı yutar)
const WHEEL = { ...POLYMER.rubber };

// Sarhoş Tekerlek (Caster) Donanımı: Galvanizli/Döküm çelik
const CASTER = { ...METAL.machined };

const CASTER_GEO = new THREE.CylinderGeometry(0.05, 0.05, 0.07, 12);
const CASTER_MAT = new THREE.MeshStandardMaterial({ color: CASTER.color, metalness: CASTER.metalness, roughness: CASTER.roughness, roughnessMap: brushedGrain });
const CASTER_POSITIONS = [
  [0.37, -0.22, -0.048],
  [0.37, 0.22, -0.048],
  [-0.37, -0.22, -0.048],
  [-0.37, 0.22, -0.048],
];

function StlMesh({ url, position, rotation, material, castShadow = true, receiveShadow = true }) {
  const geometry = useLoader(STLLoader, url);
  const clearcoat = useClearcoat();
  const prepared = useMemo(() => {
    if (!geometry.userData.__stlPrepared) {
      if (!geometry.attributes?.normal) geometry.computeVertexNormals();
      geometry.userData.__stlPrepared = true;
    }
    addCadSurfaceUvs(geometry, 0.008);
    return geometry;
  }, [geometry]);

  return (
    <mesh
      geometry={prepared}
      scale={MM_TO_M}
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {clearcoat && material === BODY
        ? <meshPhysicalMaterial {...material} {...SURFACE_FINISH.robotCoat} roughnessMap={matteGrain} side={THREE.DoubleSide} />
        : <meshStandardMaterial {...material} roughnessMap={matteGrain} side={THREE.DoubleSide} />}
    </mesh>
  );
}

function Casters() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const matrix = new THREE.Matrix4();
    CASTER_POSITIONS.forEach(([x, y, z], i) => {
      matrix.makeTranslation(x, y, z);
      ref.current.setMatrixAt(i, matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingBox();
    ref.current.computeBoundingSphere();
  }, []);
  return <instancedMesh ref={ref} args={[CASTER_GEO, CASTER_MAT, CASTER_POSITIONS.length]} receiveShadow dispose={null} />;
}

export default function AGVBase() {
  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <Suspense fallback={null}>
        <StlMesh url={`${BASE}/OTA-v0.7.stl`} position={[-0.1, 0, -0.1625]} material={BODY} />
        <StlMesh url={`${BASE}/AnaTeker.stl`} position={[0, -0.3, -0.06]} rotation={[0, 0, Math.PI / 2]} material={WHEEL} castShadow={false} />
        <StlMesh url={`${BASE}/AnaTeker.stl`} position={[0, 0.3, -0.06]} rotation={[0, 0, Math.PI / 2]} material={WHEEL} castShadow={false} />
      </Suspense>
      <Casters />
      <ContactShadow position={[-0.1, 0, -0.158]} rotation={[0, 0, 0]} size={[1.12, 0.84]} opacity={0.42} />
    </group>
  );
}
