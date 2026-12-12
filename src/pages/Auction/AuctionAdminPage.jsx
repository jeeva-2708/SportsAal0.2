import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams, useParams } from 'react-router-dom';
import { auctionApi } from './utils/auctionApi.js';
import {
  ROLES,
  balanceOf,
  bidStateOf,
  canAffordBid,
  compact,
  getSettings,
  inr,
  isLiveActive,
  maxBidOf,
  rangesText,
  rememberLeague,
  spentOf,
  squadFullOf,
  squadOf,
  stepForAmount,
  styleText,
  whenText,
  whyNotTeam,
} from './utils/auctionHelpers.js';
import { downloadCsv, downloadExcel, downloadPDF } from './utils/exports.js';
import { useToast } from './hooks/useToast.js';
import { useLeagueLive } from './hooks/useLeagueLive.js';
import {
  AccessBar,
  Avatar,
  BidTag,
  ClosedScreen,
  FatalBanner,
  HistoryLine,
  LinksList,
  SettingsForm,
  StatsChips,
  TeamMark,
  ToastBanner,
} from './components/AuctionComponents.jsx';
import './styles/auction.css';

const SCREEN_NAMES = {
  live: 'the live auction',
  balances: 'team balances',
  results: 'final results',
};

export default function AuctionAdminPage() {
  const { leagueSlug, key: paramKey } = useParams();
  const [searchParams] = useSearchParams();
  const leagueId = leagueSlug || searchParams.get('l');
  const accessKey = paramKey || searchParams.get('k');

  const { toastState, showToast, copyText } = useToast();
  const holdLiveRef = useRef(false);

  const {
    league,
    setLeague,
    teams,
    players,
    live,
    setLive,
    access,
    ready,
    connected,
    closed,
    fatalError,
    loadLeague,
    refreshAccess,
  } = useLeagueLive(leagueId, {
    requireRole: 'admin',
    accessKey,
    holdLiveRef,
  });

  const [keys, setKeys] = useState(null);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem('pitchbid-muted') === '1';
    } catch {
      return false;
    }
  });
  const [keysOpen, setKeysOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [squadTeamId, setSquadTeamId] = useState(null);
  const [tab, setTab] = useState('players');

  // Sale box
  const [pending, setPending] = useState(null); // 'sold' | 'unsold' | null
  const [pickTeamId, setPickTeamId] = useState(null);
  const [confirmMsg, setConfirmMsg] = useState({ text: '', warn: false });
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Pick player & filters
  const [pickNo, setPickNo] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [reSel, setReSel] = useState(() => new Set());
  const [banner, setBanner] = useState(null);
  const [bumpKey, setBumpKey] = useState(0);
  const [dlBusy, setDlBusy] = useState('');

  const pickNoRef = useRef(null);
  const audioCtxRef = useRef(null);
  const bannerTimerRef = useRef(null);

  // Ordered action queue matching admin.js send/pump
  const queueRef = useRef([]);
  const busyRef = useRef(false);
  const lastServerUpdatedAtRef = useRef(null);

  useEffect(() => {
    if (!busyRef.current && live?.updated_at) {
      lastServerUpdatedAtRef.current = live.updated_at;
    }
  }, [live?.updated_at]);

  const send = useCallback(
    (fn) =>
      new Promise((resolve, reject) => {
        queueRef.current.push({ fn, resolve, reject });
        holdLiveRef.current = true;
        if (busyRef.current) return;
        (async () => {
          busyRef.current = true;
          while (queueRef.current.length) {
            const job = queueRef.current.shift();
            try {
              const data = await job.fn();
              if (data?.updated_at) {
                lastServerUpdatedAtRef.current = data.updated_at;
              }
              if (data && data.league_id && !queueRef.current.length) {
                setLive(data);
              }
              job.resolve(data);
            } catch (err) {
              job.reject(err);
              queueRef.current.length = 0;
              try {
                const snap = await loadLeague();
                if (snap?.live?.updated_at) {
                  lastServerUpdatedAtRef.current = snap.live.updated_at;
                }
              } catch {
                // ignore
              }
            }
          }
          busyRef.current = false;
          holdLiveRef.current = false;
        })();
      }),
    [loadLeague, setLive]
  );

  const beep = useCallback(
    (freq = 880, dur = 0.09) => {
      if (muted) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioCtxRef.current = audioCtxRef.current || new AudioCtx();
        const ctx = audioCtxRef.current;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = freq;
        o.connect(g);
        g.connect(ctx.destination);
        g.gain.setValueAtTime(0.12, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        o.start();
        o.stop(ctx.currentTime + dur);
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const showBanner = useCallback((kind, title, sub) => {
    setBanner({ kind, title, sub });
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setBanner(null), 2300);
  }, []);

  useEffect(() => {
    if (!ready || !league) return;
    document.title = `${league.name} · Auctioneer`;
    auctionApi
      .getLinks(leagueId, accessKey)
      .then((k) => {
        setKeys(k);
        rememberLeague({
          id: league.id,
          slug: league.slug || league.id,
          name: league.name,
          admin_key: k.admin_key,
          org_key: k.org_key,
          created: Date.parse(league.created_at),
        });
      })
      .catch(() => {});
  }, [ready, league, leagueId, accessKey]);

  const s = getSettings(league);
  const ended = Boolean(s.ended);
  const needsStart = Boolean(access && access.customer && !access.started_at);
  const active = isLiveActive(live);
  const screenMode = live?.screen || 'live';
  const curPlayer = live?.player_id ? players.find((p) => p.id === live.player_id) : null;

  const setScreen = useCallback(
    async (mode) => {
      if (!live) return;
      const prev = live.screen || 'live';
      setLive((l) => (l ? { ...l, screen: mode } : l));
      try {
        await send(() => auctionApi.setScreen(leagueId, accessKey, mode));
        if (mode !== prev) {
          showToast(`Big screen & teams link now show ${SCREEN_NAMES[mode]}`);
        }
      } catch (err) {
        setLive((l) => (l ? { ...l, screen: prev } : l));
        showToast(err.message, 'warn');
      }
    },
    [live, leagueId, accessKey, send, setLive, showToast]
  );

  const loadPlayer = useCallback(
    async (p) => {
      if (!p) return;
      if (isLiveActive(live)) {
        showToast('Finish the current player first (Sold or Unsold).', 'warn');
        return;
      }
      if (p.status === 'sold') {
        showToast(`#${p.no} ${p.name} is already sold.`, 'warn');
        return;
      }
      if (ended) {
        showToast('The auction has ended — click “Reopen auction” to continue.', 'warn');
        return;
      }
      if (needsStart) {
        showToast('Click “▶ Start auction” first.', 'warn');
        return;
      }
      try {
        if (screenMode !== 'live') setScreen('live');
        await send(() => auctionApi.loadPlayer(leagueId, accessKey, p.id));
        setPickNo('');
        pickNoRef.current?.blur();
        beep(760);
      } catch (err) {
        showToast(err.message, 'warn');
      }
    },
    [live, ended, needsStart, screenMode, setScreen, send, leagueId, accessKey, beep, showToast]
  );

  const pickByNumber = useCallback(
    (n) => {
      const p = players.find((x) => x.no === n);
      if (!p) {
        showToast(`No player with number #${n}.`, 'warn');
        return;
      }
      loadPlayer(p);
    },
    [players, loadPlayer, showToast]
  );

  const nextPlayer = useCallback(() => {
    let pool = players.filter((p) => p.status === 'available');
    if (!pool.length) pool = players.filter((p) => p.status === 'unsold');
    if (!pool.length) {
      showToast('Every player has been sold. 🏆');
      return;
    }
    loadPlayer(pool[Math.floor(Math.random() * pool.length)]);
  }, [players, loadPlayer, showToast]);

  const raise = useCallback(() => {
    if (!isLiveActive(live)) {
      showToast('Load a player first — press # and type the number.');
      return;
    }
    const nb = Number(live.bid) + stepForAmount(league, Number(live.bid));
    const nextLog = [nb, ...(live.log || [])].slice(0, 60);
    setLive((l) => (l ? { ...l, bid: nb, log: nextLog, phase: 'bidding' } : l));
    beep(990);
    setBumpKey((k) => k + 1);
    send(() =>
      auctionApi.setBid(leagueId, accessKey, nb, nextLog, false, lastServerUpdatedAtRef.current)
    ).catch((e) => showToast(e.message, 'warn'));
  }, [live, league, leagueId, accessKey, beep, send, setLive, showToast]);

  const lower = useCallback(() => {
    if (!isLiveActive(live) || !live?.log?.length) return;
    const nextLog = live.log.slice(1);
    const p = players.find((x) => x.id === live.player_id);
    const nb = nextLog[0] ?? p?.base ?? 0;
    setLive((l) => (l ? { ...l, bid: nb, log: nextLog, phase: 'bidding' } : l));
    beep(600);
    send(() =>
      auctionApi.setBid(leagueId, accessKey, nb, nextLog, false, lastServerUpdatedAtRef.current)
    ).catch((e) => showToast(e.message, 'warn'));
  }, [live, players, leagueId, accessKey, beep, send, setLive, showToast]);

  const askConfirm = useCallback(
    (kind) => {
      if (!isLiveActive(live)) {
        showToast('Load a player first.');
        return;
      }
      setPending(kind);
      setPickTeamId(null);
      setConfirmMsg({ text: '', warn: false });
      setLive((l) => (l ? { ...l, phase: 'hammer' } : l));
      send(() => auctionApi.setTimer(leagueId, accessKey, true, 'hammer')).catch(() => {});
    },
    [live, leagueId, accessKey, send, setLive, showToast]
  );

  const chooseTeam = useCallback(
    (id) => {
      const t = teams.find((x) => x.id === id);
      if (!t || !live) return;
      if (!canAffordBid(league, players, live, t.id, live.bid)) {
        beep(200, 0.15);
        setConfirmMsg({ text: whyNotTeam(league, players, live, t) + '.', warn: true });
        return;
      }
      setPickTeamId(t.id);
      setConfirmMsg({ text: '', warn: false });
      beep(880, 0.05);
    },
    [teams, league, players, live, beep]
  );

  const cancelConfirm = useCallback(() => {
    if (!pending) return;
    setPending(null);
    setPickTeamId(null);
    setConfirmMsg({ text: '', warn: false });
    if (isLiveActive(live)) {
      setLive((l) => (l ? { ...l, phase: 'bidding' } : l));
      send(() => auctionApi.setTimer(leagueId, accessKey, true, 'bidding')).catch(() => {});
    }
  }, [pending, live, leagueId, accessKey, send, setLive]);

  const doConfirm = useCallback(async () => {
    if (!pending || !live?.player_id) return;
    const p = players.find((x) => x.id === live.player_id);
    if (pending === 'sold') {
      const t = pickTeamId ? teams.find((x) => x.id === pickTeamId) : null;
      if (!t) {
        setConfirmMsg({ text: 'Select the buying team first — press its letter.', warn: true });
        return;
      }
      if (!canAffordBid(league, players, live, t.id, live.bid)) {
        setConfirmMsg({ text: whyNotTeam(league, players, live, t) + '.', warn: true });
        return;
      }
      setConfirmBusy(true);
      try {
        await send(() => auctionApi.sell(leagueId, accessKey, t.id));
        setPending(null);
        setPickTeamId(null);
        showBanner('sold', `SOLD! ${inr(live.bid)}`, `#${p.no} ${p.name} → ${t.name}`);
        beep(520, 0.25);
      } catch (err) {
        setConfirmMsg({ text: err.message, warn: true });
      } finally {
        setConfirmBusy(false);
      }
    } else {
      setConfirmBusy(true);
      try {
        await send(() => auctionApi.unsold(leagueId, accessKey));
        setPending(null);
        showBanner('unsold', 'UNSOLD', `#${p.no} ${p.name}`);
        beep(220, 0.25);
      } catch (err) {
        setConfirmMsg({ text: err.message, warn: true });
      } finally {
        setConfirmBusy(false);
      }
    }
  }, [
    pending,
    live,
    players,
    pickTeamId,
    teams,
    league,
    leagueId,
    accessKey,
    send,
    showBanner,
    beep,
  ]);

  const undoResult = async () => {
    if (!window.confirm('Undo the last Sold/Unsold and put the player back on the block?')) return;
    try {
      await send(() => auctionApi.undoResult(leagueId, accessKey));
      showToast('Result undone — player is back on the block');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  const startAuction = async () => {
    if (!needsStart) return;
    const until = new Date(Date.now() + 12 * 3600000).toISOString();
    if (
      !window.confirm(
        `Start the auction now?\n\n⏱ Your access time starts now: up to 12 hours (until about ${whenText(
          until
        )}).\nAfter you End the auction, access closes 5 hours later.\n\nMake sure teams and players are ready.`
      )
    ) {
      return;
    }
    try {
      await auctionApi.startAuction(leagueId, accessKey);
      await refreshAccess();
      showToast('▶ Auction started. Load the first player.');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  const saveEnded = async (isEnded) => {
    const next = {
      ...s,
      ended: isEnded,
      endedAt: isEnded ? new Date().toISOString() : null,
    };
    const updated = await auctionApi.saveSettings(leagueId, accessKey, league.name, next);
    setLeague(updated);
  };

  const endAuction = async () => {
    if (active) {
      showToast('Finish the current player first (Sold or Unsold).', 'warn');
      return;
    }
    const sold = players.filter((p) => p.status === 'sold');
    const total = sold.reduce((sum, p) => sum + Number(p.price || 0), 0);
    let rental = '';
    if (access && access.customer) {
      rental = access.first_ended_at
        ? `\n\n⏱ Access still closes at ${whenText(access.ends_at)} (counted from your first End auction).`
        : `\n\n⚠ IMPORTANT: your access will close 5 HOURS after this first End auction (at about ${whenText(
            new Date(Date.now() + 5 * 3600000).toISOString()
          )}).\nYou can still Reopen and make changes until then. Ending again later does not add time.\nDownload the Excel/PDF before then.`;
    }
    if (
      !window.confirm(
        `End the auction?\n\n${sold.length} players sold · ${inr(
          total
        )} spent.\nThe big screen and teams link will show the final results, and you can download them as Excel or PDF.${rental}`
      )
    ) {
      return;
    }
    try {
      await saveEnded(true);
      if (access && access.customer) await refreshAccess();
      await setScreen('results');
      showToast('🏁 Auction ended — final results are on the big screen');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  const reopenAuction = async () => {
    if (!window.confirm('Reopen the auction so you can keep loading players?')) return;
    try {
      await saveEnded(false);
      await setScreen('live');
      showToast('Auction reopened');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  const reauction = async (ids, allUnsold) => {
    const ps = allUnsold
      ? players.filter((p) => p.status === 'unsold')
      : ids.map((id) => players.find((p) => p.id === id)).filter(Boolean);
    if (!ps.length) return;
    const sold = ps.filter((p) => p.status === 'sold');
    const refund = sold.map(
      (p) => `#${p.no} ${p.name} (${teams.find((t) => t.id === p.team_id)?.short || ''} gets ${inr(p.price)} back)`
    );
    const msg = allUnsold
      ? `Put all ${ps.length} unsold player${ps.length > 1 ? 's' : ''} back in the auction pool?`
      : `Re-auction ${ps.length} player${ps.length > 1 ? 's' : ''}?` +
        (sold.length
          ? `\n\nThese sold players will be released from their team and the money refunded:\n• ${refund.join(
              '\n• '
            )}`
          : '');
    if (!window.confirm(msg)) return;
    try {
      const { count } = await send(() =>
        auctionApi.reauction(
          leagueId,
          accessKey,
          allUnsold ? [] : ps.map((p) => p.id),
          Boolean(allUnsold)
        )
      );
      setReSel(new Set());
      await loadLeague();
      showToast(`${count} player${count === 1 ? '' : 's'} back in the auction pool`);
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!ready) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (pending) {
        if (e.key === 'Enter') {
          e.preventDefault();
          doConfirm();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          cancelConfirm();
          return;
        }
        if (ctrl && k === 'u') {
          e.preventDefault();
          setPending('unsold');
          setConfirmMsg({ text: '', warn: false });
          return;
        }
        if (ctrl && k === 's') {
          e.preventDefault();
          setPending('sold');
          setConfirmMsg({ text: '', warn: false });
          return;
        }
        if (!ctrl && !e.altKey && /^[a-z]$/.test(k) && pending === 'sold') {
          e.preventDefault();
          const t = teams.find((x) => (x.key || '').toLowerCase() === k);
          if (t) chooseTeam(t.id);
          else setConfirmMsg({ text: `No team uses the letter ${k.toUpperCase()}.`, warn: true });
        }
        return;
      }

      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setSquadTeamId(null);
        if (document.activeElement === pickNoRef.current) pickNoRef.current.blur();
        return;
      }

      const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '');
      if (typing || settingsOpen || squadTeamId) return;

      if (ctrl && k === 's') {
        e.preventDefault();
        askConfirm('sold');
        return;
      }
      if (ctrl && k === 'u') {
        e.preventDefault();
        askConfirm('unsold');
        return;
      }
      if (ctrl && k === 'z') {
        e.preventDefault();
        lower();
        return;
      }
      if (ctrl || e.altKey) return;

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (isLiveActive(live)) {
          showToast(
            'Finish this player first (Ctrl+S sold / Ctrl+U unsold), then ← / → for a random next player.'
          );
          return;
        }
        nextPlayer();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        raise();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        lower();
        return;
      }
      if (e.key === '#' || e.key === '/') {
        e.preventDefault();
        pickNoRef.current?.focus();
        return;
      }
      if (/^[0-9]$/.test(e.key) && !isLiveActive(live)) {
        pickNoRef.current?.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [
    ready,
    pending,
    teams,
    settingsOpen,
    squadTeamId,
    live,
    doConfirm,
    cancelConfirm,
    chooseTeam,
    askConfirm,
    lower,
    raise,
    nextPlayer,
    showToast,
  ]);

  if (closed) return <ClosedScreen />;

  const phaseLabel =
    !live || live.phase === 'idle'
      ? 'AUCTION LOBBY'
      : live.phase === 'hammer'
        ? 'HAMMER DOWN'
        : live.phase === 'sold'
          ? 'SOLD'
          : live.phase === 'unsold'
            ? 'UNSOLD'
            : 'LIVE BIDDING';

  const resultBuyer = live?.result?.team_id
    ? teams.find((x) => x.id === live.result.team_id)
    : null;

  const pickedPlayer = pickNo ? players.find((x) => x.no === Number(pickNo)) : null;

  const q = search.trim().toLowerCase().replace(/^#/, '');
  const filteredPlayers = players.filter(
    (p) =>
      (!q || p.name.toLowerCase().includes(q) || String(p.no) === q) &&
      (roleFilter === 'all' || p.role === roleFilter) &&
      (statusFilter === 'all' || p.status === statusFilter)
  );
  const unsoldCount = players.filter((p) => p.status === 'unsold').length;

  const validReSel = [...reSel].filter((id) => {
    const p = players.find((x) => x.id === id);
    return p && (p.status === 'sold' || p.status === 'unsold');
  });

  const soldSorted = players
    .filter((p) => p.status === 'sold')
    .sort((a, b) => b.price - a.price);
  const soldTotal = soldSorted.reduce((sum, p) => sum + Number(p.price || 0), 0);

  const chosenConfirmTeam = pickTeamId ? teams.find((t) => t.id === pickTeamId) : null;
  const squadModalTeam = squadTeamId ? teams.find((t) => t.id === squadTeamId) : null;
  const squadModalPlayers = squadModalTeam ? squadOf(players, squadModalTeam.id) : [];

  return (
    <div className={`sb-auction admin ${connected ? '' : 'offline'}`}>
      <FatalBanner message={fatalError} />

      <header className="nav">
        <div className="container nav-inner">
          <Link to="/auction" className="brand">
            <span className="brand-mark">🏏</span>
            <b>
              Sportsaal<span>Bid</span>
            </b>
          </Link>
          <span className="nav-status">
            <i className={`dot ${connected ? 'on' : ''}`} title={connected ? 'Live' : 'Reconnecting…'} />{' '}
            Auctioneer console
          </span>
        </div>
      </header>

      <section className="container" style={{ marginTop: 20 }}>
        <AccessBar access={access} />

        <div className="console" style={{ marginTop: 14 }}>
          <div className="console-head">
            <div className="league">
              <span className={`dot ${active ? 'on' : ''}`} />
              <div>
                <strong>{fatalError ? "Can't open this league" : league?.name || 'Loading…'}</strong>
                <small>
                  {ready
                    ? `${phaseLabel} · ${teams.length} TEAMS · ${rangesText(league)}`
                    : 'CONNECTING'}
                </small>
              </div>
            </div>
            <div className="head-actions">
              <button
                type="button"
                className="icon-btn"
                title="Keyboard shortcuts"
                onClick={() => setKeysOpen((v) => !v)}
              >
                ⌨
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Auction settings"
                onClick={() => setSettingsOpen(true)}
              >
                ⚙
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Sound on/off"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  try {
                    localStorage.setItem('pitchbid-muted', next ? '1' : '0');
                  } catch {
                    // ignore
                  }
                }}
              >
                {muted ? '🔇' : '🔊'}
              </button>
            </div>
          </div>

          {ended && (
            <div className="ended-bar">
              <div>
                <strong>🏁 Auction ended</strong>
                <small>
                  Final results are on the big screen and the teams link. Download the team squads:
                </small>
              </div>
              <div className="org-link-actions">
                <button
                  type="button"
                  className="btn btn-lime btn-sm"
                  disabled={dlBusy === 'xlsx'}
                  onClick={() => handleDownload('xlsx')}
                >
                  {dlBusy === 'xlsx' ? 'Preparing…' : '⬇ Excel (.xlsx)'}
                </button>
                <button
                  type="button"
                  className="btn btn-lime btn-sm"
                  disabled={dlBusy === 'pdf'}
                  onClick={() => handleDownload('pdf')}
                >
                  {dlBusy === 'pdf' ? 'Preparing…' : '⬇ PDF'}
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={reopenAuction}>
                  Reopen auction
                </button>
              </div>
            </div>
          )}

          <div className="screen-bar">
            <span>📺 Big screen &amp; teams link show:</span>
            <div className="seg">
              <button
                type="button"
                className={screenMode === 'live' ? 'on' : ''}
                onClick={() => setScreen('live')}
              >
                Live auction
              </button>
              <button
                type="button"
                className={screenMode === 'balances' ? 'on' : ''}
                onClick={() => setScreen('balances')}
              >
                💰 Show team balance
              </button>
              <button
                type="button"
                className={screenMode === 'results' ? 'on' : ''}
                onClick={() => setScreen('results')}
              >
                🏆 Final results
              </button>
            </div>
            {needsStart && (
              <button
                type="button"
                className="btn btn-lime btn-sm end-btn start-btn"
                onClick={startAuction}
              >
                ▶ Start auction
              </button>
            )}
            {!ended && !needsStart && (
              <button
                type="button"
                className="btn btn-unsold btn-sm end-btn"
                onClick={endAuction}
              >
                🏁 End auction
              </button>
            )}
          </div>

          <div className="master-bar">
            <form
              className="pick"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(pickNo);
                if (n) pickByNumber(n);
              }}
            >
              <span className="pick-hash">#</span>
              <input
                ref={pickNoRef}
                inputMode="numeric"
                placeholder="Player no."
                maxLength={5}
                value={pickNo}
                onChange={(e) => setPickNo(e.target.value.replace(/\D/g, ''))}
              />
              <button className="btn btn-lime btn-sm" type="submit">
                Load
              </button>
            </form>
            <div className="pick-preview">
              {!pickNo ? (
                <>
                  Type a player number and press <kbd>Enter</kbd> · <kbd>#</kbd> jumps here
                </>
              ) : !pickedPlayer ? (
                <span className="warn">No player #{pickNo}</span>
              ) : (
                <>
                  <span className="mini-av">
                    <Avatar player={pickedPlayer} />
                  </span>
                  <b>
                    #{pickedPlayer.no} {pickedPlayer.name}
                  </b>{' '}
                  · {pickedPlayer.role} · Base {inr(pickedPlayer.base)}
                  {pickedPlayer.status === 'sold' && (
                    <span className="warn">
                      {' '}
                      already sold to{' '}
                      {teams.find((t) => t.id === pickedPlayer.team_id)?.name || ''}
                    </span>
                  )}
                  {pickedPlayer.status === 'live' && <span className="warn"> on the block</span>}
                </>
              )}
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              title="Shortcut: ← or →"
              disabled={Boolean(active) || ended}
              onClick={nextPlayer}
            >
              🎲 Random next (← →)
            </button>
          </div>

          <div className="spotlight">
            <span className="lot">{curPlayer ? `#${curPlayer.no}` : '#—'}</span>
            <div className={`avatar ${curPlayer?.photo ? 'has-photo' : ''}`}>
              <Avatar player={curPlayer} fallback="?" />
            </div>
            <div className="pinfo">
              <h2>{curPlayer ? curPlayer.name : 'Waiting…'}</h2>
              <span className="prole">
                {curPlayer ? curPlayer.role : 'Press # and type a player number'}
              </span>
              <span className="pstyle">{curPlayer ? styleText(curPlayer) : ''}</span>
              <div className="sp-stats">{curPlayer ? <StatsChips player={curPlayer} /> : null}</div>
              <div className="sp-history">
                {curPlayer ? <HistoryLine player={curPlayer} /> : null}
              </div>
            </div>
            <div className="leader-box">
              <small>{live?.phase === 'sold' ? 'SOLD FOR' : 'CURRENT BID'}</small>
              <strong className="big-bid">
                {curPlayer ? inr(live?.phase === 'sold' ? live?.result?.amount : live?.bid) : '—'}
              </strong>
              <span>
                {active
                  ? live?.log?.length
                    ? `${live.log.length} raise${live.log.length > 1 ? 's' : ''}`
                    : 'Opening at base'
                  : curPlayer
                    ? ''
                    : '—'}
              </span>
            </div>
            {live && (live.phase === 'sold' || live.phase === 'unsold') && live.result && (
              <div className={`stamp ${live.phase}`}>
                {live.phase === 'sold' ? (
                  <>
                    SOLD
                    <small>
                      {resultBuyer?.name || ''} · {inr(live.result.amount)}
                    </small>
                  </>
                ) : (
                  'UNSOLD'
                )}
              </div>
            )}
          </div>

          <div className="money-row">
            <div>
              <small>BASE PRICE</small>
              <strong>{curPlayer ? compact(curPlayer.base) : '—'}</strong>
            </div>
            <div>
              <small>CURRENT BID</small>
              <strong>{active ? compact(live.bid) : '—'}</strong>
            </div>
            <div>
              <small>NEXT BID</small>
              <strong>
                {active ? compact(live.bid + stepForAmount(league, live.bid)) : '—'}
              </strong>
            </div>
          </div>

          <div className="bid-pair">
            <button
              type="button"
              className="bid-btn down"
              disabled={!active || !live?.log?.length}
              onClick={lower}
            >
              ▼ Lower
            </button>
            <button
              key={bumpKey}
              type="button"
              className={`bid-btn ${bumpKey > 0 ? 'bump' : ''}`}
              disabled={!active}
              onClick={raise}
            >
              {active
                ? `▲ BID ${inr(live.bid + stepForAmount(league, live.bid))}  (↑)`
                : 'Waiting for a player'}
            </button>
          </div>

          <div className="history-line">
            <span>🕘 BID HISTORY</span>
            <div className="hchips">
              {active && live?.log?.length ? (
                live.log.slice(0, 12).map((a, idx) => <span key={idx}>{inr(a)}</span>)
              ) : (
                <em>{active ? `Opening at base ${inr(curPlayer.base)}` : 'No bids yet'}</em>
              )}
            </div>
          </div>

          <div className="auctioneer">
            <button
              type="button"
              className="btn btn-sold btn-sm"
              disabled={!active}
              onClick={() => askConfirm('sold')}
            >
              🔨 Sold (Ctrl+S)
            </button>
            <button
              type="button"
              className="btn btn-unsold btn-sm"
              disabled={!active}
              onClick={() => askConfirm('unsold')}
            >
              Unsold (Ctrl+U)
            </button>
            {live && (live.phase === 'sold' || live.phase === 'unsold') && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={undoResult}
              >
                ↶ Undo last result
              </button>
            )}
          </div>

          <div className="bidders">
            <div className="row-title">
              <span>
                <i className="dot on" /> TEAM PURSES
              </span>
              <small>
                {teams.length} TEAMS · SQUAD {s.minSquad}–{s.maxSquad}
              </small>
            </div>
            <div className="bidder-grid">
              {teams.length ? (
                teams.map((t) => {
                  const st = bidStateOf(league, players, live, t.id);
                  const cant = st === 'cant';
                  const mb = maxBidOf(league, players, live, t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`bidder ${cant ? 'cant' : ''} ${st === 'last' ? 'last' : ''}`}
                      title={
                        st
                          ? whyNotTeam(league, players, live, t)
                          : active
                            ? `Sell to ${t.name}`
                            : ''
                      }
                      onClick={() => {
                        if (active) {
                          askConfirm('sold');
                          chooseTeam(t.id);
                        }
                      }}
                    >
                      {t.key && <span className="key">{t.key}</span>}
                      <span className="code" style={{ background: t.color }}>
                        <TeamMark team={t} />
                      </span>
                      <span className="tname">{t.name}</span>
                      <span className="tpurse">
                        {squadFullOf(league, players, t.id)
                          ? 'Squad full'
                          : `${compact(balanceOf(league, players, t.id))} · max ${compact(mb)}`}
                      </span>
                      <BidTag state={st} className="out-tag" />
                    </button>
                  );
                })
              ) : (
                <p className="muted">
                  No teams yet — the organizer adds them with the organizer link (Links tab).
                </p>
              )}
            </div>
            <p className="hint">
              <b>1</b> Load player (<kbd>#</kbd> number <kbd>Enter</kbd>, or <kbd>←</kbd>/
              <kbd>→</kbd> random) · <b>2</b> Bid <kbd>↑</kbd> / <kbd>↓</kbd> · <b>3</b>{' '}
              <kbd>Ctrl</kbd>+<kbd>S</kbd> sold or <kbd>Ctrl</kbd>+<kbd>U</kbd> unsold · <b>4</b>{' '}
              team letter + <kbd>Enter</kbd>
            </p>
          </div>

          {keysOpen && (
            <div className="keys-panel">
              <div>
                <kbd>#</kbd>
                <span>
                  Type a player number, then <kbd>Enter</kbd> to load
                </span>
              </div>
              <div>
                <kbd>←</kbd> <kbd>→</kbd>
                <span>Load a random next player</span>
              </div>
              <div>
                <kbd>↑</kbd>
                <span>Raise the bid (step follows the bidding range)</span>
              </div>
              <div>
                <kbd>↓</kbd>
                <span>Take back the last raise</span>
              </div>
              <div>
                <kbd>Ctrl</kbd>+<kbd>S</kbd>
                <span>Sold — opens team selection</span>
              </div>
              <div>
                <kbd>A</kbd>–<kbd>Z</kbd>
                <span>In the sale box: pick the buying team</span>
              </div>
              <div>
                <kbd>Enter</kbd>
                <span>
                  Confirm · <kbd>Esc</kbd> cancel
                </span>
              </div>
              <div>
                <kbd>Ctrl</kbd>+<kbd>U</kbd>
                <span>
                  Unsold, then <kbd>Enter</kbd>
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="tabs" role="tablist">
          {['players', 'teams', 'results', 'links'].map((tName) => (
            <button
              key={tName}
              type="button"
              className={`tab ${tab === tName ? 'active' : ''}`}
              onClick={() => setTab(tName)}
            >
              {tName[0].toUpperCase() + tName.slice(1)}
            </button>
          ))}
        </div>

        {/* PLAYERS TAB */}
        {tab === 'players' && (
          <div className="panel">
            <div className="reauction-bar">
              <div>
                <strong>🔁 Re-auction</strong>
                <small>
                  Put players back in the pool. Tick sold or unsold players below, or pull every
                  unsold player at once.
                </small>
              </div>
              <div className="org-link-actions">
                <button
                  type="button"
                  className="btn btn-lime btn-sm"
                  disabled={!unsoldCount}
                  onClick={() => reauction([], true)}
                >
                  Re-auction all unsold ({unsoldCount})
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={!validReSel.length}
                  onClick={() => reauction(validReSel, false)}
                >
                  Re-auction selected ({validReSel.length})
                </button>
              </div>
            </div>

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

            <div className="player-list" id="playerList">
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
                  const canLoad = !active && (p.status === 'available' || p.status === 'unsold');
                  const reable = p.status === 'sold' || p.status === 'unsold';

                  return (
                    <div key={p.id} className={`prow ${reable ? 'reable' : ''}`}>
                      {reable ? (
                        <input
                          type="checkbox"
                          className="re-tick"
                          checked={reSel.has(p.id)}
                          title="Select for re-auction"
                          onChange={(e) => {
                            const next = new Set(reSel);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            setReSel(next);
                          }}
                        />
                      ) : (
                        <span className="re-tick-gap" />
                      )}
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
                        {reable && (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => reauction([p.id], false)}
                          >
                            🔁 Re-auction
                          </button>
                        )}
                        {p.status !== 'sold' && p.status !== 'live' && (
                          <button
                            type="button"
                            className="link-btn"
                            disabled={!canLoad}
                            onClick={() => {
                              loadPlayer(p);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            Load
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="muted">
                  No players yet — the organizer adds them with the organizer link (Links tab).
                </p>
              )}
            </div>
          </div>
        )}

        {/* TEAMS TAB */}
        {tab === 'teams' && (
          <div className="panel">
            <div className="team-cards">
              {teams.length ? (
                teams.map((t) => {
                  const sq = squadOf(players, t.id).length;
                  const pct = Math.min(100, (spentOf(players, t.id) / Math.max(1, s.purse)) * 100);
                  const mb = maxBidOf(league, players, live, t.id);
                  return (
                    <div
                      key={t.id}
                      className="team-card"
                      onClick={() => setSquadTeamId(t.id)}
                    >
                      <div className="tc-top">
                        <span className="code" style={{ background: t.color }}>
                          <TeamMark team={t} />
                        </span>
                        <div>
                          <strong>{t.name}</strong>
                          <small>
                            {sq}/{s.maxSquad} players
                          </small>
                        </div>
                        <kbd className="tkey">{t.key || '–'}</kbd>
                      </div>
                      <div className="tc-money">
                        <span>
                          Balance<b>{inr(balanceOf(league, players, t.id))}</b>
                        </span>
                        <span style={{ textAlign: 'right' }}>
                          Max bid<b>{mb < 0 ? 'Full' : inr(mb)}</b>
                        </span>
                      </div>
                      <div className="bar">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="muted">No teams yet.</p>
              )}
            </div>
          </div>
        )}

        {/* RESULTS TAB */}
        {tab === 'results' && (
          <div className="panel">
            <div className="results-head">
              <p className="muted">
                {soldSorted.length
                  ? `${soldSorted.length} sold · ${inr(soldTotal)} spent · top buy ${soldSorted[0].name} (${inr(
                      soldSorted[0].price
                    )})`
                  : 'No players sold yet.'}
              </p>
              <div className="org-link-actions">
                <button
                  type="button"
                  className="btn btn-lime btn-sm"
                  disabled={dlBusy === 'xlsx'}
                  onClick={() => handleDownload('xlsx')}
                >
                  {dlBusy === 'xlsx' ? 'Preparing…' : '⬇ Excel (.xlsx)'}
                </button>
                <button
                  type="button"
                  className="btn btn-lime btn-sm"
                  disabled={dlBusy === 'pdf'}
                  onClick={() => handleDownload('pdf')}
                >
                  {dlBusy === 'pdf' ? 'Preparing…' : '⬇ PDF'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => downloadCsv(league, teams, players)}
                >
                  ⬇ CSV
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        'Reset the auction? Every player goes back to available and all sales are cleared. Teams and players are kept.'
                      )
                    ) {
                      return;
                    }
                    try {
                      await send(() => auctionApi.resetAuction(leagueId, accessKey));
                      await loadLeague();
                      showToast('Auction reset');
                    } catch (err) {
                      showToast(err.message, 'warn');
                    }
                  }}
                >
                  Reset auction
                </button>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player</th>
                    <th>Role</th>
                    <th>Team</th>
                    <th>Base</th>
                    <th>Sold for</th>
                  </tr>
                </thead>
                <tbody>
                  {soldSorted.length ? (
                    soldSorted.map((p) => {
                      const t = teams.find((x) => x.id === p.team_id);
                      return (
                        <tr key={p.id}>
                          <td>#{p.no}</td>
                          <td>{p.name}</td>
                          <td>{p.role}</td>
                          <td>
                            <span style={{ color: t?.color }}>●</span> {t?.name || '—'}
                          </td>
                          <td>{inr(p.base)}</td>
                          <td className="price">{inr(p.price)}</td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="muted">
                        Results appear here as players are sold.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LINKS TAB */}
        {tab === 'links' && (
          <div className="panel">
            {keys && (
              <LinksList
                league={league}
                adminKey={keys.admin_key}
                orgKey={keys.org_key}
                onCopy={copyText}
              />
            )}
            <div className="obs-help card-form">
              <h3>Setting up the YouTube overlay in OBS</h3>
              <ol>
                <li>
                  Add your <b>auction-table camera</b> as a Video Capture source. Size it to{' '}
                  <b>1240 × 698</b> at position <b>40, 40</b>.
                </li>
                <li>
                  Add the <b>auctioneer camera</b>. Crop it square and size it to <b>560 × 560</b>{' '}
                  at position <b>1320, 40</b>.
                </li>
                <li>
                  Add a <b>Browser</b> source with the overlay link, width <b>1920</b>, height{' '}
                  <b>1080</b>, and put it <b>on top</b> of both cameras. The camera windows are
                  see-through.
                </li>
                <li>
                  Tip: open the overlay link with <code>&amp;guides=1</code> at the end to see
                  labelled camera boxes while positioning.
                </li>
              </ol>
            </div>
          </div>
        )}
      </section>

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <div
          className="modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false);
          }}
        >
          <div className="modal-card">
            <button
              type="button"
              className="close"
              onClick={() => setSettingsOpen(false)}
            >
              ×
            </button>
            <span className="kicker">AUCTION SETTINGS</span>
            <h3>Purse, squad &amp; bidding range</h3>
            <SettingsForm
              league={league}
              onToast={showToast}
              onSubmit={async (newName, nextSettings) => {
                try {
                  const updated = await auctionApi.saveSettings(
                    leagueId,
                    accessKey,
                    newName,
                    nextSettings
                  );
                  setLeague(updated);
                  setSettingsOpen(false);
                  showToast('Settings saved');
                } catch (err) {
                  showToast(err.message, 'warn');
                }
              }}
            />
          </div>
        </div>
      )}

      {/* SALE BOX MODAL */}
      {pending && curPlayer && (
        <div
          className="modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) cancelConfirm();
          }}
        >
          <div className="modal-card confirm-card">
            <div className="cf-top">
              <div className="cf-avatar">
                <Avatar player={curPlayer} />
              </div>
              <div>
                <span className="kicker">
                  {pending === 'sold' ? 'SOLD — SELECT THE BUYING TEAM' : 'CONFIRM UNSOLD'}
                </span>
                <h3>
                  #{curPlayer.no} {curPlayer.name}
                </h3>
                <p className={`cf-amount ${pending === 'sold' ? '' : 'unsold'}`}>
                  {pending === 'sold' ? inr(live.bid) : 'UNSOLD'}
                </p>
              </div>
            </div>

            {pending === 'sold' && (
              <div className="cf-teams">
                {teams.length ? (
                  teams.map((t) => {
                    const ok = canAffordBid(league, players, live, t.id, live.bid);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`cf-team ${pickTeamId === t.id ? 'on' : ''}`}
                        disabled={!ok}
                        title={ok ? '' : whyNotTeam(league, players, live, t)}
                        onClick={() => chooseTeam(t.id)}
                      >
                        <span className="code" style={{ background: t.color }}>
                          <TeamMark team={t} />
                        </span>
                        <span>
                          <b>{t.name}</b>
                          <small>
                            {ok
                              ? `${compact(balanceOf(league, players, t.id))} left`
                              : squadFullOf(league, players, t.id)
                                ? 'Squad full'
                                : `Max ${compact(maxBidOf(league, players, live, t.id))}`}
                          </small>
                        </span>
                        {t.key && <kbd>{t.key}</kbd>}
                      </button>
                    );
                  })
                ) : (
                  <p className="muted">No teams yet — the organizer adds them.</p>
                )}
              </div>
            )}

            <p className={`cf-sub ${confirmMsg.warn ? 'warn' : ''}`}>
              {confirmMsg.text ||
                (pending !== 'sold'
                  ? 'The player goes back to the pool. Press Enter to confirm.'
                  : !chosenConfirmTeam
                    ? "Press the team's letter (or click it), then Enter."
                    : `${chosenConfirmTeam.name} → balance after sale ${inr(
                        balanceOf(league, players, chosenConfirmTeam.id) - live.bid
                      )}. Press Enter to confirm.`)}
            </p>

            <div className="form-actions center">
              <button
                type="button"
                className="btn btn-lime"
                disabled={confirmBusy || (pending === 'sold' && !chosenConfirmTeam)}
                onClick={doConfirm}
              >
                Confirm (Enter)
              </button>
              <button
                type="button"
                className={`btn ${pending === 'sold' ? 'btn-unsold' : 'btn-outline'}`}
                onClick={() => {
                  setPending((p) => (p === 'sold' ? 'unsold' : 'sold'));
                  setConfirmMsg({ text: '', warn: false });
                }}
              >
                {pending === 'sold' ? 'Unsold (Ctrl+U)' : 'Sold (Ctrl+S)'}
              </button>
              <button type="button" className="btn btn-outline" onClick={cancelConfirm}>
                Cancel (Esc)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SQUAD MODAL */}
      {squadModalTeam && (
        <div
          className="modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSquadTeamId(null);
          }}
        >
          <div className="modal-card">
            <button
              type="button"
              className="close"
              onClick={() => setSquadTeamId(null)}
            >
              ×
            </button>
            <h3>{squadModalTeam.name}</h3>
            <p className="muted">
              {squadModalPlayers.length}/{s.maxSquad} players ·{' '}
              {inr(balanceOf(league, players, squadModalTeam.id))} balance · max bid{' '}
              {maxBidOf(league, players, live, squadModalTeam.id) < 0
                ? 'squad full'
                : inr(maxBidOf(league, players, live, squadModalTeam.id))}
            </p>
            <ul className="squad">
              {squadModalPlayers.length ? (
                squadModalPlayers.map((p) => (
                  <li key={p.id}>
                    <span>
                      #{p.no} {p.name} <small className="muted">· {p.role}</small>
                    </span>
                    <b>{inr(p.price)}</b>
                  </li>
                ))
              ) : (
                <li className="muted">No players bought yet.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {banner && (
        <div className={`banner ${banner.kind}`}>
          {banner.title}
          <small>{banner.sub}</small>
        </div>
      )}

      <ToastBanner toastState={toastState} />
    </div>
  );
}
