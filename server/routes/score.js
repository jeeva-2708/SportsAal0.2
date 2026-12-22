import { Router } from 'express';
import {
  accountBlockedReason,
  addScoreAdminClient,
  chooseScoreAdminPassword,
  clearSoonFlag,
  createScoreCustomer,
  createScoreStream,
  firstScoreStreamKey,
  formatAccountView,
  formatStreamView,
  getOwnMatch,
  getScoreAccountById,
  getScoreMatch,
  getScoreStream,
  isAdminAccount,
  listOwnMatches,
  listScoreCustomers,
  listScoreStreams,
  loginScore,
  logoutScore,
  putOwnMatch,
  removeScoreAdminClient,
  removeScoreCustomer,
  removeScoreStream,
  renameScoreStream,
  renewScoreCustomer,
  resetScorePassword,
  setScoreCustomerDisabled,
  setScoreSessionCookie,
  setStreamVideo,
  streamKeyByViewer,
  streamKeyShowing,
  TERM_DAYS,
  updateScoreControl,
  whoScore,
} from '../services/scoreService.js';
import {
  allMatches,
  allTours,
  cleanText as eventText,
  createTour,
  ensureEventMatch,
  getEventMatch,
  getTour,
  inTour,
  isStale,
  matchesOf,
  MAX_TOURS,
  noteEventScore,
  parseEventId,
  removeEventMatch,
  removeTour,
  setMatchTour,
  syncEventMatch,
  themeColours,
  toursOf,
  updateTour,
  youtubeId,
} from '../services/scoreEvents.js';

const router = Router();

const cleanText = (v, max) =>
  String(v == null ? '' : v)
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim()
    .slice(0, max);

const waitingFirstBall = (d) =>
  d.status === 'upcoming' ||
  (d.status !== 'past' && !d.result && d.teams.every((t) => !parseFloat(t.overs) && !parseInt(t.score, 10)));

// A stream's settings plus this match's Sportsaal match id, its tournament, and the tournaments it could go in.
async function controlWithEvents(s) {
  const rec = s.m ? await ensureEventMatch(s.owner, s.m) : null;
  const tours = await toursOf(s.owner);
  return {
    ...formatStreamView(s),
    mid: rec ? rec.id : '',
    tid: rec ? rec.tid : '',
    tours: tours.map((t) => ({ id: t.id, name: t.name })),
  };
}

// Answers 401 for a request that is not logged in, and clears a cookie that no longer works.
function notLoggedIn(res, req, w) {
  if (w.code === 'elsewhere' || w.code === 'blocked') setScoreSessionCookie(res, req, '');
  return res.status(401).json({ ok: false, error: w.error, code: w.code });
}

// Is this login switched off or ended? Cached per request, since a list asks about the same owners many times.
function blockedCheck() {
  const seen = new Map();
  return async (owner) => {
    if (!seen.has(owner)) seen.set(owner, Boolean(accountBlockedReason(await getScoreAccountById(owner))));
    return seen.get(owner);
  };
}

const viewerLogo = (s, slot) => (s && s.logos[slot] ? `/api/score/logo?v=${s.v}&slot=${slot}&r=${s.rev}` : '');

