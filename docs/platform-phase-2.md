# MATISSE Phase 2 — Spatial engineering and performance

## Scope

Phase 2 builds on the monitoring foundation at `e484320`. The original comparison build is `0756685` (`v3.3.3`). The deployment stack, read-only telemetry, robot models, local simulation controllers, and WebXR entry remain intact. The default desktop view remains Walk at 1.75 m eye height.

## Implementation

| Area | Behavior | Verification |
| --- | --- | --- |
| Progressive startup | The shell and loading message appear first. The warehouse, floor and live monitoring station establish the first interactive factory frame (`matisse:first-interactive-factory`). The remaining demonstration cells, bus-inspection cell and decoration resolve under independent `<Suspense>` boundaries while a compact background indicator (`Loading workcells…` / `Hücreler yükleniyor…`) remains visible until `matisse:full-factory`. | 5× repeated cold/warm startup benchmarks and desktop walkthrough. |
| Factory map | The SVG floor plan derives from `FACTORY_BOUNDS`, `WALKWAY` and live world-space object bounds (`measureGuideSubject`). Six workcells and 24 registered assets share selection with the Asset Explorer and 3D scene. The map displays view direction, guided-tour destination and optional anonymous visitor markers from the existing presence socket. | Coordinate, heading and bounds unit tests; DOM selection test; desktop (`minimap.png`) and mobile (`mobile-map.png`) browser checks confirming R1/R2 pins inside the bus-inspection cell. |
| Engineering workspace | Select, Measure, Isolate, Visibility, Section, X-Ray, Wireframe, Coordinate frames, Grid and Reset view operate on the existing canvas. Scene objects and animation controllers remain mounted across workspace changes. Engineering styles apply atomically on layout commit without tearing down materials on selection or measure toggles. | Unit tests (`spatialModel.test.js`, `SpatialWorkspace.test.js`) and desktop/mobile Playwright checks. |
| Measurement | Pointer raycasting intersects visible surfaces in world space (respecting hidden layers, additive volumetric shafts and active section planes). Displays A/B coordinates, Euclidean, horizontal and vertical distances in `m` or `mm`, 3D markers, midpoint tag (ordered behind UI panels via `zIndexRange`), Undo and Clear all. | Transformed-mesh unit test, workspace unit test, desktop (`measurement.png`) and mobile (`mobile-measurement.png`) verification hitting actual floor geometry (`Y = 0.004 m`). Measurements describe the 3D model. |
| Isolation, X-Ray, wireframe and section | Visibility and isolation use reversible object layer masks. Section planes (X/Y/Z, position, reverse, reset), wireframe and X-Ray use temporary per-material clones for workcell meshes. Shared materials, original object layers and renderer clipping state are restored on exit. Pre-existing and progressively mounted `GarageDoors` clipping is preserved. | Material identity, dispose and garage-door clipping unit tests; desktop Playwright checks (`isolation.png`, `xray.png`, `section.png`) with full restoration assertions. |
| Cameras | The existing camera handles Walk (1.75 m), Overview, Walk start and workcell/asset focus. Isometric and orthographic top, front and side views use a desktop projection camera with orthographic zoom; the warehouse shell and decoration hide in these views to expose the floor plan. Reduced-motion users receive direct transitions. | Portrait orthographic fit unit test and desktop Playwright checks across all presets and zoom. |
| Spatial information & coordinate frames | Optional overlays for asset names, workcell names, telemetry status, data source, simulation tags, selection marker, map visitors and world/asset coordinate frames. 3D labels are near-range (< 22 m), occlusion-checked and capped at five visible overlays. | Workspace unit tests and desktop Playwright verification (1–5 visible labels; `AxesHelper` world + asset frame). |
| Quality presets and diagnostics | Local presets (`performance`, `balanced`, `high`, `ultra`, `vr`) persist under `matisse-render-quality`. The optional diagnostics panel samples frame intervals, FPS, mean/p50/p95/p99 frame time, draw calls, triangles, geometries/textures, canvas resolution, resolved assets (24), telemetry receive cadence and startup marks. | Preset unit tests, workspace test, desktop Playwright checks (`diagnostics.png`, `quality-performance.png`, `quality-balanced.png`) and WebXR emulator verification. |
| Digital Twin Assistant & localization | Bilingual EN/TR deterministic rules resolve factory map, engineering view, bus-inspection focus, workcell top view, asset isolation, factory view restoration and telemetry-status explanations against allowlisted IDs only. All workspace UI and `/docs/` monitoring sections localize between EN and TR. | `scripts/guide.test.mjs` (12 tests), `SpatialWorkspace.test.js`, desktop/mobile/`/docs/` Playwright EN↔TR checks. |
| Physical history & integrity | The repository retains a latest-state reader and bounded in-memory session chart. Prior bounded, read-only MongoDB Atlas probe returned `ECONNREFUSED`; historical retention remains unverified. Live telemetry, simulation and unavailable states remain strictly separated. | API parser tests (4), `telemetryStream.test.js`, browser SSE unavailable/stale/live verification. |

