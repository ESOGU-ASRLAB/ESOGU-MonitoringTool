# MATISSE Faz 6.1 — Uzun Oturum Performans İncelemesi ve Sürüm Kabul Değerlendirmesi

## 1. Özet ve Sürüm Sınırı

- **Dal**: `platform/phase-6-stability-recovery` (temel: Faz 6 adayı `6ddf00b`, referans: Faz 5.2 `fd3de50` / etiket `phase-5.2-rc.1`).
- **Önceki ilgili raporlar**: [Faz 5.1 performans kurtarma](platform-phase-5.1-performance.md) · [Faz 5.2 sürüm adayı bütçesi](platform-phase-5.2-release-candidate.md) · [Faz 6 D&G raporu](platform-phase-6.md).
- **Özet sonuç**: Sabit zaman dilimli, karşı-dengeli (`A→B`, `B→A`, `A→B`) ortak 12 iş akışlı donanım GPU ölçümlerinde Faz 6 (`6ddf00b`) ile Faz 5.2 (`fd3de50`) arasında **uygulama kaynaklı uzun oturum performans regresyonu yeniden üretilmedi**.
  - **Ortak 600 s (`common-long`, `1920×1080`, 3 karşı-dengeli çift)**: Faz 5.2 ort. **47,25 FPS** (`41,75–51,14 FPS`, `p95: 22,6–65,7 ms`, `>100 ms: 238–446`) vs Faz 6 ort. **51,24 FPS** (`49,78–53,03 FPS`, `p95: 19,9–25,3 ms`, `>100 ms: 28–161`). Bütçe kapısı: **`PASS`** (`breaches: [[], []]`).
  - **Ortak 216 s (`common-short`, 2×2 karşı-dengeli çift)**: `1920×1080` Faz 5.2 **46,87 FPS** vs Faz 6 **49,97 FPS** (`PASS`); `2250×958` Faz 5.2 **45,71 FPS** vs Faz 6 **46,43 FPS** (`PASS`).
  - **Sabit Balanced 600 s (`common-balanced`, `1920×1080`, 2 karşı-dengeli çift)**: Faz 5.2 **56,47–58,03 FPS** (`p95: 21,1–24,2 ms`, `>100 ms: 11–16`) vs Faz 6 **56,89–56,95 FPS** (`p95: 22,9–23,1 ms`, `>100 ms: 11–12`). Bütçe kapısı: **`PASS`**.
  - **Tam 13 iş akışlı D&G açık 600 s (`full-vv`, `1920×1080`)**: **49,38 FPS** ort. / **59,52 FPS** medyan (`p95: 26,7 ms`, `dpr: 1.0`, 13/13 adım geçti).
- **Sürüm kabul durumu**:
  - Otomatik yazılım, tarayıcı/WebXR ve donanım performans bütçe kapıları: **GEÇTİ (`PASSED`)**.
  - Genel sürüm kabulü: **BELİRSİZ / BEKLEMEDE (`INCONCLUSIVE / PENDING`)** — gerçek kullanıcı cihazında **el ile kabul** henüz tamamlanmadı, özgün **React #185** bulgusu yeniden üretilemediği için **açık** bırakıldı ve fiziksel geçerleme kalemleri (fiziksel robot telemetrisi, TCP kalibrasyonu, fiziksel XR başlık, yetkili kaynak CAD, üretim geçmişi, canlı LLM) hâlâ beklemede/engellidir. Yeni kesin sürüm etiketi (`RC`) oluşturulmadı, push/deploy yapılmadı ve Faz 7 başlatılmadı.

---

## 2. Özgün Faz 6 Düşüş Kanıtı (Korunmuştur)

Özgün Faz 6 ölçümleri silinmeden korunmuş ve saniyelik CSV/grafiklerle incelenmiştir ([phase6-original.png](../artifacts/platform-phase-6.1/phase6-original.png), [phase6-original-reference.csv](../artifacts/platform-phase-6.1/phase6-original-reference.csv), [phase6-original-candidate.csv](../artifacts/platform-phase-6.1/phase6-original-candidate.csv)):

