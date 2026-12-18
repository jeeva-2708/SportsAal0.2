// One place for every request to CricHeroes.
//
// CricHeroes sits behind Cloudflare, which refuses (HTTP 403) requests from many datacenter
// IPs, including our production host. A home connection gets through, so this works locally
// and fails live. When CRICHEROES_RELAY_URL is set, a blocked request is sent again through
// that relay (see relay/cricheroes-worker.js), which fetches from a network CricHeroes allows.

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const BROWSER_HEADERS = {
  'User-Agent': UA,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-IN,en;q=0.9',
  'Cache-Control': 'no-cache',
  'Upgrade-Insecure-Requests': '1',
};

// Read when used, so it doesn't matter whether .env was loaded before this module.
const relayUrl = () => String(process.env.CRICHEROES_RELAY_URL || '').trim();
const relayKey = () => String(process.env.CRICHEROES_RELAY_KEY || '').trim();

// After a 403, go straight to the relay for a while instead of waiting on a refusal each time.
const SKIP_DIRECT_MS = 10 * 60 * 1000;
let directBlockedUntil = 0;

async function withTimeout(url, opts, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { redirect: 'follow', ...opts, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function viaRelay(url, ms, accept) {
  const RELAY_URL = relayUrl();
  const RELAY_KEY = relayKey();
  const r = await withTimeout(
    `${RELAY_URL}${RELAY_URL.includes('?') ? '&' : '?'}url=${encodeURIComponent(url)}`,
    { headers: { Accept: accept, ...(RELAY_KEY ? { 'x-relay-key': RELAY_KEY } : {}) } },
    ms
  );
  const finalUrl = r.headers.get('x-final-url') || url;
  // A Response's url can't be changed, so hand back the same shape with the page's real URL.
  return {
    status: r.status,
    ok: r.ok,
    url: finalUrl,
    headers: r.headers,
    text: () => r.text(),
    arrayBuffer: () => r.arrayBuffer(),
  };
}

/**
 * Fetch a CricHeroes page or image. Resolves to a Response-like object
 * ({ status, ok, url, headers, text(), arrayBuffer() }); rejects on timeout or network error.
 */
export async function cricheroesFetch(url, ms = 9000, { accept } = {}) {
  const headers = accept ? { ...BROWSER_HEADERS, Accept: accept } : BROWSER_HEADERS;
  const relayOn = Boolean(relayUrl());

  if (!relayOn || Date.now() >= directBlockedUntil) {
    let r;
    try {
      r = await withTimeout(url, { headers }, ms);
    } catch (err) {
      if (!relayOn) throw err;
    }
    if (r && r.status !== 403) return r;
    if (!relayOn) return r;
    if (r) directBlockedUntil = Date.now() + SKIP_DIRECT_MS;
  }
  return viaRelay(url, ms + 4000, headers.Accept);
}

export const CRICHEROES_UA = UA;
