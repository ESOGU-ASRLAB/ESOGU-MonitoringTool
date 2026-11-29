# MATISSE Phase 5.1 — Critical Runtime Performance Recovery

## 1. Executive Summary

Branch `platform/critical-performance-recovery` starts from Phase 5 commit `3b504ee` and addresses the severe visual stuttering, intermittent freezing, and poor desktop frame pacing reported in production desktop usage (`1920 × 1080` and `2250 × 958`). This report describes the controlled benchmark and browser evidence.

Recovery proceeded in two verified engineering stages:

- **Stage 1 (`ca28581`, `fee4ade`, `ca73af7`, `a48ddea`)**: Fixed shared `Clock.getElapsedTime()` mutation bugs, moved live robot telemetry pose updates out of page-level React state, instanced fence posts/rails, switched `RobotCameraFeeds` to asynchronous readbacks, optimized IK finite differences, added adaptive `EffectComposer` target scaling, introduced Otokar desktop LOD hysteresis, and deferred `hallReflectionProbe` capture. This lifted `1920 × 1080` Balanced from **4.93 FPS** to **16.53 FPS** (at `1344 × 756`, `dpr: 0.7`), but left the default desktop experience below the 30 FPS minimum and left X-Ray + Wireframe + Section engineering view frozen at **0.9 FPS** (`1,490 ms` GPU).
- **Stage 2 (final recovery commits on this branch)**: Controlled single-change A/B isolation in headed Chrome proved that **17 simultaneous forward PBR lights per pixel** (7 hidden `<pointLight>`s inside closed server racks, 5–7 LTC `RectAreaLight`s in ceiling fixture banks and daylight shutters, plus a shadow-casting doorway `SpotLight`), **112 `clearcoat` physical materials**, a **1 Hz NPOT `CanvasTexture` mipmap upload stall** in `HallMonitor`, **excessive static draw/shadow calls**, and **double-sided shadow-casting X-Ray overdraw** accounted for the remaining GPU and frame-pacing collapse. Resolving these bottlenecks lifted:
  - **Balanced `1920 × 1080` (default desktop, full native 1:1 `1920 × 1080`, `dpr: 1.0`)**: **4.93 FPS → 55.34–55.96 FPS avg / 59.52–59.88 FPS median** (**11.4× speedup**), `p95: 703.7 ms → 24.6–26.0 ms` (**28.6× lower tail latency**), `0` frames `> 50 ms` on steady Run 2, GPU `178.7 ms → 14.59 ms` median, complete-frame draws `1,704 → 673` median / `779` avg / `957` max (`< 1,000` even on peak shadow-refresh frames).
  - **Balanced `2250 × 958` (full native `2250 × 958`, `dpr: 1.0`)**: **5.26 FPS → 50.51–56.34 FPS avg / 51.81–59.52 FPS median** (**10.7× speedup**), `p95: 732.0 ms → 23.9–25.4 ms`, `0` frames `> 100 ms`, draws `1,715 → 698` median / `797` avg / `981` max.
  - **Performance `1920 × 1080` & `2250 × 958` (`dpr: 0.7`)**: **54.79–56.31 FPS avg / 59.52–59.88 FPS median**, `p50: 16.7–16.8 ms`, `p95: 22.9–26.7 ms`, GPU `12.66–13.47 ms` median, `657–679` median / `746–765` avg draw calls.
  - **Engineering View (X-Ray + Wireframe + Section Plane)**: **0.9 FPS (`1,490 ms` GPU) → 55.31–55.62 FPS avg / 59.88 FPS median** (**62× recovery**).
  - **Matched Chrome Video Recording (`1920 × 1080`, Balanced)**: **4.46 FPS → 56.92 FPS avg / 59.88 FPS median** (**12.8× faster while recording 1080p WebM**).
  - **Live High (`3360 × 1890`) & Ultra (`3840 × 2160`) switching**: **69,400 ms hang → 585–603 ms** transition frame with zero shader-count recompilation stalls.

All **134 automated tests**, CAD fit/palette checks, `CI=true` production build, **12/12 activities in a continuous 10-minute stability session**, and full **desktop, mobile, and WebXR** end-to-end browser regression checks pass with zero errors.

---

## 2. Hardware, Browser, and Measurement Methodology

