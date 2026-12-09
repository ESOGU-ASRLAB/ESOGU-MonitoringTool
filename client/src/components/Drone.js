import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import { publishTelemetry } from './robotTelemetry';
import { FEED_TOOLS, registerFeedTool } from './RobotCameraFeeds';

const DRONE_URL = process.env.PUBLIC_URL + '/assets/drone/drone.glb';
const DRONE_ROOT_NAME = 'Cube';
const PROPELLER_CLIPS = ['Cube.003Action', 'Cube.004Action', 'Cube.005Action.001'];
/*
 * SIZE, WHICH WAS THE MOST UNREALISTIC THING IN THE SCENE.
 *
 * The asset's mesh spans 38.19 x 27.98 x 29.87 in its own units, so at the
 * old scale of 0.1 each patrol drone was drawn 3.82 m across and 2.80 m tall
 * -- larger than a car, hovering five metres over a factory floor. Nothing
 * about the colours could have rescued that; the object was simply the wrong
 * size, and it read as a game prop because it was one.
 *
 * An industrial inspection drone is about 0.65 m across the propellers
 * (Matrice class); a small indoor one is 0.3-0.4 m. 0.018 gave exactly that --
 * 0.69 m -- and at six metres up in a thirty-metre hall it turned out to be
 * something you had to be told was there.
 *
 * 0.062 puts them at 2.37 x 1.73 x 1.85 m, which is frankly bigger than any
 * inspection drone ever built. The reason is the viewing distance rather than
 * the hardware: the opening camera now sits 42 m back on a 30-degree lens, and
 * at that range a correctly sized 0.65 m drone is about twenty pixels of
 * light grey against a busy roof. This is the one object in the scene scaled
 * for legibility instead of accuracy, and it is worth knowing that when
 * reading anything else off the model.
 *
 * Move the camera back in and this will look oversized. The number to change
 * is here and nowhere else.
 */
// Raised from 0.062 (2.37 m) to 0.075 (2.86 x 2.09 x 2.24 m) once the patrols
// came down beside the cells, where they must read next to the machines.
const DRONE_SCALE = 0.075;
/*
 * FINISHES.
 *
 * Two things were wrong here, and the first is the same mistake the robot
 * palette already documents: a drone is moulded polymer and composite, which
 * are DIELECTRICS. At metalness 0.38 and 0.45 the shell and the blades were
 * lit as though they were half bare metal, so they took the room's colour
 * instead of their own and went dead the moment they left a highlight.
 * Metalness 0.05 is what a painted or moulded surface actually is, however
 * glossy; the gloss belongs in roughness.
 *
 * The second is colour. The drones patrol at 4.7-5.0 m, which puts them
 * against the dark roof for most of their orbit, and the old body colour
 * #39474c scores 1.07:1 against it -- a contrast ratio of one is invisible.
 * They were not dark-looking drones, they were drone-shaped holes. A light
 * shell reads at 7.22:1 there and is also what industrial inspection drones
 * are actually finished in.
 *
 * The darker parts are then chosen to read against the SHELL rather than
 * against the roof, since that is what they sit next to:
 *
 *   colour    vs roof   vs shell
 *   #6b7479   2.17:1    3.33:1    gear -- legible against both
 *   #23282b   1.44:1   10.39:1    blades -- separated from the shell
 */
/*
 * THE DRONE KEEPS ITS OWN COLOURS RATHER THAN FOLLOWING PAINT.shell.
 *
 * It used to share the machine-enamel token with the UR10e and the Kawasaki,
 * which is defensible on paper -- all three are moulded, painted, dielectric --
 * and it broke the moment that token was tuned for the robots. At #535555 the
 * shell scores 1.38:1 against the dark roof these patrol in front of, and a
 * drone at that contrast is not a dark drone, it is an invisible one. The arms
 * have a floor behind them and the roof behind them is not their problem; the
 * drones fly in front of it for their whole orbit, so their contrast is a
 * different requirement and belongs to them.
 *
 * Measured against the roof: shell 7.42:1, gear 2.17:1. The gear is chosen to
 * read against the SHELL rather than the roof, since that is what it sits next
 * to.
 */
const SHELL_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#d7dbdc', metalness: 0.05, roughness: 0.42,
});
const GEAR_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#6b7479', metalness: 0.05, roughness: 0.5,
});
const PROPELLER_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#23282b', metalness: 0.05, roughness: 0.35,
});

