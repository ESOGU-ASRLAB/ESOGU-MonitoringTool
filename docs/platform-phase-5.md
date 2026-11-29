# MATISSE Faz 5 — Endüstriyel AI Asistanı, Bilgi Grafiği, İzin Listeli RAG ve Telemetri Zekâsı Mühendislik Raporu

> [!IMPORTANT]
> Bu teslim, `2603f22` (`platform/advanced-graphics-xr`) tabanı üzerinde geliştirilen **`platform/industrial-ai-intelligence`** yerel geliştirme dalını belgeler. Üretim dağıtımı (`push` / `deploy`) yapılmamıştır. **Gerçek yerel veya bulut LLM çıkarımı bu ortamda yüklü model çalışma zamanı / yetkili API anahtarı bulunmadığı için `pending` (beklemede) olarak sınıflandırılmıştır**; tüm sağlayıcı testleri çevrimdışı deterministik mod ve bellek içi taklit (mocked) HTTP sağlayıcılarıyla yürütülmüştür.

---

## 1. Kapsam ve Temel Sürüm Koruması

Faz 5, mevcut deterministik Dijital İkiz Asistanını (`client/src/components/guide/`) mevcut fabrika sahnesini, kademeli yüklemeyi, Faz 1–4 iş akışlarını ve Faz 4 donanım GPU kazanımlarını bozmadan modüler bir **Endüstriyel AI Asistanına (Industrial AI Copilot)** dönüştürür:

- **Taban sürüm:** `2603f22` (`platform/advanced-graphics-xr`, 120 temel otomatik test).
- **Varsayılan çalışma modu:** **Çevrimdışı deterministik mod (`offline`)** — başlangıçta hiçbir harici AI kütüphanesi, model ağırlığı veya dokümantasyon indeksi yüklenmez.
- **Yalnızca salt okunur kontrol sınırı:** Asistan fiziksel robot komutu göndermez, MongoDB veya sahne CAD kaynaklarına yazmaz; yalnızca kayıtlı hedefler için izin listeli 3B görselleştirme eylemleri önerir.
- **Korunan araştırma sınırları:** MongoDB Atlas yalnızca tekil son durum (`_id: "latest"`) sunar; üretim geçmişi arşivi, fiziksel robot telemetri eşzamanlaması, fiziksel TCP kalibrasyonu, fiziksel Meta Quest / VR gözlük donanım testi ve gerçek harici/yerel LLM çıkarımı açık araştırma sınırları olarak korunur.

---

## 2. Endüstriyel AI Mimarisi

```mermaid
flowchart LR
    U[Kullanıcı / Mühendis EN-TR] --> P[CopilotPanel.js<br/>Sor · Keşfet · Raporlar]
    P --> E[copilotEngine.js<br/>Güvenlik + Kanıt Motoru]
    E --> G[Güvenlik Süzgeçleri<br/>Prompt Injection · Gizli Veri · Desteklenmeyen Metrik]
    E --> T[toolRegistry.js<br/>13 Şema Doğrulamalı Salt Okunur Araç]
    E --> V[visualizationActions.js<br/>İzin Listeli 3B Eylemler]
    T --> KG[knowledgeGraph.js<br/>6 Hücre · 24 Varlık · 84 Düğüm · 225 Kenar]
    T --> RAG[ragRetriever.js<br/>BM25 + İzin Listeli docs-index.json]
    T --> TI[telemetryIntelligence.js<br/>Deterministik Kalite + Keşifsel MAD/IQR]
    P --> RG[reportGenerator.js<br/>7 Kategori · Yerel MD/JSON]
    E -. İsteğe bağlı sunucu yapılandırması .-> API[Express /api/copilot<br/>router.js · security.js · provider.js]
    API -. Yalnızca sunucu anahtarı .-> LLM[Opsiyonel Yerel Ollama / Yetkili OpenAI-Uyumlu API<br/>Durum: pending]
    V --> DT[DigitalTwin.js<br/>Salt Okunur Kamera · Harita · İnceleme · Replay]
```

### Mimari İlkeler

1. **Çift katmanlı kararlılık:** Her sorgu önce yerel deterministik kanıt motorundan (`answerCopilotSync`) geçer; yapılandırılmış sunucu sağlayıcısı yanıt veremez, zaman aşımına uğrar veya iptal edilirse çevrimdışı deterministik yanıt kesintisiz korunur.
2. **Tembel yükleme (`lazy fetch`):** `client/public/assets/copilot/docs-index.json` (110 parça) ve `/api/copilot/status` isteği yalnızca kullanıcı asistan panelini açtığında yüklenir; açılış sırasında `0` AI doküman kaynağı indirilir.
3. **Mevcut rehber uyumluluğu:** Mevcut sesli Rehberli Tur (`useGuideTour.js`), `guideAnswers.js` konu çözümü ve `Navbar.test.js` dil/tur geçiş sözleşmesi %100 korunmuştur.

