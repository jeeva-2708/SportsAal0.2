// SportsaalBid shared layer: Supabase client, live data for one league, auction maths and UI helpers.
// Pages read ?l=<league id> and (for organizer/auctioneer) &k=<secret key> from the URL.
const CFG = window.PITCHBID_CONFIG;
const sb = window.supabase.createClient(CFG.url, CFG.key, { realtime: { params: { eventsPerSecond: 20 } } });
const QS = new URLSearchParams(location.search);
const LEAGUE = QS.get("l");
const KEY = QS.get("k");

const ROLES = ["Batsman", "Bowler", "All-rounder", "Wicket-keeper"];
const BAT_STYLES = ["Right hand bat", "Left hand bat"];
const BOWL_STYLES = ["None", "Right arm fast", "Right arm medium", "Right arm off-spin", "Leg spin", "Left arm fast", "Left arm medium", "Left arm spin"];
const DEFAULT_SETTINGS = {
  purse: 100000, minSquad: 11, maxSquad: 15, timer: 30,
  // Bid step depends on the current bid: below `upto` use `step`; the last range (upto: null) covers everything above.
  ranges: [{ upto: 10000, step: 500 }, { upto: 25000, step: 1000 }, { upto: null, step: 2000 }],
};

// ---------- small helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const inr = (n) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
function compact(n) {
  n = Math.round(n || 0);
  const t = (v, d) => Number(v.toFixed(d)).toString();
  if (Math.abs(n) >= 1e7) return "₹" + t(n / 1e7, 2) + " Cr";
  if (Math.abs(n) >= 1e5) return "₹" + t(n / 1e5, 2) + " L";
  if (Math.abs(n) >= 1e3) return "₹" + t(n / 1e3, 1) + "K";
  return "₹" + n;
}
const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const styleText = (p) => [p.bat, p.bowl].filter((x) => x && x !== "None").join(" · ");
// Inside a team badge: the logo if the team has one, otherwise its short code.
// Photos and logos are stored as data URLs. Turn each one into a short blob URL once and decode it up front,
// so redrawing a screen (every bid) shows the picture instantly instead of decoding it again.
const IMG_CACHE = new Map();
function imgSrc(data) {
  if (!data) return "";
  if (!data.startsWith("data:")) return esc(data);
  let c = IMG_CACHE.get(data);
  if (!c) {
    let url = data;
    try {
      const comma = data.indexOf(","), head = data.slice(5, comma), body = data.slice(comma + 1);
      const mime = head.split(";")[0] || "image/jpeg";
      const bin = head.includes("base64") ? atob(body) : decodeURIComponent(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    } catch {}
    const img = new Image();
    img.src = url;
    if (img.decode) img.decode().catch(() => {});
    c = { url, img };
    IMG_CACHE.set(data, c);
  }
  return c.url;
}
function preloadImages() {
  DB.players.forEach((p) => p.photo && imgSrc(p.photo));
  DB.teams.forEach((t) => t.logo && imgSrc(t.logo));
}
// Replace an element's HTML but keep any <img> that is already on screen with the same picture (no flicker).
function setHTML(el, html) {
  if (!el) return;
  if (el._html === html) return;
  el._html = html;
  const old = new Map();
  el.querySelectorAll("img").forEach((im) => { const k = im.getAttribute("src"); if (k && !old.has(k)) old.set(k, im); });
  el.innerHTML = html;
  if (!old.size) return;
  el.querySelectorAll("img").forEach((im) => {
    const prev = old.get(im.getAttribute("src"));
    if (prev && prev !== im) { prev.className = im.className; im.replaceWith(prev); old.delete(im.getAttribute("src")); }
  });
}
const teamMark = (t) => (t && t.logo ? `<img class="tlogo" src="${imgSrc(t.logo)}" decoding="sync" alt="">` : esc(t?.short || "?"));
const avatarHTML = (p) => (p && p.photo ? `<img src="${imgSrc(p.photo)}" decoding="sync" alt="">` : esc(initials(p?.name)));
const logoImg = (t, cls) => (t && t.logo ? `<img class="${cls}" src="${imgSrc(t.logo)}" decoding="sync" alt="">` : "");
const linkFor = (page, params) => new URL(page + "?" + new URLSearchParams(params).toString(), location.href).href;

let toastT;
function toast(msg, kind = "") {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.className = "toast " + kind;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 3200);
}

async function copyText(text, label = "Link copied") {
  try { await navigator.clipboard.writeText(text); toast(label); }
  catch { prompt("Copy this:", text); }
}

