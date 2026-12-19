// Sportsaal Score: match ids and tournaments.
//
// Every match a Score login loads gets its own public match id (M + 6 digits). A login can also make
// tournaments (T + 5 digits) and put matches in them. Both ids are public: anyone can type one on the
// search page (/score/find) to open the scorecard or the tournament's list of matches.
import crypto from 'crypto';
import { query } from '../db.js';
import { SCORE_LAYOUT_COLOURS, SCORE_THEMES } from '../../src/pages/Score/utils/scoreThemes.js';

const MAX_MATCHES = 1000; // for each login
export const MAX_TOURS = 100; // for each login
const SRC_RE = /^(\d{4,12}|own:[a-z0-9]{4,24})$/i;
const EMPTY_TEAMS = () => [
  { name: '', short: '' },
  { name: '', short: '' },
];

export const cleanText = (v, max) =>
  String(v == null ? '' : v)
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim()
    .slice(0, max);

function parseJson(val, fallback) {
  if (val == null) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function matchRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    owner: r.owner_id,
    src: r.src,
    tid: r.tid || '',
    yt: r.yt || '',
    title: r.title || '',
    teams: parseJson(r.teams_json, EMPTY_TEAMS()),
    last: parseJson(r.last_json, null),
    createdAt: Number(r.created_at),
  };
}
const tourRow = (r) =>
  r ? { id: r.id, owner: r.owner_id, name: r.name, place: r.place || '', createdAt: Number(r.created_at) } : null;

async function newId(letter, digits, table) {
  for (;;) {
    const id = letter + String(crypto.randomInt(10 ** (digits - 1), 10 ** digits));
    const hit = await query(`SELECT id FROM ${table} WHERE id = ?`, [id]);
    if (hit.rowCount === 0) return id;
  }
}

