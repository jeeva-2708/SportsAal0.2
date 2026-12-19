import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ScoreHeader from './components/ScoreHeader.jsx';
import './styles/scoreStyle.css';
import './styles/scoreStudio.css';

// "Matches & tournaments" of a Score login. Make tournaments, add matches to them, link a YouTube video per match,
// and copy the ids and links that players and fans use. A login only ever sees its own.
const STATUS = { live: ['LIVE', 'live'], past: ['FINISHED', ''], upcoming: ['UPCOMING', ''] };
const origin = () => window.location.origin;
const matchLink = (id) => `${origin()}/score/watch?m=${id}`;
const tourLink = (id) => `${origin()}/score/find?id=${id}`;
const waLink = (text) => 'https://wa.me/?text=' + encodeURIComponent(text);

export default function ScoreManagePage() {
  const navigate = useNavigate();
  const [me, setMe] = useState(null);
  const [data, setData] = useState({ tournaments: [], matches: [] });
  const [ownList, setOwnList] = useState([]);
  const [toastMsg, setToastMsg] = useState('');
  const [tName, setTName] = useState('');
  const [tPlace, setTPlace] = useState('');
  const [adding, setAdding] = useState({}); // tid -> link being typed
  const [busyAdd, setBusyAdd] = useState('');
  const [modal, setModal] = useState(null); // { title, fields: [{ key, label, value, placeholder }], submitLabel, onSubmit }
  const [confirmState, setConfirmState] = useState(null); // { title, message, confirmLabel, onConfirm }
  const toastTimer = useRef(null);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2600);
  }, []);

  useEffect(() => {
    document.title = 'Matches and tournaments · Sportsaal Score';
    document.documentElement.classList.add('sc-score-html');
    document.body.classList.add('sc-score-body');
    return () => {
      document.documentElement.classList.remove('sc-score-html');
      document.body.classList.remove('sc-score-body');
      clearTimeout(toastTimer.current);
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

  const load = useCallback(async () => {
    try {
      const r = await (await fetch('/api/score/events', { cache: 'no-store', credentials: 'include' })).json();
      if (r.ok) setData(r);
    } catch {
      // keep what is shown
    }
  }, []);

  const post = useCallback(
    async (body) => {
      try {
        const r = await (
          await fetch('/api/score/events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(body),
          })
        ).json();
        if (!r.ok) {
          toast(r.error || "That didn't save.");
          return null;
        }
        setData(r);
        return r;
      } catch {
        toast('Could not reach the score service.');
        return null;
      }
    },
    [toast]
  );

  useEffect(() => {
    let active = true;
    let authTimer = null;
    let listTimer = null;
    (async () => {
      const user = await whoAmI();
      if (!active || !user) return;
      if (user.admin) {
        try {
          const r = await (await fetch('/api/score/own', { cache: 'no-store', credentials: 'include' })).json();
          if (active) setOwnList(r.matches || []);
        } catch {
          // no own matches
        }
      }
      await load();
      authTimer = setInterval(whoAmI, 15000);
      // Refresh the scores now and then, but not while something is being typed or picked.
      listTimer = setInterval(() => {
        if (!document.hidden && !document.querySelector('.sc-score-shell select:focus, .sc-score-shell input:focus')) load();
      }, 20000);
    })();
    return () => {
      active = false;
      clearInterval(authTimer);
      clearInterval(listTimer);
    };
  }, [whoAmI, load]);

  async function copy(text, done) {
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
    toast(ok ? done : "Couldn't copy. Select it and copy by hand.");
  }

  async function createTournament(e) {
    e.preventDefault();
    const r = await post({ tournament: { name: tName, place: tPlace } });
    if (r) {
      setTName('');
      setTPlace('');
      toast(`Tournament created. Its ID is ${r.made}.`);
    }
  }

  async function addMatch(tid, link) {
    if (!link) return;
    setBusyAdd(tid || '-');
    const r = await post({ addMatch: { link, tid } });
    setBusyAdd('');
    if (r) {
      toast(`Match added. Its ID is ${r.made}.`);
      setAdding((prev) => ({ ...prev, [tid]: '' }));
    }
  }

  function editVideo(m) {
    setModal({
      title: `Video of match ${m.id}`,
      fields: [
        {
          key: 'yt',
          label: "YouTube link of this match's video (leave empty to remove it)",
          value: m.yt ? `https://youtu.be/${m.yt}` : '',
          placeholder: 'https://youtube.com/live/…',
        },
      ],
      submitLabel: 'Save video',
      onSubmit: async ({ yt }) => {
        const link = yt.trim();
        if (await post({ video: { id: m.id, yt: link } })) {
          toast(link ? 'Video linked to this match.' : 'Video removed from this match.');
          return true;
        }
        return false;
      },
    });
  }

  function renameTournament(t) {
    setModal({
      title: 'Rename tournament',
      fields: [
        { key: 'name', label: 'Tournament name', value: t.name, placeholder: 'Tournament name', required: true },
        { key: 'place', label: 'Place (can be empty)', value: t.place || '', placeholder: 'Place' },
      ],
      submitLabel: 'Save',
      onSubmit: async ({ name, place }) => Boolean(await post({ editTournament: { id: t.id, name, place } })),
    });
  }

  function removeTournament(t) {
    setConfirmState({
      title: 'Delete tournament',
      message: `Delete ${t.name}? Its ID and link stop working. Its matches are kept, outside any tournament.`,
      confirmLabel: 'Delete',
      onConfirm: () => post({ removeTournament: t.id }),
    });
  }

  function removeMatch(m) {
    setConfirmState({
      title: 'Remove match',
      message: `Remove match ${m.id}? Its ID and link stop working.`,
      confirmLabel: 'Remove',
      onConfirm: () => post({ removeMatch: m.id }),
    });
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

  const matchRow = (m) => {
    const st = STATUS[m.status];
    const info = [m.line, m.stream && `Showing in ${m.stream}`, m.yt ? 'Video linked' : 'No video'].filter(Boolean).join(' · ');
    return (
      <div className="mg-match" key={m.id}>
        <div className="mg-id">
          <b>{m.id}</b>
          {st && <span className={`mg-pill ${st[1]}`}>{st[0]}</span>}
        </div>
        <div className="mg-what">
          <b>{m.name}</b>
          <span>{info}</span>
        </div>
        <div className="mg-acts">
          <button type="button" className="btn btn-line btn-sm" onClick={() => copy(matchLink(m.id), `Link of match ${m.id} copied.`)}>
            Copy link
          </button>
          <a className="btn btn-line btn-sm" href={matchLink(m.id)} target="_blank" rel="noopener noreferrer">
            Open
          </a>
          <button type="button" className="btn btn-line btn-sm" onClick={() => editVideo(m)}>
            {m.yt ? 'Change video' : 'Add video'}
          </button>
          <select
            className="mg-select"
            aria-label={`Tournament of ${m.id}`}
            value={m.tid || ''}
            onChange={async (e) => {
              const tid = e.target.value;
              if (await post({ move: { id: m.id, tid } })) {
                toast(tid ? 'Moved into the tournament.' : 'Taken out of the tournament.');
              }
            }}
          >
            <option value="">No tournament</option>
            {data.tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-text btn-sm" onClick={() => removeMatch(m)}>
            Remove
          </button>
        </div>
      </div>
    );
  };

  const addForm = (tid) => (
    <form
      className="mg-add"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        addMatch(tid, (adding[tid] || '').trim());
      }}
    >
      <input
        inputMode="url"
        placeholder="CricHeroes match link"
        aria-label="CricHeroes match link"
        required
        value={adding[tid] || ''}
        onChange={(e) => setAdding((prev) => ({ ...prev, [tid]: e.target.value }))}
      />
      <button className="btn btn-red btn-sm" disabled={busyAdd === (tid || '-')}>
        {busyAdd === (tid || '-') ? 'Reading…' : 'Add match'}
      </button>
      {ownList.length > 0 && (
        <select
          className="mg-select"
          aria-label="Add a match from our own scorer"
          value=""
          onChange={(e) => e.target.value && addMatch(tid, e.target.value)}
        >
          <option value="">Or from our scorer…</option>
          {ownList.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      )}
    </form>
  );

  const loose = data.matches.filter((m) => !m.tid);
  const findUrl = `${origin()}/score/find`;

  return (
    <div className="sc-score-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <ScoreHeader
        right={
          <div className="st-who">
            {me && (
              <>
                <span>
                  <b>{me.name}</b>
                </span>
                <Link className="btn btn-ghost btn-sm" to="/score">
                  Studio
                </Link>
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
            <span className="eyebrow">Match IDs and tournament IDs</span>
            <h1 className="st-h1">
              Matches &amp; <em>tournaments</em>
            </h1>
            <p>
              Every match gets a match ID and every tournament a tournament ID. Players and fans type the ID on the
              search page, or open the link you share, to see the scorecard and the video.
            </p>
            <form className="st-form" autoComplete="off" onSubmit={createTournament}>
              <label className="st-label" htmlFor="tName">
                New tournament
              </label>
              <div className="st-row">
                <input
                  id="tName"
                  maxLength={60}
                  placeholder="Tournament name, e.g. Rasipuram Premier League"
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                />
                <input
                  maxLength={60}
                  placeholder="Place (optional)"
                  style={{ flex: 0.6 }}
                  value={tPlace}
                  onChange={(e) => setTPlace(e.target.value)}
                />
                <button className="btn btn-red">Create tournament</button>
              </div>
            </form>
          </div>
        </section>

        <section className="sec">
          <h2 className="sec-h">Search page for viewers</h2>
          <p className="st-note">
            Share this once. Viewers type a match ID or a tournament ID here, and can add the page to their phone's
            home screen like an app.
          </p>
          <div className="st-link st-one">
            <input readOnly aria-label="Search page link" value={findUrl} />
            <button type="button" className="btn btn-red" onClick={() => copy(findUrl, 'Link copied.')}>
              Copy link
            </button>
            <a className="btn btn-line" href={findUrl} target="_blank" rel="noopener noreferrer">
              Open
            </a>
          </div>

          {data.tournaments.length ? (
            data.tournaments.map((t) => {
              const list = data.matches.filter((m) => m.tid === t.id).reverse();
              return (
                <article className="mg-tour" key={t.id}>
                  <header>
                    <div>
                      <h3>{t.name}</h3>
                      <p>
                        {t.place ? `${t.place} · ` : ''}Tournament ID <b className="mg-code">{t.id}</b> · {list.length} match
                        {list.length === 1 ? '' : 'es'}
                      </p>
                    </div>
                    <div className="mg-acts">
                      <button
                        type="button"
                        className="btn btn-red btn-sm"
                        onClick={() => copy(tourLink(t.id), `Link of tournament ${t.id} copied.`)}
                      >
                        Copy link
                      </button>
                      <a
                        className="btn btn-line btn-sm"
                        href={waLink(`${t.name}: live scores and video of every match. ${tourLink(t.id)}  (Tournament ID ${t.id})`)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        WhatsApp
                      </a>
                      <a className="btn btn-line btn-sm" href={tourLink(t.id)} target="_blank" rel="noopener noreferrer">
                        Open
                      </a>
                      <button type="button" className="btn btn-line btn-sm" onClick={() => renameTournament(t)}>
                        Rename
                      </button>
                      <button type="button" className="btn btn-text btn-sm" onClick={() => removeTournament(t)}>
                        Delete
                      </button>
                    </div>
                  </header>
                  {addForm(t.id)}
                  {list.length ? (
                    list.map(matchRow)
                  ) : (
                    <p className="mg-none">
                      No matches yet. Paste a CricHeroes match link above, or pick this tournament for a match in the
                      studio.
                    </p>
                  )}
                </article>
              );
            })
          ) : (
            <p className="mg-none mg-first">No tournaments yet. Create one at the top of this page.</p>
          )}

          <h2 className="sec-h st-gap">Matches not in a tournament</h2>
          <p className="st-note">A match gets its ID the first time it is loaded in the studio, or when it is added here.</p>
          <article className="mg-tour">
            {addForm('')}
            {loose.length ? loose.map(matchRow) : <p className="mg-none">None. Every match you have is in a tournament.</p>}
          </article>
        </section>
      </main>

      <footer className="foot">Sportsaal Score · Scores are read from the public CricHeroes match page.</footer>

      {modal && <FieldsModal modal={modal} onClose={() => setModal(null)} />}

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
              <button type="button" className="sc-modal-close" onClick={() => setConfirmState(null)} aria-label="Close">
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

// A small form in a dialog, in place of the browser's prompt().
function FieldsModal({ modal, onClose }) {
  const [values, setValues] = useState(() => Object.fromEntries(modal.fields.map((f) => [f.key, f.value || ''])));
  const [busy, setBusy] = useState(false);
  return (
    <div
      className="sc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        className="sc-modal-card sc-modal-confirm"
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await modal.onSubmit(values);
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <div className="sc-modal-head">
          <h3>{modal.title}</h3>
          <button type="button" className="sc-modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="sc-modal-body">
          {modal.fields.map((f, i) => (
            <label className="field" key={f.key} style={{ marginBottom: i === modal.fields.length - 1 ? 0 : 12 }}>
              {f.label}
              <input
                autoFocus={i === 0}
                maxLength={300}
                placeholder={f.placeholder}
                required={!!f.required}
                value={values[f.key]}
                onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        <div className="sc-modal-foot">
          <button type="button" className="btn btn-line btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-red btn-sm" disabled={busy}>
            {modal.submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