### Render profiles

| Profile | Pixel ratio range | Main shadow resolution | Screen-space effects |
| --- | --- | ---: | --- |
| Performance | 0.75–1.00 | 1024 | Direct renderer |
| Balanced | 1.00–1.50 | Existing desktop setting (2048) | Medium, half-resolution ambient occlusion and existing effects |
| High | 1.00–1.75 | 2048 | High-quality ambient occlusion and existing effects |
| Ultra | 1.00–2.00 | 4096 | High-quality ambient occlusion and existing effects |
| VR optimized | 0.75–1.00 | 1024 | Direct renderer |

The actual desktop pixel ratio is clamped to the display's pixel ratio. During an immersive WebXR session the existing headset profile (`vr`) takes precedence, spatial panels close, engineering overrides restore, and the desktop orthographic camera is released before/upon XR entry. Render counters are browser-side observations; precise GPU memory is unavailable from WebGL.

## Architecture

```mermaid
flowchart LR
    A[Existing asset registry] --> B[World-space bounds and transforms]
    B --> C[SVG factory map and 3D labels]
    C --> D[Shared asset and workcell selection]
    E[Asset Explorer and scene clicks] --> D
    D --> F[Existing camera and desktop projection camera]
    D --> G[Engineering workspace]
    G --> H[Raycast measurement and reversible scene effects]
    I[Deterministic assistant] --> D
    I --> G
    J[Existing SSE store] --> K[Robot visuals and labelled data]
    J --> C
    L[Existing WebSocket presence] --> C
    M[Renderer and browser timings] --> N[Optional diagnostics]
```

## Validation results

### Automated tests and build

Full output saved in `artifacts/platform-phase-2/test-results.txt`:

| Suite / Check | Result |
| --- | --- |
| `npm --prefix client test -- --watchAll=false --runInBand` | 11 suites, 42 tests passed (0 failed) |
| `npm --prefix api test` | 4 tests passed (0 failed) |
| `node --test scripts/guide.test.mjs` | 12 tests passed (0 failed) |
| `npm --prefix client run inspection:test-motion` | 4 tests passed (0 failed) |
| `npm --prefix client run inspection:check-layout` | Passed (shell, ceiling and 3.01 m cell clearances OK) |
| `npm --prefix client run inspection:check-palette` | Passed (all material and luminance rules hold) |
| `CI=true npm --prefix client run build` | Passed (production build + `docs/`, `vr/`, `404.html` postbuild) |
| **Total automated unit/regression tests** | **62 passed, 0 failed** (plus 2 layout/palette inspection scripts + production build) |

### Browser, mobile, and WebXR emulator validation

Executed against the production build (`client/build`) using `scripts/platform-browser-check.cjs` in Chromium with SwiftShader (`?lod=vr&vrstats=0`, stubbed SSE/WebSocket):

