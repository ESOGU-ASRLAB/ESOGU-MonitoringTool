# MATISSE Faz 4 · Gelişmiş Grafik, Endüstriyel Gerçekçilik, GPU Optimizasyonu ve WebXR

## 1. Kapsam ve Temel Sürüm Koruması

Karşılaştırma temeli temiz `platform/historical-analytics` dalındaki `dd60883` commit’idir. Faz 4 geliştirme dalı `platform/advanced-graphics-xr` bu noktadan açılmıştır. Uygulama öncesinde 109 otomatik test ve üretim derlemesi doğrulanmış; Faz 4 sonunda mevcut tüm testler korunarak toplam **120 otomatik test** (`87` istemci Jest + `4` API + `13` rehber + `4` hareket + `12` kablo zinciri), yerleşim denetimi, palet denetimi ve `CI=true` üretim derlemesi sıfır hatayla geçmiştir.

Faz 4 mevcut MATISSE fabrika tuvalini korur ve yeni bir analitik alt sistemi eklemeden şu dokuz alana odaklanır: render performansı, endüstriyel PBR materyal gerçekçiliği, aydınlatma kalitesi, varlık optimizasyonu, animasyon tutarlılığı, uzamsal ses, WebXR kullanılabilirliği, profesyonel sunum modu ve araştırma tekrarlanabilirliği. [Faz 1–3 platform raporu](platform-engineering.md) · [Faz 2 raporu](platform-phase-2.md) · [Faz 3 raporu](platform-phase-3.md)

## 2. Grafik Mimarisi Denetimi

```mermaid
flowchart LR
  Assets[Yerel GLB Draco STL WebP HDR] --> Load[React Suspense ve Three yükleyicileri]
  Load --> Monitor[İlk etkileşim · Kabuk + Zemin + İzleme hücresi]
  Monitor --> Factory[Arka plan hücreler, Otokar ve salon dekoru]
  Factory --> Effects[Ertelenmiş yerel yansıma probu ve isteğe bağlı son işlem]
  Palette[scenePalette PBR + 5 simüle ışık koşulu] --> Factory
  Profile[5 kalite profili + isteğe bağlı uyarlanabilir DPR] --> Effects
  Factory --> Canvas[Tek R3F WebGL tuvali]
  Effects --> Canvas
  Guide[Mevcut kamera ve Rehberli Tur] --> Canvas
  Canvas --> Capture[İzin onaylı yerel PNG yakalama]
  Canvas --> XR[WebXR ayrı render ve ses profili]
```

### Bileşen Envanteri

