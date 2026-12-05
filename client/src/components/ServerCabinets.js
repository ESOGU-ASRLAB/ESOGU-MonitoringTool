import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils';
import { PAINT, POLYMER } from './scenePalette';
import { decorativeDetail } from './factoryGraphics';
import ContactShadow from './ContactShadow';
import { brushedGrain, matteGrain } from './surfaceGrain';

/*
 * Server cabinets: a steel frame with a glass door, rack servers inside and
 * their status LEDs blinking, lit from within by a strip under the roof of the
 * cabinet. `CABINETS` stand in the hall; `IfarlabCabinet` is the workcell's
 * own mini cabinet, which also runs the power and data cables to both robots.
 *
 * The LEDs are one instanced mesh per cabinet. Each LED has its own rate and
 * phase, and a fraction of them flicker like disk activity, so the rack reads
 * as busy without any pattern repeating in step.
 */
const BEZEL = '#3a424a';
const LED_COLORS = ['#35e07a', '#35e07a', '#35e07a', '#3aa0ff', '#ffb020'];
const CABINET_MAT = new THREE.MeshStandardMaterial({ ...PAINT.cabinet, roughness: 0.48, roughnessMap: matteGrain });
const PLINTH_MAT = new THREE.MeshStandardMaterial({ color: '#111417', roughness: 0.68 });
const RACK_UNIT_MAT = new THREE.MeshStandardMaterial({ ...PAINT.rackUnit, roughness: 0.42, roughnessMap: matteGrain, emissive: '#102536', emissiveIntensity: 0.28 });
const BEZEL_MAT = new THREE.MeshStandardMaterial({ color: BEZEL, roughness: 0.34, metalness: 0.35, roughnessMap: brushedGrain });
const LED_MAT = new THREE.MeshBasicMaterial({ toneMapped: false });
const STRIP_MAT = new THREE.MeshBasicMaterial({ color: '#9ee0ff', toneMapped: false });
const GLASS_MAT = new THREE.MeshPhysicalMaterial({ ...POLYMER.cabinetGlass, color: '#243a49', roughness: 0.08, ior: 1.52,
  specularIntensity: 0.95, transparent: true, opacity: 0.24, depthWrite: false });
const HANDLE_MAT = new THREE.MeshStandardMaterial({ color: '#9aa1a8', roughness: 0.3, metalness: 0.9, roughnessMap: brushedGrain });
const CABLE_BLACK_MAT = new THREE.MeshStandardMaterial({ color: '#15181b', roughness: 0.72, roughnessMap: matteGrain });
const CABLE_BLUE_MAT = new THREE.MeshStandardMaterial({ color: '#2060cd', roughness: 0.68, roughnessMap: matteGrain });