// Auth: GET current user, POST login/logout
router.all('/auth', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const b = req.method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {};
    if (b.login) {
      const r = await loginScore(
        b.login.username,
        String(b.login.password || ''),
        b.login.scope || null
      );
      if (!r.ok) return res.status(401).json(r);
      setScoreSessionCookie(res, req, r.token);
      return res.json({ ok: true, me: formatAccountView(r.account) });
    }
    if (b.logout) {
      await logoutScore(req);
      setScoreSessionCookie(res, req, '');
      return res.json({ ok: true });
    }
    const w = await whoScore(req);
    if (!w.account) {
      if (w.code === 'elsewhere' || w.code === 'blocked') {
        setScoreSessionCookie(res, req, '');
      }
      return res.status(401).json({ ok: false, error: w.error, code: w.code });
    }
    const first = await firstScoreStreamKey(w.account.id);
    return res.json({ ok: true, me: { ...formatAccountView(w.account), first } });
  } catch (err) {
    console.error('Score auth error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// Admin customer management
router.all('/admin', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const w = await whoScore(req);
    if (!w.account) {
      if (w.code === 'elsewhere' || w.code === 'blocked') {
        setScoreSessionCookie(res, req, '');
      }
      return res.status(401).json({ ok: false, error: w.error, code: w.code });
    }
    if (!isAdminAccount(w.account)) {
      return res.status(403).json({ ok: false, error: 'Only Sportsaal can do that.' });
    }

    let made = null;
    if (req.method === 'POST') {
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      if (b.adminPassword) {
        const why = await chooseScoreAdminPassword(
          String(b.adminPassword.current || ''),
          String(b.adminPassword.next || '')
        );
        if (why) return res.status(400).json({ ok: false, error: why });
      } else if (b.create) {
        const name = cleanText(b.create.name, 50);
        if (!name) return res.status(400).json({ ok: false, error: "Type the customer's name." });
        const r = await createScoreCustomer(name, cleanText(b.create.contact, 60));
        made = { id: r.account.id, name, username: r.account.username, password: r.password };
      } else if (b.reset) {
        const resReset = await resetScorePassword(String(b.reset));
        if (!resReset) return res.status(404).json({ ok: false, error: 'That login no longer exists.' });
        made = {
          id: resReset.account.id,
          name: resReset.account.name,
          username: resReset.account.username,
          password: resReset.password,
          reset: true,
        };
      } else if (b.disable) {
        await setScoreCustomerDisabled(String(b.disable.id), !!b.disable.off);
      } else if (b.renew) {
        await renewScoreCustomer(String(b.renew));
      } else if (b.remove) {
        await removeScoreCustomer(String(b.remove));
      }
    }

    const customers = await listScoreCustomers();
    return res.json({ ok: true, made, days: TERM_DAYS, customers });
  } catch (err) {
    console.error('Score admin error:', err);
    return res.status(err?.status || 500).json({ ok: false, error: err?.message || 'Something went wrong.' });
  }
});

// Live SSE stream for Score Admin customer status updates
router.get('/admin/events', async (req, res) => {
  try {
    const w = await whoScore(req);
    if (!w.account) {
      if (w.code === 'elsewhere' || w.code === 'blocked') {
        setScoreSessionCookie(res, req, '');
      }
      return res.status(401).json({ ok: false, error: w.error, code: w.code });
    }
    if (!isAdminAccount(w.account)) {
      return res.status(403).json({ ok: false, error: 'Only Sportsaal can do that.' });
    }
  } catch {
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }

  req.socket?.setNoDelay?.(true);
  req.setTimeout?.(0);
  res.setTimeout?.(0);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  addScoreAdminClient(res);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    removeScoreAdminClient(res);
  };
  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) return cleanup();
    try {
      res.write(': ping\n\n');
    } catch {
      cleanup();
    }
  }, 15000);

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('error', cleanup);
});

