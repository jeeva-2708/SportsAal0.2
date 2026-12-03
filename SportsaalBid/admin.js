// Auctioneer console. Flow: 1 load player · 2 bid ↑/↓ · 3 Ctrl+S sold / Ctrl+U unsold · 4 team letter + Enter.
// Local state updates instantly; every action is sent to the database through a queue so order is preserved.
let pending = null;   // "sold" | "unsold" while the sale box is open
let pickTeam = null;  // team chosen in the sale box
let muted = false;
try { muted = localStorage.getItem("pitchbid-muted") === "1"; } catch {}

// ---------- ordered server queue ----------
const queue = [];
let busy = false;
function send(name, extra = {}) {
  return new Promise((resolve, reject) => { queue.push({ name, args: { p_league: LEAGUE, p_key: KEY, ...extra }, resolve, reject }); pump(); });
}
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const job = queue.shift();
    try {
      const data = await rpc(job.name, job.args);
      if (data && data.league_id && !queue.length) setLive(data); // newest server state for the live row
      job.resolve(data);
    } catch (err) {
      job.reject(err);
      queue.length = 0; // drop anything built on top of the failed step
      try { await loadLeague(); } catch {}
    }
  }
  busy = false;
  renderAll();
}

// ---------- sound ----------
let actx;
function beep(freq = 880, dur = 0.09) {
  if (muted) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.12, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.start(); o.stop(actx.currentTime + dur);
  } catch {}
}

// ---------- 1. load player ----------
async function loadPlayer(p) {
  if (!p) return;
  if (liveActive()) return toast("Finish the current player first (Sold or Unsold).", "warn");
  if (p.status === "sold") return toast(`#${p.no} ${p.name} is already sold.`, "warn");
  if (settings().ended) return toast("The auction has ended — click “Reopen auction” to continue.", "warn");
  if (needsStart()) return toast("Click “▶ Start auction” first.", "warn");
  try {
    if (screenMode() !== "live") setScreen("live"); // bring the big screen back to the auction
    await send("auc_load_player", { p_player: p.id });
    $("#pickNo").value = ""; $("#pickNo").blur(); renderPickPreview();
    beep(760);
  } catch (err) { toast(err.message, "warn"); }
}
function pickByNumber(n) {
  const p = DB.players.find((x) => x.no === n);
  if (!p) return toast(`No player with number #${n}.`, "warn");
  loadPlayer(p);
}
function nextPlayer() {
  let pool = DB.players.filter((p) => p.status === "available");
  if (!pool.length) pool = DB.players.filter((p) => p.status === "unsold");
  if (!pool.length) return toast("Every player has been sold. 🏆");
  loadPlayer(pool[Math.floor(Math.random() * pool.length)]);
}

