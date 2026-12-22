import crypto from 'crypto';
import { ADMIN_DEFAULTS, IS_PROD, SCORE_ADMIN_PASSWORD } from '../config.js';
import { query } from '../db.js';
import { cricheroesFetch } from './cricheroesFetch.js';
import { ensureEventMatch, findEventMatch, setMatchTour, syncEventMatch, youtubeId } from './scoreEvents.js';
import E from '../../src/pages/Score/utils/scoreEngine.js';
import {
  decryptPassword,
  encryptPassword,
  matchesEncryptedPassword,
  normalizePhone10,
} from './cryptoVault.js';

const scoreAdminClients = new Set();

export function addScoreAdminClient(res) {
  scoreAdminClients.add(res);
}

export function removeScoreAdminClient(res) {
  scoreAdminClients.delete(res);
}

export async function notifyScoreAdmins() {
  if (scoreAdminClients.size === 0) return;
  try {
    const customers = await listScoreCustomers();
    const frame = `event: customers\ndata: ${JSON.stringify({ customers })}\n\n`;
    for (const res of scoreAdminClients) {
      if (res.writableEnded || res.destroyed) {
        scoreAdminClients.delete(res);
        continue;
      }
      try {
        res.write(frame);
      } catch {
        scoreAdminClients.delete(res);
      }
    }
  } catch {
    // ignore broadcast error
  }
}

const DAY = 86400000;
export const TERM_DAYS = 365;
const COOKIE_NAME = 'ss_session';
const MAX_STREAMS = 20;
const KEEP_OWN_MATCHES = 30;

const PANELS = new Set([
  '', 'third', 'card', 'toss', 'partnership', 'lastwicket', 'projected',
  'chase', 'striker', 'nonstriker', 'bowler', 'bat1', 'bowl1', 'bat2', 'bowl2',
]);
const FX = new Set(['four', 'six', 'out']);
const SLOTS = new Set(['a', 'b', 'brand']);

const panelTimers = new Map();
const loginTries = new Map();

const HOSTS = new Set(['cricheroes.com', 'www.cricheroes.com', 'cricheroes.in', 'www.cricheroes.in']);
const SHORT_HOSTS = new Set(['chshare.link', 'www.chshare.link']);
const CACHE_MS = 2500;
const matchCache = new Map();
const playerProfiles = new Map();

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

const cleanText = (v, max) =>
  String(v == null ? '' : v)
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim()
    .slice(0, max);

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