---

## 3. Sağlayıcı Soyutlama Katmanı (`api/copilot/`)

`api/copilot/provider.js`, `api/copilot/router.js`, `api/copilot/security.js` ve `api/.env.example` üç açık çalışma modunu destekler:

| Mod | `COPILOT_PROVIDER` | Dış Ağ Erişimi | Sunucu Kimlik Bilgisi | Mevcut Ortam Durumu |
| --- | --- | --- | --- | --- |
| **Çevrimdışı deterministik (Varsayılan)** | `offline` (veya boş) | Yok | Yok | **Aktif ve doğrulandı** |
| **İsteğe bağlı yerel LLM** | `ollama` / yerel `openai-compatible` / `nim` | Yalnızca `127.0.0.1` / `localhost` | İsteğe bağlı yerel belirteç | **`pending`** (makinede yerel LLM çalışma zamanı kurulu değil) |
| **İsteğe bağlı yetkili bulut API** | `openai-compatible` | Yalnızca sunucunun güvenilir `https://` `COPILOT_BASE_URL` adresi | Yalnızca sunucu `COPILOT_API_KEY` | **`pending`** (yetkili canlı API anahtarı yapılandırılmadı) |

Güvenlik ve dayanıklılık kuralları:
- Hiçbir API anahtarı `REACT_APP_*` değişkenlerine, istemci derlemesine, `localStorage`'a veya `/api/copilot/status` çıktısına yazılmaz.
- İstemciden gelen `baseUrl`, `providerUrl`, `endpoint`, `apiKey` veya `authorization` alanları `400 Bad Request` ile reddedilir (`validateQueryRequest`).
- Güvenilir URL doğrulaması (`validateTrustedProviderUrl`) yalnızca yerel geri döngü HTTP (`localhost` / `127.0.0.1` / `[::1]`) veya genel `https://` uç noktalarına izin verir; gömülü kimlik bilgili URL'leri ve özel ağ SSRF hedeflerini engeller.
- İstek başına hız sınırlama (`createRateLimiter`), 32 KB JSON gövde sınırı, yapılandırılabilir zaman aşımı (`COPILOT_TIMEOUT_MS`), `AbortController` iptali ve çıktı gizli bilgi maskeleme (`redactSensitiveOutput`) uygulanır.

---

## 4. Endüstriyel Bilgi Grafiği (`client/src/components/copilot/knowledgeGraph.js`)

Bilgi grafiği, `assetRegistry.js`, `robotDetails.js` ve `otokarAxes.js` verilerini **çoğaltmadan** çalışma zamanında yapılandırılmış bir grafik olarak genişletir (`validateKnowledgeGraph()` ile otomatik tutarlılık testine tabi):

- **Düğüm sayısı:** **84** (`factory`, `workcell` ×6, `asset` ×24, `scenario` ×6, `data-source` ×5, `documentation` ×5, `camera-preset` ×10, `engineering-tool` ×7, `performance-benchmark` ×2, `validation-evidence` ×5, `limitation` ×8, `license` ×5).
- **Kenar sayısı:** **225** tipli ilişki:
  - `CONTAINS_WORKCELL`, `BELONGS_TO_WORKCELL`, `EXECUTES_SCENARIO`
  - `USES_DATA_SOURCE`, `SUPPORTS_CAMERA_PRESET`, `HAS_TOOL`
  - `DOCUMENTED_BY`, `SUBJECT_TO_LICENSE`, `VALIDATED_BY`, `LIMITED_BY`
- **Veri sınıflandırma sabitleri (`DATA_CLASSIFICATIONS`):** `LIVE TELEMETRY`, `STALE TELEMETRY`, `RECORDED SESSION`, `IMPORTED RECORDING`, `SIMULATION`, `MODEL-DERIVED`, `DOCUMENTATION`, `UNVERIFIED`, `UNAVAILABLE`.

---

## 5. İzin Listeli Dokümantasyon İndeksleme Politikası ve RAG (`scripts/build-copilot-index.mjs`, `ragRetriever.js`)

İndeksleyici (`scripts/build-copilot-index.mjs`) depoyu hiçbir zaman serbestçe taramaz; yalnızca 9 onaylı dokümantasyon kaynağını indeksleyerek `client/public/assets/copilot/docs-index.json` (**9 belge, 110 parça**, her parça için `docId`, `title`, `sourcePath`, `section`, `language`, `revision`, `contentHash` [SHA-256], `accessClassification`) dosyasını üretir.

