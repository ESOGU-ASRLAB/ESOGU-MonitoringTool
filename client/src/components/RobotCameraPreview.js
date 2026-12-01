import React, { memo, useEffect, useRef, useState } from 'react';
import { FEED_W, FEED_H, registerFeedCanvas } from './robotCameraRegistry';

export default memo(function RobotCameraPreview({ robotId, robotName, language, onFocus, focused, unavailable }) {
  const tr = language === 'tr';
  const canvasRef = useRef(null);
  const [hasFrame, setHasFrame] = useState(false);

  useEffect(() => {
    if (unavailable) return undefined;
    const canvas = canvasRef.current;
    const register = () => registerFeedCanvas(robotId, canvas, () => setHasFrame(true));
    if (typeof IntersectionObserver === 'undefined') return register();

    let unregister;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) unregister ??= register();
      else {
        unregister?.();
        unregister = undefined;
      }
    });
    observer.observe(canvas);
    return () => { observer.disconnect(); unregister?.(); };
  }, [robotId, unavailable]);

  return (
    <button type="button" className="data-center-camera" onClick={onFocus}
      aria-pressed={focused} aria-label={tr ? `${robotName} sanal kameraya odaklan` : `Focus ${robotName} virtual camera`}>
      <canvas ref={canvasRef} width={FEED_W} height={FEED_H} aria-hidden="true" />
      <span className="data-center-camera-label">{tr ? 'Sanal kamera' : 'Virtual camera'}</span>
      {(unavailable || !hasFrame) && <span className="data-center-camera-state">
        {unavailable ? (tr ? 'Kamera kullanılamıyor' : 'Camera unavailable') : (tr ? 'Görüntü bekleniyor' : 'Awaiting image')}
      </span>}
    </button>
  );
});