// ---------- 2. bidding ----------
// No countdown: bidding stays open until the auctioneer presses Ctrl+S (sold) or Ctrl+U (unsold).
function raise() {
  if (!liveActive()) return toast("Load a player first — press # and type the number.");
  const l = DB.live;
  const nb = l.bid + stepFor(l.bid);
  l.bid = nb; l.log = [nb, ...(l.log || [])].slice(0, 60); l.phase = "bidding";
  beep(990);
  renderConsole();
  const b = $("#bidBtn"); b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump");
  send("auc_set_bid", { p_bid: nb, p_log: l.log, p_restart: false }).catch((e) => toast(e.message, "warn"));
}
function lower() {
  const l = DB.live;
  if (!liveActive() || !l.log?.length) return;
  l.log = l.log.slice(1);
  l.bid = l.log[0] ?? player(l.player_id).base;
  beep(600);
  renderConsole();
  send("auc_set_bid", { p_bid: l.bid, p_log: l.log, p_restart: false }).catch((e) => toast(e.message, "warn"));
}
// ---------- 3 & 4. sale box ----------
function askConfirm(kind) {
  if (!liveActive()) return toast("Load a player first.");
  const l = DB.live;
  pending = kind; pickTeam = null;
  l.phase = "hammer"; // screens show "GOING… GOING…" while the sale box is open
  send("auc_set_timer", { p_paused: true, p_phase: "hammer" }).catch(() => {});
  $("#confirmModal").hidden = false;
  renderConfirm(); renderConsole();
}
function renderConfirm(msg = "", warn = false) {
  if (!pending || !DB.live?.player_id) return;
  const l = DB.live, p = player(l.player_id), sold = pending === "sold";
  setHTML($("#cfAvatar"), avatarHTML(p));
  $("#cfTitle").textContent = `#${p.no} ${p.name}`;
  $("#cfKicker").textContent = sold ? "SOLD — SELECT THE BUYING TEAM" : "CONFIRM UNSOLD";
  $("#cfAmount").textContent = sold ? inr(l.bid) : "UNSOLD";
  $("#cfAmount").classList.toggle("unsold", !sold);
  $("#cfTeams").hidden = !sold;
  $("#cfSwitch").textContent = sold ? "Unsold (Ctrl+U)" : "Sold (Ctrl+S)";
  $("#cfSwitch").className = "btn " + (sold ? "btn-unsold" : "btn-outline");
  if (sold) {
    $("#cfTeams").innerHTML = DB.teams.map((t) => {
      const ok = canAfford(t, l.bid);
      return `<button class="cf-team ${pickTeam === t.id ? "on" : ""}" data-pick="${t.id}" ${ok ? "" : "disabled"} title="${ok ? "" : esc(whyNot(t))}">
        <span class="code" style="background:${esc(t.color)}">${teamMark(t)}</span>
        <span><b>${esc(t.name)}</b><small>${ok ? compact(balance(t)) + " left" : squadFull(t) ? "Squad full" : "Max " + compact(maxBid(t))}</small></span>
        ${t.key ? `<kbd>${esc(t.key)}</kbd>` : ""}</button>`;
    }).join("") || `<p class="muted">No teams yet — the organizer adds them.</p>`;
  }
  const t = pickTeam ? team(pickTeam) : null;
  const sub = $("#cfSub");
  sub.textContent = msg || (!sold ? "The player goes back to the pool. Press Enter to confirm."
    : !t ? "Press the team's letter (or click it), then Enter."
    : `${t.name} → balance after sale ${inr(balance(t) - l.bid)}. Press Enter to confirm.`);
  sub.classList.toggle("warn", warn);
  $("#cfYes").disabled = sold && !t;
}
function choose(id) {
  const t = team(id);
  if (!t || pending !== "sold") return;
  if (!canAfford(t, DB.live.bid)) { beep(200, 0.15); return renderConfirm(whyNot(t) + ".", true); }
  pickTeam = t.id; beep(880, 0.05); renderConfirm();
}
function cancelConfirm() {
  if (!pending) return;
  pending = null; pickTeam = null; $("#confirmModal").hidden = true;
  if (liveActive()) { DB.live.phase = "bidding"; send("auc_set_timer", { p_paused: true, p_phase: "bidding" }).catch(() => {}); }
  renderConsole();
}
async function doConfirm() {
  if (!pending) return;
  const l = DB.live, p = player(l.player_id);
  if (pending === "sold") {
    const t = pickTeam ? team(pickTeam) : null;
    if (!t) return renderConfirm("Select the buying team first — press its letter.", true);
    if (!canAfford(t, l.bid)) return renderConfirm(whyNot(t) + ".", true);
    $("#cfYes").disabled = true;
    try {
      await send("auc_sell", { p_team: t.id });
      pending = null; pickTeam = null; $("#confirmModal").hidden = true;
      showBanner("sold", "SOLD! " + inr(l.bid), `#${p.no} ${p.name} → ${t.name}`);
      beep(520, 0.25);
    } catch (err) { renderConfirm(err.message, true); }
  } else {
    try {
      await send("auc_unsold");
      pending = null; $("#confirmModal").hidden = true;
      showBanner("unsold", "UNSOLD", `#${p.no} ${p.name}`);
      beep(220, 0.25);
    } catch (err) { renderConfirm(err.message, true); }
  }
}
async function undoResult() {
  if (!confirm("Undo the last Sold/Unsold and put the player back on the block?")) return;
  try { await send("auc_undo_result"); toast("Result undone — player is back on the block"); } catch (err) { toast(err.message, "warn"); }
}

