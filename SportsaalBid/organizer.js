// Organizer desk: teams, players (with private CricHeroes number) and auction settings.
let PRIV = {};          // player_id -> { phone, cricheroes }
let editingId = null;   // player being edited
let editingTeam = null; // team being edited
let photoData = "";
let settingsForm;

const pf = $("#playerForm");
$("#roleSel").innerHTML = ROLES.map((r) => `<option>${r}</option>`).join("");
$("#batSel").innerHTML = BAT_STYLES.map((r) => `<option>${r}</option>`).join("");
$("#bowlSel").innerHTML = BOWL_STYLES.map((r) => `<option>${r}</option>`).join("");

async function loadPrivate() {
  const rows = await rpc("auc_private", { p_league: LEAGUE, p_key: KEY });
  PRIV = Object.fromEntries(rows.map((r) => [r.player_id, r]));
}

// ---------- player form ----------
function historyRow(h = {}) {
  const div = document.createElement("div");
  div.className = "hrow";
  div.innerHTML = `<input data-h="event" placeholder="Tournament / match" value="${esc(h.event || "")}" maxlength="50" />
    <input data-h="year" placeholder="Year" value="${esc(h.year || "")}" maxlength="4" inputmode="numeric" />
    <input data-h="matches" type="number" min="0" placeholder="Matches" value="${h.matches ?? ""}" />
    <input data-h="runs" type="number" min="0" placeholder="Runs" value="${h.runs ?? ""}" />
    <input data-h="wickets" type="number" min="0" placeholder="Wkts" value="${h.wickets ?? ""}" />
    <button type="button" class="hrow-x" title="Remove">×</button>`;
  return div;
}
$("#addHistory").addEventListener("click", () => $("#historyRows").appendChild(historyRow()));
$("#historyRows").addEventListener("click", (e) => { if (e.target.classList.contains("hrow-x")) e.target.parentElement.remove(); });

function setPhoto(data) {
  photoData = data || "";
  $("#photoPreview").innerHTML = photoData ? `<img src="${esc(photoData)}" alt="">` : "📷<small>Add photo</small>";
  $("#removePhoto").hidden = !photoData;
}
pf.elements.photoFile.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (file) { try { setPhoto(await resizeImage(file)); } catch (err) { toast(err.message, "warn"); } }
  e.target.value = "";
});
$("#removePhoto").addEventListener("click", () => setPhoto(""));

// ---------- CricHeroes "Send to SportsaalBid" bookmark ----------
// The bookmark runs in the organizer's own browser on a CricHeroes profile page, reads the player
// details shown there, and sends them to this tab through the URL #hash (nothing goes to a server).
function chStatus(msg, kind = "") { const el = $("#chStatus"); el.textContent = msg; el.className = "ch-status " + kind; }

// This function's source becomes the bookmark. It must be self-contained (runs on cricheroes.com).
function chBookmarklet(ORG, WIN) {
  try {
    // Page data lives in the <script> tags (self.__next_f is emptied once the page has loaded).
    var t = "", ss = document.scripts, re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g, m, a;
    for (a = 0; a < ss.length; a++) { re.lastIndex = 0; while ((m = re.exec(ss[a].textContent))) { try { t += JSON.parse(m[1]); } catch (_) {} } }
    if (t.indexOf('"playerInfo":') < 0) t = (self.__next_f || []).map(function (x) { return x && typeof x[1] === "string" ? x[1] : ""; }).join("");
    var i = t.indexOf('"playerInfo":');
    if (i < 0) throw 0;
    var s = t.indexOf("{", i), d = 0, q = 0, e = 0, j = s;
    for (; j < t.length; j++) {
      var c = t[j];
      if (q) { if (e) e = 0; else if (c === "\\") e = 1; else if (c === '"') q = 0; continue; }
      if (c === '"') q = 1; else if (c === "{") d++; else if (c === "}" && !--d) break;
    }
    var p = JSON.parse(t.slice(s, j + 1)).data;
    if (!p || !p.name) throw 0;
    var k = { id: p.player_id, name: p.name, photo: p.profile_photo, city: p.city_name, bowl: p.bowling_style, bat: p.batting_hand,
      role: p.playing_role, m: p.total_matches, r: p.total_runs, w: p.total_wickets, st: String(p.player_statement || "").slice(0, 500) };
    window.open(ORG + "#ch=" + encodeURIComponent(JSON.stringify(k)), WIN);
  } catch (err) { alert("SportsaalBid: open a CricHeroes PLAYER PROFILE page first, then click this bookmark."); }
}
const ORG_URL = location.href.split("#")[0];
const ORG_WIN = "sportsaalbid-org-" + LEAGUE;
window.name = ORG_WIN; // lets the bookmark send the details back to this same tab
const BOOKMARK = "javascript:" + encodeURIComponent(`(${chBookmarklet.toString()})(${JSON.stringify(ORG_URL)},${JSON.stringify(ORG_WIN)})`);
$("#chBookmark").href = BOOKMARK;
$("#chBookmark").addEventListener("click", (e) => { e.preventDefault(); toast("Drag this button to your bookmarks bar — then click it on a CricHeroes profile page."); });
$("#chCopyBm").addEventListener("click", () => copyText(BOOKMARK, "Bookmark copied — add a new bookmark and paste this as its URL"));