// Square-crop and shrink a photo (~20 KB) so it can be stored with the player.
function resizeImage(file, size = 320) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) * 0.25, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image")); };
    img.src = url;
  });
}

// Team logo: keep the whole logo (no cropping) inside a square, keep transparency (PNG).
function resizeLogo(file, size = 200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(size / img.width, size / img.height, 1);
      const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d").drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image")); };
    img.src = url;
  });
}

// Same crop/shrink, starting from an image data URL (e.g. a photo fetched from CricHeroes).
function resizeDataUrl(src, size = 320) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) * 0.25, s, s, 0, 0, size, size);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("Could not read that photo"));
    img.src = src;
  });
}

// Remember leagues created on this device so the home page can list them.
const MY_KEY = "pitchbid-my-leagues";
function myLeagues() { try { return JSON.parse(localStorage.getItem(MY_KEY)) || []; } catch { return []; } }
function rememberLeague(entry) {
  try {
    const list = myLeagues().filter((x) => x.id !== entry.id);
    list.unshift({ ...myLeagues().find((x) => x.id === entry.id), ...entry });
    localStorage.setItem(MY_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {}
}

// ---------- database calls ----------
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new Error(cleanError(error.message));
  return data;
}
function cleanError(m) {
  if (/duplicate key.*auc_teams_key_uq/.test(m)) return "That shortcut key is already used by another team.";
  if (/duplicate key.*auc_private_phone_uq/.test(m)) return "That CricHeroes number is already registered.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Can't reach the server — check your internet connection.";
  return m;
}

// ---------- live league state ----------
const DB = { league: null, teams: [], players: [], live: null, offset: 0, ready: false };
const settings = () => ({ ...DEFAULT_SETTINGS, ...(DB.league?.settings || {}) });

function setLive(row) {
  if (!row) return;
  DB.live = row;
  // Server clock offset so every screen shows the same countdown.
  if (row.updated_at) DB.offset = Date.parse(row.updated_at) - Date.now();
}

async function loadLeague() {
  if (!LEAGUE) throw new Error("This link is missing the league. Open it from the league's links page.");
  const [l, t, p, lv] = await Promise.all([
    sb.from("auc_leagues").select("*").eq("id", LEAGUE).maybeSingle(),
    sb.from("auc_teams").select("*").eq("league_id", LEAGUE).order("created_at"),
    sb.from("auc_players").select("*").eq("league_id", LEAGUE).order("no"),
    sb.from("auc_live").select("*").eq("league_id", LEAGUE).maybeSingle(),
  ]);
  const err = l.error || t.error || p.error || lv.error;
  if (err) throw new Error(cleanError(err.message));
  if (!l.data) {
    const a = await rpc("auc_access", { p_league: LEAGUE }).catch(() => null);
    if (a && !a.open) { ACCESS = a; showClosed(); throw new Error("Access to this auction has ended."); }
    throw new Error("League not found. Check that you have the full link.");
  }
  DB.league = l.data; DB.teams = t.data; DB.players = p.data; setLive(lv.data);
  preloadImages();
  DB.ready = true;
  if (!accessTimer) { await refreshAccess(); watchAccess(); }
}

// ---------- rental access window (customer leagues only) ----------
// The database decides; the pages just show the countdown and close themselves when time is up.
let ACCESS = null, accessTimer = null, onAccessChange = null;
async function refreshAccess() {
  try {
    const a = await rpc("auc_access", { p_league: LEAGUE });
    a.offset = Date.parse(a.now) - Date.now();
    ACCESS = a;
  } catch { return ACCESS; }
  if (!ACCESS.open) { showClosed(); return ACCESS; }
  renderAccessBar();
  onAccessChange && onAccessChange();
  return ACCESS;
}
function accessLeftMs() {
  return ACCESS && ACCESS.ends_at ? Date.parse(ACCESS.ends_at) - (Date.now() + (ACCESS.offset || 0)) : null;
}
function watchAccess() {
  let tick = 0;
  accessTimer = setInterval(() => {
    tick++;
    const ms = accessLeftMs();
    if ((ms !== null && ms <= 0) || tick % 8 === 0) refreshAccess(); // check with the server every 2 minutes
    else renderAccessBar();
  }, 15000);
}
const whenText = (iso) => {
  const d = new Date(iso), today = new Date().toDateString() === d.toDateString();
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + (today ? "" : " (" + d.toLocaleDateString([], { day: "numeric", month: "short" }) + ")");
};
const leftText = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
function renderAccessBar() {
  const el = $("#accessBar");
  if (!el) return;
  const a = ACCESS;
  el.hidden = !(a && a.customer);
  if (el.hidden) return;
  const ms = accessLeftMs();
  el.classList.toggle("soon", ms !== null && ms < 60 * 60000);
  el.innerHTML = !a.started_at
    ? `⏱ <b>Rental time hasn't started.</b> Add teams and players at your own pace. Time starts when you click <b>▶ Start auction</b> on the auctioneer console: you then have up to <b>12 hours</b>, and access closes <b>5 hours after you first End the auction</b>.`
    : !a.first_ended_at
      ? `⏱ <b>Auction started ${whenText(a.started_at)}.</b> Access closes at <b>${whenText(a.ends_at)}</b> (${leftText(ms)} left), or 5 hours after you first End the auction.`
      : `⏱ <b>Auction ended at ${whenText(a.first_ended_at)}.</b> Access closes at <b>${whenText(a.ends_at)}</b> (${leftText(ms)} left). You can still reopen and make changes until then.`;
}
function showClosed() {
  if (document.body.dataset.closed) return;
  document.body.dataset.closed = "1";
  if (accessTimer) clearInterval(accessTimer);
  try { sb.removeAllChannels(); } catch {}
  if (/overlay/.test(location.pathname)) { document.body.innerHTML = ""; return; } // stream overlay just goes blank
  document.body.className = "";
  document.body.innerHTML = `<div class="closed-page"><div class="closed-card"><span>🔒</span><h1>Access ended</h1>
    <p>The access period for this auction is over. Contact SportsaalBid to extend it.</p><a class="btn btn-lime" href="index.html">Home</a></div></div>`;
}

function upsertRow(list, row) {
  const i = list.findIndex((x) => x.id === row.id);
  // Merge, don't replace: live updates leave out large columns that didn't change (photo, logo),
  // so replacing the row would wipe the picture whenever a player is loaded, sold or re-auctioned.
  if (i >= 0) list[i] = { ...list[i], ...row }; else list.push(row);
}

// Subscribe to every change in this league. onChange(table) is called after DB is updated.
// opts.holdLive(): return true to ignore incoming live rows (the auctioneer's own echoes while it is still sending).
function subscribeLeague(onChange, opts = {}) {
  const f = `league_id=eq.${LEAGUE}`;
  const ch = sb.channel("league-" + LEAGUE)
    .on("postgres_changes", { event: "*", schema: "public", table: "auc_live", filter: f }, (e) => {
      if (opts.holdLive && opts.holdLive()) return;
      if (e.new?.league_id) setLive(e.new);
      onChange("live", e);
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "auc_players", filter: f }, (e) => {
      if (e.eventType === "DELETE") DB.players = DB.players.filter((x) => x.id !== e.old.id);
      else { upsertRow(DB.players, e.new); if (e.new.photo) imgSrc(e.new.photo); }
      DB.players.sort((a, b) => a.no - b.no);
      onChange("players", e);
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "auc_teams", filter: f }, (e) => {
      if (e.eventType === "DELETE") DB.teams = DB.teams.filter((x) => x.id !== e.old.id);
      else { upsertRow(DB.teams, e.new); if (e.new.logo) imgSrc(e.new.logo); }
      onChange("teams", e);
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "auc_leagues", filter: `id=eq.${LEAGUE}` }, (e) => { DB.league = e.new; onChange("league", e); });
  let first = true;
  ch.subscribe(async (status) => {
    setConn(status === "SUBSCRIBED");
    // After a dropped connection, reload everything so nothing is missed.
    if (status === "SUBSCRIBED" && !first) { try { await loadLeague(); onChange("all"); } catch {} }
    if (status === "SUBSCRIBED") first = false;
  });
  return ch;
}

function setConn(ok) {
  document.documentElement.classList.toggle("offline", !ok);
  const el = $("#connDot");
  if (el) { el.classList.toggle("on", ok); el.title = ok ? "Live" : "Reconnecting…"; }
}

// ---------- auction maths ----------
const player = (id) => DB.players.find((p) => p.id === id);
const team = (id) => DB.teams.find((t) => t.id === id);
const squadOf = (t) => DB.players.filter((p) => p.status === "sold" && p.team_id === t.id);
const spent = (t) => squadOf(t).reduce((s, p) => s + p.price, 0);
const balance = (t) => settings().purse - spent(t);
const squadFull = (t) => squadOf(t).length >= settings().maxSquad;
function minBase(excludeId) {
  const b = DB.players.filter((p) => (p.status === "available" || p.status === "unsold") && p.id !== excludeId).map((p) => p.base);
  return b.length ? Math.min(...b) : 0;
}
// Most a team can pay now and still afford base price for the rest of its minimum squad (same rule as the server).
function maxBid(t) {
  if (squadFull(t)) return -1;
  const need = Math.max(0, settings().minSquad - squadOf(t).length - 1);
  return Math.max(0, balance(t) - need * reservePerPlayer());
}
// Amount a team must keep for every player it still needs: the organizer's setting, or the cheapest base price left.
function reservePerPlayer() {
  const r = Number(settings().reserve) || 0;
  return r > 0 ? r : minBase(DB.live?.player_id);
}
// While bidding: "cant" = can't pay the current bid, "last" = can match the current bid but not the next one.
function bidState(t) {
  const l = DB.live;
  if (!liveActive() || !l) return "";
  if (!canAfford(t, l.bid)) return "cant";
  if (l.bid + stepFor(l.bid) > maxBid(t)) return "last";
  return "";
}
const bidTag = (st, cls) => (st === "cant" ? `<i class="${cls} tag-cant">CAN'T BID</i>` : st === "last" ? `<i class="${cls} tag-last">LAST BID</i>` : "");
const canAfford = (t, amount) => !squadFull(t) && amount <= maxBid(t);
const whyNot = (t) => (squadFull(t) ? `${t.name}'s squad is full` : `${t.name} can pay at most ${inr(maxBid(t))}`);
function stepFor(amount) {
  const r = (settings().ranges || []).filter((x) => x && x.step > 0);
  if (!r.length) return 500;
  const hit = r.find((x) => x.upto != null && amount < x.upto);
  return (hit || r[r.length - 1]).step;
}
function timeLeftMs() {
  const l = DB.live;
  if (!l || !l.ends_at) return 0;
  if (l.paused) return l.remaining_ms || 0;
  return Date.parse(l.ends_at) - (Date.now() + DB.offset);
}
const liveActive = () => DB.live && (DB.live.phase === "bidding" || DB.live.phase === "hammer") && DB.live.player_id;

// ---------- shared UI pieces ----------
function statsChips(p) {
  const s = p?.stats || {};
  return [["Matches", s.matches], ["Runs", s.runs], ["Wickets", s.wickets], ["Highest", s.hs], ["Best", s.best]]
    .filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== 0)
    .map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join("");
}
function historyLine(p, n = 3) {
  return p?.history?.length
    ? "🏆 " + p.history.slice(0, n).map((h) => `${esc(h.event)}${h.year ? " " + esc(h.year) : ""} <span>(${h.runs || 0}R · ${h.wickets || 0}W)</span>`).join(" · ")
    : "";
}

