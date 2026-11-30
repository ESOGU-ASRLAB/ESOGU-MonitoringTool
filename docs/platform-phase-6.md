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
- İki gantry arabasının 11’er pozunda `lo` görüntüleme ağları, zincirden arabaya dünya matrisleri ve aynı katlama parametreleri kullanıldı. BVH dar fazı statik modelde 16 üçgen yüzey kesişimi ve 20 mm tarama penceresinin dışında 6 vaka buldu. CPU ile katlanan ağ ve WebGL2’de çalıştırılan üretim GLSL fonksiyonu 22 pozun tamamında üçgen yüzey kesişimi verdi. Pozlar örneklendi ve her pozda üçgenler üzerinde dar faz çalıştı. Tarama penceresi dışında kesin uzaklık hesaplanmadı. [İlk kablo zinciri çıktısı](../artifacts/platform-phase-6/cable-chain.json) · [Poz bazında sınıflandırma ve GLSL](../artifacts/platform-phase-6/cable-chain-classified.json)
- Aynı ağlar ve GLSL özetiyle CPU–GLSL azami köşe farkı SwiftShader’da 0,05513 mm, Intel Arc 140V ANGLE D3D11’de 0,00812 mm oldu. Deney toleransı 0,01 mm. İki çizici de 22/22 pozda CPU ile aynı yüzey sınıfını verdi. Sayısal fark çiziciye bağlı olarak değişti. Bulgudaki fiziksel açıklık durumu `INCONCLUSIVE` ve yetkili geometri, toleranslar ile kurulum ölçümleri bekleniyor. [Intel Arc donanım tekrarı](../artifacts/platform-phase-6/cable-chain-hardware.json)

TCP azami farkları UR10e için 5,09 × 10⁻¹³ mm ve Kawasaki için 5,44 × 10⁻¹³ mm. Yönlü ağ örneklerindeki en büyük sapma, otobüs gövdesi `hi` → `vr` yönünde 156,90 mm, ters yönde 0,52 mm oldu. Bu ölçümler görüntüleme kademesi ve örnek yönüyle birlikte kaydedilir.

## Yeniden yürütme

```powershell
node scripts/vv/verify.mjs
node scripts/vv/synthetic-telemetry.mjs
node scripts/vv/kinematics.mjs
node scripts/vv/mesh-fidelity.mjs
node scripts/vv/cable-chain.mjs --shader
node scripts/vv/cable-chain.mjs --shader-hardware
$env:CI = 'true'
npm.cmd --prefix client run build
python -m http.server 4176 --bind 127.0.0.1 --directory client/build
```

Diğer kabukta `PLATFORM_ORIGIN=http://127.0.0.1:4176` ve kurulu Playwright/Chrome yollarını ayarlayın. `node scripts/vv/browser.cjs` D&G arayüzünü denetler. Mevcut tarayıcı, mobil ve XR komutları Faz 5.2 kılavuzunda yer alır.

```powershell
node scripts/profile-runtime.cjs --preset desktop --reference-build ../ESOGU-MonitoringTool-phase52/client/build --require-ac --require-baseline --runs 2 --output .tmp/phase6/ac-interleaved
node scripts/profile-runtime.cjs --preset vv-workflows --baseline .tmp/phase6/ac-interleaved --require-ac --require-baseline
node scripts/profile-runtime.cjs --preset extended --size 1920x1080 --build ../ESOGU-MonitoringTool-phase52/client/build --require-ac --output .tmp/phase6/ac-extended-reference
node scripts/profile-runtime.cjs --preset extended-vv --size 1920x1080 --baseline .tmp/phase6/ac-extended-reference --require-ac
```

Faz 5.2 referans derlemesi `fd3de50` kaynaklarıyla ayrı dizinde tutuldu. Karşılaştırma bir görünür Chrome oturumunda referans → aday → aday → referans sırasını her görünüm boyutunda yeniden başlattı. Her ölçüm ayrı tarayıcı bağlamında, normal `/` adresinde, tam fabrika yüklendikten sonra 30 saniye sürdü. `--require-ac` güç kaynağını her ölçümden önce ve işlemin sonunda doğrular. Güç şeması, AC güç kipi, pil durumu, süreç sayıları, Chrome, çizici, WebGL hızlandırma durumu, ekran yenileme tahmini, DPR ve gerçek çizim tamponu kaydedilir.

