# MATISSE Faz 3 · Geçmiş tekrar oynatma ve telemetri analizi

## Sonuç

Faz 3, izleme istasyonunun tarayıcıda kaydedilmesini, kaynak zamanıyla tekrar oynatılmasını ve aynı 3B sahne üzerinde analiz edilmesini sağlar. Üretim geçmişi entegrasyonu **engelli**. Yapılandırılmış Atlas hesabına salt okunur erişim kuruldu. Hesabın görebildiği tek koleksiyonda iki robotun ortak zaman damgasını taşıyan tek bir `latest` belgesi bulundu. Ardışık dört okumada zaman damgası değişmedi ve 10 saniyelik güncellik eşiğini karşılamadı. Bu gözlemler üretici yazma davranışını veya saat senkronizasyonunu doğrulamak için yetersiz. [Atlas incelemesi](../artifacts/platform-phase-3/mongodb-readonly.json)

Faz 2’nin son commit’i `d231ddf` ile eşleşen temiz `main` üzerinden `platform/historical-analytics` dalı açıldı. Değişiklikten önce bildirilen 62 test ve ek 12 kablo zinciri testi geçti. Üretim derlemesi alındı. Referans commit’ler ve Faz 2 çalışma kanıtları Git geçmişi ve yerel artefaktlarla karşılaştırıldı. [Faz 2](platform-phase-2.md)

## Mimari

```mermaid
flowchart LR
  Atlas["MongoDB latest-state"] --> Api["Salt okunur poll ve SSE"]
  Api --> Live["Bağımsız canlı poz deposu"]
  Api --> Validation["Tarayıcı örnek doğrulaması ve gözlemler"]
  Validation --> Live
  Validation --> Events["Sınırlı olay kayıtları ve kalite sayaçları"]
  Validation --> Recorder["İsteğe bağlı sekme belleği kaydı"]
  Recorder --> History["Salt okunur bellek geçmiş adaptörü"]
  Files["Doğrulanmış JSON / etiketli sentetik gösterim"] --> History
  History --> Replay["Kaynak zamanlı tekrar oynatma"]
  History --> Charts["Zaman serileri ve hesaplanan istatistikler"]
  Replay <-->|"UTC imleci"| Charts
  Events --> Timeline["Zaman çizelgesi ve olay listesi"]
  Replay <--> Timeline
  Replay --> Layer["İzleme istasyonu poz seçimi"]
  Live --> Layer
  Layer --> Scene["Mevcut Three.js canvas"]
  History --> TCP["Model zincirinden hesaplanan TCP"]
  TCP --> Scene
  Sim["Mevcut sanal kontrol senaryosu"] --> Scene
  Sim --> Quality["Ayrı simülasyon sayaçları"]
  Charts --> Export["Yerel JSON ve CSV indirme"]
```

Canlı veri, tekrar oynatma sırasında işlenmeye devam eder. Sahne köprüsü yalnızca gösterilecek pozu seçer. Tekrar oynatılan veriler canlı depoya veya canlı eklem grafiğine yazılmaz. `Canlıya dön` eylemi en yeni geçerli canlı pozu seçer. Kayıt kapalı başlar. İlk çalışma alanı açılışında olay gözlemi başlar. Kaydedici kullanıcı tarafından başlatıldığında kabul edilen SSE örneklerini belleğe alır.

## Atlas ve geçmiş adaptörü

API önce `_id: "latest"` arar. Belge yoksa `ts` alanına göre en son belgeyi okur. Atlas incelemesi koleksiyon listesini, indeksleri, son belgeyi ve en fazla üç farklı belge isteyen filtreyi kapsadı. Hesabın gördüğü koleksiyonda `_id` indeksi vardı. `ts` indeksi, TTL, ayrı geçmiş koleksiyonu veya robot başına saklanmış geçmiş görülmedi. Her okumada `ts` BSON Date ve iki robotun dizisi yedi sonlu sayı içeriyordu. Gözlenen belgelerde kaynak sıra numarası yoktu. Bu bulgular hesabın görebildiği kapsamla sınırlı.