// ---------- big screen mode: live / team balances / final results ----------
const screenMode = () => DB.live?.screen || "live";
const SCREEN_NAMES = { live: "the live auction", balances: "team balances", results: "final results" };
async function setScreen(mode) {
  if (!DB.live) return;
  const prev = screenMode();
  DB.live.screen = mode;
  renderScreenSeg();
  try {
    await send("auc_set_screen", { p_screen: mode });
    if (mode !== prev) toast(`Big screen & teams link now show ${SCREEN_NAMES[mode]}`);
  } catch (err) {
    DB.live.screen = prev; renderScreenSeg();
    toast(/auc_set_screen|screen/.test(err.message) ? "This needs the database update — run sql/003_screen_mode.sql in Supabase." : err.message, "warn");
  }
}
function renderScreenSeg() {
  $$("#screenSeg [data-screen]").forEach((b) => b.classList.toggle("on", b.dataset.screen === screenMode()));
}
$("#screenSeg").addEventListener("click", (e) => { const b = e.target.closest("[data-screen]"); if (b) setScreen(b.dataset.screen); });

// ---------- start auction (rental leagues: starts the 12-hour access time) ----------
const needsStart = () => !!(ACCESS && ACCESS.customer && !ACCESS.started_at);
async function startAuction() {
  if (!needsStart()) return;
  const until = new Date(Date.now() + 12 * 3600000).toISOString();
  if (!confirm(`Start the auction now?\n\n⏱ Your access time starts now: up to 12 hours (until about ${whenText(until)}).\nAfter you End the auction, access closes 5 hours later.\n\nMake sure teams and players are ready.`)) return;
  try {
    await rpc("auc_start_auction", { p_league: LEAGUE, p_key: KEY });
    await refreshAccess();
    renderAll();
    toast("▶ Auction started. Load the first player.");
  } catch (err) { toast(err.message, "warn"); }
}
$("#startBtn").addEventListener("click", startAuction);

// ---------- end auction ----------
async function saveEnded(ended) {
  const next = { ...settings(), ended, endedAt: ended ? new Date().toISOString() : null };
  DB.league = await rpc("auc_save_settings", { p_league: LEAGUE, p_key: KEY, p_name: DB.league.name, p_settings: next });
}
async function endAuction() {
  if (liveActive()) return toast("Finish the current player first (Sold or Unsold).", "warn");
  const d = resultData();
  let rental = "";
  if (ACCESS && ACCESS.customer) {
    rental = ACCESS.first_ended_at
      ? `\n\n⏱ Access still closes at ${whenText(ACCESS.ends_at)} (counted from your first End auction).`
      : `\n\n⚠ IMPORTANT: your access will close 5 HOURS after this first End auction (at about ${whenText(new Date(Date.now() + 5 * 3600000).toISOString())}).\nYou can still Reopen and make changes until then. Ending again later does not add time.\nDownload the Excel/PDF before then.`;
  }
  if (!confirm(`End the auction?\n\n${d.soldCount} players sold · ${inr(d.total)} spent.\nThe big screen and teams link will show the final results, and you can download them as Excel or PDF.${rental}`)) return;
  try {
    await saveEnded(true);
    if (ACCESS && ACCESS.customer) await refreshAccess();
    await setScreen("results");
    renderAll();
    toast("🏁 Auction ended — final results are on the big screen");
  } catch (err) { toast(err.message, "warn"); }
}
async function reopenAuction() {
  if (!confirm("Reopen the auction so you can keep loading players?")) return;
  try { await saveEnded(false); await setScreen("live"); renderAll(); toast("Auction reopened"); } catch (err) { toast(err.message, "warn"); }
}
$("#endBtn").addEventListener("click", endAuction);
$("#reopenBtn").addEventListener("click", reopenAuction);

