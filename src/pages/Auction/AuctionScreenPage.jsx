import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import {
  inr,
  resultsPaging,
  styleText,
} from './utils/auctionHelpers.js';
import { useLeagueLive } from './hooks/useLeagueLive.js';
import {
  Avatar,
  BalancesView,
  ClosedScreen,
  FatalBanner,
  HistoryLine,
  LogoImg,
  ResultsView,
  StatsChips,
  TeamStrip,
  getLiveInfo,
} from './components/AuctionComponents.jsx';
import './styles/auction.css';
import './styles/display.css';

export default function AuctionScreenPage() {
  const { leagueSlug } = useParams();
  const [searchParams] = useSearchParams();
  const leagueId = leagueSlug || searchParams.get('l');

  const {
    league,
    teams,
    players,
    live,
    ready,
    connected,
    closed,
    fatalError,
  } = useLeagueLive(leagueId);

  const [scale, setScale] = useState(() =>
    Math.min(window.innerWidth / 1920, window.innerHeight / 1080)
  );
  const [pageIdx, setPageIdx] = useState(0);
  const [popFresh, setPopFresh] = useState(false);
  const lastResultAtRef = useRef(null);

  useEffect(() => {
    const onResize = () =>
      setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (league?.name) document.title = `${league.name} · Big screen`;
  }, [league?.name]);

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

  const screenMode = live?.screen || 'live';
  const totalResPages = ready ? resultsPaging(teams, players).length : 1;

  useEffect(() => {
    if (screenMode !== 'results' || totalResPages <= 1) return;
    const id = setInterval(() => {
      setPageIdx((prev) => (prev + 1) % totalResPages);
    }, 10000);
    return () => clearInterval(id);
  }, [screenMode, totalResPages]);

  if (closed) return <ClosedScreen />;

  const info = getLiveInfo(league, teams, players, live);
  const soldCount = players.filter((p) => p.status === 'sold').length;
  const phaseText = !info.p
    ? 'AUCTION LOBBY'
    : info.sold
      ? 'SOLD'
      : info.unsold
        ? 'UNSOLD'
        : info.phase === 'hammer'
          ? 'GOING… GOING…'
          : 'LIVE BIDDING';

  const showResultModal = screenMode === 'live' && info.p && (info.sold || info.unsold);

  return (
    <div className={`sb-display stage-body screen-body ${connected ? '' : 'offline'}`}>
      <FatalBanner message={fatalError} />

      <div
        className="stage"
        style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <header className="bs-top">
          <span className="brand-mark">🏏</span>
          <b>{league?.name || 'SportsaalBid'}</b>
          <span className="bs-live">
            <i className={`dot ${connected ? 'on' : ''}`} title={connected ? 'Live' : 'Reconnecting…'} />{' '}
            <span>{phaseText}</span>
          </span>
        </header>

        <main className="bs-main">
          {!info.p ? (
            <div className="bs-idle">
              <span className="eyebrow">
                <i /> {(league?.name || 'SportsaalBid').toUpperCase()}
              </span>
              <h1>Next player coming up…</h1>
              <p>
                {soldCount} of {players.length} players sold · {teams.length} teams
              </p>
            </div>
          ) : (
            <>
              <div className="bs-photo">
                <span className="bs-no">#{info.p.no}</span>
                <div className="bs-av">
                  <Avatar player={info.p} />
                </div>
              </div>
              <div className="bs-info">
                <span className="bs-role">{info.p.role}</span>
                <h1>{info.p.name}</h1>
                <p className="bs-style">{styleText(info.p)}</p>
                <div className="bs-stats">
                  <StatsChips player={info.p} />
                </div>
                <div className="bs-hist">
                  <HistoryLine player={info.p} limit={2} />
                </div>
                <p className="bs-base">
                  Base price <b>{inr(info.p.base)}</b>
                </p>
              </div>
              <div className="bs-bidbox">
                <small>{info.sold ? 'SOLD FOR' : 'CURRENT BID'}</small>
                <div className="bs-bid">{inr(info.amount)}</div>
                {info.active && (
                  <p className="bs-next">
                    Next bid <b>{inr(info.next)}</b>
                  </p>
                )}
              </div>
            </>
          )}
        </main>

        <footer className="bs-teams">
          <TeamStrip league={league} teams={teams} players={players} live={live} />
        </footer>

        {showResultModal && (
          <div
            className={`bs-result ${info.sold ? 'sold' : 'unsold'} ${popFresh ? 'pop' : ''}`}
            style={{ '--tc': info.buyer?.color || '#ff5d5d' }}
          >
            {info.sold ? (
              <div className="bsr-card">
                <div className="bsr-av">
                  <Avatar player={info.p} />
                </div>
                <small>
                  #{info.p.no} {info.p.name}
                </small>
                <LogoImg team={info.buyer} className="bsr-logo" />
                <h2>SOLD TO</h2>
                <h1>{info.buyer?.name || ''}</h1>
                <div className="bsr-amt">{inr(info.amount)}</div>
              </div>
            ) : (
              <div className="bsr-card">
                <div className="bsr-av">
                  <Avatar player={info.p} />
                </div>
                <small>
                  #{info.p.no} {info.p.name}
                </small>
                <h1>UNSOLD</h1>
              </div>
            )}
          </div>
        )}

        {screenMode !== 'live' && ready && (
          <div className={`bs-mode mode-${screenMode}`}>
            {screenMode === 'balances' ? (
              <BalancesView league={league} teams={teams} players={players} />
            ) : (
              <ResultsView
                league={league}
                teams={teams}
                players={players}
                bigScreen
                pageIndex={pageIdx}
              />
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className="fs-btn"
        title="Full screen"
        onClick={() => {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          } else {
            document.documentElement.requestFullscreen().catch(() => {});
          }
        }}
      >
        ⛶ Full screen
      </button>
    </div>
  );
}
