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
  TERM_DAYS,
  updateScoreControl,
  whoScore,
} from '../services/scoreService.js';

const router = Router();

const cleanText = (v, max) =>
  String(v == null ? '' : v)
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim()
    .slice(0, max);

const waitingFirstBall = (d) =>
  d.status === 'upcoming' ||
  (d.status !== 'past' && !d.result && d.teams.every((t) => !parseFloat(t.overs) && !parseInt(t.score, 10)));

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
      return res.json({ ok: true, control: formatStreamView(s) });
    }

    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const result = await updateScoreControl(k, s, admin, b);
    if (result.error) return res.status(result.status || 400).json({ ok: false, error: result.error });
    return res.json({ ok: true, control: result.control });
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
    const k = String(req.query.k || 'main');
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

export default router;