| Bileşen | Mevcut yapı ve Faz 4 mühendislik kararı |
| --- | --- |
| `DigitalTwin.js`, `Scene.js` | İlk etkileşim eşiği depo kabuğu, HDR ortam, beton zemin ve canlı izleme istasyonu (`cell-monitoring`) ile açılır. Diğer hücreler, Otokar ve salon dekoru ayrı `Suspense` sınırlarıyla yüklenir. Yansıma yakalama ve `PostEffects`, `matisse:full-factory` tamamlanana kadar ertelenerek kademeli açılıştaki ara kare çekişmesi azaltılır. |
| `Factory.js`, `warehouseDressing.js`, `ContactShadow.js` | Draco depo kabuğu, raflar, paletler ve üst pencereler korunur. Tekrarlanan depo temas gölgeleri tek `THREE.InstancedMesh` (`warehouse-contact-shadows`) altında toplanır. |
| `ServerCabinets.js`, `FactoryMarkings.js` | Yedi kabindeki tekrarlanan raf üniteleri (`cabinet-server-units`) ve ön paneller (`cabinet-server-bezels`) kabin başına iki instanced batch hâline getirilmiştir. LED güncellemeleri ~16 Hz ile sınırlı olup 11 m / 15 m yakın-uzak histerezisi (`decorativeDetail`) kullanır. |
| `Realism.js`, `hallFloorFinish.js`, `hallLightmap.js` | HDR ortam (`machine_shop_02_1k.hdr`), metre ölçekli beton albedo/pürüzlülük/normal haritası, derz ve aşınma ayrıntısı, pişmiş ışık haritası ve ölçüm koordinatları korunur. `Performance` ve `VR optimized` profilleri kompakt 512² yüzey ve 1024² ışık haritası türevlerini yükler. |
| `hallReflectionProbe.js`, `HallDaylight.js`, `FactoryFixtureBanks.js` | Yerel küp yansıma yakalaması (6 yüz + PMREM) tam fabrika hazır olana kadar ertelenir; `Balanced` profilde 128 (`384×512` PMREM), `High`/`Ultra` profillerde 256 (`768×1024` PMREM), `Performance`/`VR` profillerde kapalıdır. Beş simüle aydınlatma profili mevcut ışık düzeneğini çoğaltmadan parametreler. |
| `Realism.js / PostEffects` | N8AO, Bloom, HDR pozlama, AgX ton eşleme, kontrast, vignette ve MSAA bütçesi aşıldığında SMAA. `Performance` ve `VR` profillerinde doğrudan renderer AgX kullanılır. |
| `FactoryRenderLifecycle.js`, `factoryGraphics.js` | `AdaptiveResolution` (sürekli yavaş/hızlı pencere ve histerezis ile %100 / %85 / %70 DPR, 0,65 alt sınır, arka plan sekme koruması), `FactoryExposure`, `CaptureFrame` (kalıcı `preserveDrawingBuffer` olmadan tek kare PNG yakalama) ve `CameraRestore` (sunum çıkışı sonrası kamera yarış durumunu önleyen etki). |
| `PresentationPanel.js`, `PresentationPanel.css`, `DigitalGuide.js` | Sunum paneli `.view-controls` dışına, doğrudan `.twin-viewport` içine (`afterControls`) yerleştirildi; böylece Sunum Modu alt araç çubuğunu gizlediğinde panel görünür ve kırpılmadan kalır, diğer panellerle karşılıklı dışlama sağlanır. |
| `SpatialScene.js`, `engineeringEffects.js` | Katman maskeleri, geçici malzeme kopyaları, X-Ray, tel kafes, izolasyon ve kesit düzlemi standart ve instanced ağlarda doğrulanmış; mevcut `GarageDoors` kesit düzlemi korunmuştur. |
| `AmbientSound.js`, `VRSoundscape.js`, `vrAudio.js`, `VRWalk.js`, `VRStatsHud.js` | Masaüstü ve XR için ayrı ana/ortam/ekipman ses kazançları, XR’a girişte masaüstü ortamının duraklatılması, XR çıkışında tüm Web Audio düğüm/zamanlayıcı/dinleyici temizliği, yavaş VR yürüyüşü (`1,4 m/s`) ve isteğe bağlı XR performans HUD’u (`xr-performance-hud`). |

### Sahne Render Envanteri (Donanımlı WebGL, `960×600`, `lod=vr`)

| Envanter Ölçütü | Faz 3 `Balanced` | Faz 4 `Balanced` | Faz 4 `Performance` | Faz 4 `High` |
| --- | ---: | ---: | ---: | ---: |
| Toplam Mesh sayısı | 1.318 | **1.202** (-8,8%) | **1.199** (-9,0%) | 1.202 |
| `InstancedMesh` sayısı | 16 | **31** (+15) | **31** (+15) | 31 |
| Benzersiz geometri | 809 | **693** (-14,3%) | **690** (-14,7%) | 693 |
| Paylaşılan (tekrarlı) geometri | 89 | 89 | 89 | 89 |
| Malzeme sayısı | 832 | **716** (-13,9%) | **713** (-14,3%) | 717 |
| Sahne doku referansı | 70 | 70 | 69 | 70 |
| Gölge atan mesh | 633 | 633 | 633 | 633 |
| Şeffaf mesh | 203 | **199** (-4) | **196** (-7) | 199 |
| Geometri dizi baytı | 38,91 MB | 38,86 MB | 38,81 MB | 38,86 MB |
| Tahmini RGBA8 doku belleği | 226,03 MB | **223,67 MB** (-1,0%) | **185,13 MB** (-18,1%) | 226,03 MB |

Ham envanter dosyaları: [Faz 3 Balanced](../artifacts/platform-phase-4/phase3-hardware-inventory.json) · [Faz 4 Balanced](../artifacts/platform-phase-4/phase4-hardware-inventory.json) · [Faz 4 Performance](../artifacts/platform-phase-4/phase4-hw-performance-inventory.json) · [Faz 4 High](../artifacts/platform-phase-4/phase4-hw-high-inventory.json)

## 3. Çevrimdışı CAD Denetim Sonuçları

Faz 3’ten açık kalan çevrimdışı CAD denetimleri gizli kaynak STEP dosyalarını değiştirmeden ve dışarı aktarmadan, yerel görüntüleme GLB ağları üzerinde tamamlandı.

### 3.1 Görüntüleme Ağları Envanteri (`audit_visualization_meshes.mjs`)

Kaynak dosya: [cad-visualization-inventory.json](../artifacts/platform-phase-4/cad-visualization-inventory.json)