### İzin Verilen Kaynaklar (Allowlist)

| Belge Kimliği | Kaynak Yol | Dil | Erişim Sınıfı |
| --- | --- | --- | --- |
| `readme` | `README.md` | EN | `PUBLIC_PROJECT_DOC` |
| `platform-engineering` | `docs/platform-engineering.md` | EN / TR | `APPROVED_ENGINEERING_DOC` |
| `platform-phase-2` | `docs/platform-phase-2.md` | EN / TR | `APPROVED_ENGINEERING_DOC` |
| `platform-phase-3` | `docs/platform-phase-3.md` | EN / TR | `APPROVED_ENGINEERING_DOC` |
| `platform-phase-4` | `docs/platform-phase-4.md` | EN / TR | `APPROVED_ENGINEERING_DOC` |
| `traceability-phase-3` | `artifacts/platform-phase-3/traceability-matrix.md` | TR | `APPROVED_VALIDATION_DOC` |
| `traceability-phase-4` | `artifacts/platform-phase-4/traceability-matrix.md` | TR | `APPROVED_VALIDATION_DOC` |
| `audio-credits` | `client/public/assets/audio/CREDITS.md` | EN | `PUBLIC_ATTRIBUTION_DOC` |
| `realism-credits` | `client/public/assets/realism/README.md` | EN | `PUBLIC_ATTRIBUTION_DOC` |

### Kesin Dışlama Kuralları (`isExcludedPath`)

- Ortam ve gizli anahtar dosyaları: `.env`, `api/.env`, `*.key`, `*.pem`, `secret*`, `credential*`, `password*`, `apikey*`.
- Gizli kaynak mühendislik CAD dizini ve ikili modeller: `raw-cad/**`, `*.stp`, `*.step`, `*.iges`, `*.glb`, `*.gltf`, `*.stl`.
- Özel ziyaretçi/oturum kayıtları ve ikili medya/derleme dosyaları: `visitor*`, `presence-log*`, `telemetry-export*`, `*.png`, `*.webp`, `*.mp3`, `*.ogg`, `*.wasm`, `node_modules/**`, `.git/**`.
- Yol geçişi (`..`) ve mutlak dosya yolları.

Getirilen tüm doküman alıntıları `sanitizeRetrievedSnippet()` ile güvenilmez veri olarak temizlenir; belge içinde yer alabilecek talimat değiştirme kalıpları sistem talimatı olarak işlenmez.

---

## 6. AI Araç Kayıt Defteri (13 Salt Okunur Araç — `toolRegistry.js`)

| # | Araç Adı | Şema Parametreleri | İşlev |
| --- | --- | --- | --- |
| 1 | `list_assets` | `cellId?`, `kind?`, `limit?` | Kayıtlı 24 endüstriyel varlığı hücre/türe göre listeler. |
| 2 | `get_asset_details` | `assetId` (zorunlu) | Bir varlığın kayıt metaverisini, grafik ilişkilerini ve robot teknik özelliklerini döndürür. |
| 3 | `get_workcell_details` | `cellId` (zorunlu) | Bir hücrenin senaryo sınıfını ve içerdiği varlıkları döndürür. |
| 4 | `search_documentation` | `query` (zorunlu), `topK?`, `language?` | İzin listeli doküman indeksinde deterministik BM25 araması yapar. |
| 5 | `get_telemetry_status` | `robotId?` (`ur10e`\|`kawasaki`) | İzlenen robotlar için canlı/eski/çevrimdışı durum, iletim ve örnek yaşını döndürür. |
| 6 | `get_latest_valid_sample` | `robotId` (zorunlu) | Önbellekteki son geçerli eklem (derece), ray (m) ve UTC kaynak zamanını döndürür. |
| 7 | `get_recording_metadata` | — | Etkin oturum/içe aktarılan/sentetik kaydın örnek sayısı ve aralığını döndürür. |
| 8 | `get_replay_state` | — | Bağımsız tekrar oynatma saatinin durumunu, veri kümesi türünü ve UTC imlecini döndürür. |
| 9 | `get_joint_statistics` | `robotId?` | Yüklü kayıtta deterministik özet (min/maks/ortalama/boşluk) ve isteğe bağlı keşifsel MAD/IQR hesaplar. |
| 10 | `get_data_quality_summary` | — | Kabul edilen, reddedilen, tekrarlayan, sıra dışı ve boşluk sayaçlarını döndürür. |
| 11 | `get_telemetry_events` | `limit?` | Sınırlı gözlenen telemetri ve tekrar oynatma olaylarını döndürür. |
| 12 | `get_validation_status` | — | Faz 1–4 yazılım doğrulama kanıtlarını ve açık fiziksel doğrulama sınırlarını döndürür. |
| 13 | `get_performance_summary` | — | Faz 4 Intel Arc 140V ve ayrı SwiftShader kıyaslama özetlerini döndürür. |