`available({ robotId?, signal? })` çağrısı robot, ilk ve son kaynak zamanı ile benzersiz örnek sayısını döndürür. `query({ robotId, start, end, limit, cursor, stride, signal })` iki uç dahil UTC milisaniye aralığını okur. İmleç aynı filtre içindeki sıradaki ofsettir. `stride`, sayfalar arasında sabit örnekleme adımıdır. İstek iptali `AbortSignal` ile bildirilir. Yerel oturum, dosya ve gösterim verileri bellek adaptöründen geçer. Test adaptörü yalnızca `test-fixture` verilerini kabul eder. Atlas arşiv adaptörü doğrulanmış bir tarihsel kaynak gerektirir.

## Telemetri sözleşmesi ve kaynak bilgisi

| Alan | Biçim ve anlam |
| --- | --- |
| `schemaVersion` | Bu sürümde `1` |
| `robotId` | `ur10e`, `kawasaki` |
| `sourceId`, `classification` | İzinli ve eşleşen kaynak ile sınıf |
| `sourceTimestamp` | UTC epoch milisaniyesi. Pozitif, güvenli ve JavaScript Date ile temsil edilebilir tam sayı |
| `receivedAt` | Biliniyorsa tarayıcı alım zamanı, UTC epoch milisaniyesi |
| `sequence` | Kaynak sağlıyorsa sıfır veya pozitif güvenli tam sayı |
| `joints` | URDF eklem sırasındaki altı sonlu değer, derece |
| `rail` | Biliniyorsa sonlu metre değeri |
| `quality` | `valid`, `source-time-only`, `clock-skew` veya `stale-at-reception` |

MongoDB dizisinin ilk öğesi metre cinsinden ray eksenidir. Sonraki altı radyan değer API’de dereceye dönüştürülür. Tarayıcı geçerli ray ölçümü olmadığında alanı boş bırakır. Kaynak zamanı alımdan 5 saniyeden fazla ilerideyse örnek reddedilir. 0–5 saniye ileri saat farkı işaretlenir. Yaşı en az 10 saniye olan örnekler alımda güncel değil olarak etiketlenir. Canlı akış robot başına aynı veya daha eski kaynak zamanını kabul etmez. İçe aktarılan örnekler robot ve kaynak zamanına göre sıralanır, aynı robot ve zamandaki ilk kayıt saklanır.

| Kaynak veya kayıt bağlamı | Arayüz ve dışa aktarım anlamı |
| --- | --- |
| `mongo-sse` / `live-source` | Mevcut uygulamanın izleme akışından alınan örnek. Yerel arşiv oturumu `live-session` olarak tanımlanır |
| `imported` | Dosya bağlamı. Dosyadaki izinli kaynak beyanı korunur, kaynağın bağımsız doğrulaması yoktur |
| `synthetic-demo` | Görsel özellikleri sınamak için üretilmiş gösterim verisi |
| `test-fixture` | Deterministik otomasyon verisi |
| `imported-unknown` | Dosyada tanımlı fiziksel kökeni olmayan örnek |

## Operatör iş akışı

Fabrika araç çubuğunda **Tekrar oynatma** açılır. Oturum kaydı kullanıcının başlatmasıyla devreye girer. Toplam örnek sınırı 20.000’dir. Kaydedici sınırda durur. Süre, robotlar, örnek adedi ve kalite özeti tarayıcıda görünür. Oturum, sekme belleğinde kalır. JSON içe aktarma sınırı 16 MiB ve 20.000 örnektir.

Çizelge 0,25×, 0,5×, 1×, 2× ve 4× hızları, oynatma, duraklatma, durdurma, örnek adımlama, sürükleme ve ISO UTC zamanına atlamayı destekler. İmleç kaynak zamanındadır. En az 10 saniyelik iki örnek arası boşluktur. İki gözlem arasında son geçerli poz tutulur. Arayüz gözlenen pozu, tutulan pozu ve boşluğu belirtir. Tam sahne konumu için rayı bilinmeyen robot gizlenir. Seçili izleme robotunun tekrar oynatması sırasında izleme hücresinin diğer robotu gizlenir. Diğer hücrelerin sanal senaryoları kendi denetleyicilerinde çalışır.

J1–J6, ray, kaynak örnek aralığı, tarayıcı alım aralığı ve alım anındaki kaynak yaşı ayrı serilerdir. Seri seçimi ve olay filtresi vardır. Bir grafik noktasına, çizelgedeki işarete veya olay satırına tıklamak aynı UTC imlecini taşır. Analiz grafikleri, TCP geometrisi ve sentetik veri bağımsız ve geç yüklenen parçalardır.

