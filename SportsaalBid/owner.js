// Owner panel: create customer (rental) leagues or your own leagues, and manage every league's access.
const TOKEN_KEY = "sportsaalbid-owner";
let TOKEN = null;
try { TOKEN = localStorage.getItem(TOKEN_KEY); } catch {}
let LIST = [];
const SITE = new URL("./", location.href).href;

function showView() {
  $("#loginView").hidden = !!TOKEN;
  $("#panelView").hidden = !TOKEN;
  $("#logoutBtn").hidden = !TOKEN;
  if (TOKEN) refresh();
}
function setToken(t) {
  TOKEN = t;
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {}
  showView();
}
// Owner calls: log out automatically when the session is no longer valid.
async function orpc(name, args) {
  try { return await rpc(name, { p_token: TOKEN, ...args }); }
  catch (err) {
    if (/OWNER_LOGIN/.test(err.message)) { setToken(null); throw new Error("Please log in again."); }
    throw err;
  }
}

$("#ownerLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector("button");
  btn.disabled = true;
  try { setToken(await rpc("auc_owner_login", { p_pass: e.target.elements.pass.value })); e.target.reset(); }
  catch (err) { toast(err.message, "warn"); }
  btn.disabled = false;
});
$("#logoutBtn").addEventListener("click", async () => {
  try { await rpc("auc_owner_logout", { p_token: TOKEN }); } catch {}
  setToken(null);
});

// ---------- create ----------
const nf = $("#newForm");
function syncType() { const cust = nf.elements.type.value === "customer"; $$("[data-cust]", nf).forEach((x) => (x.hidden = !cust)); }
nf.addEventListener("change", syncType);
syncType();

nf.addEventListener("submit", async (e) => {
  e.preventDefault();
  const el = nf.elements, cust = el.type.value === "customer";
  const btn = $("#newBtn");
  btn.disabled = true; btn.textContent = "Creating…";
  try {
    const r = await orpc("auc_owner_create", {
      p_name: el.name.value, p_settings: { ...DEFAULT_SETTINGS, purse: Number(el.purse.value) },
      p_customer: cust, p_customer_name: el.customer.value, p_phone: el.phone.value,
    });
    if (cust) showCreds(el.name.value.trim(), r.username, r.password, el.phone.value, el.customer.value);
    else { rememberLeague({ id: r.id, name: el.name.value.trim(), admin_key: r.admin_key, org_key: r.org_key, created: Date.now() }); toast("Your league is ready — links are in the list below"); }
    nf.reset(); syncType();
    await refresh();
    if (!cust) showLinksFor(r.id);
  } catch (err) { toast(err.message, "warn"); }
  btn.disabled = false; btn.textContent = "Create league →";
});

