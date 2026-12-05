import React, { useCallback, useEffect, useMemo, useRef, useState, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { XR } from "@react-three/xr";
import * as THREE from "three";
import "./DigitalTwin.css";
import { useLanguage } from "../LanguageContext";
import "../components/setupGltf";
import UR10eRobot from "../components/UR10eRobot";
import KawasakiRobot from "../components/KawasakiRobot";
import AGVBase from "../components/AGVBase";
import UR10eMount from "../components/UR10eMount";
import IfarlabTasks from "../components/IfarlabTasks";
import ServerCabinets, { IfarlabCabinet } from "../components/ServerCabinets";
import RobotCameraFeeds from "../components/RobotCameraFeeds";
import EnvironmentElements from "../components/EnvironmentElements";
import { IfarlabCellCopies } from "../components/IfarlabCellCopy";
import RobotKinematicMonitor, { SceneCollisionSampler } from "../components/RobotKinematicMonitor";
import { COLLISION_CELLS, createCollisionMonitor } from "../components/robotCollisions";
import { createPhysicsAnalysis } from "../components/robotPhysics";
import CellDressing from "../components/CellDressing";
import { HallFloor, PostEffects } from "../components/Realism";
import { applyRenderOptions, DEFAULT_AUDIO_MIX, isMobileViewport, LIGHTING_PRESETS, RENDER_OPTIONS_KEY, resolveRenderSettings, savedRenderOptions } from "../components/factoryGraphics";
import { AdaptiveResolution, CameraRestore, CaptureFrame, FactoryAnimationClock, FactoryExposure } from "../components/FactoryRenderLifecycle";
import { ClearcoatContext, RealismContext } from "../components/realismContext";
import { Workwear } from "../components/CeilingServices";
import Factory from "../components/Factory";
import Bus from "../components/Bus";
import Workers from "../components/Workers";
import Drones from "../components/Drones";
import FactoryMarkings, { PARKED_BUSES, Walkway } from "../components/FactoryMarkings";
import FactoryWayfinding from "../components/FactoryWayfinding";
import WallLogos from "../components/WallLogos";
import SafetyEquipment from "../components/SafetyEquipment";
import HallMonitor from "../components/HallMonitor";
import Forklift from "../components/Forklift";
import FloorCleaner from "../components/FloorCleaner";
import GarageDoors from "../components/GarageDoors";
import Yard from "../components/Yard";
import BodyInspection from "../components/BodyInspection";
import SceneLoading from "../components/SceneLoading";
import BusShuttle from "../components/BusShuttle";
import { BAY_A } from "../components/busRoute";
import ControlPanel from "../components/ControlPanel";
import ViewportControls, { ViewportIcon } from "../components/ViewportControls";
import Scene from "../components/Scene";
import OtokarCell from "../components/OtokarCell";
import { OTOKAR_DEMO_SPEED, OTOKAR_ROBOT_HOME } from "../components/otokarAxes";
import { LIGHTING } from "../components/scenePalette";
import { IFARLAB_OFFSET } from "../components/cellLayout";
import VRWalk from "../components/VRWalk";
import VRStatsHud from "../components/VRStatsHud";
import {
  IS_QUEST_BROWSER,
  VR_OPTIONS,
  enterVR,
  exitVR,
  useVRSupported,
  useXRSessionActive,
  xrStore,
} from "../components/xrSession";
import { latestJointStates, readRobotFeed } from "../components/telemetryStream";
import { createHistoryPresentation, MONITORING_HOME } from "../components/historyPresentation";
import { setPresenceName, usePresence } from "../components/presence";
import Visitors, { PresenceBroadcaster } from "../components/Visitors";
import { VREntryDialog, VRRoster } from "../components/VisitorName";
import TrainingStations from "../components/training/TrainingStations";
import VRSoundscape from "../components/VRSoundscape";
import { unlockAudio } from "../components/vrAudio";
import { AssetSelectionMarker, EquipmentInfoCard, RobotHitBoxes, RobotInfoCard, RobotInfoPanel3D } from "../components/RobotInfo";
import { ASSET_BY_ID, ASSET_CELLS, ASSET_CELL_BY_ID, FACTORY_ASSET_PICK_TARGETS, PRIMARY_ROBOT_TARGETS } from "../components/assetRegistry";
import { ROBOTS } from "../components/robotDetails";
import DigitalGuide from "../components/guide/DigitalGuide";
import GuideCamera from "../components/guide/GuideCamera";
import VRGuide from "../components/guide/VRGuide";
import useGuideTour from "../components/guide/useGuideTour";
import useFactoryCamera from "../components/useFactoryCamera";
import OtokarPickPlace from "../components/OtokarPickPlace";
import { markStartup } from "../components/startupTiming";
import { canSelectSceneAsset, createSpatialStore, DEFAULT_ENGINEERING, DEFAULT_LAYERS, FACTORY_BOUNDS as FACTORY_CAMERA_BOUNDS,
  QUALITY_PRESETS, QUALITY_STORAGE_KEY, savedQuality } from "../components/spatial/spatialModel";

const SpatialScene = React.lazy(() => import("../components/spatial/SpatialScene"));
const SpatialWorkspace = React.lazy(() => import("../components/spatial/SpatialWorkspace"));
const PresentationPanel = React.lazy(() => import("../components/PresentationPanel"));
const HistoryWorkspace = React.lazy(() => import(/* webpackChunkName: "history-workspace" */ "../components/history/HistoryWorkspace"));
const WALK_EYE_HEIGHT = 1.75;
// Start in the walkway in front of the east workcells, facing down the
// hall at the same eye height as the first-person walking controls.
const OPENING_EYE = [14.64, WALK_EYE_HEIGHT, 17.37];
const ORBIT_TARGET = [8.54, 2.5, 6.26];
// Orbit lens: the opening field of view, and how wide zooming out may open it.
const BASE_FOV = 42;
const MAX_FOV = 62;
const WALK_MAX_FOV = 72;
// That view is framed on a canvas this wide (a 16:10 screen with the panel
// open). A narrower canvas -- a smaller laptop, a 4:3 projector -- opens the
// lens until the same width fits, so no cell is cut off at the sides.
const FRAMED_ASPECT = 1.84;
const FRAMED_HALF_WIDTH = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2)) * FRAMED_ASPECT;
function openingFov(aspect) {
  return Math.min(WALK_MAX_FOV, Math.max(BASE_FOV, THREE.MathUtils.radToDeg(2 * Math.atan(FRAMED_HALF_WIDTH / aspect))));
}

function readViewportDisplay() {
  if (typeof window === "undefined") return { width: 1280, height: 720, dpr: 1, coarsePointer: false };
  return {
    width: window.innerWidth || 1280,
    height: window.innerHeight || 720,
    dpr: window.devicePixelRatio || 1,
    coarsePointer: Boolean(window.matchMedia?.("(pointer: coarse)")?.matches),
  };
}

function useViewportDisplay() {
  const [display, setDisplay] = useState(readViewportDisplay);
  useEffect(() => {
    const sync = () => {
      const next = readViewportDisplay();
      setDisplay((prev) => (
        prev.width === next.width && prev.height === next.height &&
        prev.dpr === next.dpr && prev.coarsePointer === next.coarsePointer
      ) ? prev : next);
    };
    window.addEventListener("resize", sync);
    const media = window.matchMedia?.("(pointer: coarse)");
    media?.addEventListener?.("change", sync);
    return () => {
      window.removeEventListener("resize", sync);
      media?.removeEventListener?.("change", sync);
    };
  }, []);
  return display;
}
/*
 * The Otokar program runs on the axes' real speeds (500 mm/s on the rail,
 * 250 mm/s on the arm), which put the first scan ~20 s after the engine comes
 * on: withdraw 1800 mm, travel, extend 1800 mm again. For a presentation the
 * whole program plays faster -- every move and dwell alike, so the motion
 * profiles keep their shape and the collision-checked paths are unchanged.
 */
// Walking pace, and Shift to run.
const WALK_SPEED = 7.5;
const RUN_FACTOR = 2;

/*
 * The hall's roof is an arch -- 10.07 m on the centre line down to 6.98 m at
 * the side walls -- so a flat 9.15 m ceiling let the camera rise straight
 * through the roof near the walls, and zooming out there put it outside the
 * building. The ceiling now follows the arch, 0.9 m under it.
 */
