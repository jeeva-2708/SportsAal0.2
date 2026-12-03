// Home page: create a league and list leagues created on this device.
$("#menuBtn").addEventListener("click", () => $("#navLinks").classList.toggle("open"));
$$("#navLinks a").forEach((a) => a.addEventListener("click", () => $("#navLinks").classList.remove("open")));

function showLinks(entry) {
  $("#linksCard").hidden = false;
  $("#linksTitle").textContent = entry.name;
  renderLinks($("#links"), { id: entry.id }, entry.admin_key, entry.org_key);
  $("#linksCard").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderMine() {
  const list = myLeagues();
  $("#mineCard").hidden = !list.length;
  $("#mine").innerHTML = list.map((x, i) => `
    <div class="mine-row">
      <div><strong>${esc(x.name)}</strong><small>Created ${new Date(x.created || Date.now()).toLocaleDateString()}</small></div>
      <div class="link-act">
        <button class="btn btn-outline btn-sm" data-show="${i}">Links</button>
        <a class="btn btn-lime btn-sm" href="${esc(linkFor("admin.html", { l: x.id, k: x.admin_key }))}">Auctioneer →</a>
      </div>
    </div>`).join("");
}
$("#mine").addEventListener("click", (e) => { const b = e.target.closest("[data-show]"); if (b) showLinks(myLeagues()[b.dataset.show]); });

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const el = e.target.elements;
  const btn = $("#loginBtn");
  btn.disabled = true; btn.textContent = "Checking…";
  try {
    const r = await rpc("auc_login", { p_username: el.username.value.trim(), p_password: el.password.value });
    if (r.error) throw new Error(r.error);
    const entry = { id: r.id, name: r.name, admin_key: r.admin_key, org_key: r.org_key, created: Date.parse(r.created) || Date.now() };
    rememberLeague(entry);
    el.password.value = "";
    renderMine();
    showLinks(entry);
    toast("Logged in — your links are below");
  } catch (err) { toast(err.message, "warn"); }
  btn.disabled = false; btn.textContent = "Log in →";
});

renderMine();