const chMap = {
  role(r = "") { const s = r.toLowerCase(); return s.includes("keeper") ? "Wicket-keeper" : s.includes("all") ? "All-rounder" : s.includes("bowl") ? "Bowler" : s.includes("bat") ? "Batsman" : ""; },
  bat(b = "") { const s = b.toLowerCase(); return s.startsWith("l") || s.includes("left") ? "Left hand bat" : s.startsWith("r") || s.includes("right") ? "Right hand bat" : ""; },
  bowl(b = "") {
    const s = b.toLowerCase().replace(/[-_]/g, " "), left = s.includes("left");
    if (!s.trim() || s === "none") return "None";
    if (s.includes("fast")) return left ? "Left arm fast" : "Right arm fast";
    if (s.includes("medium")) return left ? "Left arm medium" : "Right arm medium";
    if (s.includes("leg") || s.includes("wrist") || s.includes("chinaman")) return left ? "Left arm spin" : "Leg spin";
    if (s.includes("off") || s.includes("spin") || s.includes("orthodox")) return left ? "Left arm spin" : "Right arm off-spin";
    return "";
  },
};

async function applyCricHeroes(k) {
  if (!k || !k.name) return;
  $('.tab[data-tab="players"]').click();
  if (!confirm(`Fill the form with ${k.name}'s CricHeroes details?\n\nOnly do this with the player's permission.`)) return;
  const el = pf.elements, filled = ["name"];
  el.name.value = k.name;
  const role = chMap.role(k.role), bat = chMap.bat(k.bat), bowl = chMap.bowl(k.bowl);
  if (role) { el.role.value = role; filled.push("player type"); }
  if (bat) { el.bat.value = bat; filled.push("batting"); }
  if (bowl) { el.bowl.value = bowl; filled.push("bowling"); }
  el.matches.value = k.m || ""; el.runs.value = k.r || ""; el.wickets.value = k.w || "";
  const hs = (String(k.st).match(/top score of <b>(\d+\*?)<\/b>/i) || [])[1];
  if (hs) el.hs.value = hs;
  filled.push("stats");
  if (k.id) el.cricheroes.value = `https://cricheroes.com/player-profile/${k.id}/${encodeURIComponent(k.name.replace(/\s+/g, "-"))}/profile`;
  pf.scrollIntoView({ behavior: "smooth" });
  chStatus("Loading photo…");
  let photoNote = "";
  if (k.photo && !/default\/user_profile/i.test(k.photo)) {
    try {
      const r = await fetch("/api/cricheroes?photo=" + encodeURIComponent(k.photo));
      const data = await r.json();
      if (!data.ok) throw new Error(data.error);
      setPhoto(await resizeDataUrl(data.photo));
      filled.push("photo");
    } catch { photoNote = " The photo couldn't be loaded — add it by hand."; }
  } else photoNote = " They have no photo on CricHeroes — add one by hand.";
  const roleNote = role ? "" : ` Choose the player type (CricHeroes says “${k.role || "none"}”).`;
  chStatus(`✓ Filled ${filled.join(", ")} for ${k.name}${k.city ? " (" + k.city + ")" : ""}.${photoNote}${roleNote} Add the base price, check everything, then Register.`, "ok");
  el.base.focus({ preventScroll: true });
}