// ---------- rendering ----------
function renderConsole() {
  renderScreenSeg();
  const ended = !!settings().ended;
  $("#endedBar").hidden = !ended;
  $("#startBtn").hidden = !needsStart();
  $("#endBtn").hidden = ended || needsStart();
  const l = DB.live, s = settings(), active = liveActive();
  const p = l?.player_id ? player(l.player_id) : null;
  $("#leagueName").textContent = DB.league.name;
  const phase = !l || l.phase === "idle" ? "AUCTION LOBBY" : l.phase === "hammer" ? "HAMMER DOWN" : l.phase === "sold" ? "SOLD" : l.phase === "unsold" ? "UNSOLD" : "LIVE BIDDING";
  $("#leagueSub").textContent = `${phase} · ${DB.teams.length} TEAMS · ${rangesText(s)}`;
  $("#liveDot").classList.toggle("on", !!active);
  $("#teamCount").textContent = `${DB.teams.length} TEAMS · SQUAD ${s.minSquad}–${s.maxSquad}`;
  $("#muteBtn").textContent = muted ? "🔇" : "🔊";

  $("#lotNo").textContent = p ? "#" + p.no : "#—";
  setHTML($("#avatar"), p ? avatarHTML(p) : "?");
  $("#avatar").classList.toggle("has-photo", !!p?.photo);
  $("#pName").textContent = p ? p.name : "Waiting…";
  $("#pRole").textContent = p ? p.role : "Press # and type a player number";
  $("#pStyle").textContent = p ? styleText(p) : "";
  $("#spStats").innerHTML = p ? statsChips(p) : "";
  $("#spHistory").innerHTML = p ? historyLine(p) : "";

  const stamp = $("#stamp");
  if (l && (l.phase === "sold" || l.phase === "unsold") && l.result) {
    const t = l.result.team_id ? team(l.result.team_id) : null;
    stamp.hidden = false;
    stamp.className = "stamp " + l.phase;
    stamp.innerHTML = l.phase === "sold" ? `SOLD<small>${esc(t?.name || "")} · ${inr(l.result.amount)}</small>` : "UNSOLD";
  } else stamp.hidden = true;

  $("#bidLabel").textContent = l?.phase === "sold" ? "SOLD FOR" : "CURRENT BID";
  $("#curBid").textContent = p ? inr(l.phase === "sold" ? l.result?.amount : l.bid) : "—";
  $("#bidCount").textContent = active ? (l.log?.length ? `${l.log.length} raise${l.log.length > 1 ? "s" : ""}` : "Opening at base") : p ? "" : "—";
  $("#mBase").textContent = p ? compact(p.base) : "—";
  $("#mCurrent").textContent = active ? compact(l.bid) : "—";
  $("#mNext").textContent = active ? compact(l.bid + stepFor(l.bid)) : "—";

  $("#bidderGrid").innerHTML = DB.teams.map((t) => {
    const st = bidState(t), cant = st === "cant";
    const mb = maxBid(t);
    return `<button class="bidder ${cant ? "cant" : ""} ${st === "last" ? "last" : ""}" data-team="${t.id}" title="${st ? esc(whyNot(t)) : active ? "Sell to " + esc(t.name) : ""}">
      ${t.key ? `<span class="key">${esc(t.key)}</span>` : ""}
      <span class="code" style="background:${esc(t.color)}">${teamMark(t)}</span>
      <span class="tname">${esc(t.name)}</span>
      <span class="tpurse">${squadFull(t) ? "Squad full" : compact(balance(t)) + " · max " + compact(mb)}</span>
      ${bidTag(st, "out-tag")}</button>`;
  }).join("") || `<p class="muted">No teams yet — the organizer adds them with the organizer link (Links tab).</p>`;

  $("#historyChips").innerHTML = active && l.log?.length ? l.log.slice(0, 12).map((a) => `<span>${inr(a)}</span>`).join("") : `<em>${active ? "Opening at base " + inr(p.base) : "No bids yet"}</em>`;
  const bb = $("#bidBtn");
  bb.disabled = !active;
  bb.textContent = active ? `▲ BID ${inr(l.bid + stepFor(l.bid))}  (↑)` : "Waiting for a player";
  $("#downBtn").disabled = !active || !l.log?.length;
  $("#soldBtn").disabled = $("#unsoldBtn").disabled = !active;
  $("#nextBtn").disabled = !!active || ended;
  $("#undoResultBtn").hidden = !(l && (l.phase === "sold" || l.phase === "unsold"));
}

