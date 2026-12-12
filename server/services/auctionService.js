import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { pool, query } from '../db.js';
import { broadcastLeagueEvent, closeLeagueClients } from './auctionRealtime.js';
import { encryptPassword, matchesEncryptedPassword, normalizePhone10 } from './cryptoVault.js';

export const DEFAULT_AUCTION_SETTINGS = {
  purse: 100000,
  minSquad: 11,
  maxSquad: 15,
  timer: 30,
  ranges: [
    { upto: 10000, step: 500 },
    { upto: 25000, step: 1000 },
    { upto: null, step: 2000 },
  ],
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJson(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return val;
}

function toIso(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isUuidLike(val) {
  return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

function slugifyLeagueName(name) {
  return (
    String(name || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 68) || 'league'
  );
}

async function generateUniqueLeagueSlug(conn, name) {
  const base = slugifyLeagueName(name);
  let candidate = base;
  for (let i = 2; i < 1000; i++) {
    const res = await txQuery(conn, 'SELECT id FROM auc_leagues WHERE slug = ? LIMIT 1', [candidate]);
    if (res.rowCount === 0) return candidate;
    candidate = `${base.slice(0, 64)}-${i}`;
  }
  return `${base.slice(0, 60)}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function resolveLeagueId(leagueRef, conn = null) {
  const ref = String(leagueRef || '').trim();
  if (!ref) return null;
  const sql = 'SELECT id FROM auc_leagues WHERE slug = ? OR id = ? LIMIT 1';
  const res = conn ? await txQuery(conn, sql, [ref, ref]) : await query(sql, [ref, ref]);
  return res.rows[0]?.id || null;
}

async function txQuery(conn, sql, params = []) {
  const [results] = await conn.query(sql, params);
  if (Array.isArray(results)) {
    return { rows: results, rowCount: results.length, insertId: 0 };
  }
  return {
    rows: [],
    rowCount: results?.affectedRows ?? 0,
    insertId: results?.insertId ?? 0,
  };
}

function formatLeague(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug || row.id,
    name: row.name,
    settings: parseJson(row.settings, {}),
    created_at: toIso(row.created_at),
  };
}

function formatTeam(row) {
  if (!row) return null;
  return {
    id: row.id,
    league_id: row.league_id,
    name: row.name,
    short: row.short,
    color: row.color,
    key: row.shortcut_key ?? null,
    logo: Object.prototype.hasOwnProperty.call(row, 'logo') ? row.logo ?? null : undefined,
    created_at: toIso(row.created_at),
  };
}

function formatPlayer(row) {
  if (!row) return null;
  return {
    id: row.id,
    league_id: row.league_id,
    no: Number(row.no),
    name: row.name,
    role: row.role,
    bat: row.bat ?? null,
    bowl: row.bowl ?? null,
    base: Number(row.base || 0),
    photo: Object.prototype.hasOwnProperty.call(row, 'photo') ? row.photo ?? null : undefined,
    stats: parseJson(row.stats, {}),
    history: parseJson(row.history, []),
    status: row.status,
    price: Number(row.price || 0),
    team_id: row.team_id ?? null,
    created_at: toIso(row.created_at),
  };
}

function formatLive(row) {
  if (!row) return null;
  return {
    league_id: row.league_id,
    player_id: row.player_id ?? null,
    bid: Number(row.bid || 0),
    log: parseJson(row.log, []),
    phase: row.phase,
    screen: row.screen || 'live',
    ends_at: toIso(row.ends_at),
    paused: Boolean(row.paused),
    remaining_ms: Number(row.remaining_ms || 0),
    result: parseJson(row.result, null),
    updated_at: toIso(row.updated_at),
  };
}

/**
 * Computes rental access window end timestamp in ms (or null if never / not started, or -Infinity if blocked).
 */
function computeAccessEndMs(acc) {
  if (!acc) return null; // owner's own league: no timer
  if (acc.blocked) return -Infinity;
  const extraMs = Number(acc.extra_minutes || 0) * 60000;
  if (acc.first_ended_at) {
    return new Date(acc.first_ended_at).getTime() + 5 * 3600000 + extraMs;
  }
  if (acc.started_at) {
    return new Date(acc.started_at).getTime() + 12 * 3600000 + extraMs;
  }
  return null;
}

function computeAccessInfo(acc, serverNowDate) {
  const nowMs = serverNowDate.getTime();
  const endMs = computeAccessEndMs(acc);
  const blocked = Boolean(acc?.blocked);
  const open = endMs === null ? true : endMs === -Infinity ? false : nowMs < endMs;
  return {
    customer: Boolean(acc),
    blocked,
    started_at: toIso(acc?.started_at),
    first_ended_at: toIso(acc?.first_ended_at),
    ends_at: blocked || endMs === null || endMs === -Infinity ? null : new Date(endMs).toISOString(),
    open,
    now: serverNowDate.toISOString(),
  };
}

async function getServerNow(conn = null) {
  const res = conn
    ? await txQuery(conn, 'SELECT NOW(3) AS now_ts')
    : await query('SELECT NOW(3) AS now_ts');
  const raw = res.rows[0]?.now_ts;
  return raw instanceof Date ? raw : new Date(raw || Date.now());
}

export async function getAccessInfoById(leagueId, conn = null) {
  if (!leagueId) {
    return { customer: false, blocked: false, started_at: null, first_ended_at: null, ends_at: null, open: true, now: new Date().toISOString() };
  }
  const [accRes, now] = await Promise.all([
    conn
      ? txQuery(conn, 'SELECT * FROM auc_accounts WHERE league_id = ?', [leagueId])
      : query('SELECT * FROM auc_accounts WHERE league_id = ?', [leagueId]),
    getServerNow(conn),
  ]);
  return computeAccessInfo(accRes.rows[0] || null, now);
}

export async function getAccessInfo(leagueRef, conn = null) {
  const leagueId = await resolveLeagueId(leagueRef, conn);
  return getAccessInfoById(leagueId, conn);
}

export async function isLeagueOpen(leagueRef, conn = null) {
  const access = await getAccessInfo(leagueRef, conn);
  return access.open;
}

export async function whoami(leagueRef, key) {
  const leagueId = await resolveLeagueId(leagueRef);
  if (!leagueId || !isUuidLike(key)) return null;
  const res = await query(
    `SELECT CASE WHEN admin_key = ? THEN 'admin' WHEN org_key = ? THEN 'org' ELSE NULL END AS role
     FROM auc_league_keys WHERE league_id = ?`,
    [key, key, leagueId]
  );
  return res.rows[0]?.role || null;
}

async function requireRole(leagueRef, key, need, conn = null) {
  const leagueId = await resolveLeagueId(leagueRef, conn);
  if (!leagueId || !isUuidLike(key)) {
    throw httpError(403, 'This link does not have permission for that. Use the correct organizer or auctioneer link.');
  }
  const sql = 'SELECT admin_key, org_key FROM auc_league_keys WHERE league_id = ?';
  const res = conn ? await txQuery(conn, sql, [leagueId]) : await query(sql, [leagueId]);
  const keys = res.rows[0];
  let role = null;
  if (keys) {
    if (keys.admin_key === key) role = 'admin';
    else if (keys.org_key === key) role = 'org';
  }
  if (!role || (need === 'admin' && role !== 'admin')) {
    throw httpError(403, 'This link does not have permission for that. Use the correct organizer or auctioneer link.');
  }
  const open = await isLeagueOpen(leagueId, conn);
  if (!open) {
    throw httpError(403, 'Access to this auction has ended. Contact SportsaalBid to extend it.');
  }
  return { role, leagueId };
}

function timerSeconds(leagueRow) {
  const s = parseJson(leagueRow?.settings, {});
  const t = Number(s?.timer ?? 30);
  if (!Number.isFinite(t)) return 30;
  return Math.max(5, Math.min(300, Math.round(t)));
}

export async function getLeagueSnapshot(leagueRef, { includeMedia = true } = {}) {
  const leagueId = await resolveLeagueId(leagueRef);
  if (!leagueId) {
    throw httpError(404, 'League not found. Check that you have the full link.');
  }
  const access = await getAccessInfoById(leagueId);
  if (!access.open) {
    return { closed: true, access };
  }

  const teamCols = includeMedia
    ? '*'
    : 'id, league_id, name, short, color, shortcut_key, created_at';
  const playerCols = includeMedia
    ? '*'
    : 'id, league_id, no, name, role, bat, bowl, base, stats, history, status, price, team_id, created_at';

  const [lRes, tRes, pRes, lvRes] = await Promise.all([
    query('SELECT * FROM auc_leagues WHERE id = ?', [leagueId]),
    query(`SELECT ${teamCols} FROM auc_teams WHERE league_id = ? ORDER BY created_at ASC`, [leagueId]),
    query(`SELECT ${playerCols} FROM auc_players WHERE league_id = ? ORDER BY no ASC`, [leagueId]),
    query('SELECT * FROM auc_live WHERE league_id = ?', [leagueId]),
  ]);

  if (lRes.rowCount === 0) {
    throw httpError(404, 'League not found. Check that you have the full link.');
  }

  return {
    closed: false,
    access,
    league: formatLeague(lRes.rows[0]),
    teams: tRes.rows.map(formatTeam),
    players: pRes.rows.map(formatPlayer),
    live: formatLive(lvRes.rows[0]),
  };
}

export async function getLinks(leagueRef, key) {
  const { leagueId } = await requireRole(leagueRef, key, 'admin');
  const res = await query('SELECT org_key, admin_key FROM auc_league_keys WHERE league_id = ?', [leagueId]);
  if (res.rowCount === 0) throw httpError(404, 'League not found.');
  return { org_key: res.rows[0].org_key, admin_key: res.rows[0].admin_key };
}

export async function saveSettings(leagueRef, key, name, settings) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'org', conn);

    const lRes = await txQuery(conn, 'SELECT * FROM auc_leagues WHERE id = ? FOR UPDATE', [leagueId]);
    if (lRes.rowCount === 0) throw httpError(404, 'League not found.');
    const cur = lRes.rows[0];
    const nextName = name && String(name).trim() ? String(name).trim().slice(0, 60) : cur.name;
    const nextSettings = settings && typeof settings === 'object' ? settings : parseJson(cur.settings, {});

    await txQuery(
      conn,
      'UPDATE auc_leagues SET name = ?, settings = ? WHERE id = ?',
      [nextName, JSON.stringify(nextSettings), leagueId]
    );

    if (Boolean(nextSettings?.ended)) {
      await txQuery(
        conn,
        `UPDATE auc_accounts
         SET first_ended_at = COALESCE(first_ended_at, NOW(3)),
             started_at = COALESCE(started_at, NOW(3))
         WHERE league_id = ?`,
        [leagueId]
      );
    }

    const updatedRes = await txQuery(conn, 'SELECT * FROM auc_leagues WHERE id = ?', [leagueId]);
    await conn.commit();

    const league = formatLeague(updatedRes.rows[0]);
    broadcastLeagueEvent(leagueId, 'league', { eventType: 'UPDATE', row: league });
    return league;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function saveTeam(leagueRef, key, teamInput) {
  const { leagueId } = await requireRole(leagueRef, key, 'org');
  const name = String(teamInput?.name || '').trim().slice(0, 40);
  const short = String(teamInput?.short || '').trim().toUpperCase().slice(0, 4);
  if (!name || !short) throw httpError(400, 'Team name and short code are required.');

  const rawKey = String(teamInput?.key || '').trim().toUpperCase();
  const shortcutKey = rawKey ? rawKey : null;
  if (shortcutKey && !/^[A-Z]$/.test(shortcutKey)) {
    throw httpError(400, 'Shortcut key must be a single letter A-Z.');
  }

  const color = String(teamInput?.color || '#c6f36b').trim().slice(0, 20) || '#c6f36b';
  const hasLogoProp = Object.prototype.hasOwnProperty.call(teamInput || {}, 'logo');
  const logoVal = teamInput?.logo ? String(teamInput.logo) : null;
  if (logoVal && logoVal.length > 400000) {
    throw httpError(400, 'That logo is too large — use a smaller image.');
  }

  const teamId = String(teamInput?.id || '').trim();
  if (shortcutKey) {
    const dupRes = await query(
      'SELECT id FROM auc_teams WHERE league_id = ? AND shortcut_key = ? AND id <> ?',
      [leagueId, shortcutKey, teamId || '']
    );
    if (dupRes.rowCount > 0) {
      throw httpError(409, `Shortcut key ${shortcutKey} is already used by another team.`);
    }
  }

  let savedId = teamId;
  if (teamId) {
    const existing = await query('SELECT * FROM auc_teams WHERE id = ? AND league_id = ?', [teamId, leagueId]);
    if (existing.rowCount === 0) throw httpError(404, 'Team not found.');
    const nextLogo = hasLogoProp ? logoVal : existing.rows[0].logo;
    await query(
      `UPDATE auc_teams SET name = ?, short = ?, color = ?, shortcut_key = ?, logo = ?
       WHERE id = ? AND league_id = ?`,
      [name, short, color, shortcutKey, nextLogo, teamId, leagueId]
    );
  } else {
    savedId = crypto.randomUUID();
    await query(
      `INSERT INTO auc_teams (id, league_id, name, short, color, shortcut_key, logo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [savedId, leagueId, name, short, color, shortcutKey, logoVal]
    );
  }

  const rowRes = await query('SELECT * FROM auc_teams WHERE id = ?', [savedId]);
  const team = formatTeam(rowRes.rows[0]);
  broadcastLeagueEvent(leagueId, 'teams', { eventType: teamId ? 'UPDATE' : 'INSERT', row: team });
  return team;
}

export async function deleteTeam(leagueRef, key, teamId) {
  const { leagueId } = await requireRole(leagueRef, key, 'org');
  const usedRes = await query('SELECT id FROM auc_players WHERE team_id = ? LIMIT 1', [teamId]);
  if (usedRes.rowCount > 0) {
    throw httpError(400, 'This team has already bought players, so it cannot be removed.');
  }
  await query('DELETE FROM auc_teams WHERE id = ? AND league_id = ?', [teamId, leagueId]);
  broadcastLeagueEvent(leagueId, 'teams', { eventType: 'DELETE', old: { id: teamId } });
}

export async function savePlayer(leagueRef, key, playerInput, phoneRaw, cricheroesRaw) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'org', conn);

    // Serialize player numbering & phone duplicate check within this league
    await txQuery(conn, 'SELECT id FROM auc_leagues WHERE id = ? FOR UPDATE', [leagueId]);

    const digits = String(phoneRaw || '').replace(/\D/g, '');
    const phone = digits || null;
    if (phone && phone.length !== 10) {
      throw httpError(400, 'CricHeroes mobile number must be 10 digits.');
    }

    const playerId = String(playerInput?.id || '').trim();
    if (phone) {
      const dupRes = await txQuery(
        conn,
        `SELECT pl.no, pl.name
         FROM auc_player_private pp
         JOIN auc_players pl ON pl.id = pp.player_id
         WHERE pp.league_id = ? AND pp.phone = ? AND pp.player_id <> ?`,
        [leagueId, phone, playerId || '']
      );
      if (dupRes.rowCount > 0) {
        const dup = dupRes.rows[0];
        throw httpError(409, `That number is already registered to #${dup.no} ${dup.name}.`);
      }
    }

    const name = String(playerInput?.name || '').trim().slice(0, 60);
    if (!name) throw httpError(400, 'Player name is required.');
    const role = String(playerInput?.role || 'Batsman').trim().slice(0, 40) || 'Batsman';
    const bat = playerInput?.bat ? String(playerInput.bat).slice(0, 40) : null;
    const bowl = playerInput?.bowl ? String(playerInput.bowl).slice(0, 40) : null;
    const base = Math.max(0, Math.round(Number(playerInput?.base) || 0));
    const photo = playerInput?.photo ? String(playerInput.photo) : null;
    const stats = playerInput?.stats && typeof playerInput.stats === 'object' ? playerInput.stats : {};
    const history = Array.isArray(playerInput?.history) ? playerInput.history : [];

    let savedId = playerId;
    if (playerId) {
      const existing = await txQuery(
        conn,
        'SELECT id FROM auc_players WHERE id = ? AND league_id = ?',
        [playerId, leagueId]
      );
      if (existing.rowCount === 0) throw httpError(404, 'Player not found.');
      await txQuery(
        conn,
        `UPDATE auc_players
         SET name = ?, role = ?, bat = ?, bowl = ?, base = ?, photo = ?, stats = ?, history = ?
         WHERE id = ? AND league_id = ?`,
        [name, role, bat, bowl, base, photo, JSON.stringify(stats), JSON.stringify(history), playerId, leagueId]
      );
    } else {
      const maxRes = await txQuery(
        conn,
        'SELECT COALESCE(MAX(no), 0) AS max_no FROM auc_players WHERE league_id = ?',
        [leagueId]
      );
      const nextNo = Number(maxRes.rows[0]?.max_no || 0) + 1;
      savedId = crypto.randomUUID();
      await txQuery(
        conn,
        `INSERT INTO auc_players (id, league_id, no, name, role, bat, bowl, base, photo, stats, history)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [savedId, leagueId, nextNo, name, role, bat, bowl, base, photo, JSON.stringify(stats), JSON.stringify(history)]
      );
    }

    const cricheroes = String(cricheroesRaw || '').trim() || null;
    await txQuery(
      conn,
      `INSERT INTO auc_player_private (player_id, league_id, phone, cricheroes)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE phone = VALUES(phone), cricheroes = VALUES(cricheroes)`,
      [savedId, leagueId, phone, cricheroes]
    );

    const rowRes = await txQuery(conn, 'SELECT * FROM auc_players WHERE id = ?', [savedId]);
    await conn.commit();

    const player = formatPlayer(rowRes.rows[0]);
    broadcastLeagueEvent(leagueId, 'players', { eventType: playerId ? 'UPDATE' : 'INSERT', row: player });
    return player;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function deletePlayer(leagueRef, key, playerId) {
  const { leagueId } = await requireRole(leagueRef, key, 'org');
  const locked = await query(
    `SELECT id FROM auc_players WHERE id = ? AND league_id = ? AND status IN ('sold', 'live')`,
    [playerId, leagueId]
  );
  if (locked.rowCount > 0) {
    throw httpError(400, 'Sold or on-the-block players cannot be removed.');
  }
  await query('DELETE FROM auc_players WHERE id = ? AND league_id = ?', [playerId, leagueId]);
  broadcastLeagueEvent(leagueId, 'players', { eventType: 'DELETE', old: { id: playerId } });
}

export async function getPrivatePlayers(leagueRef, key) {
  const { leagueId } = await requireRole(leagueRef, key, 'org');
  const res = await query(
    'SELECT player_id, phone, cricheroes FROM auc_player_private WHERE league_id = ?',
    [leagueId]
  );
  return res.rows;
}

export async function startAuction(leagueRef, key) {
  const { leagueId } = await requireRole(leagueRef, key, 'admin');
  await query(
    'UPDATE auc_accounts SET started_at = COALESCE(started_at, NOW(3)) WHERE league_id = ?',
    [leagueId]
  );
  broadcastLeagueEvent(leagueId, 'access', {});
  return getAccessInfoById(leagueId);
}

async function computeTeamMaxTx(conn, leagueId, teamId, excludePlayerId) {
  const lRes = await txQuery(conn, 'SELECT settings FROM auc_leagues WHERE id = ?', [leagueId]);
  const s = parseJson(lRes.rows[0]?.settings, {});
  const sqRes = await txQuery(
    conn,
    `SELECT COALESCE(SUM(price), 0) AS spent, COUNT(*) AS cnt
     FROM auc_players WHERE team_id = ? AND status = 'sold'`,
    [teamId]
  );
  const spent = Number(sqRes.rows[0]?.spent || 0);
  const cnt = Number(sqRes.rows[0]?.cnt || 0);
  const maxSquad = Number(s?.maxSquad ?? 15);
  const minSquad = Number(s?.minSquad ?? 11);
  if (cnt >= maxSquad) return -1;

  const need = Math.max(0, minSquad - cnt - 1);
  let reserve = Number(s?.reserve || 0);
  if (reserve <= 0) {
    const minRes = await txQuery(
      conn,
      `SELECT MIN(base) AS min_base
       FROM auc_players
       WHERE league_id = ? AND status IN ('available', 'unsold') AND id <> ?`,
      [leagueId, excludePlayerId || '']
    );
    reserve = Number(minRes.rows[0]?.min_base || 0);
  }
  const purse = Number(s?.purse || 0);
  return Math.max(0, purse - spent - need * reserve);
}

export async function loadPlayerOnBlock(leagueRef, key, playerId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    const accRes = await txQuery(
      conn,
      'SELECT started_at FROM auc_accounts WHERE league_id = ?',
      [leagueId]
    );
    if (accRes.rowCount > 0 && !accRes.rows[0].started_at) {
      throw httpError(400, 'Click "▶ Start auction" first.');
    }

    const lvRes = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ? FOR UPDATE', [leagueId]);
    const lv = lvRes.rows[0];
    if (!lv) throw httpError(404, 'League not found.');
    if (lv.phase === 'bidding' || lv.phase === 'hammer') {
      throw httpError(400, 'Finish the current player first (Sold or Unsold).');
    }

    const pRes = await txQuery(
      conn,
      'SELECT * FROM auc_players WHERE id = ? AND league_id = ? FOR UPDATE',
      [playerId, leagueId]
    );
    const p = pRes.rows[0];
    if (!p) throw httpError(404, 'Player not found.');
    if (p.status === 'sold') throw httpError(400, `#${p.no} ${p.name} is already sold.`);

    const lRes = await txQuery(conn, 'SELECT settings FROM auc_leagues WHERE id = ?', [leagueId]);
    const timerSec = timerSeconds(lRes.rows[0]);

    await txQuery(conn, `UPDATE auc_players SET status = 'live' WHERE id = ?`, [p.id]);
    await txQuery(
      conn,
      `UPDATE auc_live
       SET player_id = ?, bid = ?, log = ?, phase = 'bidding',
           ends_at = DATE_ADD(NOW(3), INTERVAL ? SECOND),
           paused = 0, remaining_ms = 0, result = NULL, updated_at = NOW(3)
       WHERE league_id = ?`,
      [p.id, p.base, JSON.stringify([]), timerSec, leagueId]
    );

    const [updatedLive, updatedPlayer] = await Promise.all([
      txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ?', [leagueId]),
      txQuery(conn, 'SELECT * FROM auc_players WHERE id = ?', [p.id]),
    ]);
    await conn.commit();

    const live = formatLive(updatedLive.rows[0]);
    const player = formatPlayer(updatedPlayer.rows[0]);
    broadcastLeagueEvent(leagueId, 'players', { eventType: 'UPDATE', row: player });
    broadcastLeagueEvent(leagueId, 'live', { eventType: 'UPDATE', row: live });
    return live;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function setBid(leagueRef, key, bid, log, restart, expectedUpdatedAt = null) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    const lvRes = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ? FOR UPDATE', [leagueId]);
    const lv = lvRes.rows[0];
    if (!lv || (lv.phase !== 'bidding' && lv.phase !== 'hammer') || !lv.player_id) {
      throw httpError(400, 'No player is being auctioned.');
    }

    if (expectedUpdatedAt && lv.updated_at && toIso(lv.updated_at) !== toIso(expectedUpdatedAt)) {
      throw httpError(409, 'Bid updated from another session. Syncing latest state.');
    }

    const pRes = await txQuery(conn, 'SELECT base FROM auc_players WHERE id = ?', [lv.player_id]);
    const base = Number(pRes.rows[0]?.base || 0);
    const nextBid = Math.max(base, Math.round(Number(bid) || 0));
    const nextLog = Array.isArray(log) ? log.slice(0, 200) : [];
    const bidAction = nextBid < Number(lv.bid || 0) ? 'lower' : 'bid';

    if (restart) {
      const lRes = await txQuery(conn, 'SELECT settings FROM auc_leagues WHERE id = ?', [leagueId]);
      const timerSec = timerSeconds(lRes.rows[0]);
      await txQuery(
        conn,
        `UPDATE auc_live
         SET bid = ?, log = ?, phase = 'bidding',
             ends_at = DATE_ADD(NOW(3), INTERVAL ? SECOND),
             paused = 0, remaining_ms = 0, updated_at = NOW(3)
         WHERE league_id = ?`,
        [nextBid, JSON.stringify(nextLog), timerSec, leagueId]
      );
    } else {
      await txQuery(
        conn,
        `UPDATE auc_live
         SET bid = ?, log = ?, phase = 'bidding', updated_at = NOW(3)
         WHERE league_id = ?`,
        [nextBid, JSON.stringify(nextLog), leagueId]
      );
    }

    await txQuery(
      conn,
      `INSERT INTO auc_bid_history (league_id, player_id, action, amount) VALUES (?, ?, ?, ?)`,
      [leagueId, lv.player_id, bidAction, nextBid]
    );

    const updated = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ?', [leagueId]);
    await conn.commit();

    const live = formatLive(updated.rows[0]);
    broadcastLeagueEvent(leagueId, 'live', { eventType: 'UPDATE', row: live });
    return live;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function setTimer(leagueRef, key, paused, phase) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    const lvRes = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ? FOR UPDATE', [leagueId]);
    const lv = lvRes.rows[0];
    if (!lv || (lv.phase !== 'bidding' && lv.phase !== 'hammer')) {
      throw httpError(400, 'No player is being auctioned.');
    }
    if (phase !== 'bidding' && phase !== 'hammer') {
      throw httpError(400, 'Bad phase.');
    }

    const wantPaused = Boolean(paused);
    const wasPaused = Boolean(lv.paused);

    if (wantPaused && !wasPaused) {
      const now = await getServerNow(conn);
      const endsAtMs = lv.ends_at ? new Date(lv.ends_at).getTime() : now.getTime();
      const leftMs = Math.max(0, Math.round(endsAtMs - now.getTime()));
      await txQuery(
        conn,
        `UPDATE auc_live SET paused = 1, remaining_ms = ?, phase = ?, updated_at = NOW(3) WHERE league_id = ?`,
        [leftMs, phase, leagueId]
      );
    } else if (!wantPaused && wasPaused) {
      const lRes = await txQuery(conn, 'SELECT settings FROM auc_leagues WHERE id = ?', [leagueId]);
      const timerSec = timerSeconds(lRes.rows[0]);
      const leftMs = Number(lv.remaining_ms) > 0 ? Number(lv.remaining_ms) : timerSec * 1000;
      await txQuery(
        conn,
        `UPDATE auc_live
         SET paused = 0, remaining_ms = 0,
             ends_at = DATE_ADD(NOW(3), INTERVAL ? MICROSECOND),
             phase = ?, updated_at = NOW(3)
         WHERE league_id = ?`,
        [leftMs * 1000, phase, leagueId]
      );
    } else {
      await txQuery(
        conn,
        'UPDATE auc_live SET phase = ?, updated_at = NOW(3) WHERE league_id = ?',
        [phase, leagueId]
      );
    }

    const updated = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ?', [leagueId]);
    await conn.commit();

    const live = formatLive(updated.rows[0]);
    broadcastLeagueEvent(leagueId, 'live', { eventType: 'UPDATE', row: live });
    return live;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function sellPlayer(leagueRef, key, teamId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    const lvRes = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ? FOR UPDATE', [leagueId]);
    const lv = lvRes.rows[0];
    if (!lv || (lv.phase !== 'bidding' && lv.phase !== 'hammer') || !lv.player_id) {
      throw httpError(400, 'No player is being auctioned.');
    }

    const tRes = await txQuery(
      conn,
      'SELECT * FROM auc_teams WHERE id = ? AND league_id = ?',
      [teamId, leagueId]
    );
    const t = tRes.rows[0];
    if (!t) throw httpError(404, 'Team not found.');

    const max = await computeTeamMaxTx(conn, leagueId, t.id, lv.player_id);
    if (max < 0) throw httpError(400, `${t.name}'s squad is full.`);
    if (Number(lv.bid) > max) throw httpError(400, `${t.name} can pay at most ₹${max}.`);

    const now = await getServerNow(conn);
    const resultObj = {
      player_id: lv.player_id,
      team_id: t.id,
      amount: Number(lv.bid),
      at: now.toISOString(),
    };

    await txQuery(
      conn,
      `UPDATE auc_players SET status = 'sold', price = ?, team_id = ? WHERE id = ?`,
      [lv.bid, t.id, lv.player_id]
    );
    await txQuery(
      conn,
      `UPDATE auc_live
       SET phase = 'sold', paused = 1, remaining_ms = 0, result = ?, updated_at = NOW(3)
       WHERE league_id = ?`,
      [JSON.stringify(resultObj), leagueId]
    );
    await txQuery(
      conn,
      `INSERT INTO auc_bid_history (league_id, player_id, action, amount, team_id) VALUES (?, ?, 'sold', ?, ?)`,
      [leagueId, lv.player_id, lv.bid, t.id]
    );

    const [updatedLive, updatedPlayer] = await Promise.all([
      txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ?', [leagueId]),
      txQuery(conn, 'SELECT * FROM auc_players WHERE id = ?', [lv.player_id]),
    ]);
    await conn.commit();

    const live = formatLive(updatedLive.rows[0]);
    const player = formatPlayer(updatedPlayer.rows[0]);
    broadcastLeagueEvent(leagueId, 'players', { eventType: 'UPDATE', row: player });
    broadcastLeagueEvent(leagueId, 'live', { eventType: 'UPDATE', row: live });
    return live;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function markUnsold(leagueRef, key) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    const lvRes = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ? FOR UPDATE', [leagueId]);
    const lv = lvRes.rows[0];
    if (!lv || (lv.phase !== 'bidding' && lv.phase !== 'hammer') || !lv.player_id) {
      throw httpError(400, 'No player is being auctioned.');
    }

    const now = await getServerNow(conn);
    const resultObj = {
      player_id: lv.player_id,
      team_id: null,
      amount: 0,
      at: now.toISOString(),
    };

    await txQuery(
      conn,
      `UPDATE auc_players SET status = 'unsold', price = 0, team_id = NULL WHERE id = ?`,
      [lv.player_id]
    );
    await txQuery(
      conn,
      `UPDATE auc_live
       SET phase = 'unsold', paused = 1, remaining_ms = 0, result = ?, updated_at = NOW(3)
       WHERE league_id = ?`,
      [JSON.stringify(resultObj), leagueId]
    );
    await txQuery(
      conn,
      `INSERT INTO auc_bid_history (league_id, player_id, action, amount) VALUES (?, ?, 'unsold', 0)`,
      [leagueId, lv.player_id]
    );

    const [updatedLive, updatedPlayer] = await Promise.all([
      txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ?', [leagueId]),
      txQuery(conn, 'SELECT * FROM auc_players WHERE id = ?', [lv.player_id]),
    ]);
    await conn.commit();

    const live = formatLive(updatedLive.rows[0]);
    const player = formatPlayer(updatedPlayer.rows[0]);
    broadcastLeagueEvent(leagueId, 'players', { eventType: 'UPDATE', row: player });
    broadcastLeagueEvent(leagueId, 'live', { eventType: 'UPDATE', row: live });
    return live;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function undoResult(leagueRef, key) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    const lvRes = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ? FOR UPDATE', [leagueId]);
    const lv = lvRes.rows[0];
    if (!lv || (lv.phase !== 'sold' && lv.phase !== 'unsold') || !lv.player_id) {
      throw httpError(400, 'Nothing to undo.');
    }

    const lRes = await txQuery(conn, 'SELECT settings FROM auc_leagues WHERE id = ?', [leagueId]);
    const timerSec = timerSeconds(lRes.rows[0]);

    await txQuery(
      conn,
      `UPDATE auc_players SET status = 'live', price = 0, team_id = NULL WHERE id = ?`,
      [lv.player_id]
    );
    await txQuery(
      conn,
      `UPDATE auc_live
       SET phase = 'bidding', paused = 1, remaining_ms = ?, result = NULL, updated_at = NOW(3)
       WHERE league_id = ?`,
      [timerSec * 1000, leagueId]
    );
    await txQuery(
      conn,
      `INSERT INTO auc_bid_history (league_id, player_id, action, amount) VALUES (?, ?, 'undo', ?)`,
      [leagueId, lv.player_id, lv.bid]
    );

    const [updatedLive, updatedPlayer] = await Promise.all([
      txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ?', [leagueId]),
      txQuery(conn, 'SELECT * FROM auc_players WHERE id = ?', [lv.player_id]),
    ]);
    await conn.commit();

    const live = formatLive(updatedLive.rows[0]);
    const player = formatPlayer(updatedPlayer.rows[0]);
    broadcastLeagueEvent(leagueId, 'players', { eventType: 'UPDATE', row: player });
    broadcastLeagueEvent(leagueId, 'live', { eventType: 'UPDATE', row: live });
    return live;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function resetAuction(leagueRef, key) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    await txQuery(
      conn,
      `UPDATE auc_players SET status = 'available', price = 0, team_id = NULL WHERE league_id = ?`,
      [leagueId]
    );
    await txQuery(
      conn,
      `UPDATE auc_live
       SET player_id = NULL, bid = 0, log = ?, phase = 'idle',
           ends_at = NULL, paused = 0, remaining_ms = 0, result = NULL, updated_at = NOW(3)
       WHERE league_id = ?`,
      [JSON.stringify([]), leagueId]
    );
    await txQuery(conn, 'DELETE FROM auc_bid_history WHERE league_id = ?', [leagueId]);
    await conn.commit();

    broadcastLeagueEvent(leagueId, 'all', {});
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function reauctionPlayers(leagueRef, key, playerIds, allUnsold) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { leagueId } = await requireRole(leagueRef, key, 'admin', conn);

    let affected = 0;
    if (allUnsold) {
      const upd = await txQuery(
        conn,
        `UPDATE auc_players SET status = 'available', price = 0, team_id = NULL
         WHERE league_id = ? AND status = 'unsold'`,
        [leagueId]
      );
      affected = upd.rowCount;
    } else if (Array.isArray(playerIds) && playerIds.length > 0) {
      const placeholders = playerIds.map(() => '?').join(', ');
      const upd = await txQuery(
        conn,
        `UPDATE auc_players SET status = 'available', price = 0, team_id = NULL
         WHERE league_id = ? AND id IN (${placeholders}) AND status IN ('sold', 'unsold')`,
        [leagueId, ...playerIds]
      );
      affected = upd.rowCount;
    }

    const lvRes = await txQuery(conn, 'SELECT * FROM auc_live WHERE league_id = ? FOR UPDATE', [leagueId]);
    const lv = lvRes.rows[0];
    if (lv && (lv.phase === 'sold' || lv.phase === 'unsold') && lv.player_id) {
      const pRes = await txQuery(
        conn,
        `SELECT status FROM auc_players WHERE id = ? AND status = 'available'`,
        [lv.player_id]
      );
      if (pRes.rowCount > 0) {
        await txQuery(
          conn,
          `UPDATE auc_live
           SET phase = 'idle', player_id = NULL, result = NULL, bid = 0, log = ?, updated_at = NOW(3)
           WHERE league_id = ?`,
          [JSON.stringify([]), leagueId]
        );
      }
    }

    await conn.commit();
    broadcastLeagueEvent(leagueId, 'all', {});
    return affected;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function setScreenMode(leagueRef, key, screen) {
  const { leagueId } = await requireRole(leagueRef, key, 'admin');
  if (!['live', 'balances', 'results'].includes(screen)) {
    throw httpError(400, 'Unknown screen.');
  }
  await query(
    'UPDATE auc_live SET screen = ?, updated_at = NOW(3) WHERE league_id = ?',
    [screen, leagueId]
  );
  const res = await query('SELECT * FROM auc_live WHERE league_id = ?', [leagueId]);
  const live = formatLive(res.rows[0]);
  broadcastLeagueEvent(leagueId, 'live', { eventType: 'UPDATE', row: live });
  return live;
}

export async function customerLogin(usernameRaw, passwordRaw) {
  const username = String(usernameRaw || '').trim().toLowerCase();
  const password = String(passwordRaw || '');

  const res = await query('SELECT * FROM auc_accounts WHERE username = ?', [username]);
  const acc = res.rows[0];
  if (!acc) {
    await sleep(1000);
    throw httpError(401, 'Wrong username or password.');
  }

  const now = await getServerNow();
  if (acc.locked_until && new Date(acc.locked_until).getTime() > now.getTime()) {
    throw httpError(429, 'Too many wrong tries. Try again in 15 minutes.');
  }

  const validEnc = matchesEncryptedPassword(password, acc.pass_enc);
  const valid = validEnc !== null ? validEnc : await bcrypt.compare(password, acc.pass_hash);
  if (!valid) {
    const nextFails = Number(acc.fails || 0) + 1;
    if (nextFails >= 8) {
      await query(
        `UPDATE auc_accounts SET fails = ?, locked_until = DATE_ADD(NOW(3), INTERVAL 15 MINUTE) WHERE league_id = ?`,
        [nextFails, acc.league_id]
      );
    } else {
      await query('UPDATE auc_accounts SET fails = ? WHERE league_id = ?', [nextFails, acc.league_id]);
    }
    await sleep(1000);
    return { error: 'Wrong username or password.' };
  }

  if (validEnc === null || !acc.pass_plain) {
    await query('UPDATE auc_accounts SET fails = 0, locked_until = NULL, pass_enc = ?, pass_plain = ? WHERE league_id = ?', [
      validEnc === null ? encryptPassword(password) : acc.pass_enc,
      password,
      acc.league_id,
    ]);
  } else {
    await query('UPDATE auc_accounts SET fails = 0, locked_until = NULL WHERE league_id = ?', [acc.league_id]);
  }

  if (acc.blocked) {
    throw httpError(403, 'This account is blocked. Contact SportsaalBid.');
  }
  if (!(await isLeagueOpen(acc.league_id))) {
    throw httpError(403, 'Access to this auction has ended. Contact SportsaalBid to extend it.');
  }

  const [kRes, lRes] = await Promise.all([
    query('SELECT admin_key, org_key FROM auc_league_keys WHERE league_id = ?', [acc.league_id]),
    query('SELECT id, slug, name, created_at FROM auc_leagues WHERE id = ?', [acc.league_id]),
  ]);

  const k = kRes.rows[0];
  const l = lRes.rows[0];
  return {
    id: l.id,
    slug: l.slug || l.id,
    name: l.name,
    admin_key: k.admin_key,
    org_key: k.org_key,
    created: toIso(l.created_at),
  };
}

// ==========================================================================
// Owner Panel
// ==========================================================================

function generateRandomPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(10);
  let out = '';
  for (let i = 0; i < 10; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export async function ownerLogin(password) {
  const res = await query('SELECT pass_hash, pass_enc, pass_plain FROM auc_owner WHERE id = 1');
  if (res.rowCount === 0) {
    throw httpError(400, 'Owner password is not set yet. Set AUCTION_OWNER_PASSWORD in .env or run npm run auction:owner-setup.');
  }
  const plainOwnerPass = String(password || '');
  const encMatch = matchesEncryptedPassword(plainOwnerPass, res.rows[0].pass_enc);
  const ok = encMatch !== null ? encMatch : await bcrypt.compare(plainOwnerPass, res.rows[0].pass_hash);
  if (!ok) {
    await sleep(2000);
    throw httpError(401, 'Wrong owner password.');
  }
  if (encMatch === null || !res.rows[0].pass_plain) {
    await query('UPDATE auc_owner SET pass_enc = ?, pass_plain = ? WHERE id = 1', [
      encMatch === null ? encryptPassword(plainOwnerPass) : res.rows[0].pass_enc,
      plainOwnerPass,
    ]);
  }
  await query('DELETE FROM auc_owner_sessions WHERE expires_at < NOW(3)');
  const token = crypto.randomUUID();
  await query(
    `INSERT INTO auc_owner_sessions (token, expires_at) VALUES (?, DATE_ADD(NOW(3), INTERVAL 30 DAY))`,
    [token]
  );
  return token;
}

export async function requireOwner(token) {
  if (!isUuidLike(token)) {
    throw httpError(401, 'OWNER_LOGIN: Please log in to the owner panel again.');
  }
  const res = await query(
    'SELECT token FROM auc_owner_sessions WHERE token = ? AND expires_at > NOW(3)',
    [token]
  );
  if (res.rowCount === 0) {
    throw httpError(401, 'OWNER_LOGIN: Please log in to the owner panel again.');
  }
}

export async function ownerLogout(token) {
  if (!isUuidLike(token)) return;
  await query('DELETE FROM auc_owner_sessions WHERE token = ?', [token]);
}

export async function ownerListLeagues(token) {
  await requireOwner(token);
  const now = await getServerNow();

  const res = await query(
    `SELECT l.id, l.slug, l.name, l.settings, l.created_at,
            k.admin_key, k.org_key,
            a.league_id AS acc_league_id, a.username, a.customer AS customer_name, a.phone,
            a.blocked, a.started_at, a.first_ended_at, a.extra_minutes,
            (SELECT COUNT(*) FROM auc_teams t WHERE t.league_id = l.id) AS teams,
            (SELECT COUNT(*) FROM auc_players p WHERE p.league_id = l.id) AS players,
            (SELECT COUNT(*) FROM auc_players p WHERE p.league_id = l.id AND p.status = 'sold') AS sold
     FROM auc_leagues l
     JOIN auc_league_keys k ON k.league_id = l.id
     LEFT JOIN auc_accounts a ON a.league_id = l.id
     ORDER BY l.created_at DESC`
  );

  return res.rows.map((r) => {
    const s = parseJson(r.settings, {});
    const acc = r.acc_league_id
      ? {
          blocked: Boolean(r.blocked),
          started_at: r.started_at,
          first_ended_at: r.first_ended_at,
          extra_minutes: Number(r.extra_minutes || 0),
        }
      : null;
    const access = computeAccessInfo(acc, now);

    return {
      id: r.id,
      slug: r.slug || r.id,
      name: r.name,
      created_at: toIso(r.created_at),
      ended: Boolean(s?.ended),
      admin_key: r.admin_key,
      org_key: r.org_key,
      customer: Boolean(r.acc_league_id),
      username: r.username ?? null,
      customer_name: r.customer_name ?? null,
      phone: r.phone ?? null,
      blocked: Boolean(r.blocked),
      started_at: access.started_at,
      first_ended_at: access.first_ended_at,
      extra_minutes: Number(r.extra_minutes || 0),
      ends_at: access.ends_at,
      open: access.open,
      teams: Number(r.teams || 0),
      players: Number(r.players || 0),
      sold: Number(r.sold || 0),
    };
  });
}

export async function ownerCreateLeague(token, { name, settings, customer, customerName, phone }) {
  await requireOwner(token);
  const cleanName = String(name || '').trim().slice(0, 60);
  if (!cleanName) throw httpError(400, 'League name is required.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const leagueId = crypto.randomUUID();
    const leagueSlug = await generateUniqueLeagueSlug(conn, cleanName);
    const adminKey = crypto.randomUUID();
    const orgKey = crypto.randomUUID();
    const finalSettings = settings && typeof settings === 'object' ? settings : DEFAULT_AUCTION_SETTINGS;

    await txQuery(
      conn,
      'INSERT INTO auc_leagues (id, slug, name, settings) VALUES (?, ?, ?, ?)',
      [leagueId, leagueSlug, cleanName, JSON.stringify(finalSettings)]
    );
    await txQuery(
      conn,
      'INSERT INTO auc_league_keys (league_id, admin_key, org_key) VALUES (?, ?, ?)',
      [leagueId, adminKey, orgKey]
    );
    await txQuery(
      conn,
      `INSERT INTO auc_live (league_id, log) VALUES (?, ?)`,
      [leagueId, JSON.stringify([])]
    );

    if (!customer) {
      await conn.commit();
      return { id: leagueId, slug: leagueSlug, admin_key: adminKey, org_key: orgKey };
    }

    const initialsPrefix = cleanName
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .toLowerCase()
      .replace(/[^a-z]/g, '')
      .slice(0, 5) || 'sb';

    let username = '';
    for (let attempt = 0; attempt < 30; attempt++) {
      const digits = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
      const candidate = `${initialsPrefix}${digits}`;
      const exists = await txQuery(conn, 'SELECT league_id FROM auc_accounts WHERE username = ?', [candidate]);
      if (exists.rowCount === 0) {
        username = candidate;
        break;
      }
    }
    if (!username) {
      username = `sb${crypto.randomBytes(3).toString('hex')}`;
    }

    const phoneCheck = normalizePhone10(phone);
    if (!phoneCheck.valid) {
      throw httpError(400, 'Phone number must be 10 digits.');
    }

    const plainPass = generateRandomPassword();
    const passHash = await bcrypt.hash(plainPass, 10);
    const passEnc = encryptPassword(plainPass);

    await txQuery(
      conn,
      `INSERT INTO auc_accounts (league_id, username, pass_hash, pass_enc, pass_plain, customer, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        leagueId,
        username,
        passHash,
        passEnc,
        plainPass,
        String(customerName || '').trim() || null,
        phoneCheck.digits || null,
      ]
    );

    await conn.commit();
    return {
      id: leagueId,
      slug: leagueSlug,
      admin_key: adminKey,
      org_key: orgKey,
      username,
      password: plainPass,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function ownerLeagueAction(token, { leagueId, action, value }) {
  await requireOwner(token);
  if (!isUuidLike(leagueId)) throw httpError(400, 'Invalid league ID.');

  if (action === 'delete') {
    await query('DELETE FROM auc_leagues WHERE id = ?', [leagueId]);
    closeLeagueClients(leagueId, 'deleted');
    return { ok: true };
  }

  const accRes = await query('SELECT username FROM auc_accounts WHERE league_id = ?', [leagueId]);
  if (accRes.rowCount === 0) {
    throw httpError(400, 'This is your own league — it has no customer account.');
  }

  if (action === 'extend') {
    const mins = Math.round(Number(value) || 0);
    await query(
      'UPDATE auc_accounts SET extra_minutes = GREATEST(0, extra_minutes + ?) WHERE league_id = ?',
      [mins, leagueId]
    );
    broadcastLeagueEvent(leagueId, 'access', {});
    return { ok: true };
  }

  if (action === 'block') {
    await query('UPDATE auc_accounts SET blocked = 1 WHERE league_id = ?', [leagueId]);
    closeLeagueClients(leagueId, 'blocked');
    return { ok: true };
  }

  if (action === 'unblock') {
    await query('UPDATE auc_accounts SET blocked = 0 WHERE league_id = ?', [leagueId]);
    return { ok: true };
  }

  if (action === 'reset_timer') {
    await query(
      'UPDATE auc_accounts SET started_at = NULL, first_ended_at = NULL, extra_minutes = 0 WHERE league_id = ?',
      [leagueId]
    );
    broadcastLeagueEvent(leagueId, 'access', {});
    return { ok: true };
  }

  if (action === 'reset_password') {
    const newPass = generateRandomPassword();
    const hash = await bcrypt.hash(newPass, 10);
    const enc = encryptPassword(newPass);
    await query(
      'UPDATE auc_accounts SET pass_hash = ?, pass_enc = ?, pass_plain = ?, fails = 0, locked_until = NULL WHERE league_id = ?',
      [hash, enc, newPass, leagueId]
    );
    return { password: newPass, username: accRes.rows[0].username };
  }

  throw httpError(400, 'Unknown action.');
}