// Settings form used by organizer and auctioneer. `root` holds the form; onSaved(newLeague).
function mountSettingsForm(root, onSaved) {
  root.innerHTML = `
    <label>League name<input name="league" required maxlength="60" /></label>
    <div class="three">
      <label>Team purse (₹)<input name="purse" type="number" min="0" step="100" required /></label>
      <label>Min squad<input name="minSquad" type="number" min="0" max="40" required /></label>
      <label>Max squad<input name="maxSquad" type="number" min="1" max="40" required /></label>
    </div>
    <label>Minimum amount to keep per remaining player (₹)<input name="reserve" type="number" min="0" step="1" placeholder="Blank = cheapest base price left" /></label>
    <div class="ranges-head"><b>Bidding range</b><small>Bid step changes with the current bid</small></div>
    <div class="ranges" data-ranges></div>
    <button type="button" class="link-btn" data-add-range>+ Add range</button>
    <p class="note">Max bid for a team = balance − (players it still needs after this one to reach the min squad × the amount above). Example: purse 20,000, min squad 11, keep 1,000 per player. A team with 8 players and 4,000 left needs 2 more after this one, so it can bid up to 4,000 − 2 × 1,000 = <b>2,000</b>. At 2,000 it shows <b>LAST BID</b>; above that, <b>CAN'T BID</b>.</p>
    <div class="form-actions"><button class="btn btn-lime">Save settings</button></div>`;
  const form = root.tagName === "FORM" ? root : root.closest("form");
  const box = $("[data-ranges]", root);
  const rangeRow = (r = {}) => {
    const d = document.createElement("div");
    d.className = "range-row";
    d.innerHTML = `<span>Below</span><input data-upto type="number" min="1" step="1" placeholder="no limit" value="${r.upto ?? ""}" />
      <span>step</span><input data-step type="number" min="1" step="1" required value="${r.step ?? ""}" />
      <button type="button" class="hrow-x" title="Remove">×</button>`;
    return d;
  };
  const fill = () => {
    const s = settings();
    form.elements.league.value = DB.league?.name || "";
    ["purse", "minSquad", "maxSquad"].forEach((k) => (form.elements[k].value = s[k]));
    form.elements.reserve.value = Number(s.reserve) > 0 ? s.reserve : "";
    box.innerHTML = "";
    (s.ranges || []).forEach((r) => box.appendChild(rangeRow(r)));
  };
  $("[data-add-range]", root).addEventListener("click", () => box.appendChild(rangeRow()));
  box.addEventListener("click", (e) => { if (e.target.classList.contains("hrow-x") && box.children.length > 1) e.target.parentElement.remove(); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const el = form.elements;
    const ranges = $$(".range-row", box).map((r) => ({ upto: $("[data-upto]", r).value ? Number($("[data-upto]", r).value) : null, step: Number($("[data-step]", r).value) }))
      .filter((r) => r.step > 0)
      .sort((a, b) => (a.upto ?? Infinity) - (b.upto ?? Infinity));
    if (!ranges.length) return toast("Add at least one bidding range.", "warn");
    ranges[ranges.length - 1].upto = null; // the last range always covers everything above
    const minSquad = Number(el.minSquad.value), maxSquad = Math.max(Number(el.maxSquad.value), minSquad);
    const next = { ...settings(), purse: Number(el.purse.value), minSquad, maxSquad, reserve: Math.max(0, Number(el.reserve.value) || 0), ranges };
    try {
      const l = await rpc("auc_save_settings", { p_league: LEAGUE, p_key: KEY, p_name: el.league.value, p_settings: next });
      DB.league = l;
      fill();
      toast("Settings saved");
      onSaved && onSaved(l);
    } catch (err) { toast(err.message, "warn"); }
  });
  fill();
  return { fill };
}

