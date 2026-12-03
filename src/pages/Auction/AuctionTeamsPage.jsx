import React, { useState, useEffect } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import {
  ROLES,
  balanceOf,
  bidStateOf,
  getSettings,
  inr,
  maxBidOf,
  spentOf,
  squadOf,
  styleText,
} from './utils/auctionHelpers.js';
import { downloadExcel, downloadPDF } from './utils/exports.js';
import { useToast } from './hooks/useToast.js';
import { useLeagueLive } from './hooks/useLeagueLive.js';
import {
  Avatar,
  BalancesView,
  BidTag,
  ClosedScreen,
  FatalBanner,
  LogoImg,
  ResultsView,
  TeamMark,
  ToastBanner,
  getLiveInfo,
} from './components/AuctionComponents.jsx';
import './styles/auction.css';
import './styles/display.css';

export default function AuctionTeamsPage() {
  const { leagueSlug } = useParams();
  const [searchParams] = useSearchParams();
  const leagueId = leagueSlug || searchParams.get('l');
  const { toastState, showToast } = useToast();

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

  const [tab, setTab] = useState('teams');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dlBusy, setDlBusy] = useState('');

  useEffect(() => {
    if (league?.name) document.title = `${league.name} · Teams`;
  }, [league?.name]);

  if (closed) return <ClosedScreen />;

  const s = getSettings(league);
  const screenMode = live?.screen || 'live';
  const info = getLiveInfo(league, teams, players, live);
  const showDownloads = ready && (Boolean(s.ended) || screenMode === 'results');

  const handleDownload = async (kind) => {
    if (!ready) return;
    setDlBusy(kind);
    try {
      if (kind === 'pdf') await downloadPDF(league, teams, players);
      else await downloadExcel(league, teams, players);
    } catch (err) {
      showToast(err.message || 'Download failed', 'warn');
    } finally {
      setDlBusy('');
    }
  };

  const q = search.trim().toLowerCase().replace(/^#/, '');
  const filteredPlayers = players.filter(
    (p) =>
      (!q || p.name.toLowerCase().includes(q) || String(p.no) === q) &&
      (roleFilter === 'all' || p.role === roleFilter) &&
      (statusFilter === 'all' || p.status === statusFilter)
  );

  return (
    <div className={`sb-auction sb-display ${connected ? '' : 'offline'}`}>
      <FatalBanner message={fatalError} />

      <header className="nav">
        <div className="container nav-inner">
          <span className="brand">
            <span className="brand-mark">🏏</span>
            <b>
              Sportsaal<span>Bid</span>
            </b>
          </span>
          <span className="nav-status">
            <i className={`dot ${connected ? 'on' : ''}`} title={connected ? 'Live' : 'Reconnecting…'} />{' '}
            <span id="navLeague">{league?.name || 'Live'}</span>
          </span>
        </div>
      </header>

      <section className="container">
        {showDownloads && (
          <div className="dl-bar">
            <span>📥 Download final squads</span>
            <div>
              <button
                type="button"
                className="btn btn-lime btn-sm"
                disabled={dlBusy === 'xlsx'}
                onClick={() => handleDownload('xlsx')}
              >
                {dlBusy === 'xlsx' ? 'Preparing…' : '⬇ Excel (.xlsx)'}
              </button>{' '}
              <button
                type="button"
                className="btn btn-lime btn-sm"
                disabled={dlBusy === 'pdf'}
                onClick={() => handleDownload('pdf')}
              >
                {dlBusy === 'pdf' ? 'Preparing…' : '⬇ PDF'}
              </button>
            </div>
          </div>
        )}

        {screenMode !== 'live' && ready && (
          <div className={`tv-mode mode-${screenMode}`}>
            {screenMode === 'balances' ? (
              <BalancesView league={league} teams={teams} players={players} />
            ) : (
              <ResultsView league={league} teams={teams} players={players} />
            )}
          </div>
        )}

        {screenMode === 'live' && (
          <div className="tv-live">
            {!info.p ? (
              <div className="tvl-idle">
                <b>{league?.name || ''}</b>
                <span>Auction lobby — waiting for the next player</span>
              </div>
            ) : (
              <>
                <div className="tvl-player">
                  <span className="tvl-av">
                    <Avatar player={info.p} />
                  </span>
                  <div>
                    <span className="pno">#{info.p.no}</span>
                    <b>{info.p.name}</b>
                    <small>
                      {info.p.role}
                      {styleText(info.p) ? ` · ${styleText(info.p)}` : ''} · Base{' '}
                      {inr(info.p.base)}
                    </small>
                  </div>
                </div>
                {info.sold ? (
                  <div
                    className="tvl-state sold"
                    style={{ '--tc': info.buyer?.color || '#c6f36b' }}
                  >
                    <LogoImg team={info.buyer} className="tvl-logo" />
                    SOLD TO {info.buyer?.name || ''}
                    <small>{inr(info.amount)}</small>
                  </div>
                ) : info.unsold ? (
                  <div className="tvl-state unsold">UNSOLD</div>
                ) : (
                  <div className="tvl-bid">
                    <small>{info.phase === 'hammer' ? 'GOING… GOING…' : 'CURRENT BID'}</small>
                    <b>{inr(info.l?.bid || 0)}</b>
                    <span>Next {inr(info.next)}</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="tabs" role="tablist">
          <button
            type="button"
            className={`tab ${tab === 'teams' ? 'active' : ''}`}
            onClick={() => setTab('teams')}
          >
            Teams &amp; squads
          </button>
          <button
            type="button"
            className={`tab ${tab === 'players' ? 'active' : ''}`}
            onClick={() => setTab('players')}
          >
            All players
          </button>
        </div>

        {tab === 'teams' && (
          <div className="panel">
            <div className="tv-teams">
              {teams.length ? (
                teams.map((t) => {
                  const sq = squadOf(players, t.id);
                  const mb = maxBidOf(league, players, live, t.id);
                  const st = bidStateOf(league, players, live, t.id);
                  const cant = st === 'cant';
                  const pct = Math.min(100, (spentOf(players, t.id) / Math.max(1, s.purse)) * 100);

                  return (
                    <article
                      key={t.id}
                      className={`tvt ${cant ? 'cant' : ''} ${st === 'last' ? 'last' : ''}`}
                      style={{ '--tc': t.color }}
                    >
                      <header>
                        <span className="code" style={{ background: t.color }}>
                          <TeamMark team={t} />
                        </span>
                        <div>
                          <strong>{t.name}</strong>
                          <small>
                            {sq.length}/{s.maxSquad} players
                          </small>
                        </div>
                        <BidTag state={st} className="out-tag" />
                      </header>
                      <div className="tvt-money">
                        <div>
                          <small>Balance</small>
                          <b>{inr(balanceOf(league, players, t.id))}</b>
                        </div>
                        <div>
                          <small>Max bid</small>
                          <b>{mb < 0 ? 'Squad full' : inr(mb)}</b>
                        </div>
                        <div>
                          <small>Spent</small>
                          <b>{inr(spentOf(players, t.id))}</b>
                        </div>
                      </div>
                      <div className="bar">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                      <ul className="tvt-squad">
                        {sq.length ? (
                          sq.map((p) => (
                            <li key={p.id}>
                              <span className="mini-av">
                                <Avatar player={p} />
                              </span>
                              <span>
                                #{p.no} {p.name}
                                <small>{p.role}</small>
                              </span>
                              <b>{inr(p.price)}</b>
                            </li>
                          ))
                        ) : (
                          <li className="muted">No players yet</li>
                        )}
                      </ul>
                    </article>
                  );
                })
              ) : (
                <p className="muted">Teams will appear here once the organizer adds them.</p>
              )}
            </div>
          </div>
        )}

        {tab === 'players' && (
          <div className="panel">
            <div className="filters">
              <input
                type="search"
                placeholder="Search by name or #number…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="all">All roles</option>
                {ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All status</option>
                <option value="available">Available</option>
                <option value="live">On the block</option>
                <option value="sold">Sold</option>
                <option value="unsold">Unsold</option>
              </select>
            </div>
            <div className="player-list">
              {filteredPlayers.length ? (
                filteredPlayers.map((p) => {
                  const t = p.team_id ? teams.find((x) => x.id === p.team_id) : null;
                  const st = p.stats || {};
                  const label =
                    p.status === 'sold'
                      ? `Sold · ${t?.short || ''} · ${inr(p.price)}`
                      : p.status === 'live'
                        ? 'On the block'
                        : p.status[0].toUpperCase() + p.status.slice(1);
                  return (
                    <div key={p.id} className="prow">
                      <span className="pav">
                        <Avatar player={p} />
                      </span>
                      <div>
                        <strong>
                          <span className="pno">#{p.no}</span> {p.name}
                        </strong>
                        <small>
                          {p.role}
                          {styleText(p) ? ` · ${styleText(p)}` : ''} · {st.matches || 0}M{' '}
                          {st.runs || 0}R {st.wickets || 0}W
                        </small>
                      </div>
                      <span className="base">Base {inr(p.base)}</span>
                      <div className="prow-actions">
                        <span className={`status ${p.status}`}>{label}</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="muted">No players match.</p>
              )}
            </div>
          </div>
        )}
      </section>

      <footer className="footer">
        <div className="container">Updates live · SportsaalBid</div>
      </footer>

      <ToastBanner toastState={toastState} />
    </div>
  );
}
