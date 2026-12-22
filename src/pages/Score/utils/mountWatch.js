// Sportsaal Score viewer page: shows a match score with its YouTube live. Viewers can only look.
// Opened by a stream's viewer link (/score/watch?v=...) or by one match's id (/score/watch?m=M123456).
// Ported from the standalone app's watch.js. Returns a cleanup function.
import { esc, safeUrl, makeToast } from './publicShared.js';

const POLL_MS = 5000;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

const shortName = (name) => {
  const words = String(name || '').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  return (words.length === 1 ? words[0].slice(0, 3) : words.map((w) => w[0]).join('').slice(0, 4)).toUpperCase();
};

// The names, title and logos edited in the studio replace what the scoring app sent.
function withEdits(d) {
  const m = d.match ? JSON.parse(JSON.stringify(d.match)) : null;
  if (!m || !Array.isArray(m.teams)) return m;
  if (d.title) {
    m.title = d.title;
    m.round = '';
  }
  m.teams.forEach((t, i) => {
    const e = (d.teams && d.teams[i]) || {};
    const was = t.name;
    if (e.name) {
      t.name = e.name;
      t.short = shortName(e.name);
      (m.innings || []).forEach((n) => {
        if (n.teamId === t.id || n.team === was) n.team = e.name;
      });
    }
    if (e.short) t.short = e.short;
    const up = d.logos && d.logos[i ? 'b' : 'a'];
    if (up) t.logo = up;
  });
  return m;
}

const badge = (t) => {
  const src = safeUrl(t.logo);
  const short = esc(t.short || shortName(t.name));
  return `<span class="w-badge">${src ? `<img src="${esc(src)}" alt="" data-short="${short}" />` : short}</span>`;
};
function when(s) {
  const d = new Date(s);
  return s && !isNaN(d)
    ? d.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : String(s || '');
}
function statusLine(m) {
  if (m.result) return m.result;
  if (m.chase && m.live) {
    const t = m.teams[m.batting];
    if (m.chase.need > 0) {
      return `${t.name} need ${m.chase.need} run${m.chase.need === 1 ? '' : 's'} in ${m.chase.balls} ball${m.chase.balls === 1 ? '' : 's'}`;
    }
  }
  if (m.note) return m.note;
  if (!m.live && m.status !== 'past' && m.startsAt) return 'Starts ' + when(m.startsAt);
  return m.toss || '';
}

function hero(m, d) {
  if (!m) {
    return `<div class="w-title"><span>${esc(d.title || d.name || '')}</span><span class="w-pill">WAITING</span></div><div class="w-status">${esc(d.wait || 'The score appears here when the match is ready.')}</div>`;
  }
  const pill = m.live
    ? `<span class="w-pill live">LIVE</span>`
    : m.status === 'past'
      ? `<span class="w-pill">FINISHED</span>`
      : `<span class="w-pill">UPCOMING</span>`;
  const head = [m.title, m.round].filter(Boolean).join(' \u00b7 ');
  const rows = m.teams
    .map(
      (t, i) =>
        `<div class="w-team${m.batting === i || !m.live ? ' on' : ''}">${badge(t)}<b>${esc(t.name)}</b><span class="sc">${esc(t.score || '')}</span><span class="ov">${t.overs ? esc(t.overs) + ' ov' : ''}</span></div>`
    )
    .join('');
  const st = statusLine(m);
  return `<div class="w-title"><span>${esc(head)}</span>${pill}</div>${rows}${st ? `<div class="w-status">${esc(st)}</div>` : ''}`;
}