| Özgün AC ölçümü (`artifacts/platform-phase-6/`) | Faz 5.2 (`fd3de50`) | Faz 6 (`6ddf00b`) | Fark |
| --- | ---: | ---: | ---: |
| `1920×1080`, D&G kapalı, kısa örnekler | 34,41–35,65 FPS | 34,45–34,63 FPS | ≈ 0% |
| `2250×958`, D&G kapalı, kısa örnekler | 32,01–33,41 FPS | 33,34–33,60 FPS | ≈ +1% |
| `1920×1080`, 600 s uzun örnek (1'er koşu) | 48,76 FPS | 26,08 FPS *(ilk: 24,72 FPS)* | −46,5% |
| Uzun örnek p95 / p99 (ms) | 26,1 / 122,4 | 85,0 / 201,2 | 3,26× p95 |
| Uzun örnek 100 ms üzeri kare | 494 | 634 | +140 |

**Özgün düşüşün saniyelik kök-neden ayrıştırması**:
1. **D&G açılmadan ve hatta ilk iş akışı başlamadan önce (`t = 0–30 s`, `idle`)** özgün aday koşuları (`ac-extended-vv`: `%33` şarjda `24,72 FPS`; `ac-extended-vv-repeat`: `%69` şarjda `26,08 FPS`) zaten `36,0 FPS` (`p95: 45,0 ms`) düzeyinde başlayıp derhal `dpr: 0.7`'ye düşmüş; ortalama CPU gönderim süresi `6,39 ms` yerine `12,50–13,54 ms`'ye (~2×), GPU medyanı ise `15,67 ms` yerine `24,58–26,99 ms`'ye çıkmıştır.
2. Eski Faz 6 koşusunda referans 12, aday 13 iş akışı çalıştırmış; her adım bir önceki adımın fiili bitişine göre kaydığı için High/Ultra ve boş Balanced süre paydaları iki derleme arasında hizalanmamıştı.
3. Özgün koşular arasındaki kaynak sayaçları her iki derlemede de `571` geometri, `170` doku ve `63` program ile sabit kalmıştı.

---

## 3. Düzeltilmiş Eşleştirilmiş Yöntem ve Ortam Kontrolleri

- **Sürümlü senaryo tanımı**: [scenario-manifest.json](../artifacts/platform-phase-6.1/scenario-manifest.json) (`scripts/stability-scenario.json`).
  - Ortak 12 iş akışı (`walking`, `controls`, `monitoring`, `inspection`, `assets`, `engineering`, `history`, `copilot`, `tour`, `quality-high`, `quality-ultra`, `quality-balanced`) her iki derlemede **aynı sabit duvar-saati dilimlerinde** çalıştırılır (`common-long`: ilk dilim 25 s, 40 s dilim, 15 s kurulum, 22 s sabit gözlem, 3 s temizlik; kurulum sınırı aşılırsa yakalama geçersiz sayılır).
  - Sabit Balanced (`common-balanced`) üç kalite diliminde `Balanced` profilini korur (`heldBalanced: true`).
  - Tam Faz 6 kullanılabilirlik kapsamı (`full-vv`) 13. adım (`vv-workflows`) ile ayrı ölçülür.
  - Odaklanmış başlangıç ve izleme ek yükü kontrolü (`common-onset`, 185 s, ilk 4 iş akışı) `--trace-onset` (hafif + Chrome izi) ve `--full-instrumentation` (tam izleme) modlarıyla karşılaştırılır.
- **Yalıtılmış üretim derlemeleri**:
  - Referans `A = fd3de50` (`phase-5.2-rc.1`): `.tmp/phase6/source52/client/build` (`buildSha256: cea10c60bb65...`), kaynak kodu değiştirilmedi.
  - Aday `B = 6ddf00b`: `client/build` (`buildSha256: c36341bebd19...`), normal `/` rotası, animasyonlar açık, `lod=vr` zorlaması yok, dış istekler engelli, çalışma başına 30 s soğuma.
- **Donanım ve sistem metadata**:
  - GPU / Sürücü: `Intel(R) Arc(TM) 140V GPU (16GB)` — ANGLE Direct3D11 (`vs_5_0 ps_5_0`, sürücü `32.0.101.8860`, WebGL etkin).
  - Tarayıcı / İşletim sistemi: Headed Google Chrome `158.0.8127.37`, Windows (`win32`), `Balanced` güç şeması (`381b4222-f694-41f0-9685-ff5bb260df2e`), mantıksal ekran `1440×900`, `nativeDpr: 2`, `60 Hz` yenileme.
  - **Erişilemeyen yerel donanım sayaçları (açık kayıt)**: Windows CIM performans sayaçları istemci ortamında erişim reddi verdiği için GPU/CPU saat frekansı, sıcaklık, TDP/güç ve donanım throttling bayrakları için yetkili yerel sayaç mevcut değildir; host CPU yüzdesi ve boş bellek Node `os` API ile ~1 Hz örneklenmiştir.
  - **Önemli güç gözlemi (`balanced-hd`)**: `balanced-hd` koşusundaki 4 adet 600 s oturumun tamamı `ac / %100` durumunda başlamış ve tamamlanmıştır; ancak 4. oturum bitip `pass` sonucu yazıldıktan hemen sonra bitiş güç denetiminde (`profile-runtime.cjs:1078`) AC bağlantısı kesildiği için betik çıkış kodu `1` vermiştir. Her 4 ham yakalama ve `performance-budget.cjs` değerlendirmesi korunmuştur.
- **Toplama yöntemi**: Zaman ağırlıklı ortalama FPS = toplam ölçülen render döngüsü çağrısı ÷ gerçek örnekleme süresi (sn). Tüm kareler ve kalite geçişleri toplamda yer alır; geçiş (`transition`) ve sabit gözlem (`steady`) dilimleri ayrıca raporlanır. `p50/p95/p99` en yakın sıra yüzdelikleri, `%1 düşük FPS` en yavaş `%1` kare aralıklarının ortalamasının tersidir.

---

## 4. Eşleştirilmiş Karşı-Dengeli A/B Performans Sonuçları

Tüm ham özetler [measurements.json](../artifacts/platform-phase-6.1/measurements.json) ve saniyelik CSV dosyalarında saklanır.

### 4.1 Ortak 600 s (`common-long`, `1920×1080`, 3 Karşı-Dengeli Çift)

| Grup & Sıra | Rol (Revizyon) | Kare Sayısı | Ort. FPS | Medyan FPS | Sabit / Geçiş FPS | p50 / p95 / p99 (ms) | %1 Düşük | >50 / >100 ms | CPU (ms) | Medyan Draw | Kaynak (Geo / Tex / Heap MB) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Çift 1 (`A→B`, `long-hd-first`) | Faz 5.2 (`fd3de50`) | 30.686 | 51,14 | 59,88 | 51,15 / 48,80 | 16,7 / 22,6 / 97,8 | 7,54 | 919 / 244 | 6,71 | 531 | 442→571 / 141→170 / 525,6 |
| Çift 1 (`A→B`, `long-hd-first`) | **Faz 6 (`6ddf00b`)** | **31.817** | **53,03** | **59,88** | **52,17 / 50,17** | **16,7 / 19,9 / 84,2** | **9,53** | 1.042 / **28** | 6,79 | 530 | 440→571 / 141→170 / 541,7 |
| Çift 2 (`B→A`, `long-hd-repeat` #1) | **Faz 6 (`6ddf00b`)** | **29.871** | **49,78** | **59,52** | **50,36 / 47,95** | **16,8 / 25,3 / 94,1** | **7,31** | **909 / 161** | **6,53** | 532 | 442→571 / 141→170 / 541,3 |
| Çift 2 (`B→A`, `long-hd-repeat` #1) | Faz 5.2 (`fd3de50`) | 25.051 | 41,75 | 58,82 | 39,19 / 37,21 | 17,0 / 65,7 / 106,7 | 6,61 | 1.668 / 446 | 9,12 | 535 | 437→571 / 141→170 / 538,1 |
| Çift 3 (`A→B`, `long-hd-repeat` #2) | Faz 5.2 (`fd3de50`) | 29.325 | 48,87 | 59,17 | 49,17 / 46,35 | 16,9 / 29,8 / 97,9 | 7,74 | 945 / 238 | 8,88 | 533 | 437→571 / 141→170 / 535,3 |
| Çift 3 (`A→B`, `long-hd-repeat` #2) | **Faz 6 (`6ddf00b`)** | **30.553** | **50,92** | **59,52** | **51,01 / 47,83** | **16,8 / 24,8 / 90,0** | **8,68** | 1.041 / **87** | **7,27** | 532 | 437→571 / 141→170 / 525,7 |

- **3 Çift Ortalaması**: Faz 5.2 **47,25 FPS** (`p95: 39,4 ms`, `>100 ms: 309`) vs Faz 6 **51,24 FPS** (`p95: 23,3 ms`, `>100 ms: 92`) — Faz 6 tüm üç karşı-dengeli çiftte referansı yakalamış veya geçmiştir (`long-hd-repeat` bütçe kararı: **`status: "pass"`**, `breaches: [[], []]`).
- **Termal/sistem değişkenliği kanıtı**: Çift 2'de referans `fd3de50` kendisi geçici olarak `41,75 FPS / p95 65,7 ms / cpu 9,12 ms` düşüşü yaşamıştır. Bu gözlem, entegre Intel Arc 140V dizüstü bilgisayarında uzun süreli AC yükleri altında uygulama kodundan bağımsız dönemsel sistem/güç dalgalanması olabildiğini doğrulamaktadır.
- **Grafikler**: [Çift 1 (A→B)](../artifacts/platform-phase-6.1/common-long-pair1.png) · [Çift 2 (B→A)](../artifacts/platform-phase-6.1/common-long-pair2.png) · [Çift 3 (A→B)](../artifacts/platform-phase-6.1/common-long-pair3.png).

### 4.2 Ortak 216 s (`common-short`, `1920×1080` ve `2250×958`, 2'şer Karşı-Dengeli Çift)

| Çözünürlük | Çift & Rol | Kare Sayısı | Ort. FPS | Medyan FPS | p50 / p95 / p99 (ms) | >50 / >100 ms | Medyan Draw | Bütçe Kararı |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1920×1080` | Run 1 Faz 5.2 (`A→B`) | 10.340 | 47,87 | 59,52 | 16,8 / 32,7 / 85,4 | 401 / 46 | 559 | — |
| `1920×1080` | Run 1 **Faz 6 (`A→B`)** | 10.854 | **50,25** | **59,88** | **16,7 / 23,5 / 93,6** | 364 / 70 | 554 | **`pass`** |
| `1920×1080` | Run 2 **Faz 6 (`B→A`)** | 10.733 | **49,68** | **59,52** | **16,8 / 28,8 / 85,2** | 418 / 34 | 554 | **`pass`** |
| `1920×1080` | Run 2 Faz 5.2 (`B→A`) | 9.906 | 45,86 | 59,52 | 16,8 / 51,1 / 90,0 | 507 / 51 | 559 | — |
| `2250×958` | Run 1 Faz 5.2 (`A→B`) | 9.863 | 45,66 | 59,52 | 16,8 / 47,3 / 91,9 | 469 / 59 | 629 | — |
| `2250×958` | Run 1 **Faz 6 (`A→B`)** | 10.041 | **46,48** | **59,52** | **16,8 / 46,2 / 90,9** | 478 / 59 | 627 | **`pass`** |
| `2250×958` | Run 2 **Faz 6 (`B→A`)** | 10.020 | **46,38** | **59,52** | **16,8 / 48,4 / 91,4** | 484 / 61 | 624 | **`pass`** |
| `2250×958` | Run 2 Faz 5.2 (`B→A`) | 9.884 | 45,76 | 59,52 | 16,8 / 45,2 / 98,8 | 443 / 84 | 628 | — |

Grafik: [Geniş ekran 2250×958](../artifacts/platform-phase-6.1/common-short-wide.png).

### 4.3 Sabit Balanced 600 s (`common-balanced`), D&G Açık 600 s (`full-vv`) ve İzleme Ek Yükü (`onset-trace` vs `onset-full`)

| Senaryo (`1920×1080`) | Rol | Kare Sayısı | Ort. FPS | Medyan FPS | p50 / p95 / p99 (ms) | >50 / >100 ms | CPU (ms) | Kaynak (Geo / Tex / Heap MB) | Karar |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| `balanced-hd` #1 (`A→B`) | Faz 5.2 | 33.884 | 56,47 | 59,88 | 16,7 / 24,2 / 32,2 | 119 / 16 | 6,69 | 442→571 / 141→170 / 518,8 | — |
| `balanced-hd` #1 (`A→B`) | **Faz 6** | 34.172 | **56,95** | **59,88** | **16,7 / 23,1 / 32,0** | 112 / 12 | 6,64 | 440→571 / 141→170 / 529,4 | **`pass`** |
| `balanced-hd` #2 (`B→A`) | **Faz 6** | 34.134 | **56,89** | **59,88** | **16,7 / 22,9 / 32,6** | 83 / 11 | 6,90 | 440→571 / 141→170 / 527,5 | **`pass`** |
| `balanced-hd` #2 (`B→A`) | Faz 5.2 | 34.817 | 58,03 | 59,88 | 16,7 / 21,1 / 28,2 | 66 / 11 | 10,52 | 440→571 / 141→170 / 528,9 | — |
| `full-vv-hd` (13 adım, D&G açık) | **Faz 6** | 29.627 | **49,38** | **59,52** | **16,8 / 26,7 / 114,3** | 795 / 332 | 6,27 | 442→571 / 141→170 / 524,1 | **`smoke` (0 ihlal)** |
| `onset-trace` (185 s, hafif + iz) | Faz 5.2 | 10.572 | 57,14 | 59,88 | 16,7 / 23,6 / 32,5 | 19 / 4 | 4,24 | 442→547 / 141→158 / 155,5 | 0 ihlal |
| `onset-trace` (185 s, hafif + iz) | **Faz 6** | 10.629 | **57,45** | **59,88** | **16,7 / 23,1 / 32,9** | 22 / 2 | 4,15 | 440→547 / 141→158 / 154,9 | 0 ihlal |
| `onset-full` (185 s, tam izleme) | Faz 5.2 | 10.407 | 56,25 | 59,88 | 16,7 / 25,9 / 37,1 | 37 / 12 | 4,19 | 443→547 / 141→158 / 146,5 | 0 ihlal |
| `onset-full` (185 s, tam izleme) | **Faz 6** | 10.588 | **57,23** | **59,88** | **16,7 / 23,5 / 33,2** | 18 / 2 | 4,40 | 440→547 / 141→158 / 149,7 | 0 ihlal |

- **Ölçüm ek yükü**: Tam enstrümantasyon (`onset-full`), hafif izli ölçüme (`onset-trace`) göre ortalama yalnızca `%0,4–1,6` FPS (`0,22–0,89 FPS`) ve `+0,4–2,3 ms` `p95` ek yük getirmiştir.
- **Chrome iz olay özeti** ([trace-summary.json](../artifacts/platform-phase-6.1/trace-summary.json)): 185 s `onset-trace` koşusunda ~5,28 milyon olay arasında Faz 5.2 vs Faz 6 birebir örtüşmektedir: `BeginFrame: 9.913 vs 9.941`, `DrawFrame: 9.440 vs 9.469`, `DirectRenderer::DrawFrame: 9.458 vs 9.481`, `DroppedFrame: 473 vs 471`, `V8.GCScavenger: 139 vs 138`, `V8.GCMarkCompactorSummary: 15 vs 15`.
- Grafik: [Sabit Balanced 600 s Çift 1](../artifacts/platform-phase-6.1/common-balanced-pair1.png).

---

## 5. Uygulama Kod Farkı ve Yaşam Döngüsü İncelemesi

`git diff fd3de50..6ddf00b -- client/src` incelemesi, Faz 6'nın `Scene.js`, `SpatialScene.js`, `Realism.js`, `AdaptiveResolution`, robot/işçi animasyonları, gölge haritaları veya SSE telemetri akışına **hiç dokunmadığını** doğruladı. Normal `/` rotasında D&G kapalıyken yalnızca `App.js` durum bayrağı, `Navbar.js` bağlantısı ve `DigitalTwin.js` içinde `vvAsset=` parametresi yoksa ilk satırda dönen tek bir `useEffect([sceneComplete])` bulunur. Tüm D&G modülleri (`Verification.js`, `vv/approved.json`, `vv/reports.js`) tembel yüklenir.

Ayrıca kullanıcının çalışma ağacında mevcut olan `DigitalGuide.js` içindeki `CopilotPanel` tembel yükleme (`React.lazy` + `copilot-workspace` chunk) iyileştirmesi korunmuş ve ilgili birim testi (`Navbar.test.js`) asenkron `Suspense` çözümünü bekleyecek şekilde güncellenmiştir.

---

## 6. React #185 İncelemesi (Durum: AÇIK / YENİDEN ÜRETİLEMEDİ)

- **Kod çözümü**: Kurulu React DOM `18.3.1` ve resmî kod çözücüye ([react.dev/errors/185](https://react.dev/errors/185)) göre `#185` *"Maximum update depth exceeded"* (iç içe durum güncelleme sınırı aşımı) hatasıdır.
- **Özgün kanıt**: `artifacts/platform-phase-6/browser-results.json` kaydında `664dd74` revizyonunda bir kez gözlendiği, ancak bileşen yığını ve tetikleyici olayın kaydedilmediği doğrulandı.
- **Statik inceleme & tekrarlı üretim stres denetimi**:
  - `Verification.js` yalnızca iki boş-bağımlılıklı (`[]`) `useEffect` içerir (`readLocalRuns` ve `dialog.showModal()`), senkron `setState` döngüsü içermez.
  - `scripts/vv/browser.cjs` içindeki yeni 3 turlu üretim stres denetimi (`PLATFORM_VV_STRESS_ROUNDS=3`: tekrarlı D&G diyalogu, Mühendislik, sentetik geçmiş, Sunum Modu, EN/TR dil değişimi ve Copilot sorguları) **0 hata** ile geçti ([browser-results.json](../artifacts/platform-phase-6.1/browser-results.json)).
- **Sınıflandırma**: Hata bu denemelerde yeniden üretilemediği için *"düzeltildi"* olarak kapatılmaz; özgün log, tekrar koşulları ve sıfır-hata stres kanıtlarıyla **AÇIK (`OPEN / UNREPRODUCED`)** olarak korunur.

---

## 7. Uygulanan Küçük Düzeltmeler

1. **Ortak senaryo ve ölçüm altyapısı (`c3cce2f`, `6817355`, `cf95fd0`)**: Sabit zaman dilimli `stability-scenario.json`, karşı-dengeli koşu zamanlayıcısı, sabit Balanced uzun-kare sayımı, 1 sn CSV/özet ve grafik betikleri.
2. **Özel `BUILD_PATH` SPA rota kopyası (`client/package.json`)**: `postbuild` betiği sabit `build/` yerine `process.env.BUILD_PATH || 'build'` kullanacak şekilde düzeltildi; böylece yalıtılmış regresyon derlemelerinde `/docs/`, `/vr/`, `/vv/` ve `404.html` rotaları eksiksiz üretilir.
3. **Büyük Chrome izleri için akışlı çözümleyici (`scripts/stability-trace.cjs`)**: `512 MB` V8 string sınırını aşan 185 s `.trace.json.gz` izlerini `readline` + `createGunzip` ile satır bazlı okuyup depo-göreli yollarla özetleyecek şekilde güncellendi.
4. **Kullanıcı `DigitalGuide.js` tembel yükleme uyumu (`client/src/components/Navbar.test.js`)**: Kullanıcının `CopilotPanel` `React.lazy` düzenlemesi korunarak ilk sohbet açılışında asenkron chunk çözümünü bekleyen tek satırlık `await act(...)` eklendi.

---

## 8. Doğrulama Bütünlüğü, Testler ve Kısıtlar

- **Otomatik testler** ([automated-results.json](../artifacts/platform-phase-6.1/automated-results.json)): **155 / 155 GEÇTİ** (`99` client Jest + `8` API + `48` scripts/guide/copilot/motion/cable-chain/budget/V&V, `0` hata, `0` atlama), `verify_cell_fit.mjs` ve `verify_palette.mjs` geçti, `CI=true` üretim derlemesi sıfır uyarıyla tamamlandı.
- **Tarayıcı ve WebXR regresyonları** ([browser-results.json](../artifacts/platform-phase-6.1/browser-results.json)): Masaüstü (`spatial phase5`), Mobil (`mobile phase5`), WebXR emülatörü (`xr spatial phase5` — Quest 3 IWER, fiziksel başlık değil), D&G (`vv`) ve 3 turlu React #185 stres (`vv-stress`) tümü **0 hata** ile geçti.
- **Korunan Faz 6 sınıflandırmaları**:
  - CAD & kablo zinciri: fiziksel açıklık açısından **`INCONCLUSIVE`** olarak korunur (statik ağda 16, CPU-katlı ve GLSL ağlarında 22'şer kesişim; CPU–GLSL tepe farkı Intel Arc'ta `0,00812 mm`, SwiftShader'da `0,05513 mm`, deney toleransı `0,01 mm`). Geometri veya eşikler değiştirilmedi.
  - Bekleyen / engelli fiziksel geçerlemeler: fiziksel robot telemetrisi, fiziksel TCP kalibrasyonu, fiziksel VR başlık testi, yetkili kaynak CAD, üretim geçmişi, canlı LLM çıkarımı ve **kullanıcı cihazında el ile sürüm kabulü**.

---

## 9. Yeniden Yürütme ve Geri Dönüş

```powershell
# 1. Eşleştirilmiş 600 s karşı-dengeli çiftler
node scripts/profile-runtime.cjs --preset common-long --size 1920x1080 --runs 2 --reverse-order --build client/build --build-revision 6ddf00b --reference-build .tmp/phase6/source52/client/build --reference-revision fd3de50 --require-ac --require-baseline --output .tmp/phase61/long-hd-repeat
# 2. Özet, iz sayımı ve otomatik testler
node scripts/stability-summary.cjs
node scripts/stability-trace.cjs .tmp/phase61/onset-trace/1920x1080-common-onset-1.trace.json.gz .tmp/phase61/onset-trace/reference/1920x1080-common-onset-1.trace.json.gz
node scripts/vv/verify.mjs
```

**Geri dönüş (Rollback)**: Uygulama ve kanıt geçmişi yerel commit'lerde korunur. Gerektiğinde Faz 6 başlangıcına veya Faz 5.2 RC etiketine temiz, ayrık bir worktree ile dönülebilir:

```powershell
git worktree add ../.rollback-52 phase-5.2-rc.1
# veya Faz 6 adayına dönmek için:
git worktree add ../.rollback-6 6ddf00b
```
