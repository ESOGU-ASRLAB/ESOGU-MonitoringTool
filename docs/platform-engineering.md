# MATISSE platform engineering report

## Verification & Validation / Doğrulama ve Geçerleme

Phase 6 adds a separate V&V workspace with revision-scoped traceability, offline model checks, and approved evidence metadata. The synthetic harness and read-only comparison use local fixtures. Physical robot observations, TCP calibration, physical headset verification and manual release acceptance remain open. / Faz 6, revizyona bağlı izlenebilirlik, çevrimdışı model denetimleri ve onaylı kanıt üstverisine sahip ayrı bir D&G alanı ekler. Sentetik denetimler ve salt okunur karşılaştırma yerel fikstürleri kullanır. Fiziksel robot gözlemleri, TCP kalibrasyonu, fiziksel başlık sınaması ve el ile sürüm kabulü açık kalır. [Phase 6 engineering report / Faz 6 mühendislik raporu](platform-phase-6.md)

Verification checks the software or model against defined criteria. Validation evaluates adequacy for a stated use using independently attributable evidence. A WebXR emulator evidence record applies to the emulator. A scene-derived TCP result applies to the submitted model transform. / Doğrulama, yazılımı veya modeli tanımlı ölçütlere göre denetler. Geçerleme, belirli kullanım amacına uygunluğu bağımsız kökeni belirlenebilir kanıtla değerlendirir. WebXR emülatör kaydı emülatörü, sahneden türetilen TCP sonucu sunulan model dönüşümünü kapsar.