| LOD Katmanı | GLB Sayısı | Toplam Boyut | Üçgen Sayısı | Köşe Sayısı | Tekrarlı Konum | Dejenere Üçgen | Draco | Bozuk / Hatalı |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `hi` | 26 | 24,22 MB | 8.237.781 | 4.145.306 | 730.060 | 955.926 | 25 | 0 |
| `lo` | 26 | 7,06 MB | 1.468.297 | 776.696 | 116.761 | 25.872 | 25 | 0 |
| `vr` | 24 | 0,83 MB | 322.819 | 206.381 | 66.616 | 2.760 | 24 | 0 |
| **Toplam** | **76** | **32,11 MB** | **10.028.897** | **5.128.383** | **913.437** | **984.558** | **74** | **0** |

- Tüm 76 dosya geçerlidir (`invalid: 0`), birim tutarlıdır (model metresi), kimlik dışı düğüm dönüşümü yoktur (`nonIdentityNodeTransforms: 0`), tam kopya geometri grubu yoktur (`exactRepeatedGeometryGroups: 0`) ve gömülü malzeme yoktur (materyaller çalışma zamanında `otokarCadPalette.js` üzerinden atanır).
- Normal vektörü GLB’lere gömülmemiştir (`withNormals: 0`; Three.js yüzey normallerini parça gölgelendiricisinde / düz gölgelendirmede türetir). Kaynak mühendislik geometrisine geri dönüşsüz değişiklik yapılmamıştır.

### 3.2 Muayene Programı Gövde Açıklığı Denetimi (`verify_inspection_program.mjs`)

Kaynak dosya: [cad-inspection-program.txt](../artifacts/platform-phase-4/cad-inspection-program.txt)

- **Sonuç:** **GEÇTİ** (`OK: rail is still on every leg that moves the arm, and every sample clears the body.`).
- **Kapsam:** `robot1` (alt gövde) için **55 bacak** (en düşük örneklenmiş açıklık **171 mm**, `a1 = 12500 mm` sütun hareketinde) ve `robot2` (tavan) için **39 bacak** (en düşük örneklenmiş açıklık **201 mm**, `a1 = 9125 mm` tavan taramasında).
- Köşe örnekleme (`SAMPLES_PER_PART = 1500`) sanal model tanılama metriğidir; fiziksel makine çarpışma garantisi yerine geçmez.

### 3.3 Hücre İçi Çiftler Arası Çarpışma Denetimi (`verify_cell_collisions.mjs --threshold-only`)

Kaynak dosya: [cad-cell-collisions-threshold.txt](../artifacts/platform-phase-4/cad-cell-collisions-threshold.txt)

- **Kapsam:** `MeshBVH` ile 20 mm eşiğinde 11 ray istasyonunda (`a1 = 0..15247 mm`) 110 kendi-çift kontrolü ve 5 istasyonda (`a1 = 1500..12500 mm`) iki kolun aynı istasyonda eşzamanlı tam uzatıldığı 80 çapraz-kol kontrolü (toplam **190 çift/poz**).
- **Çapraz-kol sonuçları (80/80):** İki robot aynı istasyonda eşzamanlı tam uzatıldığında dahi **80/80 çift `>= 20 mm`** geçti.
- **Zincir dışı kendi-çiftler (88/88):** `axis2 vs axis1_chain`, `axis3_outer/axis4/camera vs axis1` kontrollerinin tamamı (`>= 20 mm`) geçti.
- **Raporlanan 16 sanal model teması:** `a1 = 0, 200, 500, 1000, 2000, 4000, 6000, 8000 mm` istasyonlarında `robot1` ve `robot2` için yalnızca `axis1_carriage vs axis1_chain` çiftinde `0 mm <<< TOUCHING` raporlandı (`a1 = 10000, 12000, 15247 mm` için `>= 20 mm`).
  - **Teknik neden (sanal model sınırı):** `assembly_scene.mjs` çevrimdışı Node ortamında WebGL gölgelendiricisi çalıştırmadan `axis1_chain` ağını statik dışa aktarılmış düz hâliyle (`X: -11,49 m .. -2,96 m`, ~8,53 m) yükler. Gerçek 3B çalışma zamanında (`OtokarGantryRobot.js` + `otokarCableChain.js`), kablo zinciri GPU vertex shader (`foldGantryChain`) ile U-dönüşü yaparak araba ile katlanır (`scripts/otokar/cable_chain.test.mjs` içindeki 12 birim testi bu katlanma matematiğini doğrular). Dolayısıyla bu 16 bulgu çevrimdışı statik-ağ denetiminin bilinen bir modelleme sınırıdır; yine de fiziksel makine ve kablo zinciri doğrulaması sahada ayrıca yapılmalıdır.

## 4. Tekrarlanabilir Performans Kıyaslamaları

