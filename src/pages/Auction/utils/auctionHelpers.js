export const ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicket-keeper'];
export const BAT_STYLES = ['Right hand bat', 'Left hand bat'];
export const BOWL_STYLES = [
  'None',
  'Right arm fast',
  'Right arm medium',
  'Right arm off-spin',
  'Leg spin',
  'Left arm fast',
  'Left arm medium',
  'Left arm spin',
];

export const DEFAULT_SETTINGS = {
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

export const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

export function compact(n) {
  n = Math.round(n || 0);
  const t = (v, d) => Number(v.toFixed(d)).toString();
  if (Math.abs(n) >= 1e7) return '₹' + t(n / 1e7, 2) + ' Cr';
  if (Math.abs(n) >= 1e5) return '₹' + t(n / 1e5, 2) + ' L';
  if (Math.abs(n) >= 1e3) return '₹' + t(n / 1e3, 1) + 'K';
  return '₹' + n;
}

export const initials = (n) =>
  String(n || '?')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const styleText = (p) => [p?.bat, p?.bowl].filter((x) => x && x !== 'None').join(' · ');

export function linkFor(page, leagueOrRef, key = '') {
  const cleanPage = page.replace(/^\/+/, '');
  const slug =
    typeof leagueOrRef === 'string'
      ? leagueOrRef
      : leagueOrRef?.slug || leagueOrRef?.id || '';
  if (!slug) return `${window.location.origin}/auction/${cleanPage}`;
  const suffix = key ? `/${encodeURIComponent(key)}` : '';
  return `${window.location.origin}/auction/${encodeURIComponent(slug)}/${cleanPage}${suffix}`;
}

export function linksList(l, adminKey, orgKey) {
  return [
    {
      title: 'Auctioneer console',
      desc: 'Run the auction (keep this private)',
      url: linkFor('admin', l, adminKey),
      secret: true,
      icon: '🔨',
    },
    {
      title: 'Organizer link',
      desc: 'Send to the organizer to add teams, players & settings',
      url: linkFor('organizer', l, orgKey),
      secret: true,
      icon: '📝',
    },
    {
      title: 'Teams & players view',
      desc: 'Share with all teams — squads, balance, max bid, live',
      url: linkFor('teams', l),
      icon: '👥',
    },
    {
      title: 'Big screen',
      desc: 'Open on the projector / TV at the venue',
      url: linkFor('screen', l),
      icon: '📺',
    },
    {
      title: 'YouTube / OBS overlay',
      desc: 'Browser source 1920×1080 with two camera windows',
      url: linkFor('overlay', l),
      icon: '🎥',
    },
  ];
}

// Local device saved leagues
const MY_KEY = 'pitchbid-my-leagues';
export function myLeagues() {
  try {
    return JSON.parse(localStorage.getItem(MY_KEY)) || [];
  } catch {
    return [];
  }
}

export function rememberLeague(entry) {
  try {
    const existing = myLeagues();
    const list = existing.filter((x) => x.id !== entry.id);
    list.unshift({ ...existing.find((x) => x.id === entry.id), ...entry });
    localStorage.setItem(MY_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // ignore storage failures
  }
}

export const whenText = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return (
    d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
    (today ? '' : ' (' + d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ')')
  );
};

export const leftText = (ms) => {
  const m = Math.max(0, Math.round((ms || 0) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
};

// Image resizing helpers
export function resizeImage(file, size = 320) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) * 0.25, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    img.src = url;
  });
}

export function resizeLogo(file, size = 200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(size / img.width, size / img.height, 1);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    img.src = url;
  });
}

export function resizeDataUrl(src, size = 320) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) * 0.25, s, s, 0, 0, size, size);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Could not read that photo'));
    img.src = src;
  });
}

// Auction maths (matches server rules 1:1)
export function getSettings(league) {
  return { ...DEFAULT_SETTINGS, ...(league?.settings || {}) };
}

export function squadOf(players, teamId) {
  return (players || []).filter((p) => p.status === 'sold' && p.team_id === teamId);
}

export function spentOf(players, teamId) {
  return squadOf(players, teamId).reduce((s, p) => s + Number(p.price || 0), 0);
}

export function balanceOf(league, players, teamId) {
  return getSettings(league).purse - spentOf(players, teamId);
}