- **GPU / Driver**: `Intel(R) Arc(TM) 140V GPU (16GB)` via ANGLE Direct3D11 (`vs_5_0 ps_5_0`, driver `32.0.101.8860`, WebGL enabled).
- **Browser / OS**: Headed Google Chrome `158.0.8127.37` on Windows (`Windows_NT 10.0.26300`, Balanced power plan). Physical display logical resolution `1440 × 900`, `nativeDpr: 2` (Stage 1 ran on 120 Hz cadence; Stage 2 ran on 60 Hz display refresh cadence, so ~59.5–59.9 FPS median represents vsync-locked smoothness).
- **Viewports & Route**: Exact CSS viewports `1920 × 1080` and `2250 × 958` at `deviceScaleFactor: 2`, normal production `/` route, full factory loaded (`matisse:full-factory`), default animations enabled, no `lod=vr` or `reduced-motion` shortcuts. Actual WebGL drawing-buffer and `EffectComposer` buffer dimensions were read directly from `gl` and `composer`.
- **Harness**: [`scripts/profile-runtime.cjs`](../scripts/profile-runtime.cjs) records Fiber frame submission intervals, CPU submission time, per-pass draw calls and triangles (`main+shadow`, `shadow`, `N8AO`, `HallExposure/AgX/Contrast/Vignette`, `SMAA`), asynchronous WebGL2 GPU timer queries (`EXT_disjoint_timer_query_webgl2`, discarding disjoint samples), renderer resource counts (`geometries`, `textures`, `programs`, `jsHeap`), React root and canvas commits, Long Tasks, Long Animation Frames, and Chrome DevTools traces. Percentiles use nearest rank; 1% low FPS is the reciprocal of the mean of the slowest 1% of frame intervals.
- **Stack**: React `18.3.1`, React Three Fiber `8.18.0`, Three.js `r169`, React Three Postprocessing `2.19.1`, Postprocessing `6.39.5`.

The application frame interval is the wall-clock gap between starts of consecutive Fiber render-loop callbacks. Average render-loop FPS is 1,000 divided by the mean interval in milliseconds, and median FPS is 1,000 divided by the median interval. Compositor-delivered frames are Chrome presentation events and require corresponding compositor trace evidence. GPU execution time comes from asynchronous WebGL timer queries on sampled frames and can overlap CPU work. Screen-recording frame rate is the cadence of encoded video frames, which can duplicate or drop rendered content. The WebM comparison below reports application render-loop FPS measured while recording.

---

## 3. Root Causes Identified

### Stage 1 Root Causes (Baseline `3b504ee`)
1. **Unbounded Supersampling & Stale Composer Resolution**: Default `1920 × 1080` created a `2880 × 1620` drawing buffer (`2250 × 958` created `3375 × 1437`), shading 4.67M–4.85M HDR pixels through N8AO, bloom, AgX, and SMAA. Changing canvas DPR alone left `EffectComposer` buffers at the old resolution.
2. **Draw-Call & Triangle Saturation**: Baseline issued **1,704** complete-frame draw calls and **4.78M** triangles at `1920 × 1080` (`740` shadow calls / `2.53M` shadow triangles alone).
3. **Late Renderer-Path Switch & Startup Graphics Wait**: Mounting `EffectComposer` after progressive loading caused multi-second graphics pipeline waits (`39–77 s` animation callbacks in traces).
4. **Shared Clock Mutation & Camera Feed Readback**: Multiple `useFrame` subscribers called `Clock.getElapsedTime()`, mutating shared frame delta; opening the robot camera feed added a synchronous `readPixels` stall and full extra scene render.
5. **Page-Level Telemetry Re-renders**: Incoming telemetry payloads previously updated page-level React state sharing the canvas subtree.

### Stage 2 Root Causes (Proven by Controlled A/B Isolation on `a48ddea`)
6. **17 Simultaneous Forward PBR Lights per Pixel (`-28.0 ms` GPU combined)**:
   - `ServerCabinets.js` mounted **7 hidden `<pointLight>`s** inside closed metal server enclosures (`-10.0 ms` GPU overhead in isolation).
   - `FactoryFixtureBanks.js` and `HallDaylight.js` mounted **5–7 LTC `RectAreaLight`s** plus a shadow-casting doorway `SpotLight` (`-18.0 ms` GPU overhead in isolation).
   - Evaluating 5–7 LTC matrix lookups + 7 point lights + directional/hemisphere + HDR PMREM IBL on every fragment overwhelmed Intel Arc 140V shader execution and triggered **39–69 s ANGLE D3D11 FXC shader-recompilation freezes** whenever light counts changed across quality presets.
7. **112 `MeshPhysicalMaterial` Clearcoat Evaluations (`-8.6 ms` GPU)**: Enabling clearcoat on every robot, AGV, door platform, and monitor mesh doubled LTC and IBL specular evaluation across large screen areas.
8. **One-second periodic GPU stall (`60–90 ms` spikes)**. Before recovery, `HallMonitor.js` ran `setInterval(paint, 1000)` on a `960 × 540` NPOT `CanvasTexture` with `generateMipmaps = true`. The interval was 1,000 milliseconds (1 second). Texture re-upload and mipmap generation caused recurring stalls on the ANGLE D3D11 queue. Observed stall timestamps included `2541, 3531, 5568, 6552, 8548, 9565, 10565 ms`.
9. **Remaining Static Draw Calls & Shadow Casters (`1,203 → 673` median draws; `418 → 275` peak shadow draws)**: Uninstanced wire fence infill (`55` meshes), `CellDressing` hazard strips/conduits/stack lights, `CeilingServices` trays/hanger rods/drops, `ServerCabinets` frame boxes/cables, 7 wall `extinguisher.glb` models + signs, 9 shadow-casting skinned sub-meshes per animated worker, occluded UR10e/AGV/12 mm screw shadow casters, plus an unbounded `subSteps` IK loop in `fasteningShared.js` and a permanent 2-second scene traversal interval in `Realism.js`.
10. **X-Ray Double-Sided Shadow Overdraw Collapse (`0.9 FPS / 1,490 ms GPU`)**: `engineeringEffects.js` left X-Ray cloned translucent meshes casting full shadow maps and rendering `DoubleSide` inside the multi-light shader.