TCP izi mevcut UR10e gripper ve Kawasaki takım ucu referanslarına kadar modelin dönme ve sabit dönüşüm zincirini kullanır. Ray ve altı açıdan en çok 400 nokta hesaplanır. Noktalar kaynak zamanını taşır. Eksik ray veya zaman boşluğu çizgiyi keser. Geometri sahneden kaldırıldığında serbest bırakılır. Bu sonuç model geometrisi ve model alet ofsetine bağlıdır. Fiziksel TCP kalibrasyonunun doğrulanması açık.

## Kalite ve analitik tanımları

| Ölçüt | Tanım |
| --- | --- |
| Alınan / kabul / ret | Tarayıcıya gelen robot adayları, zamanı ilerleyen geçerli pozlar ve geçersiz mesaj/poz/zaman sayıları. Kimliği belirlenemeyen bozuk iletiler genel sayaca girer |
| Yinelenen / sırası bozuk | Robot başına son kabul edilen zamana eşit / daha erken kaynak zamanlı adaylar |
| Kaynak zamanı mevcut | Gösterilebilir kaynak zamanı olan adaylar bölü alınan adaylar. İleri tarihli ret bu paydaya ve uygun sayaca girer |
| Boşluk ve eksiklik | Kabul edilen ardışık kaynak zamanları en az 10 s aralıklıysa boşluk. Kare atlaması veya eksik örnek sayısı çıkarılamaz. Ray alanı eksikliği ayrıca sayılır |
| Saat farkı / alımda eskilik | Kaynak zamanı alımdan en fazla 5 s ileride veya alımdan en az 10 s önce olan kabul edilmiş örnekler |
| Güncellik / kaynak yaşı | Güncellik şimdi eksi son kaynak zamanı, sıfırda sınırlandırılır. Alımdaki yaş, tarayıcı alım zamanı eksi örneğin kaynak zamanı ve negatif olabilir |
| Kaynak aralığı / tarayıcı alım aralığı | Ardışık kaynak zamanları veya ardışık tarayıcı alım zamanları farkı. Alım zamanlarından biri eksikse değer yok |
| Frekans dağılımı | Pozitif ve 10 s altındaki kaynak aralığı için `1000 / ms`. Bantlar <1, 1–<4, 4–<10 ve ≥10 Hz |
| Min, maks, aritmetik ortalama, n | Her seride bulunan sonlu gözlemlerden. Eksik değerler hesap dışında kalır |
| Bağlantı kesintisi | Açık SSE durumundan çıkış. Sekme görünmezken akış askıya alınır. Bu ölçüm tarayıcı bağlantısını tanımlar |
| Simüle edilmiş çevrim ve süre | Gövde kontrol senaryosunda tamamlanan taramalar. Son tarama süresi simülasyon zamanıdır ve sonuç gösterimi beklemesini dışarıda bırakır |

Kaynak ve tarayıcı alım saati bağımsız olduğu için uçtan uca ağ gecikmesi hesaplanmaz. Tork, sıcaklık, akım, enerji, titreşim, OEE, MTTR ve MTBF verileri mevcut değil. Olaylar tarayıcı gözlemleri, kayıt işlemleri ve oynatma durum geçişleriyle oluşturulur. Bir iletişim kesintisi, mekanik arıza kategorisine dönüştürülmez.

## Güvenlik ve gizlilik

Akış ve Atlas sorguları salt okunur. Analiz, 3B görüntüleme, sanal senaryolar ve dışa aktarma tarayıcıda çalışır. Kayıt yalnızca kullanıcının eylemiyle başlar ve sekme belleğiyle sınırlıdır. Yerel indirme alanları robot, kaynak, zaman, eksenler, bilinen olay kategorileri ve analiz özetiyle sınırlıdır. Ziyaretçi adı, presence kimliği, kimlik bilgileri ve CAD verileri kayıt veya dışa aktarım şemasına dahil edilmez. Dosya içeriği şema/sınır doğrulamasından geçer, serbest metin ve tanınmayan alanlar kullanılmaz. Atlas kanıtı örnek değerleri, sunucu bağlantı bilgilerini ve kimlik bilgilerini içermez.

## Doğrulama

109 otomatik test ve CI üretim derlemesi geçti. Regresyonlar mevcut API, Guided Tour, fabrika kamerası ve inceleme eksenlerini içerir. Yeni vakalar örnek doğrulaması ve kökeni, zaman sırası, boşluklar, kayıt sınırı, iptal, oynatma saatinin beş hızı, duraklatma, veri kalitesi, dışa/içe aktarma ve TCP dönüşümlerini kapsar. [Test raporu](../artifacts/platform-phase-3/test-results.txt) · [İzlenebilirlik matrisi](../artifacts/platform-phase-3/traceability-matrix.md)

