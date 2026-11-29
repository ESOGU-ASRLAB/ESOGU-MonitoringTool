# Faz 3 gereksinim izlenebilirliği

| Brief | Uygulama veya bulgu | Doğrulama |
| --- | --- | --- |
| 1–3. Temel sürüm, işlevsel referanslar, depo koruması | `d231ddf` üzerinden `platform/historical-analytics`. Referanslar ve Faz 2 yerel kanıtları incelendi. | [Temel ve yeni test raporu](test-results.txt), [mühendislik raporu](../../docs/platform-phase-3.md) |
| 4–5. Katmanlar ve Atlas incelemesi | Canlı SSE, kayıt, geçmiş adaptörü, saat, sunum ve simülasyon ayrı. Görülebilir Atlas kaynağında tarih arşivi yok. **Üretim geçmişi engelli.** | [Mimari](../../docs/platform-phase-3.md#mimari), [Atlas kanıtı](mongodb-readonly.json) |
| 6–7. Örnek sözleşmesi, geçmiş arayüzü | Sürüm, kaynak sınıfı/zamanı, opsiyonel alım/sıra/ray, altı açı ve kalite. Robot aralığı, sayfalama, örnekleme adımı ve iptal. | `telemetryStream.test.js`, `historyCore.test.js` |
| 8–9. Yerel kayıt ve bağımsız oynatma | Kullanıcı başlatır, bellek sınırında durur. Kaynak zamanında oynatma, boşluklar, canlı poza dönüş. | `historyCore.test.js`, `platform-history-check.cjs` |
| 10–11. Zaman çizelgesi ve analiz | Daraltılabilir çizelge, robot seçimi, UTC imleci, seriler, frekans dağılımı ve bağlantı işaretleri aynı tuvalde. | `platform-history-check.cjs`, zaman çizelgesi ve grafik görselleri |
| 12. TCP yolu | UR10e ve Kawasaki model takım ucu referansları, zaman damgalı 400 nokta, boşlukta kesik iz, otomatik kaynak temizliği. | Model dönüşüm testleri ve çalışma zamanı geometri kontrolü. Fiziksel TCP kalibrasyonu açık |
| 13–15. Olaylar, veri kalitesi, simülasyon | Sınırlı olay listesi, filtreler, seyrek/düzensiz veri ölçütleri, ayrı gövde tarama çevrimleri. Desteklenmeyen üretim metrikleri yok. | `historyCore.test.js`, olay/veri kalitesi görselleri, [tanımlar](../../docs/platform-phase-3.md#kalite-ve-analitik-tanımları) |
| 16. İçe ve dışa aktarım | Sürüm ve sınır kontrollü JSON içe aktarma, CSV ve JSON örnekler ve analiz, veri sınıfı ve birim bilgisi. | Birim testleri ve tarayıcı JSON örnek döngüsü |
| 17. Asistan | EN/TR deterministik geçmiş, güncel mod, son olay, veri kalitesi, grafik ve canlıya dönüş eylemleri. | `scripts/guide.test.mjs` |
| 18. Performans | Kademeli açılış korunuyor. Tarihsel çalışma alanı, grafik, gösterim ve TCP isteğe bağlı parçalar. | [Performans karşılaştırması](benchmark-summary.json), ham JSONL |
| 19. WebXR | Replay panelleri masaüstünde, durum ve tuval korunur. | IWER emülatörü. Fiziksel gözlük doğrulaması açık |
| 20–23. Regresyon, kabul, teslim | 109 otomatik test, üretim derlemesi, yerel doğrulama kanıtları, iki dilli kullanıcı belgeleri ve yerel Git commit’leri. | [Test raporu](test-results.txt), [Faz 3 mühendislik raporu](../../docs/platform-phase-3.md) |