Tüm ölçümler aynı koşullar altında (`960×600`, `lod=vr`, `vrstats=0`, service worker kapalı, yerel inert SSE fikstürü, paralel yük yok) alınmış ve **donanımlı WebGL GPU** ile **yazılımsal SwiftShader** sonuçları kesin olarak ayrılmıştır.

- **Test ortamı:** `Windows_NT 10.0.26300`, Chromium `158.0.8127.37`
- **Donanımlı WebGL GPU:** `ANGLE (Intel, Intel(R) Arc(TM) 140V GPU (16GB) (0x000064A0) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- **Yazılımsal WebGL:** `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`
- **Özet veri dosyası:** [benchmark-summary.json](../artifacts/platform-phase-4/benchmark-summary.json)

### 4.1 Donanımlı GPU Kıyaslaması — Faz 3 vs Faz 4 (`Balanced`, N = 5 Ardışık Soğuk + Sıcak Koşu)

| Ölçüt (Medyan [Min – Maks]) | Faz 3 `Balanced` (Soğuk, N=5) | Faz 4 `Balanced` (Soğuk, N=5) | Faz 3 `Balanced` (Sıcak, N=5) | Faz 4 `Balanced` (Sıcak, N=5) |
| --- | --- | --- | --- | --- |
| Uygulama kabuğu (`shellMs`) | 141,9 ms [58,5 – 223,5] | **73,7 ms** [62,4 – 254,5] | 26,1 ms [19,2 – 55,9] | **24,1 ms** [19,1 – 85,8] |
| İlk GPU çizimi (`firstGpuDrawMs`) | 569,4 ms [341,2 – 784,3] | 598,6 ms [391,7 – 849,2] | 264,7 ms [229,6 – 525,9] | **228,2 ms** [196,0 – 457,5] |
| İlk etkileşimli izleme (`renderedFactoryMs`) | 1.490,4 ms [1.273,5 – 6.026,8] | **1.501,1 ms** [1.387,5 – **2.588,6**] | 1.264,8 ms [1.076,3 – 2.233,9] | **1.130,1 ms** [992,9 – 2.187,8] |
| Tam fabrika yüklemesi (`fullMs`) | 3.129,6 ms [2.652,9 – 35.174,2] | 3.856,4 ms [2.793,0 – **31.431,9**] | 2.562,3 ms [2.499,5 – 7.305,5] | **2.483,5 ms** [1.998,6 – **4.947,7**] |
| İlk aktarım boyutu | 14,98 MB | 15,00 MB (+13 KB) | 0 B (önbellek) | 0 B (önbellek) |
| Tam aktarım boyutu | 21,41 MB | 21,42 MB (+13 KB) | 0 B (önbellek) | 0 B (önbellek) |
| Ortalama FPS (60 kare kararlı durum) | 25,35 [15,25 – 43,37] | **28,34** [14,94 – 33,03] | — | — |
| Medyan FPS | 29,76 [17,18 – 40,16] | **30,03** [17,21 – 30,12] | — | — |
| Kare süresi p50 | 33,6 ms [24,9 – 58,2] | **33,3 ms** [33,2 – 58,1] | — | — |
| Kare süresi p95 | 59,5 ms [25,1 – 199,6] | **52,1 ms** [33,5 – 283,5] | — | — |
| Kare süresi p99 | 224,9 ms [100,0 – 277,4] | **151,2 ms** [133,1 – 316,5] | — | — |
| Tam kare çizim çağrısı (`calls`) | 1.669 [1.669 – 1.677] | **1.569** [1.568 – 1.630] (**-100 / -6,0%**) | — | — |
| Çizilen üçgen (`triangles`) | 2.664.190 | **2.662.830** | — | — |
| GPU geometri / doku | 665 / 162 | **563** (-15,3%) / 162 | — | — |

> **Not:** Başsız Chromium D3D11 sunum zamanlaması bu dizüstü bilgisayarda kararlı `rAF` hızını ~30 Hz (33,3 ms p50) civarında sınırlamaktadır; bu nedenle 60 FPS hedefi harici masaüstü/ayrık GPU üzerinde ayrıca doğrulanmalıdır. İlk soğuk koşuda sürücü gölgelendirici önbelleği ısınması nedeniyle üst sınır (~31–35 sn) yükselmekte, sonraki koşularda ~2,8–3,9 sn aralığına inmektedir. Faz 4’te yansıma probu ve `PostEffects`’in tam fabrika sonrasına ertelenmesi ilk soğuk etkileşim tepe değerini 6,03 sn’den 2,59 sn’ye düşürmüş, sıcak başlangıçta ilk etkileşim (%-10,7) ve tam fabrika (%-3,1) hızlanmış, p95 (%-12,4) ve p99 (%-32,8) kuyruk gecikmeleri iyileşmiştir.

### 4.2 Kalite Profili Kıyaslaması — Faz 4 Donanımlı GPU (N = 5 Soğuk Koşu)

| Ölçüt (Medyan [Min – Maks]) | `Performance` (N=5) | `Balanced` (N=5) | `High` (N=5) |
| --- | --- | --- | --- |
| En yüksek DPR / Gölge / Prob / Son işlem | 1,0 / 1024 / Kapalı / Doğrudan AgX | 1,5 / 2048 / 128 / Orta N8AO+Bloom | 1,75 / 2048 / 256 / Yüksek N8AO+Bloom |
| Doku katmanı | **Kompakt (512² + 1024²)** | Tam (1024² + 2048²) | Tam (1024² + 2048²) |
| İlk etkileşim (`renderedFactoryMs`) | **1.201,4 ms** [1.148,4 – 6.303,1] | 1.501,1 ms [1.387,5 – 2.588,6] | 1.576,7 ms [1.253,2 – 7.174,3] |
| Tam fabrika (`fullMs`) | **3.380,4 ms** [2.547,4 – 33.762,8] | 3.856,4 ms [2.793,0 – 31.431,9] | 3.742,4 ms [2.534,9 – 32.171,2] |
| İlk / Tam aktarım boyutu | **14,27 MB / 20,69 MB (-728,3 KB)** | 15,00 MB / 21,42 MB | 15,00 MB / 21,42 MB |
| Tam kare çizim çağrısı (`calls`) | **1.545** [1.540 – 1.547] (**-124 vs Faz 3**) | **1.569** [1.568 – 1.630] | **1.567** [1.529 – 1.571] |
| Çizilen üçgen (`triangles`) | 2.661.505 | 2.662.830 | 2.662.817 |
| GPU geometri / doku | **553 / 139 (-23 doku)** | 563 / 162 | 563 / 160 |
| Tahmini RGBA8 doku VRAM | **185,13 MB (-40,9 MB)** | 223,67 MB | 226,03 MB |
| Kare süresi p50 / p95 / p99 | 33,6 / 99,9 / 191,5 ms | **33,3 / 52,1 / 151,2 ms** | 33,6 / **50,0** / 158,2 ms |

(`Ultra` profili 2,0 DPR + 4096 gölge + Yüksek N8AO + 256 prob; `VR optimized` profili 1,0 DPR + 1024 gölge + doğrudan AgX + kompakt dokular kullanır.)

### 4.3 Ayrı Yazılımsal WebGL (SwiftShader) Kıyaslaması (`Balanced`, N = 3 Ardışık Soğuk Koşu)

Faz 2 referans yazılımsal medyanları: Özgün kademesiz temel `17,46 sn` (ilk etkileşim = tam fabrika), Faz 2 ilk etkileşim `3,98 sn`, Faz 2 tam fabrika `52,92 sn`.

| Ölçüt (Medyan [Min – Maks]) | Faz 3 `Balanced` SwiftShader (N=3) | Faz 4 `Balanced` SwiftShader (N=3) | Fark |
| --- | --- | --- | --- |
| Uygulama kabuğu (`shellMs`) | 83,0 ms [75,7 – 102,2] | 87,7 ms [84,7 – 108,9] | +4,7 ms |
| İlk GPU çizimi (`firstGpuDrawMs`) | 484,3 ms [480,0 – 836,0] | **471,7 ms** [466,0 – 550,7] | -12,6 ms |
| İlk etkileşim (`renderedFactoryMs`) | 3.264,6 ms [2.879,9 – 3.338,3] | 3.376,0 ms [3.297,3 – 3.625,7] | +0,11 sn |
| **Tam fabrika yüklemesi (`fullMs`)** | 51.125,9 ms [50.463,6 – 51.414,5] | **45.853,1 ms** [45.808,4 – 45.957,8] | **-5,27 sn (-10,3%)** |
| GPU geometri sayısı | 681 | **591** | **-90 (-13,2%)** |
| Kare hızı / p50 (CPU rasterizasyon) | 0,12 FPS / 8.475 ms | 0,11 FPS / 8.934 ms | Ertelenmiş prob yakalama penceresi |

> **Kademeli yükleme analizi ve ödünleşim:** SwiftShader altında yerel yansıma küpü ve `PostEffects`’in `matisse:full-factory` sonrasına ertelenmesi arka plan yükleme sırasındaki render çekişmesini kaldırarak tam fabrika yükleme süresini **51,13 sn’den 45,85 sn’ye (-5,27 sn / -%10,3)** indirdi; ilk etkileşimli izleme eşiği (~3,38 sn) özgün temel sürümün (`17,46 sn`) oldukça altında kaldı. Ertelenmiş 6 yüzlü yansıma küpü yakalaması tam fabrika sonrasındaki ilk 3 kareye kaydığı için SwiftShader’ın 3 karelik anlık örneklemesinde çağrı sayısı geçici olarak `1.684` görünür; kararlı durumdaki 60 karelik donanım ölçümü gerçek **-100 çizim çağrısı (`1.669 → 1.569`)** kazancını doğrular.

## 5. Malzeme, Aydınlatma, Doku, Animasyon, Ses, Sunum ve XR Özeti

- **Endüstriyel PBR Malzeme Sistemi (`scenePalette.js`):** Beton (`metalness: 0`), boya ve toz boya (`<= 0,05`), kabin (`#1f2225`, metalness `0,05`, doygunluk `0,16`) ve raf ünitesi (`#2d3135`, metalness `0,04`, doygunluk `0,15`), çıplak metaller (`>= 0,70`), polimer/kauçuk/cam (`0`) olarak tanımlıdır. `npm --prefix client run inspection:check-palette` tüm kurallardan geçti (`All palette rules hold.`).
- **Kompakt Doku Katmanları (`scripts/build-floor-texture-tiers.py`):** `hall-concrete-surface-512.webp` (255 KB) ve `hall-lightmap-1024.webp` (955 KB) yerel türevleri `1.938.654 B → 1.210.386 B` (**-728 KB**) aktarım tasarrufu ve **-40,9 MB** RGBA8 VRAM azalması sağlar (`Performance` ve `VR` profillerinde). Mevcut yüksek çözünürlüklü dokular ve Draco ağları korunmuştur; Meshopt/KTX2 ek çözücü maliyeti eklenmemiştir.
- **Beş Simüle Aydınlatma Koşulu (`factoryGraphics.js`):** `Standard industrial`, `Daylight`, `Overcast daylight`, `Evening shift`, `Presentation lighting`. Bunlar gerçek fabrika ortam sensörü okuması değil, mevcut ışık sistemini parametreleyen simüle görsel ön ayarlardır.
- **Sunum Modu ve İzin Onaylı Yerel PNG (`PresentationPanel.js`, `FactoryRenderLifecycle.js`):** Yardımcı panelleri gizler, tam ekran desteği, mevcut kamera açıları, Rehberli Tur başlatma/duraklatma, isteğe bağlı senaryo açıklaması, canlı vs simülasyon etiketi sunar. Çıkışta `CameraRestore` etkisiyle önceki kamera pozu ve tüm panel durumları yarış durumu olmadan geri yüklenir. Yerel PNG yakalama yalnızca kullanıcı izin onay kutusunu işaretlediğinde etkinleşir, sürekli `preserveDrawingBuffer` kullanmaz ve dışa aktarma yüklemesi yapmaz.
- **Ses ve WebXR (`AmbientSound.js`, `VRSoundscape.js`, `vrAudio.js`, `VRWalk.js`, `VRStatsHud.js`):** Ana, ortam ve ekipman kazançları ayrı yönetilir; XR’a girerken masaüstü ortamı duraklatılır ve çıkışta tüm Web Audio düğüm/zamanlayıcı/dinleyici kaynakları temizlenir. Tüm sesler kayıtlı örneklerle simüle edilen fabrika ortam sesidir (canlı mikrofon akışı değildir).