---

## 4. Controlled Single-Change Isolation Results

### Stage 1 Isolation on Baseline (`3b504ee`, `1920 × 1080`)

| Experiment | Average FPS | p50 ms | p95 ms | Median Complete Draws |
| --- | ---: | ---: | ---: | ---: |
| Default baseline | 5.15 | 140.8 | 661.2 | 1,709 |
| Shadow map disabled | 5.42 | 102.6 | 577.0 | 965 |
| Shadow map reused | 6.21 | 93.4 | 581.1 | 968 |
| N8AO disabled | 6.21 | 62.0 | 605.6 | 1,593 |
| Bloom update disabled | 5.72 | 65.9 | 655.8 | 1,641 |
| DPR capped at 1 | 7.34 | 111.5 | 511.8 | 1,604 |
| One worker pose callback suspended | 5.75 | 69.3 | 611.3 | 1,655 |

### Stage 2 Isolation on `a48ddea` (`1920 × 1080`, Intel Arc 140V, `artifacts/platform-phase-5.1/isolation-stage2/`)

| Experiment | Average FPS | Median FPS | p50 ms | p95 ms | >50 / >100 ms | GPU p50 ms | GPU Delta | Final Buffer (DPR) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `default` (`a48ddea`) | 29.02 | 34.60 | 28.9 | 59.4 | 32 / 14 | 33.86 | baseline | `1344 × 756` (`0.70`) |
| `no-area-lights` (disable 5 LTC `RectAreaLight`s) | **60.42** | **62.11** | **16.1** | **20.5** | 13 / **0** | **15.88** | **-17.98 ms** | `1344 × 756` (`0.70`) |
| `no-extra-lights` (disable area + point + spot lights) | **63.49** | **64.94** | **15.4** | **19.1** | 12 / **0** | **15.06** | **-18.80 ms** | **`1632 × 918` (`0.85`)** |
| `no-point-lights` (disable 7 server-cabinet `<pointLight>`s) | 39.46 | 40.82 | 24.5 | 33.4 | 15 / 13 | 23.87 | **-9.99 ms** | `1344 × 756` (`0.70`) |
| `no-clearcoat` (disable 112 physical clearcoat shaders) | 35.96 | 40.82 | 24.5 | 46.7 | 19 / 9 | 25.27 | **-8.59 ms** | `1344 × 756` (`0.70`) |
| `no-workers` (hide 70 `SkinnedMesh`es) | 44.48 | 47.85 | 20.9 | 29.0 | 13 / 8 | 20.84 | -13.02 ms | `1344 × 756` (`0.70`) |
| `no-shadows` (disable directional shadow pass) | 39.79 | 41.84 | 23.9 | 31.6 | 15 / 12 | 23.75 | -10.11 ms | `1344 × 756` (`0.70`) |
| `no-decoration` (hide dressing/cabinets/props) | 37.47 | 39.06 | 25.6 | 33.0 | 12 / 1 | 25.09 | -8.77 ms | `1344 × 756` (`0.70`) |

---

## 5. Optimizations Implemented

### Stage 1 (`ca28581`, `fee4ade`, `ca73af7`, `a48ddea`)
- **Adaptive Composer & DPR Pipeline**: Balanced starts at max DPR `1.0` and dynamically resizes WebGL and `EffectComposer` targets together on DPR changes; Performance caps DPR at `0.7` with direct rendering (no post-processing) and compact Otokar visualization assets. `EffectComposer` stays mounted ahead of progressive loading to eliminate late renderer-path switches.
- **Shadow Cadence & Reflections**: Balanced uses a `1536` key shadow map refreshed at `24 Hz`; Performance uses `1024` at `20 Hz`. Local `hallReflectionProbe` capture is disabled on Performance/Balanced (using the HDR PMREM hall environment directly) and deferred on High/Ultra until sustained `< 25 ms` frames.
- **Animation Clock, IK & Live Telemetry Isolation**: Single frame-time clock (`FactoryAnimationClock`) pausing cleanly across tab visibility changes; localized IK tool-chain finite differences (`1.73e-18` rad max delta over 120 steps); imperative station-local telemetry subscription decoupling live robot poses from React tree renders; bounded async `RobotCameraFeeds` readbacks reusing the key shadow map.
- **Otokar Desktop LOD Hysteresis**: Balanced uses compact meshes at long range, switches to middle tier near the cell with hysteresis, and requests detailed CAD automatically when selected or under measurement/sectioning.