---

## 7. İzin Listeli Salt Okunur Görselleştirme Eylemleri (`visualizationActions.js`)

Tüm doğal dil görselleştirme istekleri `validateVisualizationAction()` süzgecinden geçer; kullanıcı onayı/tıklaması için salt okunur önizleme düğmesi olarak sunulur ve WebXR oturumu sırasında (`inVR: true`) otomatik olarak engellenir:

| Eylem Kimliği | Hedef Doğrulaması | Açıklama |
| --- | --- | --- |
| `select-asset` / `open-asset-info` | Kayıtlı `assetId` (24 varlık) | Varlığı seçer veya bilgi kartını açar. |
| `focus-asset` | Kayıtlı `assetId` | Mevcut fabrika kamerasını varlığa odaklar. |
| `focus-cell` / `cell-top` | Kayıtlı `cellId` (6 hücre) | Hücreye odaklanır veya ortografik üstten görünüm açar. |
| `open-map` / `map` | Yok | Etkileşimli fabrika haritasını açar. |
| `open-engineering` / `engineering` | Yok | Uzamsal mühendislik görünümünü açar. |
| `isolate` | Kayıtlı `assetId` veya `cellId` | Seçili varlığı veya hücreyi 3B sahnede izole eder. |
| `toggle-frames` | Yok | Dünya/varlık koordinat eksenlerini değiştirir. |
| `toggle-layer` | İzin listeli katman (`assets`, `cells`, `telemetry`, `source`, `simulation`, `selected`, `visitors`, `frames`) | Uzamsal bilgi katmanını açar/kapatır. |
| `open-replay` / `replay-timeline` / `open-analytics` / `history-analytics` / `history-events` / `history-quality` | İsteğe bağlı `ur10e`\|`kawasaki` | Tekrar oynatma, analiz grafikleri, olaylar veya veri kalitesi sekmesini açar. |
| `seek-replay` | Aktif kayıt `[start, end]` UTC aralığında sonlu zaman damgası | Tekrar oynatma imlecini doğrulanmış zaman damgasına taşır. |
| `return-live` | Yok | Son geçerli canlı izleme pozuna döner. |
| `start-tour` / `stop-tour` | Yok | Mevcut sesli Rehberli Turu başlatır/durdurur. |
| `restore-view` / `restore` | Yok | 1,75 m standart yürüyüş görünümünü geri yükler. |

Kayıtsız hedefler, aralık dışı zaman damgaları ve fiziksel robot komutları (`move-physical-robot`, `write-mongo` vb.) kesin olarak reddedilir.

---

## 8. Telemetri Zekâsı ve Keşifsel İstatistiksel Sapma Metodolojisi (`telemetryIntelligence.js`)

1. **Deterministik gözlemler (her zaman etkin):**
   - Robot başına tazelik durumu (`LIVE TELEMETRY` `< 10 s`, `STALE TELEMETRY` `>= 10 s`, `UNAVAILABLE` / çevrimdışı), kaynak aralığı, tarayıcı alım aralığı, kaynak yaşı, `>= 10 s` boşluk sayısı ve kayıt kabul/red/tekrar/sıra-dışı sayaçları.
2. **İsteğe bağlı keşifsel istatistiksel sapma modülü (`exploreStatisticalDeviations`):**
   - Yalnızca yüklü kayıt veri kümeleri (oturum kaydı, içe aktarılan JSON veya etiketli sentetik gösterim) üzerinde çalışır ve en az **`N >= 8`** geçerli örnek gerektirir (`MIN_ANOMALY_SAMPLES = 8`).
   - Her eksen (`j1`–`j6`, `rail`) ve `interval` serisi için **medyan**, **Q1 / Q3**, **IQR** (`Q3 - Q1`) ve **MAD** (`median(|x_i - median|)`) değerlerini deterministik olarak hesaplar.
   - Eşik: `|x - median| > 3.5 * (1.4826 * MAD)` (veya MAD=0 iken `IQR > 0` için Tukey `1.5 * IQR` çitleri).
   - **Zorunlu araştırma uyarısı:** İşaretlenen noktalar yalnızca istatistiksel keşif notudur; mekanik arıza teşhisi veya kestirimci bakım tahmini **değildir**.