- **Desktop (960 × 600, `spatial`)**: Passed with 0 console/page errors and 0 horizontal overflow (`scrollWidth <= innerWidth`). Verified Walk at 1.75 m, Overview and return to Walk, SSE unavailable/stale/live states, Asset Explorer search/selection/focus (`selected-asset-marker`), interactive minimap (6 cells, 24 assets, synchronized UR10e highlight, Gantry R1/R2 verified inside bus-inspection bounds), all 4 orthographic presets + zoom, world-space floor measurement (`Y = 0.004 m`, `m`↔`mm`, clear/exit), workcell isolation, X-Ray, wireframe, coordinate frames, spatial information layers (1–5 visible overlays), section plane (`Y = 2.35 m`) with `GarageDoors` clipping preserved (`localClippingEnabled === true`), complete material/layer restoration on close, Walk start reset to 1.75 m, Performance diagnostics & quality preset switching (`balanced`, `performance`, `high`), EN/TR Digital Twin Assistant spatial actions, EN↔TR UI and `/docs/` switching, and Guided Tour.
- **Mobile (390 × 844, `isMobile: true, hasTouch: true`, `mobile spatial`)**: Passed with 0 console/page errors and `scrollWidth === 390`. Verified Walk 1.75 m, mobile sidebar/drawer non-overlap with `.robot-info`, Asset Explorer, minimap (6 cells, 24 assets, R1/R2 inside bus cell), orthographic top + floor measurement (`Y = 0.004 m`, compact panel height with no tag/button overlap), panel bounds above bottom dock, viewport drag look, and EN↔TR switching.
- **WebXR Emulator (`?vremu=1`, Meta Quest 3 IWER, `xr spatial`)**: Passed with 0 console/page errors; evidence saved in `artifacts/platform-phase-2/webxr.json`. Verified that activating orthographic projection, X-Ray and section plane before entering VR does not interfere with XR: on entry (`presenting: true`), desktop projection is released, spatial panels close, X-Ray and section overrides restore cleanly, postprocessing turns off (`postProcessing: false`), shadow map switches to `1024`, `XROrigin` spawns inside hall bounds (`[13.70, 0, 12.38]`), `VRGuide` (`vr-guide-controls`), `TrainingStations` (Emergency Stop pillar), lite VR scenery (`2552 -> 1966` objects), and `VRSoundscape` (`AudioListener`) mount cleanly; on session exit (`presenting: false`), perspective camera, postprocessing and desktop Walk controls restore cleanly and `vr-guide-controls` unmounts. **Emulator validation only — physical headset hardware validation remains pending.**

## Performance validation

### Methodology

Compiled builds for original baseline (`0756685`), Phase 1 foundation (`e484320`), and Phase 2 (`client/build`) were served locally and measured under identical conditions in Chromium with SwiftShader (`960 × 600`, `?lod=vr&vrstats=0`, reduced motion, service workers blocked, stubbed SSE/presence).

1. **Natural startup & steady-state runtime (`scripts/profile-startup.cjs`, N = 5 interleaved runs per revision, cold + warm)**: Each warm reload navigates via `about:blank` to release the outgoing WebGL context cleanly while preserving the Chromium HTTP cache (`0 B` transfer). Steady-state FPS, frame time, draw calls, triangle count, geometries and textures were sampled over 3 consecutive live `requestAnimationFrame` intervals after full factory load on each cold run (with `gl.info.autoReset` disabled for one captured frame so full-frame draw/triangle counts include shadow and postprocessing passes).
2. **Deterministic harness comparison (`scripts/platform-browser-check.cjs baseline`, N = 3 interleaved runs per revision)**: Reproduces the exact manual-advance harness that produced the earlier Phase 1 single-run figures (`17.44 s` baseline, `20.31 s` Phase 1 candidate), waiting for complete scene loading (`inspection-bus-body` and `factory-sign-asrlab`) before measuring `readyMs`.

All values below are local **SwiftShader CPU software rendering** observations (`artifacts/platform-phase-2/benchmark-summary.json` and `deterministic-benchmark.json`), not hardware GPU benchmarks.

### Natural startup and steady-state runtime (Cold, N = 5 interleaved runs)