function credMessage(league, user, pass, name) {
  return `🏏 SportsaalBid — auction access${name ? " for " + name.trim() : ""}
League: ${league}

Login: ${SITE}
Username: ${user}
Password: ${pass}

After you log in you get all your links: organizer (teams & players), auctioneer console, big screen, YouTube overlay and teams view.

⏱ Access time: add teams and players at your own pace. When you click "▶ Start auction" you have up to 12 hours. Access closes 5 hours after you first click "End auction" (you can still reopen and make changes within those 5 hours). Download the Excel/PDF results before access closes.`;
}
function waLink(phone, text) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.length === 10) d = "91" + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}
function showCreds(league, user, pass, phone, name) {
  const msg = credMessage(league, user, pass, name);
  $("#credCard").hidden = false;
  $("#credTitle").textContent = league;
  $("#credText").textContent = msg;
  $("#credCopy").onclick = () => copyText(msg, "Message copied");
  $("#credWa").href = waLink(phone, msg);
  $("#credCard").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- list ----------
function status(x) {
  if (!x.customer) return `<span class="pill own">OWN · NO TIMER</span>`;
  if (x.blocked) return `<span class="pill closed">BLOCKED</span>`;
  if (!x.open) return `<span class="pill closed">CLOSED</span><small>Closed ${whenText(x.ends_at)}</small>`;
  if (x.first_ended_at) return `<span class="pill end">ENDED</span><small>Ended ${whenText(x.first_ended_at)}<br>Closes ${whenText(x.ends_at)}</small>`;
  if (x.started_at) return `<span class="pill run">AUCTION RUNNING</span><small>Started ${whenText(x.started_at)}<br>Closes by ${whenText(x.ends_at)}</small>`;
  return `<span class="pill">NOT STARTED</span><small>Setting up · timer not running</small>`;
}
function render() {
  $("#leagueRows").innerHTML = LIST.length ? LIST.map((x) => `
    <tr>
      <td><b>${esc(x.name)}</b><small>Created ${new Date(x.created_at).toLocaleDateString()} · ${x.teams} teams · ${x.players} players · ${x.sold} sold</small></td>
      <td>${x.customer ? `${esc(x.customer_name || "—")}<small>${esc(x.phone || "")}</small><small>Username: <b>${esc(x.username)}</b></small>` : `<small>You</small>`}</td>
      <td>${status(x)}${x.extra_minutes ? `<small>+${leftText(x.extra_minutes * 60000)} extended</small>` : ""}</td>
      <td><div class="owner-acts">
        <button class="btn btn-lime btn-sm" data-act="links" data-id="${x.id}">Links</button>
        ${x.customer ? `
          <button class="btn btn-outline btn-sm" data-act="extend" data-id="${x.id}">+ Extend</button>
          <button class="btn btn-outline btn-sm" data-act="${x.blocked ? "unblock" : "block"}" data-id="${x.id}">${x.blocked ? "Unblock" : "Block"}</button>
          <button class="btn btn-outline btn-sm" data-act="reset_password" data-id="${x.id}">New password</button>
          <button class="btn btn-outline btn-sm" data-act="reset_timer" data-id="${x.id}">Reset timer</button>` : ""}
        <button class="btn btn-unsold btn-sm" data-act="delete" data-id="${x.id}">Delete</button>
      </div></td>
    </tr>`).join("") : `<tr><td colspan="4">No leagues yet.</td></tr>`;
}
async function refresh() {
  try { LIST = await orpc("auc_owner_list", {}); render(); } catch (err) { toast(err.message, "warn"); }
}
$("#refreshBtn").addEventListener("click", refresh);
setInterval(() => { if (TOKEN && !document.hidden) refresh(); }, 60000);

function showLinksFor(id) {
  const x = LIST.find((y) => y.id === id);
  if (!x) return;
  $("#linksCard").hidden = false;
  $("#linksTitle").textContent = x.name + (x.customer ? ` · ${x.username}` : "");
  renderLinks($("#links"), { id: x.id }, x.admin_key, x.org_key);
  $("#linksCard").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("#leagueRows").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const x = LIST.find((y) => y.id === b.dataset.id), act = b.dataset.act;
  if (!x) return;
  if (act === "links") return showLinksFor(x.id);
  let value = null;
  if (act === "extend") {
    const h = prompt(`Extend ${x.name} by how many hours?\n(Use a minus number to take time away, e.g. -1)`, "2");
    if (h === null) return;
    value = Math.round(Number(h) * 60);
    if (!value) return toast("Enter a number of hours.", "warn");
  }
  if (act === "block" && !confirm(`Block ${x.name}? Every link for this league stops working until you unblock it.`)) return;
  if (act === "reset_password" && !confirm(`Make a new password for ${x.name}? The old password stops working.`)) return;
  if (act === "reset_timer" && !confirm(`Reset the timer for ${x.name}?\n\nStart/End times are cleared, so the customer gets a fresh 12-hour auction window (e.g. for a new season). Teams and players are kept.`)) return;
  if (act === "delete") {
    const typed = prompt(`Delete "${x.name}" for good? All teams, players and results are removed. This cannot be undone.\n\nType DELETE to confirm.`);
    if (typed !== "DELETE") return;
  }
  b.disabled = true;
  try {
    const r = await orpc("auc_owner_action", { p_league: x.id, p_action: act, p_value: value });
    if (act === "reset_password") showCreds(x.name, r.username, r.password, x.phone, x.customer_name);
    toast({ extend: "Time updated", block: "Blocked", unblock: "Unblocked", reset_password: "New password made — send it to the customer", reset_timer: "Timer reset", delete: "League deleted" }[act]);
    if (act === "delete") $("#linksCard").hidden = true;
    await refresh();
  } catch (err) { toast(err.message, "warn"); }
  b.disabled = false;
});

showView();