## 6. Otomatik Test, Tarayıcı ve WebXR Emülatör Doğrulaması

Tam çıktı günlüğü: [test-results.txt](../artifacts/platform-phase-4/test-results.txt)

| Kontrol | Sonuç |
| --- | --- |
| `npm --prefix client test -- --watchAll=false --runInBand` | **15 paket, 87 test geçti** (+11 yeni Faz 4 testi: `PresentationPanel.test.js`, `engineeringEffects.test.js`, genişletilmiş `factoryGraphics.test.js`, `AmbientSound.test.js`, `SpatialWorkspace.test.js`) |
| `npm --prefix api test` | **4 test geçti** |
| `node --test scripts/guide.test.mjs` | **13 test geçti** |
| `npm --prefix client run inspection:test-motion` | **4 test geçti** |
| `node --test scripts/otokar/cable_chain.test.mjs` | **12 test geçti** |
| **Toplam otomatik test** | **120 / 120 geçti** |
| `npm --prefix client run inspection:check-layout` | **Geçti** |
| `npm --prefix client run inspection:check-palette` | **Geçti** (`All palette rules hold.`) |
| `CI=true npm --prefix client run build` | **Geçti** (`Compiled successfully.`) |
| Masaüstü tarayıcı (`spatial phase4` + `desktop-graphics`) | **Geçti** (0 konsol hatası; Walk, minimap, ölçüm, izolasyon, X-Ray, tel kafes, eksenler, kesit+geri yükleme, tanılama, kalite profilleri, asistan EN/TR, `/docs/` EN/TR, Rehberli Tur, tekrar oynatma/analitik/TCP, 5 ışık koşulu, Sunum Modu, izin onaylı PNG indirme, kamera geri yükleme, instancing `cabinets: 7`, `warehouse: true`) |
| Mobil tarayıcı (`390×844`, `mobile spatial phase4`) | **Geçti** (0 konsol hatası, yatay taşma yok, dokunmatik sürükleme, EN/TR, tekrar oynatma, akşam ışığı, Sunum Modu, sunum çıkışı kamera geri yükleme) |
| WebXR emülatörü (`?vremu=1`, Meta Quest 3 IWER, `xr spatial phase4`) | **Geçti** (`presenting: true`, ortografik/X-Ray/kesit temizliği, postprocessing kapalı, 1024 gölge, `VRGuide` + `TrainingStations` + `VRSoundscape` + `xr-performance-hud` aktif, çıkışta perspektif kamera + postprocessing + tekrar oynatma zamanı korunur, 0 hata). [webxr.json](../artifacts/platform-phase-4/webxr.json) |