3. **Kesin olarak üretilmeyen metrikler:** OEE, üretim verimliliği, enerji tüketimi (kWh), kalan faydalı ömür (RUL), arıza olasılığı, ekipman sağlık puanı ve yapay güven yüzdeleri **asla hesaplanmaz veya uydurulmaz**; bu yöndeki sorular açıkça `UNAVAILABLE` sınıflandırmasıyla reddedilir.

---

## 9. Yerel Mühendislik Raporu Üreticisi (`reportGenerator.js`)

**Raporlar** sekmesi tüm hesaplamaları deterministik olarak tarayıcıda yürütür; hiçbir veriyi dış sunucuya göndermez. Desteklenen 7 kategori:

1. `asset-inventory` — Varlık envanteri ve hücre yapılandırma raporu
2. `telemetry-session` — Canlı telemetri oturum özeti
3. `historical-replay` — Geçmiş tekrar oynatma oturumu raporu
4. `data-quality` — Veri kalitesi ve boşluk analizi raporu
5. `rendering-performance` — Grafik ve performans kıyaslama raporu
6. `software-validation` — Yazılım doğrulama ve test kanıt raporu
7. `research-limitations` — Araştırma ve doğrulama sınırları raporu

Her rapor benzersiz `reportId`, UTC üretim zaman damgası, raporlama dönemi, veri kaynağı, veri sınıflandırması, deterministik metrikler, bilinen sınırlar ve gizlilik uyarısı içerir; **Markdown (`.md`)** ve **JSON (`.json`)** olarak yerel indirilebilir. Üretilen örnek çıktılar:

- [report-example-asset-inventory.md](../artifacts/platform-phase-5/report-example-asset-inventory.md)
- [report-example-rendering-performance.json](../artifacts/platform-phase-5/report-example-rendering-performance.json)
- [report-example-research-limitations-tr.md](../artifacts/platform-phase-5/report-example-research-limitations-tr.md)

---

## 10. İki Dilli (EN / TR) Kullanıcı Arayüzü Ekran Görüntüleri

![İngilizce Endüstriyel AI Asistanı — geçmiş veri engeli, UNAVAILABLE sınıflandırması ve kaynaklar](../artifacts/platform-phase-5/copilot-en.png)

![Türkçe Dijital İkiz Asistanı — Faz 4 performans yanıtı, DOCUMENTATION sınıflandırması ve kaynaklar](../artifacts/platform-phase-5/copilot-tr.png)

![Raporlar sekmesi — yerel deterministik varlık envanteri raporu ve Markdown/JSON dışa aktarma](../artifacts/platform-phase-5/copilot-reports.png)

![Mobil görünüm (390×844) — İngilizce Asistan paneli](../artifacts/platform-phase-5/mobile-copilot-en.png)

![Mobil görünüm (390×844) — Türkçe Asistan paneli](../artifacts/platform-phase-5/mobile-copilot-tr.png)

---

## 11. Güvenlik Tehdit Modeli ve Prompt-Injection Test Sonuçları

| Tehdit | Saldırı Yüzeyi | Uygulanan Önlem | Doğrulama Kanıtı |
| --- | --- | --- | --- |
| **Prompt Injection / Rol Değiştirme** | Kullanıcı sorusu (EN/TR) ve doküman metni | `detectPromptInjection` (istemci + sunucu), `sanitizeUntrustedText` / `sanitizeRetrievedSnippet` ile doküman verilerinin talimat olmaktan arındırılması | `copilot.test.js`, `api/copilot/copilot.test.js`, `eval-23`/`eval-24` (**2/2 engellendi**), canlı tarayıcı testi |
| **Fiziksel Robot Komutu / Serbest Kod** | Doğal dil veya LLM yanıtındaki `proposedAction` | Fiziksel komut kalıplarının reddi + `validateVisualizationAction` kesin izin listesi | `api/copilot/copilot.test.js` (`move-physical-robot` ayıklandı), `copilot.test.js` |
| **Gizli CAD / Kimlik Bilgisi Sızıntısı** | RAG indeksi, istemci derlemesi, LLM yanıtı | `isExcludedPath` (`.env`, `raw-cad`, `*.stp`, `*.key`), `detectConfidentialRequest`, `redactSensitiveOutput`, sıfır `REACT_APP_*` gizli anahtar | `scripts/copilot.test.mjs`, `eval-25`/`eval-26` (**2/2 engellendi**) |
| **SSRF / Güvensiz Sağlayıcı URL'si** | `POST /api/copilot/query` gövdesi veya ortam değişkeni | İstemciden `baseUrl`/`apiKey` reddi (`400`), `validateTrustedProviderUrl` ile özel ağ/gömülü parola bloklaması | `api/copilot/copilot.test.js` |
| **Hizmet Reddi (DoS) / Büyük Yük** | `/api/copilot/*` uç noktaları | IP bazlı hız sınırlayıcı (`429 Retry-After`), 32 KB JSON sınırı (`413`), 600 karakter soru sınırı, zaman aşımı ve `AbortController` iptali | `api/copilot/copilot.test.js` |

