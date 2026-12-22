// Sportsaal Score search page. Type a match id (M123456) to open that scorecard, or a tournament id (T12345)
// to see the tournament's matches. /score/find?id=T12345 opens a tournament directly, so it can be shared.
// Ported from the standalone app's find.js. Returns a cleanup function.
import { esc, findLinkOf, safeUrl } from './publicShared.js';

const RECENT = 'sportsaal.recent';
const PILL = {
  live: `<span class="w-pill live">LIVE</span>`,
  past: `<span class="w-pill">FINISHED</span>`,
  upcoming: `<span class="w-pill">UPCOMING</span>`,
};

// What was opened on this phone before, newest first. Kept on the phone only.
function recent() {
  try {
    const r = JSON.parse(localStorage.getItem(RECENT) || '[]');
    return Array.isArray(r) ? r.filter((x) => x && /^[MT]\d{5,6}$/.test(x.id)) : [];
  } catch {
    return [];
  }
}
function remember(id, label) {
  try {
    localStorage.setItem(
      RECENT,
      JSON.stringify([{ id, label: String(label || '').slice(0, 80) }, ...recent().filter((x) => x.id !== id)].slice(0, 8))
    );
  } catch {
    // private browsing
  }
}
function when(s) {
  const d = new Date(s);
  return s && !isNaN(d) ? d.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
}
const badge = (t) => {
  const src = safeUrl(t.logo);
  return `<span class="w-badge">${src ? `<img src="${esc(src)}" alt="" data-short="${esc(t.short)}" />` : esc(t.short)}</span>`;
};