// What someone typed or pasted into the search box: { kind: 'match' | 'tournament', id } or null.
// "M482913", "482913", "t 48291", "#T48291" and a pasted Sportsaal link all work.
export function parseEventId(input) {
  const raw = String(input || '').trim().slice(0, 300);
  const inLink = raw.match(/[?&](?:m|id)=([MT]\d{5,6})\b/i);
  const s = (inLink ? inLink[1] : raw).replace(/[\s#\-.]/g, '').toUpperCase();
  if (/^M?\d{6}$/.test(s)) return { kind: 'match', id: 'M' + s.replace('M', '') };
  if (/^T?\d{5}$/.test(s)) return { kind: 'tournament', id: 'T' + s.replace('T', '') };
  return null;
}

export async function getEventMatch(id) {
  const res = await query('SELECT * FROM score_event_matches WHERE id = ?', [String(id || '')]);
  return matchRow(res.rows[0]);
}
export async function getTour(id) {
  const res = await query('SELECT * FROM score_tournaments WHERE id = ?', [String(id || '')]);
  return tourRow(res.rows[0]);
}
export async function matchesOf(owner) {
  const res = await query('SELECT * FROM score_event_matches WHERE owner_id = ? ORDER BY created_at DESC', [owner]);
  return res.rows.map(matchRow);
}
export async function toursOf(owner) {
  const res = await query('SELECT * FROM score_tournaments WHERE owner_id = ? ORDER BY created_at DESC', [owner]);
  return res.rows.map(tourRow);
}
export async function allMatches() {
  const res = await query('SELECT * FROM score_event_matches');
  return res.rows.map(matchRow);
}
export async function allTours() {
  const res = await query('SELECT * FROM score_tournaments');
  return res.rows.map(tourRow);
}
export async function inTour(tid) {
  const res = await query('SELECT * FROM score_event_matches WHERE tid = ? ORDER BY created_at ASC', [tid]);
  return res.rows.map(matchRow);
}
// src is where the score comes from: a CricHeroes match number, or own:<id> for our own scorer.
export async function findEventMatch(owner, src) {
  const res = await query('SELECT * FROM score_event_matches WHERE owner_id = ? AND src = ?', [owner, String(src || '')]);
  return matchRow(res.rows[0]);
}

// The record of this login's match, made the first time the match is seen.
export async function ensureEventMatch(owner, src) {
  src = String(src || '');
  if (!SRC_RE.test(src)) return null;
  const had = await findEventMatch(owner, src);
  if (had) return had;
  const count = await query('SELECT COUNT(*) AS n FROM score_event_matches WHERE owner_id = ?', [owner]);
  if (Number(count.rows[0]?.n || 0) >= MAX_MATCHES) {
    // Make room: the oldest match that is not in a tournament goes (or the oldest of all).
    const old = await query(
      'SELECT id FROM score_event_matches WHERE owner_id = ? ORDER BY (tid IS NOT NULL), created_at ASC LIMIT 1',
      [owner]
    );
    if (old.rows[0]) await query('DELETE FROM score_event_matches WHERE id = ?', [old.rows[0].id]);
  }
  const id = await newId('M', 6, 'score_event_matches');
  const now = Date.now();
  try {
    await query(
      `INSERT INTO score_event_matches (id, owner_id, src, tid, yt, title, teams_json, last_json, created_at)
       VALUES (?, ?, ?, NULL, '', '', ?, NULL, ?)`,
      [id, owner, src, JSON.stringify(EMPTY_TEAMS()), now]
    );
  } catch (err) {
    // Two requests made the same match at once: use the one that won.
    if (err && err.code === 'ER_DUP_ENTRY') return findEventMatch(owner, src);
    throw err;
  }
  return { id, owner, src, tid: '', yt: '', title: '', teams: EMPTY_TEAMS(), last: null, createdAt: now };
}

export async function removeEventMatch(id) {
  const res = await query('DELETE FROM score_event_matches WHERE id = ?', [id]);
  return res.rowCount > 0;
}

// Put a match in one of its own login's tournaments, or take it out with ''.
export async function setMatchTour(rec, tid) {
  const t = tid ? await getTour(tid) : null;
  rec.tid = t && t.owner === rec.owner ? t.id : '';
  await query('UPDATE score_event_matches SET tid = ? WHERE id = ?', [rec.tid || null, rec.id]);
}

// The studio's edits for this match (title, team names) and its YouTube video, kept with the match so its own
// page still shows them after the stream has moved on to the next match.
export async function syncEventMatch(rec, s) {
  if (typeof s.title === 'string') rec.title = cleanText(s.title, 80);
  if (Array.isArray(s.teams)) {
    rec.teams = [0, 1].map((i) => ({
      name: (s.teams[i] && s.teams[i].name) || '',
      short: (s.teams[i] && s.teams[i].short) || '',
    }));
  }
  if (typeof s.yt === 'string') rec.yt = s.yt;
  await query('UPDATE score_event_matches SET title = ?, teams_json = ?, yt = ? WHERE id = ?', [
    rec.title,
    JSON.stringify(rec.teams),
    rec.yt,
    rec.id,
  ]);
}

// Keeps the last score read for a match, so a tournament's list can be shown without asking for every match again.
export async function noteEventScore(rec, d) {
  if (!rec || !d || !d.ok || !Array.isArray(d.teams)) return;
  const last = {
    status: d.live ? 'live' : d.status === 'past' ? 'past' : 'upcoming',
    title: d.title || '',
    round: d.round || '',
    line: d.result || d.note || '',
    startsAt: d.startsAt || '',
    teams: d.teams.slice(0, 2).map((t) => ({
      name: t.name || '',
      short: t.short || '',
      score: t.score || '',
      overs: t.overs || '',
      logo: /^https:\/\//.test(t.logo || '') ? t.logo : '',
    })),
  };
  const same = rec.last && JSON.stringify({ ...rec.last, at: 0 }) === JSON.stringify({ ...last, at: 0 });
  rec.last = { ...last, at: Date.now() };
  // Only a changed score is written; an unchanged one just counts as fresh until the server restarts.
  if (!same) await query('UPDATE score_event_matches SET last_json = ? WHERE id = ?', [JSON.stringify(rec.last), rec.id]);
  else freshAt.set(rec.id, rec.last.at);
}
const freshAt = new Map();

// Is the kept score old enough to read again? A live match often, one about to start now and then, a finished one never.
export function isStale(rec) {
  const l = rec.last;
  if (!l) return true;
  const at = Math.max(Number(l.at || 0), freshAt.get(rec.id) || 0);
  const age = Date.now() - at;
  if (l.status === 'past') return false;
  if (l.status === 'live') return age > 20000;
  const start = Date.parse(l.startsAt);
  return age > (Number.isFinite(start) && start - Date.now() < 30 * 60000 ? 60000 : 5 * 60000);
}

export async function createTour(owner, name, place) {
  const count = await query('SELECT COUNT(*) AS n FROM score_tournaments WHERE owner_id = ?', [owner]);
  if (Number(count.rows[0]?.n || 0) >= MAX_TOURS) return null;
  const t = { id: await newId('T', 5, 'score_tournaments'), owner, name: cleanText(name, 60), place: cleanText(place, 60), createdAt: Date.now() };
  await query('INSERT INTO score_tournaments (id, owner_id, name, place, created_at) VALUES (?, ?, ?, ?, ?)', [
    t.id,
    owner,
    t.name,
    t.place,
    t.createdAt,
  ]);
  return t;
}
export async function updateTour(t, name, place) {
  if (cleanText(name, 60)) t.name = cleanText(name, 60);
  if (place != null) t.place = cleanText(place, 60);
  await query('UPDATE score_tournaments SET name = ?, place = ? WHERE id = ?', [t.name, t.place, t.id]);
}
// Deleting a tournament keeps its matches; they just stop belonging to one (the foreign key sets tid to NULL).
export async function removeTour(id) {
  const res = await query('DELETE FROM score_tournaments WHERE id = ?', [id]);
  return res.rowCount > 0;
}

// The two colours of a stream's chosen theme, for the public viewer and tournament pages.
export function themeColours(theme, layout) {
  const pair =
    theme === 'orig' ? SCORE_LAYOUT_COLOURS[layout] : SCORE_THEMES[theme] && [SCORE_THEMES[theme].a, SCORE_THEMES[theme].b];
  const [a, b] = pair || ['#e3211c', '#3f0a0a'];
  return { a, b };
}

// The 11-character video id inside a YouTube link, or "".
export function youtubeId(input) {
  input = String(input || '');
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(input) ? input : 'https://' + input);
  } catch {
    return '';
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const p = u.pathname.match(/^\/(?:live|embed|shorts|v)\/([^/?#]+)/);
    id = p ? p[1] : u.pathname === '/watch' ? u.searchParams.get('v') || '' : '';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
}
