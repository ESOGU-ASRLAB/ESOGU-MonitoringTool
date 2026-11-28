# MATISSE Phase 2 — Spatial engineering and performance

## Scope

Phase 2 builds on the local monitoring foundation at `e484320`. The original comparison build is `0756685`. The deployment stack, read-only telemetry, robot models, local simulation controllers, and WebXR entry are shared with the foundation. The default desktop view remains Walk at 1.75 m. The changes are on the local `platform/spatial-engineering` branch.

## Implementation

| Area | Behavior | Verification |
| --- | --- | --- |
| Progressive startup | The shell and the loading message appear first. The warehouse, floor and monitoring station establish the first interactive factory frame. The other cells and decoration resolve under independent scene boundaries. The existing loader changes to a small scene status while that work continues. | Browser startup milestones and the desktop walkthrough. |
| Factory map | The SVG uses the camera bounds, walkway dimensions and registered object transforms. Six cells and their registered assets share a selection with the explorer. The map shows view direction, guided-tour destination and optional anonymous markers from the existing presence connection. | Coordinate and heading tests, DOM selection test, browser map. |
| Engineering workspace | Select, Measure, Isolate, Visibility, Section, X-Ray, Wireframe, Coordinate frames, Grid and Reset view share the existing canvas. Scene objects and their animation controllers stay mounted through workspace changes. | Engineering tests and desktop interaction checks. |
| Measurement | A pointer ray intersects a visible surface in world space. The interface displays A and B, Euclidean, horizontal and vertical distances, and metre or millimetre units. Markers, a line, Undo and Clear are session-local. | Transformed-mesh test and browser measurement. Measurements describe the model. |
| Isolation and section | Visibility uses reversible object layer masks. Section, wireframe and X-Ray use temporary per-material clones for workcell meshes. Shared materials, original object layers and renderer clipping state are restored on exit. | Material identity, dispose and clipping tests. Existing garage door clipping is preserved. |
| Cameras | The existing camera handles walk, perspective overview and workcell or asset focus. Orthographic top, front, side and isometric views use a desktop projection camera. The warehouse shell is omitted in these views to expose the floor plan. Reduced-motion users get a direct transition. | Projection fit tests and browser Walk/Overview/workcell transition. |
| Spatial information | Names, telemetry status, sources, simulation tags and coordinates are optional. Labels are near-range, checked for occlusion and limited to five visible overlays. The existing selection marker is available independently. | Browser inspection and state tests. |
| Quality and diagnostics | Presets are saved locally. The optional diagnostics panel samples browser frame intervals, renderer counts, resolution, startup marks, receive cadence and registered assets. | Preset tests, browser configuration comparison and WebXR emulator check. |
| Assistant | The bilingual rules resolve map, workspace, bus cell, top view, isolation and restore actions. An explicit button applies the action through the known visualization interface. | Assistant tests cover registered and unknown targets. |
| Physical history | The repository has a latest-state reader and a browser session chart. A repeat bounded, read-only Atlas probe returned `ECONNREFUSED`. | No retention claim can be established. Live SSE continues to use the existing implementation. |

### Render profiles

| Profile | Pixel ratio range | Main shadow resolution | Screen-space effects |
| --- | --- | ---: | --- |
| Performance | 0.75–1.00 | 1024 | Direct renderer |
| Balanced | 1.00–1.50 | Existing desktop setting | Medium, half-resolution ambient occlusion and existing effects |
| High | 1.00–1.75 | 2048 | High-quality ambient occlusion and existing effects |
| Ultra | 1.00–2.00 | 4096 | High-quality ambient occlusion and existing effects |
| VR optimized | 0.75–1.00 | 1024 | Direct renderer |

The actual desktop pixel ratio is clamped to the display’s pixel ratio. During an immersive session the existing XR profile takes precedence. The desktop orthographic camera is released before entering XR. Render counters are browser-side observations. Precise GPU memory is unavailable.

## Architecture