function rangesText(s = settings()) {
  let from = 0;
  return (s.ranges || []).map((r) => {
    const t = r.upto == null ? `${compact(from)}+ → +${compact(r.step)}` : `${compact(from)}–${compact(r.upto)} → +${compact(r.step)}`;
    from = r.upto ?? from;
    return t;
  }).join(" · ");
}

function linksList(l, adminKey, orgKey) {
  const id = l.id;
  return [
    { title: "Auctioneer console", desc: "Run the auction (keep this private)", url: linkFor("admin.html", { l: id, k: adminKey }), secret: true, icon: "🔨" },
    { title: "Organizer link", desc: "Send to the organizer to add teams, players & settings", url: linkFor("organizer.html", { l: id, k: orgKey }), secret: true, icon: "📝" },
    { title: "Teams & players view", desc: "Share with all teams — squads, balance, max bid, live", url: linkFor("teams.html", { l: id }), icon: "👥" },
    { title: "Big screen", desc: "Open on the projector / TV at the venue", url: linkFor("screen.html", { l: id }), icon: "📺" },
    { title: "YouTube / OBS overlay", desc: "Browser source 1920×1080 with two camera windows", url: linkFor("overlay.html", { l: id }), icon: "🎥" },
  ];
}
function renderLinks(container, l, adminKey, orgKey) {
  container.innerHTML = linksList(l, adminKey, orgKey).map((x, i) => `
    <div class="link-row ${x.secret ? "secret" : ""}">
      <span class="link-ic">${x.icon}</span>
      <div class="link-txt"><strong>${x.title}${x.secret ? ' <em>secret</em>' : ""}</strong><small>${x.desc}</small><code>${esc(x.url)}</code></div>
      <div class="link-act"><button class="btn btn-outline btn-sm" data-copy="${i}">Copy</button><a class="btn btn-lime btn-sm" href="${esc(x.url)}" target="_blank">Open ↗</a></div>
    </div>`).join("");
  const urls = linksList(l, adminKey, orgKey).map((x) => x.url);
  container.onclick = (e) => { const b = e.target.closest("[data-copy]"); if (b) copyText(urls[b.dataset.copy]); };
}

function fatal(msg) {
  if (document.body.dataset.closed) return;
  document.body.insertAdjacentHTML("afterbegin", `<div class="fatal"><b>⚠ ${esc(msg)}</b></div>`);
}