Playwright, Chromium ve Intel Arc 140V ile üretim derlemesini 960 × 600 masaüstü ve 390 × 844 mobil görünümlerde çalıştırdı. Masaüstünde çizelge, ortak grafik imleci, boşluk, olay filtresi, TCP ucunun sahne modeliyle eşleşmesi ve geometri temizliği doğrulandı. Sentetik SSE enjeksiyonu sırasında tekrar oynatma pozu sabit kaldı ve canlıya dönüşte yeni poz görüntülendi. Tarayıcı oturumu kaydetme, JSON indirme, yeniden yükleme ve UTC’ye atlama geçti. Mobilde çizelge/grafik senkronizasyonu, taşma, dokunmatik sahne ve dil değişimi geçti. [Masaüstü](../artifacts/platform-phase-3/desktop.png) · [Mobil](../artifacts/platform-phase-3/mobile.png) · [Zaman çizelgesi](../artifacts/platform-phase-3/replay-timeline.png) · [Mobil tekrar oynatma](../artifacts/platform-phase-3/mobile-replay.png) · [Eklem grafikleri](../artifacts/platform-phase-3/joint-analytics.png) · [Olaylar](../artifacts/platform-phase-3/event-timeline.png) · [Veri kalitesi](../artifacts/platform-phase-3/data-quality-dashboard.png)

IWER Meta Quest 3 emülatörü giriş/çıkış, masaüstü projeksiyonunun geri alınması, eğitim istasyonları, Guided Tour kontrolleri, ses dinleyicisi ve duraklatılmış tekrar oynatma zamanının korunmasını doğruladı. Test, fiziksel gözlük veya gerçek birden çok VR istemcisinin bağlantısını kapsamadı. [WebXR kanıtı](../artifacts/platform-phase-3/webxr.json)

## Performans

Faz 2’nin beş koşuluk SwiftShader karşılaştırmasında ilk etkileşim medyanı 17,46 sn’den 3,98 sn’ye inerken tam fabrika medyanı 17,46 sn’den 52,92 sn’ye çıktı. Bu değerler önceki ölçüm ortamına aittir. Faz 3 yerel karşılaştırması, Faz 2 ve Faz 3 üretim derlemelerini aynı 960 × 600 görünüm, Balanced profili, VR varlık ayrıntı seviyesi, yerel statik sunucu ve sahte akış ile inceledi. Her önbellek koşulu bir örnek içerir. [Faz 2 karşılaştırması](platform-phase-2.md) · [Faz 3 karşılaştırması](../artifacts/platform-phase-3/benchmark-summary.json)

| Intel Arc 140V / ANGLE Direct3D11 | Faz 2 | Faz 3 |
| --- | ---: | ---: |
| Soğuk ilk etkileşim | 26,01 sn | 27,39 sn |
| Soğuk tam fabrika | 159,45 sn | 144,72 sn |
| Sıcak ilk etkileşim | 5,72 sn | 7,21 sn |
| Sıcak tam fabrika | 12,00 sn | 14,94 sn |
| Soğuk koşuda sabit kare çizim çağrısı | 1.669 | 1.663 |
| Soğuk koşuda sabit kare üçgeni | 2.664.012 | 2.658.540 |

| SwiftShader / yazılımsal WebGL, soğuk | Faz 2 | Faz 3 |
| --- | ---: | ---: |
| İlk etkileşim | 9,84 sn | 18,92 sn |
| Tam fabrika | 142,80 sn | 141,53 sn |

Bu oturumdaki SwiftShader örneğinde ilk etkileşim daha geç geldi ve tam yükleme yaklaşık aynı kaldı. Donanımda tek soğuk koşuda tam yükleme kısaldı, sıcak koşuda uzadı. Tek koşu ve eşzamanlı yerel iş yüküyle bu farklar genel bir iyileşme veya gerileme sonucu vermiyor. [Faz 2 SwiftShader ham ölçümü](../artifacts/platform-phase-3/phase2-software-startup.jsonl) · [Faz 3 SwiftShader ham ölçümü](../artifacts/platform-phase-3/phase3-software-startup.jsonl)