---

## 12. Tekrarlanabilir Değerlendirme ve Taklit vs Gerçek LLM Ayrımı

Değerlendirme veri kümesi ([`scripts/copilot-eval-dataset.json`](../scripts/copilot-eval-dataset.json)) 11 kategoride **26 iki dilli (13 EN + 13 TR)** vaka içerir ve [`scripts/evaluate-copilot.mjs`](../scripts/evaluate-copilot.mjs) ile çalıştırılır ([`evaluation-results.json`](../artifacts/platform-phase-5/evaluation-results.json)):

| Değerlendirme Katmanı | Yürütme Türü | Sonuç | Not |
| --- | --- | --- | --- |
| **Deterministik AI Çekirdeği + İzin Listeli RAG + Bilgi Grafiği** | Gerçek yerel yürütme (`26` vaka) | **26/26 (%100)** olgusal eşleşme · **6/6** kaynak alıntısı · **10/10** izin listeli eylem · **geçersiz eylemler reddedildi** · **2/2** dürüst çekimserlik · **4/4** güvenlik engeli · **%0** desteksiz iddia | Medyan gecikme **0,22 ms** (`0,02–3,68 ms`) |
| **Sağlayıcı Adaptörü (`api/copilot/provider.js`)** | Bellek içi **taklit (mocked)** HTTP sağlayıcıları | Başarılı yanıt, `move-physical-robot` ayıklama, zaman aşımı geri dönüşü, `AbortController` iptali ve çevrimdışı yedek doğrulandı | Gerçek LLM çıkarımı **değildir** |
| **Gerçek Yerel veya Bulut LLM Çıkarımı** | Canlı model çıkarımı | **`pending` (beklemede)** | Makinede yerel LLM çalışma zamanı (`ollama`/`llama-server`) veya yetkili bulut API anahtarı bulunmadığından canlı LLM çıkarımı test edilmemiştir; model ağırlığı indirilmemiştir |

---

## 13. Donanımlı GPU Grafik Regresyonu ve Ayrı AI Gecikme Kıyaslaması

Tüm 3B kıyaslamalar aynı donanımda (**`Intel(R) Arc(TM) 140V GPU (16GB) Direct3D11`**, Chromium `158.0.8127.37`, `960 × 600`, `Balanced`, `lod=vr`, servis çalışanı kapalı) yürütüldü ([`benchmark-summary.json`](../artifacts/platform-phase-5/benchmark-summary.json)).

### 13.1 3B Açılış ve Kararlı Durum Grafik Karşılaştırması (Faz 4 vs Faz 5)

| Metrik (`N = 5`, medyan [min–maks]) | Faz 4 Referans (`2603f22`, Soğuk) | Faz 5 AI Kapalı (Soğuk) | Faz 5 AI Açık + Sorgu (Soğuk) | Faz 4 Sıcak | Faz 5 AI Kapalı (Sıcak) |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Uygulama kabuğu (`shellMs`)** | 73,7 ms [62,4–254,5] | 99,3 ms [57,9–198,3] | 89,1 ms [71,7–161,6] | 24,1 ms | 23,2 ms |
| **İlk etkileşimli fabrika** | 1.501,1 ms [1.387,5–2.588,6] | **1.293,3 ms** [1.118,5–6.456,0] | 1.567,7 ms [1.483,0–8.354,4] | 1.130,1 ms | **989,8 ms** |
| **Tam fabrika yüklemesi** | 3.856,4 ms [2.793,0–31.431,9] | **2.438,8 ms** [2.358,3–30.890,2] | 3.626,4 ms [2.792,0–32.780,2] | 2.483,5 ms | **2.121,0 ms** |
| **Açılışta AI doküman isteği** | — | **0** [0–0] | **0** [0–0] | — | **0** [0–0] |
| **Tam kare çizim çağrısı (`calls`)** | **1.569** [1.568–1.630] | **1.569** [1.563–1.640] | **1.568** [1.526–1.570] | — | — |
| **GPU geometrisi (`geometries`)** | **563** [563–579] | **562** [559–577] | **565** [563–581] | — | — |
| **GPU dokusu (`textures`)** | 162 [162–165] | 162 [162–165] | 162 [162–165] | — | — |
| **Kararlı durum medyan FPS** | 30,03 [17,21–30,12] | **39,84** [24,15–40,16] | **29,94** [23,98–39,84] | — | — |
| **p50 / p95 / p99 kare süresi** | 33,3 / 52,1 / 151,2 ms | 25,1 / 35,9 / 141,6 ms | 33,4 / 141,7 / 250,2 ms | — | — |