function renderPickPreview() {
  const v = $("#pickNo").value.replace(/\D/g, "");
  const el = $("#pickPreview");
  if (!v) { el.innerHTML = `Type a player number and press <kbd>Enter</kbd> · <kbd>#</kbd> jumps here`; return; }
  const p = DB.players.find((x) => x.no === Number(v));
  if (!p) { el.innerHTML = `<span class="warn">No player #${esc(v)}</span>`; return; }
  const note = p.status === "sold" ? ` <span class="warn">already sold to ${esc(team(p.team_id)?.name || "")}</span>` : p.status === "live" ? ` <span class="warn">on the block</span>` : "";
  el.innerHTML = `<span class="mini-av">${avatarHTML(p)}</span><b>#${p.no} ${esc(p.name)}</b> · ${esc(p.role)} · Base ${inr(p.base)}${note}`;
}

function renderTeams() {
  $("#teamCards").innerHTML = DB.teams.map((t) => {
    const sq = squadOf(t).length, pct = Math.min(100, (spent(t) / Math.max(1, settings().purse)) * 100);
    return `<div class="team-card" data-squad="${t.id}">
      <div class="tc-top"><span class="code" style="background:${esc(t.color)}">${teamMark(t)}</span>
        <div><strong>${esc(t.name)}</strong><small>${sq}/${settings().maxSquad} players</small></div><kbd class="tkey">${esc(t.key || "–")}</kbd></div>
      <div class="tc-money"><span>Balance<b>${inr(balance(t))}</b></span><span style="text-align:right">Max bid<b>${maxBid(t) < 0 ? "Full" : inr(maxBid(t))}</b></span></div>
      <div class="bar"><span style="width:${pct}%"></span></div></div>`;
  }).join("") || `<p class="muted">No teams yet.</p>`;
}

