import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useRealism } from './realismContext';
import { WORKER_URL } from './Worker';
import { IFARLAB_COPY_OFFSET, IFARLAB_INSPECTION_OFFSET } from './cellLayout';
import { brushedGrain, matteGrain } from './surfaceGrain';

/*
 * Plant services and workwear, under the realistic look only (Realism.js).
 *
 * CABLE TRAYS. Power and data reach a robot cell from above: a galvanised
 * ladder tray runs over each row of cells, hung from the roof steel on
 * threaded rods, and drops a cable bundle down to each cell's controller
 * cabinet (ServerCabinets.js: cell-local x -1.284, z 1.0, 1.1 m tall). The
 * trays stop short of the bus corridor at the west end (x 1.41) and of the
 * racking at the east wall (x 14.97), and stay above the tallest machine in
 * the cells (~2 m) and below the racking's top (4.92 m).
 *
 * Only the back (north) row is fed from above. A drop to the front row's
 * cabinets would hang straight down the middle of the opening view, so those
 * cells are fed through the floor, as their cabinets' floor cables already show.
 */
const TRAY = { height: 4.2, width: 0.4, side: 0.1, x0: 3.0, x1: 14.6, rung: 0.3 };
const CABINET = { x: -1.284, z: 1.0, top: 1.1 };
const CELLS = [IFARLAB_COPY_OFFSET, IFARLAB_INSPECTION_OFFSET];
const ROWS = [...new Set(CELLS.map((offset) => offset[2] + CABINET.z))];
// The roof's underside over x (DigitalTwin's ROOF_PROFILE), less the purlins.
const ROOF = [[0, 10.07], [4.05, 9.88], [7.6, 9.4], [10.48, 8.83], [13.55, 8.0], [16.27, 6.98]];
function roofAt(x) {
  const ax = Math.abs(x);
  for (let i = 1; i < ROOF.length; i += 1) {
    const [x1, y1] = ROOF[i];
    if (ax <= x1) {
      const [x0, y0] = ROOF[i - 1];
      return y0 + ((ax - x0) / (x1 - x0)) * (y1 - y0) - 0.45;
    }
  }
  return ROOF[ROOF.length - 1][1] - 0.45;
}

const galvanised = new THREE.MeshStandardMaterial({ color: '#a3aaae', metalness: 0.78, roughness: 0.42, roughnessMap: brushedGrain });
const rod = new THREE.MeshStandardMaterial({ color: '#7d8488', metalness: 0.82, roughness: 0.38, roughnessMap: brushedGrain });
const cable = new THREE.MeshStandardMaterial({ color: '#1d2125', metalness: 0, roughness: 0.64, roughnessMap: matteGrain });
const junction = new THREE.MeshStandardMaterial({ color: '#c9ccc9', metalness: 0.04, roughness: 0.52, roughnessMap: matteGrain });

const UNIT_ROD_GEO = new THREE.CylinderGeometry(0.006, 0.006, 1, 6);
const TRAPEZE_GEO = new THREE.BoxGeometry(0.04, 0.04, TRAY.width + 0.12);
const RUNG_GEO = new THREE.BoxGeometry(0.025, 0.012, TRAY.width);
const RAIL_GEO = new THREE.BoxGeometry(TRAY.x1 - TRAY.x0, TRAY.side, 0.012);
const DROP_CABLE_GEO = new THREE.CylinderGeometry(0.012, 0.012, TRAY.height - TRAY.side / 2 - CABINET.top, 8);
const JUNCTION_GEO = new THREE.BoxGeometry(0.16, 0.12, 0.1);

