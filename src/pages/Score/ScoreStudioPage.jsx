import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ScoreHeader from './components/ScoreHeader.jsx';
import { SCORE_LAYOUTS, SCORE_THEMES } from './utils/scoreThemes.js';
import './styles/scoreStyle.css';
import './styles/scoreStudio.css';

const PANELS = [
  ['third', 'Match summary'],
  ['card', 'Full scorecard'],
  ['toss', 'Toss'],
  ['partnership', 'Partnership'],
  ['lastwicket', 'Last wicket'],
  ['projected', 'Projected score'],
  ['chase', 'Target / run rate'],
  ['striker', 'Striker card'],
  ['nonstriker', 'Non-striker card'],
  ['bowler', 'Bowler card'],
  ['bat1', '1st innings batting'],
  ['bowl1', '1st innings bowling'],
  ['bat2', '2nd innings batting'],
  ['bowl2', '2nd innings bowling'],
];

const FX = [
  ['four', 'Play FOUR'],
  ['six', 'Play SIX'],
  ['out', 'Play OUT'],
];

const SLOT_NAME = { a: 'Team 1 logo', b: 'Team 2 logo', brand: 'Logo' };

function readLogoFile(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export default function ScoreStudioPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawS = searchParams.get('s') || '';
  const queryK = /^[a-z0-9]{1,12}$/.test(rawS) ? rawS : '';

  const [me, setMe] = useState(null);
  const [k, setK] = useState(queryK);
  const [streams, setStreams] = useState([]);
  const [ctl, setCtl] = useState(null);
  const [match, setMatch] = useState(null);
  const [ownList, setOwnList] = useState([]);

  const [linkInput, setLinkInput] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);
  const [statusText, setStatusText] = useState('In CricHeroes, open the match, tap Share and paste the link here.');
  const [statusCls, setStatusCls] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  // Viewer page: this stream's YouTube live link and how long viewers' score is held back
  const [eYt, setEYt] = useState('');
  const [eDelay, setEDelay] = useState(0);
  const [previewScale, setPreviewScale] = useState(0.5);
  const [previewMode, setPreviewMode] = useState('docked'); // 'docked' | 'floating' | 'window'
  const [floatPos, setFloatPos] = useState(() => ({
    x: Math.max(16, window.innerWidth - 544),
    y: Math.max(76, window.innerHeight - 360),
  }));

  // Custom modals (no browser prompt/confirm)
  const [streamModal, setStreamModal] = useState(null); // { mode: 'create' | 'rename', value: string }
  const [confirmState, setConfirmState] = useState(null); // { title, message, confirmLabel, onConfirm }

  // Edit form fields
  const [eTitle, setETitle] = useState('');
  const [eNameA, setENameA] = useState('');
  const [eShortA, setEShortA] = useState('');
  const [eNameB, setENameB] = useState('');
  const [eShortB, setEShortB] = useState('');
  const [eAuto, setEAuto] = useState(true);
  const [eSecs, setESecs] = useState(3);
  const [eUnderOn, setEUnderOn] = useState(false);
  const [eUnderUrl, setEUnderUrl] = useState('');
  const [eUnderTop, setEUnderTop] = useState(0);
  const [eUnderBottom, setEUnderBottom] = useState(0);

  const previewBoxRef = useRef(null);
  const previewIframeRef = useRef(null);
  const popupWinRef = useRef(null);
  const dragRef = useRef(null);
  const obsInputRef = useRef(null);
  const toastTimerRef = useRef(null);
  const panelTimerRef = useRef(null);
  const kRef = useRef(k);
  kRef.current = k;

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2400);
  }, []);

  const say = useCallback((text, cls = '') => {
    setStatusText(text);
    setStatusCls(cls);
  }, []);

  const syncFormFromCtl = useCallback((nextCtl, nextMatch) => {
    if (!nextCtl) return;
    setETitle(nextCtl.title || '');
    const t0 = (nextCtl.teams && nextCtl.teams[0]) || {};
    const t1 = (nextCtl.teams && nextCtl.teams[1]) || {};
    setENameA(t0.name || '');
    setEShortA(t0.short || '');
    setENameB(t1.name || '');
    setEShortB(t1.short || '');
    setEAuto(Boolean(nextCtl.auto));
    setESecs(nextCtl.secs || 3);
    setEUnderOn(Boolean(nextCtl.under && nextCtl.under.on));
    setEUnderUrl((nextCtl.under && nextCtl.under.url) || '');
    setEUnderTop((nextCtl.under && nextCtl.under.top) || 0);
    setEUnderBottom((nextCtl.under && nextCtl.under.bottom) || 0);
    setEYt(nextCtl.yt ? `https://youtu.be/${nextCtl.yt}` : '');
    setEDelay(nextCtl.delay || 0);
    if (nextMatch) setMatch(nextMatch);
  }, []);

  useEffect(() => {
    document.title = 'Sportsaal Score · OBS scorecards for CricHeroes matches';
    document.documentElement.classList.add('sc-score-html');
    document.body.classList.add('sc-score-body');

    const updateScale = () => {
      if (previewBoxRef.current) {
        setPreviewScale(previewBoxRef.current.clientWidth / 1920);
      }
    };
    updateScale();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && previewBoxRef.current) {
      ro = new ResizeObserver(updateScale);
      ro.observe(previewBoxRef.current);
    }
    window.addEventListener('resize', updateScale);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScale);
      clearTimeout(toastTimerRef.current);
      clearTimeout(panelTimerRef.current);
      document.documentElement.classList.remove('sc-score-html');
      document.body.classList.remove('sc-score-body');
    };
  }, [previewMode]);

  // Monitor external popup window if opened
  useEffect(() => {
    if (previewMode !== 'window') return undefined;
    const iv = setInterval(() => {
      if (!popupWinRef.current || popupWinRef.current.closed) {
        popupWinRef.current = null;
        setPreviewMode('docked');
      }
    }, 600);
    return () => clearInterval(iv);
  }, [previewMode]);

  // Dragging handler for floating preview
  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setFloatPos({
        x: Math.max(8, Math.min(window.innerWidth - 220, dragRef.current.origX + dx)),
        y: Math.max(8, Math.min(window.innerHeight - 120, dragRef.current.origY + dy)),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const whoAmI = useCallback(async () => {
    let r;
    try {
      r = await (await fetch('/api/score/auth', { cache: 'no-store', credentials: 'include' })).json();
    } catch {
      return null;
    }
    if (r.ok) {
      setMe(r.me);
      return r.me;
    }
    const q = r.code && r.code !== 'login' ? `?why=${encodeURIComponent(r.code)}` : '';
    navigate(`/score/login${q}`, { replace: true });
    return false;
  }, [navigate]);

  const fetchStreams = useCallback(async () => {
    try {
      const r = await (await fetch('/api/score/streams', { cache: 'no-store', credentials: 'include' })).json();
      if (r.ok) setStreams(r.streams || []);
    } catch {
      // ignore
    }
  }, []);

  const fetchOwn = useCallback(async () => {
    try {
      const r = await (await fetch('/api/score/own', { cache: 'no-store', credentials: 'include' })).json();
      if (r.ok) setOwnList(r.matches || []);
    } catch {
      // ignore
    }
  }, []);

  const notifyPreview = useCallback((streamK) => {
    try {
      previewIframeRef.current?.contentWindow?.postMessage({ type: 'score-sync', k: streamK }, '*');
    } catch {
      // ignore
    }
    try {
      const bc = new BroadcastChannel('sportsaal-score-sync');
      bc.postMessage({ type: 'score-sync', k: streamK });
      bc.close();
    } catch {
      // ignore
    }
  }, []);

  const sendControl = useCallback(
    async (change) => {
      try {
        const res = await fetch(`/api/score/control?k=${encodeURIComponent(kRef.current)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(change),
        });
        const r = await res.json();
        if (!r.ok) {
          showToast(r.error || "That didn't save.");
          return null;
        }
        setCtl(r.control);
        notifyPreview(kRef.current);
        return r.control;
      } catch {
        showToast('Could not reach the score service.');
        return null;
      }
    },
    [notifyPreview, showToast]
  );

  const loadMatch = useCallback(
    async (link, currentCtl) => {
      setMatchLoading(true);
      say('Reading the match from CricHeroes…');
      try {
        const d = await (
          await fetch(`/api/score/match?m=${encodeURIComponent(link)}`, {
            cache: 'no-store',
            credentials: 'include',
          })
        ).json();
        if (!d.ok) {
          say(d.error || 'That match could not be read.', 'bad');
          return;
        }
        setMatch(d);
        if (!d.own) {
          try {
            localStorage.setItem(`sportsaal.overlay.link.${kRef.current}`, link);
          } catch {
            // ignore
          }
        }
        let nextCtl = currentCtl;
        if (currentCtl && d.id !== currentCtl.m) {
          nextCtl = await sendControl({ m: d.id });
        }
        const [a, b] = d.teams;
        const where = d.live ? 'Live now' : d.status === 'past' ? 'Finished' : 'Not started yet';
        say(
          `✓ ${a.name} ${a.score || ''} v ${b.name} ${b.score || ''} · ${where}. Your OBS link is showing this match.`,
          'ok'
        );
        if (nextCtl) syncFormFromCtl(nextCtl, d);
        fetchOwn();
        fetchStreams();
      } catch {
        say('Could not reach the score service.', 'bad');
      } finally {
        setMatchLoading(false);
      }
    },
    [fetchOwn, fetchStreams, say, sendControl, syncFormFromCtl]
  );

  // Initial auth + load
  useEffect(() => {
    let active = true;
    let authTimer = null;
    let ownTimer = null;

    (async () => {
      const user = await whoAmI();
      if (!active || !user) return;

      const resolvedK = queryK || user.first || 'main';
      if (resolvedK !== kRef.current) {
        setK(resolvedK);
        kRef.current = resolvedK;
      }

      authTimer = setInterval(whoAmI, 15000);
      fetchStreams();

      try {
        const res = await (
          await fetch(`/api/score/control?k=${encodeURIComponent(resolvedK)}`, {
            cache: 'no-store',
            credentials: 'include',
          })
        ).json();
        if (!active) return;
        const c = res.control;
        if (!c) {
          say('This stream was deleted. Pick another stream above.', 'bad');
          return;
        }
        setCtl(c);
        syncFormFromCtl(c, null);
        if (user.admin) {
          fetchOwn();
          ownTimer = setInterval(fetchOwn, 15000);
        }
        let savedLink = '';
        try {
          savedLink = localStorage.getItem(`sportsaal.overlay.link.${resolvedK}`) || '';
        } catch {
          // ignore
        }
        if (c.m) {
          if (!/^own:/.test(c.m)) {
            setLinkInput(savedLink || `https://cricheroes.com/scorecard/${c.m}`);
          }
          loadMatch(c.m, c);
        }
      } catch {
        if (active) say('Could not reach the score service.', 'bad');
      }
    })();

    return () => {
      active = false;
      clearInterval(authTimer);
      clearInterval(ownTimer);
    };
  }, [queryK, whoAmI, fetchStreams, fetchOwn, say, syncFormFromCtl, loadMatch]);

  async function streamsPost(body) {
    try {
      return await (
        await fetch('/api/score/streams', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body),
        })
      ).json();
    } catch {
      return { ok: false, error: 'Could not reach the score service.' };
    }
  }

  function handleNewStream() {
    setStreamModal({ mode: 'create', value: '' });
  }

  function handleRenameStream() {
    setStreamModal({ mode: 'rename', value: ctl?.name || '' });
  }

  async function handleStreamModalSubmit(e) {
    e.preventDefault();
    if (!streamModal) return;
    const name = streamModal.value.trim();
    if (streamModal.mode === 'create') {
      const r = await streamsPost({ create: name, from: k });
      setStreamModal(null);
      if (r.ok) {
        setSearchParams({ s: r.k });
      } else {
        showToast(r.error || "Couldn't create stream.");
      }
    } else if (streamModal.mode === 'rename') {
      if (!name) return;
      await streamsPost({ rename: { k, name } });
      setStreamModal(null);
      fetchStreams();
    }
  }

  function handleRemoveStream() {
    setConfirmState({
      title: 'Delete Stream',
      message: 'Delete this stream? Its OBS link will permanently stop showing a scorecard.',
      confirmLabel: 'Delete stream',
      onConfirm: async () => {
        const r = await streamsPost({ remove: k });
        if (r.ok) {
          setSearchParams({});
        } else {
          showToast(r.error || "Couldn't delete stream.");
        }
      },
    });
  }

  async function copyText(text, done) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const a = document.createElement('textarea');
      a.value = text;
      document.body.appendChild(a);
      a.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      a.remove();
    }
    showToast(ok ? done : "Couldn't copy. Select the link and copy it by hand.");
  }

  async function handleVideoSave(e) {
    e.preventDefault();
    if (!ctl) return;
    const c = await sendControl({ yt: eYt.trim(), delay: +eDelay || 0 });
    if (c) {
      syncFormFromCtl(c, null);
      showToast(c.yt ? 'Saved. Viewers now see this video with the scorecard.' : 'Saved. Viewers see the scorecard only.');
    }
  }

  async function handleTourPick(tid) {
    const c = await sendControl({ tid });
    if (c) showToast(c.tid ? 'This match is now in that tournament.' : 'This match is in no tournament now.');
  }

  async function handleCopyLink(text) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      obsInputRef.current?.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
    }
    showToast(
      ok
        ? 'Link copied. Paste it into an OBS Browser source.'
        : "Couldn't copy. Select the link and copy it by hand."
    );
  }

  async function handleEditSave(e) {
    e.preventDefault();
    const updated = await sendControl({
      title: eTitle,
      auto: eAuto,
      secs: Number(eSecs) || 3,
      under: {
        url: eUnderUrl.trim(),
        on: eUnderOn,
        top: Number(eUnderTop) || 0,
        bottom: Number(eUnderBottom) || 0,
      },
      teams: [
        { name: eNameA, short: eShortA },
        { name: eNameB, short: eShortB },
      ],
    });
    if (updated) {
      syncFormFromCtl(updated, match);
      showToast('Saved. OBS updates in a couple of seconds.');
    }
  }

  function requestLogout() {
    setConfirmState({
      title: 'Confirm Log Out',
      message: 'Are you sure you want to log out of Sportsaal Score?',
      confirmLabel: 'Log out',
      onConfirm: async () => {
        try {
          await fetch('/api/score/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ logout: true }),
          });
        } finally {
          navigate('/score/login', { replace: true });
        }
      },
    });
  }

  function openPreviewWindow() {
    if (!previewSrc) return;
    if (popupWinRef.current && !popupWinRef.current.closed) {
      popupWinRef.current.focus();
      setPreviewMode('window');
      return;
    }
    const w = window.open(
      previewSrc,
      'sportsaalScorePreview',
      'width=960,height=560,resizable=yes,scrollbars=no'
    );
    if (!w) {
      showToast('Popup blocked — allow popups for this site or use Float preview.');
      return;
    }
    popupWinRef.current = w;
    setPreviewMode('window');
  }

  function dockPreviewBack() {
    try {
      if (popupWinRef.current && !popupWinRef.current.closed) {
        popupWinRef.current.close();
      }
    } catch {
      // ignore
    }
    popupWinRef.current = null;
    setPreviewMode('docked');
  }

  const activeStreamMeta = streams.find((s) => s.k === k);
  // The link viewers open: it carries the stream's viewer id, never its OBS key.
  const viewUrl = ctl && ctl.v ? `${window.location.origin}/score/watch?v=${ctl.v}` : '';
  const midUrl = ctl && ctl.mid ? `${window.location.origin}/score/watch?m=${ctl.mid}` : '';
  const waView = viewUrl
    ? 'https://wa.me/?text=' + encodeURIComponent(`Live score and video: ${viewUrl}${ctl.mid ? `  (Match ID ${ctl.mid})` : ''}`)
    : '';
  const obsUrl = `${window.location.origin}/score/overlay${k && k !== 'main' ? `?k=${k}` : ''}`;
  const previewSrc = k ? `/score/overlay?demo=1&k=${encodeURIComponent(k)}` : '';
  const matchTeams = (match && match.teams) || [{}, {}];

  return (
    <div className="sc-score-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <ScoreHeader
        right={
          <div className="st-who">
            {me && (
              <>
                <span>
                  <b>{me.name}</b>
                  {me.daysLeft == null ? '' : ` · ${me.daysLeft} day${me.daysLeft === 1 ? '' : 's'} left`}
                </span>
                <Link className="btn btn-ghost btn-sm" to="/score/manage">
                  Matches &amp; tournaments
                </Link>
                {me.admin && (
                  <Link className="btn btn-ghost btn-sm" to="/score/admin">
                    Customers
                  </Link>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={requestLogout}>
                  Log out
                </button>
              </>
            )}
          </div>
        }
      />

      <main>
        <section className="hero">
          <div className="hero-in">
            <span className="eyebrow">OBS scorecards for CricHeroes</span>
            <h1 className="st-h1">
              Paste the match. <em>Go live.</em>
            </h1>
            <div className="st-streams-wrap">
              <span className="st-label">Live streams · each one has its own match and its own OBS link</span>
              <div className="st-streams">
                {streams.map((s) => (
                  <Link
                    key={s.k}
                    className="st-stream"
                    to={`/score?s=${encodeURIComponent(s.k)}`}
                    aria-current={s.k === k ? 'true' : 'false'}
                  >
                    <b>{s.name}</b>
                    <span>{s.m ? 'match loaded' : 'no match yet'}</span>
                  </Link>
                ))}
                <button type="button" className="st-stream st-new" onClick={handleNewStream}>
                  + New stream
                </button>
              </div>
              <div className="st-stream-tools">
                {activeStreamMeta && (
                  <>
                    <span>
                      Working on <b>{activeStreamMeta.name}</b>
                    </span>
                    <button type="button" className="st-mini" onClick={handleRenameStream}>
                      Rename
                    </button>
                    {!activeStreamMeta.first && (
                      <button type="button" className="st-mini" onClick={handleRemoveStream}>
                        Delete this stream
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <form
              className="st-form"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                if (linkInput.trim()) loadMatch(linkInput.trim(), ctl);
              }}
            >
              <label className="st-label" htmlFor="sc-link">
                Step 1 · Choose the match · CricHeroes link
              </label>
              <div className="st-row">
                <input
                  id="sc-link"
                  inputMode="url"
                  placeholder="https://cricheroes.com/scorecard/…"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  required
                />
                <button className="btn btn-red" disabled={matchLoading}>
                  {matchLoading ? 'Loading…' : 'Load match'}
                </button>
              </div>
              <p className={`st-status${statusCls ? ` ${statusCls}` : ''}`} role="status">
                {statusText}
              </p>
            </form>

            {me?.admin && (
              <div className="st-own">
                <span className="st-label">Or a match scored in our own scorer</span>
                <div className="st-btns">
                  {ownList.length ? (
                    ownList.slice(0, 6).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="st-ownm"
                        aria-pressed={ctl?.m === m.id ? 'true' : 'false'}
                        onClick={() => {
                          setLinkInput('');
                          loadMatch(m.id, ctl);
                        }}
                      >
                        <b>{m.name}</b>
                        <span>{m.line}</span>
                      </button>
                    ))
                  ) : (
                    <span className="st-none">None yet. Score a match in the scorer and it appears here.</span>
                  )}
                </div>
                <a className="btn btn-line btn-sm st-open" href="/score/scorer" target="_blank" rel="noopener noreferrer">
                  Open the scorer
                </a>
              </div>
            )}
          </div>
        </section>

        <section className="sec">
          <div className="sc-studio-grid">
            <div className="sc-studio-controls-col">
              <h2 className="sec-h">Viewer link · for players and fans</h2>
              <p className="st-note">
                Share this link in WhatsApp. Anyone who opens it sees the live scorecard on their phone, with your YouTube
                live playing above it, and can add it to their home screen like an app. They can only watch: this is not
                your OBS link and gives no access to your scorecard themes or this page.
              </p>
              <form className="st-edit st-viewer" autoComplete="off" onSubmit={handleVideoSave}>
                <label className="st-f" style={{ flex: '3 1 320px' }}>
                  <span>YouTube live link for this stream (leave empty for scorecard only)</span>
                  <input
                    inputMode="url"
                    maxLength={300}
                    placeholder="https://youtube.com/live/…"
                    value={eYt}
                    onChange={(e) => setEYt(e.target.value)}
                  />
                </label>
                <label className="st-f st-short">
                  <span>Hold score (sec)</span>
                  <input type="number" min={0} max={90} value={eDelay} onChange={(e) => setEDelay(e.target.value)} />
                </label>
                <div className="st-wide">
                  <button className="btn btn-red" disabled={!ctl}>
                    Save video link
                  </button>
                </div>
              </form>
              <p className="st-note st-gap-s">
                "Hold score" delays the scorecard for viewers by that many seconds, so a wicket does not show before it
                happens in the YouTube picture. Around 15 to 25 suits most streams; 0 means no delay.
              </p>
              <div className="st-link st-one">
                <input readOnly aria-label="Viewer link" value={viewUrl} />
                <button
                  type="button"
                  className="btn btn-red"
                  disabled={!viewUrl}
                  onClick={() => copyText(viewUrl, 'Viewer link copied. Share it with players and fans.')}
                >
                  Copy viewer link
                </button>
                <a className="btn btn-line" href={waView || undefined} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
                <a className="btn btn-line" href={viewUrl || undefined} target="_blank" rel="noopener noreferrer">
                  Open
                </a>
              </div>
              {ctl && ctl.mid && (
                <div className="st-mid">
                  <span>Match ID</span>
                  <b className="mg-code">{ctl.mid}</b>
                  <button
                    type="button"
                    className="btn btn-line btn-sm"
                    onClick={() => copyText(midUrl, `Link of match ${ctl.mid} copied.`)}
                  >
                    Copy match link
                  </button>
                  <span className="st-grow" />
                  <span>Tournament</span>
                  <select
                    className="mg-select"
                    aria-label="Tournament of this match"
                    value={ctl.tid || ''}
                    onChange={(e) => handleTourPick(e.target.value)}
                  >
                    <option value="">No tournament</option>
                    {(ctl.tours || []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <Link to="/score/manage">Matches &amp; tournaments</Link>
                </div>
              )}
              <p className="st-note">
                The viewer link above always shows whatever match this stream is on. The match ID belongs to this one
                match: viewers can type it on the{' '}
                <a href="/score/find" target="_blank" rel="noopener noreferrer">
                  search page
                </a>
                , and its link keeps showing this match after the stream moves on.
              </p>

              <h2 className="sec-h st-gap">Step 3 · Show in OBS</h2>
              <p className="st-note">
                FOUR, SIX and OUT animations, the over summary and the innings summary play by themselves. Press a button to
                show something yourself; it shows for the set seconds, then the score bar comes back.
              </p>
              <div className="st-btns">
                {PANELS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className="st-show"
                    aria-pressed={ctl?.panel === key ? 'true' : 'false'}
                    onClick={() => {
                      clearTimeout(panelTimerRef.current);
                      panelTimerRef.current = setTimeout(() => {
                        setCtl((prev) => (prev ? { ...prev, panel: '' } : prev));
                      }, (ctl?.secs || 3) * 1000 + 2000);
                      sendControl({ panel: key });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="st-btns st-fx">
                {FX.map(([key, label]) => (
                  <button key={key} type="button" className="st-show" onClick={() => sendControl({ fx: key })}>
                    {label}
                  </button>
                ))}
              </div>

              <h3 className="st-sub">Starting soon screen</h3>
              <p className="st-note">
                Shows both teams, "Match starts at" with the time, and "Stay tuned". It comes on by itself when you load a new
                match and stays up until the first ball, then switches itself off. Use "Turn it off" to remove it earlier.
                In the innings break the overlay shows the target by itself until the chase starts.
              </p>
              <div className="st-btns">
                <button
                  type="button"
                  className="st-show"
                  aria-pressed={ctl?.soon ? 'true' : 'false'}
                  onClick={() => sendControl({ soon: true })}
                >
                  {ctl?.soon ? 'Starting soon is showing' : 'Show Starting soon'}
                </button>
                <button
                  type="button"
                  className="st-show st-off"
                  disabled={!ctl?.soon}
                  onClick={() => sendControl({ soon: false })}
                >
                  Turn it off
                </button>
              </div>

              <h2 className="sec-h st-gap">Step 4 · Style and colour</h2>
              <p className="st-note">
                Pick the shape of the score bar by season, then the colours. Any style works with any colour.
              </p>
              <div className="st-themes">
                {SCORE_LAYOUTS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className="st-theme st-lay"
                    aria-pressed={key === (ctl?.layout || 'classic') ? 'true' : 'false'}
                    onClick={() => sendControl({ layout: key, theme: 'orig' })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="st-themes st-gap-s">
                {Object.entries(SCORE_THEMES).map(([key, t]) => (
                  <button
                    key={key}
                    type="button"
                    className="st-theme"
                    aria-pressed={key === ctl?.theme ? 'true' : 'false'}
                    onClick={() => sendControl({ theme: key })}
                  >
                    <i style={{ background: `linear-gradient(135deg, ${t.a} 50%, ${t.b} 50%)` }} />
                    {t.label}
                  </button>
                ))}
              </div>

              <h2 className="sec-h st-gap">Step 5 · Edit the scorecard</h2>
              <form className="st-edit" autoComplete="off" onSubmit={handleEditSave}>
                <label className="st-f st-wide">
                  <span>Tournament / match title</span>
                  <input
                    maxLength={60}
                    placeholder={(match && match.title) || 'e.g. Rasipuram Premier League'}
                    value={eTitle}
                    onChange={(e) => setETitle(e.target.value)}
                  />
                </label>

                <fieldset className="st-team">
                  <legend>Team 1</legend>
                  <label className="st-f">
                    <span>Name</span>
                    <input
                      maxLength={40}
                      placeholder={matchTeams[0]?.name || 'Team name'}
                      value={eNameA}
                      onChange={(e) => setENameA(e.target.value)}
                    />
                  </label>
                  <label className="st-f st-short">
                    <span>Short</span>
                    <input
                      maxLength={5}
                      placeholder={matchTeams[0]?.short || 'ABC'}
                      value={eShortA}
                      onChange={(e) => setEShortA(e.target.value)}
                    />
                  </label>
                  <div className="st-logo">
                    {ctl?.logos?.a ? <img src={ctl.logos.a} alt="" /> : <span className="st-nologo">No logo</span>}
                    <label className="btn btn-line btn-sm">
                      Upload {SLOT_NAME.a.toLowerCase()}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            if (await sendControl({ logo: { slot: 'a', data: await readLogoFile(f) } })) {
                              showToast('Logo saved.');
                            }
                          } catch {
                            showToast('That picture could not be read.');
                          }
                        }}
                      />
                    </label>
                    {ctl?.logos?.a && (
                      <button
                        type="button"
                        className="btn btn-line btn-sm"
                        onClick={() => sendControl({ logo: { slot: 'a', data: '' } })}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </fieldset>

                <fieldset className="st-team">
                  <legend>Team 2</legend>
                  <label className="st-f">
                    <span>Name</span>
                    <input
                      maxLength={40}
                      placeholder={matchTeams[1]?.name || 'Team name'}
                      value={eNameB}
                      onChange={(e) => setENameB(e.target.value)}
                    />
                  </label>
                  <label className="st-f st-short">
                    <span>Short</span>
                    <input
                      maxLength={5}
                      placeholder={matchTeams[1]?.short || 'ABC'}
                      value={eShortB}
                      onChange={(e) => setEShortB(e.target.value)}
                    />
                  </label>
                  <div className="st-logo">
                    {ctl?.logos?.b ? <img src={ctl.logos.b} alt="" /> : <span className="st-nologo">No logo</span>}
                    <label className="btn btn-line btn-sm">
                      Upload {SLOT_NAME.b.toLowerCase()}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            if (await sendControl({ logo: { slot: 'b', data: await readLogoFile(f) } })) {
                              showToast('Logo saved.');
                            }
                          } catch {
                            showToast('That picture could not be read.');
                          }
                        }}
                      />
                    </label>
                    {ctl?.logos?.b && (
                      <button
                        type="button"
                        className="btn btn-line btn-sm"
                        onClick={() => sendControl({ logo: { slot: 'b', data: '' } })}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </fieldset>

                <fieldset className="st-team">
                  <legend>Your logo (top-right of the screen)</legend>
                  <div className="st-logo">
                    {ctl?.logos?.brand ? (
                      <img src={ctl.logos.brand} alt="" />
                    ) : (
                      <span className="st-nologo">No logo</span>
                    )}
                    <label className="btn btn-line btn-sm">
                      Upload {SLOT_NAME.brand.toLowerCase()}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            if (await sendControl({ logo: { slot: 'brand', data: await readLogoFile(f) } })) {
                              showToast('Logo saved.');
                            }
                          } catch {
                            showToast('That picture could not be read.');
                          }
                        }}
                      />
                    </label>
                    {ctl?.logos?.brand && (
                      <button
                        type="button"
                        className="btn btn-line btn-sm"
                        onClick={() => sendControl({ logo: { slot: 'brand', data: '' } })}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </fieldset>

                <fieldset className="st-team">
                  <legend>Automatic shows</legend>
                  <label className="st-check">
                    <input type="checkbox" checked={eAuto} onChange={(e) => setEAuto(e.target.checked)} /> Play animations
                    and summaries by themselves
                  </label>
                  <label className="st-f st-short">
                    <span>Seconds each</span>
                    <input
                      type="number"
                      min={2}
                      max={30}
                      value={eSecs}
                      onChange={(e) => setESecs(e.target.value)}
                    />
                  </label>
                </fieldset>

                <fieldset className="st-team st-wide">
                  <legend>Extra overlay under the scorecard</legend>
                  <label className="st-check">
                    <input type="checkbox" checked={eUnderOn} onChange={(e) => setEUnderOn(e.target.checked)} /> Show it
                  </label>
                  <label className="st-f" style={{ flex: '3 1 320px' }}>
                    <span>Link</span>
                    <input
                      inputMode="url"
                      maxLength={300}
                      placeholder="https://app.overlays.uno/output/…"
                      value={eUnderUrl}
                      onChange={(e) => setEUnderUrl(e.target.value)}
                    />
                  </label>
                  <label className="st-f st-short">
                    <span>Trim above</span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={eUnderTop}
                      onChange={(e) => setEUnderTop(e.target.value)}
                    />
                  </label>
                  <label className="st-f st-short">
                    <span>Trim below</span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={eUnderBottom}
                      onChange={(e) => setEUnderBottom(e.target.value)}
                    />
                  </label>
                </fieldset>

                <div className="st-wide">
                  <button className="btn btn-red">Save changes</button>
                </div>
              </form>
            </div>

            <aside className="sc-studio-preview-col">
              <div className="sc-studio-preview-card">
                <div className="sc-preview-head">
                  <h2 className="sec-h">Step 2 · Your OBS link &amp; Preview</h2>
                  <div className="sc-preview-actions">
                    {previewMode === 'docked' ? (
                      <button
                        type="button"
                        className="btn btn-line btn-sm"
                        onClick={() => setPreviewMode('floating')}
                        title="Detach preview into a draggable floating window"
                      >
                        Float preview
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-line btn-sm"
                        onClick={dockPreviewBack}
                        title="Return preview back to its initial position"
                      >
                        Dock back
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-line btn-sm"
                      onClick={openPreviewWindow}
                      title="Open live preview in a separate browser window"
                    >
                      New window ↗
                    </button>
                  </div>
                </div>
                <p className="st-note">
                  Paste this link in OBS (1920×1080 Browser source). Live changes to style, colour, and panels appear here immediately.
                </p>
                <div className="st-link st-one">
                  <input ref={obsInputRef} readOnly aria-label="OBS link" value={obsUrl} />
                  <button type="button" className="btn btn-red" onClick={() => handleCopyLink(obsUrl)}>
                    Copy OBS link
                  </button>
                </div>
                {previewMode === 'docked' ? (
                  <div className="st-view" ref={previewBoxRef}>
                    {previewSrc && (
                      <iframe
                        ref={previewIframeRef}
                        src={previewSrc}
                        title="Live preview of the overlay"
                        tabIndex={-1}
                        style={{ transform: `scale(${previewScale})` }}
                      />
                    )}
                  </div>
                ) : (
                  <div className="sc-preview-placeholder">
                    <span>
                      {previewMode === 'floating'
                        ? 'Preview is floating — drag it anywhere on screen.'
                        : 'Preview is open in a separate window.'}
                    </span>
                    <button type="button" className="btn btn-red btn-sm" onClick={dockPreviewBack}>
                      Bring back to page
                    </button>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </section>
      </main>

      <footer className="foot">Sportsaal Score · Scores are read from the public CricHeroes match page.</footer>

      {/* Draggable Floating Preview */}
      {previewMode === 'floating' && previewSrc && (
        <div
          className="sc-float-preview"
          style={{ left: `${floatPos.x}px`, top: `${floatPos.y}px` }}
        >
          <div
            className="sc-float-bar"
            onPointerDown={(e) => {
              if (e.target.closest('button')) return;
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origX: floatPos.x,
                origY: floatPos.y,
              };
            }}
          >
            <span className="sc-float-title">⋮⋮ Live Preview (drag anywhere)</span>
            <div className="sc-float-btns">
              <button type="button" className="sc-float-btn" onClick={openPreviewWindow}>
                New window ↗
              </button>
              <button type="button" className="sc-float-btn" onClick={dockPreviewBack}>
                Dock back
              </button>
            </div>
          </div>
          <div className="st-view" ref={previewBoxRef}>
            <iframe
              ref={previewIframeRef}
              src={previewSrc}
              title="Floating live preview of the overlay"
              tabIndex={-1}
              style={{ transform: `scale(${previewScale})` }}
            />
          </div>
        </div>
      )}

      {/* New / Rename Stream Modal */}
      {streamModal && (
        <div
          className="sc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStreamModal(null);
          }}
        >
          <form className="sc-modal-card sc-modal-confirm" onSubmit={handleStreamModalSubmit} autoComplete="off">
            <div className="sc-modal-head">
              <h3>{streamModal.mode === 'create' ? 'New Stream' : 'Rename Stream'}</h3>
              <button
                type="button"
                className="sc-modal-close"
                onClick={() => setStreamModal(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="sc-modal-body">
              <label className="field" style={{ marginBottom: 0 }}>
                {streamModal.mode === 'create'
                  ? 'Name for the new stream (for example the ground name)'
                  : 'New name for this stream'}
                <input
                  autoFocus
                  maxLength={30}
                  placeholder="e.g. Ground 2"
                  value={streamModal.value}
                  onChange={(e) => setStreamModal((prev) => ({ ...prev, value: e.target.value }))}
                  required={streamModal.mode === 'rename'}
                />
              </label>
            </div>
            <div className="sc-modal-foot">
              <button type="button" className="btn btn-line btn-sm" onClick={() => setStreamModal(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-red btn-sm">
                {streamModal.mode === 'create' ? 'Create stream' : 'Save name'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Confirmation Modal */}
      {confirmState && (
        <div
          className="sc-modal-backdrop"
          style={{ zIndex: 80 }}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmState(null);
          }}
        >
          <div className="sc-modal-card sc-modal-confirm">
            <div className="sc-modal-head">
              <h3>{confirmState.title}</h3>
              <button
                type="button"
                className="sc-modal-close"
                onClick={() => setConfirmState(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="sc-modal-body">
              <p className="sc-confirm-text">{confirmState.message}</p>
            </div>
            <div className="sc-modal-foot">
              <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirmState(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-red btn-sm"
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn?.();
                }}
              >
                {confirmState.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`toast${toastMsg ? ' show' : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </div>
  );
}