// "c Isaiah b Sanush Suryadev" split into how the batter got out and the bowler who took the wicket.
// A run out or a retirement has no bowler.
function dismissal(how) {
  const s = String(how || '').replace(/\u2020/g, '').trim(); // the dagger marks the wicketkeeper
  if (!s || /^not out$/i.test(s)) return { how: s ? 'Not out' : '', by: '' };
  const m = s.match(/^(.*?)(?:^|\s)b\s+(\S.*)$/i);
  if (!m || /^run\s*out/i.test(s)) return { how: s.replace(/^run\s*out/i, 'Run out'), by: '' };
  const pre = m[1].trim();
  const kind = !pre
    ? 'Bowled'
    : /^c\s*(&|and)$/i.test(pre)
      ? 'Caught & bowled'
      : /^lbw$/i.test(pre)
        ? 'LBW'
        : /^hit\s*wicket$/i.test(pre)
          ? 'Hit wicket'
          : /^c\s+/i.test(pre)
            ? 'Caught by ' + pre.replace(/^c\s+/i, '')
            : /^st\s+/i.test(pre)
              ? 'Stumped by ' + pre.replace(/^st\s+/i, '')
              : pre;
  return { how: kind, by: m[2].trim() };
}
const howHtml = (how) => {
  const x = dismissal(how);
  return x.how ? `<small>${esc(x.how)}${x.by ? ` <span class="w-by">Wicket: <b>${esc(x.by)}</b></span>` : ''}</small>` : '';
};

const batTable = (rows, withHow) =>
  `<table><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>${rows
    .map(
      (b) =>
        `<tr class="${b.out ? '' : 'in'}"><td class="n"><b>${esc(b.name)}${b.strike ? ' *' : ''}</b>${withHow ? howHtml(b.how) : ''}</td><td class="k">${esc(b.runs)}</td><td>${esc(b.balls)}</td><td>${esc(b.fours)}</td><td>${esc(b.sixes)}</td><td>${esc(b.sr)}</td></tr>`
    )
    .join('')}</tbody></table>`;
const bowlTable = (rows) =>
  `<table><thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead><tbody>${rows
    .map(
      (b) =>
        `<tr><td class="n"><b>${esc(b.name)}</b></td><td>${esc(b.overs)}</td><td>${esc(b.maidens)}</td><td>${esc(b.runs)}</td><td class="k">${esc(b.wickets)}</td><td>${esc(b.econ)}</td></tr>`
    )
    .join('')}</tbody></table>`;
const line = (label, value) => (value ? `<div class="w-line"><span>${esc(label)}</span><b>${esc(value)}</b></div>` : '');
const ballClass = (b) => (/wd/i.test(b) ? '' : /w/i.test(b) ? 'bw' : /6/.test(b) ? 'b6' : /4/.test(b) ? 'b4' : '');

function liveTab(m) {
  if (!m.live) {
    const st = statusLine(m);
    return `<div class="w-card"><div class="w-none">${esc(m.status === 'past' ? st || 'This match has finished.' : st || 'The match has not started yet.')}${m.status === 'past' ? '<br>Open the Scorecard tab for the full card.' : ''}</div></div>`;
  }
  const t = m.teams[m.batting] || {};
  const x = m.extra || {};
  const chips = [
    [t.rr, 'Run rate'],
    [m.chase && m.chase.rrr, 'Required'],
    [m.chase && m.chase.target, 'Target'],
    [x.projected, 'Projected'],
  ]
    .filter(([v]) => v)
    .map(([v, l]) => `<div><b>${esc(v)}</b><span>${l}</span></div>`)
    .join('');
  return (
    (chips ? `<div class="w-card"><div class="w-chips">${chips}</div></div>` : '') +
      (m.batters && m.batters.length ? `<div class="w-card">${batTable(m.batters)}</div>` : '') +
      (m.bowler ? `<div class="w-card">${bowlTable([m.bowler])}</div>` : '') +
      (m.recent && m.recent.length
        ? `<div class="w-card"><h3>This over</h3><div class="w-balls">${m.recent.map((b) => `<i class="${ballClass(b)}">${esc(b)}</i>`).join('')}</div></div>`
        : '') +
      (x.partnership || x.lastWicket
        ? `<div class="w-card">${line('Partnership', x.partnership)}${line('Last wicket', x.lastWicket)}</div>`
        : '') || `<div class="w-card"><div class="w-none">Waiting for the next ball.</div></div>`
  );
}
function cardTab(m) {
  const inns = (m.innings || []).filter((n) => (n.batAll && n.batAll.length) || (n.bowlAll && n.bowlAll.length));
  if (!inns.length) return `<div class="w-card"><div class="w-none">The full scorecard appears once the match starts.</div></div>`;
  return (
    `<button type="button" class="w-dl" data-dl><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>Download scorecard</button>` +
    inns
    .map(
      (n) => `<div class="w-card"><h3>${esc(n.team)}<b>${esc(n.score || '')}${n.overs ? ` (${esc(n.overs)} ov)` : ''}</b></h3>${batTable(n.batAll || [], true)}${line('Extras', n.extras)}</div>
      <div class="w-card"><h3>Bowling</h3>${bowlTable(n.bowlAll || [])}</div>`
    )
    .join('')
  );
}
function infoTab(m, d) {
  const rows =
    line('Match ID', d.mid) +
    line('Tournament', (d.tour && d.tour.name) || m.title) +
    line('Round', m.round) +
    line('Ground', m.ground) +
    line('Overs', m.overs ? String(m.overs) : '') +
    line('Toss', m.toss) +
    line('Start', when(m.startsAt));
  return `<div class="w-card">${rows || `<div class="w-none">No details yet.</div>`}</div>`;
}

