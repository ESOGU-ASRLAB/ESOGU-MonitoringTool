import React from 'react';
import { telemetryLabel } from '../telemetryQuality';

export default function HistoryQuality({ language, observations, recordingQuality, dataset, analysis, feed, simulation }) {
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const rows = [
    ['received', t('Received', 'Alınan'), t('Robot candidates in browser SSE, plus malformed messages without a robot ID.', 'Tarayıcı SSE akışındaki robot adayları ve robot kimliği bilinmeyen bozuk iletiler.')],
    ['accepted', t('Accepted', 'Kabul edilen'), t('Valid six-axis poses with increasing source times for that robot.', 'Robot için kaynak zamanı artan geçerli altı eksenli pozlar.')],
    ['rejected', t('Rejected', 'Reddedilen'), t('Invalid pose, source time or message. Duplicate and older samples are counted separately.', 'Geçersiz poz, kaynak zamanı veya ileti. Yinelenen ve eski örnekler ayrı sayılır.')],
    ['duplicate', t('Duplicate', 'Yinelenen'), t('Same robot and source time as the last accepted sample.', 'Son kabul edilen örnekle aynı robot ve kaynak zamanı.')],
    ['out-of-order', t('Out-of-order', 'Sırası bozuk'), t('Source time older than that robot’s last accepted sample.', 'Robotun son kabul edilen örneğinden eski kaynak zamanı.')],
    ['timestampAvailable', t('Source timestamp available', 'Kaynak zaman damgası mevcut'), t('Received candidates with a representable source timestamp, including rejected future values.', 'Reddedilen ileri tarihli değerler dahil, gösterilebilir kaynak zaman damgası taşıyan adaylar.')],
    ['gaps', t('Source timestamp gaps', 'Kaynak zamanı boşlukları'), t('At least 10 s between consecutive accepted samples. Missing sample count is unknown.', 'Ardışık kabul edilen örnekler arasında en az 10 sn. Eksik örnek adedi bilinmiyor.')],
    ['railMissing', t('Rail unavailable', 'Ray ölçümü yok'), t('Accepted poses with an absent or invalid rail field.', 'Ray alanı eksik veya geçersiz olan kabul edilmiş pozlar.')],
    ['clockSkew', t('Clock skew observed', 'Saat farkı gözlendi'), t('Accepted source timestamps up to 5 s ahead of reception.', 'Alım anından en fazla 5 sn ilerideki kabul edilmiş kaynak zaman damgaları.')],
    ['stale', t('Stale at reception', 'Alımda güncel değil'), t('Accepted samples already at least 10 s old at reception.', 'Alındığı anda en az 10 sn yaşında olan kabul edilmiş örnekler.')],
    ['interruptions', t('Connection interruptions', 'Bağlantı kesintileri'), t('Transitions away from an open browser SSE stream, including visibility suspension.', 'Görünürlük nedeniyle askıya alma dahil, açık tarayıcı SSE akışından çıkışlar.')],
  ];
  const metric = (values, key) => {
    if (key === 'timestampAvailable' && values) return `${values.timestampAvailable}/${values.received}`;
    return values?.[key] ?? '—';
  };
  const interval = analysis?.stats.interval;
  const reception = analysis?.stats.receiveInterval;
  return <>
    <p>{t('Browser observations begin when the replay workspace first opens. The recording column counts the current or last local session.', 'Tarayıcı gözlemleri tekrar oynatma alanı ilk açıldığında başlar. Kayıt sütunu açık veya son yerel oturumu sayar.')}</p>
    <table className="history-quality">
      <thead><tr><th scope="col">{t('Metric and definition', 'Ölçüt ve tanımı')}</th><th scope="col">{t('Browser', 'Tarayıcı')}</th><th scope="col">{t('Recording', 'Kayıt')}</th></tr></thead>
      <tbody>{rows.map(([id, label, description]) => <tr key={id}><th scope="row">{label}<small>{description}</small></th>
        <td>{metric(observations, id)}</td><td>{metric(recordingQuality, id)}</td></tr>)}</tbody>
    </table>
    {dataset?.importQuality && <p>{t('Imported file', 'İçe aktarılan dosya')} · {t('Received', 'Alınan')} {dataset.importQuality.received} ·
      {t('Accepted', 'Kabul edilen')} {dataset.importQuality.accepted} · {t('Duplicates', 'Yinelenen')} {dataset.importQuality.duplicate} ·
      {t('Out-of-order', 'Sırası bozuk')} {dataset.importQuality['out-of-order']}</p>}
    <dl className="history-metrics">
      <div><dt>{t('Observed telemetry availability', 'Gözlenen telemetri durumu')}</dt><dd>{telemetryLabel(feed?.status, language)}</dd></div>
      <div><dt>{t('Source freshness now', 'Anlık kaynak güncelliği')}</dt><dd>{feed?.ageMs == null ? '—' : `${(feed.ageMs / 1000).toFixed(1)} s`}</dd></div>
      <div><dt>{t('Source interval mean', 'Ortalama kaynak aralığı')}</dt><dd>{interval?.count ? `${interval.mean.toFixed(1)} ms` : '—'}</dd></div>
      <div><dt>{t('Browser reception interval mean', 'Ortalama tarayıcı alım aralığı')}</dt><dd>{reception?.count ? `${reception.mean.toFixed(1)} ms` : '—'}</dd></div>
    </dl>
    <p>{t('Freshness subtracts the latest source time from the current browser time. Source age at reception uses the reception time in that subtraction. Clock offset affects both. Reception intervals compare two browser timestamps. End-to-end latency is unavailable.',
      'Güncellik, anlık tarayıcı zamanından son kaynak zamanını çıkarır. Alım anındaki kaynak yaşı, bu işlemde alım zamanını kullanır. Saat farkı ikisini de etkiler. Alım aralıkları iki tarayıcı zamanını karşılaştırır. Uçtan uca gecikme kullanılamıyor.')}</p>
    <h3>{t('Bus inspection simulation', 'Otobüs gövde kontrol simülasyonu')}</h3>
    <dl className="history-metrics">
      <div><dt>{t('Completed cycles', 'Tamamlanan çevrimler')}</dt><dd>{simulation.completedCycles}</dd></div>
      <div><dt>{t('Last simulated scan', 'Son simülasyon taraması')}</dt><dd>{simulation.lastScanSeconds == null ? '—' : `${simulation.lastScanSeconds.toFixed(1)} s`}</dd></div>
      <div><dt>{t('Scenario state', 'Senaryo durumu')}</dt><dd>{{ IDLE: t('Idle', 'Boşta'), SCANNING: t('Scanning', 'Tarıyor'), COMPLETE: t('Complete', 'Tamamlandı') }[simulation.status]}</dd></div>
    </dl>
    <p>{t('Scan duration uses simulation elapsed time and excludes the results hold. OEE, MTBF, MTTR, energy, torque, current, temperature and vibration are unavailable.',
      'Tarama süresi simülasyon zamanına dayanır ve sonuç gösterimindeki beklemeyi içermez. OEE, MTBF, MTTR, enerji, tork, akım, sıcaklık ve titreşim verileri yok.')}</p>
  </>;
}