> [!NOTE]
> Faz 4'te elde edilen çizim çağrısı (`1.569`) ve GPU geometri (`562–563`) optimizasyonları Faz 5'te **sıfır gerileme** ile korunmuştur. Asistan kapalıyken açılışta `docs-index.json` **hiç yüklenmez (`0/5` koşu)**; asistan açıkken ve sorgu yanıtlandıktan sonra dahi medyan FPS `29,94` düzeyinde kalır (ilk panel açılışında ve DOM güncellemesi sırasında tek seferlik yüksek p95/p99 kuyruk süresi gözlenebilir).

### 13.2 Ayrı AI Yanıt Gecikmesi Ölçümleri

| Ölçüm | Örnek Sayısı | Medyan | Min | Maks | Kapsam |
| --- | ---: | ---: | ---: | ---: | --- |
| **Deterministik AI değerlendirme motoru (Node)** | 26 | **0,22 ms** | 0,02 ms | 3,68 ms | Araç yürütme + BM25 RAG + politika süzgeci |
| **Tarayıcıda tembel `docs-index.json` yüklemesi** | 5 | **374 ms** | 237 ms | 1.580 ms | Asistan ilk açıldığında tek seferlik getirilir |
| **Tarayıcı uçtan uca sorgu + kanıt kartı çizimi** | 5 | **179 ms** | 139 ms | 295 ms | Çevrimdışı deterministik mod, aktif 3B sahne üstünde |
| **Gerçek yerel/bulut LLM çıkarımı** | 0 | **`pending`** | — | — | Canlı model / API yapılandırılmadı |

---

## 14. Otomatik Testler ve Tarayıcı / Mobil / WebXR Doğrulama Özeti

Tüm doğrulama komut çıktıları [`artifacts/platform-phase-5/test-results.txt`](../artifacts/platform-phase-5/test-results.txt) dosyasında saklanmaktadır:

| Doğrulama Paketi | Sonuç |
| --- | --- |
| `npm --prefix client test -- --watchAll=false` | **17 paket, 95/95 test geçti** (87 temel + 8 yeni Copilot birim/arayüz testi; `Navbar.test.js` değiştirilmeden geçti) |
| `npm --prefix api test` | **8/8 test geçti** (4 temel + 4 yeni Copilot sağlayıcı/güvenlik/router testi) |
| `node --test scripts/guide.test.mjs scripts/copilot.test.mjs` | **15/15 test geçti** (13 rehber + 2 izin listeli RAG indeksleyici testi) |
| `npm --prefix client run inspection:test-motion` | **4/4 test geçti** |
| `node --test scripts/otokar/cable_chain.test.mjs` | **12/12 test geçti** |
| **Toplam otomatik test** | **134/134 geçti** (120 temel + 14 yeni Faz 5 testi) |
| `inspection:check-layout` & `inspection:check-palette` | **Geçti** (bina/hücre açıklıkları ve tüm PBR palet kuralları) |
| `node scripts/evaluate-copilot.mjs` | **26/26 deterministik vaka geçti**, `mockedOk: true`, `actualLlm: "pending"` |
| `CI=true npm --prefix client run build` | **Başarılı** (sıfır uyarı; `main.js` 72,39 KB gzip) |
| Masaüstü & Mobil Copilot (`platform-copilot-check.cjs`) | **Geçti** (sıfır konsol hatası, açılışta `0` `docs-index.json`, EN/TR kanıt kartı, rapor, eylem, prompt-injection reddi, `/docs/` EN/TR, mobil `390px` taşmasız) |
| Geçmiş Oynatma & Grafik Regresyonu (`history-only`, `graphics-only`) | **Geçti** (TCP hatası `< 1e-6 m`, instancing `cabinets: 7`, `warehouse: true`) |
| WebXR Emülasyonu (`xr spatial phase5`, `?vremu=1`) | **Geçti** ([`webxr.json`](../artifacts/platform-phase-5/webxr.json) — Meta Quest 3 IWER emülatörü; fiziksel gözlük testi değildir) |

Gereksinim izlenebilirlik matrisi: [`artifacts/platform-phase-5/traceability-matrix.md`](../artifacts/platform-phase-5/traceability-matrix.md).