The AC-powered comparison of Phase 5.2 and Phase 6 passed the desktop relative budget with V&V closed at 1920×1080 and 2250×958. Overall runtime acceptance remains pending. The archived ten-minute result and the new workload use evidence with different recorded conditions. / AC güçte Faz 5.2 ile Faz 6, D&G kapalıyken 1920×1080 ve 2250×958 boyutlarında bağıl masaüstü bütçesini geçti. Genel çalışma zamanı kabulü açık. Arşivdeki on dakikalık sonuç ile yeni iş yükünün koşul kayıtları farklı. [Faz 6 performans ve doğrulama kaydı](platform-phase-6.md#ac-güçte-eşleştirilmiş-masaüstü-ölçümü)

The [Phase 2 spatial engineering and performance report](platform-phase-2.md) covers progressive startup, the factory map, engineering visualization, rendering profiles and their validation. / [Faz 2 raporu](platform-phase-2.md), kademeli açılış, fabrika haritası, mühendislik araçları, render profilleri ve test sonuçlarını içerir.

Phase 3 adds a bounded, opt-in SSE session recorder, an independent source-time replay clock, synchronized joint and timing charts, event and quality panels, and model-calculated tool paths in the existing canvas. The read-only Atlas probe found a singleton latest-state document visible to the configured account. Production archive integration is blocked pending a verified historical source. / Faz 3, isteğe bağlı ve sınırlı SSE oturum kaydı, bağımsız tekrar oynatma saati, eşzamanlı grafikler, olay ve veri kalitesi panelleri ile mevcut sahnede modelden hesaplanan takım ucu izlerini ekler. Salt okunur Atlas incelemesinde yapılandırılmış hesabın görebildiği tek bir son durum belgesi bulundu. Üretim arşivi entegrasyonu, doğrulanmış geçmiş kaynağı bekliyor. [Phase 3 engineering report / Faz 3 mühendislik raporu](platform-phase-3.md)

Phase 4 adds staged reflections and postprocessing, instanced rack details and warehouse contact shadows, compact texture variants, five simulated lighting presets, Presentation Mode with permission-gated local PNG capture, adaptive resolution, split audio controls, and XR walking/HUD options (120 automated tests passing locally). / Faz 4 ertelenmiş yansıma ve son işlem sıralamasını, toplu raf ve depo temas gölgesi çizimini, kompakt doku katmanlarını, beş simüle aydınlatma koşulunu, izin onaylı yerel PNG yakalamalı Sunum Modunu, uyarlanabilir çözünürlüğü, ayrılmış ses kontrollerini ve XR yürüyüş/HUD seçeneklerini kapsar (yerelde 120 otomatik test geçmiştir). [Phase 4 engineering report / Faz 4 mühendislik raporu](platform-phase-4.md)

Phase 5 evolves the Digital Twin Assistant into a modular, evidence-based Industrial AI Copilot with an offline deterministic default, an optional server-side LLM provider adapter (`api/copilot/`), a structured knowledge graph extending `assetRegistry.js`, allowlist-only documentation RAG (excluding `.env` and `raw-cad/`), 13 schema-validated read-only tools, allowlisted read-only visualization actions, deterministic telemetry/exploratory MAD-IQR analytics, and a 7-category local Markdown/JSON report generator (134 automated tests and 26/26 bilingual deterministic evaluation cases passing locally; actual external/local LLM inference remains pending). / Faz 5, Dijital İkiz Asistanını çevrimdışı deterministik varsayılanlı, isteğe bağlı sunucu tarafı LLM adaptörlü, yapılandırılmış bilgi grafikli, izin listeli RAG destekli, 13 salt okunur araçlı ve yerel Markdown/JSON rapor üreticili modüler Endüstriyel AI Asistanına yükseltir (134 otomatik test ve 26/26 iki dilli değerlendirme vakası geçmiştir; gerçek yerel/bulut LLM çıkarımı beklemededir). [Phase 5 engineering report / Faz 5 mühendislik raporu](platform-phase-5.md)

## English

The first delivery covers the baseline audit and the monitoring foundation, with an initial contextual assistant integration. The comparison point is `0756685` (`v3.3.3`). The working tree preserves the existing React, React Three Fiber, WebXR, Express and MongoDB Atlas architecture.

### Baseline inventory

| Layer | Existing implementation | Change in this delivery |
| --- | --- | --- |
| Entry and viewport | `App.js` owns the stream and EN/TR preference. `DigitalTwin.js` assembles the factory. Walk starts at eye height. `useFactoryCamera.js` and `guide/` offer presets and guided movement. | Kept the 1.75 m opening and reused the existing camera for asset focus. |
| Scene and animation | `Factory.js`, `Realism.js`, `scenePalette.js`, `BodyInspection.js`, and the individual robot/cell components handle geometry, lighting, simulation and model transforms. Local previews use `RobotCameraFeeds.js`. | Registered independently addressable assets and added a selection marker. The physical robot data goes only to the monitoring station. Manual preview values have their own state. |
| Selection and documentation | `RobotInfo.js` uses lightweight hit boxes for the original robots. `ControlPanel.js` contains telemetry and simulation controls. | Added a searchable Assets tab, filtered sections, details and camera focus. Scene clicks and the explorer share the selection; the registry covers the original robots and selected simulation equipment. Added EN/TR monitoring documentation. |
| Physical telemetry | `api/server.js` polls one Atlas collection for all SSE clients. The latest cached event can be sent to a new connection. `telemetryStream.js` owns the browser subscription. | Validates source time, shape and units, rejects repeated samples for each robot, and exposes sample age and receive cadence. Header separates transport from fresh telemetry. Retains valid poses across gaps and disconnects. |
| XR and presence | `xrSession.js`, `VRWalk.js`, `VRStatsHud.js` and `training/` implement headset navigation, training and diagnostics. `api/presence.js` and the browser presence module use a separate WebSocket and avatar state. | Existing XR interactions and presence transport are retained. Robot card status is shared across desktop and XR. |
| Assistant | `guide/` provides a bilingual, deterministic knowledge base and read-aloud tours. | Can identify a known selected asset, explain its source and show it in 3D. Answers use project metadata and the latest client observation. |
| Historical data | The published route reads `_id: latest` when present, otherwise the highest `ts` document. Repository sources do not establish what Atlas retains. | Kept a bounded in-memory window of received samples per physical robot. For a gap of 10 seconds or more the chart starts a new window. There is no persistent recording or replay in this delivery. |

### Runtime data paths

```mermaid
flowchart LR
    A[(Atlas joint_states)] --> P[Express shared poll]
    P --> V[Source validation and conversion]
    V --> S[One SSE subscription per browser tab]
    S --> T[Physical sample store per robot]
    T --> L[Live station UR10e and Kawasaki]
    T --> U[Navbar and telemetry cards]
    M[Manual 3D preview] --> L
    C[Local scenario controllers] --> D[Simulation cells and gantries]
    R[Asset registry] --> E[Asset Explorer and scene selection]
    E --> F[Existing factory camera]
    T --> G[Context-aware assistant]
    E --> G
    G --> F
    W[Separate presence WebSocket] --> X[Visitor representations]
```

Only valid six-axis samples update the physical feed. The API converts source radians to degrees and preserves rail metres and UTC source time. Live requires both an open stream and a sample younger than 10 seconds. Connecting, unavailable, stale and offline cover the other transport and time combinations. The header shows live when at least one arm has a fresh sample. Robot cards expose their own status. The displayed frequency estimates browser receipt cadence, which depends on the SSE subscription and source. The live chart uses sample order. Simulated gantry axes and motion stay on the existing simulation path.

### Reference patterns

- Autodesk Tandem links equipment and spaces with data points. In this project, stable asset IDs connect the workcell, object resolver, camera preset, documentation and source type. [Autodesk Tandem features](https://intandem.autodesk.com/features)
- Foxglove organizes 3D inspection and recorded-data playback around explicitly defined sources. The corresponding design here keeps observed joint samples separate from local simulation and reserves an independent playback state for the history phase. [Foxglove 3D panel](https://docs.foxglove.dev/docs/visualization/panels/3d) · [Foxglove playback](https://docs.foxglove.dev/docs/visualization/playback)
- BMW uses Omniverse to inspect factory plans, while Isaac Sim documents distinct simulation and rendering components. MATISSE retains its browser scene and uses camera presets to make relevant equipment reachable. [BMW FactoryExplorer](https://blogs.nvidia.com/blog/bmw-group-nvidia-omniverse/) · [Isaac Sim reference architecture](https://docs.isaacsim.omniverse.nvidia.com/latest/introduction/reference_architecture.html)
- Siemens, Applied and 3dverse describe factory workflows that combine equipment, 3D context and operational data. realvirtual documents monitoring and commissioning as separate workflows. MATISSE implements the viewer and monitoring path. [Siemens Digital Twin Composer](https://www.siemens.com/en-us/company/digital-transformation/industrial-metaverse/introducing-digital-twin-composer/) · [Applied Genesi](https://www.applied.it/en/genesi/) · [3dverse Hypervision](https://3dverse.com/use-cases/hypervision/) · [realvirtual commissioning overview](https://realvirtual.io/doc/web/commissioning/overview/)

### Requirements and verification

| Request | Status | Evidence or remaining work |
| --- | --- | --- |
| Baseline architecture and existing features | Audited | Inventory above, source links below and comparison measurements. |
| Eye-height entry and camera navigation | Verified in baseline | Initial desktop view is 1.75 m with Walk active. |
| Asset metadata, searching, selection and focus | Implemented | Registry and rendering tests. Scope is six cells and the registered equipment, with direct picking for robots and selected tools. |
| Physical source state, timestamp, units, age and retention of pose | Implemented | API parser and stream state tests. Physical sensor feed and change rates require independent validation. |
| Assistant context and camera actions | Initial integration | Built-in knowledge and allowlisted asset focus. Additional documentation retrieval and interpretation remain open. |
| History, replay and telemetry gaps | Partial | Session chart resets on long gaps. Atlas retention needs read-only verification in the target environment. |
| Minimap, isolation, coordinate frames, measurement, clipping and trajectories | Implemented | Phase 2 validated six cells, 24 assets and the spatial tools. Phase 3 adds calculated gripper reference paths for the UR10e and Kawasaki monitoring models. [Phase 2](platform-phase-2.md) · [Phase 3](platform-phase-3.md) |
| Recording, analytics, rendering presets and XR | Implemented locally | Phase 3 adds local recording, file replay, synchronized telemetry analytics and data-quality observations. Evidence includes separate rendering backends and WebXR emulator coverage. [Phase 3](platform-phase-3.md) |
| Production and physical acceptance | Open | Production historical storage, synchronized physical robot timestamps, calibrated TCP and a physical headset remain unverified. [Phase 3](platform-phase-3.md) |

Core sources are [the asset registry](../client/src/components/assetRegistry.js), [the client stream](../client/src/components/telemetryStream.js), [the API parser](../api/jointState.js), and [the existing sequence diagram](sequence-diagram.puml).

### Validation and measurements / Doğrulama ve ölçümler

| Check / Kontrol | Result / Sonuç |
| --- | --- |
| `npm --prefix client test -- --watchAll=false --runInBand` | 9 suites, 31 tests passed / 9 paket, 31 test geçti |
| `npm --prefix api test` | 4 tests passed / 4 test geçti |
| `node --test scripts/guide.test.mjs` | 11 tests passed / 11 test geçti |
| `npm --prefix client run inspection:check-layout` | Factory shell, ceiling and cell clearances passed / Bina, tavan ve hücre açıklıkları geçti |
| `npm --prefix client run inspection:check-palette` | All palette rules passed / Tüm palet kuralları geçti |
| `npm --prefix client run inspection:test-motion` | 4 tests passed / 4 test geçti |
| `CI=true npm --prefix client run build` | Production build passed / Üretim derlemesi geçti |
| Headless Chromium, desktop and phone viewport | Walk, overview, return to Walk, SSE open without data, stale and fresh samples, UR10e selection and focus, unobstructed mobile details / Yürüme, genel görünüm, yürümeye dönüş, örneksiz bağlantı, eski ve yeni örnek, UR10e seçimi ve odağı, mobilde ayrıntı kartı |
| `/docs/` language selector | The monitoring section switches from EN to TR in Chromium / İzleme bölümü Chromium'da EN dilinden TR diline geçiyor |
| WebXR emulation | Immersive session entry verified / Sürükleyici oturum açılışı doğrulandı |
| Direct Atlas history inspection | Connection returned `ECONNREFUSED`; historical retention is unknown / Bağlantı `ECONNREFUSED` döndürdü, geçmiş saklama durumu belirsiz |

Baseline and candidate were served locally in headless Chromium with SwiftShader, a cold browser context, and `?lod=vr&vrstats=0`. The table shows the latest sampled frame at the same Walk camera pose for each view. Renderer draw calls and triangles include shadow passes. Scene animation and browser scheduling vary between runs. Readiness includes loading resources and drawing the first sampled ready frame. Resource transfer sums the browser's `transferSize` entries. The browser harness accepts `baseline`, `mobile` and `xr` arguments. Serve the production build at `127.0.0.1:4174` or set `PLATFORM_ORIGIN`. Run `node scripts/platform-browser-check.cjs` with Playwright installed in `client/`, or set `PLATFORM_PLAYWRIGHT` to the module path. `PLATFORM_BROWSER` can point to an existing Chromium executable. [Browser verification script](../scripts/platform-browser-check.cjs)

| Metric / Ölçüm | Baseline desktop 960 × 600 | Candidate desktop 960 × 600 | Candidate phone 390 × 844 |
| --- | ---: | ---: | ---: |
| Eye height / Göz hizası | 1.75 m | 1.75 m | 1.75 m |
| Draw calls / Çizim çağrısı | 1,765 | 1,669 | 1,401 |
| Triangles per sampled frame / Ölçülen karede üçgen | 2,928,218 | 2,664,190 | 2,843,749 |
| Renderer geometry count / Geometri sayısı | 660 | 665 | 538 |
| Renderer texture count / Doku sayısı | 163 | 161 | 151 |
| Transferred bytes / Aktarılan bayt | 21,309,890 | 21,329,759 | 21,329,759 |
| Local scene readiness / Yerel sahne açılışı | 17.44 s | 20.31 s | 13.78 s |

An earlier candidate run measured 27.48 s on desktop and 23.93 s on the phone viewport. Both desktop samples took longer than the baseline sample. These measurements reflect local software rendering. Frame rate, p95 frame time, GPU memory and thermal behavior require a repeatable hardware run. The browser checks used injected SSE samples. The physical arms, production telemetry and physical headset remain unverified. / Önceki aday ölçümünde masaüstü 27,48 sn, telefon görünümü 23,93 sn sürdü. İki masaüstü örneği de başlangıç sürümünden daha yavaştı. Kare hızı, p95 kare süresi, GPU belleği ve ısıl davranış donanımda tekrarlı ölçüm gerektirir. Tarayıcı testleri sentetik SSE örnekleriyle yapıldı. Fiziksel robotlar, üretim telemetrisi ve fiziksel gözlük doğrulaması açık.

Screenshots stay in the local evidence folder. The asset detail images contain injected test telemetry. / Ekran görüntüleri yerel doğrulama klasöründe durur. Varlık ayrıntısı görüntüleri sentetik test telemetrisi içerir. [Baseline](../artifacts/platform-first-phase/baseline.png) · [Desktop](../artifacts/platform-first-phase/desktop.png) · [Desktop assets](../artifacts/platform-first-phase/desktop-assets.png) · [Mobile](../artifacts/platform-first-phase/mobile.png) · [Mobile explorer](../artifacts/platform-first-phase/mobile-explorer.png) · [Mobile asset detail](../artifacts/platform-first-phase/mobile-assets.png)

### Security, licences and rollback

The Atlas connection stays on the server. Existing origin, connection, HTTP and presence limits continue to apply. The assistant resolves camera actions against local known asset IDs. Simulated controls and poses remain in the browser. Terms for converted industrial CAD and purchased art remain in the [repository licence notes](../README.md#licensing-for-purchased-3d-assets-stl--glb). The browser receives its scene meshes. Anyone with access to the delivered assets can retain the bytes, so distribution and demonstration access matter for confidentiality.

This release candidate is local. The parser and user interface can be reverted together to `0756685` in a separate working copy. There are no schema migrations, new services or data writes to roll back. Before a release, verify that the source clock is synchronized and production documents use a supported timestamp and seven finite axis values for each populated arm. A bad timestamp or pose is now surfaced as unavailable or stale.

## Türkçe

İlk teslim, mevcut sistem incelemesini, izleme temelini ve asistanın ilk bağlamsal özelliklerini kapsar. Karşılaştırma noktası `0756685` (`v3.3.3`). Fabrika göz hizasında ve Yürüme açık başlar. Robot izleme panelindeki **Varlıklar** sekmesi altı hücredeki kayıtlı robot ve ekipmanları arar, türüne göre filtreler ve kamerayı seçilen öğeye odaklar. Sahne ve liste aynı seçimi kullanır. Teknik referans, bağlanan varlıklarda ayrıntı kartında bulunur.

İzleme istasyonundaki UR10e ile Kawasaki eklem örneklerini Atlas ve SSE üzerinden alır. Canlı durum için akışın açık ve kaynak zamanının 10 saniyeden yeni olması gerekir. Her robotun durumu ayrı değerlendirilir. Eklem açıları derece, ray konumu metre, örnek zamanı UTC olarak gösterilir. Akış kesildiğinde son geçerli poz korunur. Elle simülasyonun önizlemesi fiziksel veri deposundan ayrıdır. Kullanıcı önizlemeden çıktığında fiziksel veri yeniden görüntülenir. Diğer robotlar yerel simülasyonlarıyla çalışır.

Asistan seçili varlıkla ilgili veri kaynağını ve örnek yaşını açıklayabilir, kayıtlı kamera açısını ve Faz 2 görselleştirme araçlarını (harita, mühendislik görünümü, üstten görünüm, izolasyon, fabrika görünümünü geri yükleme) açabilir. Canlı izleme grafiği robot başına son 48 örneğe kadar veri tutar. Kademeli açılış, etkileşimli harita, izolasyon, X-Ray, tel kafes, kesit düzlemi, ölçüm, koordinat eksenleri, ortografik kameralar, kalite profilleri ve performans tanılaması [Faz 2 raporunda](platform-phase-2.md) belgelenmiştir. Yerel tekrar oynatma, Atlas arşiv incelemesi, GPU ve WebXR emülatör sonuçları [Faz 3 raporunda](platform-phase-3.md) yer alır.

Üretim dağıtımı ve veritabanı değişikliği yapılmadı. Geri dönüş için istemci ve API birlikte `0756685` sürümüne alınabilir. Test sonuçları aşağıdaki doğrulama bölümünde yer alır.
