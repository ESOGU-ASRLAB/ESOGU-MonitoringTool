# Araştırma sınırları raporu

- **Rapor Kimliği:** `MATISSE-RPT-RESEARCH-LIMITATIONS-20261129-003`
- **Oluşturulma Zamanı (UTC):** `2026-11-29T23:32:31.993Z`
- **Proje Sürümü:** `2603f22`
- **Veri Kaynağı:** MATISSE Phase 1–5 Research Integrity Register
- **Raporlama Dönemi:** Snapshot at 2026-11-29T23:32:31.993Z
- **Veri Sınıflandırması:** `UNVERIFIED`

## Hesaplanan Ölçütler

```json
{
  "limitationCount": 8,
  "items": [
    {
      "id": "atlas-singleton-latest",
      "description": "MongoDB Atlas şu anda izleme robotları için yalnızca tek bir son durum belgesi sunmaktadır."
    },
    {
      "id": "atlas-unchanged-timestamp",
      "description": "Faz 3 salt okunur veritabanı kontrollerinde dört ardışık okumada kaynak zaman damgası değişmemiştir."
    },
    {
      "id": "production-history-blocked",
      "description": "Üretim geçmişi veri entegrasyonu yetkili bir zaman serisi arşivi doğrulanana kadar engelli kalmaktadır."
    },
    {
      "id": "physical-telemetry-unverified",
      "description": "Fiziksel robot telemetri eşzamanlaması ve gerçek hareket doğruluğu sahada bağımsız olarak doğrulanmamıştır."
    },
    {
      "id": "physical-tcp-unverified",
      "description": "Fiziksel TCP kalibrasyonu tamamlanmamıştır; gösterilen TCP izleri URDF/sahne dönüşümlerinden model tabanlı hesaplanır."
    },
    {
      "id": "physical-headset-pending",
      "description": "Fiziksel Meta Quest / VR gözlük donanım testi henüz yapılmamıştır; WebXR doğrulaması Meta Quest 3 IWER emülatörüne dayanır."
    },
    {
      "id": "single-gpu-benchmark-scope",
      "description": "Donanımlı GPU kıyaslamaları tek bir Intel Arc 140V Windows dizüstüne aittir; başsız D3D11 zamanlaması yaklaşık 30 Hz civarında sınırlanır."
    },
    {
      "id": "cad-cable-chain-static-contacts",
      "description": "Çevrimdışı statik-ağ çarpışma taraması a1=0..8000 mm konumlarında 16 sanal axis1_carriage - axis1_chain teması raporladı (çevrimdışı BVH, GPU vertex-shader zincir katlamasını çalıştırmaz); çalışma zamanı-çevrimdışı geometri ilişkisi ek inceleme gerektirir."
    }
  ]
}
```

## Destekleyici Kanıtlar

- `docs/platform-phase-3.md` — Atlas singleton document & TCP calibration limits
- `docs/platform-phase-4.md` — Single-laptop GPU, emulator-only XR, and static CAD chain limits

## Bilinen Araştırma Sınırları

- MongoDB Atlas şu anda izleme robotları için yalnızca tek bir son durum belgesi sunmaktadır.
- Faz 3 salt okunur veritabanı kontrollerinde dört ardışık okumada kaynak zaman damgası değişmemiştir.
- Üretim geçmişi veri entegrasyonu yetkili bir zaman serisi arşivi doğrulanana kadar engelli kalmaktadır.
- Fiziksel robot telemetri eşzamanlaması ve gerçek hareket doğruluğu sahada bağımsız olarak doğrulanmamıştır.
- Fiziksel TCP kalibrasyonu tamamlanmamıştır; gösterilen TCP izleri URDF/sahne dönüşümlerinden model tabanlı hesaplanır.
- Fiziksel Meta Quest / VR gözlük donanım testi henüz yapılmamıştır; WebXR doğrulaması Meta Quest 3 IWER emülatörüne dayanır.
- Donanımlı GPU kıyaslamaları tek bir Intel Arc 140V Windows dizüstüne aittir; başsız D3D11 zamanlaması yaklaşık 30 Hz civarında sınırlanır.
- Çevrimdışı statik-ağ çarpışma taraması a1=0..8000 mm konumlarında 16 sanal axis1_carriage - axis1_chain teması raporladı (çevrimdışı BVH, GPU vertex-shader zincir katlamasını çalıştırmaz); çalışma zamanı-çevrimdışı geometri ilişkisi ek inceleme gerektirir.

> Bu rapor yalnızca yerel olarak oluşturulmuştur ve dışarı gönderilmez. Gizli kaynak CAD veya kısıtlı proje görüntülerini yetkisiz paylaşmayın.
