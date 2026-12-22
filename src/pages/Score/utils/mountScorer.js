/* Sportsaal Score \u2014 the pages: match list, new match, live scoring and the scorecard.
   Matches are saved in this browser (localStorage). All the cricket rules live in engine.js. */
import E from './scoreEngine.js';
export function mountScoreScorer({ app, dlg, toastEl }) {
  
  
  const KEY = "sportsaal.score.v1";
  
  
  

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n, d) => (Number.isFinite(n) ? n.toFixed(d) : "\u2013");
  const plural = E.plural;

  /* ---------- saved matches ---------- */
  let store = load();
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.matches)) return d;
    } catch (_) { /* nothing saved yet, or storage is blocked */ }
    return { matches: [] };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); }
    catch (_) { toast("Couldn't save on this device. Check that the browser allows site storage."); }
  }
  const find = (id) => store.matches.find((m) => m.id === id);
  function commit() { save(); render(); }

  // What the scorer has half-entered: an extra (wide, no ball...), where no-ball runs came from, a manual bowler change.
  let ui;
  function resetUi() { ui = { ex: "", from: "bat", pick: null, fresh: false }; }
  resetUi();

  /* ---------- which page ---------- */
  function route() {
    const [a, b, c] = location.hash.replace(/^#\/?/, "").split("/");
    if (a === "new") return { view: "new" };
    if (a === "m" && b) return { view: c === "card" ? "card" : "score", id: b };
    return { view: "home" };
  }
  function render() {
    const r = route();
    document.body.dataset.view = r.view;
    if (r.view === "new") return renderNew();
    if (r.view === "home") return renderHome();
    const m = find(r.id);
    if (!m) { location.hash = "#/"; return; }
    if (r.view === "card") renderCard(m); else renderScore(m);
  }
  // The innings being played right now, or null at the break and after the match.
  function liveInnings(m) {
    const C = E.compute(m);
    return C.stage === "first" || C.stage === "second" ? C.innings[C.innings.length - 1] : null;
  }

  const niceDate = (d) => {
    if (!d) return "";
    const x = new Date(d + "T00:00:00");
    return isNaN(x) ? "" : x.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };
  const metaLine = (m) => [m.title, m.venue, niceDate(m.date)].filter(Boolean).map(esc).join(" \u00b7 ");
  const chip = (b, fresh) => `<span class="chip ${b.cls}${fresh ? " fresh" : ""}">${b.cls === "dot" ? "\u2022" : esc(b.txt)}</span>`;

  /* ---------- home: the match list ---------- */
  const BALL = `<svg class="hero-ball" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="hb" cx="34%" cy="28%" r="80%"><stop offset="0" stop-color="#ff6258"/><stop offset=".5" stop-color="#e3211c"/><stop offset="1" stop-color="#7d0b08"/></radialGradient>
        <clipPath id="hbc"><circle cx="100" cy="100" r="97"/></clipPath>
      </defs>
      <circle cx="100" cy="100" r="97" fill="url(#hb)"/>
      <g clip-path="url(#hbc)" fill="none">
        <path d="M70 -6c44 58 44 154 0 212" stroke="#fff" stroke-width="26" stroke-opacity=".96"/>
        <path d="M62 -6c44 58 44 154 0 212M78 -6c44 58 44 154 0 212" stroke="#e3211c" stroke-width="2.6" stroke-dasharray="5 5.5"/>
      </g>
    </svg>`;

  function renderHome() {
    const cards = store.matches.map(matchCard).join("");
    app.innerHTML = `
      <section class="hero">
        ${BALL}
        <div class="hero-in">
          <span class="eyebrow">Cricket scoring</span>
          <h1>Your own <em>scorecard.</em></h1>
          <p>Score any match ball by ball on a phone or laptop. Batting, bowling, extras and fall of wickets are worked out for you, ready to share.</p>
          <div class="cta">
            <a class="btn btn-red" href="#/new">+ New match</a>
            <button class="btn btn-ghost" data-act="sample">See a sample scorecard</button>
          </div>
        </div>
      </section>
      <section class="sec">
        <h2 class="sec-h">Your matches</h2>
        ${cards ? `<div class="mlist">${cards}</div>` : `<div class="empty"><b>No matches yet</b>Start one with \u201cNew match\u201d, or open the sample to see how a finished scorecard looks.</div>`}
      </section>`;
  }

  function matchCard(m) {
    const C = E.compute(m), t = m.teams, first = C.innings[0];
    const started = first.batters.length > 0;
    const st = C.stage === "done" ? ["done", "Result"] : C.stage === "break" ? ["live", "Innings break"] : started ? ["live", "Live"] : ["", "Not started"];
    const row = (team) => {
      const S = C.innings.find((x) => x.bat === team);
      const won = C.result && C.result.winner === team;
      const score = S && S.batters.length ? `<span>${S.runs}/${S.wkts} <small>(${S.oversText})</small></span>` : `<small>yet to bat</small>`;
      return `<div class="mteam${won ? " won" : ""}"><b>${esc(t[team].name)}</b>${score}</div>`;
    };
    const id = esc(m.id);
    return `<article class="mcard">
      <div class="mcard-top"><span class="status ${st[0]}">${st[1]}</span><span>${metaLine(m)}</span></div>
      ${row(first.bat)}${row(first.bowl)}
      <p class="mstatus">${esc(E.statusLine(m, C))}</p>
      <div class="mcard-foot">
        ${C.stage === "done" ? "" : `<a class="btn btn-red btn-sm" href="#/m/${id}">${started ? "Continue scoring" : "Start scoring"}</a>`}
        <a class="btn btn-line btn-sm" href="#/m/${id}/card">Scorecard</a>
        <button class="btn btn-text btn-sm" data-act="delete" data-id="${id}">Delete</button>
      </div>
    </article>`;
  }

  /* ---------- new match ---------- */
  const opts = (list, sel) => list.map((x) => `<option${x === sel ? " selected" : ""}>${esc(x)}</option>`).join("");
  // One row per player: name, role, batting hand, captain, wicket-keeper.
  function squadRows(i, n, old) {
    let h = "";
    for (let p = 0; p < n; p++) {
      const o = (old && old[p]) || {};
      h += `<div class="sq-row">
        <span class="sq-n">${p + 1}</span>
        <input name="p${i}_${p}" maxlength="40" placeholder="Player ${p + 1}" value="${esc(o.name || "")}" aria-label="Team ${i + 1} player ${p + 1} name" />
        <select name="r${i}_${p}" aria-label="Role"><option value="">Role</option>${opts(E.ROLES, o.role)}</select>
        <select name="h${i}_${p}" aria-label="Batting hand"><option value="R"${o.hand === "L" ? "" : " selected"}>Right</option><option value="L"${o.hand === "L" ? " selected" : ""}>Left</option></select>
        <label class="sq-pick" title="Captain"><input type="radio" name="c${i}" value="${p}"${(o.c || (!old && p === 0)) ? " checked" : ""} /><span>C</span></label>
        <label class="sq-pick" title="Wicket-keeper"><input type="radio" name="k${i}" value="${p}"${o.k ? " checked" : ""} /><span>WK</span></label>
      </div>`;
    }
    return h;
  }
  function readSquad(form, i) {
    const f = new FormData(form), out = [];
    for (let p = 0; f.has(`p${i}_${p}`); p++) {
      out.push({ name: String(f.get(`p${i}_${p}`) || "").trim(), role: f.get(`r${i}_${p}`), hand: f.get(`h${i}_${p}`), c: f.get("c" + i) === String(p), k: f.get("k" + i) === String(p) });
    }
    return out;
  }

  function renderNew() {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const squad = (i) => `
      <fieldset class="sq">
        <legend><span data-tn="${i}">Team ${i + 1}</span> players</legend>
        <div class="sq-head"><span></span><span>Name</span><span>Role</span><span>Bats</span><span>C</span><span>WK</span></div>
        <div data-squad="${i}">${squadRows(i, 11)}</div>
        <button type="button" class="btn btn-line btn-sm" data-addrow="${i}">+ Add another player</button>
      </fieldset>`;
    app.innerHTML = `
      <div class="form-wrap wide">
        <form id="setup" class="panel form" autocomplete="off">
          <h1>New match</h1>
          <p class="lede">Set up the match, then both playing teams, then the toss.</p>

          <h2 class="step">1 \u00b7 Teams</h2>
          <div class="grid2 stack">
            <label class="field">Team 1<input name="t0" required maxlength="40" placeholder="e.g. Red Strikers" /></label>
            <label class="field">Team 2<input name="t1" required maxlength="40" placeholder="e.g. Royal Kings" /></label>
          </div>

          <h2 class="step">2 \u00b7 Match details</h2>
          <div class="grid3">
            <label class="field">Match type<select name="type">${opts(E.MATCH_TYPES)}</select></label>
            <label class="field">Ball type<select name="ball">${opts(E.BALLS)}</select></label>
            <label class="field">Pitch type<select name="pitch"><option value="">Not set</option>${opts(E.PITCHES)}</select></label>
            <label class="field">Overs a side<input name="overs" type="number" inputmode="numeric" min="1" max="100" value="20" required /></label>
            <label class="field">Overs per bowler<input name="perBowler" type="number" inputmode="numeric" min="0" max="50" value="4" /></label>
            <label class="field">Players a side<input name="players" type="number" inputmode="numeric" min="2" max="15" value="11" required /></label>
            <label class="field">Power play from over<input name="ppFrom" type="number" inputmode="numeric" min="1" max="100" value="1" /></label>
            <label class="field">Power play to over<input name="ppTo" type="number" inputmode="numeric" min="1" max="100" value="6" /></label>
            <label class="field">Runs for a wide / no ball<span class="pair"><input name="wide" type="number" min="0" max="5" value="1" aria-label="Runs for a wide" /><input name="noBall" type="number" min="0" max="5" value="1" aria-label="Runs for a no ball" /></span></label>
          </div>
          <p class="hint">Overs per bowler 0 means no limit. Clear both power play boxes for no power play.</p>
          <label class="field">Match or tournament name<input name="title" maxlength="80" placeholder="e.g. Sportsaal Cup \u00b7 Final" /></label>
          <div class="grid3">
            <label class="field">City / town<input name="city" maxlength="60" /></label>
            <label class="field">Ground<input name="venue" maxlength="80" /></label>
            <label class="field">Date<input name="date" type="date" value="${today}" /></label>
            <label class="field">Start time<input name="time" type="time" /></label>
            <label class="field">Umpires<input name="umpires" maxlength="80" placeholder="Optional" /></label>
            <label class="field">Scorer<input name="scorer" maxlength="40" placeholder="Optional" /></label>
          </div>

          <h2 class="step">3 \u00b7 Playing teams</h2>
          <p class="hint">Enter the players you have: empty rows are skipped, so a team can start short. Use "Add another player" for extras and substitutes, and you can add more players during the match. Mark a captain (C) and a wicket-keeper (WK).</p>
          ${squad(0)}
          ${squad(1)}

          <h2 class="step">4 \u00b7 Toss</h2>
          <fieldset class="seg">
            <legend>Toss won by</legend>
            <div class="seg-row">
              <label><input type="radio" name="toss" value="0" checked /><span data-tn="0">Team 1</span></label>
              <label><input type="radio" name="toss" value="1" /><span data-tn="1">Team 2</span></label>
            </div>
          </fieldset>
          <fieldset class="seg">
            <legend>And chose to</legend>
            <div class="seg-row">
              <label><input type="radio" name="decision" value="bat" checked /><span>Bat first</span></label>
              <label><input type="radio" name="decision" value="bowl" /><span>Bowl first</span></label>
            </div>
          </fieldset>
          <p class="err" id="setupErr" hidden></p>
          <button class="btn btn-red full">Start match \u2192</button>
        </form>
      </div>`;
  }

  function createFromForm(form) {
    const f = new FormData(form);
    const text = (k) => String(f.get(k) || "").trim();
    const err = form.querySelector("#setupErr");
    const stop = (msg) => { err.textContent = msg; err.hidden = false; err.scrollIntoView({ block: "center" }); };
    if (text("t0").toLowerCase() === text("t1").toLowerCase()) return stop("The two teams need different names.");
    const squads = [readSquad(form, 0), readSquad(form, 1)].map((s) => s.filter((p) => p.name)); // empty rows are skipped
    for (const i of [0, 1]) {
      const names = squads[i].map((p) => p.name.toLowerCase());
      if (new Set(names).size !== names.length) return stop(`${text("t" + i) || "Team " + (i + 1)} has the same player name twice. Add an initial to tell them apart.`);
    }
    const overs = Number(text("overs")), ppFrom = Number(text("ppFrom")), ppTo = Number(text("ppTo"));
    if ((ppFrom || ppTo) && !(ppFrom >= 1 && ppTo >= ppFrom && ppTo <= overs)) return stop(`The power play must be between over 1 and over ${overs}, with "from" not after "to".`);
    const perBowler = Number(text("perBowler"));
    if (perBowler && perBowler * Number(text("players")) < overs) return stop(`With ${perBowler} overs per bowler, ${text("players")} players cannot bowl ${overs} overs. Raise the limit or set it to 0.`);
    const pick = (i, flag) => { const p = squads[i].find((x) => x[flag]); return p ? p.name : ""; };
    const m = E.createMatch({
      title: text("title"), venue: text("venue"), date: text("date"),
      overs, players: text("players"),
      rules: { wide: text("wide"), noBall: text("noBall") },
      info: { type: text("type"), ball: text("ball"), pitch: text("pitch"), city: text("city"), time: text("time"), perBowler, ppFrom, ppTo, umpires: text("umpires"), scorer: text("scorer") },
      teams: [0, 1].map((i) => ({ name: text("t" + i), squad: squads[i], captain: pick(i, "c"), keeper: pick(i, "k") })),
      toss: { winner: Number(text("toss")), decision: text("decision") },
    });
    store.matches.unshift(m);
    save();
    location.hash = `#/m/${m.id}`;
  }

  /* ---------- live scoring ---------- */
  // Send the match to the overlay service so the OBS scorecard can show it. Quietly does nothing if that isn't running.
  // One send at a time, always the newest: two sends in flight could arrive in the wrong order and make the
  // overlay see an older score after a newer one.
  let lastSent = "", sending = false, waiting = null;
  function publish(m) {
    const body = JSON.stringify({ match: m });
    if (body === lastSent) return;
    lastSent = body;
    if (sending) { waiting = body; return; }
    const go = (b) => {
      sending = true;
      const after = () => { sending = false; if (waiting) { const w = waiting; waiting = null; go(w); } };
      try { fetch("/api/score/own", { method: "POST", headers: { "Content-Type": "application/json" }, body: b }).then(after, after); } catch (_) { after(); }
    };
    go(body);
  }

  function renderScore(m) {
    publish(m);
    const C = E.compute(m), S = C.innings[C.innings.length - 1], t = m.teams;
    const batN = t[S.bat].players, bowlN = t[S.bowl].players, bpo = m.bpo || 6;
    const id = esc(m.id);

    const sub = [];
    if (E.inPowerplay(m, S)) sub.push("Power play");
    if (S.balls) sub.push(`Run rate ${num(S.rr, 2)}`);
    if (!S.closed && S.striker != null && S.nonStriker != null && S.partnership.balls) sub.push(`Partnership ${S.partnership.runs} (${S.partnership.balls})`);
    const board = `
      <div class="sb">
        <div class="sb-l">
          <span class="sb-inn">${esc(t[S.bat].name)} \u00b7 ${S.n === 0 ? "1st innings" : `chasing ${S.target}`}</span>
          <b class="sb-score">${S.runs}<i>/${S.wkts}</i></b>
          <span class="sb-sub">${sub.join(" \u00b7 ") || `${plural(m.overs, "over")} a side \u00b7 ${m.players} players`}</span>
        </div>
        <div class="sb-r"><b>${S.oversText}</b><span>of ${plural(m.overs, "over")}</span></div>
      </div>
      ${S.target != null && !S.closed ? `<div class="chase">Need ${plural(S.required, "run")} from ${plural(S.ballsLeft, "ball")} \u00b7 Required rate ${num(S.rrr, 2)}</div>` : ""}`;

    const blank = `<td>\u2014</td><td></td><td></td><td></td><td></td><td></td>`;
    const batRow = (p, on) => {
      if (p == null) return `<tr class="idle">${blank}</tr>`;
      const b = S.batters.find((x) => x.p === p);
      return `<tr class="${on ? "on" : ""}"><td>${esc(batN[p])}</td><td class="r">${b.runs}</td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td>${b.balls ? num((b.runs * 100) / b.balls, 1) : "\u2013"}</td></tr>`;
    };
    let bowlRow = `<tr class="idle">${blank}</tr>`;
    if (S.bowler != null) {
      const b = S.bowlers.find((x) => x.p === S.bowler) || { balls: 0, maidens: 0, runs: 0, wkts: 0 };
      bowlRow = `<tr><td>${esc(bowlN[S.bowler])}</td><td>${E.oversStr(b.balls, bpo)}</td><td>${b.maidens}</td><td>${b.runs}</td><td class="r">${b.wkts}</td><td>${b.balls ? num((b.runs * bpo) / b.balls, 2) : "\u2013"}</td></tr>`;
    }
    const crease = `
      <table class="mini">
        <thead><tr><th>Batting</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
        <tbody>${batRow(S.striker, !S.closed)}${batRow(S.nonStriker, false)}</tbody>
      </table>
      <table class="mini">
        <thead><tr><th>Bowling</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead>
        <tbody>${bowlRow}</tbody>
      </table>`;

    const ov = S.over || (S.overs.length ? S.overs[S.overs.length - 1] : null);
    const overRow = `
      <div class="thisover">
        <small>${ov && !S.over ? `Over ${ov.no}` : "This over"}</small>
        <div class="chips">${ov ? ov.balls.map((b, i) => chip(b, ui.fresh && i === ov.balls.length - 1)).join("") : `<span class="muted">No balls yet</span>`}</div>
        ${ov ? `<b class="ov-runs">${ov.runs}</b>` : ""}
      </div>`;

    let pad;
    if (C.stage === "done") pad = donePad(m, C);
    else if (C.stage === "break") pad = breakPad(m, C);
    else if (S.need || ui.pick) pad = pickPad(m, S, S.need || ui.pick);
    else pad = keyPad();

    app.innerHTML = `
      <div class="crumbs"><a href="#/">\u2190 Matches</a><span>${esc(t[0].name)} v ${esc(t[1].name)}</span><a href="#/m/${id}/card">Scorecard \u2192</a></div>
      <div class="score-wrap">
        <section class="console" aria-label="Scoring">${board}${crease}${overRow}${pad}</section>
        <aside class="side">
          <div class="sheet">${inningsHTML(m, S)}</div>
          <p class="side-link"><a href="#/m/${id}/card">Open the full scorecard \u2192</a></p>
        </aside>
      </div>`;
    ui.fresh = false;

    // With nobody to tap in the list, the only way forward is typing a name: put the cursor there.
    const add = app.querySelector(".pk-add input");
    if (add && !app.querySelector(".pk")) add.focus();
  }

  // The run buttons, extras and tools.
  function keyPad() {
    const ex = ui.ex;
    // Kept to one short line each, so the buttons never move when an extra is switched on.
    const hint = {
      "": "Tap the runs scored off the bat.",
      wd: "Wide: tap the extra runs they ran, 0 if none.",
      nb: "No ball: tap the runs off it, 0 if none.",
      b: "Byes: tap how many they ran.",
      lb: "Leg byes: tap how many they ran.",
    }[ex];
    const keys = [0, 1, 2, 3, 4, 5, 6].map((n) =>
      `<button class="k${n === 4 ? " k4" : n === 6 ? " k6" : ""}" data-run="${n}"${(ex === "b" || ex === "lb") && n === 0 ? " disabled" : ""} aria-label="${plural(n, "run")}">${n}</button>`).join("");
    const mod = (key, label) => `<button class="mod" data-ex="${key}" aria-pressed="${ex === key}">${label}</button>`;
    const from = (key, label) => `<button data-from="${key}" aria-pressed="${ui.from === key}">${label}</button>`;
    return `
      <div class="pad">
        <p class="pad-hint${ex ? " on" : ""}">${hint}</p>
        <div class="keys">${keys}<button class="k k-out" data-act="wicket">OUT</button></div>
        <div class="mods">${mod("wd", "Wide")}${mod("nb", "No ball")}${mod("b", "Bye")}${mod("lb", "Leg bye")}</div>
        ${ex === "nb" ? `<div class="from"><span>Runs came off the</span>${from("bat", "Bat")}${from("b", "Byes")}${from("lb", "Leg byes")}</div>` : ""}
        <div class="tools six">
          <button class="tool undo" data-act="undo">\u21b6 Undo</button>
          <button class="tool" data-act="swap">\u21c4 Swap strike</button>
          <button class="tool" data-act="retire">Retire batter</button>
          <button class="tool" data-act="newbowler">Change bowler</button>
          <button class="tool" data-act="names">Players</button>
          <button class="tool" data-act="endinn">End innings</button>
        </div>
        <p class="kbd">Keyboard: 0\u20136 runs \u00b7 W wide \u00b7 N no ball \u00b7 B bye \u00b7 L leg bye \u00b7 O out \u00b7 U undo</p>
      </div>`;
  }

  // Has this bowler used up their overs? (Only when the match has an overs-per-bowler limit.)
  function bowledOut(m, S, p) {
    const max = m && m.info && m.info.perBowler, rec = S.bowlers.find((b) => b.p === p);
    return !!(max && rec && rec.balls >= max * (m.bpo || 6));
  }
  function canPick(S, what, p, m) {
    if (what === "bowler") return (S.over ? p !== S.bowler : p !== S.lastOverBowler) && !bowledOut(m, S, p);
    const b = S.batters.find((x) => x.p === p);
    return p !== S.striker && p !== S.nonStriker && !(b && b.out);
  }

  // Choosing the next batter or bowler. Shown in place of the run buttons whenever one is needed.
  function pickPad(m, S, what) {
    const isBowl = what === "bowler";
    const team = isBowl ? S.bowl : S.bat;
    const names = m.teams[team].players;
    const manual = !S.need; // the scorer asked to change the bowler
    let title, sub;
    if (isBowl) {
      title = manual ? "Change the bowler" : S.overs.length ? `Who bowls over ${S.overs.length + 1}?` : "Who bowls the first over?";
      sub = `${m.teams[team].name} are bowling.`;
    } else if (S.batters.length < 2 && !S.wkts) {
      title = what === "striker" ? "Who takes strike first?" : "Who is at the other end?";
      sub = `${m.teams[team].name} opening batters.`;
    } else {
      title = "Who is the next batter?";
      sub = what === "striker" ? "Coming in on strike." : "Coming in at the non-striker's end.";
    }
    const items = names.map((name, p) => {
      const ok = canPick(S, what, p, m);
      let tag = "";
      if (isBowl) {
        const rec = S.bowlers.find((b) => b.p === p);
        tag = bowledOut(m, S, p) ? `bowled all ${plural(m.info.perBowler, "over")}` : !ok ? (S.over ? "bowling now" : "bowled the last over") : rec ? `${E.oversStr(rec.balls, m.bpo || 6)}-${rec.maidens}-${rec.runs}-${rec.wkts}` : "";
      } else {
        if (!ok) return ""; // at the crease, or already out
        const rec = S.batters.find((b) => b.p === p);
        if (rec && rec.retired) tag = `retired hurt \u00b7 ${rec.runs} (${rec.balls})`;
      }
      return `<button class="pk" data-pick="${p}"${ok ? "" : " disabled"}><b>${esc(name)}</b>${tag ? `<small>${esc(tag)}</small>` : ""}</button>`;
    }).join("");
    return `
      <div class="pad pick">
        <h3>${esc(title)}</h3>
        <p>${esc(sub)}</p>
        ${items ? `<div class="pk-list">${items}</div>` : ""}
        <form class="pk-add" data-form="addplayer">
          <input name="name" maxlength="40" autocomplete="off" aria-label="Player name" placeholder="${items ? "Not in the list? Type the name" : "Type the player's name"}" />
          <button class="btn btn-line btn-sm">Add</button>
        </form>
        <div class="tools">
          ${manual ? `<button class="tool" data-act="cancelpick">Cancel</button>` : ""}
          <button class="tool undo" data-act="undo">\u21b6 Undo</button>
          <button class="tool" data-act="names">Players</button>
          <button class="tool" data-act="endinn">End innings</button>
        </div>
      </div>`;
  }

  function breakPad(m, C) {
    const a = C.innings[0], t = m.teams;
    return `
      <div class="pad"><div class="stage">
        <span class="status live">Innings break</span>
        <h3>${esc(t[a.bowl].name)} need ${a.runs + 1} to win</h3>
        <p>${esc(t[a.bat].name)} made ${a.runs}/${a.wkts} in ${a.oversText} overs.</p>
        <button class="btn btn-red" data-act="second">Start the 2nd innings \u2192</button>
        <button class="btn btn-line" data-act="undo">\u21b6 Undo the last entry</button>
      </div></div>`;
  }

  function donePad(m, C) {
    return `
      <div class="pad"><div class="stage">
        <span class="status done">Match over</span>
        <h3>${esc(C.result.text)}</h3>
        <p>${C.result.note ? esc(C.result.note) + ". " : ""}The scorecard is ready.</p>
        <a class="btn btn-red" href="#/m/${esc(m.id)}/card">View the scorecard \u2192</a>
        <button class="btn btn-line" data-act="copy">Copy summary for WhatsApp</button>
        <button class="btn btn-line" data-act="undo">\u21b6 Undo the last entry</button>
      </div></div>`;
  }

  /* ---------- entering what happened ---------- */
  function doRun(m, n) {
    const S = liveInnings(m);
    if (!S || S.need || ui.pick) return;
    const ex = ui.ex;
    if ((ex === "b" || ex === "lb") && n === 0) return;
    const ev = { t: "ball", r: n };
    if (ex) { ev.ex = ex; if (ex === "nb" && ui.from !== "bat" && n > 0) ev.from = ui.from; }
    E.push(m, ev);
    resetUi(); ui.fresh = true;
    commit();
  }

  function doPick(m, p) {
    const S = liveInnings(m);
    const what = S && (S.need || ui.pick);
    if (!what || !canPick(S, what, p, m)) return;
    E.push(m, what === "bowler" ? { t: "bowl", p } : { t: "bat", p });
    ui.pick = null;
    commit();
  }

  function addFromForm(m, form) {
    const S = liveInnings(m);
    const what = S && (S.need || ui.pick);
    if (!what) return;
    const team = what === "bowler" ? S.bowl : S.bat;
    const p = E.addPlayer(m, team, form.elements.name.value);
    if (p < 0) return toast("Type the player's name first");
    if (!canPick(S, what, p, m)) return toast(`${m.teams[team].players[p]} can't be chosen right now`);
    doPick(m, p);
  }

  function doUndo(m) {
    const u = E.undo(m);
    if (!u) return toast("Nothing to undo");
    resetUi();
    commit();
    toast("Undone: " + E.describe(m, u.n, u.ev));
  }

  function setExtra(ex) {
    ui.ex = ui.ex === ex ? "" : ex;
    ui.from = "bat";
    render();
  }

  /* ---------- pop-ups ---------- */
  let dlgOn = null; // { click, input, ok, cancel } for the pop-up that is open
  function openDlg(draw, handlers) {
    dlgOn = handlers;
    draw();
    if (!dlg.open) dlg.showModal();
  }
  function closeDlg() {
    dlgOn = null;
    if (dlg.open) dlg.close();
  }
  dlg.addEventListener("click", (e) => {
    const h = dlgOn;
    if (!h) return;
    if (e.target === dlg) { closeDlg(); if (h.cancel) h.cancel(); return; } // tapped outside
    const el = e.target.closest("button");
    if (!el || el.disabled) return;
    if ("close" in el.dataset) { closeDlg(); if (h.cancel) h.cancel(); }
    else if ("ok" in el.dataset) { closeDlg(); h.ok(); }
    else if (h.click) h.click(el);
  });
  dlg.addEventListener("input", (e) => { if (dlgOn && dlgOn.input) dlgOn.input(e.target); });
  dlg.addEventListener("close", () => { const h = dlgOn; dlgOn = null; if (h && h.cancel) h.cancel(); }); // Esc key

  function ask({ title, body, ok }) {
    return new Promise((done) => {
      openDlg(() => {
        dlg.innerHTML = `<div class="dlg-in"><h3>${esc(title)}</h3><p>${esc(body)}</p>
          <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button type="button" class="btn btn-red" data-ok>${esc(ok)}</button></div></div>`;
      }, { ok: () => done(true), cancel: () => done(false) });
    });
  }

  function openWicket(m) {
    const S = liveInnings(m);
    if (!S || S.need) return;
    const ex = ui.ex, nbFrom = ui.from, kinds = E.ALLOWED[ex];
    const batN = m.teams[S.bat].players, bowlN = m.teams[S.bowl].players;
    const w = { k: kinds.length === 1 ? kinds[0] : "", who: S.striker, r: 0, f: "", newF: "" };
    const off = { wd: "Off a wide. ", nb: "Off a no ball. ", b: "Off a bye. ", lb: "Off a leg bye. " }[ex] || "";
    const opt = (attr, val, on, label) => `<button type="button" class="opt" data-${attr}="${val}" aria-pressed="${on}">${label}</button>`;
    const draw = () => {
      const K = w.k ? E.WICKETS[w.k] : null;
      dlg.innerHTML = `<div class="dlg-in">
        <h3>Wicket</h3>
        <p>${off}How was the batter out?</p>
        <div class="opts">${kinds.map((k) => opt("k", k, w.k === k, E.WICKETS[k].label)).join("")}</div>
        ${w.k === "runout" ? `
          <div class="dlg-lab">Who is out?</div>
          <div class="opts two">${[S.striker, S.nonStriker].map((p) => opt("who", p, w.who === p, esc(batN[p]))).join("")}</div>
          <div class="dlg-lab">Runs completed before the run out</div>
          <div class="opts four">${[0, 1, 2, 3].map((n) => opt("r", n, w.r === n, n)).join("")}</div>` : ""}
        ${K && K.fielder ? `
          <div class="dlg-lab">${w.k === "stumped" ? "Wicketkeeper" : "Fielder"} (optional)</div>
          <select data-f aria-label="Choose the fielder"><option value="">Not recorded</option>${bowlN.map((n, p) => `<option value="${p}"${String(p) === w.f ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>
          <input type="text" data-newf maxlength="40" autocomplete="off" aria-label="New fielder name" placeholder="or type a new name" value="${esc(w.newF)}" />` : ""}
        <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button type="button" class="btn btn-red" data-ok${w.k ? "" : " disabled"}>Out</button></div>
      </div>`;
    };
    openDlg(draw, {
      click(el) {
        if (el.dataset.k) w.k = el.dataset.k;
        else if (el.dataset.who != null) w.who = Number(el.dataset.who);
        else if (el.dataset.r != null) w.r = Number(el.dataset.r);
        else return;
        draw();
      },
      input(el) {
        if ("f" in el.dataset) w.f = el.value;
        if ("newf" in el.dataset) w.newF = el.value;
      },
      ok() {
        const ev = { t: "ball", r: w.k === "runout" ? w.r : 0, w: { k: w.k } };
        // "Bye" with no runs is just a normal ball.
        if (ex && !((ex === "b" || ex === "lb") && ev.r === 0)) {
          ev.ex = ex;
          if (ex === "nb" && nbFrom !== "bat" && ev.r > 0) ev.from = nbFrom;
        }
        if (w.k === "runout") ev.w.who = w.who;
        if (E.WICKETS[w.k].fielder) {
          const f = w.newF.trim() ? E.addPlayer(m, S.bowl, w.newF) : w.f !== "" ? Number(w.f) : -1;
          if (f >= 0) ev.w.f = f;
        }
        E.push(m, ev);
        resetUi(); ui.fresh = true;
        commit();
      },
    });
  }

  function openRetire(m) {
    const S = liveInnings(m);
    if (!S || S.striker == null || S.nonStriker == null) return;
    const batN = m.teams[S.bat].players;
    const st = { p: S.striker, hurt: true };
    const draw = () => {
      dlg.innerHTML = `<div class="dlg-in">
        <h3>Retire a batter</h3>
        <p>For a batter who leaves the field without being dismissed.</p>
        <div class="dlg-lab">Who is retiring?</div>
        <div class="opts two">${[S.striker, S.nonStriker].map((p) => `<button type="button" class="opt" data-p="${p}" aria-pressed="${st.p === p}">${esc(batN[p])}</button>`).join("")}</div>
        <div class="dlg-lab">How?</div>
        <div class="opts two">
          <button type="button" class="opt" data-hurt="1" aria-pressed="${st.hurt}">Retired hurt<small>can bat again later</small></button>
          <button type="button" class="opt" data-hurt="0" aria-pressed="${!st.hurt}">Retired out<small>counts as a wicket</small></button>
        </div>
        <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button type="button" class="btn btn-red" data-ok>Retire</button></div>
      </div>`;
    };
    openDlg(draw, {
      click(el) {
        if (el.dataset.p != null) st.p = Number(el.dataset.p);
        else if (el.dataset.hurt != null) st.hurt = el.dataset.hurt === "1";
        else return;
        draw();
      },
      ok() { E.push(m, { t: "retire", p: st.p, hurt: st.hurt }); resetUi(); commit(); },
    });
  }

  // Fix a spelling, or rename a team, at any time. Scores stay attached to the player.
  function openNames(m) {
    const field = (team, p, value) => `<input type="text" maxlength="40" autocomplete="off" data-team="${team}" data-p="${p}" value="${esc(value)}" aria-label="${p < 0 ? "Team name" : "Player name"}" />`;
    openDlg(() => {
      dlg.innerHTML = `<div class="dlg-in">
        <h3>Players and names</h3>
        <p>Correct a spelling, or add players who joined late. An empty box changes nothing.</p>
        ${m.teams.map((t, i) => `
          <div class="dlg-lab">Team ${i + 1}</div>
          <div class="names">${field(i, -1, t.name)}</div>
          ${t.players.length ? `<div class="dlg-lab">${esc(t.name)} players</div><div class="names">${t.players.map((n, p) => field(i, p, n)).join("")}</div>` : ""}
          <div class="dlg-lab">Add players to ${esc(t.name)}</div>
          <div class="names">${[0, 1, 2].map(() => `<input type="text" maxlength="40" autocomplete="off" data-addto="${i}" placeholder="New player" aria-label="New player for ${esc(t.name)}" />`).join("")}</div>`).join("")}
        <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button type="button" class="btn btn-red" data-ok>Save</button></div>
      </div>`;
    }, {
      ok() {
        dlg.querySelectorAll("input[data-team]").forEach((el) => {
          const v = el.value.replace(/\s+/g, " ").trim().slice(0, 40);
          if (!v) return;
          const t = m.teams[Number(el.dataset.team)], p = Number(el.dataset.p);
          if (p < 0) t.name = v; else t.players[p] = v;
        });
        dlg.querySelectorAll("input[data-addto]").forEach((el) => { if (el.value.trim()) E.addPlayer(m, Number(el.dataset.addto), el.value); });
        commit();
      },
    });
  }

  /* ---------- the scorecard ---------- */
  // One innings: batting, extras, total, fall of wickets, bowling and every over.
  function inningsHTML(m, S) {
    const t = m.teams, batN = t[S.bat].players, bowlN = t[S.bowl].players, bpo = m.bpo || 6;
    const batRows = S.batters.map((b) => `
      <tr class="${b.out ? "" : "no"}">
        <th scope="row"><span class="pn">${esc(batN[b.p])}${!S.closed && b.p === S.striker ? `<i class="onstrike" title="On strike"></i>` : ""}</span><span class="how">${esc(E.howOut(m, S, b))}</span></th>
        <td class="r">${b.runs}</td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td>${b.balls ? num((b.runs * 100) / b.balls, 1) : "\u2013"}</td>
      </tr>`).join("");
    const x = S.extras;
    const rest = batN.filter((_, p) => !S.batters.some((b) => b.p === p));
    const fow = S.fow.map((f) => `${f.n}-${f.score} (${esc(batN[f.p])}, ${f.at} ov)`).join(" \u00b7 ");
    const bowlRows = S.bowlers.map((b) => `
      <tr>
        <th scope="row"><span class="pn">${esc(bowlN[b.p])}</span></th>
        <td>${E.oversStr(b.balls, bpo)}</td><td>${b.maidens}</td><td>${b.runs}</td><td class="r">${b.wkts}</td>
        <td>${b.balls ? num((b.runs * bpo) / b.balls, 2) : "\u2013"}</td><td class="wide-only">${b.wd}</td><td class="wide-only">${b.nb}</td>
      </tr>`).join("");
    const overs = S.overs.map((o) => `
      <li>
        <span class="ov-n">Ov ${o.no}</span>
        <span><span class="ov-b">${o.bowlers.map((p) => esc(bowlN[p])).join(" / ")}</span><span class="chips">${o.balls.map((b) => chip(b)).join("")}</span></span>
        <b class="ov-t">${o.runs}${o.wkts ? `<small>${o.wkts} wkt</small>` : ""}</b>
      </li>`).join("");
    return `
      <section class="inn">
        <h2 class="inn-h"><span>${esc(t[S.bat].name)}</span><small>${S.n === 0 ? "1st" : "2nd"} innings${S.target != null ? ` \u00b7 target ${S.target}` : ""}</small><b>${S.runs}/${S.wkts}</b><small>(${S.oversText} ov)</small></h2>
        <table class="tbl">
          <thead><tr><th scope="col">Batting</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col">SR</th></tr></thead>
          <tbody>${batRows || `<tr><td class="none" colspan="6">This innings has not started yet.</td></tr>`}</tbody>
          <tfoot>
            <tr><th scope="row"><span class="pn">Extras</span><span class="how">b ${x.b}, lb ${x.lb}, w ${x.wd}, nb ${x.nb}</span></th><td class="r">${S.extrasTotal}</td><td colspan="4"></td></tr>
            <tr class="total"><th scope="row"><span class="pn">Total</span><span class="how">${plural(S.wkts, "wicket")} \u00b7 ${S.oversText} overs \u00b7 run rate ${num(S.rr, 2)}</span></th><td class="r">${S.runs}</td><td colspan="4"></td></tr>
          </tfoot>
        </table>
        ${rest.length ? `<p class="line"><b>${S.closed ? "Did not bat" : "Yet to bat"}</b>${rest.map(esc).join(", ")}</p>` : ""}
        ${fow ? `<p class="line"><b>Fall of wickets</b>${fow}</p>` : ""}
        ${bowlRows ? `
        <table class="tbl">
          <thead><tr><th scope="col">Bowling</th><th scope="col">O</th><th scope="col">M</th><th scope="col">R</th><th scope="col">W</th><th scope="col">Econ</th><th scope="col" class="wide-only">WD</th><th scope="col" class="wide-only">NB</th></tr></thead>
          <tbody>${bowlRows}</tbody>
        </table>` : ""}
        ${overs ? `<details class="ovs"><summary>Over by over</summary><ol>${overs}</ol></details>` : ""}
      </section>`;
  }

  function renderCard(m) {
    const C = E.compute(m), t = m.teams, a = C.innings[0];
    const id = esc(m.id);
    const side = (team) => {
      const S = C.innings.find((x) => x.bat === team);
      const cls = C.result && C.result.winner != null ? (C.result.winner === team ? " won" : " lost") : "";
      return `<div class="vs-team${cls}"><span class="vs-name">${esc(t[team].name)}</span>${S
        ? `<b class="vs-score">${S.runs}<i>/${S.wkts}</i></b><small>${S.oversText} overs</small>`
        : `<b class="vs-score dim">\u2013</b><small>yet to bat</small>`}</div>`;
    };
    const banner = C.result
      ? `<div class="result">${esc(C.result.text)}${C.result.note ? `<small>${esc(C.result.note)}</small>` : ""}</div>`
      : `<div class="result live"><span class="pulse"></span>${esc(E.statusLine(m, C))}</div>`;
    app.innerHTML = `
      <div class="card-wrap">
        <div class="card-bar noprint">
          <a class="btn btn-line btn-sm" href="#/">\u2190 Matches</a>
          <span class="grow"></span>
          ${C.stage === "done" ? "" : `<a class="btn btn-red btn-sm" href="#/m/${id}">Score this match</a>`}
          <button class="btn btn-line btn-sm" data-act="copy">Copy summary</button>
          <button class="btn btn-line btn-sm" data-act="print">Print / PDF</button>
        </div>
        <article class="sheet">
          <header class="sheet-head">
            ${metaLine(m) ? `<div class="sheet-meta">${metaLine(m)}</div>` : ""}
            <div class="vs">${side(a.bat)}<span class="vs-x">VS</span>${side(a.bowl)}</div>
            ${banner}
          </header>
          <p class="toss">Toss: ${esc(t[m.toss.winner].name)}, who chose to ${m.toss.decision === "bowl" ? "bowl" : "bat"} first \u00b7 ${plural(m.overs, "over")} a side</p>
          ${C.innings.map((S) => inningsHTML(m, S)).join("")}
          <footer class="sheet-foot">SCORED ON <b>SPORTSAAL</b> SCORE</footer>
        </article>
      </div>`;
  }

  async function copySummary(m) {
    const text = E.summaryText(m);
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; }
    catch (_) {
      // Older browsers, or a page that is not allowed to use the clipboard directly.
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
      ta.remove();
    }
    toast(ok ? "Summary copied. Paste it into WhatsApp." : "Couldn't copy on this browser.");
  }

  /* ---------- a ready-made match, so a full scorecard can be seen straight away ---------- */
  // The balls are made up from this starting number, so the sample is the same close finish every time.
  const SAMPLE_SEED = 293;
  function sampleMatch() {
    const m = E.createMatch({
      id: "sample", title: "Sample match", venue: "Sportsaal Ground", overs: 10, players: 11,
      date: new Date().toISOString().slice(0, 10),
      teams: [
        { name: "Red Strikers", players: ["Arun", "Karthik", "Vignesh", "Surya", "Dinesh", "Praveen", "Saravanan", "Bala", "Gokul", "Hari", "Manoj"] },
        { name: "Royal Kings", players: ["Ashwin", "Ramesh", "Vijay", "Senthil", "Lokesh", "Naveen", "Prakash", "Rajesh", "Siva", "Mani", "Deepak"] },
      ],
      toss: { winner: 0, decision: "bat" },
    });
    let seed = SAMPLE_SEED;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let n = 0; n < 2; n++) {
      if (n === 1) E.startSecondInnings(m);
      let next = 0;
      for (let guard = 0; guard < 2000; guard++) {
        const S = E.compute(m).innings[n];
        if (S.closed) break;
        if (S.need === "striker" || S.need === "nonStriker") { E.push(m, { t: "bat", p: next++ }); continue; }
        if (S.need === "bowler") { E.push(m, { t: "bowl", p: 6 + (S.overs.length % 5) }); continue; } // five bowlers, two overs each
        const x = rnd();
        if (x < 0.055) {
          const y = rnd();
          const w = y < 0.3 ? { k: "bowled" } : y < 0.75 ? { k: "caught", f: Math.floor(rnd() * 11) } : y < 0.83 ? { k: "lbw" } : y < 0.93 ? { k: "runout", who: S.nonStriker, f: Math.floor(rnd() * 11) } : { k: "stumped", f: 4 };
          E.push(m, { t: "ball", r: 0, w });
        }
        else if (x < 0.105) E.push(m, { t: "ball", r: 0, ex: "wd" });
        else if (x < 0.115) E.push(m, { t: "ball", r: rnd() < 0.5 ? 1 : 4, ex: "nb" });
        else if (x < 0.135) E.push(m, { t: "ball", r: 1, ex: "lb" });
        else if (x < 0.42) E.push(m, { t: "ball", r: 0 });
        else if (x < 0.72) E.push(m, { t: "ball", r: 1 });
        else if (x < 0.81) E.push(m, { t: "ball", r: 2 });
        else if (x < 0.82) E.push(m, { t: "ball", r: 3 });
        else if (x < 0.94) E.push(m, { t: "ball", r: 4 });
        else E.push(m, { t: "ball", r: 6 });
      }
    }
    return m;
  }

  /* ---------- clicks, typing and keys ---------- */
  async function act(name, el, m) {
    if (name === "sample") {
      if (!find("sample")) { store.matches.unshift(sampleMatch()); save(); }
      location.hash = "#/m/sample/card";
      return;
    }
    if (name === "delete") {
      const x = find(el.dataset.id);
      if (x && await ask({ title: "Delete this match?", body: `${x.teams[0].name} v ${x.teams[1].name} will be removed from this device. This cannot be undone.`, ok: "Delete" })) {
        store.matches = store.matches.filter((y) => y !== x);
        commit();
      }
      return;
    }
    if (name === "print") return window.print();
    if (!m) return;
    if (name === "copy") return copySummary(m);
    if (name === "undo") return doUndo(m);
    if (name === "names") return openNames(m);
    if (name === "second") { if (E.startSecondInnings(m)) { resetUi(); commit(); } return; }
    const S = liveInnings(m);
    if (!S) return;
    if (name === "endinn") {
      const yes = await ask({
        title: "End the innings?",
        body: `${m.teams[S.bat].name} will finish on ${S.runs}/${S.wkts} after ${S.oversText} overs. You can undo this.`,
        ok: "End innings",
      });
      if (yes) { E.push(m, { t: "end" }); resetUi(); commit(); }
      return;
    }
    if (name === "cancelpick") { ui.pick = null; return render(); }
    if (S.need) return; // the tools below need both batters and a bowler in place
    if (name === "swap") { E.push(m, { t: "swap" }); commit(); toast("Strike swapped"); }
    else if (name === "wicket") openWicket(m);
    else if (name === "retire") openRetire(m);
    else if (name === "newbowler") { ui.pick = "bowler"; render(); }
  }

  document.addEventListener("click", (e) => {
    const add = e.target.closest("[data-addrow]");
    if (add) { // new-match form: one more player row for that team
      const i = Number(add.dataset.addrow), box = app.querySelector(`[data-squad="${i}"]`), old = readSquad(add.form, i);
      if (old.length >= 25) return toast("That is the most players a team can have here.");
      box.innerHTML = squadRows(i, old.length + 1, old);
      box.lastElementChild.querySelector("input").focus();
      return;
    }
    const el = e.target.closest("[data-act],[data-run],[data-ex],[data-from],[data-pick]");
    if (!el || el.disabled || dlg.contains(el)) return;
    const r = route(), m = r.id ? find(r.id) : null;
    if (el.dataset.run != null) { if (m) doRun(m, Number(el.dataset.run)); }
    else if (el.dataset.ex) setExtra(el.dataset.ex);
    else if (el.dataset.from) { ui.from = el.dataset.from; render(); }
    else if (el.dataset.pick != null) { if (m) doPick(m, Number(el.dataset.pick)); }
    else act(el.dataset.act, el, m);
  });

  app.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.id === "setup") return createFromForm(form);
    const m = find(route().id);
    if (m && form.dataset.form === "addplayer") addFromForm(m, form);
  });

  // New match form: show the typed team names on the toss buttons and squad boxes.
  app.addEventListener("input", (e) => {
    const k = e.target.name;
    if (k === "players" && e.target.form && e.target.form.id === "setup") {
      // Show at least that many rows, but never drop a row that is filled in or was added by hand.
      const n = Math.min(15, Math.max(2, parseInt(e.target.value, 10) || 0));
      for (const i of [0, 1]) {
        const old = readSquad(e.target.form, i);
        let keep = old.length; while (keep > n && !old[keep - 1].name) keep--;
        app.querySelector(`[data-squad="${i}"]`).innerHTML = squadRows(i, Math.max(n, keep), old);
      }
      return;
    }
    if (k !== "t0" && k !== "t1") return;
    const i = k === "t0" ? 0 : 1;
    app.querySelectorAll(`[data-tn="${i}"]`).forEach((el) => { el.textContent = e.target.value.trim() || `Team ${i + 1}`; });
  });

  // Keyboard scoring on a laptop.
  document.addEventListener("keydown", (e) => {
    const r = route();
    if (r.view !== "score" || dlg.open || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const m = find(r.id);
    if (!m) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); return doUndo(m); }
    if (e.ctrlKey || e.metaKey) return;
    if (k === "u") return doUndo(m);
    if (!app.querySelector(".keys")) return; // the run buttons are not showing
    if (/^[0-6]$/.test(k)) doRun(m, Number(k));
    else if (k === "w") setExtra("wd");
    else if (k === "n") setExtra("nb");
    else if (k === "b") setExtra("b");
    else if (k === "l") setExtra("lb");
    else if (k === "o") openWicket(m);
  });

  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  addEventListener("hashchange", () => { resetUi(); closeDlg(); render(); scrollTo(0, 0); });
  // Another tab of this browser changed a match (for example the scorecard open beside the scorer).
  addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    store = load();
    if (route().view !== "new" && !dlg.open) render();
  });

  render();
  return () => { window.removeEventListener('hashchange', onHash); };
}
