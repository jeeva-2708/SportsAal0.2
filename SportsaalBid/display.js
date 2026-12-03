// Shared bits for the read-only live pages (teams view, big screen, overlay).
function liveInfo() {
  const l = DB.live;
  const p = l?.player_id ? player(l.player_id) : null;
  const phase = l?.phase || "idle";
  return {
    l, p, phase,
    active: !!liveActive(),
    sold: phase === "sold", unsold: phase === "unsold",
    buyer: l?.result?.team_id ? team(l.result.team_id) : null,
    amount: phase === "sold" ? l?.result?.amount : l?.bid,
    next: l ? l.bid + stepFor(l.bid) : 0,
  };
}

// Team purse strip: balance, max bid, and "can't bid" for the current amount.
function teamStripHTML(compactMode = false) {
  const info = liveInfo();
  return DB.teams.map((t) => {
    const st = bidState(t), cant = st === "cant";
    const mb = maxBid(t);
    return `<div class="ts ${cant ? "cant" : ""} ${st === "last" ? "last" : ""} ${info.sold && info.buyer?.id === t.id ? "won" : ""}" style="--tc:${esc(t.color)}">
      <span class="ts-code">${teamMark(t)}</span>
      <div class="ts-txt"><b>${esc(compactMode ? t.short : t.name)}</b><small>${compact(balance(t))}${mb >= 0 ? " · max " + compact(mb) : " · full"}</small></div>
      ${bidTag(st, "ts-out")}</div>`;
  }).join("");
}

// What the auctioneer chose to show: 'live' | 'balances' | 'results'.
const screenMode = () => DB.live?.screen || "live";

// Columns/rows for the team grids: up to 4 across, then 2 or 3 rows.
function gridVars() {
  const n = Math.max(1, DB.teams.length);
  const cols = n <= 4 ? n : n <= 10 ? Math.ceil(n / 2) : Math.ceil(n / 3);
  return `--cols:${cols};--gr:${Math.ceil(n / cols)}`;
}

// Every team's balance, max bid and squad size.
function balancesHTML() {
  const s = settings();
  const cards = DB.teams.map((t) => {
    const mb = maxBid(t), n = squadOf(t).length;
    const pct = Math.min(100, (spent(t) / Math.max(1, s.purse)) * 100);
    return `<div class="bal" style="--tc:${esc(t.color)}">
      <div class="bal-top"><span class="bal-code">${teamMark(t)}</span><b>${esc(t.name)}</b></div>
      <small class="bal-lbl">BALANCE</small>
      <div class="bal-amt">${inr(balance(t))}</div>
      <div class="bal-sub"><span>Max bid <b>${mb < 0 ? "Squad full" : inr(mb)}</b></span><span>Players <b>${n}/${s.maxSquad}</b></span><span>Spent <b>${inr(spent(t))}</b></span></div>
      <div class="bal-bar"><span style="width:${pct}%"></span></div></div>`;
  }).join("");
  return `<div class="mode-head"><span class="mode-kicker">${esc(DB.league.name)}</span><h1>💰 Team balances</h1><p>Purse ${inr(s.purse)} per team · squad ${s.minSquad}–${s.maxSquad}</p></div>
    <div class="bal-grid" style="${gridVars()}">${cards || `<p class="muted">No teams yet.</p>`}</div>`;
}

// Big-screen results layout: pick teams-per-row and list columns inside each card
// so every player fits at the largest readable size (1920×1080 stage).
function resultsLayout(n, P) {
  const W = 1820, H = 800, gap = 22, hdr = 72, pad = 30;
  let best = null;
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    if (c > 1 && Math.ceil(n / (c - 1)) === r) continue; // same rows, fewer columns is wider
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
// Too many teams/players for one screen: show them in pages that rotate.
const RES_MIN_FONT = 15;
let RES_PAGE = 0, RES_PAGES = 1;
function resultsPaging(teams) {
  const P = (list) => Math.max(1, ...list.map((t) => squadOf(t).length));
  let per = teams.length;
  while (per > 1 && resultsLayout(per, P(teams)).font < RES_MIN_FONT) per--;
  per = Math.ceil(teams.length / Math.ceil(teams.length / per)); // even pages: 8 teams → 4 + 4, not 5 + 3
  const pages = [];
  for (let i = 0; i < teams.length; i += per) pages.push(teams.slice(i, i + per));
  return pages.length ? pages : [[]];
}

// Every team's squad: the players they bought, most expensive first.
// bigScreen = true sizes everything to fit the 1920×1080 stage (with pages if needed).
function resultsHTML(bigScreen) {
  const sold = DB.players.filter((p) => p.status === "sold");
  const total = sold.reduce((a, p) => a + p.price, 0);
  let teams = DB.teams, style = gridVars(), pageNote = "";
  if (bigScreen) {
    const pages = resultsPaging(DB.teams);
    RES_PAGES = pages.length; RES_PAGE = RES_PAGE % RES_PAGES;
    teams = pages[RES_PAGE];
    const L = resultsLayout(Math.max(1, teams.length), Math.max(1, ...teams.map((t) => squadOf(t).length)));
    style = `--cols:${L.c};--gr:${L.r};--k:${L.k};--rows:${L.lines};--fs:${L.font.toFixed(1)}px`;
    if (RES_PAGES > 1) pageNote = ` · page ${RES_PAGE + 1} of ${RES_PAGES}`;
  }
  const cols = teams.map((t) => {
    const sq = squadOf(t).slice().sort((a, b) => b.price - a.price);
    return `<div class="res-team" style="--tc:${esc(t.color)}">
      <header><span class="bal-code">${teamMark(t)}</span><div><b>${esc(t.name)}</b><small>${sq.length} player${sq.length === 1 ? "" : "s"} · spent ${inr(spent(t))} · left ${inr(balance(t))}</small></div></header>
      <ol>${sq.length ? sq.map((p) => `<li><span class="res-av">${avatarHTML(p)}</span><span class="res-name">#${p.no} ${esc(p.name)}<small>${esc(p.role)}</small></span><b>${inr(p.price)}</b></li>`).join("") : `<li class="res-empty">No players yet</li>`}</ol>
    </div>`;
  }).join("");
  const done = settings().ended ? " · AUCTION COMPLETE" : "";
  return `<div class="mode-head"><span class="mode-kicker">${esc(DB.league.name)}${done}</span><h1>🏆 ${settings().ended ? "Final squads" : "Auction results"}</h1><p>${sold.length} players sold · ${inr(total)} spent${pageNote}</p></div>
    <div class="res-grid" style="${style}">${cols || `<p class="muted">No teams yet.</p>`}</div>`;
}

// Detect a fresh Sold/Unsold so pages can animate it once.
let lastResultAt = null;
function freshResult() {
  const at = DB.live?.result?.at || null;
  const fresh = at && at !== lastResultAt && lastResultAt !== null;
  if (lastResultAt === null) lastResultAt = at || "";
  else if (at) lastResultAt = at;
  return fresh;
}

async function startDisplay(render) {
  try {
    await loadLeague();
    freshResult();
    render();
    subscribeLeague(() => render());
  } catch (err) { fatal(err.message); }
}
