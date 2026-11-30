# MATISSE Faz 6 — Doğrulama ve Geçerleme

## Kapsam ve başlangıç

`platform/verification-validation` dalı, yerel `phase-5.2-rc.1` etiketinin işaret ettiği `fd3de50` revizyonundan açıldı. Aday etiket ve önceki fazların test, CAD ve Chrome artefaktları incelendi. Başlangıçta 95 istemci, 8 API ve 36 betik testi olmak üzere 139 test geçti. Faz 5.2 el ile kullanıcı kabulü bekliyor. [Faz 5.2 doğrulama raporu](../artifacts/platform-phase-5.2/validation-report.md)

Doğrulama yazılımın veya matematiksel modelin tanımlı ölçütleri karşılayıp karşılamadığını denetler. Geçerleme, temsilin belirli kullanım amacına uygunluğunu bağımsız kanıtla değerlendirir. MATISSE, yazılım, tarayıcı, sentetik deney, model hesabı, çevrimdışı CAD, donanım GPU, XR emülatörü, fiziksel başlık, fiziksel robot ve uzman incelemesini ayrı ayrı kaydeder.

## Mimari

```mermaid
flowchart LR
    F["Fabrika ve mevcut WebGL sahnesi"]
    V["İsteğe bağlı D&G merkezi (/vv)"]
    M["Sürümlü gereksinim ve kanıt manifestleri"]
    X["Yalıtılmış sentetik test ve yerel karşılaştırma"]
    A["Yerel yürütme kaydı"]
    P["İzin listeli Copilot araçları"]
    O["Çevrimdışı doğrulama betikleri"]
    R["CSV, JSON ve Markdown"]
    G["Yerel kanıt doğrulama ve onaylı yayın"]
    F -->|"Açık kullanıcı seçimi"| V
    V -->|"Kayıtlı varlık ve model koordinatları"| F
    M --> V
    M --> P
    V --> X
    X --> A
    V --> R
    O --> G
    G --> M
```

`/vv/` fabrika sahnesini yüklemez. Fabrika içindeki bağlantı, aynı bileşeni isteğe bağlı bir diyalog olarak açar. WebGL sahnesi tek kalır. D&G hesapları sahnenin kare döngüsüne girmez. D&G varlık bağlantıları kayıtlı varlığa, koordinat eksenlerine ve gerektiğinde mevcut Geçmiş analitiğine gider. Model TCP yolu Geçmiş ekranındaki kaynağı belirtilmiş veriden üretilir. Fiziksel nokta işaretleri için onaylı, çerçevesi eşleştirilmiş ölçümler gerekir.

## Başvuru ilkeleri

Kamuya açık kapsam özetleri ve referans uygulamalar 30 Kasım 2026 tarihinde incelendi. Adlandırılan ilkeler proje tercihlerini açıklar. Sertifika, standart uygunluğu veya makine güvenliği onayı verilmez.