function sameHex(a, b) {
  return typeof a === 'string' && typeof b === 'string' && a.length === b.length &&
    crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function pickChars(chars, n) {
  return Array.from(crypto.randomBytes(n), (b) => chars[b % chars.length]).join('');
}

const newPassword = () => pickChars('ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789', 10);

export function isAdminAccount(acc) {
  return Boolean(acc && (acc.id === 'admin' || acc.is_admin));
}

export function accountBlockedReason(acc) {
  if (!acc) return 'That login does not exist.';
  if (isAdminAccount(acc)) return '';
  if (acc.disabled) return 'This login has been switched off. Please contact Sportsaal.';
  if (acc.expires_at && Date.now() > Number(acc.expires_at)) {
    return 'Your 365 days of access have ended. Please contact Sportsaal to renew.';
  }
  return '';
}

function daysLeft(acc) {
  if (isAdminAccount(acc)) return null;
  if (acc.expires_at) return Math.max(0, Math.ceil((Number(acc.expires_at) - Date.now()) / DAY));
  return TERM_DAYS;
}

export function formatAccountView(acc) {
  return {
    id: acc.id,
    name: acc.name,
    username: acc.username,
    admin: isAdminAccount(acc),
    daysLeft: daysLeft(acc),
    expiresAt: acc.expires_at ? Number(acc.expires_at) : null,
  };
}

// Columns added after score_streams was first created (viewer page). CREATE TABLE IF NOT EXISTS does not add them.
async function migrateScoreStreams() {
  const add = [
    ['viewer_id', 'ADD COLUMN viewer_id VARCHAR(16) NULL UNIQUE'],
    ['yt', "ADD COLUMN yt VARCHAR(16) NOT NULL DEFAULT ''"],
    ['delay_secs', 'ADD COLUMN delay_secs INT NOT NULL DEFAULT 0'],
  ];
  for (const [col, sql] of add) {
    const has = await query(`SHOW COLUMNS FROM score_streams LIKE '${col}'`);
    if (has.rowCount === 0) await query(`ALTER TABLE score_streams ${sql}`);
  }
}

// The public id in a stream's viewer link (/score/watch?v=...). Not the OBS key, so sharing it never gives the overlay away.
const VIEWER_RE = /^w[a-f0-9]{11}$/;
async function newViewerId() {
  for (;;) {
    const v = 'w' + crypto.randomBytes(8).toString('hex').slice(0, 11);
    const hit = await query('SELECT k FROM score_streams WHERE viewer_id = ?', [v]);
    if (hit.rowCount === 0) return v;
  }
}

export async function ensureScoreSeed() {
  await migrateScoreStreams();
  const adminRes = await query('SELECT id FROM score_accounts WHERE id = ?', ['admin']);
  if (adminRes.rowCount === 0) {
    const initialPass =
      SCORE_ADMIN_PASSWORD.length >= 8
        ? SCORE_ADMIN_PASSWORD
        : ADMIN_DEFAULTS.password && ADMIN_DEFAULTS.password.length >= 8
          ? ADMIN_DEFAULTS.password
          : newPassword() + newPassword().slice(0, 4);
    const salt = crypto.randomBytes(16).toString('hex');
    const passHash = hashPassword(initialPass, salt);
    const passEnc = encryptPassword(initialPass);
    await query(
      `INSERT INTO score_accounts
        (id, username, name, contact, is_admin, pass_hash, pass_enc, pass_plain, salt, created_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      ['admin', 'sportsaal-admin', 'Sportsaal', '', passHash, passEnc, initialPass, salt, Date.now()]
    );
    if (!SCORE_ADMIN_PASSWORD && !ADMIN_DEFAULTS.password) {
      console.log(`Seeded Sportsaal Score admin (username: sportsaal-admin, password: ${initialPass})`);
    } else {
      console.log('Seeded Sportsaal Score admin (username: sportsaal-admin).');
    }
  }

  const mainRes = await query('SELECT k FROM score_streams WHERE k = ?', ['main']);
  if (mainRes.rowCount === 0) {
    const defaultTeams = [{ name: '', short: '' }, { name: '', short: '' }];
    const defaultUnder = {
      url: 'https://app.overlays.uno/output/1fAsfzaHAcFsM2oMVe4lRv',
      on: true,
      band: 56,
      top: 8,
      bottom: 8,
    };
    const defaultFx = { type: '', seq: 0 };
    await query(
      `INSERT INTO score_streams
        (k, owner_id, name, is_first, match_ref, theme, layout, secs, auto_fx, title, teams_json, under_json, panel, panel_seq, fx_json, rev, soon, updated_at)
       VALUES (?, ?, ?, 1, '', 'sportsaal', 'classic', 3, 1, '', ?, ?, '', 0, ?, 0, 0, ?)`,
      [
        'main',
        'admin',
        'Stream 1',
        JSON.stringify(defaultTeams),
        JSON.stringify(defaultUnder),
        JSON.stringify(defaultFx),
        Date.now(),
      ]
    );
  }

  // Streams made before the viewer page existed get their viewer id now.
  const noViewer = await query('SELECT k FROM score_streams WHERE viewer_id IS NULL');
  for (const r of noViewer.rows) {
    await query('UPDATE score_streams SET viewer_id = ? WHERE k = ?', [await newViewerId(), r.k]);
  }
}

export async function getScoreAccountById(id) {
  const res = await query('SELECT * FROM score_accounts WHERE id = ?', [id]);
  return res.rows[0] || null;
}

export async function getScoreAccountByUsername(username) {
  const u = String(username || '').trim().toLowerCase();
  const res = await query('SELECT * FROM score_accounts WHERE username = ?', [u]);
  return res.rows[0] || null;
}

export function setScoreSessionCookie(res, req, token) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || '');
  const isHttps = /https/i.test(proto) || Boolean(req?.socket?.encrypted) || IS_PROD;
  const maxAge = token ? 400 * 86400 : 0;
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps ? '; Secure' : ''}`
  );
}

function readScoreCookie(req) {
  if (req?.cookies?.[COOKIE_NAME] && /^[a-f0-9]{64}$/.test(req.cookies[COOKIE_NAME])) {
    return req.cookies[COOKIE_NAME];
  }
  const m = String(req?.headers?.cookie || '').match(
    new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([a-f0-9]{64})`)
  );
  return m ? m[1] : '';
}

export async function whoScore(req) {
  const token = readScoreCookie(req);
  if (!token) return { error: 'Please log in.', code: 'login' };
  const h = sha256(token);
  const res = await query('SELECT * FROM score_accounts WHERE session_hash = ? LIMIT 1', [h]);
  const acc = res.rows[0] || null;
  if (!acc) {
    return {
      error: 'You were logged out because this login was used on another PC, or the password was changed.',
      code: 'elsewhere',
    };
  }
  const why = accountBlockedReason(acc);
  return why ? { error: why, code: 'blocked' } : { account: acc };
}

export async function loginScore(username, password, scope = null) {
  const key = String(username || '').trim().toLowerCase().slice(0, 60);
  const t = loginTries.get(key) || { n: 0, until: 0 };
  if (Date.now() < t.until) {
    return { ok: false, error: 'Too many wrong tries. Wait 5 minutes and try again.' };
  }
  const acc = await getScoreAccountByUsername(key);
  const encMatch = acc ? matchesEncryptedPassword(password, acc.pass_enc) : null;
  const passOk = acc
    ? encMatch !== null
      ? encMatch
      : sameHex(hashPassword(password, acc.salt), acc.pass_hash)
    : false;
  if (!acc || !passOk) {
    t.n++;
    if (t.n >= 6) {
      t.n = 0;
      t.until = Date.now() + 5 * 60000;
    }
    loginTries.set(key, t);
    if (loginTries.size > 5000) loginTries.clear();
    return { ok: false, error: 'Wrong username or password.' };
  }
  loginTries.delete(key);

  if (scope === 'admin' && !isAdminAccount(acc)) {
    return { ok: false, error: 'Customer accounts must sign in on the Customer Login page.' };
  }
  if (scope === 'customer' && isAdminAccount(acc)) {
    return { ok: false, error: 'Admin accounts must sign in on the Admin Login page.' };
  }

  const why = accountBlockedReason(acc);
  if (why) return { ok: false, error: why };

  const now = Date.now();
  const firstLoginAt = !isAdminAccount(acc) && !acc.first_login_at ? now : Number(acc.first_login_at || 0);
  const expiresAt =
    !isAdminAccount(acc) && !acc.first_login_at
      ? now + TERM_DAYS * DAY
      : Number(acc.expires_at || 0);

  const token = crypto.randomBytes(32).toString('hex');
  const sessionHash = sha256(token);
  const nextEnc = encMatch === null ? encryptPassword(password) : acc.pass_enc;

  await query(
    `UPDATE score_accounts
     SET session_hash = ?, session_at = ?, last_login_at = ?, first_login_at = ?, expires_at = ?, pass_enc = ?, pass_plain = ?
     WHERE id = ?`,
    [sessionHash, now, now, firstLoginAt, expiresAt, nextEnc, password, acc.id]
  );

  const updated = await getScoreAccountById(acc.id);
  notifyScoreAdmins();
  return { ok: true, token, account: updated };
}

export async function logoutScore(req) {
  const w = await whoScore(req);
  if (w.account) {
    await query('UPDATE score_accounts SET session_hash = NULL, session_at = NULL WHERE id = ?', [w.account.id]);
    notifyScoreAdmins();
  }
}

export async function createScoreCustomer(name, contact) {
  const phoneCheck = normalizePhone10(contact);
  if (!phoneCheck.valid) {
    const err = new Error('Phone number must be 10 digits.');
    err.status = 400;
    throw err;
  }

  const slug = String(name).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'user';
  let username = '';
  for (let i = 0; i < 40; i++) {
    const candidate = `${slug}${pickChars('23456789', 4)}`;
    const exists = await getScoreAccountByUsername(candidate);
    if (!exists) {
      username = candidate;
      break;
    }
  }
  if (!username) username = `${slug}${crypto.randomBytes(3).toString('hex')}`;

  const id = 'c' + crypto.randomBytes(5).toString('hex');
  const password = newPassword();
  const salt = crypto.randomBytes(16).toString('hex');
  const passHash = hashPassword(password, salt);
  const passEnc = encryptPassword(password);
  const now = Date.now();

  await query(
    `INSERT INTO score_accounts
      (id, username, name, contact, is_admin, pass_hash, pass_enc, pass_plain, salt, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [id, username, name, phoneCheck.digits, passHash, passEnc, password, salt, now]
  );

  await createScoreStream('Stream 1', null, id);
  const account = await getScoreAccountById(id);
  notifyScoreAdmins();
  return { account, password };
}

export async function resetScorePassword(id) {
  const acc = await getScoreAccountById(id);
  if (!acc) return null;
  const password = isAdminAccount(acc) ? newPassword() + newPassword().slice(0, 4) : newPassword();
  const salt = crypto.randomBytes(16).toString('hex');
  const passHash = hashPassword(password, salt);
  const passEnc = encryptPassword(password);
  if (isAdminAccount(acc)) {
    await query('UPDATE score_accounts SET pass_hash = ?, pass_enc = ?, pass_plain = ?, salt = ? WHERE id = ?', [
      passHash,
      passEnc,
      password,
      salt,
      acc.id,
    ]);
  } else {
    await query(
      'UPDATE score_accounts SET pass_hash = ?, pass_enc = ?, pass_plain = ?, salt = ?, session_hash = NULL, session_at = NULL WHERE id = ?',
      [passHash, passEnc, password, salt, acc.id]
    );
  }
  notifyScoreAdmins();
  return { account: acc, password };
}

export async function chooseScoreAdminPassword(current, next) {
  const admin = await getScoreAccountById('admin');
  const encMatch = admin ? matchesEncryptedPassword(current, admin.pass_enc) : null;
  const curOk = admin
    ? encMatch !== null
      ? encMatch
      : sameHex(hashPassword(current, admin.salt), admin.pass_hash)
    : false;
  if (!curOk) {
    return 'The current password is wrong.';
  }
  if (String(next).length < 8) return 'Use at least 8 characters.';
  const salt = crypto.randomBytes(16).toString('hex');
  const passHash = hashPassword(String(next), salt);
  const passEnc = encryptPassword(String(next));
  await query('UPDATE score_accounts SET pass_hash = ?, pass_enc = ?, pass_plain = ?, salt = ? WHERE id = ?', [
    passHash,
    passEnc,
    String(next),
    salt,
    'admin',
  ]);
  return '';
}

export async function setScoreCustomerDisabled(id, off) {
  const acc = await getScoreAccountById(id);
  if (!acc || isAdminAccount(acc)) return false;
  if (off) {
    await query(
      'UPDATE score_accounts SET disabled = 1, session_hash = NULL, session_at = NULL WHERE id = ?',
      [id]
    );
  } else {
    await query('UPDATE score_accounts SET disabled = 0 WHERE id = ?', [id]);
  }
  notifyScoreAdmins();
  return true;
}

export async function renewScoreCustomer(id) {
  const acc = await getScoreAccountById(id);
  if (!acc || isAdminAccount(acc)) return false;
  if (acc.first_login_at) {
    const nextExp = Math.max(Number(acc.expires_at || 0), Date.now()) + TERM_DAYS * DAY;
    await query('UPDATE score_accounts SET expires_at = ? WHERE id = ?', [nextExp, id]);
    notifyScoreAdmins();
  }
  return true;
}

export async function removeScoreCustomer(id) {
  const acc = await getScoreAccountById(id);
  if (!acc || isAdminAccount(acc)) return false;
  await query('DELETE FROM score_accounts WHERE id = ?', [id]);
  notifyScoreAdmins();
  return true;
}

export async function listScoreCustomers() {
  const res = await query(
    `SELECT a.*, (SELECT COUNT(*) FROM score_streams s WHERE s.owner_id = a.id) AS stream_count
     FROM score_accounts a
     WHERE a.is_admin = 0
     ORDER BY a.created_at DESC`
  );
  return res.rows.map((c) => ({
    id: c.id,
    name: c.name,
    contact: c.contact || '',
    username: c.username,
    password: decryptPassword(c.pass_enc) || null,
    createdAt: Number(c.created_at),
    firstLoginAt: Number(c.first_login_at || 0),
    expiresAt: Number(c.expires_at || 0),
    daysLeft: daysLeft(c),
    disabled: Boolean(c.disabled),
    online: Boolean(c.session_hash),
    lastLoginAt: Number(c.last_login_at || 0),
    ended: Boolean(c.expires_at && Date.now() > Number(c.expires_at)),
    streams: Number(c.stream_count || 0),
  }));
}

// ============================================================================
// Streams & Control
// ============================================================================

function formatStreamRow(row) {
  if (!row) return null;
  const teams = parseJson(row.teams_json, [{ name: '', short: '' }, { name: '', short: '' }]);
  const under = parseJson(row.under_json, {
    url: 'https://app.overlays.uno/output/1fAsfzaHAcFsM2oMVe4lRv',
    on: false,
    band: 56,
    top: 8,
    bottom: 8,
  });
  const fx = parseJson(row.fx_json, { type: '', seq: 0 });
  return {
    k: row.k,
    owner: row.owner_id,
    name: row.name,
    first: Boolean(row.is_first),
    m: row.match_ref || '',
    theme: row.theme || 'sportsaal',
    layout: row.layout || 'classic',
    secs: Number(row.secs || 3),
    auto: Boolean(row.auto_fx),
    title: row.title || '',
    teams,
    logos: {
      a: row.logo_a || '',
      b: row.logo_b || '',
      brand: row.logo_brand || '',
    },
    under,
    panel: row.panel || '',
    panelSeq: Number(row.panel_seq || 0),
    fx,
    rev: Number(row.rev || 0),
    soon: Boolean(row.soon),
    v: row.viewer_id || '',
    yt: row.yt || '',
    delay: Number(row.delay_secs || 0),
  };
}

export function formatStreamView(s) {
  if (!s) return null;
  const logos = {};
  for (const slot of ['a', 'b', 'brand']) {
    logos[slot] = s.logos?.[slot] ? `/api/score/logo?k=${encodeURIComponent(s.k)}&slot=${slot}&v=${s.rev}` : '';
  }
  return { ...s, logos };
}

export async function getScoreStream(k) {
  const res = await query('SELECT * FROM score_streams WHERE k = ?', [String(k || '')]);
  return formatStreamRow(res.rows[0]);
}

// The stream key behind a viewer id, or null.
export async function streamKeyByViewer(v) {
  if (!VIEWER_RE.test(String(v || ''))) return null;
  const res = await query('SELECT k FROM score_streams WHERE viewer_id = ?', [String(v)]);
  return res.rows[0]?.k || null;
}

// The stream of this login that is showing this match right now, or null.
export async function streamKeyShowing(ownerId, src) {
  if (!src) return null;
  const res = await query('SELECT k FROM score_streams WHERE owner_id = ? AND match_ref = ? ORDER BY is_first DESC, k ASC LIMIT 1', [
    ownerId,
    src,
  ]);
  return res.rows[0]?.k || null;
}

export async function listScoreStreams(ownerId) {
  const res = await query(
    'SELECT k, name, match_ref, is_first FROM score_streams WHERE owner_id = ? ORDER BY is_first DESC, k ASC',
    [ownerId]
  );
  return res.rows.map((r) => ({ k: r.k, name: r.name, m: r.match_ref || '', first: Boolean(r.is_first) }));
}

export async function firstScoreStreamKey(ownerId) {
  const res = await query(
    'SELECT k FROM score_streams WHERE owner_id = ? ORDER BY is_first DESC, k ASC LIMIT 1',
    [ownerId]
  );
  return res.rows[0]?.k || null;
}

export async function createScoreStream(name, fromK, ownerId = 'admin') {
  const existing = await listScoreStreams(ownerId);
  if (existing.length >= MAX_STREAMS) return null;

  let k = '';
  for (let i = 0; i < 30; i++) {
    const candidate = 's' + crypto.randomBytes(8).toString('hex').slice(0, 11);
    const hit = await getScoreStream(candidate);
    if (!hit) {
      k = candidate;
      break;
    }
  }
  if (!k) k = 's' + crypto.randomBytes(6).toString('hex');

  const fromStream = fromK ? await getScoreStream(fromK) : null;
  const ownSrc = fromStream && fromStream.owner === ownerId ? fromStream : null;

  const isFirst = existing.length === 0 ? 1 : 0;
  const theme = ownSrc?.theme || 'sportsaal';
  const layout = ownSrc?.layout || 'classic';
  const secs = ownSrc?.secs || 3;
  const autoFx = ownSrc ? (ownSrc.auto ? 1 : 0) : 1;
  const under = ownSrc?.under || { url: '', on: false, band: 56, top: 8, bottom: 8 };
  const logoBrand = ownSrc?.logos?.brand || null;
  const teams = [{ name: '', short: '' }, { name: '', short: '' }];
  const fx = { type: '', seq: 0 };

  await query(
    `INSERT INTO score_streams
      (k, owner_id, name, is_first, match_ref, theme, layout, secs, auto_fx, title, teams_json, logo_brand, under_json, panel, panel_seq, fx_json, rev, soon, viewer_id, updated_at)
     VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, '', ?, ?, ?, '', 0, ?, 0, 0, ?, ?)`,
    [
      k,
      ownerId,
      cleanText(name, 30) || `Stream ${existing.length + 1}`,
      isFirst,
      theme,
      layout,
      secs,
      autoFx,
      JSON.stringify(teams),
      logoBrand,
      JSON.stringify(under),
      JSON.stringify(fx),
      await newViewerId(),
      Date.now(),
    ]
  );
  return k;
}

export async function renameScoreStream(k, ownerId, name) {
  const clean = cleanText(name, 30);
  if (!clean) return false;
  const res = await query(
    'UPDATE score_streams SET name = ?, rev = rev + 1, updated_at = ? WHERE k = ? AND owner_id = ?',
    [clean, Date.now(), k, ownerId]
  );
  return res.rowCount > 0;
}

export async function removeScoreStream(k, ownerId) {
  const s = await getScoreStream(k);
  if (!s || s.owner !== ownerId || s.first) return false;
  clearTimeout(panelTimers.get(k));
  panelTimers.delete(k);
  await query('DELETE FROM score_streams WHERE k = ? AND owner_id = ?', [k, ownerId]);
  return true;
}

export async function updateScoreControl(k, s, isAdmin, b) {
  if (typeof b.m === 'string' && /^own:/i.test(b.m) && !isAdmin) {
    return { error: 'That match is not available on this login.', status: 403 };
  }
  if (typeof b.m === 'string' && /^(\d{4,12}|own:[a-z0-9]{4,24})$/i.test(b.m) && b.m !== s.m) {
    // The match that was showing keeps the video it was shown with; the new one brings its own video if it has one.
    const was = s.m ? await findEventMatch(s.owner, s.m) : null;
    if (was && !was.yt && s.yt) await syncEventMatch(was, { yt: s.yt });
    s.m = b.m;
    s.title = '';
    s.teams = [{ name: '', short: '' }, { name: '', short: '' }];
    s.logos.a = '';
    s.logos.b = '';
    s.panel = '';
    // A newly loaded match shows "Starting soon" by itself until the first ball (the /live route switches it off then).
    s.soon = true;
    const now = await ensureEventMatch(s.owner, s.m);
    if (now) {
      s.title = now.title;
      s.teams = now.teams.map((t) => ({ ...t }));
      if (now.yt) s.yt = now.yt;
    }
  }
  const rec = s.m ? await ensureEventMatch(s.owner, s.m) : null;
  if (typeof b.tid === 'string' && rec) await setMatchTour(rec, b.tid);
  if (typeof b.yt === 'string') {
    // The viewer page's YouTube live: a watch, live, share or embed link of ONE video (a channel link cannot be embedded).
    const raw = cleanText(b.yt, 300);
    const id = raw && youtubeId(raw);
    if (raw && !id) {
      return {
        error: 'That is not a YouTube video link. Open the live video on YouTube, tap Share and paste that link.',
        status: 400,
      };
    }
    s.yt = id || '';
    if (rec) await syncEventMatch(rec, { yt: s.yt });
  }
  if (b.delay != null && Number.isFinite(+b.delay)) s.delay = Math.min(90, Math.max(0, Math.round(+b.delay)));
  if (typeof b.layout === 'string' && /^(classic|y2008|y2010|y2013|y2015|y2017|y2019|y2022|y2024|y2025)$/.test(b.layout)) {
    s.layout = b.layout;
  }
  if (typeof b.theme === 'string' && /^[a-z0-9]{2,16}$/.test(b.theme)) {
    s.theme = b.theme;
  }
  if (b.secs != null && Number.isFinite(+b.secs)) {
    s.secs = Math.min(30, Math.max(2, Math.round(+b.secs)));
  }
  if (typeof b.auto === 'boolean') s.auto = b.auto;
  if (typeof b.soon === 'boolean') s.soon = b.soon;
  if (b.under && typeof b.under === 'object') {
    const url = cleanText(b.under.url, 300);
    if (url && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(url)) {
      return { error: 'The extra overlay link must start with https://', status: 400 };
    }
    const px = (v, d) => (Number.isFinite(+v) ? Math.min(40, Math.max(0, Math.round(+v))) : d);
    s.under = {
      url,
      on: !!b.under.on,
      band: s.under.band || 56,
      top: px(b.under.top, s.under.top),
      bottom: px(b.under.bottom, s.under.bottom),
    };
  }
  if (typeof b.title === 'string') s.title = cleanText(b.title, 60);
  if (Array.isArray(b.teams)) {
    s.teams = [0, 1].map((i) => ({
      name: cleanText(b.teams[i] && b.teams[i].name, 40),
      short: cleanText(b.teams[i] && b.teams[i].short, 5).toUpperCase(),
    }));
  }
  if (b.logo && SLOTS.has(b.logo.slot)) {
    const data = String(b.logo.data || '');
    if (data && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)) {
      return { error: 'That file is not a PNG, JPG or WebP picture.', status: 400 };
    }
    if (data.length > 700000) {
      return { error: 'That picture is too big.', status: 400 };
    }
    s.logos[b.logo.slot] = data;
  }
  if (typeof b.panel === 'string' && PANELS.has(b.panel)) {
    s.panel = b.panel;
    s.panelSeq = (s.panelSeq || 0) + 1;
    clearTimeout(panelTimers.get(k));
    if (s.panel) {
      panelTimers.set(
        k,
        setTimeout(async () => {
          try {
            await query(
              "UPDATE score_streams SET panel = '', rev = rev + 1, updated_at = ? WHERE k = ?",
              [Date.now(), k]
            );
          } catch {
            // ignore timer cleanup errors
          }
        }, s.secs * 1000 + 2500)
      );
    }
  }
  if (typeof b.fx === 'string' && FX.has(b.fx)) {
    s.fx = { type: b.fx, seq: (s.fx.seq || 0) + 1 };
  }
  if (rec && (typeof b.title === 'string' || Array.isArray(b.teams))) {
    await syncEventMatch(rec, { title: s.title, teams: s.teams });
  }

  s.rev += 1;
  await query(
    `UPDATE score_streams
     SET match_ref = ?, theme = ?, layout = ?, secs = ?, auto_fx = ?, title = ?,
         teams_json = ?, logo_a = ?, logo_b = ?, logo_brand = ?, under_json = ?,
         panel = ?, panel_seq = ?, fx_json = ?, rev = ?, soon = ?, yt = ?, delay_secs = ?, updated_at = ?
     WHERE k = ?`,
    [
      s.m,
      s.theme,
      s.layout,
      s.secs,
      s.auto ? 1 : 0,
      s.title,
      JSON.stringify(s.teams),
      s.logos.a || null,
      s.logos.b || null,
      s.logos.brand || null,
      JSON.stringify(s.under),
      s.panel,
      s.panelSeq,
      JSON.stringify(s.fx),
      s.rev,
      s.soon ? 1 : 0,
      s.yt || '',
      s.delay || 0,
      Date.now(),
      k,
    ]
  );

  return { control: formatStreamView(s) };
}

// A stream showing a match follows when that match's video is changed on the Matches & tournaments page.
export async function setStreamVideo(k, yt) {
  await query('UPDATE score_streams SET yt = ?, rev = rev + 1, updated_at = ? WHERE k = ?', [yt || '', Date.now(), k]);
}

export async function clearSoonFlag(k) {
  await query('UPDATE score_streams SET soon = 0, rev = rev + 1, updated_at = ? WHERE k = ?', [Date.now(), k]);
}

// ============================================================================
// Own Scorer Matches
// ============================================================================

const shortTeamName = (name) => {
  const w = String(name || '').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  return !w.length ? '' : (w.length === 1 ? w[0].slice(0, 3) : w.map((x) => x[0]).join('').slice(0, 4)).toUpperCase();
};

export function normalizeOwnMatch(m) {
  const C = E.compute(m);
  const bpo = m.bpo || 6;
  const t = m.teams;
  const S = C.innings[C.innings.length - 1];
  const done = C.stage === 'done';
  const names = (i) => t[i].players.map((_, p) => E.nameTag(m, i, p));

  const teams = t.map((team, i) => {
    const s = C.innings.find((x) => x.bat === i);
    const started = !!(s && (s.balls || s.runs || s.batters.length));
    return {
      id: i,
      name: team.name,
      short: shortTeamName(team.name),
      logo: '',
      score: started ? `${s.runs}/${s.wkts}` : '',
      overs: started ? s.oversText : '',
      rr: started ? s.rr.toFixed(2) : '',
      runs: s ? s.runs : 0,
      wkts: s ? s.wkts : 0,
      inning: s ? s.n + 1 : 2,
    };
  });

  const about = (i, p) => {
    const q = (t[i].meta || [])[p];
    return q
      ? {
          photo: '',
          hand: q.hand === 'L' ? 'LHB' : q.hand ? 'RHB' : '',
          style: '',
          role: q.role || '',
          city: '',
        }
      : null;
  };
  const batRow = (p) => {
    const b = S.batters.find((x) => x.p === p) || { runs: 0, balls: 0, fours: 0, sixes: 0 };
    return {
      name: names(S.bat)[p],
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      out: false,
      strike: p === S.striker,
      info: about(S.bat, p),
    };
  };
  const bowlRow = (names_, b) => ({
    name: names_[b.p],
    overs: E.oversStr(b.balls, bpo),
    maidens: b.maidens,
    runs: b.runs,
    wickets: b.wkts,
    econ: b.balls ? ((b.runs * bpo) / b.balls).toFixed(2) : '0.00',
  });
  const withInfo = (i, p, row) => ({ ...row, info: about(i, p) });
  const live = !done;
  const batters = live && !S.closed ? [S.striker, S.nonStriker].filter((p) => p != null).map(batRow) : [];
  const bp = S.bowler != null ? S.bowler : S.lastOverBowler;
  const bowler =
    live && !S.closed && bp != null
      ? withInfo(
          S.bowl,
          bp,
          bowlRow(
            names(S.bowl),
            S.bowlers.find((x) => x.p === bp) || { p: bp, balls: 0, maidens: 0, runs: 0, wkts: 0 }
          )
        )
      : null;
  const over = S.over;
  const lastFall = S.fow[S.fow.length - 1];
  const fallen = lastFall && S.batters.find((x) => x.p === lastFall.p);

  return {
    ok: true,
    id: 'own:' + m.id,
    own: true,
    status: done ? 'past' : 'live',
    live,
    title: m.title || '',
    round: '',
    ground: m.venue || '',
    overs: m.overs,
    toss: `Toss: ${t[m.toss.winner].name} opt to ${m.toss.decision === 'bowl' ? 'field' : 'bat'}`,
    result: done ? C.result.text : '',
    note: done ? '' : E.statusLine(m, C),
    teams,
    batting: S.bat,
    batters,
    bowler,
    recent: over ? over.balls.map((b) => b.txt) : [],
    powerplay: live && E.inPowerplay(m, S),
    info: m.info ? { type: m.info.type, ball: m.info.ball } : null,
    chase:
      C.stage === 'second'
        ? {
            target: S.target,
            need: S.required,
            balls: S.ballsLeft,
            rrr: S.ballsLeft ? S.rrr.toFixed(2) : '',
          }
        : null,
    extra: live
      ? {
          partnership: S.partnership.balls ? `${S.partnership.runs}(${S.partnership.balls})` : '',
          lastWicket: fallen ? `${names(S.bat)[fallen.p]} ${fallen.runs}(${fallen.balls})` : '',
          projected: S.n === 0 && S.balls ? Math.round((S.rr * m.overs * bpo) / bpo) : 0,
        }
      : null,
    innings: C.innings.map((s) => ({
      team: t[s.bat].name,
      teamId: s.bat,
      score: `${s.runs}/${s.wkts}`,
      overs: s.oversText,
      batAll: s.batters.map((b) => ({
        name: names(s.bat)[b.p],
        how: E.howOut(m, s, b),
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        sr: b.balls ? ((b.runs * 100) / b.balls).toFixed(2) : '0.00',
        out: !!b.out,
      })),
      bowlAll: s.bowlers.map((b) => bowlRow(names(s.bowl), b)),
      extras: `${s.extrasTotal} (${['b', 'lb', 'wd', 'nb']
        .filter((k) => s.extras[k])
        .map((k) => `${k} ${s.extras[k]}`)
        .join(', ')})`.replace(' ()', ''),
      bat: s.batters
        .slice()
        .sort((x, y) => y.runs - x.runs)
        .slice(0, 3)
        .map((b) => ({
          name: names(s.bat)[b.p],
          runs: b.runs,
          balls: b.balls,
          fours: b.fours,
          sixes: b.sixes,
          out: !!b.out,
        })),
      bowl: s.bowlers
        .slice()
        .sort((x, y) => y.wkts - x.wkts || x.runs - y.runs)
        .slice(0, 3)
        .map((b) => bowlRow(names(s.bowl), b)),
    })),
    at: Date.now(),
  };
}

export async function putOwnMatch(match) {
  const now = Date.now();
  await query(
    `INSERT INTO score_own_matches (id, match_json, updated_at)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE match_json = VALUES(match_json), updated_at = VALUES(updated_at)`,
    [match.id, JSON.stringify(match), now]
  );
  const oldRes = await query(
    'SELECT id FROM score_own_matches ORDER BY updated_at DESC LIMIT 100 OFFSET ?',
    [KEEP_OWN_MATCHES]
  );
  if (oldRes.rows.length > 0) {
    const placeholders = oldRes.rows.map(() => '?').join(', ');
    await query(`DELETE FROM score_own_matches WHERE id IN (${placeholders})`, oldRes.rows.map((r) => r.id));
  }
}

export async function getOwnMatch(id) {
  const cleanId = String(id || '').replace(/^own:/, '');
  const res = await query('SELECT match_json FROM score_own_matches WHERE id = ?', [cleanId]);
  if (res.rowCount === 0) {
    return {
      ok: false,
      code: 404,
      error: "That match isn't here yet. Open it in the scorer on this address first.",
    };
  }
  try {
    const match = parseJson(res.rows[0].match_json, null);
    return normalizeOwnMatch(match);
  } catch {
    return { ok: false, code: 500, error: 'That scored match could not be read.' };
  }
}

export async function listOwnMatches() {
  const res = await query(
    'SELECT id, match_json, updated_at FROM score_own_matches ORDER BY updated_at DESC LIMIT ?',
    [KEEP_OWN_MATCHES]
  );
  return res.rows.map((r) => {
    const m = parseJson(r.match_json, null);
    let line = '';
    try {
      if (m) line = E.statusLine(m);
    } catch {
      // ignore
    }
    return {
      id: 'own:' + r.id,
      name: m ? `${m.teams[0].name} v ${m.teams[1].name}` : r.id,
      line,
      at: Number(r.updated_at),
    };
  });
}

// ============================================================================
// CricHeroes Match Reader
// ============================================================================

function fetchHtml(url, ms = 9000) {
  return cricheroesFetch(url, ms, { accept: 'text/html' });
}

function pageData(html) {
  let out = '';
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let m;
  while ((m = re.exec(html))) {
    try {
      out += JSON.parse(m[1]);
    } catch {
      // ignore
    }
  }
  return out;
}

function valueAfter(text, marker) {
  const at = text.indexOf(marker);
  if (at < 0) return null;
  let i = at + marker.length;
  while (i < text.length && text[i] !== '{' && text[i] !== '[') {
    if (!/\s/.test(text[i])) return null;
    i++;
  }
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(i, j + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

// Text typed into the scoring app can arrive damaged: an emoji or symbol saved in the wrong encoding shows up as
// stray letters such as "\u00e2\u00ad\u0090" in front of a name. Put such text right where possible, then drop emoji
// and symbols, which the scoreboard fonts cannot draw anyway.
const CP1252 =
  '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
function unbake(s) {
  if (!/[\u00c2-\u00f4]/.test(s)) return s;
  const bytes = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    const i = CP1252.indexOf(ch);
    if (c < 256) bytes.push(c);
    else if (i >= 0) bytes.push(0x80 + i);
    else return s;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes));
  } catch {
    return s;
  }
}
export function cleanChText(v) {
  const was = String(v == null ? '' : v);
  let s = unbake(was);
  // damage that could not be put right
  s = s.replace(
    /[\u00c2\u00c3\u00e2\u00e3\u00ef\u00f0][\u0080-\u00bf\u02c6\u02dc\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u2013-\u203a\u20ac\u2122]+/g,
    ' '
  );
  s = s
    .replace(/[\p{Extended_Pictographic}\p{So}\p{Sk}\p{Cc}\p{Cf}\p{Co}\p{Cn}\ufe00-\ufe0f\ufffd]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^[^\p{L}\p{N}(\[]+/u, '');
  return s || was.replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
}
const clean = cleanChText;

const chLogo = (u) => (u && !/\/default\//.test(u) ? u : '');
const ballsOf = (overs) => {
  const [o, b] = String(overs || '0').split('.');
  return (parseInt(o, 10) || 0) * 6 + (parseInt(b, 10) || 0);
};
const chBatRow = (b) => ({
  pid: b.player_id || 0,
  name: clean(b.name || b.player_name),
  runs: b.runs || 0,
  balls: b.balls || 0,
  fours: b['4s'] || 0,
  sixes: b['6s'] || 0,
  sr: String(b.SR || b.strike_rate || ''),
  out: !/not out/i.test(b.how_to_out || 'not out'),
  strike: !!(b.is_striker || b.striker || b.on_strike),
});
const chBowlRow = (b) => ({
  pid: b.player_id || 0,
  name: clean(b.name || b.player_name),
  overs: String(b.overs == null ? '' : b.overs),
  maidens: b.maidens || 0,
  runs: b.runs || 0,
  wickets: b.wickets || 0,
  econ: String(b.economy_rate || ''),
});

function normalizeCricHeroesMatch(id, text) {
  const summary = valueAfter(text, '"summaryData":');
  const mini = valueAfter(text, '"miniScorecard":');
  const md = mini && mini.status !== false && mini.data && mini.data.team_a ? mini.data : null;
  const d = md || (summary && summary.data);
  if (!d || !d.team_a || !d.team_b) return null;
  let cards = valueAfter(text, '"scoreCardData":');
  cards = Array.isArray(cards) ? cards : cards ? [cards] : [];

  const teams = [d.team_a, d.team_b].map((t) => {
    const inns = t.innings || [];
    const last = inns[inns.length - 1];
    const started = !!(last && (last.inning_start_time || last.total_run || ballsOf(last.overs_played)));
    const score = /\d/.test(t.summary || '')
      ? t.summary
      : started && last.summary && last.summary.score
        ? last.summary.score
        : '';
    return {
      id: t.id,
      name: clean(t.name),
      short: clean(t.short_name || shortTeamName(t.name)).toUpperCase(),
      logo: chLogo(t.logo),
      score,
      overs: started ? String(last.overs_played || '') : '',
      rr: last && last.summary && last.summary.rr ? String(last.summary.rr) : '',
      runs: last ? last.total_run || 0 : 0,
      wkts: last ? last.total_wicket || 0 : 0,
      inning: last ? last.inning || 0 : 0,
    };
  });
  const live = d.status === 'live';
  let batting = teams.findIndex((t) => t.inning && t.inning === d.current_inning);
  if (batting < 0 && (teams[0].score || teams[1].score)) batting = teams[1].score ? 1 : 0;

  const innings = cards.map((c) => ({
    team: clean(c.teamName),
    teamId: c.team_id,
    score: c.inning && c.inning.summary ? c.inning.summary.score : '',
    overs: c.inning ? String(c.inning.overs_played || '') : '',
    batAll: (c.batting || []).map((b) => ({ ...chBatRow(b), how: clean(b.how_to_out) })),
    bowlAll: (c.bowling || []).map(chBowlRow),
    extras: c.extras ? `${c.extras.total || 0} ${c.extras.summary || ''}`.trim() : '',
    bat: (c.batting || []).map(chBatRow).sort((x, y) => y.runs - x.runs).slice(0, 3),
    bowl: (c.bowling || []).map(chBowlRow).sort((x, y) => y.wickets - x.wickets || x.runs - y.runs).slice(0, 3),
  }));

  let batters = [];
  let bowler = null;
  const recent = [];
  const cur =
    batting >= 0
      ? cards.find((c) => c.team_id === teams[batting].id && c.inning && c.inning.inning === teams[batting].inning)
      : null;
  if (live && md) {
    const bm = md.batsmen || {};
    batters = [bm.sb, bm.nsb].filter((b) => b && b.name).map((b) => ({ ...chBatRow(b), out: false, strike: b === bm.sb }));
    const bw = md.bowlers && (md.bowlers.sb || md.bowlers.nsb);
    if (bw && bw.name) bowler = chBowlRow(bw);
    const all = String(md.recent_over || '').replace(/<[^>]*>/g, ' ').split(/[\s,|]+/).filter(Boolean);
    const need = Math.round((parseFloat(teams[batting] && teams[batting].overs) || 0) * 10) % 10;
    for (let i = all.length - 1, legal = 0; i >= 0 && recent.length < 14; i--) {
      const isLegal = !/wd|nb/i.test(all[i]);
      if (isLegal && legal >= need) break;
      if (isLegal) legal++;
      recent.unshift(all[i]);
    }
  }
  if (live && !batters.length && cur) {
    batters = (cur.batting || []).map(chBatRow).filter((b) => !b.out).slice(-2);
  }

  let chase = null;
  if (live && batting >= 0 && teams[batting].inning === 2 && !d.is_super_over) {
    const other = teams[1 - batting];
    const target = other.runs + 1;
    const left = Math.max(0, (d.overs || 0) * 6 - ballsOf(teams[batting].overs));
    const need = Math.max(0, target - teams[batting].runs);
    chase = { target, need, balls: left, rrr: left ? ((need * 6) / left).toFixed(2) : '' };
  }

  return {
    ok: true,
    id,
    status: d.status || '',
    live,
    title: clean(d.tournament_name),
    round: clean(d.tournament_round_name),
    ground: clean(d.ground_name),
    overs: d.overs || 0,
    toss: clean(d.toss_details),
    startsAt: d.start_datetime || '',
    result: d.status === 'past' && d.match_summary ? clean(d.match_summary.summary) : '',
    note: d.status !== 'past' && d.match_summary ? clean(d.match_summary.summary) : '',
    teams,
    batting,
    batters,
    bowler,
    recent,
    chase,
    innings,
    powerplay: !!(md && md.is_powerplay_ongoing),
    mini: !!md, // true when the live card (striker, bowler, this over) came with the page
    extra: md
      ? {
          partnership: String(md.current_partnership || ''),
          lastWicket:
            md.last_wicket && md.last_wicket !== '-'
              ? clean(String(md.last_wicket).replace(/<[^>]*>/g, ' '))
              : '',
          projected: md.projected_score || 0,
        }
      : null,
    at: Date.now(),
  };
}

function getProfile(pid) {
  if (!pid) return null;
  const hit = playerProfiles.get(pid);
  if (hit) return hit.data;
  const slot = { data: null };
  playerProfiles.set(pid, slot);
  if (playerProfiles.size > 2000) playerProfiles.delete(playerProfiles.keys().next().value);
  (async () => {
    try {
      const r = await fetchHtml(`https://cricheroes.com/player-profile/${pid}/player/matches`, 12000);
      if (!r.ok) throw new Error('status ' + r.status);
      const info = valueAfter(pageData(await r.text()), '"playerInfo":');
      const p = (info && info.data) || {};
      slot.data = {
        photo: chLogo(p.profile_photo),
        hand: String(p.batting_hand || ''),
        style: String(p.bowling_style || ''),
        role: String(p.playing_role || ''),
        city: String(p.city_name || ''),
      };
    } catch {
      setTimeout(() => {
        if (playerProfiles.get(pid) === slot && !slot.data) playerProfiles.delete(pid);
      }, 60000);
    }
  })();
  return null;
}

function withProfiles(d) {
  if (!d || !d.live) return d;
  const add = (x) => (x && x.pid ? { ...x, info: getProfile(x.pid) } : x);
  return { ...d, batters: d.batters.map(add), bowler: add(d.bowler) };
}

async function resolveCricHeroesMatchId(input) {
  const raw = String(input || '').trim();
  if (/^\d{4,12}$/.test(raw)) return raw;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (!HOSTS.has(host) && !SHORT_HOSTS.has(host)) return null;
  const direct = HOSTS.has(host) && u.pathname.match(/\/(?:scorecard|live-video-scorecard|match)\/(\d{4,12})/);
  if (direct) return direct[1];
  try {
    const r = await fetchHtml(u.href, 8000);
    const end = new URL(r.url);
    if (SHORT_HOSTS.has(end.hostname.toLowerCase())) {
      const inPage = (await r.text()).match(/cricheroes\.(?:com|in)\/scorecard\/(\d{4,12})/);
      return inPage ? inPage[1] : null;
    }
    if (!HOSTS.has(end.hostname.toLowerCase())) return null;
    const m = end.pathname.match(/\/(?:scorecard|live-video-scorecard|match)\/(\d{4,12})/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

export async function getScoreMatch(input) {
  if (/^own:[a-z0-9]{4,24}$/i.test(String(input || ''))) {
    return getOwnMatch(input);
  }
  const id = await resolveCricHeroesMatchId(input);
  if (!id) {
    return {
      ok: false,
      code: 400,
      error: 'Paste a CricHeroes match link, like https://cricheroes.com/scorecard/1234567/tournament/team-a-vs-team-b/live',
    };
  }
  const hit = matchCache.get(id);
  if (hit && Date.now() - hit.at < CACHE_MS) return withProfiles(hit);
  let html;
  try {
    const r = await fetchHtml(`https://cricheroes.com/scorecard/${id}/match/teams/scorecard`);
    if (r.status === 403) {
      return hit || { ok: false, code: 502, error: 'CricHeroes blocked the request. Try again in a minute.' };
    }
    if (!r.ok) {
      return hit || { ok: false, code: 502, error: `CricHeroes didn't return the match (error ${r.status}).` };
    }
    html = await r.text();
  } catch {
    return hit || { ok: false, code: 504, error: 'CricHeroes took too long to answer.' };
  }
  const data = normalizeCricHeroesMatch(id, pageData(html));
  if (!data) {
    return (
      hit || {
        ok: false,
        code: 404,
        error: 'CricHeroes has no match at that link. It may have been deleted there, or the link is wrong.',
      }
    );
  }
  // The live card sometimes goes missing from one answer in the middle of an over. The bar would then lose the
  // batters and bowler for a moment and show the toss line instead, so the last full answer is kept for up to 30 seconds.
  if (data.mini) data.miniAt = data.at;
  else if (hit && hit.mini && hit.live && data.live && Date.now() - hit.miniAt < 30000) {
    hit.at = Date.now();
    return withProfiles(hit);
  }
  matchCache.set(id, data);
  if (matchCache.size > 200) matchCache.delete(matchCache.keys().next().value);
  return withProfiles(data);
}
