# MATISSE rendering fidelity

The comparison checkpoint is `5b3008e` (`v7.1`). The application continues to run on React Three Fiber, Three.js WebGL, the existing local CAD/glTF assets, Rapier physics workers, live SSE/MongoDB telemetry, and WebXR. No external runtime assets or cloud dependencies were introduced (`externalRequests: 0` across all measured profiles).

## Rendering changes

| Area | Baseline (`5b3008e`) | Updated rendering |
| --- | --- | --- |
| Lighting | Local industrial HDRI, directional lighting, authored emissive masks, and a baked light atlas | Higher-contrast 3/4 angled industrial key (`[-9.5, 16.5, 6.5]`) vs cool clerestory skylight fill, lowered unshadowed ambient/hemisphere fill, neutral `#fff7ec` LED luminaires (`lampEmission: 4.4`), volumetric daylight shafts, and `RectAreaLight` fixture banks in Ultra (2 compact banks) and Photorealistic (4 ceiling banks + 2 clerestory skylight strips). |
| Floor | Tiled concrete albedo/roughness/normal maps with coarse slab variation | Power-floated epoxy-sealed concrete (`0.20–0.84` roughness range), concrete expansion joints in albedo and roughness, fine anti-aliased surface scuffs, wear along both forklift and modeled AGV tracks, matte-painted floor markings (`FactoryMarkings`, `CellDressing`), analytical ceiling LED specular streaks (`hallReflectionProbe.js`), and real-time Fresnel planar concrete reflections (`hallPlanarReflection.js`) in High/Ultra (`512 px` @ 1/2 frame) and Photorealistic (`640 px` @ 1/1 frame). |
| Materials | Uniform CAD roughness/metalness presets on several robot and equipment STL meshes | Per-region UR10e shader finish via existing vertex colors (satin aluminum tubes, matte rubber joint seals, satin blue covers, powder-coated housings) with shared program cache keys; brushed/matte procedural roughness textures (`surfaceGrain.js`) on stamped automotive doors (`WindowPlatform`), Kawasaki, UR10e mount, AGV, aluminum tables/rails, conveyors, smoked tempered glass server cabinets (`ServerCabinets`), cable trays, and conduits; stronger corrugated metal cladding ribs (`Factory`) and procedural timber grain/plank seams (`warehouseDressing`); refined worker clothing/helmets/skin. |
| Depth & reflections | Shadow map, selected contact patches, N8AO, and floor reflection probe gated on fixture banks and a brittle single-frame headroom reset | Directional shadow casting extended to worktables, conveyors, UR10e rails, test chassis frames, and door stands (`EnvironmentElements`, `WindowPlatform`); contact shadows on conveyors, AGVs, and server cabinets; smoothed frame-time headroom filter in `hallReflectionProbe.js` (`128–512 px`) + oblique-clipped Gaussian-blurred HDR planar reflections (`hallPlanarReflection.js`) on desktop High/Ultra/Photorealistic; `2048 px` shadows in High and `4096 px` shadows in Ultra/Photorealistic. |
| Output | AgX tone mapping with HDR compositing on desktop | AgX with linear filmic shadow-toe anchor (`HallExposure`), balanced contrast (`0.08`) and vignette (`0.12`), emissive-restricted highlight bloom (`threshold: 1.42`, `intensity: 0.23`) in desktop Balanced/High/Ultra/Photorealistic, budgeted HDR MSAA with SMAA fallback, half-res N8AO in Balanced/High/Ultra and full-res High N8AO in Photorealistic, plus pixel-budgeted mobile sharpness. |

## Quality profiles and configuration

Open **Camera → Quality and diagnostics → Rendering settings**.

| Preset | Label | DPR | Shadows | AO | Floor reflections | Fixture area lights | Post / Bloom |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `performance` (`low`) | Low (Performance) | `0.65–0.7` | `1024 px` @ 20 Hz | Off | Off (HDRI) | Off | Off |
| `balanced` (`medium`) | Medium (Balanced) | `0.75–1.0` | `1536 px` @ 24 Hz | Low (half-res) | `128 px` cubemap probe (desktop) | Off | On / On (desktop) |
| `high` | High | `1.0–1.35` | `2048 px` @ 30 Hz | Medium (half-res) | `256 px` probe + `512 px` planar (1/2) | Off | On / On |
| `ultra` | Ultra | `1.0–1.5` | `4096 px` @ 24 Hz | High (half-res) | `384 px` probe + `512 px` planar (1/2) | 2 banks | On / On |
| `photorealistic` | Photorealistic | `1.0–2.0` | `4096 px` @ 30 Hz | High (full-res) | `512 px` probe + `640 px` planar (1/1) | 4 banks + 2 clerestory | On / On |
| `vr` | VR optimized | `0.75–1.0` | `1024 px` | Off | Off (HDRI) | Off | Off |

Individual overrides persist locally (`matisse-render-overrides`) and reset when switching presets:

- Texture resolution (`compact` / `full`)
- Shadow map (`0` / `1024` / `2048` / `4096`)
- Ambient occlusion (`off` / `low` / `medium` / `high`)
- Local reflections (`0` / `128` / `256` / `512`)
- HDR anti-aliasing (`msaa` / `smaa` / `off`)
- Render scale (`0.75` / `1` / `1.25` / `1.5`)
- HDR post-processing (`on` / `off`)
- Environment lighting (`standard` / `daylight` / `overcast` / `evening` / `presentation`)
- Inspection model detail (`desktop` / `auto` / `hi` / `vr`)

Saved legacy `performance` / `balanced` values continue to load cleanly; `low` and `medium` aliases are also accepted. Mobile keeps its pixel-budgeted DPR (`60.0 FPS` verified at `390×844`) and keeps floor planar/cubemap probes disabled in Balanced mode; WebXR keeps its dedicated headset profile.

## Benchmark results (1920×1080, RTX 4060 Laptop GPU)

Measured in Chrome (`ANGLE Direct3D11`, `NVIDIA GeForce RTX 4060 Laptop GPU`) on identical opening camera pose (`eye: [14.64, 1.75, 17.37]`, `fov: 43.34°`) with monitoring and Rapier kinematics panels active and a local simulated telemetry stream. Frame timing is sampled over 7 seconds of `requestAnimationFrame` after full factory readiness and deferred probe settling; GPU utilization and adapter VRAM are sampled via `nvidia-smi` every 500 ms.

| Build & Preset | FPS | Mean / p95 / p99 (ms) | GPU Util (%) | Adapter VRAM (MiB) | JS Heap (MiB) | Geo / Tex | Floor Reflections | Interactive / Full Load (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline `balanced` | 60.0 | 16.67 / 16.8 / 16.8 | 34.0 | 2115 | 102.2 | 473 / 156 | Off | 2097 / 5598 |
| Baseline `high` | 59.9 | 16.71 / 16.8 / 16.8 | 61.9 | 2253 | 277.6 | 474 / 160 | Inactive* | 901 / 2505 |
| Updated `balanced` (Medium) | 60.0 | 16.67 / 16.8 / 16.8 | 36.8 | 2131 | 100.3 | 494 / 171 | Probe (`128 px`) | 2335 / 6542 |
| **Updated `high`** | **59.7** | **16.75 / 16.8 / 16.8** | **37.5** | **2296** | **289.2** | **495 / 170** | **Probe + Planar (`512 px`)** | **975 / 2793** |
| Updated `ultra` | 60.0 | 16.67 / 16.8 / 16.8 | 54.6 | 2389 | 172.7 | 496 / 172 | Probe + Planar (`512 px`) | 2907 / 10897 |
| Updated `photorealistic` | 50.4 | 19.83 / 33.4 / 50.0 | 100.0 | 2439 | 155.1 | 496 / 170 | Probe + Planar (`640 px`) | 5281 / 22416 |

\* In baseline `high`, the local floor reflection probe never activated because it required `factory-fixture-bank` (disabled in `high`) and reset its headroom accumulator on any single frame > 25 ms.

## Verification and engineering integrity

- **Visual inspection:** Matched before-and-after screenshots were captured and reviewed from both the opening hall overview (`[14.64, 1.75, 17.37]`) and a workcell close-up (`[11.4, 2.25, 11.9] → [7.6, 1.05, 8.2]`) showing UR10e material separation, brushed aluminum framing, concrete expansion joints/scuffs, contact grounding, and local floor reflections.
- **Collision & kinematic geometry preservation:** FNV-1a hashes of vertex `position` and `index` buffers across all **94** robot link and collision obstacle meshes (`UR10e` links, `Kawasaki RS005L` links, conveyors, worktables, rails, obstacles) matched **100% bit-for-bit** between baseline (`5b3008e`) and updated builds. Procedural CAD UVs (`addCadSurfaceUvs`) add only a `uv` attribute and never modify vertices, transforms, or joint origins.
- **Automated regression suites:**
  - Client Jest: **21/21 suites, 109/109 tests passed** (including `robotPhysicsEngine.test.js`, `robotCollisions.test.js`, `factoryGraphics.test.js`, `spatialModel.test.js`, `SpatialWorkspace.test.js`, `Worker.test.js`, `VRGuide.test.js`).
  - API, Otokar motion, and performance-budget tests: **22/22 passed**.
  - Palette & spatial fit validators (`verify_palette.mjs`, `verify_cell_fit.mjs`): **All rules hold**.
- **Runtime overrides, Rapier physics & WebXR smoke check:** Verified switching through `ultra`, `photorealistic`, all 9 individual render overrides, preset reset persistence, Rapier physics worker readiness (`data-stage="ready"`), and WebXR emulator enter/exit with clean desktop restoration and zero runtime/shader errors.

## Engineering interpretation notes

- Concrete expansion joints, surface scuffs, AGV/forklift wear paths, procedural grain maps, and floor contact shadow patches are **visual cues** rather than surveyed metrology data.
- Area-light fixture banks, emissive bloom, and AgX exposure are presentation approximations and must not be used for calibrated illuminance or photometric compliance assessments.
- Use the underlying CAD geometry, telemetry streams, measurement tools, and Rapier collision/proximity outputs for dimensional, safety, and V&V decisions.