export function mountFind(root, search, navigate) {
  const $ = (id) => root.querySelector('#' + id);
  const ID = new URLSearchParams(search).get('id') || '';
  const timers = [];
  let stopped = false;

  let inTour = false; // a tournament's own page does not repeat its name on every match
  function item(m) {
    const line = m.line || (m.status === 'upcoming' && when(m.startsAt) ? 'Starts ' + when(m.startsAt) : '');
    return `<a class="f-item" href="/score/watch?m=${esc(m.id)}">
      <div class="f-top"><span>${esc([m.id, !inTour && m.title, m.round].filter(Boolean).join(' \u00b7 '))}${m.video ? ' \u00b7 Video' : ''}</span>${PILL[m.status] || PILL.upcoming}</div>
      ${m.teams.map((t) => `<div class="f-team">${badge(t)}<b>${esc(t.name)}</b><span class="sc">${esc(t.score)}</span><span class="ov">${t.overs ? esc(t.overs) + ' ov' : ''}</span></div>`).join('')}
      ${line ? `<div class="f-line">${esc(line)}</div>` : ''}</a>`;
  }

  // ----- a tournament -----
  let drawn = '';
  function drawTour(d) {
    const sig = JSON.stringify(d);
    if (sig === drawn) return;
    drawn = sig;
    document.title = `${d.name} \u00b7 Sportsaal Score`;
    $('tName').textContent = d.name;
    $('tMeta').innerHTML = [d.place && esc(d.place), d.by && 'By ' + esc(d.by), `Tournament ID <b>${esc(d.id)}</b>`]
      .filter(Boolean)
      .join(' \u00b7 ');
    const c = d.colours || {};
    if (/^#[0-9a-f]{6}$/i.test(c.a) && /^#[0-9a-f]{6}$/i.test(c.b)) {
      $('stripe').style.background = `linear-gradient(90deg, ${c.a} 50%, ${c.b} 50%)`;
    }
    const logo = safeUrl(d.logo);
    $('brandLogo').hidden = !logo;
    if (logo && $('brandLogo').getAttribute('src') !== logo) $('brandLogo').src = logo;
    inTour = true;
    const group = (title, list) => (list.length ? `<h2 class="f-h">${title}</h2><div class="f-list">${list.map(item).join('')}</div>` : '');
    const by = (s) => d.matches.filter((m) => m.status === s);
    $('tLists').innerHTML =
      group('Live now', by('live')) + group('Upcoming', by('upcoming')) + group('Finished', by('past').reverse()) ||
      `<div class="w-card" style="margin-top:16px"><div class="w-none">No matches have been added to this tournament yet. They appear here by themselves.</div></div>`;
    remember(d.id, d.name);
  }
  async function loadTour(id) {
    if (document.hidden || stopped) return;
    let r;
    try {
      r = await (await fetch('/api/score/find?id=' + encodeURIComponent(id), { cache: 'no-store' })).json();
    } catch {
      return;
    }
    if (stopped) return;
    if (r.ok && r.kind === 'tournament') {
      $('searchBox').hidden = true;
      $('tourBox').hidden = false;
      $('share').hidden = false;
      return drawTour(r);
    }
    if (r.ok && r.kind === 'match') return navigate(findLinkOf(r.id), { replace: true });
    if (!drawn) {
      showSearch();
      $('q').value = id;
      $('say').textContent = r.error || 'That could not be opened.';
    }
  }

  // ----- the search -----
  const tourItem = (t) => `<a class="f-item" href="/score/find?id=${esc(t.id)}">
      <div class="f-top"><span>${esc(t.id)} \u00b7 Tournament</span>${PILL[t.status] || ''}</div>
      <div class="f-tname">${esc(t.name)}</div>
      <div class="f-tmeta">${esc([t.place, t.by && 'By ' + t.by, t.matches + (t.matches === 1 ? ' match' : ' matches')].filter(Boolean).join(' \u00b7 '))}</div></a>`;
  // The home page: everything, as Live / Upcoming / Past. Tournaments sit in the same three groups.
  let allDrawn = '';
  let allTab = '';
  let allPicked = false;
  let lastAll = null;
  function drawAll(d) {
    const groups = {
      live: [...d.tournaments.filter((t) => t.status === 'live').map(tourItem), ...d.live.map(item)],
      upcoming: [...d.tournaments.filter((t) => t.status === 'upcoming').map(tourItem), ...d.upcoming.map(item)],
      past: [...d.tournaments.filter((t) => t.status === 'past').map(tourItem), ...d.past.map(item)],
    };
    if (!allPicked) allTab = groups.live.length ? 'live' : groups.upcoming.length ? 'upcoming' : 'past';
    const sig = JSON.stringify([d, allTab]);
    if (sig === allDrawn) return;
    allDrawn = sig;
    inTour = false;
    const EMPTY = {
      live: 'No match is live right now.',
      upcoming: 'No upcoming matches or tournaments yet.',
      past: 'No finished matches yet.',
    };
    $('all').innerHTML = `<nav class="w-tabs f-tabs" role="tablist">${[
      ['live', 'Live'],
      ['upcoming', 'Upcoming'],
      ['past', 'Past'],
    ]
      .map(
        ([k, label]) =>
          `<button type="button" role="tab" data-all="${k}" aria-selected="${k === allTab}">${label}${groups[k].length ? ` <i>${groups[k].length}</i>` : ''}</button>`
      )
      .join('')}</nav>
      <div class="f-list">${groups[allTab].join('') || `<div class="w-card"><div class="w-none">${EMPTY[allTab]}</div></div>`}</div>`;
  }
  async function loadAll() {
    if (document.hidden || stopped || $('searchBox').hidden) return;
    try {
      const r = await (await fetch('/api/score/find', { cache: 'no-store' })).json();
      if (!stopped && r.ok && r.kind === 'all') {
        lastAll = r;
        drawAll(r);
      }
    } catch {
      // keep what is shown
    }
  }
  const onTabClick = (e) => {
    const b = e.target.closest('[data-all]');
    if (b && lastAll) {
      allTab = b.dataset.all;
      allPicked = true;
      drawAll(lastAll);
    }
  };
  root.addEventListener('click', onTabClick);

  function showSearch() {
    $('tourBox').hidden = true;
    $('searchBox').hidden = false;
    $('topFind').hidden = true; // the page has its own big search box
    document.title = 'Sportsaal Score \u00b7 Live cricket scores and video';
    loadAll();
    const list = recent();
    $('recent').innerHTML = list.length
      ? `<h2 class="f-h">Opened on this phone</h2><div class="f-list">${list
          .map(
            (x) =>
              `<a class="f-item f-recent" href="${findLinkOf(x.id)}"><b>${esc(x.id)}</b><span>${esc(x.label || (x.id[0] === 'T' ? 'Tournament' : 'Match'))}</span></a>`
          )
          .join('')}</div>`
      : '';
  }
  const onSubmit = async (e) => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (!q) return;
    $('say').textContent = 'Looking\u2026';
    let r;
    try {
      r = await (await fetch('/api/score/find?id=' + encodeURIComponent(q), { cache: 'no-store' })).json();
    } catch {
      $('say').textContent = 'Could not reach Sportsaal Score. Check your internet and try again.';
      return;
    }
    if (!r.ok) {
      $('say').textContent = r.error || 'That could not be found.';
      return;
    }
    $('say').textContent = '';
    navigate(findLinkOf(r.id));
  };
  $('form').addEventListener('submit', onSubmit);

  let onVisible;
  if (ID) {
    $('topFind').hidden = false;
    loadTour(ID);
    timers.push(setInterval(() => drawn && loadTour(ID), 15000));
    onVisible = () => !document.hidden && drawn && loadTour(ID);
  } else {
    showSearch();
    timers.push(setInterval(loadAll, 15000));
    onVisible = loadAll;
  }
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    stopped = true;
    timers.forEach(clearInterval);
    document.removeEventListener('visibilitychange', onVisible);
    root.removeEventListener('click', onTabClick);
    $('form').removeEventListener('submit', onSubmit);
  };
}