function buildCabinetFrame(width, height, depth) {
  const parts = [
    new THREE.BoxGeometry(width, height, 0.02).translate(0, height / 2, -depth / 2 + 0.01),
    new THREE.BoxGeometry(0.02, height, depth).translate(-(width / 2 - 0.01), height / 2, 0),
    new THREE.BoxGeometry(0.02, height, depth).translate(width / 2 - 0.01, height / 2, 0),
    new THREE.BoxGeometry(width, 0.04, depth).translate(0, height - 0.02, 0),
    new THREE.BoxGeometry(width, 0.03, 0.012).translate(0, height - 0.03, depth / 2 + 0.005),
    new THREE.BoxGeometry(width, 0.03, 0.012).translate(0, 0.12, depth / 2 + 0.005),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function Cabinet({ width, height, depth, units, seed = 1 }) {
  const ledRef = useRef(null);
  const unitRef = useRef(null);
  const bezelRef = useRef(null);
  const inner = { w: width - 0.08, h: height - 0.16, d: depth - 0.06 };
  const unitH = inner.h / units;

  // Per LED: position on a unit's front, colour, and blink timing.
  const leds = useMemo(() => {
    let state = seed * 9973;
    const random = () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
    const list = [];
    for (let u = 0; u < units; u += 1) {
      const y = -inner.h / 2 + unitH * (u + 0.5);
      const count = 2 + Math.floor(random() * 3);
      for (let i = 0; i < count; i += 1) {
        list.push({
          position: [inner.w / 2 - 0.05 - i * 0.022, y, inner.d / 2 + 0.002],
          color: new THREE.Color(LED_COLORS[Math.floor(random() * LED_COLORS.length)]),
          rate: 0.6 + random() * 5,
          phase: random() * 10,
          flicker: random() < 0.35,
        });
      }
    }
    return list;
  }, [units, seed, inner.h, inner.w, inner.d, unitH]);

  useLayoutEffect(() => {
    const mesh = ledRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    for (let index = 0; index < units; index++) {
      const y = -inner.h / 2 + unitH * (index + 0.5);
      unitRef.current.setMatrixAt(index, m.makeTranslation(0, y, 0));
      bezelRef.current.setMatrixAt(index, m.makeTranslation(-inner.w * 0.12, y, inner.d / 2 + 0.001));
    }
    for (const part of [unitRef.current, bezelRef.current]) {
      part.instanceMatrix.needsUpdate = true;
      part.computeBoundingBox();
      part.computeBoundingSphere();
    }
    leds.forEach((led, i) => {
      m.makeTranslation(...led.position);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, led.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [leds, units, inner.h, inner.w, inner.d, unitH]);

  const frameGeometry = useMemo(() => buildCabinetFrame(width, height, depth), [width, height, depth]);
  useEffect(() => () => frameGeometry.dispose(), [frameGeometry]);

  const off = useMemo(() => new THREE.Color('#0d1a12'), []);
  const tick = useRef(0);
  const world = useMemo(() => new THREE.Vector3(), []);
  const eye = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, camera }, delta) => {
    tick.current += delta;
    if (tick.current < 0.06 || !ledRef.current) return; // ~16 Hz is plenty
    tick.current = 0;
    const mesh = ledRef.current;
    mesh.visible = decorativeDetail(mesh.getWorldPosition(world).distanceTo(camera.getWorldPosition(eye)), mesh.visible);
    if (!mesh.visible) return;
    const t = clock.elapsedTime;
    leds.forEach((led, i) => {
      const on = led.flicker ? Math.random() < 0.55 : Math.sin(t * led.rate + led.phase) > -0.2;
      mesh.setColorAt(i, on ? led.color : off);
    });
    mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Merged steel frame (back, sides, roof and door trim) -> 1 draw + 1 shadow draw. */}
      <mesh geometry={frameGeometry} material={CABINET_MAT} castShadow receiveShadow />
      <mesh position={[0, 0.05, 0]} material={PLINTH_MAT}>
        <boxGeometry args={[width, 0.1, depth]} />
      </mesh>

      {/* Servers: a stack of units, each with a bezel stripe across its face. */}
      <group position={[0, 0.1 + inner.h / 2 + 0.02, -0.02]}>
        <instancedMesh name="cabinet-server-units" ref={unitRef} args={[null, RACK_UNIT_MAT, units]}>
          <boxGeometry args={[inner.w, unitH * 0.9, inner.d]} />
        </instancedMesh>
        <instancedMesh name="cabinet-server-bezels" ref={bezelRef} args={[null, BEZEL_MAT, units]}>
          <planeGeometry args={[inner.w * 0.6, unitH * 0.35]} />
        </instancedMesh>
        <instancedMesh ref={ledRef} args={[null, LED_MAT, leds.length]}>
          <boxGeometry args={[0.012, 0.008, 0.004]} />
        </instancedMesh>
      </group>

      {/* Emissive strip under the roof (no dynamic pointLight so forward PBR avoids 7 extra per-pixel point lights). */}
      <mesh position={[0, height - 0.06, depth / 2 - 0.06]} material={STRIP_MAT}>
        <boxGeometry args={[width - 0.08, 0.015, 0.02]} />
      </mesh>

      {/* Glass door and handle. */}
      <mesh position={[0, height / 2, depth / 2]} material={GLASS_MAT}>
        <planeGeometry args={[width - 0.04, height - 0.04]} />
      </mesh>
      <mesh position={[width / 2 - 0.05, height / 2, depth / 2 + 0.02]} material={HANDLE_MAT}>
        <boxGeometry args={[0.015, Math.min(0.3, height * 0.2), 0.02]} />
      </mesh>
      <ContactShadow position={[0, 0.01, 0]} size={[width + 0.22, depth + 0.22]} opacity={0.44} />
    </group>
  );
}

/*
 * Two full racks against the far wall under the lab signs, between the
 * pedestrian door's first-aid station (x ~ -0.3) and the middle bay's post
 * (x 2.97), below the lowest girt (2.41 m). Backs to the cladding at z -24.57.
 */
const CABINETS = [
  { position: [0.4, 0, -24.15], seed: 3 },
  { position: [1.05, 0, -24.15], seed: 7 },
];

export default function ServerCabinets() {
  return CABINETS.map(({ position, seed }) => (
    <group key={seed} position={position}>
      <Cabinet width={0.6} height={2.0} depth={0.8} units={14} seed={seed} />
    </group>
  ));
}

/*
 * The IFARLAB workcell's mini cabinet, standing in the 0.5 m gap in its front
 * fence line (between the fence before the AGV and the one before the chassis:
 * workcell x -1.536 .. -1.032, fence line y -1.0), fence height, facing the
 * hall. It feeds both robots: a power cable (black) and a data cable (blue) run
 * along the floor to the start of each robot's rail -- the UR10e's at
 * (-0.25, 0), the AGV's at (-2.3, -0.445).
 *
 * Placed in the workcell group, which is Y-up: workcell (x, y) is (x, -y) here.
 */
const MINI = { x: -1.284, y: -1.0, width: 0.44, depth: 0.42, height: 1.1 };
const CABLE_Y = 0.025;

function floorCable(points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, CABLE_Y, -y)), false, 'centripetal', 0.3);
  return new THREE.TubeGeometry(curve, 64, radius, 8, false);
}

