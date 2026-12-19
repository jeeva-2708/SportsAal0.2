import React, { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ScorePublicTop from './components/ScorePublicTop.jsx';
import { mountFind } from './utils/mountFind.js';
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

// The public search page: every match and tournament, search by match ID or tournament ID.
// /score/find?id=T12345 is a tournament's page with all its matches. Installable as an app.
function FindView({ search }) {
  const rootRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const toast = makeToast(root);
    const cleanups = [
      addAppHead('/score/manifest.json'),
      keepLinksInApp(root, navigate),
      logoFallback(root),
      mountTopSearch(root, navigate, toast),
      mountShare(root, toast),
      mountInstall(root, toast),
      mountFind(root, search, navigate),
    ];
    return () => cleanups.forEach((fn) => fn && fn());
  }, [search, navigate]);

  return (
    <div className="scw-root" ref={rootRef}>
      <ScorePublicTop shareHidden />

      {/* A tournament: its name and its matches. Shown for /score/find?id=T12345 */}
      <div id="tourBox" hidden>
        <section className="f-thead">
          <div className="f-thead-in">
            <h1 id="tName" />
            <p id="tMeta" />
          </div>
        </section>
        <div className="f-wrap">
          <div id="tLists" />
          <p className="w-foot">
            <Link to="/score/find">All matches and tournaments</Link> · Scorecard by Sportsaal Score
          </p>
        </div>
      </div>

      {/* The search */}
      <div id="searchBox" hidden>
        <section className="f-search">
          <div className="f-search-in">
            <h1>Matches &amp; tournaments</h1>
            <p>Search by the match ID or tournament ID the organiser gave you, or pick from the list.</p>
            <form className="f-form" id="form" autoComplete="off">
              <input
                id="q"
                name="q"
                maxLength={300}
                placeholder="M123456 or T12345"
                aria-label="Match ID or tournament ID"
                autoCapitalize="characters"
                spellCheck="false"
                required
              />
              <button>Open</button>
            </form>
            <p className="f-say" id="say" role="status" />
          </div>
        </section>
        <div className="f-wrap">
          <div id="all" />
          <div id="recent" />
          <p className="w-foot">Scorecard by Sportsaal Score</p>
        </div>
      </div>

      <div id="toast" className="w-toast" role="status" aria-live="polite" />
    </div>
  );
}

export default function ScoreFindPage() {
  const { search } = useLocation();
  return <FindView key={search} search={search} />;
}