export function CableTrays() {
  const realistic = useRealism();
  const railRef = useRef(null);
  const rungRef = useRef(null);
  const rodRef = useRef(null);
  const trapezeRef = useRef(null);
  const cableRef = useRef(null);
  const junctionRef = useRef(null);

  const layout = useMemo(() => {
    const rows = ROWS.map((z) => z - 0.05);
    const rungCountPerRow = Math.floor((TRAY.x1 - TRAY.x0) / TRAY.rung);
    const hangerXs = [];
    for (let x = TRAY.x0 + 0.6; x < TRAY.x1; x += 2.4) hangerXs.push(x);
    return { rows, rungCountPerRow, hangerXs };
  }, []);

  useLayoutEffect(() => {
    if (!realistic) return;
    const dummy = new THREE.Object3D();
    const cx = (TRAY.x0 + TRAY.x1) / 2;
    let railIdx = 0;
    let rungIdx = 0;
    let rodIdx = 0;
    let trapIdx = 0;
    for (const z of layout.rows) {
      dummy.scale.set(1, 1, 1);
      for (const side of [-1, 1]) {
        dummy.position.set(cx, TRAY.height, z + side * TRAY.width / 2);
        dummy.updateMatrix();
        railRef.current.setMatrixAt(railIdx++, dummy.matrix);
      }
      for (let i = 0; i < layout.rungCountPerRow; i += 1) {
        dummy.position.set(TRAY.x0 + (i + 0.5) * TRAY.rung, TRAY.height - TRAY.side / 2 + 0.012, z);
        dummy.updateMatrix();
        rungRef.current.setMatrixAt(rungIdx++, dummy.matrix);
      }
      for (const x of layout.hangerXs) {
        const len = roofAt(x) - TRAY.height;
        dummy.scale.set(1, len, 1);
        for (const side of [-1, 1]) {
          dummy.position.set(x, TRAY.height + len / 2, z + side * (TRAY.width / 2 + 0.03));
          dummy.updateMatrix();
          rodRef.current.setMatrixAt(rodIdx++, dummy.matrix);
        }
        dummy.scale.set(1, 1, 1);
        dummy.position.set(x, TRAY.height - TRAY.side / 2 - 0.02, z);
        dummy.updateMatrix();
        trapezeRef.current.setMatrixAt(trapIdx++, dummy.matrix);
      }
    }
    const dropLen = TRAY.height - TRAY.side / 2 - CABINET.top;
    let cableIdx = 0;
    let juncIdx = 0;
    dummy.scale.set(1, 1, 1);
    for (const offset of CELLS) {
      const x = offset[0] + CABINET.x;
      const z = offset[2] + CABINET.z;
      for (const dx of [-0.025, 0, 0.025]) {
        dummy.position.set(x + dx, CABINET.top + dropLen / 2, z - 0.05);
        dummy.updateMatrix();
        cableRef.current.setMatrixAt(cableIdx++, dummy.matrix);
      }
      dummy.position.set(x, CABINET.top + 0.06, z - 0.05);
      dummy.updateMatrix();
      junctionRef.current.setMatrixAt(juncIdx++, dummy.matrix);
    }
    for (const mesh of [railRef.current, rungRef.current, rodRef.current, trapezeRef.current, cableRef.current, junctionRef.current]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
    }
  }, [realistic, layout]);

  if (!realistic) return null;
  const rowCount = layout.rows.length;
  return (
    <group>
      <instancedMesh ref={railRef} args={[RAIL_GEO, galvanised, rowCount * 2]} dispose={null} />
      <instancedMesh ref={rungRef} args={[RUNG_GEO, galvanised, rowCount * layout.rungCountPerRow]} dispose={null} />
      <instancedMesh ref={rodRef} args={[UNIT_ROD_GEO, rod, rowCount * layout.hangerXs.length * 2]} dispose={null} />
      <instancedMesh ref={trapezeRef} args={[TRAPEZE_GEO, rod, rowCount * layout.hangerXs.length]} dispose={null} />
      <instancedMesh ref={cableRef} args={[DROP_CABLE_GEO, cable, CELLS.length * 3]} dispose={null} />
      <instancedMesh ref={junctionRef} args={[JUNCTION_GEO, junction, CELLS.length]} dispose={null} />
    </group>
  );
}

const HI_VIS = '#b9c431';
const TAPE = new THREE.Color('#b7bdbd');

// Rest-pose coordinates let the tape follow the cloth as the skeleton moves.
function workwearTape(shader) {
  shader.uniforms.uWorkwearTape = { value: TAPE };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vJacketRest;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJacketRest = position.xy;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec2 vJacketRest;
      uniform vec3 uWorkwearTape;`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      float chest = vJacketRest.y;
      float waistBand = min(abs(chest - 1.047), abs(chest - 1.163));
      float verticalBand = abs(abs(vJacketRest.x) - (0.102 + 0.07 * (chest - 1.16)));
      float verticalAA = max(fwidth(verticalBand) * 0.5, 0.001);
      float waistAA = max(fwidth(chest) * 0.5, 0.001);
      float waist = 1.0 - smoothstep(0.022 - waistAA, 0.022 + waistAA, waistBand);
      float strap = (1.0 - smoothstep(0.021 - verticalAA, 0.021 + verticalAA, verticalBand))
        * smoothstep(1.143, 1.163, chest);
      float tape = max(waist, strap);
      float fabric = 1.0;
      #ifdef USE_MAP
        fabric = 0.80 + 0.25 * clamp(sampledDiffuseColor.r * 14.0, 0.0, 1.0);
      #endif
      diffuseColor.rgb = mix(diffuse, uWorkwearTape, tape) * fabric;`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1.0, 0.81, tape);');
}

export function Workwear() {
  const realistic = useRealism();
  const { scene } = useGLTF(WORKER_URL);
  useEffect(() => {
    if (!realistic) return undefined;
    const tops = [];
    scene.traverse((object) => {
      if (!object.isMesh) return;
      for (const material of [].concat(object.material)) if (material.name === 'Topmat' && !tops.includes(material)) tops.push(material);
    });
    // The jacket's own roughness and metalness maps are a leather's -- glossy
    // -- and they scale whatever roughness is set, so they go too: woven
    // polyester is matt, or it reads as wet plastic under the hall's lamps.
    const kept = ['roughnessMap', 'metalnessMap', 'roughness', 'metalness', 'onBeforeCompile'];
    const saved = tops.map((material) => ({
      material,
      color: material.color.clone(),
      normalScale: material.normalScale.clone(),
      ...Object.fromEntries(kept.map((key) => [key, material[key]])),
    }));
    tops.forEach((material) => {
      material.roughnessMap = null;
      material.metalnessMap = null;
      material.color.set(HI_VIS);
      material.normalScale.setScalar(0.42);
      material.roughness = 0.9;
      material.metalness = 0;
      material.onBeforeCompile = workwearTape;
      material.needsUpdate = true;
    });
    return () => saved.forEach(({ material, color, normalScale, ...rest }) => {
      Object.assign(material, rest);
      material.color.copy(color);
      material.normalScale.copy(normalScale);
      material.needsUpdate = true;
    });
  }, [scene, realistic]);
  return null;
}
