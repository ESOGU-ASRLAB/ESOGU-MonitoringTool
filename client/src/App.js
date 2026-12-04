import React, { lazy, Suspense, useEffect, useState } from 'react';
import './App.css';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AmbientSound from './components/AmbientSound';
import { DEFAULT_AUDIO_MIX } from './components/factoryGraphics';
import { useTelemetryStream } from './components/telemetryStream';
import Documentation from './pages/Documentation';
import VRIntegration from './pages/VRIntegration';
import DataCenter from './pages/DataCenter';
import RobotKinematics from './pages/RobotKinematics';
import { LanguageProvider } from './LanguageContext';
import SceneLoading from './components/SceneLoading';

/*
 * A lazy page that heals a poisoned chunk.
 *
 * During a deploy a browser can ask for a new chunk a moment before the host
 * has it. Cloudflare Pages then answered with index.html and a 200, the zone's
 * browser TTL told the browser to keep that for 4 hours, and the twin stayed a
 * blank page on that browser -- only a private window or a cleared cache
 * brought it back. So on a ChunkLoadError, fetch the chunk again past the
 * browser cache (which also overwrites the bad copy there) and retry; if the
 * chunk is really gone -- a page from an older deploy -- reload once to pick
 * up the current index.html.
 *
 * The build also writes build/404.html (package.json postbuild). With one at
 * the top level Pages stops answering unknown paths with index.html and a 200
 * and sends a 404 instead, so no browser or service worker keeps a page as a
 * script or a mesh. /docs and /vr are real files, so nothing needed the old
 * fallback.
 */
const RELOADED_KEY = 'chunk-reload-at';
const CHUNK_RETRIES = 4;

function lazyWithRecovery(load) {
  return lazy(async () => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await load();
      } catch (error) {
        if (error?.name !== 'ChunkLoadError') throw error;
        if (attempt < CHUNK_RETRIES) {
          // webpack forgets a failed chunk, so the retry asks for it again,
          // and finds this fresh copy in the browser cache.
          if (error.request) await fetch(error.request, { cache: 'reload' }).catch(() => {});
          continue;
        }
        let canReload = false;
        try {
          const last = Number(sessionStorage.getItem(RELOADED_KEY)) || 0;
          if (Date.now() - last > 60000) {
            sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
            canReload = true;
          }
        } catch {
          // Without storage a second reload looks like the first: never loop.
        }
        if (!canReload) throw error;
        window.location.reload();
        return new Promise(() => {});
      }
    }
  });
}

// Lazy so /docs and /vr never evaluate the scene modules: Factory, Bus, Drone
// and Worker call useGLTF.preload at import time, which would start ~2 MB of
// GLB downloads on pages that show no 3D at all.
const DigitalTwin = lazyWithRecovery(() => import('./pages/DigitalTwin'));
const Verification = lazyWithRecovery(() => import('./pages/Verification'));

const isDocs = () => /^\/docs\/?$/.test(window.location.pathname);
const isVR = () => /^\/vr\/?$/.test(window.location.pathname);
const isVerification = () => /^\/vv\/?$/.test(window.location.pathname);
const isDataCenter = () => /^\/data\/?$/.test(window.location.pathname);
const isRobotKinematics = () => /^\/kinematics\/?$/.test(window.location.pathname);

// The twin and Data Center use the full stream cadence. The guides only show the badge.
const TELEMETRY_STREAM_MS = 250;
const GUIDE_STREAM_MS = 2000;
const AMBIENT_SOUND_STORAGE_KEY = 'matisse-ambient-sound';

function readAmbientSoundEnabled() {
  try {
    return localStorage.getItem(AMBIENT_SOUND_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export default function App() {
  const onGuide = isDocs() || isVR() || isVerification() || isRobotKinematics();
  const workspace = !onGuide && !isDataCenter();
  // One telemetry stream per page, for the navbar's badge on every page and
  // for the twin's arms or the Data Center table.
  const liveStatus = useTelemetryStream(onGuide ? GUIDE_STREAM_MS : TELEMETRY_STREAM_MS);
  const [workspaceDataMode, setWorkspaceDataMode] = useState(null);
  const [ambientSoundEnabled, setAmbientSoundEnabled] = useState(readAmbientSoundEnabled);
  const [ambientSoundDucked, setAmbientSoundDucked] = useState(false);
  const [immersiveAudio, setImmersiveAudio] = useState(false);
  const [audioMix, setAudioMix] = useState(DEFAULT_AUDIO_MIX);
  const [showVerification, setShowVerification] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(AMBIENT_SOUND_STORAGE_KEY, String(ambientSoundEnabled)); } catch { /* Storage is optional. */ }
  }, [ambientSoundEnabled]);

  return (
    <LanguageProvider>
    <div className={workspace ? "app-shell app-shell--workspace" : "app-shell"}>
      <Navbar
        liveStatus={workspace ? workspaceDataMode || liveStatus : liveStatus}
        workspace={workspace}
        onOpenVerification={workspace ? () => setShowVerification(true) : undefined}
        ambientSoundEnabled={ambientSoundEnabled}
        onToggleAmbientSound={() => setAmbientSoundEnabled((enabled) => !enabled)}
      />
      <AmbientSound play={ambientSoundEnabled && !immersiveAudio} ducked={ambientSoundDucked} mix={audioMix} />
      <main className="app-main">
        {isDocs() ? <Documentation /> : isVR() ? <VRIntegration /> : isDataCenter() ? <DataCenter /> : isRobotKinematics() ? <RobotKinematics /> : (
          <Suspense fallback={<SceneLoading />}>
            {isVerification() ? <Verification /> : <DigitalTwin liveStatus={liveStatus} onDataMode={setWorkspaceDataMode}
              onBackgroundAudioDucked={setAmbientSoundDucked} onImmersiveAudio={setImmersiveAudio} audioMix={audioMix} setAudioMix={setAudioMix} />}
          </Suspense>
        )}
      </main>
      {showVerification && <Suspense fallback={<SceneLoading />}><Verification onClose={() => setShowVerification(false)} /></Suspense>}
      <Footer />
    </div>
    </LanguageProvider>
  );
}
