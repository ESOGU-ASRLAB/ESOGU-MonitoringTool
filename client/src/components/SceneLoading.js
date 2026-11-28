import React from 'react';
import { useLanguage } from '../LanguageContext';
import './SceneLoading.css';

export default function SceneLoading({ background = false }) {
  const { language } = useLanguage();
  return <div className={background ? "scene-progress" : "scene-loading"} role="status" aria-live="polite">
    <span className="scene-loading-spinner" aria-hidden="true" />
    <span>{background ? (language === 'tr' ? 'Hücreler yükleniyor…' : 'Loading workcells…')
      : language === 'tr' ? '3B fabrika yükleniyor…' : 'Loading the 3D factory…'}</span>
  </div>;
}