Yeni `vv-workflows` ölçümü açılış kamerasını, kaliteyi, süreyi ve çiziciyi korur. Bağımsız değişken D&G diyaloğu ile gereksinim filtresi, izlenebilirlik, kanıt detayı ve rapor üretimidir. Kısa tanı koşulları `vv-closed`, `vv-overview`, `vv-requirements`, `vv-traceability`, `vv-evidence`, `vv-reports` ve `vv-copilot` ile ayrı ayrı ölçülür. `extended-vv` önceki 12 adımı aynı sırada tamamlar ve kalite Balanced’a döndükten sonra D&G etkileşimini ekler. WebGL çizim aralığı, GPU yürütme süresi ve ekran sunum hızı farklı metriklerdir.

## AC güçte eşleştirilmiş masaüstü ölçümü

Chrome 158.0.8127.37, Intel Arc 140V, ANGLE Direct3D11, 32.0.101.8860 sürücüsü, WebGL donanım hızlandırması, 60 Hz tahmini ve yerel DPR 2 kullanıldı. Windows şeması Balanced, AC güç kipi varsayılandı. Pil şarj olurken yüzde 28–32 aralığındaydı. Her iki derlemede Balanced uyarlamalı ölçekleme sonunda DPR 0,70’e indi. Arka plan Chrome, Edge, Node ve Python süreçleri sayıldı. Makine tamamen yalıtılmadı ve arka plan GPU çekişinin kaynağı doğrulanmadı.

| CSS görünüm alanı | Gerçek WebGL tamponu | Faz 5.2 ortalama FPS | Faz 6 ortalama FPS | Faz 5.2 p95 | Faz 6 p95 | Bağıl bütçe |
| --- | --- | --- | --- | --- | --- | --- |
| 1920×1080 | 1344×756 | 35,65 ve 34,41 | 34,45 ve 34,63 | 44,6–45,3 ms | 45,2–45,3 ms | Geçti |
| 2250×958 | 1575×670 | 32,01 ve 33,41 | 33,34 ve 33,60 | 48,0–52,2 ms | 46,1–47,8 ms | Geçti |

Bu eşleştirme Faz 6’ya özgü bir yavaşlama göstermedi. Önceki pil koşusundaki 1080p örnekleri 34,05–34,94 FPS ölçtü. Eşleştirilmiş AC koşusunda referans derleme de düşük mutlak FPS verdi. Arşivdeki yüksek FPS düzeyinin neden yeniden üretilemediği açık kaldı. Her iki derlemede iki Canvas React commit’i ve benzer gölge çağrısı dağılımı gözlendi. D&G modül işareti kapalı koşulda oluşmadı.

### Bağımsız D&G ölçümleri

1920×1080, Balanced, AC güç ve tam fabrika sahnesinde her durum 12 saniye ölçüldü. Her satırda iki Canvas commit’i, 473 geometri, 145 doku ve p95’te 275 gölge çizim çağrısı kaydedildi.

| Durum | Ortalama FPS | Ortanca FPS | Kare süresi p50 / p95 / p99 (ms) | 100 ms üzeri kare | Ana iş parçacığında uzun iş |
| --- | --- | --- | --- | --- | --- |
| Kapalı | 30,88 | 33,90 | 29,5 / 45,5 / 124,5 | 6 | 1 |
| Genel bakış | 30,44 | 34,13 | 29,3 / 54,8 / 139,7 | 5 | 3 |
| Gereksinim filtresi | 31,38 | 35,46 | 28,2 / 52,4 / 127,3 | 7 | 3 |
| İzlenebilirlik | 30,86 | 34,97 | 28,6 / 50,9 / 135,2 | 7 | 2 |
| Kanıt tarama | 31,04 | 34,36 | 29,1 / 50,9 / 128,1 | 7 | 1 |
| Rapor üretimi | 32,66 | 36,23 | 27,6 / 51,3 / 119,0 | 7 | 4 |
| D&G Copilot sorgusu | 32,02 | 35,97 | 27,8 / 48,7 / 127,8 | 5 | 2 |

Genel bakış ve gereksinim filtresinde p95, gereksinim, izlenebilirlik, kanıt ve rapor koşullarında 100 ms üzeri kare sıklığı tek örnekli sınırı aştı. Bu kısa tanı örneklerinin bütçe durumu `provisional` olarak saklanır. Çizim çağrısı ve GPU süreleri dahil ölçümler ayrı kaydedildi. [Aday performans kayıtları](../artifacts/platform-phase-6/candidate-performance.json)