### Görsel Kanıt Dizini (`artifacts/platform-phase-4/`)

- **Önce / Sonra (Aynı Kamera ve Sahne Durumu, `960×600` & `390×844`):** [before-desktop.png](../artifacts/platform-phase-4/before-desktop.png) · [desktop.png](../artifacts/platform-phase-4/desktop.png) · [before-mobile.png](../artifacts/platform-phase-4/before-mobile.png) · [mobile.png](../artifacts/platform-phase-4/mobile.png)
- **Simüle Aydınlatma Koşulları (Aynı Geniş Salon Pozu):** [lighting-daylight.png](../artifacts/platform-phase-4/lighting-daylight.png) · [lighting-overcast.png](../artifacts/platform-phase-4/lighting-overcast.png) · [lighting-evening.png](../artifacts/platform-phase-4/lighting-evening.png) · [lighting-presentation.png](../artifacts/platform-phase-4/lighting-presentation.png) · [mobile-lighting-evening.png](../artifacts/platform-phase-4/mobile-lighting-evening.png)
- **Sunum Modu:** [presentation.png](../artifacts/platform-phase-4/presentation.png) · [mobile-presentation.png](../artifacts/platform-phase-4/mobile-presentation.png)
- **Kalite, Tanılama ve Faz 1–3 Uyumluluk Regresyonları:** [diagnostics.png](../artifacts/platform-phase-4/diagnostics.png) · [quality-balanced.png](../artifacts/platform-phase-4/quality-balanced.png) · [quality-performance.png](../artifacts/platform-phase-4/quality-performance.png) · [desktop-assets.png](../artifacts/platform-phase-4/desktop-assets.png) · [minimap.png](../artifacts/platform-phase-4/minimap.png) · [measurement.png](../artifacts/platform-phase-4/measurement.png) · [isolation.png](../artifacts/platform-phase-4/isolation.png) · [xray.png](../artifacts/platform-phase-4/xray.png) · [section.png](../artifacts/platform-phase-4/section.png) · [replay-timeline.png](../artifacts/platform-phase-4/replay-timeline.png) · [joint-analytics.png](../artifacts/platform-phase-4/joint-analytics.png) · [event-timeline.png](../artifacts/platform-phase-4/event-timeline.png) · [data-quality-dashboard.png](../artifacts/platform-phase-4/data-quality-dashboard.png) · [mobile-explorer.png](../artifacts/platform-phase-4/mobile-explorer.png) · [mobile-assets.png](../artifacts/platform-phase-4/mobile-assets.png) · [mobile-map.png](../artifacts/platform-phase-4/mobile-map.png) · [mobile-measurement.png](../artifacts/platform-phase-4/mobile-measurement.png) · [mobile-replay.png](../artifacts/platform-phase-4/mobile-replay.png) · [mobile-analytics.png](../artifacts/platform-phase-4/mobile-analytics.png)
- **İzlenebilirlik Matrisi:** [traceability-matrix.md](../artifacts/platform-phase-4/traceability-matrix.md)

