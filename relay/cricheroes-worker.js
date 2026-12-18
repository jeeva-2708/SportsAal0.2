// CricHeroes relay: a Cloudflare Worker that fetches CricHeroes pages for the Sportsaal server.
//
// Why: CricHeroes' Cloudflare protection refuses requests from our hosting provider's IPs,
// so /score shows "CricHeroes blocked the request" on sportsaal.in. Requests from a Worker
// come from Cloudflare's own network and get through.
//
// Deploy (free plan is enough):
//   1. dash.cloudflare.com → Workers & Pages → Create → Worker → paste this file → Deploy.
//   2. Worker → Settings → Variables and Secrets → add a secret RELAY_KEY (any long random string).
//   3. On the Sportsaal server set
//        CRICHEROES_RELAY_URL=https://<worker-name>.<your-subdomain>.workers.dev
//        CRICHEROES_RELAY_KEY=<the same random string>
//      and restart the Node app.
//
// The server only uses the relay after CricHeroes answers 403, so nothing changes locally.

const ALLOWED_HOSTS = new Set([
  'cricheroes.com',
  'www.cricheroes.com',
  'cricheroes.in',
  'www.cricheroes.in',
  'chls.pro',
  'media.cricheroes.in',
]);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export default {
  async fetch(request, env) {
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
    if (!env.RELAY_KEY || request.headers.get('x-relay-key') !== env.RELAY_KEY) {
      return new Response('Forbidden', { status: 403 });
    }

    let target;
    try {
      target = new URL(new URL(request.url).searchParams.get('url') || '');
    } catch {
      return new Response('Bad url', { status: 400 });
    }
    if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname.toLowerCase())) {
      return new Response('Host not allowed', { status: 400 });
    }

    const upstream = await fetch(target.href, {
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        Accept: request.headers.get('accept') || 'text/html,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
    });

    const headers = new Headers();
    headers.set('content-type', upstream.headers.get('content-type') || 'application/octet-stream');
    headers.set('x-final-url', upstream.url);
    headers.set('cache-control', 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