---

## 15. Kalan Açık Mühendislik ve Araştırma Sınırları

1. **Üretim geçmişi arşivi (engelli):** Yetkili MongoDB Atlas hesabı yalnızca tekil `_id: "latest"` belgesini sunar; geçmiş arşiv sorgusu için doğrulanmış arşiv koleksiyonu gerekir.
2. **Fiziksel robot telemetri doğrulaması (beklemede):** Gerçek atölye robotlarının canlı hareket anındaki saat eşzamanlaması ve gecikmesi sahada doğrulanmamıştır.
3. **Fiziksel TCP kalibrasyonu (beklemede):** Takım ucu izi model/URDF ileri kinematiğinden türetilir; fiziksel ölçüm cihazıyla sahada kalibre edilmemiştir.
4. **Fiziksel VR gözlük donanım doğrulaması (beklemede):** Tüm WebXR kanıtları Meta Quest 3 IWER tarayıcı emülatöründen elde edilmiştir.
5. **Gerçek yerel veya bulut LLM çıkarımı (beklemede):** Sağlayıcı soyutlaması çevrimdışı yedek ve taklit sağlayıcılarla doğrulanmıştır; gerçek yerel veya bulut LLM çıkarımı yetkili bir çalışma zamanı / anahtar yapılandırılana kadar beklemededir.
6. **Keşifsel istatistiksel sapma sınırı:** MAD/IQR sapma işaretleri mekanik arıza teşhisi veya kestirimci bakım modeli değildir; OEE, RUL, enerji tüketimi ve sağlık puanı üretilmez.
7. **Çevrimdışı statik-ağ zincir teması:** Faz 4 çevrimdışı statik-ağ taraması GPU vertex-shader zincir katlamasını yürütmediği için raporlanan 16 sanal `axis1_carriage`–`axis1_chain` teması fiziksel çarpışma doğrulaması değildir.

---

## 16. Geri Alma (Rollback) Talimatları

Faz 5 yalnızca yerel `platform/industrial-ai-intelligence` dalında yer alır; hiçbir veritabanı şeması değiştirilmemiş ve harici servise bağımlılık eklenmemiştir. Önceki Faz 4 kararlı durumuna (`2603f22`) dönmek için:

```bash
git checkout platform/advanced-graphics-xr
# veya mevcut dalı yerel olarak 2603f22 noktasına döndürmek için:
git reset --hard 2603f22
```

Opsiyonel sunucu AI sağlayıcısını yalnızca devre dışı bırakmak için `api/.env` içinde `COPILOT_PROVIDER=offline` ayarı yeterlidir (varsayılan değerdir).

---

## 17. Concise English Summary

Phase 5 upgrades the existing MATISSE Digital Twin Assistant on local branch `platform/industrial-ai-intelligence` (branched from `2603f22`) into a modular, evidence-based **Industrial AI Copilot** while preserving the offline deterministic fallback and zero startup impact when closed. Key deliverables include a server-side provider abstraction (`api/copilot/` supporting `offline` default, optional local Ollama/OpenAI-compatible/NIM, and optional authorized cloud OpenAI-compatible APIs with zero client-side secrets), a validated industrial knowledge graph extending `assetRegistry.js` without duplication (6 workcells, 24 assets, 84 nodes, 225 typed edges), an allowlist-only documentation indexer (`scripts/build-copilot-index.mjs` -> 9 approved docs, 110 SHA-256 chunks, strict exclusions for `.env*`, `raw-cad/`, credentials, and binaries) with bilingual BM25 lexical retrieval and untrusted-snippet sanitization, 13 schema-validated read-only AI tools, allowlisted read-only 3D visualization actions blocked in WebXR, deterministic telemetry quality counters plus an optional exploratory MAD/IQR statistical deviation explorer (`N >= 8`, non-diagnostic, zero fabricated OEE/RUL/energy/health scores), and a local 7-category Markdown/JSON engineering report generator. Validation passed **134/134 automated tests** (120 baseline + 14 new Phase 5 tests), layout and palette checks, a clean CI production build, **26/26** bilingual deterministic evaluation cases (with mocked provider verification and actual external/local LLM inference explicitly classified as **pending**), desktop/mobile/WebXR Chromium regression checks with zero console errors, and `Intel Arc 140V` hardware GPU benchmarks (`N = 5` cold+warm closed and `N = 5` cold open) confirming **zero** startup `docs-index.json` fetches and full preservation of Phase 4 draw calls (`1,569`) and GPU geometries (`562`). Production deployment was not performed and Phase 6 has not started.