const ROOF_PROFILE = [[0, 10.07], [4.05, 9.88], [7.6, 9.4], [10.48, 8.83], [13.55, 8.0], [16.27, 6.98]];
function ceilingAt(x) {
  const ax = Math.abs(x);
  for (let i = 1; i < ROOF_PROFILE.length; i += 1) {
    const [x1, y1] = ROOF_PROFILE[i];
    if (ax <= x1) {
      const [x0, y0] = ROOF_PROFILE[i - 1];
      return y0 + ((ax - x0) / (x1 - x0)) * (y1 - y0) - 0.9;
    }
  }
  return ROOF_PROFILE[ROOF_PROFILE.length - 1][1] - 0.9;
}

/*
 * Keeps the orbit camera inside the building WITHOUT fighting the orbit.
 *
 * Clamping the position axis by axis (what clampFactoryCamera does) pins a
 * camera that has swung past a wall against that wall -- and since the
 * opening view is ~26 m from its target in a hall 49 m long, almost every
 * drag swung it past one, so the view barely turned and the camera slid
 * along the cladding. Instead, when the camera would leave the hall it is
 * pulled in along its own line of sight to the target, to just inside the
 * wall: the view keeps turning as dragged and simply comes closer, the way a
 * camera boom stops at a wall.
 */
const orbitScratch = { offset: new THREE.Vector3(), probe: new THREE.Vector3() };
function insideHall(p) {
  const b = FACTORY_CAMERA_BOUNDS;
  return p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ
    && p.y >= b.minY && p.y <= Math.min(b.maxY, ceilingAt(p.x));
}
function keepOrbitInside(camera, target) {
  if (insideHall(camera.position) || !insideHall(target)) {
    clampFactoryCamera(camera);
    return;
  }
  const { offset, probe } = orbitScratch;
  offset.subVectors(camera.position, target);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i += 1) {
    const mid = (lo + hi) / 2;
    if (insideHall(probe.copy(target).addScaledVector(offset, mid))) lo = mid;
    else hi = mid;
  }
  camera.position.copy(target).addScaledVector(offset, lo * 0.98);
}

function clampFactoryCamera(camera) {
  camera.position.x = THREE.MathUtils.clamp(
    camera.position.x,
    FACTORY_CAMERA_BOUNDS.minX,
    FACTORY_CAMERA_BOUNDS.maxX,
  );
  camera.position.y = THREE.MathUtils.clamp(
    camera.position.y,
    FACTORY_CAMERA_BOUNDS.minY,
    Math.min(FACTORY_CAMERA_BOUNDS.maxY, ceilingAt(camera.position.x)),
  );
  camera.position.z = THREE.MathUtils.clamp(
    camera.position.z,
    FACTORY_CAMERA_BOUNDS.minZ,
    FACTORY_CAMERA_BOUNDS.maxZ,
  );
}

function FactoryCameraController({
  controlsRef,
  walkingMode,
  xrActive,
  guided,
  keysRef,
  walkStepRef,
  walkLookRef,
  walkZoomRef,
}) {
  const camera = useThree((state) => state.camera);

  const moveCamera = useCallback((forwardAmount, strafeAmount) => {
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.0001) return;
    forward.normalize();

    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    camera.position.addScaledVector(forward, forwardAmount);
    camera.position.addScaledVector(right, strafeAmount);
    camera.position.y = WALK_EYE_HEIGHT;
    clampFactoryCamera(camera);
  }, [camera]);

  useEffect(() => {
    walkStepRef.current = walkingMode && !xrActive ? moveCamera : null;
    return () => {
      walkStepRef.current = null;
    };
  }, [walkingMode, xrActive, walkStepRef, moveCamera]);

  const lookCamera = useCallback((deltaX, deltaY) => {
    const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    euler.y -= deltaX * 0.004;
    euler.x = THREE.MathUtils.clamp(
      euler.x - deltaY * 0.003,
      -Math.PI / 2 + 0.08,
      Math.PI / 2 - 0.08,
    );
    camera.quaternion.setFromEuler(euler);
  }, [camera]);

  const zoomCamera = useCallback((deltaY) => {
    camera.fov = THREE.MathUtils.clamp(camera.fov + deltaY * 0.035, 30, WALK_MAX_FOV);
    camera.updateProjectionMatrix();
  }, [camera]);

  // Follow the canvas's shape with the opening lens (openingFov), but only
  // while the lens is still where it opened -- never undo a zoom.
  const size = useThree((state) => state.size);
  const openingLens = useRef(null);
  useEffect(() => {
    if (xrActive || guided || !size.height) return;
    const framedFov = openingFov(size.width / size.height);
    const fov = walkingMode ? Math.min(WALK_MAX_FOV, framedFov) : framedFov;
    if (openingLens.current == null || Math.abs(camera.fov - openingLens.current) < 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    openingLens.current = fov;
  }, [size, camera, walkingMode, xrActive, guided]);

  useEffect(() => {
    walkLookRef.current = walkingMode && !xrActive ? lookCamera : null;
    walkZoomRef.current = walkingMode && !xrActive ? zoomCamera : null;
    return () => {
      walkLookRef.current = null;
      walkZoomRef.current = null;
    };
  }, [walkingMode, xrActive, walkLookRef, walkZoomRef, lookCamera, zoomCamera]);

  useEffect(() => {
    if (!walkingMode || xrActive) return;

    const controls = controlsRef.current;
    const direction = new THREE.Vector3();
    if (controls) {
      direction.subVectors(controls.target, camera.position);
    } else {
      camera.getWorldDirection(direction);
    }
    direction.y = 0;
    if (direction.lengthSq() < 0.0001) direction.set(0, 0, -1);
    direction.normalize();

    camera.position.y = WALK_EYE_HEIGHT;
    if (camera.fov > WALK_MAX_FOV) {
      camera.fov = WALK_MAX_FOV;
      camera.updateProjectionMatrix();
    }
    clampFactoryCamera(camera);
    camera.lookAt(
      camera.position.x + direction.x,
      WALK_EYE_HEIGHT,
      camera.position.z + direction.z,
    );
  }, [walkingMode, xrActive, controlsRef, camera]);

  useFrame((_, delta) => {
    // In a headset the camera is the headset's; VRWalk keeps it in the hall.
    if (xrActive || guided) return;
    if (!walkingMode) {
      const controls = controlsRef.current;
      if (controls) keepOrbitInside(camera, controls.target);
      else clampFactoryCamera(camera);
      return;
    }

    const keys = keysRef.current;
    const forwardAmount = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const strafeAmount = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (forwardAmount === 0 && strafeAmount === 0) return;

    const length = Math.hypot(forwardAmount, strafeAmount) || 1;
    const speed = WALK_SPEED * (keys.ShiftLeft || keys.ShiftRight ? RUN_FACTOR : 1);
    const step = speed * Math.min(delta, 0.08) / length;
    moveCamera(forwardAmount * step, strafeAmount * step);
  });

  return null;
}

function SceneReadiness({ ready, onReady, onComplete, showFactory }) {
  const frames = useRef({ primary: 0, complete: 0 });
  useFrame(({ scene }) => {
    if (!ready) {
      if (scene.environment) markStartup("environment-ready");
      if (!scene.getObjectByName("cell-monitoring")) return;
      markStartup("monitoring-model-ready");
      if (showFactory && (!scene.environment || !scene.getObjectByName("hall-floor") || !scene.getObjectByName("factory-shell"))) return;
      if (++frames.current.primary === 2) {
        markStartup("first-interactive-factory");
        onReady();
      }
      return;
    }
    if (!ASSET_CELLS.every((cell) => scene.getObjectByName(cell.object))) return;
    if (showFactory && !scene.getObjectByName("factory-sign-asrlab")) return;
    if (++frames.current.complete === 2) {
      markStartup("full-factory");
      onComplete();
    }
  }, -90);
  return null;
}