| Başvuru | Benimsenen ilke ve kapsam sınırı |
| --- | --- |
| ISO 23247-1:2021 | Üretim öğesi, dijital temsil ve gözlem kaynağı ayrı tanımlanır. Standartla uçtan uca veri alışverişi değerlendirmesi yapılmadı. [ISO 23247-1](https://committee.iso.org/standard/75066.html?browse=ics) |
| ISO/IEC/IEEE 15288:2023 | Yaşam döngüsünde gereksinim, revizyon ve kanıt ilişkisi korunur. Kurumsal süreç denetimi kapsam dışıdır. [ISO 15288](https://www.iso.org/standard/81702.html) |
| ISO/IEC/IEEE 29119-2:2021 | Senaryo, ortam, kabul ölçütü ve yürütme ayrı kaydedilir. Resmî süreç uygunluğu değerlendirilmedi. [ISO 29119-2](https://www.iso.org/standard/79428.html) |
| ISO/IEC 25010:2023 | İşlev, performans, güvenilirlik ve kullanılabilirlik özelliklerine ayrı ölçüt uygulanır. Birleşik ürün kalite puanı hesaplanmaz. [ISO 25010](https://www.iso.org/standard/78176.html) |
| ISO/IEC/IEEE 29148:2018 | Kimlik, kaynak ve kabul ölçütü ile izlenebilir kayıt tutulur. Gelecek çalışma önerileri mevcut gereksinimlerden ayrı işaretlenir. [ISO 29148](https://www.iso.org/standard/72089.html) |
| ASME V&V 10-2019 (R2025), V&V 20-2009 (R2021) | Model denetimi, nicel fark ve ölçüm belirsizliği ayrılır. Katı mekaniği, akışkanlar ve ısı transferi geçerleme çalışmaları kapsam dışıdır. [V&V 10](https://www.asme.org/codes-standards/find-codes-standards/standard-for-verification-and-validation-in-computational-solid-mechanics/2019), [V&V 20](https://www.asme.org/codes-standards/find-codes-standards/standard-for-verification-and-validation-in-computational-fluid-dynamics-and-heat-transfer) |
| FMI 3.0.2 ve SSP 2.0.1 | Model, parametreler, ortam ve deney ayarları bağımsız tanımlanır. FMU çalıştırma, ortak simülasyon ve SSP paket alışverişi yapılmadı. [FMI 3.0.2](https://fmi-standard.org/docs/3.0.2/), [SSP 2.0.1](https://ssp-standard.org/docs/2.0.1/) |
| NIST üretim dijital ikizi araştırması | Kanıt kökeni ve belirsizlikle sınırlandırılmış çıkarım benimsenir. NIST test yatağı çalıştırılmadı. [NIST Digital Twins for Advanced Manufacturing](https://www.nist.gov/programs-projects/digital-twins-advanced-manufacturing) |
| NASA-STD-7009B | Model güvenilirliği kullanım amacı ve kanıt kapsamıyla ilişkilendirilir. NASA kabul ve akreditasyon süreçleri kapsam dışıdır. [NASA-STD-7009B](https://standards.nasa.gov/standard/NASA/NASA-STD-7009) |
| ROS 2 Jazzy ve Gazebo Sim 10 | Yaşam döngüsü, fikstür ve başlangıç/son durum denetimleri örnek alındı. ROS 2 veya Gazebo çalışma zamanı eklenmedi. [ROS 2 launch_testing](https://github.com/ros2/launch/tree/jazzy/launch_testing), [Gazebo Sim TestFixture](https://gazebosim.org/api/sim/10/classgz_1_1sim_1_1TestFixture.html) |
| IEEE araştırma tekrarlanabilirliği | Yöntem, veri, sürüm ve ortam kaydedilir. Bağımsız tekrar, yayın rozeti ve harici veri paylaşımı kapsam dışıdır. [IEEE Author Center](https://journals.ieeeauthorcenter.ieee.org/create-your-ieee-journal-article/research-reproducibility/) |

## Gereksinimler, deneyler ve kanıt

- `client/src/vv/catalog.json` gereksinim, test vakası, deney tasarımı, bulgu ve kısıt kayıtlarını içerir. `approved.json` yalnızca onaylanmış kanıt üstverisini taşır.
- İzlenebilirlik matrisi durum, varlık, bileşen, vaka, kanıt ve revizyon eşlemelerini gösterir. Arama, eksik kanıt filtresi ve CSV dışa aktarımı bulunur.
- Eşlenen gereksinimlerin paydası kayıtlı gereksinimlerdir. Yürütülen ve geçen doğrulamanın paydası doğrulama vakası bulunan gereksinimlerdir. Yeterli kanıt ve bekleyen fiziksel geçerlemenin paydası, uygulanabilir geçerleme vakası bulunan gereksinimlerdir. Bir gereksinimin geçmesi için ilgili sınıftaki uygulanabilir vakalar geçmelidir.
- Yürütme kayıtları kesin Git kimliği, model ve kilit dosyası özetleri, fikstür özeti, komut, tekrar sayısı ve kaydedilebilen ortamı taşır. Arşivde kesin UTC saati yoksa alan boş bırakılır. Eski revizyona bağlı kayıtlar geçmişte görünür.
- Yerel deneyler cihazda ayrı anahtarlarla eklenir. SHA-256 değişiklik algılar. Onaylı metin dosyaları UTF-8 ve LF satır sonlarıyla özetlenir. İkili ölçüm artefaktlarında baytlar olduğu gibi özetlenir. Yerel kayıt veya özet, bağımsız güvenilir zaman damgası, değişmez depolama ya da inkâr edilemezlik sağlamaz.

[Kanıt envanteri](../artifacts/platform-phase-6/evidence-inventory.json) · [Deney yürütme kayıtları](../artifacts/platform-phase-6/experiment-runs.json)

## Telemetri ve fiziksel karşılaştırma

Sentetik kip açıkça etkinleştirilir ve sonuçlar `SYNTHETIC TEST DATA` olarak işaretlenir. Sabit saat kullanan deney, üretim ayrıştırma, güncellik, kayıt içe aktarma ve tekrar boşluğu işlevlerini kendi verileriyle çağırır. Akış durumları yerelde üretilir. Uygulamanın SSE ve MongoDB bağlantılarına yazılmaz. Kesinti/yeniden bağlanma ve tarayıcı arayüzü davranışları ayrıca tarayıcı fixture’larında sınanır.

Sürüm 1 karşılaştırma sözleşmesi ortak çerçeve ve birim, ölçüm ve model zamanları, kalibrasyon kimliği ve zamanı, belirsizlik, beklenen çift sayısı, veri kökeni ve kanıt kimliği ister. Eksik çiftler örnek kapsamını düşürür ve hata ortalamalarına girmez. Ortalama mutlak hata, RMSE, en büyük mutlak hata ve zaman farkı raporlanır. Dosyanın fiziksel kaynak beyanı kullanıcı girdisidir. Bağımsız inceleme gelene kadar fiziksel durum `BLOCKED` kalır.

[14 sentetik vaka sonucu](../artifacts/platform-phase-6/synthetic-telemetry.json)

## Kinematik, görüntüleme ağı ve kablo zinciri

- UR10e’nin altı ekleminin sırası, yerel eksen işaretleri ve eklem ötelemeleri depodaki Xacro ile karşılaştırıldı. Kawasaki için kayıtlı görselleştirme hiyerarşisi ve belgelenen eksen yönleri kullanıldı. Sahnede Y yukarıdır, ROS dönüşümü X ekseni etrafında uygulanır, ray `-Z` boyunca ilerler. Açılar derece, konumlar metredir. Her robotta dokuz poz, Three.js sahnesi, mevcut TCP projektörü ve bağımsız skaler dönüşüm hesabıyla karşılaştırıldı. Tolerans 0,001 mm idi. Sonuçlar kullanılan model için geçerlidir. [TCP sonuçları](../artifacts/platform-phase-6/kinematics.json)
- Otobüs ve iki zincirin `lo`/ `vr` ağları `hi` referansıyla karşılaştırıldı. Özetler kimlik, SHA-256, metre cinsinden sınırlar, düğüm dönüşümleri, yüz sayısı, varsa normal ve malzeme bilgilerini içerir. Her yönde en çok 96 sabit aralıklı köşe üzerinden en yakın üçgen yüzey ölçüldü. Bu örnekleme alan bakımından düzgün değildir ve tam yüzeyin azami farkını sınırlamaz. Yetkili kaynak CAD ve tolerans eşleştirmesi eksiktir. [Görüntüleme ağı karşılaştırması](../artifacts/platform-phase-6/mesh-fidelity.json)
- Faz 4 taramasındaki 16 statik temas yeniden üretildi. Çevrimdışı sahne statik `axis1_chain` ağını kullanırken çalıştırılan WebGL malzemesi pozisyonları U-katlama ile değiştirir. Aynı araba pozlarında `lo` ağının köşelerine bağımsız CPU katlaması uygulandı. 20 mm taramada 22 katlanmış vaka eşik içinde kaldı. Yakalama noktalarının eksen doğrultusundaki uyumu yaklaşık kayan nokta hassasiyetindeydi. Sonuç, statik ve katlanmış geometrinin farklı olduğunu destekler ve temas incelemesini açık bırakır. Gerçek zincir geometrisi, yetkili fiziksel ölçüm ve daha geniş model durumları gereklidir. [Kablo zinciri sonuçları](../artifacts/platform-phase-6/cable-chain.json)

## Yeniden yürütme

```powershell
node scripts/vv/verify.mjs
node scripts/vv/synthetic-telemetry.mjs
node scripts/vv/kinematics.mjs
node scripts/vv/mesh-fidelity.mjs
node scripts/vv/cable-chain.mjs
$env:CI = 'true'
npm.cmd --prefix client run build
python -m http.server 4176 --bind 127.0.0.1 --directory client/build
```

Diğer kabukta `PLATFORM_ORIGIN=http://127.0.0.1:4176` ve kurulu Playwright/Chrome yollarını ayarlayın. `node scripts/vv/browser.cjs` D&G arayüzünü denetler. Mevcut tarayıcı, mobil ve XR komutları Faz 5.2 kılavuzunda yer alır.

```powershell
node scripts/profile-runtime.cjs --preset desktop --baseline .tmp/phase52/repeat-desktop-set --require-baseline
node scripts/profile-runtime.cjs --preset vv-workflows --baseline .tmp/phase52/repeat-desktop-set --require-baseline
node scripts/profile-runtime.cjs --preset engineering
node scripts/profile-runtime.cjs --preset replay
node scripts/profile-runtime.cjs --preset copilot
node scripts/profile-runtime.cjs --preset walking
node scripts/profile-runtime.cjs --preset extended --size 1920x1080
```

Yeni `vv-workflows` ölçümü açılış kamerasını, kaliteyi, süreyi ve çiziciyi korur. Bağımsız değişken, D&G diyaloğunun açık olması ve gereksinim filtresi, kanıt detayı ve rapor üretiminin çalıştırılmasıdır. Masaüstü referansı için Phase 5.2 ölçümleri kullanılır. Ham referans yoksa aynı donanımda `fd3de50` derlenerek referans yeniden alınabilir. Arşivlenmiş 5.1/5.2 değerleri aynı ölçümleri yeniden çalıştırmadan okunabilir. WebGL çizim aralığı, GPU yürütme süresi ve ekran sunum hızı farklı metriklerdir.

## Güvenlik ve açık fiziksel geçerleme

D&G kendiliğinden test başlatmaz ve komut veya sorgu yürütme uç noktası eklemez. Copilot cevapları izin listeli, salt okunur araçlardan gelir. Dosya seçici yerel ve boyut/sözleşme sınırlıdır. Özel dizinler, kimlik bilgileri, ham CAD ve yayınlanmamış kayıtlar yeni istemci kanıt paketinde yer almaz. Git dosyası referansı, internetten dosya çekmek için kullanılan bir adres değildir.

Üretim geçmişi, bağımsız robot telemetrisi, fiziksel TCP kalibrasyonu, fiziksel Meta Quest, yetkili kaynak CAD, gerçek LLM çıkarımı ve kullanıcının Faz 5.2 kabulü açık durumdadır. Her kısıtın kanıtı, gereken harici girdi ve kapanış ölçütü D&G Merkezi’nde görülür.

## Geri dönüş

Yerel Phase 5.2 etiketinde ayrı çalışma ağacı açın. Etiket ve Phase 6 geçmişi korunur.

```powershell
git worktree add --detach ../ESOGU-MonitoringTool-phase52 phase-5.2-rc.1
npm.cmd --prefix ../ESOGU-MonitoringTool-phase52/client ci
npm.cmd --prefix ../ESOGU-MonitoringTool-phase52/client run build
```