export function squadFullOf(league, players, teamId) {
  return squadOf(players, teamId).length >= getSettings(league).maxSquad;
}

export function minBaseOf(players, excludeId) {
  const b = (players || [])
    .filter((p) => (p.status === 'available' || p.status === 'unsold') && p.id !== excludeId)
    .map((p) => Number(p.base || 0));
  return b.length ? Math.min(...b) : 0;
}

export function reservePerPlayerOf(league, players, live) {
  const r = Number(getSettings(league).reserve) || 0;
  return r > 0 ? r : minBaseOf(players, live?.player_id);
}

export function maxBidOf(league, players, live, teamId) {
  if (squadFullOf(league, players, teamId)) return -1;
  const s = getSettings(league);
  const need = Math.max(0, s.minSquad - squadOf(players, teamId).length - 1);
  return Math.max(0, balanceOf(league, players, teamId) - need * reservePerPlayerOf(league, players, live));
}

export function stepForAmount(league, amount) {
  const r = (getSettings(league).ranges || []).filter((x) => x && x.step > 0);
  if (!r.length) return 500;
  const hit = r.find((x) => x.upto != null && amount < x.upto);
  return (hit || r[r.length - 1]).step;
}

export function isLiveActive(live) {
  return Boolean(live && (live.phase === 'bidding' || live.phase === 'hammer') && live.player_id);
}

export function canAffordBid(league, players, live, teamId, amount) {
  return !squadFullOf(league, players, teamId) && amount <= maxBidOf(league, players, live, teamId);
}

export function bidStateOf(league, players, live, teamId) {
  if (!isLiveActive(live) || !live) return '';
  if (!canAffordBid(league, players, live, teamId, live.bid)) return 'cant';
  if (live.bid + stepForAmount(league, live.bid) > maxBidOf(league, players, live, teamId)) return 'last';
  return '';
}

export function whyNotTeam(league, players, live, t) {
  return squadFullOf(league, players, t.id)
    ? `${t.name}'s squad is full`
    : `${t.name} can pay at most ${inr(maxBidOf(league, players, live, t.id))}`;
}

export function rangesText(league) {
  const s = getSettings(league);
  let from = 0;
  return (s.ranges || [])
    .map((r) => {
      const t =
        r.upto == null
          ? `${compact(from)}+ → +${compact(r.step)}`
          : `${compact(from)}–${compact(r.upto)} → +${compact(r.step)}`;
      from = r.upto ?? from;
      return t;
    })
    .join(' · ');
}

export function statsEntries(p) {
  const s = p?.stats || {};
  return [
    ['Matches', s.matches],
    ['Runs', s.runs],
    ['Wickets', s.wickets],
    ['Highest', s.hs],
    ['Best', s.best],
  ].filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 0);
}

// Big-screen results layout & pagination helpers
export function resultsLayout(n, P) {
  const W = 1820;
  const H = 800;
  const gap = 22;
  const hdr = 72;
  const pad = 30;
  let best = null;
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    if (c > 1 && Math.ceil(n / (c - 1)) === r) continue;
    for (const k of [1, 2, 3]) {
      const cw = ((W - (c - 1) * gap) / c - 36 - (k - 1) * 18) / k;
      if (cw < 280) continue;
      const lines = Math.max(Math.ceil(P / k), Math.ceil(8 / k));
      const lh = ((H - (r - 1) * gap) / r - hdr - pad) / lines;
      const font = Math.min(26, lh * 0.6, cw / 13);
      if (!best || font > best.font + 0.5) best = { c, r, k, lines, font };
    }
  }
  return best || { c: n, r: 1, k: 1, lines: Math.max(8, P), font: 8 };
}

export function resultsPaging(teams, players) {
  const P = (list) => Math.max(1, ...list.map((t) => squadOf(players, t.id).length));
  let per = teams.length;
  while (per > 1 && resultsLayout(per, P(teams)).font < 15) per--;
  per = Math.ceil(teams.length / Math.ceil(teams.length / Math.max(1, per)));
  const pages = [];
  for (let i = 0; i < teams.length; i += Math.max(1, per)) {
    pages.push(teams.slice(i, i + Math.max(1, per)));
  }
  return pages.length ? pages : [[]];
}