Birleşik D&G akışı, her çözünürlükte iki 30 saniyelik örnekle kapalı Faz 6 örneklerine karşı bütçeyi geçti. 1920×1080’de 32,98 ve 35,55 FPS ile 47,0 ve 42,9 ms p95 ölçüldü. 2250×958’de 33,78 ve 33,60 FPS ile 45,1 ve 46,2 ms p95 ölçüldü. Dört koşuda da Canvas iki React commit’i kaydetti.

### İlk on dakikalık koşu

AC gücünde 600 saniyelik ilk aday örneği 24,72 FPS, 93,2 ms p95 ve 198,8 ms p99 ölçtü. D&G akışı 16,82 FPS, hemen öncesindeki Balanced evresi 16,85 FPS verdi. Yürüyüş, mühendislik, geçmiş, tur ve üç kalite geçişi tamamlandı. Çevrimdışı Copilot yanıtı görüntülendi ve kaynak zamanlamasına dayanan test denetimi zaman aşımına uğradı. Test sürücüsü HTTP yanıtını doğrudan izleyecek şekilde güncellendi. İlk yakalamanın karşılaştırma sonucu `invalid` olarak korunur.

Arşivdeki Faz 5.2 oturumu 51,12 FPS ve 28,1 ms p95 ölçtü. Tarayıcı, ekran ve sürücü kimlikleri eşleşir. Arşivde güç kipi ve arka plan iş yükü kaydı eksiktir. Aday 665, arşiv 264 adet 100 ms üzeri kare kaydetti. İki koşu da 571 geometri, 170 doku ve 63 programla sona erdi. Bunlar uzun oturum performans kabulünü açık tutar.

### Yeni AC referansı ve aday tekrarı

| 1920×1080, 600 saniye | Faz 5.2 AC | Faz 6 AC |
| --- | ---: | ---: |
| Ortalama / ortanca FPS | 48,76 / 59,17 | 26,08 / 32,89 |
| Kare süresi p50 / p95 / p99 (ms) | 16,9 / 26,1 / 122,4 | 30,4 / 85,0 / 201,2 |
| Ortanca GPU süresi (ms) | 15,67 | 26,99 |
| 100 ms üzeri kare, kalite döngüsünün dışında / dakika | 0,91 | 26,88 |
| Ana iş parçacığında uzun iş / Canvas commit | 21 / 73 | 53 / 78 |
| Son çizim tamponu | 1920×1080 | 1344×756 |
| Tamamlanan iş akışı | 12/12 | 13/13 |

İki çalışma aynı Chrome, GPU, sürücü, Windows Balanced AC şeması ve görünüm alanını kullandı. Pil başlangıçta sırasıyla %61 ve %69, Chrome süreç sayısı 16 ve 18 idi. Ölçümler art arda yapıldı. Her iki çalışmanın son bölümünde 571 geometri, 170 doku ve 63 program sabit kaldı. Üç pencerenin bellek tabanları sürekli artış sınırını aşmadı.

Aday, eşleşen AC referansına göre ortalama FPS’de %46,5 geride kaldı. Mühendislik 49,31 → 9,37 FPS, geçmiş 57,84 → 22,42 FPS verdi. D&G modülü adayda ancak 463,6. saniyede yüklendi. En büyük farklar bu yüklemeden önce oluştu. Tek yeni eşleşmiş referansla Faz 5.2 bütçe aracı sonucu `provisional` olarak sınıflandırdı. Performans kabulü açık kalır.

1920×1080’de iki derlemeyi dönüşümlü çalıştıran yalıtılmış mühendislik tekrarı 30 saniyelik bağıl bütçeyi geçti. Faz 5.2, 17,05 ve 17,76 FPS, Faz 6 ise 19,18 ve 19,69 FPS ölçtü. p95 sırasıyla 70,1–77,1 ms ve 61,4–61,9 ms aralığındaydı. Dört örnek de 1344×756 çizim tamponunda tamamlandı. İlk denemede referansın ölçüm noktaları kabul edilmedi ve geçersiz eşleşme kaydı korundu. Yalıtılmış senaryoda uzun oturum farkı yeniden oluşmadı. Uzun oturumun nedeni belirlenemedi. [Faz 5.2 ham AC örneği](../artifacts/platform-phase-6/perf-extended-reference-1920x1080-extended-1.json.gz) · [Faz 6 ham AC örneği](../artifacts/platform-phase-6/perf-extended-vv-repeat-1920x1080-extended-vv-1.json.gz)

## Uygulama envanteri

