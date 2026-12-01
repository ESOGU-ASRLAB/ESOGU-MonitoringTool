import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../LanguageContext';
import { STREAMED_ROBOT_IDS, telemetryLabel } from '../components/telemetryQuality';
import { readRobotFeed, subscribeTelemetryObservations } from '../components/telemetryStream';
import './DataCenter.css';

const MAX_SAMPLES_PER_ROBOT = 100;
const ROBOT_NAMES = { ur10e: 'UR10e', kawasaki: 'Kawasaki RS005L' };
const SAMPLE_QUALITY = {
  valid: ['Valid', 'Geçerli'],
  'clock-skew': ['Clock skew', 'Saat farkı'],
  'stale-at-reception': ['Stale on arrival', 'Alındığında eski'],
};

function UtcTimestamp({ value }) {
  const iso = new Date(value).toISOString();
  return <time dateTime={iso}>{iso.slice(0, -1).replace('T', ' ')}</time>;
}

export default function DataCenter() {
  const { language } = useLanguage();
  const tr = language === 'tr';
  const t = (en, turkish) => tr ? turkish : en;
  const [selectedRobot, setSelectedRobot] = useState('');
  const [samplesByRobot, setSamplesByRobot] = useState({});
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const unsubscribe = subscribeTelemetryObservations(({ sample }) => {
      if (!sample) return;
      setSamplesByRobot((current) => {
        const previous = current[sample.robotId] ?? [];
        return { ...current, [sample.robotId]: [sample, ...previous.slice(0, MAX_SAMPLES_PER_ROBOT - 1)] };
      });
    });
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  const samples = useMemo(() => selectedRobot ? samplesByRobot[selectedRobot] ?? [] : STREAMED_ROBOT_IDS
    .flatMap((id) => samplesByRobot[id] ?? [])
    .sort((a, b) => b.sourceTimestamp - a.sourceTimestamp), [samplesByRobot, selectedRobot]);
  const formatters = useMemo(() => {
    const locale = language === 'tr' ? 'tr-TR' : 'en-GB';
    return [1, 2, 3].map((maximumFractionDigits) => new Intl.NumberFormat(locale, { maximumFractionDigits }));
  }, [language]);
  const [ageFormat, jointFormat, railFormat] = formatters;

  return (
    <div className="data-center">
      <div className="data-center-content">
        <header className="data-center-heading">
          <h1>{t('Data Center', 'Veri Merkezi')}</h1>
          <p>{t('Joint angles and rail positions from the physical robots.', 'Fiziksel robotlardan gelen eklem açıları ve ray konumları.')}</p>
        </header>

        <ul className="data-center-feeds" aria-label={t('Robot telemetry status', 'Robot telemetri durumu')}>
          {STREAMED_ROBOT_IDS.map((id) => {
            const feed = readRobotFeed(id, now);
            return (
              <li key={id}>
                <div className="data-center-feed-heading">
                  <strong>{ROBOT_NAMES[id]}</strong>
                  <span className="data-center-status" data-status={feed.status}>{telemetryLabel(feed.status, language)}</span>
                </div>
                <small>{feed.ageMs == null ? t('Awaiting a valid sample', 'Geçerli örnek bekleniyor')
                  : t(`Last sample ${ageFormat.format(feed.ageMs / 1000)} s ago`, `Son örnek ${ageFormat.format(feed.ageMs / 1000)} sn önce`)}</small>
              </li>
            );
          })}
        </ul>

        <section className="data-center-records" aria-labelledby="data-center-samples">
          <div className="data-center-toolbar">
            <div>
              <h2 id="data-center-samples">{t('Telemetry samples', 'Telemetri örnekleri')}</h2>
              <p>{t(`Up to ${MAX_SAMPLES_PER_ROBOT} samples per robot in this tab. Refreshing clears the list.`,
                `Bu sekmede robot başına en fazla ${MAX_SAMPLES_PER_ROBOT} örnek tutulur. Sayfa yenilendiğinde liste temizlenir.`)}</p>
            </div>
            <label>
              Robot
              <select value={selectedRobot} onChange={(event) => setSelectedRobot(event.target.value)}>
                <option value="">{t('All robots', 'Tüm robotlar')}</option>
                {STREAMED_ROBOT_IDS.map((id) => <option key={id} value={id}>{ROBOT_NAMES[id]}</option>)}
              </select>
            </label>
          </div>
          {samples.length === 0 ? (
            <p className="data-center-empty">{t('Awaiting telemetry samples.', 'Telemetri örnekleri bekleniyor.')}</p>
          ) : (
            <div className="data-center-table" role="region" aria-labelledby="data-center-samples" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Robot</th>
                    <th scope="col" aria-sort="descending">{t('Source time (UTC)', 'Kaynak zamanı (UTC)')}</th>
                    {Array.from({ length: 6 }, (_, i) => <th key={i} scope="col">J{i + 1} (°)</th>)}
                    <th scope="col">{t('Rail (m)', 'Ray (m)')}</th>
                    <th scope="col">{t('Sample quality', 'Örnek kalitesi')}</th>
                  </tr>
                </thead>
                <tbody>
                  {samples.map((sample) => (
                    <tr key={`${sample.robotId}-${sample.sourceTimestamp}`}>
                      <th scope="row">{ROBOT_NAMES[sample.robotId]}</th>
                      <td><UtcTimestamp value={sample.sourceTimestamp} /></td>
                      {sample.joints.map((value, i) => <td key={i}>{jointFormat.format(value)}</td>)}
                      <td>{sample.rail == null ? '—' : railFormat.format(sample.rail)}</td>
                      <td data-quality={sample.quality}>{SAMPLE_QUALITY[sample.quality][tr ? 1 : 0]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