export default function DigitalTwin({ liveStatus, onDataMode, onBackgroundAudioDucked, onImmersiveAudio,
  audioMix = DEFAULT_AUDIO_MIX, setAudioMix }) {
  const { language } = useLanguage();
  const tr = language === "tr";
  const viewportDisplay = useViewportDisplay();
  const mobileViewport = isMobileViewport(viewportDisplay);
  const [initialMobile] = useState(mobileViewport);
  const [selectedRobot, setSelectedRobot] = useState("gantry1");
  const [sceneReady, setSceneReady] = useState(false);
  const [sceneComplete, setSceneComplete] = useState(false);
  const markSceneReady = useCallback(() => setSceneReady(true), []);
  const markSceneComplete = useCallback(() => setSceneComplete(true), []);
  const [gripperOpen, setGripperOpen] = useState(0.5);
  const [showFactory, setShowFactory] = useState(true);
  const [panelOpen, setPanelOpen] = useState(!mobileViewport);
  const [manual, setManual] = useState(false);
  const [preview, setPreview] = useState(null);
  const animate = !panelOpen || !manual;
  const [historyPresentation] = useState(createHistoryPresentation);
  const [collisionMonitor] = useState(createCollisionMonitor);
  const [physicsAnalysis] = useState(createPhysicsAnalysis);
  const [kinematicsOpen, setKinematicsOpen] = useState(!mobileViewport);
  const [panelViewportMobile, setPanelViewportMobile] = useState(mobileViewport);
  // Apply the layout defaults when crossing the breakpoint and preserve
  // manual toggles while resizing within the same layout.
  if (panelViewportMobile !== mobileViewport) {
    setPanelViewportMobile(mobileViewport);
    setPanelOpen(!mobileViewport);
    setKinematicsOpen(!mobileViewport);
  }
  const [physicsRequested, setPhysicsRequested] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRequest, setHistoryRequest] = useState(null);
  const [historyMode, setHistoryMode] = useState(null);
  const [historyTrajectory, setHistoryTrajectory] = useState(null);
  const historyContext = useRef(null);
  const baseMode = manual ? "simulation" : liveStatus;
  useEffect(() => {
    onDataMode?.(historyMode || (manual ? "simulation" : null));
    return () => onDataMode?.(null);
  }, [historyMode, manual, onDataMode]);
  useEffect(() => {
    if (!panelOpen) {
      setManual(false);
      setPreview(null);
    }
  }, [panelOpen]);
  const changeManualMode = (enabled) => {
    setManual(enabled);
    if (enabled && !manual) {
      const live = latestJointStates();
      setPreview({
        jointAngles: live?.ur10e ?? MONITORING_HOME.jointAngles,
        kawasakiAngles: live?.kawasaki ?? MONITORING_HOME.kawasakiAngles,
        railPosition: live?.ur10eRail ?? MONITORING_HOME.railPosition,
        agvRailPosition: live?.agvRail ?? MONITORING_HOME.agvRailPosition,
      });
    }
    else if (!enabled) setPreview(null);
  };
  const changePreviewValue = (key) => (update) => setPreview((previous) => {
    if (!previous) return previous;
    const value = typeof update === 'function' ? update(previous[key]) : update;
    return { ...previous, [key]: value };
  });
  // Otokar MATISSE cell -- manual/demo only, no live telemetry yet. Axes are
  // millimetres of travel for 1-3 and degrees for 4-5; see gantryAxes.js.
  // Both portals share one runway, so they start at different stations along
  // it -- see OTOKAR_ROBOT_HOME.
  const [gantryAxes, setGantryAxes] = useState(OTOKAR_ROBOT_HOME);
  const [walkingMode, setWalkingMode] = useState(true);
  const [spatialMode, setSpatialMode] = useState("");
  const [engineering, setEngineering] = useState(DEFAULT_ENGINEERING);
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [spatialStore] = useState(createSpatialStore);
  const [cellSelection, setCellSelection] = useState("door-assembly");
  const [projection, setProjection] = useState(null);
  const [points, setPoints] = useState([]);
  const [unit, setUnit] = useState("m");
  const [quality, setQuality] = useState(savedQuality);
  const [renderOptions, setRenderOptions] = useState(savedRenderOptions);
  const [adaptiveOverride, setAdaptive] = useState(null);
  const adaptive = adaptiveOverride ?? quality === "balanced";
  const [adaptiveFactor, setAdaptiveFactor] = useState(1);
  const [lightingId, setLightingId] = useState("standard");
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [cameraRestore, setCameraRestore] = useState(null);
  const clearCameraRestore = useCallback(() => setCameraRestore(null), []);
  const [xrStats, setXrStats] = useState(Boolean(VR_OPTIONS.stats));
  const [slowWalk, setSlowWalk] = useState(false);
  const viewportRef = useRef(null);
  const presentationSnapshot = useRef(null);
  const captureRequest = useRef(null);
  const layersActive = Object.keys(layers).some((key) => key !== "selected" && layers[key]);
  const vrSupported = useVRSupported();
  const inVR = useXRSessionActive();
  // The headset shading profile: on the Quest browser from the first frame (so
  // entering VR recompiles nothing), elsewhere only while a session runs.
  const headsetShading = IS_QUEST_BROWSER || inVR;
  const xrGraphics = headsetShading || quality === "vr";
  const qualityProfile = xrGraphics ? QUALITY_PRESETS.vr : applyRenderOptions(QUALITY_PRESETS[quality], renderOptions);
  const castShadows = headsetShading ? VR_OPTIONS.shadows !== "off" : qualityProfile.shadows > 0;
  const compactTextures = React.useDeferredValue(xrGraphics || (renderOptions.texture ? renderOptions.texture === "compact" : quality === "performance"));
  const lighting = headsetShading ? LIGHTING_PRESETS.standard : LIGHTING_PRESETS[lightingId];
  const exposure = LIGHTING.exposure * lighting.exposure;
  const scaleResolution = adaptive && !headsetShading && sceneComplete;
  const renderSettings = resolveRenderSettings({
    quality,
    qualityProfile,
    headsetShading,
    viewport: viewportDisplay,
    scaleResolution,
    adaptiveFactor,
    resolution: xrGraphics ? undefined : renderOptions.resolution,
    antialiasing: xrGraphics ? undefined : renderOptions.aa,
    aoOverride: !xrGraphics && Boolean(renderOptions.ao),
  });
  const canvasDpr = renderSettings.dpr;
  useEffect(() => {
    onImmersiveAudio?.(inVR);
    return () => onImmersiveAudio?.(false);
  }, [inVR, onImmersiveAudio]);
  useEffect(() => {
    try { window.localStorage.setItem(QUALITY_STORAGE_KEY, quality); } catch { /* Storage is optional. */ }
  }, [quality]);
  useEffect(() => {
    try { window.localStorage.setItem(RENDER_OPTIONS_KEY, JSON.stringify(renderOptions)); } catch { /* Storage is optional. */ }
  }, [renderOptions]);
  useEffect(() => {
    if (!inVR) return;
    setProjection(null);
    setSpatialMode("");
    setEngineering(DEFAULT_ENGINEERING);
    setLayers(DEFAULT_LAYERS);
    setPoints([]);
  }, [inVR]);
  // The realistic look (Realism.js) is the desktop's only look; a headset
  // keeps the classic rig, as its frame budget has no room for the extra
  // passes. Scenario names stay in Mira's topic browser and narration, so
  // the production floor remains free of floating signs.
  const realistic = showFactory && !headsetShading;
  // Decoration the headset leaves out unless ?vrscenery=full.
  const fullScenery = !headsetShading || VR_OPTIONS.scenery === "full";
  // Everyone else looking at the hall, and this page's own place in it.
  usePresence(inVR ? "vr" : "desktop");
  // Enter VR first asks the wearer's name (VisitorName.js); only people in VR
  // go by a name, so it is dropped again on leaving.
  const [askVRName, setAskVRName] = useState(false);
  useEffect(() => {
    if (!inVR) setPresenceName("");
  }, [inVR]);
  const [infoTarget, setInfoTarget] = useState(null);
  const closeInfo = useCallback(() => setInfoTarget(null), []);
  const selectedAsset = ASSET_BY_ID[infoTarget];
  const selectedCell = selectedAsset?.cellId ?? cellSelection;
  const analysisCell = COLLISION_CELLS.find(({ cellId }) => cellId === selectedCell);
  const inspectFullDetail = selectedCell === "bus-inspection" || engineering.measuring || engineering.section.enabled;
  const otokarLod = VR_OPTIONS.lod ?? (headsetShading ? "vr" :
    inspectFullDetail ? "hi" : qualityProfile.inspectionLod ?? "auto");
  const pickable = (asset) => canSelectSceneAsset(asset, engineering, ASSET_BY_ID[engineering.isolate]);
  const infoRobot = ROBOTS[infoTarget] ? infoTarget : null;
  const infoContext = useMemo(() => ({ animate, language }), [animate, language]);
  const cameraViews = useFactoryCamera();
  const { stop: releaseCamera } = cameraViews;
  const [walkReturnRequest, setWalkReturnRequest] = useState(null);
  const walkReturnSerial = useRef(0);
  const completedTourSerial = useRef(null);
  const leaveEngineering = useCallback(() => {
    setEngineering(DEFAULT_ENGINEERING);
    setLayers((previous) => ({ ...previous, frames: false }));
    setPoints([]);
  }, []);
  const openSpatial = (mode) => {
    if (inVR) return;
    if (spatialMode === "engineering" && mode !== "engineering") leaveEngineering();
    setSpatialMode(mode);
    if (mode) {
      setPanelOpen(false);
      setHistoryOpen(false);
      setPresentationOpen(false);
    }
  };
  const toggleSpatial = (mode) => openSpatial(spatialMode === mode ? "" : mode);
  const openHistory = (view, robotId) => {
    if (inVR) return;
    openSpatial("");
    setPanelOpen(false);
    setPresentationOpen(false);
    closeInfo();
    setHistoryRequest({ view, robotId });
    setHistoryOpen(true);
  };
  const openPresentation = () => {
    if (inVR) return;
    openSpatial("");
    setPanelOpen(false);
    setHistoryOpen(false);
    closeInfo();
    setPresentationOpen(true);
  };
  const prepareGuideScene = useCallback(() => {
    releaseCamera();
    setProjection(null);
    leaveEngineering();
    setSpatialMode((mode) => mode === "engineering" ? "" : mode);
    setWalkReturnRequest(null);
    setWalkingMode(false);
    setShowFactory(true);
    setPanelOpen(false);
    setHistoryOpen(false);
    closeInfo();
  }, [closeInfo, releaseCamera, leaveEngineering]);
  const guide = useGuideTour({ inVR, prepareScene: prepareGuideScene });
  const stopGuide = guide.stop;
  const cameraRequest = guide.request || cameraViews.request || walkReturnRequest;

  useEffect(() => {
    onBackgroundAudioDucked?.(inVR || (guide.active && !guide.session?.paused));
    return () => onBackgroundAudioDucked?.(false);
  }, [guide.active, guide.session?.paused, inVR, onBackgroundAudioDucked]);

  const prepareCameraScene = () => {
    guide.stop();
    setProjection(null);
    setWalkReturnRequest(null);
    setWalkingMode(false);
    setShowFactory(true);
    setPanelOpen(false);
    closeInfo();
  };

  const pickTarget = (id) => {
    if (cameraViews.touring) releaseCamera();
    setInfoTarget(id);
    if (ASSET_BY_ID[id]) setCellSelection(ASSET_BY_ID[id].cellId);
    if (window.matchMedia('(max-width: 640px)').matches) setPanelOpen(false);
  };
  const pickSceneTarget = (id) => {
    if (!inVR && infoTarget === id) closeInfo();
    else pickTarget(id);
  };
  const focusAsset = (id) => {
    const asset = ASSET_BY_ID[id];
    if (!asset) return;
    prepareCameraScene();
    setInfoTarget(id);
    setCellSelection(asset.cellId);
    cameraViews.select(asset.shot);
  };
  const applyVerificationLink = useRef(null);
  applyVerificationLink.current = () => {
    if (!window.location.search.includes("vvAsset=")) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("vvAsset");
    if (!Object.hasOwn(ASSET_BY_ID, id)) return;
    focusAsset(id);
    setLayers((previous) => ({ ...previous, frames: true }));
    if (params.get("vvHistory") === "1" && (id === "ur10e" || id === "kawasaki")) openHistory("analytics", id);
  };
  useEffect(() => {
    if (sceneComplete) applyVerificationLink.current();
  }, [sceneComplete]);
  const selectCell = (id) => {
    if (id && !ASSET_CELL_BY_ID[id]) return;
    closeInfo();
    setCellSelection(id || null);
  };
  const focusCell = (id) => {
    const cell = ASSET_CELL_BY_ID[id];
    if (!cell || inVR) return;
    prepareCameraScene();
    setCellSelection(id);
    cameraViews.select(cell.shot);
  };
  const showProjection = (view, cell = null) => {
    if (inVR) return;
    guide.stop();
    releaseCamera();
    setWalkReturnRequest(null);
    setWalkingMode(false);
    setProjection({ view, cell });
  };
  const addPoint = useCallback((point) => setPoints((previous) => [...previous.slice(-22 - previous.length % 2), point]), []);
  const updateEngineering = (change) => setEngineering((previous) => ({ ...previous, ...change }));
  const updateLayers = (change) => setLayers((previous) => ({ ...previous, ...change }));
  const readGuideContext = () => {
    const shot = cameraRequest?.shot;
    const cell = ASSET_CELLS.find((group) => group.shot === shot || group.assets.some((asset) => asset.shot === shot));
    const feed = (id) => {
      const f = readRobotFeed(id);
      return {
        status: f.status,
        transport: f.transport,
        ageMs: f.ageMs,
        timestamp: f.timestamp ?? null,
        cadenceMs: f.cadenceMs ?? null,
        joints: f.joints ?? null,
        rail: f.rail ?? null,
      };
    };
    const urFeed = feed('ur10e');
    const kawFeed = feed('kawasaki');
    const hist = historyContext.current?.() ?? { mode: baseMode };
    const latestTimestamp = Math.max(urFeed.timestamp || 0, kawFeed.timestamp || 0) || null;
    const activeEngineeringTool = engineering.measuring
      ? 'measure'
      : engineering.section.enabled
        ? 'section'
        : engineering.xray
          ? 'xray'
          : engineering.wireframe
            ? 'wireframe'
            : engineering.isolate
              ? 'isolate'
              : null;
    return {
      assetId: infoTarget,
      cellId: selectedCell ?? cell?.id,
      language,
      spatial: !inVR,
      visualizationMode: presenting ? 'presentation' : projection ? `orthographic-${projection.view}` : walkingMode ? 'walk' : 'orbit',
      cameraPreset: shot ?? (projection ? projection.view : walkingMode ? 'walk' : 'orbit'),
      dataMode: historyMode || baseMode,
      latestTimestamp,
      replayTimestamp: hist.replayTimestamp ?? null,
      engineeringTool: activeEngineeringTool,
      quality,
      history: hist,
      feeds: { ur10e: urFeed, kawasaki: kawFeed },
    };
  };

  useEffect(() => {
    if (inVR || !showFactory) releaseCamera();
  }, [inVR, showFactory, releaseCamera]);

  const xrOriginRef = useRef(null);

  const liveUrTool = useRef(null);
  const liveKawTool = useRef(null);
  const ur10eGroupRef = useRef(null);
  const agvGroupRef = useRef(null);
  // Each fastening cell's driver handle, and whether its operator holds it.
  const tableAssist = { handleRef: useRef(null), activeRef: useRef(false) };
  // The door cell's operator is choreographed by its program instead
  // (DoorFasteningTasks.js): it writes her pose here every frame.
  const doorAssist = { activeRef: useRef(false), operatorRef: useRef(null) };
  // Refs the IFARLAB tasks drive the two arms through (IfarlabTasks.js).
  const urJointsRef = useRef(null);
  const urToolRef = useRef(null);
  const urDriveRef = useRef(null);
  const urGripRef = useRef(null);
  const kawJointsRef = useRef(null);
  const kawToolRef = useRef(null);
  const kawDriveRef = useRef(null);
  const urTask = useMemo(() => ({
    jointsRef: urJointsRef, toolRef: urToolRef, driveRef: urDriveRef, gripRef: urGripRef, groupRef: ur10eGroupRef,
  }), []);
  const kawTask = useMemo(() => ({
    jointsRef: kawJointsRef, toolRef: kawToolRef, driveRef: kawDriveRef, groupRef: agvGroupRef,
  }), []);
  const robotTargets = PRIMARY_ROBOT_TARGETS;
  const controlsRef = useRef(null);
  // The page's own camera. During a session R3F swaps in the headset's, so
  // VRWalk reads where the desktop view was from this.
  const desktopCameraRef = useRef(null);
  const choosePresentationShot = (shot) => {
    guide.stop();
    setProjection(null);
    setWalkReturnRequest(null);
    setWalkingMode(false);
    setShowFactory(true);
    cameraViews.select(shot);
  };
  const beginPresentation = () => {
    const camera = desktopCameraRef.current;
    if (!camera || inVR || presenting) return;
    presentationSnapshot.current = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov,
      target: controlsRef.current?.target.clone(), walkingMode, projection, showFactory, panelOpen, historyOpen,
      spatialMode, engineering, layers, points, infoTarget, cellSelection, mobileViewport };
    setPresenting(true);
    choosePresentationShot("overview");
  };
  const closePresentation = useCallback(() => {
    setPresentationOpen(false);
    const previous = presentationSnapshot.current;
    if (!previous) return;
    setPresenting(false);
    presentationSnapshot.current = null;
    captureRequest.current?.(null);
    captureRequest.current = null;
    stopGuide();
    releaseCamera();
    if (document.fullscreenElement === viewportRef.current) document.exitFullscreen?.().catch(() => {});
    setWalkingMode(previous.walkingMode);
    setProjection(previous.projection);
    setShowFactory(previous.showFactory);
    if (previous.mobileViewport === mobileViewport) setPanelOpen(previous.panelOpen);
    setHistoryOpen(previous.historyOpen);
    setSpatialMode(previous.spatialMode);
    setEngineering(previous.engineering);
    setLayers(previous.layers);
    setPoints(previous.points);
    setInfoTarget(previous.infoTarget);
    setCellSelection(previous.cellSelection);
    setCameraRestore({
      position: previous.position,
      quaternion: previous.quaternion,
      fov: previous.fov,
      target: previous.target,
    });
  }, [stopGuide, releaseCamera, mobileViewport]);
  useEffect(() => {
    if (!inVR) return;
    closePresentation();
  }, [inVR, closePresentation]);
  useEffect(() => {
    if (!presentationOpen) return undefined;
    const escape = (event) => {
      if (event.key === "Escape" && !document.fullscreenElement) closePresentation();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [presentationOpen, closePresentation]);
  const captureViewport = (caption) => import("../components/PresentationPanel").then(({ downloadViewport }) => new Promise((resolve, reject) => {
    if (captureRequest.current) { reject(new Error("capture pending")); return; }
    captureRequest.current = (canvas) => {
      if (!canvas) { reject(new Error("capture cancelled")); return; }
      downloadViewport(canvas, caption).then(resolve, reject);
    };
  }));
  const resetWalk = () => {
    if (inVR || !desktopCameraRef.current) return;
    guide.stop();
    releaseCamera();
    setProjection(null);
    setShowFactory(true);
    setWalkingMode(false);
    setWalkReturnRequest({
      shot: "walkStart", serial: ++walkReturnSerial.current, workspace: true,
      pose: { eye: OPENING_EYE, target: [ORBIT_TARGET[0], WALK_EYE_HEIGHT, ORBIT_TARGET[2]],
        fov: Math.min(WALK_MAX_FOV, openingFov(desktopCameraRef.current.aspect)) },
    });
  };
  const runSpatialAction = ({ id, target, enabled }) => {
    if (inVR) return;
    switch (id) {
      case "select-asset":
      case "open-asset-info":
        if (ASSET_BY_ID[target]) pickTarget(target);
        break;
      case "focus-asset":
        if (ASSET_BY_ID[target]) focusAsset(target);
        break;
      case "open-replay":
      case "replay-timeline":
      case "open-analytics":
      case "history-analytics":
      case "history-events":
      case "history-quality":
        openHistory({
          "open-replay": "timeline",
          "replay-timeline": "timeline",
          "open-analytics": "analytics",
          "history-analytics": "analytics",
          "history-events": "events",
          "history-quality": "quality",
        }[id], target === "ur10e" || target === "kawasaki" ? target : undefined);
        break;
      case "seek-replay":
        if (Number.isFinite(Number(target)) && historyContext.current?.()?.seek) {
          openHistory("timeline");
          historyContext.current().seek(Number(target));
        }
        break;
      case "return-live":
        setManual(false);
        setPreview(null);
        if (historyRequest) setHistoryRequest({ view: "live" });
        break;
      case "open-map":
      case "map":
        openSpatial("map");
        break;
      case "open-engineering":
      case "engineering":
        openSpatial("engineering");
        break;
      case "toggle-frames":
        updateLayers({ frames: !layers.frames });
        break;
      case "toggle-layer":
        if (Object.hasOwn(layers, target)) {
          updateLayers({ [target]: typeof enabled === "boolean" ? enabled : !layers[target] });
        }
        break;
      case "start-tour":
        guide.start();
        break;
      case "stop-tour":
        guide.stop();
        break;
      case "focus-cell":
        focusCell(target);
        break;
      case "cell-top":
        if (ASSET_CELL_BY_ID[target]) showProjection("top", target);
        break;
      case "isolate":
        if (ASSET_BY_ID[target]) {
          pickTarget(target);
          openSpatial("engineering");
          updateEngineering({ isolate: target });
        } else if (ASSET_CELL_BY_ID[target]) {
          selectCell(target);
          openSpatial("engineering");
          updateEngineering({ isolate: target });
        }
        break;
      case "restore-view":
      case "restore":
        openSpatial("");
        leaveEngineering();
        closeInfo();
        setCellSelection(null);
        resetWalk();
        break;
      default:
        break;
    }
  };
  useEffect(() => {
    const session = guide.session;
    if (inVR || session?.mode !== "tour" || session.phase !== "complete" ||
        completedTourSerial.current === session.serial) return;
    const camera = desktopCameraRef.current;
    if (!camera) return;
    completedTourSerial.current = session.serial;
    setWalkReturnRequest({
      shot: "walkStart",
      serial: ++walkReturnSerial.current,
      workspace: true,
      pose: {
        eye: OPENING_EYE,
        target: [ORBIT_TARGET[0], WALK_EYE_HEIGHT, ORBIT_TARGET[2]],
        fov: Math.min(WALK_MAX_FOV, openingFov(camera.aspect)),
      },
    });
  }, [guide.session, inVR]);
  const walkKeysRef = useRef({});
  const walkStepRef = useRef(null);
  const walkLookRef = useRef(null);
  const walkZoomRef = useRef(null);
  const walkMouseRef = useRef({ dragging: false, x: 0, y: 0 });

  // On-screen equivalents of the mouse gestures (left-drag orbit, scroll
  // zoom) for the view-control buttons -- mutate the camera directly and
  // call controls.update(), same as what OrbitControls does per drag frame.
  const ROTATE_STEP = Math.PI / 10;

  const orbitBy = (deltaTheta, deltaPhi) => {
    if (projection) { setProjection(null); return; }
    if (guide.active) guide.stop();
    if (cameraViews.request) releaseCamera();
    setWalkReturnRequest(null);
    const controls = controlsRef.current;
    if (!controls) return;
    const camera = controls.object;
    const offset = new THREE.Vector3()
      .copy(camera.position)
      .sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += deltaTheta;
    spherical.phi = THREE.MathUtils.clamp(
      spherical.phi + deltaPhi,
      0.05,
      controls.maxPolarAngle,
    );
    spherical.makeSafe();
    offset.setFromSpherical(spherical);
    camera.position.copy(controls.target).add(offset);
    keepOrbitInside(camera, controls.target);
    camera.lookAt(controls.target);
    controls.update();
  };

  /*
   * Orbit zoom, shared by the wheel and the +/- buttons. Out: the camera backs
   * away from the target -- and where it cannot, because it is already against
   * the building's walls or at the distance limit, the lens widens instead, so
   * zooming out always shows more. In: the lens narrows back to its normal
   * field first, then the camera moves in. OrbitControls' own zoom is off: its
   * dolly stops dead at the wall, which is why zooming out did nothing.
   */
  const zoomBy = (factor) => {
    if (guide.active) guide.stop();
    if (cameraViews.request) releaseCamera();
    setWalkReturnRequest(null);
    const controls = controlsRef.current;
    if (!controls) return;
    const camera = controls.object;
    if (camera.isOrthographicCamera) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom / factor, 0.5, 5);
      camera.updateProjectionMatrix();
      return;
    }
    const baseFov = openingFov(camera.aspect);
    if (factor < 1 && camera.fov > baseFov + 0.01) {
      camera.fov = Math.max(baseFov, camera.fov * factor);
      camera.updateProjectionMatrix();
      return;
    }
    const offset = new THREE.Vector3()
      .copy(camera.position)
      .sub(controls.target);
    const before = camera.position.clone();
    const distance = THREE.MathUtils.clamp(
      offset.length() * factor,
      controls.minDistance,
      controls.maxDistance,
    );
    offset.setLength(distance);
    camera.position.copy(controls.target).add(offset);
    keepOrbitInside(camera, controls.target);
    const moved = camera.position.distanceTo(before);
    if (factor > 1 && moved < 0.05) {
      camera.fov = Math.min(Math.max(MAX_FOV, baseFov), camera.fov * factor);
      camera.updateProjectionMatrix();
    }
    controls.update();
  };

  const moveWalkBy = (forwardAmount, strafeAmount) => {
    // One press of an on-screen arrow is a two-metre step.
    walkStepRef.current?.(forwardAmount * 2, strafeAmount * 2);
  };

  /*
   * Dragging the viewport: looks around in walk mode, orbits otherwise.
   *
   * The orbit is driven here rather than by OrbitControls' own pointer
   * handling, which never saw the drag in this layout (its listeners sit on an
   * element the viewport's own handlers and overlays shadow), so the view
   * would not turn. Pointer events, so a touch drag orbits too.
   */
  const orbitRef = useRef(null);
  orbitRef.current = orbitBy;
  const pointerDownRef = useRef(null);
  const wheelRef = useRef(null);
  const handleViewportMouseDown = (event) => {
    if (event.button !== 0 || engineering.measuring) return;
    if (guide.active) guide.stop();
    event.preventDefault();
    walkMouseRef.current = {
      dragging: true,
      x: event.clientX,
      y: event.clientY,
    };
  };

  const handleViewportWheel = (event) => {
    event.preventDefault();
    if (walkingMode) {
      walkZoomRef.current?.(event.deltaY);
      return;
    }
    zoomBy(event.deltaY > 0 ? 1.1 : 1 / 1.1);
  };

  pointerDownRef.current = handleViewportMouseDown;
  wheelRef.current = handleViewportWheel;

  /*
   * Native capture-phase listeners for drag and wheel on the 3D view. The
   * wheel one is non-passive so it can stop the page scrolling.
   */
  useEffect(() => {
    const inViewport = (event) => {
      const t = event.target;
      return t instanceof Element && Boolean(t.closest(".twin-render-surface"));
    };
    const down = (event) => { if (inViewport(event)) pointerDownRef.current?.(event); };
    const wheel = (event) => { if (inViewport(event)) wheelRef.current?.(event); };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("wheel", wheel, { capture: true, passive: false });
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("wheel", wheel, { capture: true });
    };
  }, []);

  useEffect(() => {
    const onMouseMove = (event) => {
      const mouse = walkMouseRef.current;
      if (!mouse.dragging) return;

      const deltaX = event.clientX - mouse.x;
      const deltaY = event.clientY - mouse.y;
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      if (walkingMode) walkLookRef.current?.(deltaX, deltaY);
      else orbitRef.current?.(-deltaX * 0.0045, -deltaY * 0.0045);
    };
    const onMouseUp = () => {
      walkMouseRef.current.dragging = false;
    };

    window.addEventListener("pointermove", onMouseMove);
    window.addEventListener("pointerup", onMouseUp);
    window.addEventListener("pointercancel", onMouseUp);
    return () => {
      window.removeEventListener("pointermove", onMouseMove);
      window.removeEventListener("pointerup", onMouseUp);
      window.removeEventListener("pointercancel", onMouseUp);
      walkMouseRef.current.dragging = false;
    };
  }, [walkingMode]);

  useEffect(() => {
    if (!walkingMode || inVR) {
      walkKeysRef.current = {};
      return undefined;
    }

    const walkKeys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
    const onKeyDown = (event) => {
      const editing = event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable]");
      if (editing || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (!walkKeys.has(event.code)) return;
      event.preventDefault();
      walkKeysRef.current[event.code] = true;
    };
    const onKeyUp = (event) => {
      if (walkKeys.has(event.code)) delete walkKeysRef.current[event.code];
    };
    const clearWalkKeys = () => { walkKeysRef.current = {}; };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearWalkKeys);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearWalkKeys);
      clearWalkKeys();
    };
  }, [walkingMode, inVR]);

  useEffect(() => {
    if (!showFactory && walkingMode) setWalkingMode(false);
  }, [showFactory, walkingMode]);

  const handleCameraArrive = (serial, shot) => {
    if (guide.request) {
      guide.arrive(serial, shot);
    } else if (cameraViews.request) {
      cameraViews.arrive(serial, shot);
    } else if (walkReturnRequest?.serial === serial && walkReturnRequest.shot === shot) {
      setWalkReturnRequest(null);
      setWalkingMode(true);
    }
  };

  return (
    <div className="dt-wrapper">
      <div className={`twin-layout${presenting && !inVR ? " is-presenting" : ""}`}>
        <aside className={`twin-sidebar${panelOpen ? " is-open" : ""}`} aria-label={tr ? "Robot izleme" : "Robot monitoring"}>
          <button type="button" className="twin-panel-toggle" aria-expanded={panelOpen}
            aria-controls="twin-control-panel" onClick={() => { if (!panelOpen) { openSpatial(""); setHistoryOpen(false); setPresentationOpen(false); } setPanelOpen(!panelOpen); }}>
            <span className="twin-panel-icon"><ViewportIcon name="monitoring" /></span>
            <span>{tr ? "Robot izleme" : "Robot monitoring"}</span>
            <span className="twin-panel-chevron"><ViewportIcon name="chevron" /></span>
          </button>
          <div id="twin-control-panel" className="twin-sidebar-content" hidden={!panelOpen}>
            {panelOpen && (
              <ControlPanel
                onManualChange={changeManualMode}
                assetExplorer={{ selected: infoTarget, onSelect: pickTarget, onFocus: focusAsset,
                  onClear: () => { closeInfo(); setCellSelection(null); },
                  onEngineering: (id) => { pickTarget(id); openSpatial("engineering"); } }}
                selectedRobot={selectedRobot}
                setSelectedRobot={setSelectedRobot}
                jointAngles={preview?.jointAngles}
                setJointAngles={changePreviewValue('jointAngles')}
                kawasakiAngles={preview?.kawasakiAngles}
                setKawasakiAngles={changePreviewValue('kawasakiAngles')}
                railPosition={preview?.railPosition}
                setRailPosition={changePreviewValue('railPosition')}
                agvRailPosition={preview?.agvRailPosition}
                setAgvRailPosition={changePreviewValue('agvRailPosition')}
                animate={animate}
                gripperOpen={gripperOpen}
                setGripperOpen={setGripperOpen}
                showFactory={showFactory}
                setShowFactory={setShowFactory}
                gantryAxes={gantryAxes}
                setGantryAxes={setGantryAxes}
              />
            )}
          </div>
        </aside>

        <div ref={viewportRef}
          className={`twin-viewport${walkingMode ? " walking-mode" : ""}${spatialMode ? " has-spatial-panel" : ""}${engineering.measuring ? " is-measuring" : ""}`}
        >
          {!sceneReady && <SceneLoading />}
          {sceneReady && !sceneComplete && <SceneLoading background />}
          <Canvas
            className="twin-render-surface"
            shadows={castShadows}
            gl={{
              // The desktop composer supplies AA; direct desktop Performance mode
              // avoids multisampling the default buffer. Mobile keeps default
              // MSAA so direct Performance fallback stays crisp too.
              antialias: IS_QUEST_BROWSER || initialMobile,
              alpha: false,
              powerPreference: "high-performance",
              toneMapping: THREE.AgXToneMapping,
              toneMappingExposure: exposure,
            }}
            style={{ position: "absolute", inset: 0, background: "#253241" }}
            dpr={canvasDpr}
            /* The opening view; see OPENING_EYE. */
            camera={{ position: OPENING_EYE, fov: BASE_FOV, near: 0.05, far: 150 }}
            onCreated={(state) => {
              desktopCameraRef.current = state.camera;
              markStartup("canvas-created");
            }}
          >
            <XR store={xrStore}>
                <FactoryExposure value={exposure} />
                <FactoryAnimationClock />
                {scaleResolution && <AdaptiveResolution onTier={setAdaptiveFactor} />}
                {presenting && !inVR && <CaptureFrame request={captureRequest} />}
                {/* Keep distance fog beyond the interior and its inspection cells. */}
                <RealismContext.Provider value={realistic}>
                <ClearcoatContext.Provider value={realistic && Boolean(qualityProfile.clearcoat)}>
                <Scene
                  showGrid={!showFactory}
                  interior={showFactory}
                  fogNear={showFactory ? 30 : 42}
                  fogFar={showFactory ? 115 : 95}
                  headset={headsetShading}
                  softShadows={headsetShading && VR_OPTIONS.shadows === "soft"}
                  castShadows={castShadows}
                  realism={realistic}
                  areaLights={Boolean(qualityProfile.areaLights) && !renderSettings.mobile}
                  shadowResolution={qualityProfile.shadows}
                  shadowHz={renderSettings.shadowHz}
                  lighting={lighting}
                  shafts={false}
                  compactFixtures={qualityProfile.compactFixtures}
                >
                  <Suspense fallback={null}>
                    <OtokarPickPlace preview={preview}
                      urToolRef={liveUrTool} kawToolRef={liveKawTool} historyPresentation={historyPresentation}
                      trajectory={inVR ? null : historyTrajectory} />
                  </Suspense>
                  {sceneReady && <Suspense fallback={null}>
                  {/* The whole workcell hangs off this one group, so
                      IFARLAB_OFFSET moves all of it together, unchanged in every
                      internal dimension. It is the only thing to edit to
                      reposition the cell. */}
                  <group name="cell-pickPlace" position={IFARLAB_OFFSET}>
                    {/* UR10e sits on its own 7th-axis carriage (UR10eMount), which
                        rides the fixed rail rendered in EnvironmentElements
                        (base_link.stl). railPosition is that 7th axis --
                        ur10e_base_to_robot_mount from Mongo (metres along the
                        rail) when live, or the slider in ControlPanel otherwise. */}
                    <group
                      name="demo-ur10e"
                      ref={ur10eGroupRef}
                      userData={{ collisionRail: true }}
                      position={[-0.147, 0.58635, -1.115]}
                    >
                      <UR10eMount />
                      <UR10eRobot
                        jointAngles={[0, -90, 0, -90, 0, 0]}
                        gripperOpen={gripperOpen}
                        animate={animate}
                        telemetryId="demo-ur10e"
                        jointsRef={urTask.jointsRef}
                        toolRef={urTask.toolRef}
                        driveRef={urTask.driveRef}
                        gripRef={urTask.gripRef}
                      />
                    </group>
                    <group
                      name="demo-kawasaki"
                      ref={agvGroupRef}
                      userData={{ collisionRail: true }}
                      position={[-2.301949, 0.17, -.530401]}
                      rotation={[0, Math.PI / 2, 0]}
                    >
                      {/* AGV (OTA) base -- ota_base.xacro is the true root of the
                          "mobile_manipulator" spawn; the arm mounts on top of it
                          via manipulator_base_link + the rs005l joint below. */}
                      <AGVBase />
                      <group
                        position={[0.001, 0.263, 0.26]}
                        rotation={[0, Math.PI, 0]}
                      >
                        <KawasakiRobot
                          jointAngles={[0, 20, -30, 0, 45, 0]}
                          animate={animate}
                          gripperOpen={gripperOpen}
                          telemetryId="demo-kawasaki"
                          jointsRef={kawTask.jointsRef}
                          toolRef={kawTask.toolRef}
                          driveRef={kawTask.driveRef}
                        />
                      </group>
                    </group>
                    {/* In a headset the training infeed runs through the
                        fence panel in front of the conveyor, so it opens. */}
                    <EnvironmentElements infeedOpening={inVR} />
                    {/* Pick and place, chassis inspection: the cell's jobs,
                        run whenever the engine is on. */}
                    <IfarlabTasks active={animate} ur={urTask} kawasaki={kawTask} />
                    <IfarlabCabinet />
                    <CellDressing running={animate} />
                  </group>
                  </Suspense>}
                  {sceneReady && <IfarlabCellCopies active={animate} inVR={inVR} tableAssist={tableAssist} doorAssist={doorAssist} />}
                  {/* Each robot's camera view, rendered small for the panel. */}
                  {sceneReady && panelOpen && !inVR && <RobotCameraFeeds ur={{ toolRef: liveUrTool }} kawasaki={{ toolRef: liveKawTool }} fps={6} />}
                  {sceneReady && <Suspense fallback={null}>
                  <OtokarCell
                    show
                    robotAxes={gantryAxes}
                    showBus
                    showRails
                    lodMode={otokarLod}
                    animate={animate}
                    animationSpeed={OTOKAR_DEMO_SPEED}
                  />
                  {/* Camera exposures follow the inspection run reported on the hall monitor. */}
                  <BodyInspection active={animate} />
                  </Suspense>}
                  {/* Other people on the page, as workers where they stand. */}
                  <Visitors />
                  {/* Click (or point and trigger) a robot for its details. */}
                  {!engineering.measuring && <RobotHitBoxes targets={robotTargets.filter(pickable)} onSelect={pickSceneTarget} />}
                  {!inVR && !engineering.measuring && <RobotHitBoxes targets={FACTORY_ASSET_PICK_TARGETS.filter(pickable)} onSelect={pickSceneTarget} />}
                  {!inVR && layers.selected && selectedAsset && pickable(selectedAsset) &&
                    <AssetSelectionMarker key={selectedAsset.id} asset={selectedAsset} />}
                  {inVR && infoRobot && (
                    <RobotInfoPanel3D robotId={infoRobot} context={infoContext} onClose={closeInfo} />
                  )}
                  <Factory show={showFactory} compactTextures={compactTextures} />
                  {showFactory && (
                    <Suspense fallback={null}>
                      <HallFloor
                        reflectionSize={renderSettings.mobile && renderOptions.reflections == null && quality === "balanced" ? 0 : qualityProfile.reflections}
                        reflectionReady={sceneComplete}
                        planarReflection={!renderSettings.mobile && qualityProfile.reflections >= 256}
                        planarResolution={qualityProfile.reflections >= 512 ? 640 : 512}
                        planarEvery={quality === "photorealistic" ? 1 : 2}
                        anisotropyLimit={qualityProfile.anisotropy}
                        compactTextures={compactTextures}
                      />
                    </Suspense>
                  )}
                  {showFactory && sceneReady && (
                    <Suspense fallback={null}>
                      {/* Parked presentation buses; the Otokar inspection bus
                          remains the separate, dimensioned CAD model above.
                          Left out in a headset, with the other moving
                          decoration below (fullScenery). */}
                      <group name="engineering-decoration">
                      {fullScenery && PARKED_BUSES.map(({ shuttle, ...bus }) => (shuttle
                        ? <BusShuttle key={bus.livery} livery={bus.livery} startsInA={bus.position[0] === BAY_A[0]} />
                        : <Bus key={bus.livery} {...bus} />))}
                      <FactoryMarkings />
                      <Walkway />
                      <FactoryWayfinding />
                      <Suspense fallback={null}>
                        <Workwear />
                      </Suspense>
                      <WallLogos />
                      <HallMonitor />
                      <SafetyEquipment />
                      <ServerCabinets />
                      {fullScenery && <Forklift />}
                      {fullScenery && <FloorCleaner />}
                      <GarageDoors />
                      {fullScenery && <Yard />}
                      {fullScenery && <Drones />}
                      </group>
                      <group name="engineering-workers"><Workers inVR={inVR} tableAssist={tableAssist} doorAssist={doorAssist} /></group>
                    </Suspense>
                  )}
                </Scene>
                </ClearcoatContext.Provider>
                </RealismContext.Provider>
                {/* Subscribe after the robot task components have mounted.
                    A camera outside this Suspense subscribed before them and
                    followed the previous frame's pose after initial loading. */}
                <GuideCamera
                  request={cameraRequest}
                  paused={Boolean(guide.request && guide.session?.paused)}
                  controlsRef={controlsRef}
                  onArrive={handleCameraArrive}
                  disabled={inVR || Boolean(projection)}
                />
              <OrbitControls
                ref={controlsRef}
                enabled={!walkingMode && !inVR && !projection}
                enableDamping
                dampingFactor={0.05}
                enablePan={false}
                enableZoom={false}
                enableRotate={false}
                minDistance={0.5}
                maxDistance={34}
                maxPolarAngle={Math.PI / 2 + 0.1}
                target={ORBIT_TARGET}
                /* DEV ONLY: prints the camera pose whenever a drag or zoom
                   settles, so a framing found by hand can be read off exactly
                   and pasted into the `camera` prop above rather than guessed
                   back from a screenshot. Stripped from production builds by
                   the NODE_ENV check -- CRA inlines it, so the whole handler
                   folds away. Remove once the default framing is settled. */
                onEnd={
                  process.env.NODE_ENV === "development"
                    ? (e) => {
                        const c = e?.target?.object;
                        const t = e?.target?.target;
                        if (!c || !t) return;
                        const f = (v) => Number(v.toFixed(2));
                        // eslint-disable-next-line no-console
                        console.log(
                          "[camera] position=[%s] target=[%s] distance=%s",
                          [c.position.x, c.position.y, c.position.z].map(f).join(", "),
                          [t.x, t.y, t.z].map(f).join(", "),
                          c.position.distanceTo(t).toFixed(2),
                        );
                      }
                    : undefined
                }
              />
              <FactoryCameraController
                controlsRef={controlsRef}
                walkingMode={walkingMode}
                xrActive={inVR || Boolean(projection)}
                guided={Boolean(cameraRequest)}
                keysRef={walkKeysRef}
                walkStepRef={walkStepRef}
                walkLookRef={walkLookRef}
                walkZoomRef={walkZoomRef}
              />
              <CameraRestore restore={cameraRestore} controlsRef={controlsRef} onDone={clearCameraRestore} />
              <VRWalk
                slow={slowWalk}
                originRef={xrOriginRef}
                guideActive={inVR && guide.active}
                desktopCameraRef={desktopCameraRef}
                walkingMode={walkingMode}
                orbitTarget={ORBIT_TARGET}
                bounds={FACTORY_CAMERA_BOUNDS}
              />
              {inVR && <VRGuide guide={guide} originRef={xrOriginRef} />}
              <PresenceBroadcaster
                bounds={FACTORY_CAMERA_BOUNDS}
                walkingMode={walkingMode}
                orbitTarget={ORBIT_TARGET}
              />
              {/* Headset only: hands-on training stations and the hall's sound. */}
              {inVR && !guide.active && <TrainingStations />}
              {inVR && <VRSoundscape targets={robotTargets} ducked={guide.active && !guide.session?.paused} mix={audioMix} />}
              {inVR && xrStats && <VRStatsHud />}
              {/* Compile progressive assets for the HDR path on their first draw. */}
              {realistic && qualityProfile.post &&
                <PostEffects aoQuality={renderSettings.aoQuality} hdrMsaa={renderSettings.hdrMsaa} bloomEnabled={qualityProfile.bloom && !renderSettings.mobile}
                  smaa={renderOptions.aa !== "off"} fullResAo={quality === "photorealistic" && renderSettings.aoQuality === "high" && !renderSettings.mobile}
                  exposureValue={exposure} />}
              {!inVR && (spatialMode || projection || layersActive) && <Suspense fallback={null}>
                <SpatialScene settings={engineering} layers={layers} projection={projection?.view} projectionCell={projection?.cell}
                  store={spatialStore} mapOpen={spatialMode === "map"} diagnostics={spatialMode === "diagnostics"}
                  selectedId={infoTarget} guideShot={guide.request?.shot} points={points} unit={unit} onPoint={addPoint} settled={sceneComplete} />
              </Suspense>}
              {!sceneComplete && <SceneReadiness ready={sceneReady} onReady={markSceneReady} onComplete={markSceneComplete} showFactory={showFactory} />}
              <SceneCollisionSampler monitor={collisionMonitor} physics={physicsAnalysis} cell={analysisCell}
                enabled={sceneReady && kinematicsOpen && !inVR && !presenting}
                physicsEnabled={sceneComplete && physicsRequested} />
            </XR>
          </Canvas>
          {!inVR && !presenting && (
            <RobotKinematicMonitor monitor={collisionMonitor} physics={physicsAnalysis} cell={analysisCell}
              onSelectCell={selectCell} open={kinematicsOpen} onToggle={setKinematicsOpen}
              physicsRequested={physicsRequested} onPhysicsRequest={setPhysicsRequested}
              language={language} mode={historyMode || (manual ? "simulation" : null)} />
          )}
          {historyRequest && <Suspense fallback={null}>
            <HistoryWorkspace request={historyRequest} visible={historyOpen} inVR={inVR} language={language}
              presentation={historyPresentation} onMode={setHistoryMode} onClose={() => setHistoryOpen(false)}
              contextRef={historyContext} onTrajectory={setHistoryTrajectory} baseMode={baseMode} />
          </Suspense>}
          {!inVR && (spatialMode || layersActive) && <Suspense fallback={null}>
            <SpatialWorkspace store={spatialStore} mode={spatialMode} language={language} layers={layers} updateLayers={updateLayers}
              settings={engineering} update={updateEngineering} selectedId={infoTarget} cellId={selectedCell}
              selectAsset={pickTarget} selectCell={selectCell} focusAsset={focusAsset} focusCell={focusCell}
              points={points} setPoints={setPoints} unit={unit} setUnit={setUnit} quality={quality} setQuality={setQuality}
              renderOptions={renderOptions} setRenderOptions={setRenderOptions} lighting={lightingId} setLighting={setLightingId}
              adaptive={adaptive} setAdaptive={setAdaptive} adaptiveFactor={adaptiveFactor}
              close={() => openSpatial("")} resetView={resetWalk} />
          </Suspense>}

          {!inVR && infoRobot && (
            <RobotInfoCard key={infoRobot} robotId={infoRobot} context={infoContext} onClose={closeInfo} onFocus={() => focusAsset(infoRobot)} />
          )}
          {!inVR && selectedAsset && !infoRobot &&
            <EquipmentInfoCard key={infoTarget} equipmentId={infoTarget} onClose={closeInfo} onFocus={() => focusAsset(infoTarget)} />}
          {/* Who is in VR right now, live, for the people on the web. */}
          <VRRoster />
          {askVRName && (
            <VREntryDialog
              onEnter={() => {
                setAskVRName(false);
                // The dialog's click is the gesture browsers want before
                // playing sound, and WebXR before starting a session.
                unlockAudio();
                enterVR();
              }}
              onCancel={() => setAskVRName(false)}
            />
          )}

          <DigitalGuide guide={guide} inVR={inVR} liveStatus={liveStatus} animate={animate}
            onAssistantOpen={() => { setPanelOpen(false); if (!presenting) setPresentationOpen(false); }}
            readContext={readGuideContext} onFocusAsset={focusAsset} onAction={runSpatialAction}
            afterControls={(startTour) => !inVR && presentationOpen && <Suspense fallback={null}><PresentationPanel language={language}
              controls={choosePresentationShot} presenting={presenting} onStart={beginPresentation} onClose={closePresentation}
              onFullscreen={async () => { if (document.fullscreenElement) await document.exitFullscreen(); else await viewportRef.current.requestFullscreen(); }}
              capture={captureViewport} lighting={lightingId} setLighting={setLightingId} audioMix={audioMix} setAudioMix={setAudioMix}
              statsEnabled={xrStats} setStatsEnabled={setXrStats} slowWalk={slowWalk} setSlowWalk={setSlowWalk}
              mode={historyMode || baseMode} guide={guide} startGuide={startTour} /></Suspense>}>
            {(startTour) => <ViewportControls
              onStartGuidedTour={startTour}
              walking={walkingMode}
              onToggleWalk={() => { guide.stop(); releaseCamera(); setProjection(null); setWalkReturnRequest(null); setWalkingMode((enabled) => !enabled); }}
              onMove={moveWalkBy}
              onOrbit={(yaw, pitch) => orbitBy(yaw * ROTATE_STEP, pitch * ROTATE_STEP)}
              onZoom={zoomBy}
              cameraShot={cameraViews.request?.shot}
              cameraTouring={cameraViews.touring}
              onSelectCameraShot={(shot) => { prepareCameraScene(); cameraViews.select(shot); }}
              onStartCameraTour={() => { prepareCameraScene(); cameraViews.start(); }}
              onReleaseCamera={() => { setProjection(null); releaseCamera(); }}
              projection={projection?.view}
              onProjection={showProjection}
              onResetWalk={resetWalk}
              selectedAsset={selectedAsset}
              selectedCell={selectedCell}
              onFocusAsset={focusAsset}
              onFocusCell={focusCell}
              spatialMode={spatialMode}
              onSpatial={toggleSpatial}
              onPresentation={openPresentation}
              historyOpen={historyOpen}
              onHistory={() => { if (historyOpen) setHistoryOpen(false); else openHistory("timeline", infoTarget === "ur10e" || infoTarget === "kawasaki" ? infoTarget : undefined); }}
              vrSupported={vrSupported}
              inVR={inVR}
              onToggleVR={() => { releaseCamera(); setProjection(null); setWalkReturnRequest(null); if (inVR) exitVR(); else setAskVRName(true); }}
            />}
          </DigitalGuide>
        </div>
      </div>
    </div>
  );
}