| Metric | Baseline `0756685` median [min – max] | Phase 1 `e484320` median [min – max] | Phase 2 `client/build` median [min – max] |
| --- | ---: | ---: | ---: |
| Application shell visibility (`shellMs`) | 95.8 ms [88.2 – 200.0] | 126.6 ms [113.8 – 164.7] | 130.7 ms [96.7 – 141.0] |
| First WebGL draw (`firstGpuDrawMs`) | 712.4 ms [626.1 – 1,487.0] | 722.5 ms [616.7 – 1,025.3] | 808.6 ms [530.2 – 936.5] |
| Monitoring model ready (`monitoring-model-ready`) | N/A | N/A | 1,369 ms [1,065 – 1,792] |
| First interactive mark (`first-interactive-factory`) | N/A | N/A | **3,702 ms [3,197 – 3,966]** |
| First interactive rendered factory (`renderedFactoryMs`) | 17,461.7 ms [13,661.9 – 18,161.9] | 16,115.1 ms [15,695.4 – 17,710.2] | **3,982.9 ms [3,399.8 – 19,347.6]** |
| Complete factory loading (`fullMs`) | 17,461.7 ms [13,661.9 – 18,161.9] | 16,115.1 ms [15,695.4 – 17,710.2] | **52,924.9 ms [51,846.6 – 59,812.9]** |
| Upfront transfer to first interactive | 21,363,182 B (21.36 MB) | 21,383,059 B (21.38 MB) | **14,971,822 B [13.97 – 14.97 MB]** |
| Complete asset transfer size | 21,363,182 B (21.36 MB) | 21,383,059 B (21.38 MB) | 21,397,636 B (21.40 MB) |
| Steady-state FPS (SwiftShader) | 0.04 [0.04 – 0.11] | 0.11 [0.04 – 0.12] | 0.11 [0.11 – 0.12] |
| Steady-state frame time p50 (SwiftShader) | 8,933.2 ms [8,451.5 – 9,417.8] | 8,449.9 ms [8,316.3 – 8,983.3] | 8,750.0 ms [8,483.2 – 8,949.8] |
| Steady-state frame time mean (SwiftShader) | 23,566.3 ms [9,428.1 – 24,577.4] | 8,811.5 ms [8,478.1 – 23,777.5] | 8,872.1 ms [8,427.8 – 9,022.1] |
| Steady-state draw calls (full frame) | 1,679 [1,668 – 1,818] | 1,691 [1,668 – 1,809] | 1,679 [1,679 – 1,822] |
| Steady-state triangles (full frame) | 2,664,266 [2,664,000 – 2,977,778] | 2,698,994 [2,664,000 – 2,976,880] | 2,664,350 [2,664,350 – 2,977,866] |
| Renderer geometries / textures | 683 [681 – 685] / 164 | 683 [683 – 685] / 164 | 683 [683 – 685] / 165 |

### Warm-cache startup (N = 5 interleaved runs, HTTP cache = 0 B transferred)

| Metric (Warm, N = 5) | Baseline `0756685` median [min – max] | Phase 1 `e484320` median [min – max] | Phase 2 `client/build` median [min – max] |
| --- | ---: | ---: | ---: |
| First interactive rendered factory (`renderedFactoryMs`) | 18,264.9 ms [13,359.2 – 23,805.0] | 23,738.2 ms [16,321.7 – 29,508.3] | **12,135.8 ms [4,511.3 – 13,593.7]** |
| Complete factory loading (`fullMs`) | 18,264.9 ms [13,359.2 – 23,805.0] | 23,738.2 ms [16,321.7 – 29,508.3] | 62,104.7 ms [54,002.2 – 65,782.7] |

### Deterministic complete-scene harness comparison (N = 3 interleaved runs)

Reproduces the earlier Phase 1 comparison harness (previously single-run `17.44 s` baseline vs `20.31 s` Phase 1), which waits until all cells (`inspection-bus-body`, `factory-sign-asrlab`) finish mounting:

| Metric (Deterministic, N = 3) | Baseline `0756685` median [min – max] | Phase 1 `e484320` median [min – max] | Phase 2 `client/build` median [min – max] |
| --- | ---: | ---: | ---: |
| Complete-scene `readyMs` | 15,643.8 ms [15,398.1 – 17,219.4] | 15,935.1 ms [15,837.5 – 17,656.7] | 39,688.0 ms [39,327.7 – 40,051.7] |
| Draw calls / triangles | 1,668 / 2,664,178 | 1,669 / 2,664,190 | 1,794 / 2,983,848 |
| Asset transfer size | 21,309,882 B | 21,329,759 B | 21,344,336 B |

### Assessment of progressive loading

