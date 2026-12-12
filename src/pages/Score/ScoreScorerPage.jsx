import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ScoreHeader from './components/ScoreHeader.jsx';
import { mountScoreScorer } from './utils/mountScorer.js';
import './styles/scoreStyle.css';

export default function ScoreScorerPage() {
  const navigate = useNavigate();
  const [authorized, setAuthorized] = useState(false);
  const appRef = useRef(null);
  const dlgRef = useRef(null);
  const toastRef = useRef(null);

  useEffect(() => {
    document.title = 'Sportsaal Score · Cricket scorecard';
    document.documentElement.classList.add('sc-score-html');
    document.body.classList.add('sc-score-body');
    return () => {
      document.documentElement.classList.remove('sc-score-html');
      document.body.classList.remove('sc-score-body');
    };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/score/auth', { cache: 'no-store', credentials: 'include' });
        const data = await res.json();
        if (!active) return;
        if (!data.ok) {
          const q = data.code && data.code !== 'login' ? `?why=${encodeURIComponent(data.code)}` : '';
          navigate(`/score/admin-login${q}`, { replace: true });
          return;
        }
        if (!data.me?.admin) {
          navigate('/score', { replace: true });
          return;
        }
        setAuthorized(true);
      } catch {
        if (active) navigate('/score/admin-login', { replace: true });
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  useEffect(() => {
    if (!authorized || !appRef.current || !dlgRef.current || !toastRef.current) return;
    return mountScoreScorer({
      app: appRef.current,
      dlg: dlgRef.current,
      toastEl: toastRef.current,
    });
  }, [authorized]);

  return (
    <div className="sc-score-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <ScoreHeader
        homeTo="/score/scorer#/"
        homeLabel="Sportsaal Score, all matches"
        right={
          <nav className="top-nav">
            <a className="nav-link" href="#/">
              Matches
            </a>
            <Link className="nav-link" to="/score">
              OBS overlay
            </Link>
            <a className="btn btn-red btn-sm" href="#/new">
              + New match
            </a>
          </nav>
        }
      />

      <main ref={appRef} />

      <footer className="foot">Sportsaal Score · Matches are saved in this browser, on this device.</footer>

      <dialog ref={dlgRef} className="dlg" />
      <div ref={toastRef} className="toast" role="status" aria-live="polite" />
    </div>
  );
}