// Underside inspection gimbal camera: shared across all drones so mounting a
// camera pod adds no per-instance geometry or material allocations.
const GIMBAL_PITCH = 0.65; // rad (~37° downward inspection tilt)
const CAMERA_BODY_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#20262b', metalness: 0.35, roughness: 0.42,
});
const CAMERA_RING_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#3b444c', metalness: 0.55, roughness: 0.32,
});
const CAMERA_LENS_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#0c1b29', metalness: 0.2, roughness: 0.08,
});
const CAMERA_LED_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1.4, roughness: 0.3,
});
const CAMERA_MOUNT_GEO = new THREE.BoxGeometry(0.036, 0.056, 0.036);
const CAMERA_HOUSING_GEO = new THREE.BoxGeometry(0.068, 0.048, 0.058);
const CAMERA_BARREL_GEO = new THREE.CylinderGeometry(0.019, 0.021, 0.024, 16);
const CAMERA_LENS_GEO = new THREE.CircleGeometry(0.016, 16);
const CAMERA_LED_GEO = new THREE.BoxGeometry(0.008, 0.008, 0.004);

/*
 * The propellers name themselves: every animation clip is "<node>Action", so
 * the nodes the asset spins ARE the blades. Deriving the set from the clips
 * keeps the two in step -- and fixes a real misclassification.
 *
 * The old test was child.name.includes('003') || ... ('004') || ('005'), which
 * matches Cube.003 and Cube.004 as intended but ALSO matches Cylinder.003 and
 * Cylinder.004 -- motors, not blades -- so two pieces of hardware were being
 * painted as propellers.
 */
/*
 * ...and the names have to be sanitised the way GLTFLoader sanitises them.
 *
 * The clips are called "Cube.003Action", so stripping the suffix gives
 * "Cube.003" -- but the loader runs every node name through
 * PropertyBinding.sanitizeNodeName, which strips dots, so the object in the
 * scene is actually called "Cube003". Matching the raw name found nothing at
 * all, which meant every propeller silently got the shell material.
 */
const PROPELLER_NODES = new Set(
  PROPELLER_CLIPS.map((c) => c.replace(/Action.*$/, '').replace(/\./g, '')),
);

function applyRealisticMaterials(group, shell = SHELL_MATERIAL) {
  group.traverse((child) => {
    if (!child.isMesh) return;
      // Small airborne props do not need a second shadow-map draw pass.
      child.castShadow = false;
      child.receiveShadow = false;

    if (PROPELLER_NODES.has(child.name)) {
      child.material = PROPELLER_MATERIAL;
    } else if (child.name.startsWith('Cylinder')) {
      // Motors, booms and landing legs. Splitting on the asset's own node type
      // rather than on a number substring gives a three-way split that follows
      // real parts: a light shell, mid-grey hardware, dark blades. One flat
      // colour over all of it was most of why the drone read as a toy.
      child.material = GEAR_MATERIAL;
    } else {
      child.material = shell;
    }
  });
}

/*
 * FOLLOWING A TARGET. With `follow`, a function of time returning
 * { x, z, visible }, the drone flies to `height` over that point instead of
 * orbiting, easing after it so it trails rather than snaps, and turning to
 * face the way it is going. Where the target cannot be followed -- out of
 * sight, or past `minZ` towards the far wall's door heads -- it holds at
 * `wait` until the target comes back.
 */
const FOLLOW_RATE = 1.4; // 1/s, how quickly the drone closes on its target
const followTarget = new THREE.Vector3();
const followStep = new THREE.Vector3();

function wrapDegrees(deg) {
  const wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
  return wrapped === -180 ? 180 : wrapped;
}

