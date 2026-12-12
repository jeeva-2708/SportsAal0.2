import React, { useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { mountScoreOverlay } from './utils/mountOverlay.js';
import './styles/scoreOverlay.css';

export default function ScoreOverlayPage() {
  const { streamKey: paramKey } = useParams();
  const [searchParams] = useSearchParams();
  const stageRef = useRef(null);

  const rawKey = paramKey || searchParams.get('k') || 'main';
  const streamKey = /^[a-z0-9]{1,12}$/.test(rawKey) ? rawKey : 'main';
  const demoOk = searchParams.get('demo') === '1';

  useEffect(() => {
    document.title = 'Sportsaal score overlay';
    document.documentElement.classList.add('sc-overlay-html');
    document.body.classList.add('sc-overlay-body');
    const stage = stageRef.current;
    const cleanup = stage ? mountScoreOverlay(stage, { streamKey, demoOk }) : undefined;
    return () => {
      cleanup?.();
      document.documentElement.classList.remove('sc-overlay-html');
      document.body.classList.remove('sc-overlay-body');
    };
  }, [streamKey, demoOk]);

  return (
    <div className="sc-overlay-shell" style={{ position: 'fixed', inset: 0, background: 'transparent' }}>
      <div className="stage" ref={stageRef} />
    </div>
  );
}
