import { Router } from 'express';
import { cricheroesFetch } from '../services/cricheroesFetch.js';

const router = Router();

const ALLOWED_HOSTS = new Set([
  'cricheroes.com',
  'www.cricheroes.com',
  'cricheroes.in',
  'www.cricheroes.in',
]);
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

function fail(res, code, message) {
  return res.status(code).json({ ok: false, error: message });
}

// Next.js streams page data as self.__next_f.push([1,"..."]) chunks; join them back into text.
function pageData(html) {
  let out = '';
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let m;
  while ((m = re.exec(html))) {
    try {
      out += JSON.parse(m[1]);
    } catch {
      // ignore malformed chunk
    }
  }
  return out;
}

// Pull the JSON object that follows `"playerInfo":` by matching braces.
function extractObject(text, marker) {
  const at = text.indexOf(marker);
  if (at < 0) return null;
  const i = text.indexOf('{', at + marker.length);
  if (i < 0) return null;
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
    else if (c === '{') depth++;
    else if (c === '}') {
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

function mapRole(r = '') {
  const s = r.toLowerCase();
  if (s.includes('keeper')) return 'Wicket-keeper';
  if (s.includes('all')) return 'All-rounder';
  if (s.includes('bowl')) return 'Bowler';
  if (s.includes('bat')) return 'Batsman';
  return '';
}

function mapBat(b = '') {
  const s = b.toLowerCase();
  if (s.startsWith('l') || s.includes('left')) return 'Left hand bat';
  if (s.startsWith('r') || s.includes('right')) return 'Right hand bat';
  return '';
}

function mapBowl(b = '') {
  const s = b.toLowerCase().replace(/[-_]/g, ' ');
  if (!s.trim() || s === 'none') return 'None';
  const left = s.includes('left');
  if (s.includes('fast')) return left ? 'Left arm fast' : 'Right arm fast';
  if (s.includes('medium')) return left ? 'Left arm medium' : 'Right arm medium';
  if (s.includes('leg') || s.includes('wrist') || s.includes('chinaman')) {
    return left ? 'Left arm spin' : 'Leg spin';
  }
  if (s.includes('off') || s.includes('spin') || s.includes('orthodox')) {
    return left ? 'Left arm spin' : 'Right arm off-spin';
  }
  return '';
}

function fetchWithTimeout(url, opts = {}, ms = 9000) {
  const accept = opts.headers && opts.headers.Accept;
  return cricheroesFetch(url, ms, { accept: accept || 'image/avif,image/webp,image/*,*/*;q=0.8' });
}

// Photo only: ?photo=<CricHeroes profile photo URL>. Used by the bookmark flow, where the browser
// already has the player's details but can't load the image itself (no CORS on CricHeroes images).
async function photoOnly(req, res) {
  let u;
  try {
    u = new URL(String(req.query.photo));
  } catch {
    return fail(res, 400, 'Bad photo link.');
  }
  if (
    u.protocol !== 'https:' ||
    !/^media\.cricheroes\.in$/i.test(u.hostname) ||
    !/^\/user_profile\//.test(u.pathname)
  ) {
    return fail(res, 400, 'Only CricHeroes profile photos can be loaded.');
  }
  try {
    const pr = await fetchWithTimeout(u.href, { headers: { 'User-Agent': UA } }, 8000);
    if (!pr.ok) {
      return fail(res, 502, `CricHeroes didn't send the photo (error ${pr.status}).`);
    }
    const buf = Buffer.from(await pr.arrayBuffer());
    const type =
      buf[0] === 0xff && buf[1] === 0xd8
        ? 'image/jpeg'
        : buf[0] === 0x89 && buf[1] === 0x50
          ? 'image/png'
          : buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP'
            ? 'image/webp'
            : null;
    if (!type || buf.length > 3_000_000) {
      return fail(res, 415, "That photo couldn't be used.");
    }
    return res.status(200).json({ ok: true, photo: `data:${type};base64,${buf.toString('base64')}` });
  } catch {
    return fail(res, 504, 'The photo took too long to load.');
  }
}

router.get('/', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.query.photo) return photoOnly(req, res);

  let target;
  try {
    target = new URL(String(req.query.url || '').trim());
  } catch {
    return fail(res, 400, "That doesn't look like a link.");
  }

  const id = (target.pathname.match(/^\/player-profile\/(\d+)/) || [])[1];
  if (!ALLOWED_HOSTS.has(target.hostname.toLowerCase()) || !id) {
    return fail(
      res,
      400,
      'Paste a CricHeroes player profile link, like https://cricheroes.com/player-profile/12345/name/profile'
    );
  }

  let html;
  try {
    const r = await fetchWithTimeout(`https://cricheroes.com/player-profile/${id}/player/stats`, {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
    });
    if (r.status === 403) {
      return fail(res, 502, 'CricHeroes blocked the automatic request. Please fill the details by hand.');
    }
    if (!r.ok) {
      return fail(
        res,
        502,
        `CricHeroes didn't return the profile (error ${r.status}). Check the link, or fill the details by hand.`
      );
    }
    html = await r.text();
  } catch {
    return fail(res, 504, 'CricHeroes took too long to answer. Try again, or fill the details by hand.');
  }

  const info = extractObject(pageData(html), '"playerInfo":');
  const d = info && info.data;
  if (!d || !d.name) {
    return fail(
      res,
      422,
      "Couldn't read the player's details from that page. CricHeroes may have changed their site — please fill the details by hand."
    );
  }

  const statement = String(d.player_statement || '');
  const hs = (statement.match(/top score of <b>(\d+\*?)<\/b>/i) || [])[1] || '';
  const best = (statement.match(/best[^<]{0,40}<b>(\d+\/\d+)<\/b>/i) || [])[1] || '';

  let photo = null;
  const photoUrl = String(d.profile_photo || '');
  if (
    photoUrl &&
    !/default\/user_profile/i.test(photoUrl) &&
    /^https:\/\/[^/]*cricheroes\.in\//i.test(photoUrl)
  ) {
    try {
      const pr = await fetchWithTimeout(photoUrl, { headers: { 'User-Agent': UA } }, 7000);
      if (pr.ok) {
        const buf = Buffer.from(await pr.arrayBuffer());
        const type =
          buf[0] === 0xff && buf[1] === 0xd8
            ? 'image/jpeg'
            : buf[0] === 0x89 && buf[1] === 0x50
              ? 'image/png'
              : buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP'
                ? 'image/webp'
                : buf.subarray(0, 3).toString() === 'GIF'
                  ? 'image/gif'
                  : null;
        if (type && buf.length < 3_000_000) {
          photo = `data:${type};base64,${buf.toString('base64')}`;
        }
      }
    } catch {
      // ignore photo failure
    }
  }

  return res.status(200).json({
    ok: true,
    player: {
      id: d.player_id,
      name: d.name,
      city: d.city_name || '',
      role: mapRole(d.playing_role),
      bat: mapBat(d.batting_hand),
      bowl: mapBowl(d.bowling_style),
      rawRole: d.playing_role || '',
      rawBat: d.batting_hand || '',
      rawBowl: d.bowling_style || '',
      stats: {
        matches: d.total_matches || 0,
        runs: d.total_runs || 0,
        wickets: d.total_wickets || 0,
        hs,
        best,
      },
      photo,
      profileUrl: `https://cricheroes.com/player-profile/${id}/${encodeURIComponent(
        String(d.name).replace(/\s+/g, '-')
      )}/profile`,
    },
  });
});

export default router;
