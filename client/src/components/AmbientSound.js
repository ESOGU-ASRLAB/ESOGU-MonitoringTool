import { useEffect, useRef } from 'react';
import { mixedGain } from './factoryGraphics';

const TRACKS = [
  `${process.env.PUBLIC_URL}/assets/audio/car-engine.ogg`,
  `${process.env.PUBLIC_URL}/assets/audio/robot-arm.ogg`,
];
const VOLUME = 0.08;
const DUCKED_VOLUME = 0.03;

export default function AmbientSound({ play = true, ducked = false, mix }) {
  const audioRefs = useRef([]);
  const volumeRef = useRef(null);
  const base = ducked ? DUCKED_VOLUME : VOLUME;
  volumeRef.current = mix ? [mixedGain(mix, 'ambient', base), mixedGain(mix, 'equipment', base)] : [base, base];

  useEffect(() => {
    if (!play) return undefined;
    const audios = audioRefs.current.filter(Boolean);
    const tryPlay = () => audios.forEach((audio, index) => {
      audio.volume = volumeRef.current[index];
      const result = audio.play();
      result?.catch((error) => {
        if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
          console.error('Background ambience playback failed:', error);
        }
      });
    });
    tryPlay();
    const events = ['pointerdown', 'keydown', 'touchstart'];
    const onGesture = () => {
      tryPlay();
      events.forEach((event) => window.removeEventListener(event, onGesture));
    };
    events.forEach((event) => window.addEventListener(event, onGesture));

    return () => {
      events.forEach((event) => window.removeEventListener(event, onGesture));
      audios.forEach((audio) => audio.pause());
    };
  }, [play]);

  useEffect(() => {
    const targets = volumeRef.current;
    const elements = audioRefs.current.filter(Boolean);
    if (!mix || !play) {
      elements.forEach((audio, index) => { audio.volume = targets[index]; });
      return undefined;
    }
    const from = elements.map((audio) => audio.volume);
    let frame = 0;
    let start;
    const update = (now) => {
      start ??= now;
      const blend = Math.min(1, (now - start) / 160);
      elements.forEach((audio, index) => { audio.volume = Math.max(0, Math.min(1, from[index] * (1 - blend) + targets[index] * blend)); });
      if (blend < 1) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [ducked, play, mix]);

  return (
    <>
      {TRACKS.map((src, index) => (
        <audio
          key={src}
          ref={(audio) => { audioRefs.current[index] = audio; }}
          src={src}
          loop
          preload="none"
          aria-hidden="true"
        />
      ))}
    </>
  );
}
