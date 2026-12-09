import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { trackHeads } from './otokarHeads';
import { FEED_W, FEED_H, feedCanvases } from './robotCameraRegistry';

/*
 * LIVE CAMERA FEEDS FOR THE CONTROL PANEL.
 *
 * Every robot here carries a camera -- the Otokar gantries' inspection heads,
 * the SICK camera on the UR10e's flange, the Kawasaki's wrist -- so each feed
 * is the scene rendered from that robot's own tool, small, into an offscreen
 * target, read back and drawn into the canvas the panel registered for it.
 *
 * Render one feed per time slot, round-robin. Keep one asynchronous
 * readback in flight so a slow GPU cannot queue up camera work.
 *
 * The panel is outside the WebGL canvas, so it hands canvases in through
 * registerFeedCanvas and the frame loop here paints them.
 */
const DEFAULT_FEED_FPS = 12;

/*
 * Other arms' cameras, by the key their panel row uses: the IFARLAB cell
 * copies register their tools here, as { ref, axis, setBack }.
 */
const tools = new Map();
export function registerFeedTool(key, source) {
  if (source) {
    tools.set(key, source);
    return () => {
      if (tools.get(key) === source) tools.delete(key);
    };
  }
  tools.delete(key);
  return undefined;
}

// The Otokar body's bounds (see BodyInspection.js): its centre line is what the
// heads look up at.
const BODY_CENTRE_X = (-5.18 + -2.66) / 2;

const UR_TOOL_AXIS = new THREE.Vector3(1, 0, 0);
const KAW_TOOL_AXIS = new THREE.Vector3(0, 0, 1);
const DRONE_CAMERA_AXIS = new THREE.Vector3(0, 0, 1);
// Where each machine's camera sits on its mount. The UR's is just ahead of
// the tool tip (set back, the view is the inside of the gripper); the
// Kawasaki's a little behind its tip; each drone looks ahead from its gimbal.
export const FEED_TOOLS = Object.freeze({
  ur10e: Object.freeze({ axis: UR_TOOL_AXIS, setBack: 0.03 }),
  kawasaki: Object.freeze({ axis: KAW_TOOL_AXIS, setBack: -0.05 }),
  drone: Object.freeze({ axis: DRONE_CAMERA_AXIS, setBack: 0.02 }),
});

export default function RobotCameraFeeds({ ur, kawasaki, offscreenOnly = false, fps = DEFAULT_FEED_FPS }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const target = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(FEED_W, FEED_H, { samples: 0 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    return rt;
  }, []);
  const camera = useMemo(() => new THREE.PerspectiveCamera(70, FEED_W / FEED_H, 0.03, 60), []);
  const pixels = useMemo(() => new Uint8Array(FEED_W * FEED_H * 4), []);
  const image = useMemo(() => new ImageData(FEED_W, FEED_H), []);
  const heads = useRef([]);
  const headCache = useRef({});
  const state = useRef({ last: -Infinity, next: 0, pending: false, active: false, warned: false });
  const scratch = useMemo(() => ({ pos: new THREE.Vector3(), dir: new THREE.Vector3(), quat: new THREE.Quaternion() }), []);

  useEffect(() => {
    const feed = state.current;
    feed.active = true;
    return () => {
      feed.active = false;
      target.dispose();
    };
  }, [target]);

  // Where each robot's camera is and which way it looks, in world space.
  const views = {
    ur10e: () => tool(ur.toolRef.current, FEED_TOOLS.ur10e.axis, FEED_TOOLS.ur10e.setBack),
    kawasaki: () => tool(kawasaki.toolRef.current, FEED_TOOLS.kawasaki.axis, FEED_TOOLS.kawasaki.setBack),
    robot1: () => otokar(0),
    robot2: () => otokar(1),
  };
  const view = (key) => {
    if (views[key]) return views[key]();
    const source = tools.get(key);
    return source ? tool(source.ref.current, source.axis, source.setBack) : false;
  };

  function tool(node, axis, setBack) {
    if (!node) return false;
    node.getWorldPosition(scratch.pos);
    node.getWorldQuaternion(scratch.quat);
    scratch.dir.copy(axis).applyQuaternion(scratch.quat);
    camera.position.copy(scratch.pos).addScaledVector(scratch.dir, setBack);
    camera.up.set(0, 1, 0);
    if (Math.abs(scratch.dir.y) > 0.95) camera.up.set(0, 0, -1);
    camera.lookAt(scratch.pos.addScaledVector(scratch.dir, 1));
    return true;
  }

  // Heads sorted low to high: the underbody robot's is below the body.
  function otokar(index) {
    const head = heads.current[index];
    if (!head) return false;
    head.getWorldPosition(scratch.pos);
    camera.position.copy(scratch.pos);
    camera.up.set(0, 0, -1);
    scratch.dir.set((BODY_CENTRE_X - scratch.pos.x) * 0.25, 1, 0).normalize();
    camera.lookAt(scratch.pos.addScaledVector(scratch.dir, 1));
    return true;
  }

  useFrame(({ clock }) => {
    // While a headset is presenting, three renders every gl.render() with the
    // headset's cameras, whatever camera is passed in -- a feed would be a
    // second full stereo draw of the hall, then a GPU stall to read it back.
    if (gl.xr.isPresenting) return;
    if (!feedCanvases.size) return;
    const s = state.current;
    const now = clock.elapsedTime;
    if (s.pending || (now >= s.last && now - s.last < 1 / fps)) return;
    s.last = now;

    const keys = [...feedCanvases.keys()];
    const key = keys[s.next % keys.length];
    s.next += 1;
    const entry = feedCanvases.get(key);
    if (key === 'robot1' || key === 'robot2') heads.current = trackHeads(scene, now, headCache.current);
    if (!view(key)) return;

    camera.updateMatrixWorld();
    const previous = gl.getRenderTarget();
    const { autoUpdate, needsUpdate } = gl.shadowMap;
    try {
      // The main view refreshes the map. This camera reuses the previous frame's map.
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = false;
      gl.setRenderTarget(target);
      gl.render(scene, camera);
    } finally {
      gl.setRenderTarget(previous);
      gl.shadowMap.autoUpdate = autoUpdate;
      gl.shadowMap.needsUpdate = needsUpdate;
    }
    s.pending = true;
    gl.readRenderTargetPixelsAsync(target, 0, 0, FEED_W, FEED_H, pixels).then(() => {
      if (!s.active || feedCanvases.get(key) !== entry) return;
      // WebGL reads bottom-up. Flip into the display canvas row by row.
      const row = FEED_W * 4;
      for (let y = 0; y < FEED_H; y += 1) {
        image.data.set(pixels.subarray((FEED_H - 1 - y) * row, (FEED_H - y) * row), y * row);
      }
      entry.canvas.getContext('2d').putImageData(image, 0, 0);
      entry.onFirstFrame?.();
      entry.onFirstFrame = undefined;
    }).catch((error) => {
      if (s.active && !s.warned) {
        s.warned = true;
        console.warn('Robot camera frame unavailable', error);
      }
    }).finally(() => { s.pending = false; });
  }, offscreenOnly ? 1 : 0);

  return null;
}