// Pasting a CricHeroes link (profile or chshare.link share link) offers an "Open profile" button.
function onChLink() {
  const url = pf.elements.cricheroes.value.trim();
  // A chshare.link share link opens the profile in this browser, where the bookmark can read it.
  if (/^https?:\/\/(www\.)?chshare\.link\/player\/[\w-]+/i.test(url) || /cricheroes\.(com|in)\/player-profile\/\d+/i.test(url)) {
    $("#chStatus").className = "ch-status ok";
    $("#chStatus").innerHTML = `Profile link ready. <a class="btn btn-lime btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Open profile ↗</a> then click your <b>⚡ Send to SportsaalBid</b> bookmark on that page.`;
  }
}
pf.elements.cricheroes.addEventListener("paste", () => setTimeout(onChLink, 30));
pf.elements.cricheroes.addEventListener("change", onChLink);

function readChHash() {
  if (!location.hash.startsWith("#ch=")) return;
  let k = null;
  try { k = JSON.parse(decodeURIComponent(location.hash.slice(4))); } catch {}
  history.replaceState(null, "", location.pathname + location.search); // clear it so a reload doesn't refill
  if (!k) return chStatus("Couldn't read the details sent from CricHeroes.", "warn");
  if (DB.ready) applyCricHeroes(k); else window.__pendingCh = k;
}
window.addEventListener("hashchange", readChHash);

const nextNo = () => (DB.players.length ? Math.max(...DB.players.map((p) => p.no)) : 0) + 1;
function resetForm() {
  pf.reset(); editingId = null; setPhoto(""); chStatus("");
  $("#historyRows").innerHTML = ""; $("#historyRows").appendChild(historyRow());
  $("#formTitle").textContent = "Register a player";
  $("#formNo").textContent = "#" + nextNo();
  $("#saveBtn").textContent = "Register player";
  $("#cancelEdit").hidden = true;
}
$("#cancelEdit").addEventListener("click", resetForm);

function loadIntoForm(p) {
  editingId = p.id;
  const el = pf.elements, st = p.stats || {}, pr = PRIV[p.id] || {};
  el.phone.value = pr.phone || ""; el.cricheroes.value = pr.cricheroes || "";
  el.name.value = p.name; el.role.value = p.role; el.base.value = p.base;
  el.bat.value = p.bat || BAT_STYLES[0]; el.bowl.value = p.bowl || "None";
  el.matches.value = st.matches ?? ""; el.runs.value = st.runs ?? ""; el.wickets.value = st.wickets ?? "";
  el.hs.value = st.hs ?? ""; el.best.value = st.best ?? "";
  setPhoto(p.photo);
  $("#historyRows").innerHTML = "";
  (p.history?.length ? p.history : [{}]).forEach((h) => $("#historyRows").appendChild(historyRow(h)));
  $("#formTitle").textContent = "Edit player";
  $("#formNo").textContent = "#" + p.no;
  $("#saveBtn").textContent = "Save changes";
  $("#cancelEdit").hidden = false;
  pf.scrollIntoView({ behavior: "smooth" });
}

pf.addEventListener("submit", async (e) => {
  e.preventDefault();
  const el = pf.elements;
  const phone = el.phone.value.replace(/\D/g, "");
  if (phone && phone.length !== 10) return toast("CricHeroes mobile number must be 10 digits.", "warn");
  const num = (v) => (v === "" || v == null ? 0 : Number(v));
  const history = [...$("#historyRows").children].map((r) => {
    const g = (k) => $(`[data-h="${k}"]`, r).value.trim();
    return { event: g("event"), year: g("year"), matches: num(g("matches")), runs: num(g("runs")), wickets: num(g("wickets")) };
  }).filter((h) => h.event);
  const payload = {
    id: editingId || "", name: el.name.value.trim(), role: el.role.value, bat: el.bat.value, bowl: el.bowl.value,
    base: num(el.base.value), photo: photoData || null,
    stats: { matches: num(el.matches.value), runs: num(el.runs.value), wickets: num(el.wickets.value), hs: el.hs.value.trim(), best: el.best.value.trim() },
    history,
  };
  const btn = $("#saveBtn"); btn.disabled = true;
  try {
    const p = await rpc("auc_save_player", { p_league: LEAGUE, p_key: KEY, p_player: payload, p_phone: phone, p_cricheroes: el.cricheroes.value.trim() });
    upsertRow(DB.players, p); DB.players.sort((a, b) => a.no - b.no);
    PRIV[p.id] = { player_id: p.id, phone, cricheroes: el.cricheroes.value.trim() };
    toast(editingId ? `Saved #${p.no} ${p.name}` : `Registered ${p.name} as #${p.no}`);
    resetForm(); render();
  } catch (err) { toast(err.message, "warn"); }
  btn.disabled = false;
});

