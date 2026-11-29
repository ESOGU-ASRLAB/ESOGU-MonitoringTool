import React, { useState } from 'react';
import { LIGHTING_PRESETS, sanitizeAudioMix } from './factoryGraphics';
import { telemetryLabel } from './telemetryQuality';
import './PresentationPanel.css';

const SHOTS = {
  overview: ['Overview', 'Genel görünüm'],
  monitoring: ['Monitoring station', 'İzleme istasyonu'],
  pickPlace: ['Pick and place', 'Al ve yerleştir'],
  busInspection: ['Bus inspection', 'Otobüs kontrolü'],
};
const SCENARIOS = {
  monitoring: ['UR10e and Kawasaki joint positions come from the monitoring stream or the selected replay.', 'UR10e ve Kawasaki eklem konumları izleme akışından veya seçili tekrardan gelir.'],
  pickPlace: ['The virtual robots move boxes from the conveyor to the table.', 'Sanal robotlar kutuları konveyörden masaya taşır.'],
  busInspection: ['A virtual gantry demonstration follows the modeled bus body.', 'Sanal portal robotları modellenmiş otobüs gövdesini tarar.'],
};

export function downloadViewport(canvas, caption) {
  return new Promise((resolve, reject) => {
    try {
      let image = canvas;
      if (caption) {
        image = document.createElement('canvas');
        image.width = canvas.width;
        image.height = canvas.height;
        const context = image.getContext('2d');
        context.drawImage(canvas, 0, 0);
        const padding = Math.max(12, image.width * 0.021);
        const font = Math.max(14, image.width * 0.022);
        context.font = `600 ${font}px system-ui`;
        context.fillStyle = '#f8fbff';
        context.fillRect(padding, padding, Math.min(image.width - padding * 2, context.measureText(caption).width + padding * 2), font * 2);
        context.fillStyle = '#163352';
        context.fillText(caption, padding * 2, padding + font * 1.34, image.width - padding * 4);
      }
      image.toBlob((blob) => {
        if (!blob) { reject(new Error('capture')); return; }
        const url = URL.createObjectURL(blob);
        try {
          const link = document.createElement('a');
          link.href = url;
          link.download = 'matisse-viewport.png';
          link.click();
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        resolve();
      }, 'image/png');
    } catch (error) {
      reject(error);
    }
  });
}

export default function PresentationPanel({ language, controls, presenting, onClose, onStart, onFullscreen, capture, lighting, setLighting,
  audioMix, setAudioMix, statsEnabled, setStatsEnabled, slowWalk, setSlowWalk, mode, guide, startGuide }) {
  const t = (en, tr) => language === 'tr' ? tr : en;
  const [shot, setShot] = useState('overview');
  const [descriptions, setDescriptions] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const [consent, setConsent] = useState(false);
  const [captureState, setCaptureState] = useState(null);
  const [fullscreenError, setFullscreenError] = useState(false);
  const label = telemetryLabel(mode, language);
  const sound = (name, en, tr) => <label>{t(en, tr)} <input type="range" min={0} max={100}
    value={Math.round(audioMix[name] * 100)} onChange={(event) => setAudioMix(sanitizeAudioMix({ ...audioMix, [name]: Number(event.target.value) / 100 }))} /></label>;

  const save = async () => {
    setCaptureState('saving');
    try {
      await capture(overlay ? `MATISSE · ${t(...SHOTS[shot])} · ${label}` : '');
      setCaptureState('saved');
    } catch {
      setCaptureState('error');
    }
  };

  return <section className="factory-presentation" aria-label={t('Factory presentation', 'Fabrika sunumu')} data-presentation={presenting ? 'active' : 'settings'}>
    <header><h2>{t('Factory presentation', 'Fabrika sunumu')}</h2>
      <button type="button" onClick={onClose}>{presenting ? t('Exit presentation', 'Sunumdan çık') : t('Close', 'Kapat')}</button>
    </header>
    <div className="presentation-row">
      <label>{t('Simulated lighting', 'Simüle edilen ışık')} <select value={lighting} onChange={(event) => setLighting(event.target.value)}>
        {Object.entries(LIGHTING_PRESETS).map(([key, preset]) => <option key={key} value={key}>{t(...preset.label)}</option>)}
      </select></label>
      {!presenting ? <button type="button" onClick={onStart}>{t('Start presentation', 'Sunumu başlat')}</button> : <>
        <label>{t('Presentation camera', 'Sunum kamerası')} <select value={shot} onChange={(event) => { setShot(event.target.value); controls(event.target.value); }}>
          {Object.entries(SHOTS).map(([key, names]) => <option key={key} value={key}>{t(...names)}</option>)}
        </select></label>
        {document.fullscreenEnabled && <button type="button" onClick={() => onFullscreen().catch(() => setFullscreenError(true))}>{t('Fullscreen', 'Tam ekran')}</button>}
      </>}
    </div>
    {fullscreenError && <p role="status">{t('Fullscreen is unavailable.', 'Tam ekran kullanılamıyor.')}</p>}
    {presenting && <>
      <div className="presentation-row">
        <button type="button" onClick={startGuide}>{t('Guided tour', 'Rehberli tur')}</button>
        {guide.active && <button type="button" onClick={guide.pause}>
          {guide.session?.paused ? t('Resume tour', 'Tura devam et') : t('Pause tour', 'Turu duraklat')}
        </button>}
        <label><input type="checkbox" checked={descriptions} onChange={(e) => setDescriptions(e.target.checked)} />{t('Scenario description', 'Senaryo açıklaması')}</label>
      </div>
      <p>{t('Monitoring station', 'İzleme istasyonu')} · {label} <span className="presentation-divider">|</span> {t('Other workcells · Simulation', 'Diğer hücreler · Simülasyon')}</p>
      {descriptions && <p>{SCENARIOS[shot] ? t(...SCENARIOS[shot]) : t('Six workcells share this factory view.', 'Altı hücre bu fabrika görünümünü paylaşır.')}</p>}
    </>}
    <details><summary>{t('Factory audio and XR', 'Fabrika sesi ve XR')}</summary>
      <div className="presentation-row">
        <label><input type="checkbox" checked={audioMix.muted} onChange={(e) => setAudioMix({ ...audioMix, muted: e.target.checked })} />{t('Mute soundscape', 'Ortam sesini kapat')}</label>
        {sound('master', 'Master', 'Ana ses')}{sound('ambient', 'Ambient', 'Ortam')}{sound('equipment', 'Equipment', 'Ekipman')}
        <label><input type="checkbox" checked={statsEnabled} onChange={(e) => setStatsEnabled(e.target.checked)} />{t('VR performance display', 'VR performans göstergesi')}</label>
        <label><input type="checkbox" checked={slowWalk} onChange={(e) => setSlowWalk(e.target.checked)} />{t('Slow VR walking', 'Yavaş VR yürüyüşü')}</label>
      </div>
      <p>{t('Soundscape uses recorded samples to represent simulated factory activity.', 'Ortam sesi, sanal fabrika etkinliğini kayıtlı ses örnekleriyle canlandırır.')}</p>
    </details>
    {presenting && <details><summary>{t('Save viewport image', 'Görünüm görüntüsünü kaydet')}</summary>
      <p>{t('The viewport may show restricted industrial models. Check that you have permission to save and share this view.', 'Görünüm kısıtlı endüstriyel modeller içerebilir. Bu görünümü kaydetme ve paylaşma izninizi kontrol edin.')}</p>
      <div className="presentation-row">
        <label><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          {t('I have permission to save this view', 'Bu görünümü kaydetme iznim var')}</label>
        <label><input type="checkbox" checked={overlay} onChange={(event) => setOverlay(event.target.checked)} />
          {t('Include caption', 'Bilgi satırını ekle')}</label>
        <button type="button" disabled={!consent || captureState === 'saving'} onClick={save}>{t('Download PNG', 'PNG indir')}</button>
      </div>
      {captureState && <p role="status">{captureState === 'saved' ? t('Image saved locally.', 'Görüntü yerel olarak kaydedildi.')
        : captureState === 'error' ? t('Capture was unavailable.', 'Görüntü alınamadı.') : t('Capturing…', 'Görüntü alınıyor…')}</p>}
    </details>}
  </section>;
}