### Stage 2 (Final Recovery)
- **Unified Zero-Recompile Industrial Lighting Rig (`Scene.js`, `HallDaylight.js`, `ServerCabinets.js`, `spatialModel.js`)**:
  - Removed all 7 hidden `<pointLight>`s inside closed `ServerCabinets` enclosures while retaining glowing emissive cyan LED strips and subtle rack emissive illumination.
  - Replaced the 5–7 LTC `RectAreaLight`s + extra shadow-casting doorway `SpotLight` across all presets with a balanced, zero-shadow opposite-wall directional fill + hemisphere fill + existing HDR PMREM environment + volumetric `LightShaft` meshes in `HallDaylight`. Keeping light counts identical across Performance, Balanced, High, and Ultra completely eliminated 39–69 s ANGLE D3D11 FXC full-scene shader recompilations during preset switches.
- **Clearcoat Quality Gating (`realismContext.js`, `DigitalTwin.js`, `UR10eRobot.js`, `KawasakiRobot.js`, `AGVBase.js`, `WindowPlatform.js`, `HallMonitor.js`)**: Introduced `ClearcoatContext` / `useClearcoat()` (`false` in Performance/Balanced/VR, `true` in High/Ultra), preserving automotive/robotic clearcoat on high-tier presets while saving `~8.6 ms` GPU per frame in default desktop rendering.
- **Eliminated 1 Hz GPU Upload Stalls & Infinite Scene Sweeps (`HallMonitor.js`, `Realism.js`)**: Reduced `HallMonitor` dynamic canvas to `512 × 288`, disabled mipmap regeneration (`generateMipmaps = false`, linear filtering), quantized progress updates to 2% increments at `2,000 ms` intervals, and replaced `useCutoutsWithoutCoverage`'s permanent 2 s `setInterval` scene traversal with bounded startup passes (`1.5 s`, `4.5 s`, `12 s`).
- **Scene Draw-Call Batching & Shadow-Caster Pruning**:
  - `MeshFence.js`: Instanced wire-mesh `guard-infill` panels per workcell (`55 → 5` draws, preserving per-workcell clipping/raycasting).
  - `ServerCabinets.js`: Merged static frame boxes (`-35` main, `-21` shadow draws) and floor cables (`-10` draws), shared static materials, enabled frustum culling on LED instances.
  - `CellDressing.js`: Merged `HazardTape` strips and `GuardSensor` conduits, removed shadow casting on tiny `StackLight`/`GuardSensor` elements, enabled frustum culling on `FenceFootings`.
  - `CeilingServices.js`: Batched cable-tray rails, rungs, 20 hanger rods, 10 trapeze bars, drop cables, and junctions into 6 `InstancedMesh`es (`-32` main, `-14` shadow draws).
  - `Prop.js` & `SafetyEquipment.js`: Instanced the 7 wall `extinguisher.glb` sub-meshes and 7 `SignPlate`s (`-24` main draws) and disabled shadow casting on wall-flush safety signs/extinguishers (`-28` shadow draws).
  - `Worker.js`, `UR10eRobot.js`, `AGVBase.js`, `WindowPlatform.js`: Restricted skinned worker shadow casting to torso/limbs (`-36` skinned shadow draws), skipped redundant `holdPose()` / `updateMatrixWorld(true)` while stationary, merged footprint updates into the primary `useFrame`, instanced AGV casters (`-15` draws), and disabled shadows on occluded small sub-parts (`-37` shadow draws).
- **Simulation & Engineering View Hardening (`fasteningShared.js`, `engineeringEffects.js`, `SpatialScene.js`)**:
  - Capped `CATCH_UP = 0.12` in `fasteningShared.js` to prevent 15-substep IK catch-up spirals, eliminated per-frame object/array allocations in `driveArm`, and shared static `ScrewHead` geometries (`castShadow={false}`).
  - In `engineeringEffects.js`, switched X-Ray clones to `FrontSide` and paused `castShadow` on X-Rayed meshes (restored cleanly on exit), recovering Engineering View from **0.9 FPS to 55.6 FPS**.
  - In `SpatialScene.js`, guarded `useDiagnostics` against publishing stale `0`-draw snapshots immediately after external `gl.info.reset()`.

---

## 6. Before-and-After Headed Desktop Results

All runs use the normal opening camera at full factory load without screen recording (`RUNTIME_SECONDS=30`, hardware Intel Arc 140V, `nativeDpr: 2`).

### Frame Rate & Frame Pacing