// ---------- player list ----------
$("#search").addEventListener("input", renderPlayers);
$("#regList").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
  if (ed) loadIntoForm(player(ed.dataset.edit));
  if (del) {
    const p = player(del.dataset.del);
    if (!p || !confirm(`Remove #${p.no} ${p.name}?`)) return;
    try {
      await rpc("auc_delete_player", { p_league: LEAGUE, p_key: KEY, p_player: p.id });
      DB.players = DB.players.filter((x) => x.id !== p.id);
      if (editingId === p.id) resetForm();
      render(); toast("Player removed");
    } catch (err) { toast(err.message, "warn"); }
  }
});

function renderPlayers() {
  const q = $("#search").value.trim().toLowerCase().replace(/^#/, "");
  const list = DB.players.filter((p) => !q || p.name.toLowerCase().includes(q) || String(p.no) === q || (PRIV[p.id]?.phone || "").includes(q))
    .slice().sort((a, b) => b.no - a.no);
  $("#regList").innerHTML = list.map((p) => {
    const st = p.stats || {}, pr = PRIV[p.id] || {};
    const locked = p.status === "sold" || p.status === "live";
    const t = p.team_id ? team(p.team_id) : null;
    return `<div class="reg-card">
      <span class="reg-no">#${p.no}</span>
      <span class="pav">${avatarHTML(p)}</span>
      <div class="reg-main"><strong>${esc(p.name)}</strong>
        <small>${esc(p.role)}${styleText(p) ? " · " + esc(styleText(p)) : ""}</small>
        <small>${st.matches || 0} M · ${st.runs || 0} R · ${st.wickets || 0} W${p.history?.length ? ` · ${p.history.length} tournament${p.history.length > 1 ? "s" : ""}` : ""}</small>
        <small>${pr.phone ? "📱 +91 " + esc(pr.phone) : "No CricHeroes number"} · Base ${inr(p.base)}</small></div>
      <div class="reg-actions"><span class="status ${p.status}">${p.status === "sold" ? `Sold · ${esc(t?.short || "")} · ${inr(p.price)}` : p.status === "live" ? "On the block" : p.status}</span>
        <button class="link-btn" data-edit="${p.id}">Edit</button>
        <button class="link-btn danger" data-del="${p.id}" ${locked ? "disabled" : ""}>Remove</button></div></div>`;
  }).join("") || `<p class="muted">No players yet — register the first one.</p>`;
}

// ---------- teams ----------
const tf = $("#teamForm");
function suggestKey(name) {
  const used = new Set(DB.teams.filter((t) => t.id !== editingTeam).map((t) => t.key));
  const letters = (name.toUpperCase().match(/[A-Z]/g) || []).concat("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));
  return letters.find((l) => !used.has(l)) || "";
}
tf.elements.name.addEventListener("input", () => { if (!tf.elements.key.dataset.touched) tf.elements.key.value = suggestKey(tf.elements.name.value); });
tf.elements.key.addEventListener("input", (e) => { e.target.value = e.target.value.replace(/[^a-z]/gi, "").toUpperCase(); e.target.dataset.touched = "1"; });
// Team logo upload
let logoData = "";
function setLogo(data) {
  logoData = data || "";
  $("#logoPreview").innerHTML = logoData ? `<img src="${esc(logoData)}" alt="">` : "🛡️<small>Add logo</small>";
  $("#removeLogo").hidden = !logoData;
}
tf.elements.logoFile.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (file) { try { setLogo(await resizeLogo(file)); } catch (err) { toast(err.message, "warn"); } }
  e.target.value = "";
});
$("#removeLogo").addEventListener("click", () => setLogo(""));

