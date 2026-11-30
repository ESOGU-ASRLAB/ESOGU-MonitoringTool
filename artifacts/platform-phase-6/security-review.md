# Faz 6 güvenlik ve kanıt incelemesi

| Sınır | Denetlenen davranış |
| --- | --- |
| Yetkili kanıt | Yayın aracı sabit izin listesi ve izinli depo yolları kullanır. Gerçek yol, izin verilen bağıl yolla eşleşir. Tarayıcı yalnızca üstveri ve seçilmiş sayısal ölçümleri alır. |
| Yerel veriler | Karşılaştırma girdileri boyut, kimlik, ortak birim ve koordinat referansı, zaman ve belirsizlik denetiminden geçer. Dosya seçimi ağ aktarımı başlatmaz. |
| Sentetik test | Açık test kipi zorunludur. Üretim SSE bağlantısı ve kayıt depoları değiştirilmez. Test verisi ve koşu sonucu kaynağı arayüzde gösterilir. |
| Copilot | Yetkilendirilmiş araç adları ve parametreleri denetlenir. D&G yanıtları çevrimdışıdır. Sağlayıcı ayarları, robot komutları ve serbest kod çalıştırma arayüzü eklenmedi. |
| Bütünlük | Bilinen artefaktların içerik özetleri yeniden üretilebilir. JSON şemaları vaka, revizyon, sınıf ve kanıt tutarlılığını denetler. Tarayıcı deneyleri ayrı yerel kayıtlar tutar. |
| Araştırma kapsamı | Yazılım sonucu, model tutarlılığı, emülatör ve fiziksel geçerleme ayrı kaydedilir. Kısmi bulgu ve başarısız denemelerin geçmişi korunur. |

Değişikliklerde kimlik bilgisi, ham CAD dosyası, mutlak kullanıcı yolu, herkese açık betik işletme uç noktası ve otomatik dış yapay zekâ işlemi tarandı. Yerel SHA-256 kayıtları içerik değişikliğini saptar. Bağımsız zaman damgası ve değişmez depolama bu teslimatın kapsamı dışındadır.