| Build & Viewport (Preset) | Avg FPS | Median FPS | 1% Low FPS | p50 ms | p95 ms | p99 ms | Max ms | Over 33.3 / 50 / 100 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline `1920 × 1080` (Balanced) | 4.93 | 8.73 | 0.75 | 114.5 | 703.7 | 756.6 | 1,910.3 | 127 / 96 / 76 |
| Stage 1 `a48ddea` `1920 × 1080` (Balanced) | 16.53 | 21.05 | 2.63 | 47.5 | 189.7 | 334.5 | 415.2 | 367 / 228 / 33 |
| Stage 1 `a48ddea` `1920 × 1080` (Performance) | 20.27 | 23.64 | 4.15 | 42.3 | 97.0 | 225.3 | 263.7 | 413 / 214 / 29 |
| **Stage 2 `1920 × 1080` (Balanced, Run 1)** | **55.34** | **59.88** | 11.93 | **16.7** | **26.0** | 52.4 | 185.0 | 45 / 18 / 4 |
| **Stage 2 `1920 × 1080` (Balanced, Run 2)** | **55.96** | **59.52** | **29.45** | **16.8** | **24.6** | **30.7** | **46.5** | **10 / 0 / 0** |
| **Stage 2 `1920 × 1080` (Performance, Run 1)** | **56.12** | **59.88** | **20.97** | **16.7** | **25.1** | **30.1** | 104.8 | **11 / 6 / 1** |
| **Stage 2 `1920 × 1080` (Performance, Run 2)** | **54.79** | **59.88** | 16.09 | **16.7** | **26.7** | **32.2** | 112.2 | **13 / 8 / 4** |
| Baseline `2250 × 958` (Balanced) | 5.26 | 7.35 | 1.23 | 136.1 | 732.0 | 805.9 | 819.1 | 140 / 114 / 88 |
| Stage 1 `a48ddea` `2250 × 958` (Balanced) | 17.40 | 20.24 | 3.72 | 49.4 | 118.9 | 253.0 | 302.2 | 410 / 255 / 30 |
| Stage 1 `a48ddea` `2250 × 958` (Performance) | 20.04 | 24.69 | 3.95 | 40.5 | 90.5 | 233.1 | 270.9 | 400 / 212 / 28 |
| **Stage 2 `2250 × 958` (Balanced, Run 1)** | **50.51** | **51.81** | **24.04** | **19.3** | **25.4** | **32.0** | **59.2** | **13 / 4 / 0** |
| **Stage 2 `2250 × 958` (Balanced, Run 2)** | **56.34** | **59.52** | **26.75** | **16.8** | **23.9** | **31.5** | **58.8** | **14 / 1 / 0** |
| **Stage 2 `2250 × 958` (Performance, Run 1)** | **56.24** | **59.52** | **21.14** | **16.8** | **22.9** | **26.4** | **98.4** | **7 / 6 / 0** |
| **Stage 2 `2250 × 958` (Performance, Run 2)** | **56.31** | **59.88** | **22.09** | **16.7** | **24.3** | **28.1** | 102.3 | **9 / 5 / 1** |

### Resolution, Draw Calls, Triangles, and GPU Frame Time

| Build & Viewport (Preset) | Final Canvas (DPR) | Composer | Median / Avg / Max Draws | Peak Shadow Draws | Median / Avg Triangles | GPU p50 ms |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Baseline `1920 × 1080` (Balanced) | `2880 × 1620` (`1.50`) | `2880 × 1620` | 1,704 / — / — | 740 | 4.78M / — | 178.69 |
| Stage 1 `a48ddea` `1920 × 1080` (Balanced) | `1344 × 756` (`0.70`) | `1344 × 756` | 1,203 / — / — | 418 | 2.66M / — | 48.85 |
| Stage 1 `a48ddea` `1920 × 1080` (Performance) | `1344 × 756` (`0.70`) | Direct | 1,187 / — / — | 417 | 2.66M / — | 31.44 |
| **Stage 2 `1920 × 1080` (Balanced, Run 2)** | **`1920 × 1080` (`1.00`)** | **`1920 × 1080`** | **673 / 779 / 957** | **275** | **1.44M / 1.89M** | **14.59** |
| **Stage 2 `1920 × 1080` (Performance, Run 1)** | `1344 × 756` (`0.70`) | Direct | **657 / 746 / 940** | **275** | **1.43M / 1.80M** | **12.66** |
| Baseline `2250 × 958` (Balanced) | `3375 × 1437` (`1.50`) | `3375 × 1437` | 1,715 / — / — | 737 | 4.84M / — | 185.35 |
| Stage 1 `a48ddea` `2250 × 958` (Balanced) | `1575 × 670` (`0.70`) | `1575 × 670` | 1,232 / — / — | 418 | 2.71M / — | 47.65 |
| **Stage 2 `2250 × 958` (Balanced, Run 2)** | **`2250 × 958` (`1.00`)** | **`2250 × 958`** | **698 / 797 / 981** | **275** | **1.48M / 1.92M** | **15.04** |
| **Stage 2 `2250 × 958` (Performance, Run 1)** | `1575 × 670` (`0.70`) | Direct | **679 / 765 / 971** | **275** | **1.44M / 1.84M** | **13.47** |

