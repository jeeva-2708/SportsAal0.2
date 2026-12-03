import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  balanceOf,
  bidStateOf,
  compact,
  getSettings,
  initials,
  inr,
  isLiveActive,
  leftText,
  linksList,
  maxBidOf,
  resultsLayout,
  resultsPaging,
  spentOf,
  squadOf,
  statsEntries,
  stepForAmount,
  whenText,
} from '../utils/auctionHelpers.js';

const IMG_CACHE = new Map();

export function imgSrc(data) {
  if (!data) return '';
  if (!data.startsWith('data:')) return data;
  let url = IMG_CACHE.get(data);
  if (!url) {
    url = data;
    try {
      const comma = data.indexOf(',');
      const head = data.slice(5, comma);
      const body = data.slice(comma + 1);
      const mime = head.split(';')[0] || 'image/jpeg';
      const bin = head.includes('base64') ? atob(body) : decodeURIComponent(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    } catch {
      url = data;
    }
    const img = new Image();
    img.src = url;
    if (img.decode) img.decode().catch(() => {});
    IMG_CACHE.set(data, url);
  }
  return url;
}

export function TeamMark({ team }) {
  if (team?.logo) {
    return <img className="tlogo" src={imgSrc(team.logo)} decoding="sync" alt="" />;
  }
  return <>{team?.short || '?'}</>;
}

export function Avatar({ player, fallback = null }) {
  if (player?.photo) {
    return <img src={imgSrc(player.photo)} decoding="sync" alt="" />;
  }
  return <>{fallback !== null && !player ? fallback : initials(player?.name)}</>;
}

export function LogoImg({ team, className }) {
  if (!team?.logo) return null;
  return <img className={className} src={imgSrc(team.logo)} decoding="sync" alt="" />;
}

export function BidTag({ state, className }) {
  if (state === 'cant') return <i className={`${className} tag-cant`}>CAN&apos;T BID</i>;
  if (state === 'last') return <i className={`${className} tag-last`}>LAST BID</i>;
  return null;
}

export function ToastBanner({ toastState }) {
  if (!toastState) return null;
  return <div className={`toast ${toastState.kind || ''}`}>{toastState.msg}</div>;
}

export function FatalBanner({ message }) {
  if (!message) return null;
  return (
    <div className="fatal">
      <b>⚠ {message}</b>
    </div>
  );
}

export function AccessBar({ access }) {
  if (!access || !access.customer) return null;
  const ms = access.ends_at
    ? Date.parse(access.ends_at) - (Date.now() + (access.offset || 0))
    : null;
  const soon = ms !== null && ms < 60 * 60000;

  return (
    <div className={`access-bar ${soon ? 'soon' : ''}`} id="accessBar">
      {!access.started_at ? (
        <>
          ⏱ <b>Rental time hasn&apos;t started.</b> Add teams and players at your own pace. Time
          starts when you click <b>▶ Start auction</b> on the auctioneer console: you then have up
          to <b>12 hours</b>, and access closes <b>5 hours after you first End the auction</b>.
        </>
      ) : !access.first_ended_at ? (
        <>
          ⏱ <b>Auction started {whenText(access.started_at)}.</b> Access closes at{' '}
          <b>{whenText(access.ends_at)}</b> ({leftText(ms)} left), or 5 hours after you first End
          the auction.
        </>
      ) : (
        <>
          ⏱ <b>Auction ended at {whenText(access.first_ended_at)}.</b> Access closes at{' '}
          <b>{whenText(access.ends_at)}</b> ({leftText(ms)} left). You can still reopen and make
          changes until then.
        </>
      )}
    </div>
  );
}

export function ClosedScreen({ isOverlay = false }) {
  if (isOverlay) return null;
  return (
    <div className="sb-auction">
      <div className="closed-page">
        <div className="closed-card">
          <span>🔒</span>
          <h1>Access ended</h1>
          <p>The access period for this auction is over. Contact SportsaalBid to extend it.</p>
          <Link className="btn btn-lime" to="/auction">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export function LinksList({ league, adminKey, orgKey, onCopy }) {
  if (!league) return null;
  const items = linksList(league, adminKey, orgKey);
  return (
    <div className="links">
      {items.map((x) => (
        <div key={x.title} className={`link-row ${x.secret ? 'secret' : ''}`}>
          <span className="link-ic">{x.icon}</span>
          <div className="link-txt">
            <strong>
              {x.title}
              {x.secret ? <em>secret</em> : null}
            </strong>
            <small>{x.desc}</small>
            <code>{x.url}</code>
          </div>
          <div className="link-act">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onCopy?.(x.url, 'Link copied')}
            >
              Copy
            </button>
            <a className="btn btn-lime btn-sm" href={x.url} target="_blank" rel="noreferrer">
              Open ↗
            </a>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SettingsForm({ league, onSubmit, onToast }) {
  const s = getSettings(league);
  const [leagueName, setLeagueName] = useState(league?.name || '');
  const [purse, setPurse] = useState(s.purse);
  const [minSquad, setMinSquad] = useState(s.minSquad);
  const [maxSquad, setMaxSquad] = useState(s.maxSquad);
  const [reserve, setReserve] = useState(Number(s.reserve) > 0 ? String(s.reserve) : '');
  const [ranges, setRanges] = useState(() =>
    (s.ranges || []).map((r) => ({
      upto: r.upto == null ? '' : String(r.upto),
      step: r.step == null ? '' : String(r.step),
    }))
  );

  useEffect(() => {
    const cur = getSettings(league);
    setLeagueName(league?.name || '');
    setPurse(cur.purse);
    setMinSquad(cur.minSquad);
    setMaxSquad(cur.maxSquad);
    setReserve(Number(cur.reserve) > 0 ? String(cur.reserve) : '');
    setRanges(
      (cur.ranges || []).map((r) => ({
        upto: r.upto == null ? '' : String(r.upto),
        step: r.step == null ? '' : String(r.step),
      }))
    );
  }, [league]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = ranges
      .map((r) => ({
        upto: r.upto !== '' ? Number(r.upto) : null,
        step: Number(r.step),
      }))
      .filter((r) => r.step > 0)
      .sort((a, b) => (a.upto ?? Infinity) - (b.upto ?? Infinity));

    if (!cleaned.length) {
      onToast?.('Add at least one bidding range.', 'warn');
      return;
    }
    cleaned[cleaned.length - 1].upto = null;
    const minSq = Number(minSquad);
    const maxSq = Math.max(Number(maxSquad), minSq);
    const nextSettings = {
      ...getSettings(league),
      purse: Number(purse),
      minSquad: minSq,
      maxSquad: maxSq,
      reserve: Math.max(0, Number(reserve) || 0),
      ranges: cleaned,
    };
    await onSubmit?.(leagueName, nextSettings);
  };

  return (
    <form onSubmit={handleSubmit}>
      <label>
        League name
        <input
          name="league"
          required
          maxLength={60}
          value={leagueName}
          onChange={(e) => setLeagueName(e.target.value)}
        />
      </label>
      <div className="three">
        <label>
          Team purse (₹)
          <input
            name="purse"
            type="number"
            min="0"
            step="100"
            required
            value={purse}
            onChange={(e) => setPurse(e.target.value)}
          />
        </label>
        <label>
          Min squad
          <input
            name="minSquad"
            type="number"
            min="0"
            max="40"
            required
            value={minSquad}
            onChange={(e) => setMinSquad(e.target.value)}
          />
        </label>
        <label>
          Max squad
          <input
            name="maxSquad"
            type="number"
            min="1"
            max="40"
            required
            value={maxSquad}
            onChange={(e) => setMaxSquad(e.target.value)}
          />
        </label>
      </div>
      <label>
        Minimum amount to keep per remaining player (₹)
        <input
          name="reserve"
          type="number"
          min="0"
          step="1"
          placeholder="Blank = cheapest base price left"
          value={reserve}
          onChange={(e) => setReserve(e.target.value)}
        />
      </label>
      <div className="ranges-head">
        <b>Bidding range</b>
        <small>Bid step changes with the current bid</small>
      </div>
      <div className="ranges">
        {ranges.map((r, idx) => (
          <div key={idx} className="range-row">
            <span>Below</span>
            <input
              type="number"
              min="1"
              step="1"
              placeholder="no limit"
              value={r.upto}
              onChange={(e) =>
                setRanges((prev) =>
                  prev.map((row, i) => (i === idx ? { ...row, upto: e.target.value } : row))
                )
              }
            />
            <span>step</span>
            <input
              type="number"
              min="1"
              step="1"
              required
              value={r.step}
              onChange={(e) =>
                setRanges((prev) =>
                  prev.map((row, i) => (i === idx ? { ...row, step: e.target.value } : row))
                )
              }
            />
            <button
              type="button"
              className="hrow-x"
              title="Remove"
              onClick={() => {
                if (ranges.length > 1) {
                  setRanges((prev) => prev.filter((_, i) => i !== idx));
                }
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="link-btn"
        onClick={() => setRanges((prev) => [...prev, { upto: '', step: '' }])}
      >
        + Add range
      </button>
      <p className="note">
        Max bid for a team = balance − (players it still needs after this one to reach the min
        squad × the amount above). Example: purse 20,000, min squad 11, keep 1,000 per player. A
        team with 8 players and 4,000 left needs 2 more after this one, so it can bid up to 4,000 −
        2 × 1,000 = <b>2,000</b>. At 2,000 it shows <b>LAST BID</b>; above that, <b>CAN&apos;T BID</b>.
      </p>
      <div className="form-actions">
        <button className="btn btn-lime" type="submit">
          Save settings
        </button>
      </div>
    </form>
  );
}

export function StatsChips({ player }) {
  const entries = statsEntries(player);
  return (
    <>
      {entries.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </>
  );
}

export function HistoryLine({ player, limit = 3 }) {
  if (!player?.history?.length) return null;
  return (
    <>
      {'🏆 '}
      {player.history.slice(0, limit).map((h, i) => (
        <React.Fragment key={i}>
          {i > 0 ? ' · ' : null}
          {h.event}
          {h.year ? ` ${h.year}` : ''} <span>({h.runs || 0}R · {h.wickets || 0}W)</span>
        </React.Fragment>
      ))}
    </>
  );
}

export function TeamStrip({ league, teams, players, live, compactMode = false }) {
  const phase = live?.phase || 'idle';
  const sold = phase === 'sold';
  const buyerId = live?.result?.team_id;

  return (
    <>
      {(teams || []).map((t) => {
        const st = bidStateOf(league, players, live, t.id);
        const cant = st === 'cant';
        const mb = maxBidOf(league, players, live, t.id);
        const won = sold && buyerId === t.id;
        return (
          <div
            key={t.id}
            className={`ts ${cant ? 'cant' : ''} ${st === 'last' ? 'last' : ''} ${won ? 'won' : ''}`}
            style={{ '--tc': t.color }}
          >
            <span className="ts-code">
              <TeamMark team={t} />
            </span>
            <div className="ts-txt">
              <b>{compactMode ? t.short : t.name}</b>
              <small>
                {compact(balanceOf(league, players, t.id))}
                {mb >= 0 ? ' · max ' + compact(mb) : ' · full'}
              </small>
            </div>
            <BidTag state={st} className="ts-out" />
          </div>
        );
      })}
    </>
  );
}

function gridVarsObj(count) {
  const n = Math.max(1, count);
  const cols = n <= 4 ? n : n <= 10 ? Math.ceil(n / 2) : Math.ceil(n / 3);
  return { '--cols': cols, '--gr': Math.ceil(n / cols) };
}

export function BalancesView({ league, teams, players }) {
  const s = getSettings(league);
  return (
    <>
      <div className="mode-head">
        <span className="mode-kicker">{league?.name}</span>
        <h1>💰 Team balances</h1>
        <p>
          Purse {inr(s.purse)} per team · squad {s.minSquad}–{s.maxSquad}
        </p>
      </div>
      <div className="bal-grid" style={gridVarsObj((teams || []).length)}>
        {(teams || []).length ? (
          teams.map((t) => {
            const mb = maxBidOf(league, players, null, t.id);
            const n = squadOf(players, t.id).length;
            const spent = spentOf(players, t.id);
            const pct = Math.min(100, (spent / Math.max(1, s.purse)) * 100);
            return (
              <div key={t.id} className="bal" style={{ '--tc': t.color }}>
                <div className="bal-top">
                  <span className="bal-code">
                    <TeamMark team={t} />
                  </span>
                  <b>{t.name}</b>
                </div>
                <small className="bal-lbl">BALANCE</small>
                <div className="bal-amt">{inr(balanceOf(league, players, t.id))}</div>
                <div className="bal-sub">
                  <span>
                    Max bid <b>{mb < 0 ? 'Squad full' : inr(mb)}</b>
                  </span>
                  <span>
                    Players{' '}
                    <b>
                      {n}/{s.maxSquad}
                    </b>
                  </span>
                  <span>
                    Spent <b>{inr(spent)}</b>
                  </span>
                </div>
                <div className="bal-bar">
                  <span style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })
        ) : (
          <p className="muted">No teams yet.</p>
        )}
      </div>
    </>
  );
}

export function ResultsView({ league, teams, players, bigScreen = false, pageIndex = 0 }) {
  const sold = (players || []).filter((p) => p.status === 'sold');
  const total = sold.reduce((a, p) => a + Number(p.price || 0), 0);
  const s = getSettings(league);

  let displayTeams = teams || [];
  let gridStyle = gridVarsObj(displayTeams.length);
  let pageNote = '';

  if (bigScreen) {
    const pages = resultsPaging(displayTeams, players);
    const totalPages = pages.length;
    const safePage = pageIndex % totalPages;
    displayTeams = pages[safePage];
    const L = resultsLayout(
      Math.max(1, displayTeams.length),
      Math.max(1, ...displayTeams.map((t) => squadOf(players, t.id).length))
    );
    gridStyle = {
      '--cols': L.c,
      '--gr': L.r,
      '--k': L.k,
      '--rows': L.lines,
      '--fs': `${L.font.toFixed(1)}px`,
    };
    if (totalPages > 1) pageNote = ` · page ${safePage + 1} of ${totalPages}`;
  }

  const done = s.ended ? ' · AUCTION COMPLETE' : '';

  return (
    <>
      <div className="mode-head">
        <span className="mode-kicker">
          {league?.name}
          {done}
        </span>
        <h1>🏆 {s.ended ? 'Final squads' : 'Auction results'}</h1>
        <p>
          {sold.length} players sold · {inr(total)} spent{pageNote}
        </p>
      </div>
      <div className="res-grid" style={gridStyle}>
        {displayTeams.length ? (
          displayTeams.map((t) => {
            const sq = squadOf(players, t.id)
              .slice()
              .sort((a, b) => b.price - a.price);
            return (
              <div key={t.id} className="res-team" style={{ '--tc': t.color }}>
                <header>
                  <span className="bal-code">
                    <TeamMark team={t} />
                  </span>
                  <div>
                    <b>{t.name}</b>
                    <small>
                      {sq.length} player{sq.length === 1 ? '' : 's'} · spent{' '}
                      {inr(spentOf(players, t.id))} · left {inr(balanceOf(league, players, t.id))}
                    </small>
                  </div>
                </header>
                <ol>
                  {sq.length ? (
                    sq.map((p) => (
                      <li key={p.id}>
                        <span className="res-av">
                          <Avatar player={p} />
                        </span>
                        <span className="res-name">
                          #{p.no} {p.name}
                          <small>{p.role}</small>
                        </span>
                        <b>{inr(p.price)}</b>
                      </li>
                    ))
                  ) : (
                    <li className="res-empty">No players yet</li>
                  )}
                </ol>
              </div>
            );
          })
        ) : (
          <p className="muted">No teams yet.</p>
        )}
      </div>
    </>
  );
}

export function getLiveInfo(league, teams, players, live) {
  const p = live?.player_id ? (players || []).find((x) => x.id === live.player_id) : null;
  const phase = live?.phase || 'idle';
  return {
    l: live,
    p,
    phase,
    active: isLiveActive(live),
    sold: phase === 'sold',
    unsold: phase === 'unsold',
    buyer: live?.result?.team_id ? (teams || []).find((x) => x.id === live.result.team_id) : null,
    amount: phase === 'sold' ? live?.result?.amount : live?.bid,
    next: live ? Number(live.bid || 0) + stepForAmount(league, Number(live.bid || 0)) : 0,
  };
}