function renderPlayers() {
  const q = $("#search").value.trim().toLowerCase().replace(/^#/, "");
  const role = $("#roleFilter").value, st = $("#statusFilter").value;
  const list = DB.players.filter((p) => (!q || p.name.toLowerCase().includes(q) || String(p.no) === q) && (role === "all" || p.role === role) && (st === "all" || p.status === st));
  // Forget ticks for players that can no longer be re-auctioned.
  for (const id of [...reSel]) { const p = player(id); if (!p || !(p.status === "sold" || p.status === "unsold")) reSel.delete(id); }
  $("#playerList").innerHTML = list.map((p) => {
    const t = p.team_id ? team(p.team_id) : null, s = p.stats || {};
    const label = p.status === "sold" ? `Sold · ${esc(t?.short || "")} · ${inr(p.price)}` : p.status === "live" ? "On the block" : p.status[0].toUpperCase() + p.status.slice(1);
    const can = !liveActive() && (p.status === "available" || p.status === "unsold");
    const reable = p.status === "sold" || p.status === "unsold";
    return `<div class="prow ${reable ? "reable" : ""}">
      ${reable ? `<input type="checkbox" class="re-tick" data-tick="${p.id}" ${reSel.has(p.id) ? "checked" : ""} title="Select for re-auction" />` : `<span class="re-tick-gap"></span>`}
      <span class="pav">${avatarHTML(p)}</span>
      <div><strong><span class="pno">#${p.no}</span> ${esc(p.name)}</strong><small>${esc(p.role)}${styleText(p) ? " · " + esc(styleText(p)) : ""} · ${s.matches || 0}M ${s.runs || 0}R ${s.wickets || 0}W</small></div>
      <span class="base">Base ${inr(p.base)}</span>
      <div class="prow-actions"><span class="status ${p.status}">${label}</span>
        ${reable ? `<button class="link-btn" data-re="${p.id}">🔁 Re-auction</button>` : ""}
        ${p.status !== "sold" && p.status !== "live" ? `<button class="link-btn" data-start="${p.id}" ${can ? "" : "disabled"}>Load</button>` : ""}</div></div>`;
  }).join("") || `<p class="muted">No players yet — the organizer adds them with the organizer link (Links tab).</p>`;
  const unsold = DB.players.filter((p) => p.status === "unsold").length;
  $("#reAllUnsold").disabled = !unsold;
  $("#reAllUnsold").textContent = `Re-auction all unsold (${unsold})`;
  $("#reSelected").disabled = !reSel.size;
  $("#reSelected").textContent = `Re-auction selected (${reSel.size})`;
}

// ---------- 9. re-auction ----------
const reSel = new Set();
async function reauction(ids, allUnsold) {
  const ps = allUnsold ? DB.players.filter((p) => p.status === "unsold") : ids.map(player).filter(Boolean);
  if (!ps.length) return;
  const sold = ps.filter((p) => p.status === "sold");
  const refund = sold.map((p) => `#${p.no} ${p.name} (${team(p.team_id)?.short || ""} gets ${inr(p.price)} back)`);
  const msg = allUnsold
    ? `Put all ${ps.length} unsold player${ps.length > 1 ? "s" : ""} back in the auction pool?`
    : `Re-auction ${ps.length} player${ps.length > 1 ? "s" : ""}?` + (sold.length ? `\n\nThese sold players will be released from their team and the money refunded:\n• ${refund.join("\n• ")}` : "");
  if (!confirm(msg)) return;
  try {
    const n = await send("auc_reauction", { p_players: allUnsold ? [] : ps.map((p) => p.id), p_all_unsold: !!allUnsold });
    reSel.clear();
    await loadLeague(); renderAll();
    toast(`${n} player${n === 1 ? "" : "s"} back in the auction pool`);
  } catch (err) {
    toast(/auc_reauction/.test(err.message) ? "Re-auction isn't set up in the database yet — run sql/002_reauction.sql in Supabase." : err.message, "warn");
  }
}
$("#reAllUnsold").addEventListener("click", () => reauction([], true));
$("#reSelected").addEventListener("click", () => reauction([...reSel], false));

function renderResults() {
  const sold = DB.players.filter((p) => p.status === "sold").sort((a, b) => b.price - a.price);
  const total = sold.reduce((s, p) => s + p.price, 0);
  $("#resultsSummary").textContent = sold.length ? `${sold.length} sold · ${inr(total)} spent · top buy ${sold[0].name} (${inr(sold[0].price)})` : "No players sold yet.";
  $("#resultsBody").innerHTML = sold.map((p) => {
    const t = team(p.team_id);
    return `<tr><td>#${p.no}</td><td>${esc(p.name)}</td><td>${esc(p.role)}</td><td><span style="color:${esc(t?.color)}">●</span> ${esc(t?.name || "—")}</td><td>${inr(p.base)}</td><td class="price">${inr(p.price)}</td></tr>`;
  }).join("") || `<tr><td colspan="6" class="muted">Results appear here as players are sold.</td></tr>`;
}

function renderAll() {
  if (!DB.ready) return;
  document.title = DB.league.name + " · Auctioneer";
  renderConsole(); renderTeams(); renderPlayers(); renderResults(); renderPickPreview();
  if (pending) renderConfirm();
}


let bannerT;
function showBanner(kind, title, sub) {
  const b = $("#banner");
  b.className = "banner " + kind;
  b.innerHTML = `${esc(title)}<small>${esc(sub)}</small>`;
  b.hidden = false;
  clearTimeout(bannerT);
  bannerT = setTimeout(() => (b.hidden = true), 2300);
}

// ---------- events ----------
$("#roleFilter").innerHTML += ROLES.map((r) => `<option>${r}</option>`).join("");
$$("[data-close]").forEach((b) => b.addEventListener("click", () => (b.closest(".modal").hidden = true)));
$$("#settingsModal, #squadModal").forEach((m) => m.addEventListener("click", (e) => { if (e.target === m) m.hidden = true; }));
$("#confirmModal").addEventListener("click", (e) => { if (e.target.id === "confirmModal") cancelConfirm(); });
$("#cfTeams").addEventListener("click", (e) => { const b = e.target.closest("[data-pick]"); if (b) choose(b.dataset.pick); });
$("#cfYes").addEventListener("click", doConfirm);
$("#cfNo").addEventListener("click", cancelConfirm);
$("#cfSwitch").addEventListener("click", () => { pending = pending === "sold" ? "unsold" : "sold"; renderConfirm(); });
$("#bidderGrid").addEventListener("click", (e) => { const b = e.target.closest("[data-team]"); if (b && liveActive()) { askConfirm("sold"); choose(b.dataset.team); } });
$("#bidBtn").addEventListener("click", raise);
$("#downBtn").addEventListener("click", lower);
$("#nextBtn").addEventListener("click", nextPlayer);
$("#soldBtn").addEventListener("click", () => askConfirm("sold"));
$("#unsoldBtn").addEventListener("click", () => askConfirm("unsold"));
$("#undoResultBtn").addEventListener("click", undoResult);
$("#muteBtn").addEventListener("click", () => { muted = !muted; try { localStorage.setItem("pitchbid-muted", muted ? "1" : "0"); } catch {} renderConsole(); });
$("#keysBtn").addEventListener("click", () => ($("#keysPanel").hidden = !$("#keysPanel").hidden));
$("#settingsBtn").addEventListener("click", () => { settingsForm.fill(); $("#settingsModal").hidden = false; });
$("#pickNo").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, ""); renderPickPreview(); });
$("#pickForm").addEventListener("submit", (e) => { e.preventDefault(); const n = Number($("#pickNo").value); if (n) pickByNumber(n); });
$("#playerList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-start]");
  if (b) { loadPlayer(player(b.dataset.start)); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  const r = e.target.closest("[data-re]");
  if (r) return reauction([r.dataset.re], false);
});
$("#playerList").addEventListener("change", (e) => {
  const c = e.target.closest("[data-tick]");
  if (!c) return;
  c.checked ? reSel.add(c.dataset.tick) : reSel.delete(c.dataset.tick);
  $("#reSelected").disabled = !reSel.size;
  $("#reSelected").textContent = `Re-auction selected (${reSel.size})`;
});
["#search", "#roleFilter", "#statusFilter"].forEach((s) => $(s).addEventListener("input", renderPlayers));
$$(".tab").forEach((t) => t.addEventListener("click", () => {
  $$(".tab").forEach((x) => x.classList.toggle("active", x === t));
  ["players", "teams", "results", "links"].forEach((n) => ($("#tab-" + n).hidden = n !== t.dataset.tab));
}));
$("#teamCards").addEventListener("click", (e) => {
  const c = e.target.closest("[data-squad]");
  if (!c) return;
  const t = team(c.dataset.squad), sq = squadOf(t);
  $("#sqTitle").textContent = t.name;
  $("#sqSub").textContent = `${sq.length}/${settings().maxSquad} players · ${inr(balance(t))} balance · max bid ${maxBid(t) < 0 ? "squad full" : inr(maxBid(t))}`;
  $("#sqList").innerHTML = sq.length ? sq.map((p) => `<li><span>#${p.no} ${esc(p.name)} <small class="muted">· ${esc(p.role)}</small></span><b>${inr(p.price)}</b></li>`).join("") : `<li class="muted">No players bought yet.</li>`;
  $("#squadModal").hidden = false;
});
$("#exportBtn").addEventListener("click", () => {
  const rows = [["No", "Player", "Role", "Team", "Base price", "Sold price"]];
  DB.teams.forEach((t) => squadOf(t).forEach((p) => rows.push([p.no, p.name, p.role, t.name, p.base, p.price])));
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = (DB.league.name || "auction").replace(/\W+/g, "-") + "-results.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$("#resetBtn").addEventListener("click", async () => {
  if (!confirm("Reset the auction? Every player goes back to available and all sales are cleared. Teams and players are kept.")) return;
  try { await send("auc_reset"); await loadLeague(); renderAll(); toast("Auction reset"); } catch (err) { toast(err.message, "warn"); }
});