Note that Stage 2 Balanced renders **2.04× more pixels** (`1920 × 1080`, `dpr: 1.0`, zero adaptive downscale needed) than Stage 1 (`1344 × 756`, `dpr: 0.7`) while running **3.4× faster** than Stage 1 and **11.4× faster** than baseline.

---

## 7. Per-Pass Breakdown and Chrome Trace Analysis

### Per-Pass Breakdown (`1920 × 1080`, Balanced, Stage 2 Run 2)

| Render Pass | Median Draws | Average Draws | Peak Draws | Median Triangles | Median CPU ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main scene + shadow (`RenderPass`) | 663 | 768.7 | 947 | 1,438,278 | 12.2 |
| Shadow map alone (subset of above, 24 Hz) | 0 (non-refresh) | 114.7 | 275 | 474,571 (avg) | 1.19 (avg) |
| `N8AO` (half-res low quality) | 6 | 6.0 | 6 | 6 | 0.2 |
| `HallExposure`, AgX, Contrast, Vignette | 1 | 1.0 | 1 | 1 | <0.1 |
| `SMAA` | 3 | 3.0 | 3 | 3 | 0.1 |
| **Complete Frame Total** | **673** | **778.7** | **957** | **1,438,288** | **15.3** |

### Chrome DevTools Trace Comparison (`afterFullFactory`, `1920 × 1080`, Balanced)

| Metric | Baseline (`reference`) | Stage 1 (`ca73af7`) | **Stage 2 (`stage2-scenarios`)** |
| --- | ---: | ---: | ---: |
| Compositor `DrawFrame` delivered | 159 | 474 | **1,218** (`default`) / **1,301** (`walking`) |
| Compositor `DroppedFrame` | 3,880 (96.1% dropped) | 3,141 (86.9% dropped) | **135** (10.0%) / **97** (6.9% `walking`) |
| Longest renderer `FunctionCall` (post-load) | 77,077.1 ms | 39,000 ms (startup) | **43.6 ms** (`default`) / **26.9 ms** (`startup` post-load) |
| Full-factory load mark (`matisse:full-factory`) | 92.1 s (traced) | 65.1 s (traced) | **3.68–3.89 s** (warm) / **8.41–9.18 s** (cold) |
| Minor / Major GC (`afterFullFactory`) | 37 (57.8 ms) / 2 (13.0 ms) | 20 (41.0 ms) / 0 | 30 (45.7 ms) / 1 (7.5 ms) |
| Renderer resources (`geo / tex / prog`) | 693 / 158 / — | 574 / 158 / — | **486 / 145 / 60** |

---

## 8. Quality Profile Comparison (`1920 × 1080`, Intel Arc 140V)

| Preset | Drawing Buffer (DPR) | Shadows | Effects & Materials | Steady Avg / Med FPS | p50 / p95 ms | GPU p50 ms | Live Switch Max Frame |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| **Performance** | `1344 × 756` (`0.70`) | `1024` @ 20 Hz | Direct render, compact LOD | **56.12 / 59.88** | **16.7 / 25.1** | **12.66** | 553–680 ms (`composer` unmount + shadow resize) |
| **Balanced (default)** | `1920 × 1080` (`1.00`) | `1536` @ 24 Hz | Half-res N8AO, AgX, SMAA, shafts | **55.96 / 59.52** | **16.8 / 24.6** | **14.59** | 236 ms |
| **High** | `3360 × 1890` (`1.75`) | `2048` @ 60 Hz | Full-res N8AO, Bloom, Clearcoat, Probe | 17.86 / 18.21 | 54.9 / 81.0 | 54.98 | **584.8 ms** (down from 69,400 ms) |
| **Ultra** | `3840 × 2160` (`2.00`) | `4096` @ 60 Hz | Full-res N8AO, Bloom, Clearcoat, Probe | 13.52 / 13.76 | 72.7 / 90.9 | 73.13 | **602.7 ms** (down from 69,400 ms) |

---

## 9. Real-World Interactive Scenarios (`1920 × 1080`, Balanced, `stage2-scenarios/`)