// The full scorecard drawn on a canvas, 1080 px wide.
function cardPicture(m, d) {
  const inns = (m.innings || []).filter((n) => (n.batAll && n.batAll.length) || (n.bowlAll && n.bowlAll.length));
  const W = 1080, P = 36, BAT = 74, BOWL = 52, HEAD = 46, TITLE = 64;
  const st = statusLine(m), headH = 300 + (st ? 62 : 0);
  const innH = (n) => TITLE + HEAD + (n.batAll || []).length * BAT + 58 + 18 + TITLE + HEAD + (n.bowlAll || []).length * BOWL + 30;
  const H = headH + inns.reduce((a, n) => a + innH(n), 0) + 84;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  const F = (w, px, cond) => { c.font = `${w} ${px}px ${cond ? '"Barlow Condensed", ' : ''}Barlow, Arial, sans-serif`; };
  const text = (s, x, y, max, align) => { // one line, cut with "..." if it is too long
    s = String(s == null ? '' : s);
    c.textAlign = align || 'left';
    if (max && c.measureText(s).width > max) {
      while (s.length > 1 && c.measureText(s + '...').width > max) s = s.slice(0, -1);
      s += '...';
    }
    c.fillText(s, x, y);
  };
  const box = (x, y, w, h, r, fill) => {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fillStyle = fill; c.fill();
  };
  c.fillStyle = '#f6f1ee'; c.fillRect(0, 0, W, H);
  // top: brand, tournament, the two totals, the result
  c.fillStyle = '#3f0a0a'; c.fillRect(0, 0, W, headH - 24);
  c.fillStyle = '#e3211c'; c.fillRect(0, headH - 24, W, 6);
  c.fillStyle = '#fff'; F('italic 800', 40, true); text('SPORTSAAL SCORE', P, 62);
  F(600, 24); c.fillStyle = '#f3c9c7'; text(m.status === 'past' ? 'FULL SCORECARD' : m.live ? 'LIVE SCORECARD' : 'SCORECARD', W - P, 60, 0, 'right');
  F(500, 26); c.fillStyle = '#f1dedd'; text([m.title, m.round].filter(Boolean).join('  |  '), P, 108, W - P * 2);
  m.teams.forEach((t, i) => {
    const y = 170 + i * 58;
    c.fillStyle = '#fff'; F(700, 38); text(t.name, P, y, W - P * 2 - 330);
    F(800, 42); text(t.score || '', W - P - 150, y, 0, 'right');
    F(500, 26); c.fillStyle = '#f1dedd'; text(t.overs ? `(${t.overs} ov)` : '', W - P, y, 0, 'right');
  });
  if (st) { F(600, 28); c.fillStyle = '#ffd9a8'; text(st, P, 290, W - P * 2); }
  let y = headH;
  const cols = [W - P - 24, W - P - 144, W - P - 224, W - P - 304, W - P - 394]; // right edges: SR, 6s, 4s, B, R
  const bcols = [W - P - 24, W - P - 144, W - P - 244, W - P - 344, W - P - 444]; // Econ, W, R, M, O
  const thead = (first, names, edges) => {
    c.fillStyle = '#fff'; c.fillRect(P, y, W - P * 2, HEAD); F(600, 22); c.fillStyle = '#7a6a66'; text(first, P + 24, y + 31);
    names.forEach((n, i) => text(n, edges[i], y + 31, 0, 'right'));
    y += HEAD;
  };
  const rule = () => { c.fillStyle = '#eadfdb'; c.fillRect(P, y, W - P * 2, 1); };
  for (const n of inns) {
    const bat = n.batAll || [], bowl = n.bowlAll || [];
    box(P, y, W - P * 2, TITLE + HEAD + bat.length * BAT + 58, 18, '#fff');
    box(P, y, W - P * 2, TITLE, 18, '#fbeeed'); c.fillRect(P, y + 30, W - P * 2, TITLE - 30);
    F('italic 700', 32, true); c.fillStyle = '#3f0a0a'; text(String(n.team || '').toUpperCase(), P + 24, y + 43, W - P * 2 - 330);
    F(800, 32); c.fillStyle = '#14100f'; text(`${n.score || ''}${n.overs ? ` (${n.overs} ov)` : ''}`, W - P - 24, y + 43, 0, 'right');
    y += TITLE;
    thead('Batter', ['SR', '6s', '4s', 'B', 'R'], cols);
    for (const b of bat) {
      rule();
      const x = dismissal(b.how), nameW = cols[4] - 70 - (P + 24);
      F(700, 28); c.fillStyle = b.out ? '#14100f' : '#e3211c'; text(b.name, P + 24, y + 31, nameW);
      // the dismissal line is made a little smaller when it is long, so the wicket-taker's name is never cut off
      const how = x.how + (x.by ? '  |  Wicket: ' : '');
      F(500, 22); const w1 = c.measureText(how).width; F(700, 22); const full = w1 + (x.by ? c.measureText(x.by).width : 0);
      const px = Math.max(16, Math.min(22, Math.floor((22 * nameW) / (full || 1))));
      F(500, px); c.fillStyle = '#6b5d59'; text(how, P + 24, y + 60, nameW);
      if (x.by) { const w = Math.min(c.measureText(how).width, nameW - 40); F(700, px); c.fillStyle = '#14100f'; text(x.by, P + 24 + w, y + 60, nameW - w); }
      F(800, 28); c.fillStyle = '#14100f'; text(b.runs, cols[4], y + 44, 0, 'right');
      F(500, 26); [b.sr, b.sixes, b.fours, b.balls].forEach((v, i) => text(v, cols[i], y + 44, 0, 'right'));
      y += BAT;
    }
    rule(); F(500, 24); c.fillStyle = '#6b5d59'; text('Extras', P + 24, y + 37);
    F(700, 24); c.fillStyle = '#14100f'; text(n.extras || '0', W - P - 24, y + 37, W - P * 2 - 200, 'right');
    y += 58 + 18;
    box(P, y, W - P * 2, TITLE + HEAD + bowl.length * BOWL, 18, '#fff');
    box(P, y, W - P * 2, TITLE, 18, '#fbeeed'); c.fillRect(P, y + 30, W - P * 2, TITLE - 30);
    F('italic 700', 30, true); c.fillStyle = '#3f0a0a'; text('BOWLING', P + 24, y + 42);
    y += TITLE;
    thead('Bowler', ['Econ', 'W', 'R', 'M', 'O'], bcols);
    for (const b of bowl) {
      rule();
      F(600, 26); c.fillStyle = '#14100f'; text(b.name, P + 24, y + 35, bcols[4] - 90 - (P + 24));
      F(500, 26); [b.econ, null, b.runs, b.maidens, b.overs].forEach((v, i) => { if (v != null) text(v, bcols[i], y + 35, 0, 'right'); });
      F(800, 26); text(b.wickets, bcols[1], y + 35, 0, 'right');
      y += BOWL;
    }
    y += 30;
  }
  F(500, 22); c.fillStyle = '#7a6a66';
  text([d.mid ? 'Match ID ' + d.mid : '', m.ground, when(m.startsAt)].filter(Boolean).join('  |  '), P, y + 34, W - P * 2 - 320);
  text('Scorecard by Sportsaal Score', W - P, y + 34, 0, 'right');
  return cv;
}