document.addEventListener("keydown", (e) => {
  if (!DB.ready) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (pending) {
    if (e.key === "Enter") { e.preventDefault(); return doConfirm(); }
    if (e.key === "Escape") { e.preventDefault(); return cancelConfirm(); }
    if (ctrl && k === "u") { e.preventDefault(); pending = "unsold"; return renderConfirm(); }
    if (ctrl && k === "s") { e.preventDefault(); pending = "sold"; return renderConfirm(); }
    if (!ctrl && !e.altKey && /^[a-z]$/.test(k) && pending === "sold") {
      e.preventDefault();
      const t = DB.teams.find((x) => (x.key || "").toLowerCase() === k);
      if (t) choose(t.id); else renderConfirm(`No team uses the letter ${k.toUpperCase()}.`, true);
    }
    return;
  }
  if (e.key === "Escape") { $$("#settingsModal, #squadModal").forEach((m) => (m.hidden = true)); if (document.activeElement === $("#pickNo")) $("#pickNo").blur(); return; }
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if (typing || !$("#settingsModal").hidden || !$("#squadModal").hidden) return;
  if (ctrl && k === "s") { e.preventDefault(); return askConfirm("sold"); }
  if (ctrl && k === "u") { e.preventDefault(); return askConfirm("unsold"); }
  if (ctrl && k === "z") { e.preventDefault(); return lower(); }
  if (ctrl || e.altKey) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    if (liveActive()) return toast("Finish this player first (Ctrl+S sold / Ctrl+U unsold), then ← / → for a random next player.");
    return nextPlayer();
  }
  if (e.key === "ArrowUp") { e.preventDefault(); return raise(); }
  if (e.key === "ArrowDown") { e.preventDefault(); return lower(); }
  if (e.key === "#" || e.key === "/") { e.preventDefault(); $("#pickNo").focus(); return; }
  if (/^[0-9]$/.test(e.key) && !liveActive()) $("#pickNo").focus();
});

// ---------- start ----------
let settingsForm;
(async () => {
  try {
    const role = await rpc("auc_whoami", { p_league: LEAGUE, p_key: KEY });
    if (role !== "admin") throw new Error("This auctioneer link is not valid. Open it from the league's links page.");
    await loadLeague();
    const keys = await rpc("auc_links", { p_league: LEAGUE, p_key: KEY });
    rememberLeague({ id: LEAGUE, name: DB.league.name, admin_key: keys.admin_key, org_key: keys.org_key, created: Date.parse(DB.league.created_at) });
    renderLinks($("#links"), DB.league, keys.admin_key, keys.org_key);
    settingsForm = mountSettingsForm($("#settingsForm"), () => { $("#settingsModal").hidden = true; renderAll(); });
    onAccessChange = () => renderAll();
    renderAll();
    // While our own actions are still being saved, ignore their echoes — the queue applies the final state.
    subscribeLeague(() => renderAll(), { holdLive: () => busy || queue.length > 0 });
  } catch (err) { fatal(err.message); $("#leagueName").textContent = "Can't open this league"; }
})();