| Scenario | Workflow Exercised | Avg FPS | Median FPS | p50 / p95 ms | GPU p50 ms | Avg / Max Draws | React / Canvas Commits |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `startup` | Progressive load from initial mount | 51.87 | 59.88 | 16.7 / 24.2 | 14.38 | 775 / 953 | 28 / 7 |
| `default` | Opening factory hall overview | 54.73 | 59.17 | 16.9 / 26.6 | 14.76 | 781 / 957 | 20 / 0 |
| `walking` | Continuous WASD movement + rapid mouse pan | **57.08** | **59.52** | **16.8 / 22.8** | **11.23** | 197 / 912 | 25 / 5 |
| `controls` | Robot monitoring panel + live 2D camera feed | 54.44 | 57.14 | 17.5 / 23.9 | 14.91 | 791 / 1,005 | 180 / **0** |
| `monitoring` | Minimap focus on IFARLAB live monitoring cell | 55.99 | 59.52 | 16.8 / 25.1 | 14.59 | 385 / 567 | 21 / 0 |
| `inspection` | Minimap focus on Otokar bus inspection cell | 56.18 | 59.52 | 16.8 / 23.7 | 13.71 | 622 / 802 | 21 / 0 |
| `assets` | Asset Explorer open (all 24 registered assets) | 54.73 | 58.14 | 17.2 / 25.5 | 14.76 | 780 / 957 | 20 / 0 |
| `engineering` (`stage2`) | Ortho top + Measure + Wireframe + X-Ray + Section | **55.62** | **59.88** | **16.7 / 27.0** | **14.37** | **546 / 582** | 33 / 1 |
| `history` | History replay + Synthetic demo + Joint chart (`J1`) | 55.28 | 58.48 | 17.1 / 24.2 | 14.84 | 774 / 946 | 51 / **0** |
| `copilot` | AI Copilot query + lazy `docs-index.json` check | 53.53 | 58.48 | 17.1 / 25.8 | 15.76 | 782 / 957 | 20 / 0 |
| `tour` | Guided Tour active camera playback | 52.11 | 56.18 | 17.8 / 25.4 | 15.35 | 774 / 1,029 | 42 / 10 |
| `telemetry` | 80 injected live SSE `joint_states` events (4 Hz) | **55.87** | **59.17** | **16.9 / 24.1** | **13.82** | 778 / 957 | **20 / 0** |

In `telemetry`, 80 live SSE events over 20 seconds triggered **zero canvas React commits** (`commits: 20` matches only the 1 Hz top-bar wall clock), confirming full imperative pose isolation.

---

## 10. Extended 10-Minute Stability & Memory Verification

A continuous 600-second headed Chrome session (`artifacts/platform-phase-5.1/stage2-extended/1920x1080-extended-1.json.gz`, `30,879` frames) exercised all **12 workflows sequentially** (`walking`, `controls`, `monitoring`, `inspection`, `assets`, `engineering`, `history`, `copilot`, `tour`, `quality-high`, `quality-ultra`, `quality-balanced`):

- **Result**: **12/12 activities passed** (vs 4 failures/hangs in Stage 1), overall **51.47 FPS avg / 59.88 FPS median**, `p95: 25.2 ms`, max draw calls `978`.
- **Per-activity Balanced windows**: `walking` **57.94 FPS**, `controls` **59.31 FPS**, `monitoring` **56.92 FPS**, `inspection` **58.72 FPS**, `assets` **58.14 FPS**, `engineering` (with full 8.2M-tri detailed CAD loaded!) **48.36 FPS avg / 54.05 FPS median**, `history` **59.63 FPS (`max: 33.2 ms`)**, `copilot` **58.75 FPS (`max: 39.2 ms`)**, `tour` **56.37 FPS**, and `quality-balanced` (returning from Ultra) **58.82 FPS avg / 59.88 FPS median (`max: 51.7 ms`)**.
- **Memory & WebGL Resource Stability**:

| Elapsed Time | Session Phase | Geometries | Textures | Programs | JS Heap (MB) | Canvas Buffer |
| ---: | --- | ---: | ---: | ---: | ---: | --- |
| 0 s | Opening Balanced | 442 | 141 | 59 | 132.5 | `1920 × 1080` |
| 106 s | After walking + controls + monitoring | 540 | 157 | 59 | 164.2 | `1920 × 1080` |
| 220 s | Engineering (8.2M-tri detailed CAD + X-Ray) | 574 | 164 | 75 | 537.4 | `1632 × 918` |
| 328 s | After history + copilot + tour | 571 | 170 | 63 | 517.1 | `1920 × 1080` |
| 494 s | After High → Ultra → Balanced return | 571 | 170 | 63 | 516.7 | `1920 × 1080` |
| 599 s | End of 10-minute run | **571** | **170** | **63** | **518.2** | `1920 × 1080` |

Geometry, texture, and program counts were stable across the final 271 seconds (`geo: 571 → 571`, `tex: 170 → 170`, `prog: 63 → 63`). The sampled JS heap was `517.1 → 518.2 MB`. This is a bounded observation for the workflows and hardware tested. Longer sessions and different workload sequences remain outside its scope.

---

## 11. Matched Before-and-After Video Recordings & Visual Verification

Matched 30-second Chrome tab recordings at `1920 × 1080` (Balanced, opening view):

