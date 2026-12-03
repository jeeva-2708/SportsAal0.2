import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSearchParams, useLocation, useNavigate, useParams } from 'react-router-dom';
import { auctionApi } from './utils/auctionApi.js';
import {
  BAT_STYLES,
  BOWL_STYLES,
  ROLES,
  balanceOf,
  compact,
  getSettings,
  inr,
  resizeDataUrl,
  resizeImage,
  resizeLogo,
  squadOf,
  styleText,
} from './utils/auctionHelpers.js';
import { useToast } from './hooks/useToast.js';
import { useLeagueLive } from './hooks/useLeagueLive.js';
import {
  AccessBar,
  Avatar,
  ClosedScreen,
  FatalBanner,
  SettingsForm,
  TeamMark,
  ToastBanner,
} from './components/AuctionComponents.jsx';
import './styles/auction.css';

// Self-contained bookmarklet function serialized into a javascript: URL
function chBookmarklet(ORG, WIN) {
  try {
    var t = '',
      ss = document.scripts,
      re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g,
      m,
      a;
    for (a = 0; a < ss.length; a++) {
      re.lastIndex = 0;
      while ((m = re.exec(ss[a].textContent))) {
        try {
          t += JSON.parse(m[1]);
        } catch (_) {}
      }
    }
    if (t.indexOf('"playerInfo":') < 0) {
      t = (self.__next_f || [])
        .map(function (x) {
          return x && typeof x[1] === 'string' ? x[1] : '';
        })
        .join('');
    }
    var i = t.indexOf('"playerInfo":');
    if (i < 0) throw 0;
    var s = t.indexOf('{', i),
      d = 0,
      q = 0,
      e = 0,
      j = s;
    for (; j < t.length; j++) {
      var c = t[j];
      if (q) {
        if (e) e = 0;
        else if (c === '\\') e = 1;
        else if (c === '"') q = 0;
        continue;
      }
      if (c === '"') q = 1;
      else if (c === '{') d++;
      else if (c === '}' && !--d) break;
    }
    var p = JSON.parse(t.slice(s, j + 1)).data;
    if (!p || !p.name) throw 0;
    var k = {
      id: p.player_id,
      name: p.name,
      photo: p.profile_photo,
      city: p.city_name,
      bowl: p.bowling_style,
      bat: p.batting_hand,
      role: p.playing_role,
      m: p.total_matches,
      r: p.total_runs,
      w: p.total_wickets,
      st: String(p.player_statement || '').slice(0, 500),
    };
    window.open(ORG + '#ch=' + encodeURIComponent(JSON.stringify(k)), WIN);
  } catch (err) {
    alert('SportsaalBid: open a CricHeroes PLAYER PROFILE page first, then click this bookmark.');
  }
}

const chMap = {
  role(r = '') {
    const s = r.toLowerCase();
    return s.includes('keeper')
      ? 'Wicket-keeper'
      : s.includes('all')
        ? 'All-rounder'
        : s.includes('bowl')
          ? 'Bowler'
          : s.includes('bat')
            ? 'Batsman'
            : '';
  },
  bat(b = '') {
    const s = b.toLowerCase();
    return s.startsWith('l') || s.includes('left')
      ? 'Left hand bat'
      : s.startsWith('r') || s.includes('right')
        ? 'Right hand bat'
        : '';
  },
  bowl(b = '') {
    const s = b.toLowerCase().replace(/[-_]/g, ' ');
    const left = s.includes('left');
    if (!s.trim() || s === 'none') return 'None';
    if (s.includes('fast')) return left ? 'Left arm fast' : 'Right arm fast';
    if (s.includes('medium')) return left ? 'Left arm medium' : 'Right arm medium';
    if (s.includes('leg') || s.includes('wrist') || s.includes('chinaman')) {
      return left ? 'Left arm spin' : 'Leg spin';
    }
    if (s.includes('off') || s.includes('spin') || s.includes('orthodox')) {
      return left ? 'Left arm spin' : 'Right arm off-spin';
    }
    return '';
  },
};