// Streams list/create/rename/remove
router.all('/streams', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const w = await whoScore(req);
    if (!w.account) {
      if (w.code === 'elsewhere' || w.code === 'blocked') {
        setScoreSessionCookie(res, req, '');
      }
      return res.status(401).json({ ok: false, error: w.error, code: w.code });
    }
    const me = w.account.id;

    if (req.method === 'POST') {
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      if (b.create != null) {
        const existing = await listScoreStreams(me);
        const k = await createScoreStream(
          cleanText(b.create, 30) || `Stream ${existing.length + 1}`,
          String(b.from || ''),
          me
        );
        if (!k) {
          return res.status(400).json({
            ok: false,
            error: 'That is the most streams allowed. Delete one you no longer use.',
          });
        }
        return res.json({ ok: true, k, streams: await listScoreStreams(me) });
      }
      if (b.rename && cleanText(b.rename.name, 30)) {
        await renameScoreStream(String(b.rename.k), me, cleanText(b.rename.name, 30));
      } else if (b.remove != null) {
        const ok = await removeScoreStream(String(b.remove), me);
        if (!ok) return res.status(400).json({ ok: false, error: 'The first stream cannot be deleted.' });
      }
    }

    return res.json({ ok: true, streams: await listScoreStreams(me) });
  } catch (err) {
    console.error('Score streams error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// Stream control settings
router.all('/control', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const w = await whoScore(req);
    if (!w.account) {
      if (w.code === 'elsewhere' || w.code === 'blocked') {
        setScoreSessionCookie(res, req, '');
      }
      return res.status(401).json({ ok: false, error: w.error, code: w.code });
    }
    const admin = isAdminAccount(w.account);
    const k = String(req.query.k || (await firstScoreStreamKey(w.account.id)) || '');
    const s = await getScoreStream(k);
    if (!s || s.owner !== w.account.id) {
      return res.status(404).json({ ok: false, error: 'That stream no longer exists.' });
    }
    if (req.method !== 'POST') {
      return res.json({ ok: true, control: await controlWithEvents(s) });
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const result = await updateScoreControl(k, s, admin, b);
    if (result.error) return res.status(result.status || 400).json({ ok: false, error: result.error });
    return res.json({ ok: true, control: await controlWithEvents(s) });
  } catch (err) {
    console.error('Score control error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// Public OBS overlay poll endpoint
router.get('/live', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const k = String(req.query.k || 'main');
    const s = await getScoreStream(k);
    if (!s) return res.status(404).json({ ok: false, error: 'That stream no longer exists.' });
    const owner = await getScoreAccountById(s.owner);
    const why = accountBlockedReason(owner);
    if (why) return res.status(403).json({ ok: false, error: why });

    const control = formatStreamView(s);
    const match = control.m ? await getScoreMatch(control.m) : null;
    if (control.soon && match && match.ok && !waitingFirstBall(match)) {
      await clearSoonFlag(k);
      control.soon = false;
    }
    return res.json({ ok: true, control, match });
  } catch (err) {
    console.error('Score live error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// CricHeroes match lookup (logged-in studio)
router.get('/match', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const w = await whoScore(req);
    if (!w.account) {
      if (w.code === 'elsewhere' || w.code === 'blocked') {
        setScoreSessionCookie(res, req, '');
      }
      return res.status(401).json({ ok: false, error: w.error, code: w.code });
    }
    if (/^own:/i.test(String(req.query.m || '')) && !isAdminAccount(w.account)) {
      return res.status(403).json({ ok: false, error: 'That match is not available on this login.' });
    }
    const d = await getScoreMatch(req.query.m || req.query.url);
    return res.status(d.ok ? 200 : d.code || 500).json(d);
  } catch (err) {
    console.error('Score match error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// Serve stream logo image by stream key and slot
router.get('/logo', async (req, res) => {
  try {
    // By stream key (the overlay) or by viewer id (the viewer page, which never learns the key).
    // With a stream key, "v" is only the overlay's cache number, so it counts as a viewer id only when it looks like one.
    const byViewer = /^w[a-f0-9]{11}$/.test(String(req.query.v || '')) ? await streamKeyByViewer(req.query.v) : null;
    const k = byViewer || String(req.query.k || 'main');
    const slot = String(req.query.slot || '');
    const s = await getScoreStream(k);
    const data = (s && s.logos && s.logos[slot]) || '';
    const m = data.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
    if (!m) return res.status(404).json({ ok: false, error: 'No logo' });
    res.setHeader('Content-Type', m[1]);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).send(Buffer.from(m[2], 'base64'));
  } catch {
    return res.status(404).json({ ok: false, error: 'No logo' });
  }
});

// Own-scorer matches (admin only)
router.all('/own', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const w = await whoScore(req);
    if (!w.account) {
      if (w.code === 'elsewhere' || w.code === 'blocked') {
        setScoreSessionCookie(res, req, '');
      }
      return res.status(401).json({ ok: false, error: w.error, code: w.code });
    }
    if (!isAdminAccount(w.account)) {
      return req.method === 'POST'
        ? res.status(403).json({ ok: false, error: 'Not available on this login.' })
        : res.json({ ok: true, matches: [] });
    }
    if (req.method !== 'POST') {
      return res.json({ ok: true, matches: await listOwnMatches() });
    }
    const m = req.body && req.body.match;
    const ok =
      m &&
      typeof m === 'object' &&
      /^[a-z0-9]{4,24}$/i.test(m.id || '') &&
      Array.isArray(m.teams) &&
      m.teams.length === 2 &&
      Array.isArray(m.innings) &&
      m.toss &&
      m.teams.every((t) => t && typeof t.name === 'string' && Array.isArray(t.players));
    if (!ok) return res.status(400).json({ ok: false, error: 'That is not a scored match.' });

    await putOwnMatch(m);
    const d = await getOwnMatch(m.id);
    return res.status(d.ok ? 200 : 400).json(d.ok ? { ok: true, id: d.id } : d);
  } catch (err) {
    console.error('Score own error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// ============================================================================
// Viewer page, search page, and matches & tournaments
// ============================================================================

const REFRESH_AT_ONCE = 8; // scores read again per request; the rest are shown from what was read last
const LIST_MAX = 40; // rows of each kind on the search page

// Reads again the oldest scores that are due, a few at a time.
async function refreshDue(recs) {
  const due = recs
    .filter(isStale)
    .sort((a, b) => ((a.last && a.last.at) || 0) - ((b.last && b.last.at) || 0))
    .slice(0, REFRESH_AT_ONCE);
  await Promise.all(
    due.map(async (rec) => {
      try {
        await noteEventScore(rec, await getScoreMatch(rec.src));
      } catch {
        // keep the last score
      }
    })
  );
}

// One row of a list of matches, with the names edited in the studio in place of the scoring app's.
function listRow(rec, tourName) {
  const l = rec.last || { status: 'upcoming', title: '', round: '', line: '', startsAt: '', teams: [{}, {}] };
  return {
    id: rec.id,
    status: l.status,
    title: tourName || rec.title || l.title,
    round: l.round,
    line: l.line,
    startsAt: l.startsAt,
    video: !!rec.yt,
    teams: [0, 1].map((i) => {
      const t = l.teams[i] || {};
      const e = rec.teams[i] || {};
      return {
        name: e.name || t.name || `Team ${i + 1}`,
        short: e.short || t.short || '',
        score: t.score || '',
        overs: t.overs || '',
        logo: t.logo || '',
      };
    }),
  };
}

// Who a viewer link points at: s = the stream (or null when the match is not on a stream now), rec = the match.
async function watchTarget(q) {
  if (q.m != null) {
    const p = parseEventId(q.m);
    const rec = p && p.kind === 'match' ? await getEventMatch(p.id) : null;
    if (!rec) return null;
    const sk = await streamKeyShowing(rec.owner, rec.src);
    return { rec, s: sk ? await getScoreStream(sk) : null, owner: rec.owner, src: rec.src, link: 'm=' + rec.id };
  }
  const k = await streamKeyByViewer(q.v);
  const s = k ? await getScoreStream(k) : null;
  if (!s) return null;
  return { s, rec: s.m ? await ensureEventMatch(s.owner, s.m) : null, owner: s.owner, src: s.m, link: 'v=' + s.v };
}

// Public viewer page data (/score/watch?v=<viewer id> or ?m=<match id>). Never returns the stream key.
router.get('/watch', async (req, res) => {
  try {
    const t = await watchTarget(req.query);

    // The "Add to Home Screen" description for this one link, so the installed app opens straight on this scorecard.
    if (req.query.manifest != null) {
      const label = t && ((t.s && t.s.title) || (t.rec && t.rec.title) || (t.s && t.s.name));
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      return res.status(t ? 200 : 404).send(
        JSON.stringify({
          name: label ? `${label} \u00b7 Sportsaal Score` : 'Sportsaal Score',
          short_name: 'Sportsaal Score',
          start_url: `/score/watch?${t ? t.link : ''}`,
          scope: '/score/',
          display: 'standalone',
          orientation: 'any',
          background_color: '#240505',
          theme_color: '#3f0a0a',
          icons: [192, 512].map((n) => ({
            src: `/score/icon-${n}.png`,
            sizes: `${n}x${n}`,
            type: 'image/png',
            purpose: 'any maskable',
          })),
        })
      );
    }

    res.setHeader('Cache-Control', 'no-store');
    if (!t) {
      return res.status(404).json({
        ok: false,
        error:
          req.query.m != null
            ? 'No match has that ID. Check the number and try again.'
            : 'This scorecard link is not in use any more. Ask the organiser for the new link.',
      });
    }
    if (accountBlockedReason(await getScoreAccountById(t.owner))) {
      return res.status(403).json({ ok: false, error: 'This scorecard is switched off at the moment.' });
    }

    const { s, rec } = t;
    const match = t.src ? await getScoreMatch(t.src) : null;
    if (rec && match) await noteEventScore(rec, match);
    // The look (colours, the organiser's logo) comes from the stream showing the match, or else the login's first stream.
    const firstK = s ? null : await firstScoreStreamKey(t.owner);
    const look = s || (firstK ? await getScoreStream(firstK) : null);
    const tour = rec && rec.tid ? await getTour(rec.tid) : null;
    return res.json({
      ok: true,
      name: s ? s.name : '',
      title: s ? s.title : rec.title,
      teams: s ? s.teams : rec.teams,
      yt: s ? s.yt : rec.yt,
      delay: s ? s.delay || 0 : 0,
      logos: { a: viewerLogo(s, 'a'), b: viewerLogo(s, 'b'), brand: viewerLogo(look, 'brand') },
      colours: look ? themeColours(look.theme, look.layout) : themeColours(),
      mid: rec ? rec.id : '',
      tour: tour ? { id: tour.id, name: tour.name } : null,
      match: match && match.ok ? match : null,
      wait: !t.src
        ? 'The match has not been chosen yet. This page fills in by itself when it is.'
        : match && !match.ok
          ? 'The score is not coming through right now. It will be back by itself.'
          : '',
    });
  } catch (err) {
    console.error('Score watch error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// Public search (/score/find): a match id, a tournament id, or with no id every match and tournament.
// Nothing private is returned: no stream keys, no login names beyond the organiser's display name.
router.get('/find', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const blocked = blockedCheck();
    if (req.query.id == null) {
      const recs = [];
      for (const m of await allMatches()) if (!(await blocked(m.owner))) recs.push(m);
      await refreshDue(recs);
      const tourList = [];
      for (const t of await allTours()) if (!(await blocked(t.owner))) tourList.push(t);
      const tourName = new Map(tourList.map((t) => [t.id, t.name]));
      const row = (m) => listRow(m, m.tid ? tourName.get(m.tid) : '');
      const seen = recs.filter((m) => m.last); // a match nobody has been able to read yet has nothing to show
      const of = (status) => seen.filter((m) => m.last.status === status);
      const newest = (a, b) => b.createdAt - a.createdAt;
      const startOf = (m) => {
        const t = Date.parse(m.startsAt);
        return Number.isFinite(t) ? t : Infinity;
      };
      const names = new Map();
      const tournaments = [];
      for (const t of tourList.sort(newest).slice(0, LIST_MAX)) {
        const ms = recs.filter((m) => m.tid === t.id);
        const st = ms.map((m) => (m.last ? m.last.status : 'upcoming'));
        // Live while any match is live; finished only when every match is; otherwise still to come.
        const status = st.includes('live') ? 'live' : st.length && st.every((x) => x === 'past') ? 'past' : 'upcoming';
        if (!names.has(t.owner)) names.set(t.owner, ((await getScoreAccountById(t.owner)) || {}).name || '');
        tournaments.push({ id: t.id, name: t.name, place: t.place, by: names.get(t.owner), matches: ms.length, status });
      }
      return res.json({
        ok: true,
        kind: 'all',
        live: of('live').sort(newest).slice(0, LIST_MAX).map(row),
        upcoming: of('upcoming').map(row).sort((a, b) => startOf(a) - startOf(b)).slice(0, LIST_MAX),
        past: of('past').sort(newest).slice(0, LIST_MAX).map(row),
        tournaments,
      });
    }

    const p = parseEventId(req.query.id);
    const none = () =>
      res.status(404).json({ ok: false, error: 'No match or tournament has that ID. Check the number and try again.' });
    if (!p) {
      return res.status(400).json({ ok: false, error: 'Type a match ID like M123456 or a tournament ID like T12345.' });
    }

    if (p.kind === 'match') {
      const rec = await getEventMatch(p.id);
      if (!rec) return none();
      if (await blocked(rec.owner)) {
        return res.status(403).json({ ok: false, error: 'This scorecard is switched off at the moment.' });
      }
      return res.json({ ok: true, kind: 'match', id: rec.id });
    }

    const t = await getTour(p.id);
    if (!t) return none();
    const owner = await getScoreAccountById(t.owner);
    if (accountBlockedReason(owner)) {
      return res.status(403).json({ ok: false, error: 'This tournament is switched off at the moment.' });
    }
    const recs = await inTour(t.id);
    await refreshDue(recs);
    const firstK = await firstScoreStreamKey(t.owner);
    const look = firstK ? await getScoreStream(firstK) : null;
    return res.json({
      ok: true,
      kind: 'tournament',
      id: t.id,
      name: t.name,
      place: t.place,
      by: owner ? owner.name : '',
      logo: viewerLogo(look, 'brand'),
      colours: look ? themeColours(look.theme, look.layout) : themeColours(),
      matches: recs.map((m) => listRow(m, t.name)),
    });
  } catch (err) {
    console.error('Score find error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

// A login's own matches and tournaments (/score/manage). A login only ever sees its own.
// GET lists them. POST { tournament: { name, place } } | { editTournament: { id, name, place } } |
// { removeTournament: id } | { addMatch: { link, tid } } | { move: { id, tid } } | { video: { id, yt } } | { removeMatch: id }
router.all('/events', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const w = await whoScore(req);
    if (!w.account) return notLoggedIn(res, req, w);
    const me = w.account.id;
    const admin = isAdminAccount(w.account);
    const bad = (error, code = 400) => res.status(code).json({ ok: false, error });
    const myMatch = async (id) => {
      const m = await getEventMatch(String(id || ''));
      return m && m.owner === me ? m : null;
    };
    const myTour = async (id) => {
      const t = await getTour(String(id || ''));
      return t && t.owner === me ? t : null;
    };
    let made = '';

    if (req.method === 'POST') {
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      if (b.tournament) {
        if (!eventText(b.tournament.name, 60)) return bad("Type the tournament's name.");
        const t = await createTour(me, b.tournament.name, b.tournament.place);
        if (!t) return bad(`That is the most tournaments allowed (${MAX_TOURS}). Delete one you no longer use.`);
        made = t.id;
      } else if (b.editTournament) {
        const t = await myTour(b.editTournament.id);
        if (!t) return bad('That tournament no longer exists.', 404);
        if (!eventText(b.editTournament.name, 60)) return bad("Type the tournament's name.");
        await updateTour(t, b.editTournament.name, b.editTournament.place);
      } else if (b.removeTournament != null) {
        if (!(await myTour(b.removeTournament))) return bad('That tournament no longer exists.', 404);
        await removeTour(String(b.removeTournament));
      } else if (b.addMatch) {
        const link = String(b.addMatch.link || '').trim().slice(0, 300);
        if (/^own:/i.test(link) && !admin) return bad('That match is not available on this login.', 403);
        if (b.addMatch.tid && !(await myTour(b.addMatch.tid))) return bad('That tournament no longer exists.', 404);
        const d = await getScoreMatch(link);
        if (!d.ok) return bad(d.error || 'That match could not be read.', d.code === 404 ? 404 : 400);
        const rec = await ensureEventMatch(me, d.id);
        if (!rec) return bad('That match could not be added.');
        await noteEventScore(rec, d);
        if (b.addMatch.tid) await setMatchTour(rec, String(b.addMatch.tid));
        made = rec.id;
      } else if (b.move) {
        const rec = await myMatch(b.move.id);
        if (!rec) return bad('That match no longer exists.', 404);
        if (b.move.tid && !(await myTour(b.move.tid))) return bad('That tournament no longer exists.', 404);
        await setMatchTour(rec, String(b.move.tid || ''));
      } else if (b.video) {
        const rec = await myMatch(b.video.id);
        if (!rec) return bad('That match no longer exists.', 404);
        const raw = eventText(b.video.yt, 300);
        const id = raw && youtubeId(raw);
        if (raw && !id) {
          return bad('That is not a YouTube video link. Open the video on YouTube, tap Share and paste that link.');
        }
        await syncEventMatch(rec, { yt: id || '' });
        // A stream showing this match right now follows, so its viewer link shows the same video.
        const k = await streamKeyShowing(me, rec.src);
        if (k) await setStreamVideo(k, id || '');
      } else if (b.removeMatch != null) {
        const rec = await myMatch(b.removeMatch);
        if (!rec) return bad('That match no longer exists.', 404);
        if (await streamKeyShowing(me, rec.src)) {
          return bad('That match is showing in one of your streams. Load another match in the stream first.');
        }
        await removeEventMatch(rec.id);
      }
    }

    const streams = await listScoreStreams(me);
    const view = (m) => {
      const l = m.last;
      const showing = streams.find((x) => x.m === m.src);
      const names = [0, 1].map((i) => m.teams[i].name || (l && l.teams[i] && l.teams[i].name) || '');
      return {
        id: m.id,
        tid: m.tid,
        own: /^own:/.test(m.src),
        yt: m.yt,
        stream: showing ? showing.name : '',
        name: names[0] && names[1] ? `${names[0]} v ${names[1]}` : 'Match ' + m.id,
        status: l ? l.status : '',
        line: l ? l.line || [l.teams[0].score, l.teams[1].score].filter(Boolean).join(' \u00b7 ') : '',
      };
    };
    const tours = await toursOf(me);
    const matches = await matchesOf(me);
    return res.json({
      ok: true,
      made,
      tournaments: tours.map((t) => ({ id: t.id, name: t.name, place: t.place })),
      matches: matches.map(view),
    });
  } catch (err) {
    console.error('Score events error:', err);
    return res.status(500).json({ ok: false, error: 'Something went wrong.' });
  }
});

export default router;