| Alan | Dosyalar |
| --- | --- |
| Doğrudan `/vv/` rotası ve fabrika diyaloğu | `client/src/App.js`, `client/src/pages/Verification.*`, `DigitalTwin.js`, `Documentation.js`, `client/src/components/Navbar.js` |
| Gereksinimler, vakalar, deneyler, kanıt ve raporlar | `client/src/vv/catalog.json`, `approved.json`, `model.js`, `registry.js`, `localRuns.js`, `reports.js` |
| Sentetik deney, tekrar kaydı sözleşmesi ve fiziksel-dijital karşılaştırma | `client/src/vv/faults.js`, `comparison.js`, `client/src/components/history/{historyAdapter,recorder,recordingFile}.js` |
| Çevrimdışı, iki dilli Copilot | `client/src/vv/copilot.js`, `client/src/components/copilot/{CopilotPanel,copilotEngine,toolRegistry}.js`, `client/public/assets/copilot/docs-index.json` |
| Tekrarlanabilir kanıt ve regresyon | `scripts/vv/`, `scripts/profile-runtime.cjs`, `scripts/performance-budget.*`, `artifacts/platform-phase-6/` |

Tam dosya listesi için `git diff --name-status fd3de50..HEAD` kullanılabilir.

## Yazılım, tarayıcı ve kanıt bütünlüğü

Son otomatik koşuda 99 istemci, 8 API ve 45 betik testi olmak üzere 152 test geçti. Başarısız veya atlanan test yok. Faz 5.2’nin 139 testi korundu. Yerleşim ve palet denetimleri ayrıca geçti. [Otomatik sonuçlar](../artifacts/platform-phase-6/automated-results.json)

Sentetik telemetri, TCP ve görüntüleme ağı sonuçları ilk Faz 6 revizyonunda üretildi. Yayın aracı, ilgili fikstür ve kod özetlerini karşılaştırarak bunları aday kaydına taşıdı. İlk gözlemlerin zaman damgaları ve revizyonu saklanır. Donanım ölçümlerinde `f25bd6e`, tarayıcı işlev ve sürüm değerlendirmesinde `664dd74` kaynak revizyonu kullanıldı. Dosya bütünlüğü `node scripts/vv/publish.mjs --revision=664dd74 --benchmark-revision=f25bd6e --verify` komutuyla yeniden denetlenebilir. [Kanıt envanteri](../artifacts/platform-phase-6/evidence-inventory.json) · [Deney kayıtları](../artifacts/platform-phase-6/experiment-runs.json) · [Güvenlik incelemesi](../artifacts/platform-phase-6/security-review.md)

D&G tarayıcı tekrarı isteğe bağlı yükleme, filtreler, CSV, yerel sentetik vaka, örnek kinematik karşılaştırma, Markdown/JSON, Copilot ve Türkçe mobil gezinmeyi denetledi. İlk aday koşuları çevrimdışı Copilot yönlendirmesi, tireli kanıt kimliği ve bir React #185 sayfa hatası kaydetti. Yönlendirme ve kimlik ayrıştırması düzeltildi. React hatası aynı üretim derlemesinin temiz tekrarında yeniden oluşmadı.

Üretim derlemesi, masaüstü, mobil, D&G ve Meta Quest 3 IWER emülatör denetimleri geçti. Masaüstü tekrarı, iki yerel kaynak isteği reddedildikten sonra yeni loopback sunucusunda tamamlandı. [Tarayıcı sonuçları](../artifacts/platform-phase-6/browser-results.json) · [WebXR emülatör kanıtı](../artifacts/platform-phase-6/webxr-results.json) · [Masaüstü D&G](../artifacts/platform-phase-6/desktop.png) · [Mobil D&G](../artifacts/platform-phase-6/mobile.png)

Örnek dışa aktarımlar ve çevrimdışı Copilot yanıtları aynı işlevsel tarayıcı koşusundan kaydedildi. [Markdown](../artifacts/platform-phase-6/example-verification.md) · [JSON](../artifacts/platform-phase-6/example-verification.json) · [Copilot örnekleri](../artifacts/platform-phase-6/copilot-examples.json)

## Güvenlik ve açık fiziksel geçerleme

D&G kendiliğinden test başlatmaz ve komut veya sorgu yürütme uç noktası eklemez. Copilot cevapları izin listeli, salt okunur araçlardan gelir. Dosya seçici yerel ve boyut/sözleşme sınırlıdır. Özel dizinler, kimlik bilgileri, ham CAD ve yayınlanmamış kayıtlar yeni istemci kanıt paketinde yer almaz. Git dosyası referansı, internetten dosya çekmek için kullanılan bir adres değildir.