```mermaid
flowchart LR
    A[Existing asset registry] --> B[Scene transforms]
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

The registry-to-object navigation follows the asset context patterns in Autodesk Tandem, BMW FactoryExplorer and Siemens Digital Twin Composer. The independent browser workspace follows the organizational patterns shown by realvirtual and 3dverse. Applied Genesi and Foxglove show equipment views and data overlays in engineering context. MATISSE uses its own UI, source code and assets. [Autodesk Tandem](https://intandem.autodesk.com/features) · [BMW FactoryExplorer](https://blogs.nvidia.com/blog/bmw-group-nvidia-omniverse/) · [Siemens Digital Twin Composer](https://www.siemens.com/en-us/company/digital-transformation/industrial-metaverse/introducing-digital-twin-composer/) · [realvirtual workspace modes](https://realvirtual.io/doc/web/getting-started/viewer/workspace-modes/) · [3dverse Hypervision](https://3dverse.com/use-cases/hypervision/) · [Applied Genesi](https://www.applied.it/en/genesi/) · [Foxglove 3D panel](https://docs.foxglove.dev/docs/visualization/panels/3d)

## Performance method

The startup script serves compiled builds from a local HTTP server. The browser is Chromium with SwiftShader, 960 × 600, `?lod=vr&vrstats=0` and test stand-ins for SSE and presence. A cold observation starts a fresh context. Its warm observation reloads the same context and reuses the HTTP cache. The warm main-thread result can include work from the outgoing scene during navigation. This is local software-rendering evidence.

The script records HTML response completion, resource timing by JS, GLB, STL, Draco and image type, React commit, visible shell, first WebGL draw submission, and the frame after the loading overlay disappears. The original versions hide the overlay after the full factory is initialized. Phase 2 distinguishes the first interactive factory and full factory milestones. CDP supplies aggregate main-thread script and task durations. WebGL link submission is recorded as CPU time. Decoding time inside Draco workers, GPU shader completion and the exact cost of JavaScript parsing are unavailable from these measurements. Asset registry, telemetry start and environment readiness have explicit Phase 2 marks. Transport remains stubbed for the benchmark. [Startup profiler](../scripts/profile-startup.cjs)

The earlier 17.44 s and 20.31 s figures came from a harness advancing the scene manually. This phase uses a naturally advancing scene for the startup comparison, so report its timings together. Evidence and result summaries are under `artifacts/platform-phase-2/`.

## Engineering notes and rollback

- Preview distances use metres along the world X/Z floor plane and Y vertical. Real-world dimensional accuracy depends on the source model and its transforms.
- Workcell map footprints derive from resolved bounds. Moving asset markers use their live scene nodes. The map focuses predefined visual camera routes. Existing presence settings govern peer availability.
- Low and high presets share robot geometry and transforms. Render quality settings control pixel ratio, the main shadow map and screen-space effects.
- Converted industrial CAD screenshots remain local under the repository's asset terms. No data export or database permission changes were required.
- To return to the previous local implementation, switch to `platform/monitoring-foundation` after committing or otherwise preserving current work. Phase 2 has no API or database schema changes. The browser stores the profile under `matisse-render-quality`.

## Türkçe

Fabrika ilk açıldığında kamera 1,75 m göz hizasında ve Yürüme modundadır. Temel sahne hazır olduğunda kamera açılır, diğer hücreler arka planda tamamlanır. **Harita** altı hücrenin modeldeki konumlarını, robotları, kameranın yönünü ve tur hedefini gösterir. Harita ile Varlık Gezgini aynı seçimi kullanır.

**İnceleme** araçları iki görünen yüzey noktası arasındaki model mesafesini, yatay ve dikey bileşenlerini gösterir. Ölçüm metre veya milimetre olarak sunulur. Varlık ve hücre izolasyonu, X-Ray, tel kafes, kesit düzlemi ve koordinat eksenleri görselleştirme amaçlıdır. İnceleme kapatıldığında malzeme ve görünürlük ayarları geri yüklenir.

**Kamera** menüsü üst, ön, yan ve izometrik açıları, kalite profillerini ve tanılama panelini açar. Asistan İngilizce ve Türkçe komutları projedeki belirlenmiş görselleştirme işlemlerine bağlar. Atlas geçmişi bağlantı hatası nedeniyle doğrulanamadı. Fiziksel robot, gerçek gözlük ve gerçek GPU ölçümü bekliyor.
