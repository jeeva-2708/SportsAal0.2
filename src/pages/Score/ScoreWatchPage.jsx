import React, { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ScorePublicTop from './components/ScorePublicTop.jsx';
import { mountWatch } from './utils/mountWatch.js';
import {
  addAppHead,
  keepLinksInApp,
  logoFallback,
  makeToast,
  mountInstall,
  mountShare,
  mountTopSearch,
} from './utils/publicShared.js';
import './styles/scoreWatch.css';

// The public viewer page for players and fans: YouTube live plus the scorecard. Read-only.
//   /score/watch?v=<viewer id>   a stream's link: always shows whatever match that stream is on
//   /score/watch?m=<match id>    one match's own link (M + 6 digits)
function WatchView({ search }) {
  const rootRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    document.title = 'Live score · Sportsaal Score';
    const toast = makeToast(root);
    const params = new URLSearchParams(search);
    const m = (params.get('m') || '').toUpperCase();
    const v = params.get('v') || '';
    const ask = /^M\d{6}$/.test(m) ? 'm=' + m : /^w[a-f0-9]{11}$/.test(v) ? 'v=' + v : '';
    const cleanups = [
      ask ? addAppHead('/api/score/watch?manifest=1&' + ask) : addAppHead('/score/manifest.json'),
      keepLinksInApp(root, navigate),
      logoFallback(root),
      mountTopSearch(root, navigate, toast),
      mountShare(root, toast),
      mountInstall(root, toast),
      mountWatch(root, search),
    ];
    return () => cleanups.forEach((fn) => fn && fn());
  }, [search, navigate]);

  return (
    <div className="scw-root" ref={rootRef}>
      <ScorePublicTop />

      <div className="w-problem" id="problem" hidden />
      <p className="w-problem-more" id="problemMore" hidden>
        <Link className="w-link" to="/score/find">
          Search by match ID or tournament ID
        </Link>
      </p>

      <main className="w-main" id="main" hidden>
        <section className="w-video" id="videoBox" hidden>
          <div className="w-frame">
            <iframe
              id="yt"
              title="Live video"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </section>
        <section className="w-side">
          <div className="w-hero" id="hero" />
          <a className="w-tour" id="tour" hidden />
          <nav className="w-tabs" id="tabs" role="tablist">
            <button type="button" role="tab" data-tab="live">
              Live
            </button>
            <button type="button" role="tab" data-tab="card">
              Scorecard
            </button>
            <button type="button" role="tab" data-tab="info">
              Info
            </button>
          </nav>
          <div className="w-body" id="body" />
          <p className="w-foot" id="foot">
            Scorecard by Sportsaal Score
          </p>
        </section>
      </main>

      <div id="toast" className="w-toast" role="status" aria-live="polite" />
    </div>
  );
}

export default function ScoreWatchPage() {
  const { search } = useLocation();
  // A fresh page for each link, so nothing of the last match is left on screen.
  return <WatchView key={search} search={search} />;
}
