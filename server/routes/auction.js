import { Router } from 'express';
import { addLeagueClient, removeLeagueClient, replayLeagueEvents } from '../services/auctionRealtime.js';
import {
  customerLogin,
  deletePlayer,
  deleteTeam,
  getAccessInfo,
  getAccessInfoById,
  getLeagueSnapshot,
  getLinks,
  getPrivatePlayers,
  loadPlayerOnBlock,
  markUnsold,
  reauctionPlayers,
  resetAuction,
  resolveLeagueId,
  savePlayer,
  saveSettings,
  saveTeam,
  sellPlayer,
  setBid,
  setScreenMode,
  setTimer,
  startAuction,
  undoResult,
  whoami,
} from '../services/auctionService.js';

const router = Router();

function handleError(res, err) {
  const status = err?.status || 500;
  if (status >= 500) console.error('Auction API error:', err);
  return res.status(status).json({ error: err?.message || 'Server error.' });
}

// Customer login
router.post('/login', async (req, res) => {
  try {
    const result = await customerLogin(req.body?.username, req.body?.password);
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

// Verify organizer or auctioneer link key
router.get('/leagues/:id/whoami', async (req, res) => {
  try {
    const role = await whoami(req.params.id, req.query.k);
    return res.json({ role });
  } catch (err) {
    return handleError(res, err);
  }
});

// Rental access status
router.get('/leagues/:id/access', async (req, res) => {
  try {
    const access = await getAccessInfo(req.params.id);
    return res.json(access);
  } catch (err) {
    return handleError(res, err);
  }
});

// Full league snapshot (league, teams, players, live, access)
router.get('/leagues/:id', async (req, res) => {
  try {
    const includeMedia = req.query.includeMedia !== '0';
    const snapshot = await getLeagueSnapshot(req.params.id, { includeMedia });
    if (snapshot.closed) {
      return res.status(403).json(snapshot);
    }
    return res.json(snapshot);
  } catch (err) {
    return handleError(res, err);
  }
});

// Live SSE stream for a league
router.get('/leagues/:id/events', async (req, res) => {
  const leagueRef = req.params.id;
  let leagueId = null;
  try {
    leagueId = await resolveLeagueId(leagueRef);
    if (!leagueId) {
      return res.status(404).json({ error: 'League not found.' });
    }
    const access = await getAccessInfoById(leagueId);
    if (!access.open) {
      return res.status(403).json({ closed: true, access });
    }
  } catch (err) {
    return handleError(res, err);
  }

  req.socket?.setNoDelay?.(true);
  req.setTimeout?.(0);
  res.setTimeout?.(0);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write('retry: 1500\n\n');

  const lastEventId = req.headers['last-event-id'] || req.query.lastEventId;
  const replay = replayLeagueEvents(leagueId, lastEventId, res);

  res.write(`event: ready\ndata: ${JSON.stringify({ ok: true, seq: replay.seq, replayed: replay.replayed })}\n\n`);
  addLeagueClient(leagueId, res);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    removeLeagueClient(leagueId, res);
  };

  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      cleanup();
      return;
    }
    try {
      res.write(`: ping\n\n`);
    } catch {
      cleanup();
    }
  }, 15000);

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('error', cleanup);
});

// Auctioneer links (admin key only)
router.get('/leagues/:id/links', async (req, res) => {
  try {
    const links = await getLinks(req.params.id, req.query.k);
    return res.json(links);
  } catch (err) {
    return handleError(res, err);
  }
});

// Organizer: settings
router.put('/leagues/:id/settings', async (req, res) => {
  try {
    const league = await saveSettings(
      req.params.id,
      req.body?.k,
      req.body?.name,
      req.body?.settings
    );
    return res.json(league);
  } catch (err) {
    return handleError(res, err);
  }
});

// Organizer: teams
router.post('/leagues/:id/teams', async (req, res) => {
  try {
    const team = await saveTeam(req.params.id, req.body?.k, req.body?.team);
    return res.json(team);
  } catch (err) {
    return handleError(res, err);
  }
});

router.delete('/leagues/:id/teams/:teamId', async (req, res) => {
  try {
    await deleteTeam(req.params.id, req.body?.k || req.query.k, req.params.teamId);
    return res.json({ ok: true });
  } catch (err) {
    return handleError(res, err);
  }
});

// Organizer: players & private info
router.get('/leagues/:id/private', async (req, res) => {
  try {
    const rows = await getPrivatePlayers(req.params.id, req.query.k);
    return res.json(rows);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/players', async (req, res) => {
  try {
    const player = await savePlayer(
      req.params.id,
      req.body?.k,
      req.body?.player,
      req.body?.phone,
      req.body?.cricheroes
    );
    return res.json(player);
  } catch (err) {
    return handleError(res, err);
  }
});

router.delete('/leagues/:id/players/:playerId', async (req, res) => {
  try {
    await deletePlayer(req.params.id, req.body?.k || req.query.k, req.params.playerId);
    return res.json({ ok: true });
  } catch (err) {
    return handleError(res, err);
  }
});

// Auctioneer actions
router.post('/leagues/:id/start', async (req, res) => {
  try {
    const access = await startAuction(req.params.id, req.body?.k);
    return res.json(access);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/load-player', async (req, res) => {
  try {
    const live = await loadPlayerOnBlock(req.params.id, req.body?.k, req.body?.playerId);
    return res.json(live);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/bid', async (req, res) => {
  try {
    const live = await setBid(
      req.params.id,
      req.body?.k,
      req.body?.bid,
      req.body?.log,
      Boolean(req.body?.restart),
      req.body?.expectedUpdatedAt || null
    );
    return res.json(live);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/timer', async (req, res) => {
  try {
    const live = await setTimer(
      req.params.id,
      req.body?.k,
      Boolean(req.body?.paused),
      req.body?.phase
    );
    return res.json(live);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/sell', async (req, res) => {
  try {
    const live = await sellPlayer(req.params.id, req.body?.k, req.body?.teamId);
    return res.json(live);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/unsold', async (req, res) => {
  try {
    const live = await markUnsold(req.params.id, req.body?.k);
    return res.json(live);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/undo-result', async (req, res) => {
  try {
    const live = await undoResult(req.params.id, req.body?.k);
    return res.json(live);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/reset', async (req, res) => {
  try {
    await resetAuction(req.params.id, req.body?.k);
    return res.json({ ok: true });
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/reauction', async (req, res) => {
  try {
    const count = await reauctionPlayers(
      req.params.id,
      req.body?.k,
      req.body?.players,
      Boolean(req.body?.allUnsold)
    );
    return res.json({ count });
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/screen', async (req, res) => {
  try {
    const live = await setScreenMode(req.params.id, req.body?.k, req.body?.screen);
    return res.json(live);
  } catch (err) {
    return handleError(res, err);
  }
});

export default router;