Üretim geçmişi, bağımsız robot telemetrisi, fiziksel TCP kalibrasyonu, fiziksel Meta Quest, yetkili kaynak CAD, gerçek LLM çıkarımı ve kullanıcının Faz 5.2 kabulü açık durumdadır. Her kısıtın kanıtı, gereken harici girdi ve kapanış ölçütü D&G Merkezi’nde görülür.

## Sürüm durumu

12 gereksinimin tamamı bir vakaya bağlandı ve 12’si için doğrulama çalıştırıldı. On gereksinim geçti. Donanım performansı ve CAD kapsamı `INCONCLUSIVE`. Geçerleme vakası bulunan altı gereksinimin hiçbirinde yeterli geçerleme kanıtı yok. Fiziksel gözlem bekleyen üç gereksinim robot telemetrisi, TCP ve XR. [İzlenebilirlik özeti](../artifacts/platform-phase-6/traceability.json)

Yazılım ve model kanıtı yerel sürüm incelemesine hazır. Mutlak uzun oturum performansı, kablo zinciri incelemesi ve el ile sürüm kabulü açık. Faz 6 erken saha kabulü veya üretim yayını için onaylanmadı.

> **Faz 6.1 takip güncellemesi**: Sabit zaman dilimli, karşı-dengeli (`A→B`, `B→A`, `A→B`) 600 s ve 216 s eşleştirilmiş donanım ölçümlerinde uygulama kaynaklı uzun oturum performans regresyonu yeniden üretilmedi (`common-long` 3 çift ort. 47,25 → 51,24 FPS `PASS`, `common-short` 1920×1080 ve 2250×958 `PASS`, `common-balanced` `PASS`, 155/155 otomatik test ve tüm tarayıcı/WebXR denetimleri geçti). Özgün 26,08 FPS yakalaması korunmuştur; React #185 yeniden üretilemediği için açık bırakılmıştır; kablo zinciri `INCONCLUSIVE` ve el ile sürüm kabulü ile fiziksel geçerlemeler beklemede kalır. Ayrıntılar: [Faz 6.1 kararlılık raporu](platform-phase-6.1-stability.md).

## Geri dönüş

Yerel Phase 5.2 etiketinde ayrı çalışma ağacı açın. Etiket ve Phase 6 geçmişi korunur.

```powershell
git worktree add --detach ../ESOGU-MonitoringTool-phase52 phase-5.2-rc.1
npm.cmd --prefix ../ESOGU-MonitoringTool-phase52/client ci
npm.cmd --prefix ../ESOGU-MonitoringTool-phase52/client run build
```

## English summary

Phase 6 adds an on-demand V&V dialog in the factory and a standalone `/vv/` route. The workspace includes revision-scoped traceability, synthetic telemetry experiments, read-only physical–digital comparison, model and display-mesh evidence, reproducibility records, and local CSV, Markdown and JSON exports. Copilot retrieves approved V&V evidence offline in English and Turkish. The software regression passed 152 tests. Desktop, mobile, V&V and IWER browser checks passed on repeat. Ten of 12 mapped requirements passed their software or model criteria. [Evidence inventory](../artifacts/platform-phase-6/evidence-inventory.json) · [Traceability](../artifacts/platform-phase-6/traceability.json)

Interleaved 30-second desktop checks passed the relative budget at 1920×1080 and 2250×958 with V&V closed. The combined V&V workflow passed its matched short samples. The fresh 600-second AC runs measured 48.76 FPS for Phase 5.2 and 26.08 FPS for Phase 6. The candidate completed all 13 activities with stable late-session geometry, texture and program counts. The slowdown was already present before V&V loaded. Long-session performance acceptance remains pending. [Performance evidence](../artifacts/platform-phase-6/candidate-performance.json)

Model TCP agreement was within 0.001 mm across nine poses for each robot. The cable-chain triangle screen detected 16 intersections in the static display mesh and 22 in the folded display mesh at the tested poses. CPU and authored GLSL classes agreed on Intel Arc D3D11 and SwiftShader. The maximum vertex differences were 0.00812 mm and 0.05513 mm respectively against a 0.01 mm test tolerance. The physical clearance finding remains `INCONCLUSIVE`. Independently measured robot telemetry and TCP, source CAD, production history, physical headset trials, actual LLM inference and manual acceptance remain open. [Kinematics](../artifacts/platform-phase-6/kinematics.json) · [Cable-chain evidence](../artifacts/platform-phase-6/cable-chain-hardware.json)