| Build | Artifact | Avg FPS | Median FPS | p50 ms | p95 ms | p99 ms | Max ms | Over 100 ms | Buffer (DPR) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Baseline | `recorded-reference/` | 4.46 | — | — | 808.2 | 921.1 | 2,193.7 | 71 | `2880 × 1620` (`1.50`) |
| Stage 1 (`a48ddea`) | `recorded-final/` | 15.48 | — | — | 248.5 | 314.1 | 446.3 | 32 | `1344 × 756` (`0.70`) |
| **Stage 2 (Final)** | `recorded-stage2/` | **56.92** | **59.88** | **16.7** | **22.9** | **29.2** | **114.8** | **3** | **`1920 × 1080` (`1.00`)** |

Visual verification captures (`artifacts/platform-phase-5.1/stage2-screenshots/` — `balanced-overview.png`, `balanced-monitoring.png`, `balanced-xray.png`, `performance-overview.png`, `high-overview.png`, `ultra-overview.png`) were inspected directly against `artifacts/platform-phase-4/desktop.png`, confirming preserved industrial lighting contrast, volumetric shafts, directional shadows, readable hall monitors, instanced wire fences, server cabinets, wall-mounted safety extinguishers, and clean X-Ray legibility.

---

## 12. Geometry & Engineering Accuracy Preservation

- All CAD source files and robot kinematic chains remain untouched.
- Otokar GLB tier inventory remains documented in `artifacts/platform-phase-5.1/cad-tier-bounds.json` (`322,819` compact, `1,468,297` middle, `8,237,781` detailed triangles; max compact-vs-detailed axis-aligned bounds deltas `0.261 m` rail, `0.039 m` bus body). Selecting the inspection cell or activating measurement/sectioning automatically promotes to detailed CAD.
- `inspection:check-layout` (`verify_cell_fit.mjs`, updated via `scene_inspection.mjs` to support `useLayoutEffect` and `instancedMesh`): **PASS** (`3.01 m` workcell clearance, `0.41 m` roof clearance, zero collisions).
- `inspection:check-palette` (`verify_palette.mjs`): **PASS** (`All palette rules hold.`).
- IK finite-difference optimization verified across 120 steps (including roll-constrained steps) with `1.73e-18` rad maximum joint deviation.

---

## 13. Regression Verification Summary

| Verification Suite | Result | Evidence |
| --- | --- | --- |
| Client Jest (17 suites) | **95 / 95 passed** | `artifacts/platform-phase-5.1/client-jest.txt` |
| API unit & Copilot router tests | **8 / 8 passed** | `artifacts/platform-phase-5.1/test-results.txt` |
| Guide, Copilot RAG indexer & Cable-chain tests | **27 / 27 passed** | `artifacts/platform-phase-5.1/test-results.txt` |
| Inspection motion profile tests | **4 / 4 passed** | `artifacts/platform-phase-5.1/test-results.txt` |
| **Total Automated Tests** | **134 / 134 passed** | — |
| CAD layout fit & industrial palette rules | **Passed** | `artifacts/platform-phase-5.1/test-results.txt` |
| Production build (`CI=true`) | **Compiled cleanly (0 warnings)** | `client/build` |
| Desktop E2E (`spatial phase5`: Phases 1–5, EN/TR, `/docs/`) | **Passed (0 errors)** | `artifacts/platform-phase-5.1/browser-regression.txt` |
| Mobile E2E (`mobile phase5`, `390 × 844` touch) | **Passed (0 errors)** | `artifacts/platform-phase-5.1/browser-regression.txt` |
| WebXR E2E (`xr spatial phase5`, Meta Quest 3 IWER) | **Passed (0 errors)** | `artifacts/platform-phase-5.1/browser-regression.txt` |

---

## 14. Remaining Limitations & Honest Engineering Caveats

1. **High (`3360 × 1890`) & Ultra (`3840 × 2160`) GPU Fillrate**: On the integrated Intel Arc 140V, High runs at **~18 FPS** (6.35M px, 2048 60 Hz shadows, full-res N8AO, bloom, clearcoat, live reflection probe) and Ultra runs at **~13.5 FPS** (8.29M 4K px, 4096 60 Hz shadows). Both are explicitly user-selectable GPU-intensive presets. The recorded switches completed with maximum transition frames of `~585–603 ms`. Balanced and Performance recorded **55–60 FPS** in the steady desktop captures.
2. **One-Time Manual Quality-Switch Transition Spike**: Switching Balanced → Performance unmounts `EffectComposer` and reallocates the shadow map (`1536 → 1024`), producing a single `~550–680 ms` frame during the manual dropdown change before settling at `59.9 FPS` median.
3. **Cold Browser Startup Compile**: Cold-cache factory startup takes `~8.4–9.2 s` (`~3.7–4.0 s` warm cache) while WebGL shaders compile and GLB/STL meshes upload progressively (`first-interactive-factory` in `~1.7–3.7 s`).
4. **Live Telemetry Validation Scope**: Because no physical shop-floor MongoDB backend is reachable from the local validation environment, live SSE ingestion was validated with a deterministic browser-side fixture (`80` events over `20 s`, `0` canvas commits) plus the 8 API normalization/router tests.