export function IfarlabCabinet() {
  const cables = useMemo(() => {
    const back = MINI.y + MINI.depth / 2 - 0.02; // leave from the cabinet's back
    const blackParts = [
      floorCable([[MINI.x + 0.08, back], [MINI.x + 0.4, back + 0.25], [-0.6, -0.55], [-0.25, -0.12], [-0.25, 0.02]], 0.018),
      floorCable([[MINI.x - 0.08, back], [MINI.x - 0.4, back + 0.3], [-2.05, -0.62], [-2.3, -0.5]], 0.018),
    ];
    const blueParts = [
      floorCable([[MINI.x + 0.12, back], [MINI.x + 0.45, back + 0.2], [-0.58, -0.6], [-0.2, -0.16], [-0.2, 0.02]], 0.01),
      floorCable([[MINI.x - 0.12, back], [MINI.x - 0.45, back + 0.25], [-2.1, -0.66], [-2.36, -0.5]], 0.01),
    ];
    const black = mergeGeometries(blackParts, false);
    const blue = mergeGeometries(blueParts, false);
    blackParts.forEach((g) => g.dispose());
    blueParts.forEach((g) => g.dispose());
    return [
      { geometry: black, material: CABLE_BLACK_MAT },
      { geometry: blue, material: CABLE_BLUE_MAT },
    ];
  }, []);
  useEffect(() => () => cables.forEach((c) => c.geometry.dispose()), [cables]);

  return (
    <group>
      <group position={[MINI.x, 0, -MINI.y]}>
        <Cabinet width={MINI.width} height={MINI.height} depth={MINI.depth} units={7} seed={11} />
      </group>
      {cables.map(({ geometry, material }, i) => (
        <mesh key={i} geometry={geometry} material={material} receiveShadow />
      ))}
    </group>
  );
}
