import React from 'react';
import { telemetryLabel } from './telemetryQuality';

export default function TelemetrySource({ feed, language }) {
  const tr = language === 'tr';
  const dash = '—';
  const transport = feed.transport === 'open' ? (tr ? 'Bağlı' : 'Connected') : telemetryLabel(feed.transport === 'disconnected' ? 'offline' : 'connecting', language);
  return (
    <dl className="asset-source">
      <div><dt>{tr ? 'Kaynak' : 'Source'}</dt><dd>{tr ? 'SSE üzerinden MongoDB' : 'MongoDB via SSE'}</dd></div>
      <div><dt>{tr ? 'Bağlantı' : 'Connection'}</dt><dd>{transport}</dd></div>
      <div><dt>{tr ? 'Örnek (UTC)' : 'Sample (UTC)'}</dt><dd>{feed.timestamp ? new Date(feed.timestamp).toISOString().replace('T', ' ').slice(0, 23) : dash}</dd></div>
      <div><dt>{tr ? 'Veri yaşı' : 'Data age'}</dt><dd>{feed.ageMs == null ? dash : `${(feed.ageMs / 1000).toFixed(1)} s`}</dd></div>
      <div><dt>{tr ? 'Alım sıklığı' : 'Receive rate'}</dt><dd>{feed.cadenceMs && feed.status === 'live' ? `${(1000 / feed.cadenceMs).toFixed(1)} Hz` : dash}</dd></div>
      <div><dt>{tr ? 'Ray konumu' : 'Rail position'}</dt><dd>{feed.rail == null ? dash : `${feed.rail.toFixed(3)} m`}</dd></div>
    </dl>
  );
}