export function mountWatch(root, search) {
  const $ = (id) => root.querySelector('#' + id);
  const params = new URLSearchParams(search);
  const V = params.get('v') || '';
  const M = (params.get('m') || '').toUpperCase();
  const ASK = /^M\d{6}$/.test(M) ? 'm=' + M : /^w[a-f0-9]{11}$/.test(V) ? 'v=' + V : '';

  let tab = '';
  let tabPicked = false;
  let shownYt = null;
  let lastDrawn = '';
  let shownMatch = null;
  let shownData = null;
  const toast = makeToast(root);
  // The score can be held back a few seconds so it does not run ahead of the YouTube picture.
  // Each answer is kept with the time it arrived; the one shown is the newest that is old enough.
  const held = [];
  function pick(delaySecs) {
    const cutoff = Date.now() - delaySecs * 1000;
    let use = held[0];
    for (const h of held) if (h.at <= cutoff) use = h;
    while (held.length > 1 && held[1].at <= cutoff) held.shift();
    return use ? use.data : null;
  }

  function draw(d) {
    const m = withEdits(d);
    shownMatch = m;
    shownData = d;
    // The YouTube player is only touched when the video changes, so it never restarts while someone is watching.
    if (d.yt !== shownYt) {
      shownYt = d.yt;
      $('videoBox').hidden = !d.yt;
      $('main').classList.toggle('novideo', !d.yt);
      $('yt').src = d.yt ? `https://www.youtube.com/embed/${encodeURIComponent(d.yt)}?playsinline=1&rel=0` : 'about:blank';
    }
    if (!tabPicked) tab = m && !m.live && m.status === 'past' ? 'card' : 'live';
    const sig = JSON.stringify([m, d.colours, d.logos, d.wait, tab, d.mid, d.tour]);
    if (sig === lastDrawn) return;
    lastDrawn = sig;
    document.title = m
      ? `${m.teams.map((t) => `${t.short} ${t.score || ''}`.trim()).join(' v ')} \u00b7 Sportsaal Score`
      : 'Live score \u00b7 Sportsaal Score';
    const c = d.colours || {};
    if (/^#[0-9a-f]{6}$/i.test(c.a) && /^#[0-9a-f]{6}$/i.test(c.b)) {
      $('stripe').style.background = `linear-gradient(90deg, ${c.a} 50%, ${c.b} 50%)`;
    }
    const brand = safeUrl(d.logos && d.logos.brand);
    $('brandLogo').hidden = !brand;
    if (brand && $('brandLogo').getAttribute('src') !== brand) $('brandLogo').src = brand;
    $('hero').innerHTML = hero(m, d);
    const tour = d.tour && /^T\d{5}$/.test(d.tour.id) ? d.tour : null;
    $('tour').hidden = !tour;
    if (tour) {
      $('tour').setAttribute('href', '/score/find?id=' + tour.id);
      $('tour').innerHTML = `<span>${esc(tour.name)}</span><b>All matches \u203a</b>`;
    }
    if (d.mid && m && /^M\d{6}$/.test(d.mid)) {
      try {
        const was = JSON.parse(localStorage.getItem('sportsaal.recent') || '[]').filter((x) => x && x.id !== d.mid);
        localStorage.setItem(
          'sportsaal.recent',
          JSON.stringify([{ id: d.mid, label: m.teams.map((t) => t.name).join(' v ').slice(0, 80) }, ...was].slice(0, 8))
        );
      } catch {
        // private browsing
      }
    }
    $('foot').innerHTML = (d.mid ? `Match ID <b>${esc(d.mid)}</b> \u00b7 ` : '') + 'Scorecard by Sportsaal Score';
    $('tabs').hidden = !m;
    root.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    $('body').innerHTML = !m ? '' : tab === 'card' ? cardTab(m) : tab === 'info' ? infoTab(m, d) : liveTab(m);
  }

  function problem(text) {
    $('main').hidden = true;
    $('yt').src = 'about:blank';
    shownYt = null;
    lastDrawn = '';
    $('problem').hidden = false;
    $('problem').textContent = text;
    $('problemMore').hidden = false;
  }

  let stopped = false;
  let latest = null;
  async function poll() {
    if (stopped || document.hidden) return;
    let r;
    try {
      r = await (await fetch('/api/score/watch?' + ASK, { cache: 'no-store' })).json();
    } catch {
      return; // keep the last score on a network blip
    }
    if (stopped) return;
    if (!r.ok) {
      if (!latest || r.error) problem(r.error || 'This scorecard could not be opened.');
      return;
    }
    latest = r;
    held.push({ at: Date.now(), data: r });
    if (held.length > 60) held.shift();
    show();
  }
  function show() {
    if (!latest || stopped) return;
    const now = pick(latest.delay);
    if (!now) return;
    $('problem').hidden = true;
    $('problemMore').hidden = true;
    $('main').hidden = false;
    // The video link and the look follow the studio at once; only the score is held back.
    draw({ ...latest, match: now.match, wait: now.wait });
  }

  const onTab = (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) {
      tab = b.dataset.tab;
      tabPicked = true;
      show();
    }
  };
  $('tabs').addEventListener('click', onTab);
  // Download scorecard: the full card drawn as one picture (PNG), easy to save and to send on WhatsApp.
  async function downloadCard() {
    if (!shownMatch) return;
    toast('Making the scorecard picture...');
    try {
      await Promise.all(
        ['700 28px Barlow', '500 22px Barlow', '800 28px Barlow', '600 26px Barlow', 'italic 700 32px "Barlow Condensed"', 'italic 800 40px "Barlow Condensed"'].map((f) =>
          document.fonts.load(f)
        )
      );
    } catch {
      // draw with the fallback font
    }
    const m = shownMatch;
    const cv = cardPicture(m, shownData);
    const name = `scorecard-${shownData.mid || m.teams.map((t) => t.short).join('-v-') || 'match'}.png`.replace(/[^\w.-]+/g, '');
    cv.toBlob(async (blob) => {
      if (!blob) return toast('The picture could not be made on this phone.');
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      // iPhones do not save a download from an installed app; there the Share sheet has "Save Image".
      if (isIos() && file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: document.title });
        } catch {
          // closed the share sheet
        }
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast('Scorecard saved to your downloads.');
    }, 'image/png');
  }
  const onBody = (e) => {
    if (e.target.closest('[data-dl]')) downloadCard();
  };
  $('body').addEventListener('click', onBody);

  if (!ASK) {
    problem('This link is not complete. Ask the organiser to send the scorecard link again.');
    return () => {
      stopped = true;
      $('tabs').removeEventListener('click', onTab);
      $('body').removeEventListener('click', onBody);
    };
  }

  poll();
  const pollId = setInterval(poll, POLL_MS);
  const showId = setInterval(show, 1000); // moves the held-back score forward between answers
  const onVisible = () => {
    if (!document.hidden) poll();
  };
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    stopped = true;
    clearInterval(pollId);
    clearInterval(showId);
    document.removeEventListener('visibilitychange', onVisible);
    $('tabs').removeEventListener('click', onTab);
    $('body').removeEventListener('click', onBody);
    const yt = $('yt');
    if (yt) yt.src = 'about:blank';
  };
}