function resetTeamForm() {
  tf.reset(); editingTeam = null; delete tf.elements.key.dataset.touched; setLogo("");
  $("#teamFormTitle").textContent = "Add a team"; $("#teamSave").textContent = "Add team"; $("#teamCancel").hidden = true;
}
$("#teamCancel").addEventListener("click", resetTeamForm);
tf.addEventListener("submit", async (e) => {
  e.preventDefault();
  const el = tf.elements;
  const t = { id: editingTeam || "", name: el.name.value.trim(), short: el.short.value.trim(), color: el.color.value, key: (el.key.value || suggestKey(el.name.value)).toUpperCase(), logo: logoData };
  try {
    const row = await rpc("auc_save_team", { p_league: LEAGUE, p_key: KEY, p_team: t });
    upsertRow(DB.teams, row);
    toast(editingTeam ? "Team updated" : `${row.name} added — sale key ${row.key || "none"}`);
    resetTeamForm(); render();
  } catch (err) { toast(err.message, "warn"); }
});
$("#orgTeams").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-tedit]"), del = e.target.closest("[data-tdel]");
  if (ed) {
    const t = team(ed.dataset.tedit);
    editingTeam = t.id;
    Object.entries({ name: t.name, short: t.short, color: t.color, key: t.key || "" }).forEach(([k, v]) => (tf.elements[k].value = v));
    tf.elements.key.dataset.touched = "1";
    setLogo(t.logo || "");
    $("#teamFormTitle").textContent = "Edit team"; $("#teamSave").textContent = "Save team"; $("#teamCancel").hidden = false;
    tf.scrollIntoView({ behavior: "smooth" });
  }
  if (del) {
    const t = team(del.dataset.tdel);
    if (!confirm(`Remove ${t.name}?`)) return;
    try {
      await rpc("auc_delete_team", { p_league: LEAGUE, p_key: KEY, p_team: t.id });
      DB.teams = DB.teams.filter((x) => x.id !== t.id);
      render(); toast("Team removed");
    } catch (err) { toast(err.message, "warn"); }
  }
});
function renderTeams() {
  $("#orgTeams").innerHTML = DB.teams.map((t) => {
    const n = squadOf(t).length;
    return `<div class="team-card static">
      <div class="tc-top"><span class="code" style="background:${esc(t.color)}">${teamMark(t)}</span>
        <div><strong>${esc(t.name)}</strong><small>${n} player${n === 1 ? "" : "s"} · ${inr(balance(t))} left</small></div>
        <kbd class="tkey">${esc(t.key || "–")}</kbd></div>
      <div class="tc-links"><button class="link-btn" data-tedit="${t.id}">Edit</button>
        <button class="link-btn danger" data-tdel="${t.id}" ${n ? "disabled" : ""}>Remove</button></div></div>`;
  }).join("") || `<p class="muted">No teams yet — add the first one above.</p>`;
}

// ---------- page ----------
function render() {
  $("#orgLeague").textContent = DB.league.name;
  document.title = DB.league.name + " · Organizer";
  if (!editingId) $("#formNo").textContent = "#" + nextNo();
  const s = settings();
  const sold = DB.players.filter((p) => p.status === "sold").length;
  $("#orgCounts").innerHTML = `<span><b>${DB.players.length}</b> players</span><span><b>${DB.teams.length}</b> teams</span><span><b>${sold}</b> sold</span><span>Purse <b>${compact(s.purse)}</b></span><span>Squad <b>${s.minSquad}–${s.maxSquad}</b></span>`;
  renderPlayers(); renderTeams();
}

$$(".tab").forEach((t) => t.addEventListener("click", () => {
  $$(".tab").forEach((x) => x.classList.toggle("active", x === t));
  ["players", "teams", "settings"].forEach((n) => ($("#tab-" + n).hidden = n !== t.dataset.tab));
  if (t.dataset.tab === "settings") settingsForm.fill();
}));

(async () => {
  try {
    const role = await rpc("auc_whoami", { p_league: LEAGUE, p_key: KEY });
    if (!role) throw new Error("This organizer link is not valid. Ask the league admin for the correct link.");
    await loadLeague();
    await loadPrivate();
    settingsForm = mountSettingsForm($("#settingsForm"), render);
    resetForm(); render();
    if (location.hash === "#teams") $('.tab[data-tab="teams"]').click();
    readChHash();
    if (window.__pendingCh) { applyCricHeroes(window.__pendingCh); window.__pendingCh = null; }
    subscribeLeague(async (what) => {
      if (what === "players" || what === "all") { try { await loadPrivate(); } catch {} }
      render();
    });
  } catch (err) { fatal(err.message); $("#orgLeague").textContent = "Can't open this league"; }
})();