## 7. Lisans İncelemesi, Referans Platformlar ve Araştırma Sınırları

- **Lisanslar:** Gizli kaynak CAD (`raw-cad/`, git-ignored) ve türetilmiş Otokar görüntüleme ağları MATISSE gizlilik şartlarına tabidir. Kompakt WebP türevleri CC0 beton yüzeyinden ve yerel pişmiş ışık haritasından üretildi. Depo kabuğu (Fab Standard License), Poly Pizza prop atıfları, Poly Haven HDR ve Freesound/ses kayıt atıfları korunmuştur. [Lisans notları](../README.md#licensing-for-purchased-3d-assets-stl--glb) · [Görsel varlık kaynakları](../client/public/assets/realism/README.md) · [Ses atıfları](../client/public/assets/audio/CREDITS.md)
- **Referans Platformlar:** NVIDIA Omniverse FactoryExplorer, BMW Virtual Factory, Siemens Digital Twin Composer, Applied Genesi, Unreal/Unity endüstriyel görselleştirme, Autodesk VRED, realvirtual.io ve 3dverse Manufacturing yalnızca işlevsel/görsel referans olarak incelendi; tescilli kaynak/varlık kopyalanmadı ve kanıtsız eşdeğerlik iddiası yapılmadı.
- **Korunan Açık Sınırlar:**
  1. MongoDB Atlas yetkili hesap için yalnızca tek bir `latest` belgesi sunmaktadır ve Faz 3’teki dört ardışık okumada kaynak zaman damgası değişmemiştir; **üretim geçmişi entegrasyonu engelli** kalmaya devam etmektedir.
  2. Fiziksel robot telemetri zaman damgaları ve hareket doğrulaması sahada tamamlanmamıştır.
  3. Fiziksel TCP kalibrasyonu doğrulanmamıştır.
  4. Fiziksel Meta Quest / VR gözlük donanım performansı ve çok kullanıcılı gerçek XR oturumu doğrulanmamıştır (mevcut XR kanıtı IWER emülatörüdür).
  5. Donanımlı GPU ölçümleri tek bir yerel `Intel Arc 140V` dizüstü bilgisayarında alınmıştır; ayrık GPU veya bağımsız VR donanımına genellenemez.
  6. Çevrimdışı statik-ağ `verify_cell_collisions.mjs` taraması, GPU vertex-shader zincir katlamasını çalıştırmadığı için `a1=0..8000` konumlarında `axis1_carriage vs axis1_chain` sanal teması raporlar; fiziksel mekanik doğrulama ayrıdır.

## 8. Geri Alma (Rollback)

Temel Faz 3 sürümüne dönmek için temiz bir çalışma kopyasında:

```bash
git switch platform/historical-analytics   # temel commit: dd60883
CI=true npm --prefix client run build
```

Faz 4 hiçbir veritabanı şeması değişikliği, arka uç yazma işlemi veya kaynak CAD mutasyonu içermez; tarayıcıdaki `matisse-render-quality` anahtarı iki dalda da uyumludur.

## 9. English Summary

Phase 4 extends the single existing MATISSE factory canvas without adding new analytics features or altering source engineering CAD. Key changes include deferred reflection probe and postprocessing after `matisse:full-factory`, instanced server-cabinet rack units/bezels and warehouse contact shadows (`16 → 31` instanced meshes; `-100` full-frame draw calls on hardware Balanced and `-124` on Performance), compact 512²/1024² floor/lightmap WebP tiers (`-728.3 KB` transfer and `-40.9 MB` estimated RGBA8 VRAM on Performance/VR), PBR palette refinement passing all palette rules, five simulated lighting presets, optional adaptive resolution with sustained hysteresis, a Viewport-anchored Presentation Mode with permission-gated local PNG capture and race-free post-exit camera restoration, split desktop/XR audio mix with clean Web Audio teardown, and XR HUD/slow-walk controls. Across repeatable uncontended runs, Intel Arc 140V hardware WebGL (5× interleaved cold+warm) reduced steady-state draw calls from `1,669` to `1,569` (`-6.0%`), improved median p95/p99 frame times (`59.5 → 52.1 ms` / `224.9 → 151.2 ms`) and warm startup (`1,265 → 1,130 ms` interactive, `2,562 → 2,484 ms` complete), while separate SwiftShader software rendering (3× interleaved cold) reduced complete factory loading from `51.13 s` to `45.85 s` (`-10.3%`). Offline CAD audits passed for all 76 visualization GLBs and all 94 inspection-program legs; static-mesh pair collision screening passed all 80 cross-arm and 88 non-chain self-pairs while documenting 16 virtual `axis1_carriage vs axis1_chain` contacts caused by the offline script not executing the runtime vertex-shader chain fold. All 120 automated tests, layout/palette checks, CI production build, desktop/mobile browser suites, and Meta Quest 3 IWER WebXR emulator verification passed with zero console errors. Atlas production history, physical robot telemetry, physical TCP calibration, and physical VR headset hardware validation remain open.