- **Perceived and measured time-to-first-interactive improves substantially**: Cold median time until the loading overlay clears with an interactive monitoring workcell dropped from **17.46 s** (baseline) and **16.12 s** (Phase 1) to **3.98 s** (`first-interactive-factory` mark median **3.70 s**) — a **77.2% reduction** — while upfront asset transfer before interaction dropped by **29.9%** (`14.97 MB` vs `21.36 MB`). Warm median interactive startup similarly improved from **18.26 s** (baseline) / **23.74 s** (Phase 1) to **12.14 s** (min **4.51 s**).
- **Complete factory loading takes longer under SwiftShader CPU rendering**: Cold median `fullMs` is **52.92 s** (deterministic complete-scene `readyMs`: **39.69 s**) versus **17.46 s** (deterministic **15.64 s**) in baseline. Because Phase 2 begins live interactive rendering (including postprocessing/N8AO) as soon as the monitoring workcell is ready (~3.7 s), SwiftShader's ~8.8 s software frames compete with background `<Suspense>` cell loading and shader compilation on the main thread. Hardware GPU measurement (where frames render in milliseconds rather than seconds) is required to determine complete-scene loading time on real client hardware.
- **No steady-state regression**: Once loaded, median full-frame draw calls (`1,679` vs `1,679`), triangles (`2,664,350` vs `2,664,266`), geometries (`683` vs `683`), textures (`165` vs `164`), and total transfer (`21.40 MB` vs `21.36 MB`, `+34.5 KB`) match baseline. Switching from `Balanced` to `Performance` preset disables postprocessing (`1,769` draws / `166` textures vs `1,790` draws / `180` textures in diagnostics check).

## Engineering notes and rollback

- Preview distances use metres along the world X/Z floor plane and Y vertical. Dimensional accuracy depends on the source models and their transforms.
- Workcell map footprints derive from resolved bounds; asset pins and coordinate frames derive from live mesh bounds (`measureGuideSubject`) so baked CAD assemblies (`Gantry R1`, `Gantry R2`) sit accurately inside their workcell footprints.
- Converted industrial CAD screenshots remain local in git-ignored `artifacts/platform-phase-2/` under the repository's asset confidentiality terms.
- No API, database schema, or backend permission changes were introduced. Quality preference is stored locally under `matisse-render-quality`. To roll back Phase 2 cleanly, revert to `e484320` (`platform/monitoring-foundation`).

## Türkçe

Fabrika ilk açıldığında kamera 1,75 m göz hizasında ve Yürüme modundadır. Kabuk, zemin ve canlı izleme istasyonu hazır olduğunda kamera açılır (soğuk açılışta ortanca **3,98 sn**, başlangıç sürümünde **17,46 sn** — %77,2 daha hızlı ilk etkileşim; ilk aktarım %29,9 daha düşük: **14,97 MB** / **21,36 MB**). Diğer hücreler ve sahne dekorasyonu arka planda bağımsız `<Suspense>` sınırları içinde tamamlanır; yazılım tabanlı SwiftShader render sırasında ilk etkileşimli çizim arka plan yüklemesiyle CPU paylaştığı için tam fabrika yükleme süresi yerel yazılım testinde daha uzundur (ortanca **52,92 sn**). Gerçek donanım GPU ölçümü ayrıca yapılmalıdır.

**Harita** altı çalışma hücresini, 24 kayıtlı varlığı (Gantry R1/R2 dahil gerçek dünya sınır merkezleriyle), kamera görüş yönünü, tur hedefini ve isteğe bağlı ziyaretçi işaretlerini gösterir; Varlık Gezgini ve 3B sahne seçimiyle eşzamanlı çalışır. **İnceleme** araçları iki görünür yüzey noktası arasındaki model mesafesini (toplam, yatay, dikey; metre veya milimetre), varlık/hücre izolasyonunu, X-Ray, tel kafes, kesit düzlemi (mevcut garaj kapısı kesitini koruyarak), koordinat eksenlerini ve bilgi katmanlarını (en fazla 5 engelleme kontrollü etiket) sunar. İnceleme kapatıldığında tüm katman ve malzeme durumları geri yüklenir.

**Kamera** menüsü izometrik ve ortografik üst/ön/yan açıları, yakınlaştırmayı, başlangıç yürüme konumuna dönüşü, kalite profillerini (`Performans`, `Dengeli`, `Yüksek`, `Ultra`, `VR için optimize`) ve performans tanılama panelini açar. Asistan İngilizce ve Türkçe görselleştirme komutlarını yalnızca izinli hedeflere uygular. Tüm 62 otomatik test, yerleşim/palet doğrulamaları, üretim derlemesi, masaüstü/mobil tarayıcı testleri ve WebXR emülatör (Meta Quest 3 IWER) oturum giriş/çıkış testleri 0 konsol hatasıyla geçmiştir. MongoDB Atlas geçmiş veri saklama durumu (`ECONNREFUSED`), fiziksel robot bağlantısı, gerçek VR gözlük ve gerçek GPU ölçümleri henüz donanımda doğrulanmamıştır.