function DroneModel({ telemetryId, radius, height, center, speed, phase, tilt, color, follow, wait, minZ = -Infinity, scale = DRONE_SCALE }) {
  const { scene, animations } = useGLTF(DRONE_URL);
  const shell = useMemo(
    () => (color ? new THREE.MeshStandardMaterial({ color, metalness: 0.05, roughness: 0.42 }) : SHELL_MATERIAL),
    [color],
  );
  const followState = useRef(null);
  const cameraRef = useRef(null);
  // Reused every frame; publishTelemetry keeps the reference.
  const liveRef = useRef([0, 0, 0, 0, 0, 0]);

  const droneRoot = useMemo(() => {
    /*
     * Fall back to the whole scene rather than returning null. The named
     * lookup is an optimisation -- it skips the asset's helper geometry -- and
     * if the asset is ever re-exported with a different root the old code
     * rendered NOTHING, with no error anywhere. An oversized drone is a
     * visible problem; a missing one looks like a camera or a palette bug and
     * costs an afternoon.
     */
    const found = scene.getObjectByName(DRONE_ROOT_NAME) || scene;
    
    const clone = found.clone(true);
    applyRealisticMaterials(clone, shell);
    return clone;
  }, [scene, shell]);

  const cameraAnchor = useMemo(() => [
    droneRoot.position.x,
    droneRoot.position.y - 1.25 * scale,
    droneRoot.position.z + 3.1 * scale,
  ], [droneRoot, scale]);
  const gimbalScale = scale / DRONE_SCALE;

  const groupRef = useRef(null);
  const { actions } = useAnimations(animations, groupRef);

  useEffect(() => {
    if (!telemetryId) return undefined;
    return registerFeedTool(telemetryId, { ref: cameraRef, ...FEED_TOOLS.drone });
  }, [telemetryId]);

  useEffect(() => {
    if (!actions) return;
    for (const name of PROPELLER_CLIPS) {
      actions[name]?.reset().play();
      if (actions[name]) actions[name].timeScale = 8;
    }
  }, [actions]);

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    if (!group) return;

    if (follow) {
      const target = follow(clock.elapsedTime);
      if (target.visible && target.z >= minZ) followTarget.set(target.x, height, target.z);
      else followTarget.set(wait[0], height, wait[1]);
      const state = followState.current || (followState.current = { position: followTarget.clone(), yaw: 0 });
      followStep.subVectors(followTarget, state.position).multiplyScalar(1 - Math.exp(-delta * FOLLOW_RATE));
      state.position.add(followStep);
      if (followStep.lengthSq() > 1e-6) {
        const heading = Math.atan2(followStep.x, followStep.z);
        state.yaw += Math.atan2(Math.sin(heading - state.yaw), Math.cos(heading - state.yaw)) * Math.min(1, delta * 3);
      }
      const bob = Math.sin(clock.elapsedTime * 1.7) * 0.12;
      group.position.set(state.position.x, state.position.y + bob, state.position.z);
      group.rotation.set(Math.min(followStep.length() * 2, 0.12), state.yaw, 0);
    } else {
      const t = clock.elapsedTime * speed + phase;
      const x = center[0] + Math.cos(t) * radius;
      const z = center[2] + Math.sin(t) * radius;
      const y = height + Math.sin(t * 2.3) * 0.15;
      group.position.set(x, y, z);
      group.rotation.y = -t - Math.PI / 2;
      group.rotation.z = Math.sin(t * 2.3) * 0.05;
      group.rotation.x = tilt;
    }

    if (telemetryId) {
      const live = liveRef.current;
      live[0] = group.position.x + droneRoot.position.x;
      live[1] = group.position.y + droneRoot.position.y;
      live[2] = group.position.z + droneRoot.position.z;
      live[3] = THREE.MathUtils.radToDeg(group.rotation.x);
      live[4] = wrapDegrees(THREE.MathUtils.radToDeg(group.rotation.y));
      live[5] = THREE.MathUtils.radToDeg(group.rotation.z);
      publishTelemetry(telemetryId, live);
    }
  });

  if (!droneRoot) return null;

  return (
    <group ref={groupRef} name={telemetryId}>
      <primitive object={droneRoot} scale={[scale, scale, scale]} />
      <group name="drone-camera" position={cameraAnchor}>
        <mesh
          geometry={CAMERA_MOUNT_GEO}
          material={CAMERA_RING_MATERIAL}
          position={[0, 0.032 * gimbalScale, 0]}
          scale={[gimbalScale, gimbalScale, gimbalScale]}
          dispose={null}
        />
        <group rotation={[GIMBAL_PITCH, 0, 0]}>
          <group scale={[gimbalScale, gimbalScale, gimbalScale]}>
            <mesh geometry={CAMERA_HOUSING_GEO} material={CAMERA_BODY_MATERIAL} dispose={null} />
            <mesh
              geometry={CAMERA_BARREL_GEO}
              material={CAMERA_RING_MATERIAL}
              position={[0, 0, 0.035]}
              rotation={[Math.PI / 2, 0, 0]}
              dispose={null}
            />
            <mesh geometry={CAMERA_LENS_GEO} material={CAMERA_LENS_MATERIAL} position={[0, 0, 0.0475]} dispose={null} />
            <mesh geometry={CAMERA_LED_GEO} material={CAMERA_LED_MATERIAL} position={[0.024, 0.014, 0.03]} dispose={null} />
          </group>
          <group ref={cameraRef} position={[0, 0, 0.049 * gimbalScale]} />
        </group>
      </group>
    </group>
  );
}

useGLTF.preload(DRONE_URL);

export default function Drone(props) {
  return (
    <Suspense fallback={null}>
      <DroneModel {...props} />
    </Suspense>
  );
}