const emptyHistory = () => ({ event: '', year: '', matches: '', runs: '', wickets: '' });

export default function AuctionOrganizerPage() {
  const { leagueSlug, key: paramKey } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const leagueId = leagueSlug || searchParams.get('l');
  const accessKey = paramKey || searchParams.get('k');

  const { toastState, showToast, copyText } = useToast();
  const [privMap, setPrivMap] = useState({});
  const [tab, setTab] = useState(() => (location.hash === '#teams' ? 'teams' : 'players'));

  const loadPrivate = useCallback(async () => {
    if (!leagueId || !accessKey) return;
    try {
      const rows = await auctionApi.getPrivatePlayers(leagueId, accessKey);
      setPrivMap(Object.fromEntries((rows || []).map((r) => [r.player_id, r])));
    } catch {
      // ignore if key invalid
    }
  }, [leagueId, accessKey]);

  const handlePlayersOrAll = useCallback(
    (what) => {
      if (what === 'players' || what === 'all') loadPrivate();
    },
    [loadPrivate]
  );

  const {
    league,
    setLeague,
    teams,
    setTeams,
    players,
    setPlayers,
    access,
    ready,
    connected,
    closed,
    fatalError,
  } = useLeagueLive(leagueId, {
    requireRole: 'org',
    accessKey,
    onPlayersOrAll: handlePlayersOrAll,
  });

  useEffect(() => {
    if (ready) loadPrivate();
  }, [ready, loadPrivate]);

  // Player form state
  const [editingId, setEditingId] = useState(null);
  const [phone, setPhone] = useState('');
  const [cricheroesUrl, setCricheroesUrl] = useState('');
  const [chStatus, setChStatus] = useState({ msg: '', kind: '', linkUrl: '' });
  const [photoData, setPhotoData] = useState('');
  const [pName, setPName] = useState('');
  const [pRole, setPRole] = useState(ROLES[0]);
  const [pBase, setPBase] = useState('');
  const [pBat, setPBat] = useState(BAT_STYLES[0]);
  const [pBowl, setPBowl] = useState(BOWL_STYLES[0]);
  const [matches, setMatches] = useState('');
  const [runs, setRuns] = useState('');
  const [wickets, setWickets] = useState('');
  const [hs, setHs] = useState('');
  const [best, setBest] = useState('');
  const [historyRows, setHistoryRows] = useState([emptyHistory()]);
  const [savingPlayer, setSavingPlayer] = useState(false);
  const [search, setSearch] = useState('');

  // Team form state
  const [editingTeamId, setEditingTeamId] = useState(null);
  const [tName, setTName] = useState('');
  const [tShort, setTShort] = useState('');
  const [tColor, setTColor] = useState('#2f80ed');
  const [tKey, setTKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [logoData, setLogoData] = useState('');

  const playerFormRef = useRef(null);
  const teamFormRef = useRef(null);
  const baseInputRef = useRef(null);
  const pendingChRef = useRef(null);

  const nextNo = useMemo(
    () => (players.length ? Math.max(...players.map((p) => p.no)) : 0) + 1,
    [players]
  );

  const editingPlayerObj = useMemo(
    () => (editingId ? players.find((p) => p.id === editingId) : null),
    [editingId, players]
  );

  const orgUrl = `${window.location.origin}${location.pathname}${location.search}`;
  const orgWin = `sportsaalbid-org-${leagueId}`;
  useEffect(() => {
    window.name = orgWin;
  }, [orgWin]);

  const bookmarkHref = useMemo(
    () =>
      'javascript:' +
      encodeURIComponent(
        `(${chBookmarklet.toString()})(${JSON.stringify(orgUrl)},${JSON.stringify(orgWin)})`
      ),
    [orgUrl, orgWin]
  );

  const applyCricHeroes = useCallback(async (k) => {
    if (!k || !k.name) return;
    setTab('players');
    if (
      !window.confirm(
        `Fill the form with ${k.name}'s CricHeroes details?\n\nOnly do this with the player's permission.`
      )
    ) {
      return;
    }
    const filled = ['name'];
    setPName(k.name);
    const role = chMap.role(k.role);
    const bat = chMap.bat(k.bat);
    const bowl = chMap.bowl(k.bowl);
    if (role) {
      setPRole(role);
      filled.push('player type');
    }
    if (bat) {
      setPBat(bat);
      filled.push('batting');
    }
    if (bowl) {
      setPBowl(bowl);
      filled.push('bowling');
    }
    setMatches(k.m || '');
    setRuns(k.r || '');
    setWickets(k.w || '');
    const parsedHs = (String(k.st || '').match(/top score of <b>(\d+\*?)<\/b>/i) || [])[1];
    if (parsedHs) setHs(parsedHs);
    filled.push('stats');
    if (k.id) {
      setCricheroesUrl(
        `https://cricheroes.com/player-profile/${k.id}/${encodeURIComponent(
          k.name.replace(/\s+/g, '-')
        )}/profile`
      );
    }
    playerFormRef.current?.scrollIntoView({ behavior: 'smooth' });
    setChStatus({ msg: 'Loading photo…', kind: '', linkUrl: '' });

    let photoNote = '';
    if (k.photo && !/default\/user_profile/i.test(k.photo)) {
      try {
        const r = await fetch('/api/cricheroes?photo=' + encodeURIComponent(k.photo));
        const data = await r.json();
        if (!data.ok) throw new Error(data.error);
        setPhotoData(await resizeDataUrl(data.photo));
        filled.push('photo');
      } catch {
        photoNote = " The photo couldn't be loaded — add it by hand.";
      }
    } else {
      photoNote = ' They have no photo on CricHeroes — add one by hand.';
    }
    const roleNote = role ? '' : ` Choose the player type (CricHeroes says “${k.role || 'none'}”).`;
    setChStatus({
      msg: `✓ Filled ${filled.join(', ')} for ${k.name}${k.city ? ' (' + k.city + ')' : ''}.${photoNote}${roleNote} Add the base price, check everything, then Register.`,
      kind: 'ok',
      linkUrl: '',
    });
    setTimeout(() => baseInputRef.current?.focus({ preventScroll: true }), 50);
  }, []);

  useEffect(() => {
    if (!location.hash.startsWith('#ch=')) return;
    let parsed = null;
    try {
      parsed = JSON.parse(decodeURIComponent(location.hash.slice(4)));
    } catch {
      parsed = null;
    }
    navigate(`${location.pathname}${location.search}`, { replace: true });
    if (!parsed) {
      setChStatus({ msg: "Couldn't read the details sent from CricHeroes.", kind: 'warn', linkUrl: '' });
      return;
    }
    if (ready) {
      applyCricHeroes(parsed);
    } else {
      pendingChRef.current = parsed;
    }
  }, [location.hash, location.pathname, location.search, navigate, ready, applyCricHeroes]);

  useEffect(() => {
    if (ready && pendingChRef.current) {
      const k = pendingChRef.current;
      pendingChRef.current = null;
      applyCricHeroes(k);
    }
  }, [ready, applyCricHeroes]);

  useEffect(() => {
    if (league?.name) document.title = `${league.name} · Organizer`;
  }, [league?.name]);

  const checkChLink = (val) => {
    const url = val.trim();
    if (
      /^https?:\/\/(www\.)?chshare\.link\/player\/[\w-]+/i.test(url) ||
      /cricheroes\.(com|in)\/player-profile\/\d+/i.test(url)
    ) {
      setChStatus({ msg: '', kind: 'ok', linkUrl: url });
    }
  };

  const resetPlayerForm = () => {
    setEditingId(null);
    setPhone('');
    setCricheroesUrl('');
    setChStatus({ msg: '', kind: '', linkUrl: '' });
    setPhotoData('');
    setPName('');
    setPRole(ROLES[0]);
    setPBase('');
    setPBat(BAT_STYLES[0]);
    setPBowl(BOWL_STYLES[0]);
    setMatches('');
    setRuns('');
    setWickets('');
    setHs('');
    setBest('');
    setHistoryRows([emptyHistory()]);
  };

  const loadPlayerIntoForm = (p) => {
    setEditingId(p.id);
    const st = p.stats || {};
    const pr = privMap[p.id] || {};
    setPhone(pr.phone || '');
    setCricheroesUrl(pr.cricheroes || '');
    setPName(p.name);
    setPRole(p.role || ROLES[0]);
    setPBase(String(p.base ?? ''));
    setPBat(p.bat || BAT_STYLES[0]);
    setPBowl(p.bowl || 'None');
    setMatches(st.matches ?? '');
    setRuns(st.runs ?? '');
    setWickets(st.wickets ?? '');
    setHs(st.hs ?? '');
    setBest(st.best ?? '');
    setPhotoData(p.photo || '');
    setHistoryRows(p.history?.length ? p.history.map((h) => ({ ...emptyHistory(), ...h })) : [emptyHistory()]);
    playerFormRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSavePlayer = async (e) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits && digits.length !== 10) {
      showToast('CricHeroes mobile number must be 10 digits.', 'warn');
      return;
    }
    const num = (v) => (v === '' || v == null ? 0 : Number(v));
    const history = historyRows
      .map((h) => ({
        event: String(h.event || '').trim(),
        year: String(h.year || '').trim(),
        matches: num(h.matches),
        runs: num(h.runs),
        wickets: num(h.wickets),
      }))
      .filter((h) => h.event);

    const payload = {
      id: editingId || '',
      name: pName.trim(),
      role: pRole,
      bat: pBat,
      bowl: pBowl,
      base: num(pBase),
      photo: photoData || null,
      stats: {
        matches: num(matches),
        runs: num(runs),
        wickets: num(wickets),
        hs: String(hs).trim(),
        best: String(best).trim(),
      },
      history,
    };

    setSavingPlayer(true);
    try {
      const saved = await auctionApi.savePlayer(
        leagueId,
        accessKey,
        payload,
        digits,
        cricheroesUrl.trim()
      );
      setPlayers((prev) => {
        const idx = prev.findIndex((x) => x.id === saved.id);
        const next = idx >= 0 ? prev.map((x, i) => (i === idx ? saved : x)) : [...prev, saved];
        return next.sort((a, b) => a.no - b.no);
      });
      setPrivMap((prev) => ({
        ...prev,
        [saved.id]: { player_id: saved.id, phone: digits, cricheroes: cricheroesUrl.trim() },
      }));
      showToast(editingId ? `Saved #${saved.no} ${saved.name}` : `Registered ${saved.name} as #${saved.no}`);
      resetPlayerForm();
    } catch (err) {
      showToast(err.message, 'warn');
    } finally {
      setSavingPlayer(false);
    }
  };

  const handleDeletePlayer = async (p) => {
    if (!p || !window.confirm(`Remove #${p.no} ${p.name}?`)) return;
    try {
      await auctionApi.deletePlayer(leagueId, accessKey, p.id);
      setPlayers((prev) => prev.filter((x) => x.id !== p.id));
      if (editingId === p.id) resetPlayerForm();
      showToast('Player removed');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  const suggestKey = useCallback(
    (name) => {
      const used = new Set(teams.filter((t) => t.id !== editingTeamId).map((t) => t.key));
      const letters = (name.toUpperCase().match(/[A-Z]/g) || []).concat(
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
      );
      return letters.find((l) => !used.has(l)) || '';
    },
    [teams, editingTeamId]
  );

  const resetTeamForm = () => {
    setEditingTeamId(null);
    setTName('');
    setTShort('');
    setTColor('#2f80ed');
    setTKey('');
    setKeyTouched(false);
    setLogoData('');
  };

  const handleSaveTeam = async (e) => {
    e.preventDefault();
    const payload = {
      id: editingTeamId || '',
      name: tName.trim(),
      short: tShort.trim(),
      color: tColor,
      key: (tKey || suggestKey(tName)).toUpperCase(),
      logo: logoData,
    };
    try {
      const row = await auctionApi.saveTeam(leagueId, accessKey, payload);
      setTeams((prev) => {
        const idx = prev.findIndex((x) => x.id === row.id);
        return idx >= 0 ? prev.map((x, i) => (i === idx ? row : x)) : [...prev, row];
      });
      showToast(editingTeamId ? 'Team updated' : `${row.name} added — sale key ${row.key || 'none'}`);
      resetTeamForm();
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  const handleDeleteTeam = async (t) => {
    if (!window.confirm(`Remove ${t.name}?`)) return;
    try {
      await auctionApi.deleteTeam(leagueId, accessKey, t.id);
      setTeams((prev) => prev.filter((x) => x.id !== t.id));
      showToast('Team removed');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  const handleSaveSettings = async (newName, nextSettings) => {
    try {
      const updated = await auctionApi.saveSettings(leagueId, accessKey, newName, nextSettings);
      setLeague(updated);
      showToast('Settings saved');
    } catch (err) {
      showToast(err.message, 'warn');
    }
  };

  if (closed) return <ClosedScreen />;

  const s = getSettings(league);
  const soldCount = players.filter((p) => p.status === 'sold').length;
  const q = search.trim().toLowerCase().replace(/^#/, '');
  const filteredPlayers = players
    .filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        String(p.no) === q ||
        (privMap[p.id]?.phone || '').includes(q)
    )
    .slice()
    .sort((a, b) => b.no - a.no);

  return (
    <div className={`sb-auction ${connected ? '' : 'offline'}`}>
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
            Organizer desk
          </span>
        </div>
      </header>

      <section className="container org-head">
        <span className="eyebrow">
          <i /> ORGANIZER DESK
        </span>
        <h1>{fatalError ? "Can't open this league" : league?.name || 'Loading…'}</h1>
        <p className="lead">
          Add teams and players, and set the team purse and bidding range. Everything updates live
          on the auction screens.
        </p>
        {ready && (
          <div className="org-counts">
            <span>
              <b>{players.length}</b> players
            </span>
            <span>
              <b>{teams.length}</b> teams
            </span>
            <span>
              <b>{soldCount}</b> sold
            </span>
            <span>
              Purse <b>{compact(s.purse)}</b>
            </span>
            <span>
              Squad{' '}
              <b>
                {s.minSquad}–{s.maxSquad}
              </b>
            </span>
          </div>
        )}
        <AccessBar access={access} />
      </section>

      <section className="container">
        <div className="tabs" role="tablist">
          <button
            type="button"
            className={`tab ${tab === 'players' ? 'active' : ''}`}
            onClick={() => setTab('players')}
          >
            Players
          </button>
          <button
            type="button"
            className={`tab ${tab === 'teams' ? 'active' : ''}`}
            onClick={() => setTab('teams')}
          >
            Teams
          </button>
          <button
            type="button"
            className={`tab ${tab === 'settings' ? 'active' : ''}`}
            onClick={() => setTab('settings')}
          >
            Purse &amp; bidding
          </button>
        </div>

        {/* PLAYERS */}
        {tab === 'players' && (
          <div className="panel">
            <div className="org-grid">
              <form
                ref={playerFormRef}
                className="card-form"
                autoComplete="off"
                onSubmit={handleSavePlayer}
              >
                <div className="form-head">
                  <h3>{editingId ? 'Edit player' : 'Register a player'}</h3>
                  <span className="no-badge">
                    #{editingPlayerObj ? editingPlayerObj.no : ready ? nextNo : '—'}
                  </span>
                </div>

                <fieldset>
                  <legend>CricHeroes</legend>
                  <div className="two">
                    <label>
                      CricHeroes mobile number
                      <div className="phone">
                        <span>+91</span>
                        <input
                          name="phone"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="10-digit number"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                        />
                      </div>
                    </label>
                    <label>
                      CricHeroes profile link (optional)
                      <input
                        name="cricheroes"
                        type="url"
                        placeholder="Profile or share link (chshare.link/…)"
                        value={cricheroesUrl}
                        onChange={(e) => {
                          setCricheroesUrl(e.target.value);
                          checkChLink(e.target.value);
                        }}
                      />
                    </label>
                  </div>

                  <div className="ch-bm">
                    <div>
                      <b>⚡ Fill from CricHeroes</b>
                      <small>
                        Drag this button to your bookmarks bar once, then use it on any
                        player&apos;s CricHeroes profile.
                      </small>
                    </div>
                    <a
                      className="btn btn-lime btn-sm bm-link"
                      href={bookmarkHref}
                      title="Drag me to your bookmarks bar"
                      onClick={(e) => {
                        e.preventDefault();
                        showToast(
                          'Drag this button to your bookmarks bar — then click it on a CricHeroes profile page.'
                        );
                      }}
                    >
                      ⚡ Send to SportsaalBid
                    </a>
                  </div>

                  <ol className="ch-steps">
                    <li>
                      <b>Once:</b> drag the green <b>⚡ Send to SportsaalBid</b> button up to your
                      browser&apos;s bookmarks bar (press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+
                      <kbd>B</kbd> if the bar is hidden). Can&apos;t drag?{' '}
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() =>
                          copyText(
                            bookmarkHref,
                            'Bookmark copied — add a new bookmark and paste this as its URL'
                          )
                        }
                      >
                        Copy bookmark
                      </button>{' '}
                      then add a new bookmark and paste it as the URL.
                    </li>
                    <li>
                      With the player&apos;s permission, open their <b>CricHeroes profile</b> in
                      another tab of this browser.
                    </li>
                    <li>
                      Click the <b>⚡ Send to SportsaalBid</b> bookmark — this form fills in with
                      their name, photo, role, batting/bowling style and stats.
                    </li>
                    <li>
                      Add the base price, check the details and click <b>Register player</b>.
                    </li>
                  </ol>

                  <p className={`ch-status ${chStatus.kind}`}>
                    {chStatus.linkUrl ? (
                      <>
                        Profile link ready.{' '}
                        <a
                          className="btn btn-lime btn-sm"
                          href={chStatus.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open profile ↗
                        </a>{' '}
                        then click your <b>⚡ Send to SportsaalBid</b> bookmark on that page.
                      </>
                    ) : (
                      chStatus.msg
                    )}
                  </p>
                  <p className="note">
                    ℹ This bookmark is for this league only. Best on a laptop/desktop browser. The
                    mobile number is private — only the organizer and auctioneer can see it.
                  </p>
                </fieldset>

                <fieldset>
                  <legend>Player</legend>
                  <div className="photo-row">
                    <label className="photo-pick" title="Upload photo">
                      <span>
                        {photoData ? (
                          <img src={photoData} alt="" />
                        ) : (
                          <>
                            📷<small>Add photo</small>
                          </>
                        )}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            try {
                              setPhotoData(await resizeImage(file));
                            } catch (err) {
                              showToast(err.message, 'warn');
                            }
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <div className="photo-fields">
                      <label>
                        Full name *
                        <input
                          name="name"
                          required
                          maxLength={60}
                          value={pName}
                          onChange={(e) => setPName(e.target.value)}
                        />
                      </label>
                      <div className="two">
                        <label>
                          Player type *
                          <select value={pRole} onChange={(e) => setPRole(e.target.value)}>
                            {ROLES.map((r) => (
                              <option key={r}>{r}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Base price (₹) *
                          <input
                            ref={baseInputRef}
                            name="base"
                            type="number"
                            min="0"
                            step="100"
                            required
                            value={pBase}
                            onChange={(e) => setPBase(e.target.value)}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                  <div className="two">
                    <label>
                      Batting style
                      <select value={pBat} onChange={(e) => setPBat(e.target.value)}>
                        {BAT_STYLES.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Bowling style
                      <select value={pBowl} onChange={(e) => setPBowl(e.target.value)}>
                        {BOWL_STYLES.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {photoData && (
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setPhotoData('')}
                    >
                      Remove photo
                    </button>
                  )}
                </fieldset>

                <fieldset>
                  <legend>Career stats</legend>
                  <div className="five">
                    <label>
                      Matches
                      <input
                        type="number"
                        min="0"
                        value={matches}
                        onChange={(e) => setMatches(e.target.value)}
                      />
                    </label>
                    <label>
                      Runs
                      <input
                        type="number"
                        min="0"
                        value={runs}
                        onChange={(e) => setRuns(e.target.value)}
                      />
                    </label>
                    <label>
                      Wickets
                      <input
                        type="number"
                        min="0"
                        value={wickets}
                        onChange={(e) => setWickets(e.target.value)}
                      />
                    </label>
                    <label>
                      Highest
                      <input
                        maxLength={6}
                        placeholder="88*"
                        value={hs}
                        onChange={(e) => setHs(e.target.value)}
                      />
                    </label>
                    <label>
                      Best bowling
                      <input
                        maxLength={6}
                        placeholder="4/18"
                        value={best}
                        onChange={(e) => setBest(e.target.value)}
                      />
                    </label>
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Previous matches / tournaments</legend>
                  <div className="history-rows">
                    {historyRows.map((h, idx) => (
                      <div key={idx} className="hrow">
                        <input
                          placeholder="Tournament / match"
                          maxLength={50}
                          value={h.event}
                          onChange={(e) =>
                            setHistoryRows((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, event: e.target.value } : row))
                            )
                          }
                        />
                        <input
                          placeholder="Year"
                          maxLength={4}
                          inputMode="numeric"
                          value={h.year}
                          onChange={(e) =>
                            setHistoryRows((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, year: e.target.value } : row))
                            )
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="Matches"
                          value={h.matches}
                          onChange={(e) =>
                            setHistoryRows((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, matches: e.target.value } : row))
                            )
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="Runs"
                          value={h.runs}
                          onChange={(e) =>
                            setHistoryRows((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, runs: e.target.value } : row))
                            )
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="Wkts"
                          value={h.wickets}
                          onChange={(e) =>
                            setHistoryRows((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, wickets: e.target.value } : row))
                            )
                          }
                        />
                        <button
                          type="button"
                          className="hrow-x"
                          title="Remove"
                          onClick={() =>
                            setHistoryRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setHistoryRows((prev) => [...prev, emptyHistory()])}
                  >
                    + Add tournament
                  </button>
                </fieldset>

                <div className="form-actions">
                  <button className="btn btn-lime" type="submit" disabled={savingPlayer}>
                    {editingId ? 'Save changes' : 'Register player'}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={resetPlayerForm}
                    >
                      Cancel edit
                    </button>
                  )}
                </div>
              </form>

              <div>
                <div className="filters one">
                  <input
                    type="search"
                    placeholder="Search by name, #number or phone…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="reg-list">
                  {filteredPlayers.length ? (
                    filteredPlayers.map((p) => {
                      const st = p.stats || {};
                      const pr = privMap[p.id] || {};
                      const locked = p.status === 'sold' || p.status === 'live';
                      const t = p.team_id ? teams.find((x) => x.id === p.team_id) : null;
                      return (
                        <div key={p.id} className="reg-card">
                          <span className="reg-no">#{p.no}</span>
                          <span className="pav">
                            <Avatar player={p} />
                          </span>
                          <div className="reg-main">
                            <strong>{p.name}</strong>
                            <small>
                              {p.role}
                              {styleText(p) ? ` · ${styleText(p)}` : ''}
                            </small>
                            <small>
                              {st.matches || 0} M · {st.runs || 0} R · {st.wickets || 0} W
                              {p.history?.length
                                ? ` · ${p.history.length} tournament${p.history.length > 1 ? 's' : ''}`
                                : ''}
                            </small>
                            <small>
                              {pr.phone ? `📱 +91 ${pr.phone}` : 'No CricHeroes number'} · Base{' '}
                              {inr(p.base)}
                            </small>
                          </div>
                          <div className="reg-actions">
                            <span className={`status ${p.status}`}>
                              {p.status === 'sold'
                                ? `Sold · ${t?.short || ''} · ${inr(p.price)}`
                                : p.status === 'live'
                                  ? 'On the block'
                                  : p.status}
                            </span>
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => loadPlayerIntoForm(p)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="link-btn danger"
                              disabled={locked}
                              onClick={() => handleDeletePlayer(p)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="muted">No players yet — register the first one.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TEAMS */}
        {tab === 'teams' && (
          <div className="panel">
            <form
              ref={teamFormRef}
              className="card-form team-form"
              onSubmit={handleSaveTeam}
            >
              <h3>{editingTeamId ? 'Edit team' : 'Add a team'}</h3>
              <div className="four">
                <label>
                  Team name *
                  <input
                    required
                    maxLength={40}
                    value={tName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTName(val);
                      if (!keyTouched) setTKey(suggestKey(val));
                    }}
                  />
                </label>
                <label>
                  Short code *
                  <input
                    required
                    maxLength={4}
                    placeholder="e.g. RS"
                    value={tShort}
                    onChange={(e) => setTShort(e.target.value)}
                  />
                </label>
                <label>
                  Colour
                  <input
                    type="color"
                    value={tColor}
                    onChange={(e) => setTColor(e.target.value)}
                  />
                </label>
                <label>
                  Sale shortcut key
                  <input
                    maxLength={1}
                    placeholder="A–Z"
                    value={tKey}
                    onChange={(e) => {
                      setTKey(e.target.value.replace(/[^a-z]/gi, '').toUpperCase());
                      setKeyTouched(true);
                    }}
                  />
                </label>
              </div>

              <div className="logo-row">
                <label className="logo-pick" title="Upload team logo">
                  <span>
                    {logoData ? (
                      <img src={logoData} alt="" />
                    ) : (
                      <>
                        🛡️<small>Add logo</small>
                      </>
                    )}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        try {
                          setLogoData(await resizeLogo(file));
                        } catch (err) {
                          showToast(err.message, 'warn');
                        }
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
                <div>
                  <b>Team logo</b>
                  <small>
                    A square PNG with a transparent background looks best. Shown on the big screen,
                    overlay, teams link, auction console and PDF.
                  </small>
                  {logoData && (
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setLogoData('')}
                    >
                      Remove logo
                    </button>
                  )}
                </div>
              </div>

              <p className="note">
                The auctioneer presses this letter to choose the buying team when selling (e.g.{' '}
                <kbd>F</kbd> for Falcons).
              </p>

              <div className="form-actions">
                <button className="btn btn-lime" type="submit">
                  {editingTeamId ? 'Save team' : 'Add team'}
                </button>
                {editingTeamId && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={resetTeamForm}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>

            <div className="team-cards">
              {teams.length ? (
                teams.map((t) => {
                  const n = squadOf(players, t.id).length;
                  return (
                    <div key={t.id} className="team-card static">
                      <div className="tc-top">
                        <span className="code" style={{ background: t.color }}>
                          <TeamMark team={t} />
                        </span>
                        <div>
                          <strong>{t.name}</strong>
                          <small>
                            {n} player{n === 1 ? '' : 's'} · {inr(balanceOf(league, players, t.id))}{' '}
                            left
                          </small>
                        </div>
                        <kbd className="tkey">{t.key || '–'}</kbd>
                      </div>
                      <div className="tc-links">
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => {
                            setEditingTeamId(t.id);
                            setTName(t.name);
                            setTShort(t.short);
                            setTColor(t.color);
                            setTKey(t.key || '');
                            setKeyTouched(true);
                            setLogoData(t.logo || '');
                            teamFormRef.current?.scrollIntoView({ behavior: 'smooth' });
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="link-btn danger"
                          disabled={n > 0}
                          onClick={() => handleDeleteTeam(t)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="muted">No teams yet — add the first one above.</p>
              )}
            </div>
          </div>
        )}

        {/* SETTINGS */}
        {tab === 'settings' && (
          <div className="panel">
            <div className="card-form narrow">
              <SettingsForm
                league={league}
                onSubmit={handleSaveSettings}
                onToast={showToast}
              />
            </div>
          </div>
        )}
      </section>

      <footer className="footer">
        <div className="container">SportsaalBid organizer desk · changes save instantly</div>
      </footer>

      <ToastBanner toastState={toastState} />
    </div>
  );
}