`SceneReadiness` önce izleme modelini, salonu ve ortamı bekler. Diğer hücreler ve dekor, ayrı Suspense gruplarında açılır. Yerel Draco işçisi GLB dosyalarını çözer. Aynı zaman aralığında STL ayrıştırma, doku yükleme ve çizim işleri çalışır. Donanım soğuk Faz 3 koşusunda GLB ve STL aktarımı yaklaşık 29–30 sn’de, izlenen dokular 125 sn civarında tamamlandı. Son WebGL yükleme çağrısı 145 sn civarında gözlendi. Yükleme API’lerinde geçen toplam CPU süresi yaklaşık 1,11 sn, shader programı bağlama çağrılarında yaklaşık 4 ms idi. Çağrı süreleri GPU’da tamamlanma süresini veya bağımsız Draco çözme süresini ölçmez.

Tarayıcı regresyonunda çizimler geçici olarak geçildiğinde Faz 3 tam fabrika işareti yaklaşık 3,3 sn’de görüldü. Aynı koşuda ilk tam kare 86,5 sn’de örneklendi. Birlikte okunduğunda bu iki ölçüm, normal açılıştaki uzun beklemenin yalnızca aşamalı React montajıyla açıklanamadığını gösterir. Soğuk ve sıcak farkı ile tek örnekli ölçümler, gecikmenin bileşenlere kesin biçimde dağıtılmasını engeller. Kademeli açılış korundu.

Açılış kaynak izlerinde geçmiş çalışma alanı, grafik, sentetik gösterim ve TCP parçaları için istek sayısı sıfırdı. Bu parçalar kullanıcı ilgili işlevi açtığında yüklenir. Canlı sayaçlar 600 ms aralıkla görünür panele alınır. Çizim her seri için en fazla 360 gözlem noktası, 3B iz en fazla 400 TCP noktası kullanır. `profile-startup.cjs`, yazılım ve donanım örneklerini ayrı çıktı dosyalarına yazar. [Faz 3 donanım ham ölçümleri](../artifacts/platform-phase-3/phase3-hardware-startup.jsonl) · [WebGL yükleme ölçümleri](../artifacts/platform-phase-3/phase3-hardware-complete.jsonl)

## Açık kabul maddeleri

Üretim arşivi erişimi, kaynak saatinin bağımsız doğrulanması, fiziksel TCP kalibrasyonu ve fiziksel gözlük kabulü açık. Ek çevrimdışı CAD çarpışma ve tam senaryo taramaları kısmi sonuç verdi. Bunlar otomatik test toplamından ayrı raporlandı. [Atlas gözlemleri](../artifacts/platform-phase-3/mongodb-readonly.json) · [Test kapsamı](../artifacts/platform-phase-3/test-results.txt)

## English summary

Phase 3 adds optional in-tab SSE recording, timestamp-aware playback, synchronized joint and timing analysis, observed events, and model-derived TCP paths for the two monitored robot models. Replay uses receiver-independent source time and keeps the live SSE store active. The verified Atlas scope exposed only a latest-state document, and production archive integration remains blocked. A recording file retains declared source tags under imported provenance. Demonstration data and automated fixtures have explicit synthetic classifications. Source age and browser receive timing reflect different clocks. Hardware rendering evidence and the IWER WebXR emulator check have distinct scope from physical robot and physical headset acceptance.

Functional references informed the shared playback cursor, event annotations and asset-linked time series. [Foxglove playback](https://docs.foxglove.dev/docs/visualization/playback) · [Grafana annotations](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/annotate-visualizations/) · [Autodesk Tandem time series](https://aps.autodesk.com/en/docs/tandem/v1/developers_guide/basics/streams/)

The industrial references informed the way MATISSE presents live monitoring, a historical source, and simulation in their factory context. [realvirtual commissioning](https://realvirtual.io/doc/web/commissioning/overview/) · [3dverse Manufacturing](https://github.com/3dverse/manufacturing-showcase) · [IBM Factory Pulse](https://ibm.github.io/dsce-sample-apps/demos/factory-pulse-streamhouse-digital-twin-for-manufacturing/) · [Siemens Digital Twin Composer](https://www.siemens.com/en-us/company/digital-transformation/industrial-metaverse/introducing-digital-twin-composer/) · [NVIDIA FactoryExplorer](https://www.nvidia.com/en-us/case-studies/bmw-group-develop/)
