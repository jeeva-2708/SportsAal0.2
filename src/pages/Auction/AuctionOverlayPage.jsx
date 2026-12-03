import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import { inr, styleText } from './utils/auctionHelpers.js';
import { useLeagueLive } from './hooks/useLeagueLive.js';
import {
  Avatar,
  ClosedScreen,
  FatalBanner,
  LogoImg,
  StatsChips,
  TeamStrip,
  getLiveInfo,
} from './components/AuctionComponents.jsx';
import './styles/display.css';

export default function AuctionOverlayPage() {
  const { leagueSlug } = useParams();
  const [searchParams] = useSearchParams();
  const leagueId = leagueSlug || searchParams.get('l');
  const showGuides = searchParams.get('guides') === '1';

  const {
    league,
    teams,
    players,
    live,
    ready,
    closed,
    fatalError,
  } = useLeagueLive(leagueId);

  const [scale, setScale] = useState(() =>
    Math.min(window.innerWidth / 1920, window.innerHeight / 1080)
  );
  const [popFresh, setPopFresh] = useState(false);
  const lastResultAtRef = useRef(null);

  useEffect(() => {
    document.title = 'SportsaalBid Stream Overlay';
    const onResize = () =>
      setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const at = live?.result?.at || null;
    if (lastResultAtRef.current === null) {
      lastResultAtRef.current = at || '';
      setPopFresh(false);
    } else if (at && at !== lastResultAtRef.current) {
      lastResultAtRef.current = at;
      setPopFresh(true);
    } else if (!at) {
      setPopFresh(false);
    }
  }, [ready, live?.result?.at]);

  if (closed) return <ClosedScreen isOverlay />;

  const info = getLiveInfo(league, teams, players, live);
  const p = info.p;
  const nT = teams.length;
  const teamsCls = `ov-teams${nT >= 7 ? ' n5 n7' : nT >= 5 ? ' n5' : ''}`;

  return (
    <div className={`sb-display stage-body overlay-body ${showGuides ? 'guides' : ''}`}>
      <FatalBanner message={fatalError} />

      <div
        className="stage ov"
        style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <div className="ov-cam wide">
          <span className="ov-tag">🎥 AUCTION TABLE</span>
          <span className="guide">CAMERA 1 · 16:9 · 1240×698 at (40, 40)</span>
        </div>
        <div className="ov-cam square">
          <span className="ov-tag">🎙 AUCTIONEER</span>
          <span className="guide">CAMERA 2 · SQUARE · 560×560 at (1320, 40)</span>
        </div>

        {/* Player card under the auctioneer camera */}
        <section className="ov-player">
          {p ? (
            <>
              <div className="ovp-top">
                <div className="ovp-av">
                  <Avatar player={p} />
                </div>
                <div>
                  <span className="ovp-no">#{p.no}</span>
                  <h2>{p.name}</h2>
                  <span className="ovp-role">{p.role}</span>
                  <small>{styleText(p)}</small>
                </div>
              </div>
              <div className="ovp-stats">
                <StatsChips player={p} />
              </div>
            </>
          ) : (
            <div className="ovp-idle">
              <b>{league?.name || ''}</b>
              <span>Next player coming up…</span>
            </div>
          )}
        </section>

        {/* Bid bar under the table camera */}
        <section className="ov-bidbar">
          {p ? (
            <>
              <div className="ovb-league">
                <b>{league?.name || ''}</b>
                <span>
                  {info.sold
                    ? 'SOLD'
                    : info.unsold
                      ? 'UNSOLD'
                      : info.phase === 'hammer'
                        ? 'GOING… GOING…'
                        : 'LIVE AUCTION'}
                </span>
              </div>
              <div className="ovb-amt">
                <small>{info.sold ? 'SOLD FOR' : 'CURRENT BID'}</small>
                <b>{info.unsold ? '—' : inr(info.amount)}</b>
              </div>
              <div className="ovb-base">
                <small>BASE</small>
                <b>{inr(p.base)}</b>
                {info.active && (
                  <>
                    <small>NEXT</small>
                    <b>{inr(info.next)}</b>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="ovb-league">
              <b>{league?.name || ''}</b>
              <span>AUCTION LOBBY</span>
            </div>
          )}
        </section>

        {/* Team ticker */}
        <footer className={teamsCls}>
          <TeamStrip
            league={league}
            teams={teams}
            players={players}
            live={live}
            compactMode={nT > 5}
          />
        </footer>

        {p && (info.sold || info.unsold) && (
          <div
            className={`ov-sold ${info.sold ? 'sold' : 'unsold'} ${popFresh ? 'pop' : ''}`}
            style={{ '--tc': info.buyer?.color || '#ff5d5d' }}
          >
            {info.sold ? (
              <>
                <LogoImg team={info.buyer} className="ovs-logo" />
                <small>
                  #{p.no} {p.name}
                </small>
                <b>SOLD TO {info.buyer?.name || ''}</b>
                <span>{inr(info.amount)}</span>
              </>
            ) : (
              <>
                <small>
                  #{p.no} {p.name}
                </small>
                <b>UNSOLD</b>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
